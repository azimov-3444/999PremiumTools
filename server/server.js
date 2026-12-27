/* global process */
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { connectDB } from './db.js';
import crypto from 'crypto';
import { User, Category, Product, Review, CarouselItem, VisitStat, Order, TelegramAdmin, MediaAsset, ChatSession, ChatMessage } from './models.js';
import { getNextId, handleTelegramAdminChatReply, legacyHashPassword } from './helpers.js';
import { createTelegramBot, getTelegramConfig } from './telegramBot.js';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

if (process.env.ALLOW_INSECURE_TLS === 'true') {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

const JWT_SECRET = process.env.JWT_SECRET || (() => {
    console.warn('WARNING: JWT_SECRET is not set. Using derived fallback secret — please configure JWT_SECRET in your environment.');
    return crypto
        .createHash('sha256')
        .update(process.env.MONGO_URI || process.env.MONGODB_URI || process.env.TELEGRAM_BOT_TOKEN || 'dev-secret')
        .digest('hex');
})();

const app = express();
app.use(cors());
app.use(express.json());

app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (err) {
        console.error('DB middleware connection error:', err);
        next(err);
    }
});

// ==================== HEALTH CHECK FOR UPTIMEROBOT ====================
app.get(['/', '/health', '/api/health'], (req, res) => {
    res.status(200).json({ 
        status: 'ok', 
        message: '999 Premium Tools Backend API is running', 
        timestamp: new Date().toISOString() 
    });
});

// --- Helpers & Auth ---
const toSafeUser = (user) => {
    if (!user) return null;
    const obj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
    delete obj.password;
    delete obj.__v;
    delete obj._id;
    return obj;
};

const signToken = (user) => jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '30d' }
);

const isBcryptHash = (value) => typeof value === 'string' && /^\$2[aby]\$/.test(value);

const resolveAuthUser = async (req) => {
    const header = String(req.headers.authorization || '');
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) return null;
    try {
        const decoded = jwt.verify(match[1].trim(), JWT_SECRET);
        if (!decoded?.email && !decoded?.id) return null;
        const query = decoded.id ? { id: decoded.id } : { email: decoded.email };
        const user = await User.findOne(query).select('-password -__v').lean();
        return user || null;
    } catch {
        return null;
    }
};

const requireAuth = async (req, res, next) => {
    const user = await resolveAuthUser(req);
    if (!user) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = user;
    return next();
};

const requireRole = (...roles) => async (req, res, next) => {
    const user = await resolveAuthUser(req);
    if (!user) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(user.role)) {
        return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }
    req.user = user;
    return next();
};

// Simple in-memory per-token rate limiter against accidental chat spam
const chatRateLimit = new Map();
const isChatRateLimited = (key, maxPerWindow = 10, windowMs = 15000) => {
    const now = Date.now();
    const list = (chatRateLimit.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxPerWindow) {
        chatRateLimit.set(key, list);
        return true;
    }
    list.push(now);
    chatRateLimit.set(key, list);
    return false;
};

const telegramBot = createTelegramBot({
    ...getTelegramConfig(),
    AdminModel: TelegramAdmin,
    getNextId,
    onAdminChatReply: handleTelegramAdminChatReply
});

// ==================== USER ROUTES ====================
app.post('/api/users/register', async (req, res) => {
    try {
        const { email, first_name, last_name, firstName, lastName, password } = req.body || {};
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        const existing = await User.findOne({ email: cleanEmail });
        if (existing) return res.status(400).json({ error: 'Email already registered' });

        const hashedPassword = await bcrypt.hash(String(password), 10);
        const role = cleanEmail === 'admin@999.uz' ? 'super_admin' : 'user';
        const user = new User({
            id: uuidv4(),
            email: cleanEmail,
            first_name: String(first_name || firstName || '').trim(),
            last_name: String(last_name || lastName || '').trim(),
            password: hashedPassword,
            role
        });
        await user.save();
        const safe = toSafeUser(user);
        res.json([{ ...safe, token: signToken(safe) }]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/users/login', async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !password) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        const user = await User.findOne({ email: cleanEmail });
        if (!user) return res.status(401).json({ error: 'Invalid credentials' });

        let isValid = false;
        const rawPassword = String(password);
        if (isBcryptHash(user.password)) {
            isValid = await bcrypt.compare(rawPassword, user.password);
        } else {
            // Transparent legacy migration for existing accounts
            if (user.password === legacyHashPassword(rawPassword) || user.password === rawPassword) {
                isValid = true;
                user.password = await bcrypt.hash(rawPassword, 10);
                await user.save();
            }
        }

        if (!isValid) return res.status(401).json({ error: 'Invalid credentials' });
        const safe = toSafeUser(user);
        res.json({ ...safe, token: signToken(safe) });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/users', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const users = await User.find().select('-password -__v').sort({ created_at: -1 }).lean();
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/users/role', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const { email, role } = req.body || {};
        const allowedRoles = ['user', 'moderator', 'admin', 'super_admin'];
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !allowedRoles.includes(role)) {
            return res.status(400).json({ error: 'Valid email and role are required' });
        }
        if (cleanEmail === String(req.user.email).toLowerCase()) {
            return res.status(403).json({ error: 'Cannot change your own role' });
        }

        const target = await User.findOne({ email: cleanEmail });
        if (!target) return res.status(404).json({ error: 'User not found' });

        if (req.user.role !== 'super_admin') {
            if (target.role === 'super_admin' || target.role === 'admin' || ['admin', 'super_admin'].includes(role)) {
                return res.status(403).json({ error: 'Only super_admin can modify admin roles' });
            }
        }

        target.role = role;
        await target.save();
        res.json([toSafeUser(target)]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/users/password', requireAuth, async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const cleanEmail = String(email || '').trim().toLowerCase();
        if (!cleanEmail || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const isSelf = cleanEmail === String(req.user.email).toLowerCase();
        const isAdminActor = ['admin', 'super_admin'].includes(req.user.role);
        if (!isSelf && !isAdminActor) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const target = await User.findOne({ email: cleanEmail });
        if (!target) return res.status(404).json({ error: 'User not found' });

        if (!isSelf && req.user.role !== 'super_admin' && target.role === 'super_admin') {
            return res.status(403).json({ error: 'Only super_admin can reset super_admin password' });
        }

        target.password = await bcrypt.hash(String(password), 10);
        await target.save();
        res.json([toSafeUser(target)]);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Helper to decode a data:image/... URI into binary buffer + mime type
const parseDataUrl = (dataUrl) => {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return null;
    return {
        mimeType: match[1],
        buffer: globalThis.Buffer.from(match[2], 'base64')
    };
};

const setPublicCache = (res, sMaxAge = 300, swr = 600) => {
    res.set('Cache-Control', `public, max-age=60, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
};

// ==================== CATEGORY ROUTES ====================
app.get('/api/categories', async (req, res) => {
    try {
        const categories = await Category.find().sort({ id: 1 }).lean();
        setPublicCache(res, 600, 1200);
        res.json(categories);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/categories', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        const id = await getNextId(Category);
        const category = new Category({ id, ...req.body });
        await category.save();
        res.json(category);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/categories/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        const category = await Category.findOneAndUpdate({ id: Number(req.params.id) }, req.body, { new: true });
        res.json(category);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/categories/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        await Category.findOneAndDelete({ id: Number(req.params.id) });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== PRODUCT ROUTES ====================
app.get('/api/products', async (req, res) => {
    try {
        const isLite = req.query.lite === '1' || req.query.lite === 'true';
        const products = await Product.find()
            .select(isLite ? '-__v -in_stoc -_id' : '-__v')
            .sort({ id: 1 })
            .lean();

        if (isLite) {
            const optimized = products.map((product) => {
                const copy = { ...product };
                if (typeof copy.image === 'string' && copy.image.startsWith('data:image/')) {
                    copy.image = `/api/products/${copy.id}/image`;
                }
                if (Array.isArray(copy.images)) {
                    copy.images = copy.images.map((img, index) => {
                        const url = typeof img === 'string' ? img : img?.url;
                        if (typeof url === 'string' && url.startsWith('data:image/')) {
                            const nextUrl = `/api/products/${copy.id}/image?idx=${index}`;
                            return typeof img === 'string' ? nextUrl : { ...img, url: nextUrl };
                        }
                        return img;
                    });
                }
                return copy;
            });
            setPublicCache(res, 300, 600);
            return res.json(optimized);
        }

        setPublicCache(res, 120, 300);
        res.json(products);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Dedicated CDN-cached binary media endpoint (serves minimalist white-BG WebP studio images)
app.get('/api/media/:key', async (req, res) => {
    try {
        const key = String(req.params.key || '').replace(/[^a-zA-Z0-9._-]/g, '');
        if (!key) return res.status(400).send('Invalid key');

        const asset = await MediaAsset.findOne({ key }).select('content_type data').lean();
        if (!asset || !asset.data) return res.status(404).send('Not found');

        const buf = globalThis.Buffer.isBuffer(asset.data)
            ? asset.data
            : globalThis.Buffer.from(
                typeof asset.data.value === 'function'
                    ? asset.data.value(true)
                    : (asset.data.buffer ?? asset.data)
            );
        res.set('Content-Type', asset.content_type || 'image/webp');
        res.set('Cache-Control', 'public, max-age=604800, s-maxage=2592000, immutable');
        return res.send(buf);
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

// Serves base64 images stored inside MongoDB as cached binary image responses
app.get('/api/products/:id/image', async (req, res) => {
    try {
        const product = await Product.findOne({ id: Number(req.params.id) })
            .select('image images')
            .lean();
        if (!product) return res.status(404).send('Not found');

        const idx = Number(req.query.idx);
        let rawUrl = '';
        if (!Number.isNaN(idx) && Array.isArray(product.images) && product.images[idx]) {
            const item = product.images[idx];
            rawUrl = typeof item === 'string' ? item : item?.url || '';
        } else if (typeof product.image === 'string' && product.image.startsWith('data:image/')) {
            rawUrl = product.image;
        } else if (Array.isArray(product.images) && product.images[0]) {
            const item = product.images[0];
            rawUrl = typeof item === 'string' ? item : item?.url || '';
        }

        const parsed = parseDataUrl(rawUrl);
        if (parsed) {
            res.set('Content-Type', parsed.mimeType);
            res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
            return res.send(parsed.buffer);
        }
        if (rawUrl && rawUrl.startsWith('http')) {
            return res.redirect(302, rawUrl);
        }
        return res.status(404).send('Image not found');
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/products', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        const id = await getNextId(Product);
        const product = new Product({ id, ...req.body });
        await product.save();
        res.json(product);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/products/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        const product = await Product.findOneAndUpdate({ id: Number(req.params.id) }, req.body, { new: true });
        res.json(product);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/products/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        await Product.findOneAndDelete({ id: Number(req.params.id) });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== CAROUSEL ROUTES ====================
app.get('/api/carousel', async (req, res) => {
    try {
        const isLite = req.query.lite === '1' || req.query.lite === 'true';
        const items = await CarouselItem.find().sort({ id: 1 }).lean();
        if (isLite) {
            const optimized = items.map((item) => {
                if (typeof item.image === 'string' && item.image.startsWith('data:image/')) {
                    return { ...item, image: `/api/carousel/${item.id}/image` };
                }
                return item;
            });
            setPublicCache(res, 600, 1200);
            return res.json(optimized);
        }
        setPublicCache(res, 300, 600);
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/carousel/:id/image', async (req, res) => {
    try {
        const item = await CarouselItem.findOne({ id: Number(req.params.id) })
            .select('image')
            .lean();
        if (!item) return res.status(404).send('Not found');
        const parsed = parseDataUrl(item.image);
        if (parsed) {
            res.set('Content-Type', parsed.mimeType);
            res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable');
            return res.send(parsed.buffer);
        }
        if (item.image && item.image.startsWith('http')) {
            return res.redirect(302, item.image);
        }
        return res.status(404).send('Image not found');
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/carousel', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        const id = await getNextId(CarouselItem);
        const item = new CarouselItem({ id, ...req.body });
        await item.save();
        res.json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/carousel/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        const item = await CarouselItem.findOneAndUpdate({ id: Number(req.params.id) }, req.body, { new: true });
        res.json(item);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/carousel/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        await CarouselItem.findOneAndDelete({ id: Number(req.params.id) });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== VISIT STATS ROUTES ====================
app.post('/api/visit_stats', async (req, res) => {
    try {
        const id = await getNextId(VisitStat);
        const stat = new VisitStat({ id, ...req.body });
        await stat.save();
        res.json(stat);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/visit_stats', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const stats = await VisitStat.find();
        res.json(stats);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== REVIEWS ROUTES ====================
app.get('/api/reviews', async (req, res) => {
    try {
        const reviews = await Review.aggregate([
            {
                $lookup: {
                    from: "products",
                    localField: "product_id",
                    foreignField: "id",
                    as: "products"
                }
            },
            { $unwind: { path: "$products", preserveNullAndEmptyArrays: true } },
            { $sort: { created_at: -1 } }
        ]);
        res.json(reviews);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/reviews/summary', async (req, res) => {
    try {
        const summaries = await Review.aggregate([
            {
                $group: {
                    _id: "$product_id",
                    reviewCount: { $sum: 1 },
                    rating: { $avg: "$rating" }
                }
            },
            {
                $project: {
                    _id: 0,
                    product_id: "$_id",
                    reviewCount: 1,
                    rating: 1
                }
            }
        ]);

        setPublicCache(res, 300, 600);
        res.json(summaries);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/reviews/product/:id', async (req, res) => {
    try {
        const reviews = await Review.find({ product_id: Number(req.params.id) }).sort({ created_at: -1 });
        res.json(reviews);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/reviews', async (req, res) => {
    try {
        const id = await getNextId(Review);
        const review = new Review({ id, ...req.body });
        await review.save();
        res.json(review);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/reviews/:id', requireRole('moderator', 'admin', 'super_admin'), async (req, res) => {
    try {
        await Review.findOneAndDelete({ id: Number(req.params.id) });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== ORDER ROUTES ====================
app.post('/api/orders', async (req, res) => {
    try {
        const { customerName, customerPhone, customerTelegram, message, items } = req.body;

        if (!customerName || !customerPhone || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'Customer name, phone and order items are required' });
        }

        const normalizedItems = items.map((item) => ({
            product_id: Number(item.productId),
            product_name: item.productName,
            unit: item.unit || 'piece',
            quantity: Number(item.quantity || 1),
            amount_grams: item.amountGrams !== undefined ? Number(item.amountGrams) : undefined
        })).filter((item) => item.product_id && item.product_name);

        if (normalizedItems.length === 0) {
            return res.status(400).json({ error: 'Order items are invalid' });
        }

        const id = await getNextId(Order);
        const order = new Order({
            id,
            customer_name: customerName,
            customer_phone: customerPhone,
            customer_telegram: customerTelegram || '',
            message: message || '',
            items: normalizedItems
        });

        await order.save();

        let telegram = { sent: 0, skipped: true };
        try {
            telegram = await telegramBot.notifyOrder(order);
        } catch (notifyError) {
            console.error('Telegram order notification error:', notifyError);
        }

        res.json({ order, telegram });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/orders', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const orders = await Order.find().sort({ created_at: -1 });
        res.json(orders);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ==================== LIVE CHAT & TELEGRAM WEBHOOK ROUTES ====================

const sanitizeReplyTo = (replyTo) => {
    if (!replyTo || !replyTo.id) return null;
    return {
        id: Number(replyTo.id),
        sender: replyTo.sender === 'admin' ? 'admin' : 'customer',
        sender_name: String(replyTo.senderName || replyTo.sender_name || '').trim().slice(0, 80),
        text: String(replyTo.text || '').trim().slice(0, 180)
    };
};

// Refresh session preview text from latest non-deleted message
const refreshSessionPreview = async (sessionId) => {
    const latest = await ChatMessage.findOne({ session_id: sessionId, is_deleted: { $ne: true } })
        .sort({ id: -1 })
        .lean();
    if (latest) {
        const preview = latest.product?.name
            ? `[${latest.product.name}] ${latest.text || ''}`
            : (latest.text || '');
        await ChatSession.updateOne(
            { id: sessionId },
            {
                $set: {
                    last_message_text: preview.slice(0, 240),
                    last_message_sender: latest.sender,
                    last_message_at: latest.created_at
                }
            }
        );
    } else {
        await ChatSession.updateOne(
            { id: sessionId },
            { $set: { last_message_text: "Xabar o'chirildi" } }
        );
    }
};

// Customer sends a message (creates a new session automatically if no valid sessionToken is sent)
app.post('/api/chats/messages', async (req, res) => {
    try {
        const {
            sessionToken,
            customerName,
            customerPhone,
            customerTelegram,
            pageUrl,
            text,
            product,
            replyTo
        } = req.body || {};

        const cleanText = String(text || '').trim().slice(0, 2000);
        const cleanProduct = product && product.name
            ? {
                id: Number(product.id) || null,
                name: String(product.name).trim().slice(0, 200),
                image: typeof product.image === 'string' && product.image.startsWith('http') ? product.image.slice(0, 500) : '',
                brand: String(product.brand || '').trim().slice(0, 100)
            }
            : null;

        if (!cleanText && !cleanProduct) {
            return res.status(400).json({ error: 'Xabar matni yoki mahsulot kerak.' });
        }

        const rateKey = sessionToken || req.ip || 'anon';
        if (isChatRateLimited(rateKey)) {
            return res.status(429).json({ error: 'Juda tez yozilyapti. Bir necha soniyadan keyin urinib ko\'ring.' });
        }

        let session = null;
        if (sessionToken) {
            session = await ChatSession.findOne({ session_token: String(sessionToken) });
        }

        if (!session) {
            const cleanName = String(customerName || '').trim().slice(0, 80);
            const cleanPhone = String(customerPhone || '').trim().slice(0, 40);
            const cleanTg = String(customerTelegram || '').trim().slice(0, 80);
            const sessionId = await getNextId(ChatSession);
            session = new ChatSession({
                id: sessionId,
                session_token: crypto.randomBytes(18).toString('hex'),
                customer_name: cleanName || 'Mehmon',
                customer_phone: cleanPhone,
                customer_telegram: cleanTg,
                page_url: String(pageUrl || '').slice(0, 200),
                status: 'open',
                unread_admin: 0,
                unread_customer: 0
            });
        } else {
            if (customerName) session.customer_name = String(customerName).trim().slice(0, 80);
            if (customerPhone) session.customer_phone = String(customerPhone).trim().slice(0, 40);
            if (customerTelegram) session.customer_telegram = String(customerTelegram).trim().slice(0, 80);
            if (pageUrl) session.page_url = String(pageUrl).slice(0, 200);
            session.status = 'open';
        }

        const finalMsgText = cleanText || (cleanProduct ? `${cleanProduct.name} haqida ma'lumot olmoqchiman` : '');
        const msgId = await getNextId(ChatMessage);
        const msg = new ChatMessage({
            id: msgId,
            session_id: session.id,
            sender: 'customer',
            text: finalMsgText,
            product: cleanProduct,
            reply_to: sanitizeReplyTo(replyTo),
            created_at: new Date()
        });

        session.last_message_text = cleanProduct
            ? `[${cleanProduct.name}] ${finalMsgText}`.slice(0, 240)
            : finalMsgText.slice(0, 240);
        session.last_message_sender = 'customer';
        session.last_message_at = msg.created_at;
        session.unread_admin = (session.unread_admin || 0) + 1;
        await session.save();
        await msg.save();

        // Forward to Telegram admins and store message_id mappings for seamless 2-way Reply
        try {
            const tgResult = await telegramBot.notifyChatMessage(session, msg);
            if (Array.isArray(tgResult?.refs) && tgResult.refs.length > 0) {
                msg.telegram_refs = tgResult.refs;
                await msg.save();
            }
        } catch (tgErr) {
            console.error('Telegram chat forward error:', tgErr.message);
        }

        res.json({
            session: {
                id: session.id,
                session_token: session.session_token,
                customer_name: session.customer_name,
                customer_phone: session.customer_phone,
                customer_telegram: session.customer_telegram,
                status: session.status,
                unread_admin: session.unread_admin,
                unread_customer: session.unread_customer
            },
            message: {
                id: msg.id,
                session_id: msg.session_id,
                sender: msg.sender,
                admin_name: msg.admin_name,
                admin_source: msg.admin_source,
                text: msg.text,
                product: msg.product,
                reply_to: msg.reply_to,
                reactions: msg.reactions || [],
                edited_at: msg.edited_at || null,
                is_deleted: Boolean(msg.is_deleted),
                created_at: msg.created_at
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Customer fetches own session + messages (lightweight polling with ?afterId=)
app.get('/api/chats/session/:token', async (req, res) => {
    try {
        const token = String(req.params.token || '').trim();
        if (!token) return res.status(400).json({ error: 'Token required' });

        const session = await ChatSession.findOne({ session_token: token })
            .select('-__v')
            .lean();
        if (!session) return res.status(404).json({ error: 'Session not found' });

        const afterId = Number(req.query.afterId || 0);
        const query = { session_id: session.id };
        if (afterId > 0) query.id = { $gt: afterId };

        const messages = await ChatMessage.find(query)
            .select('-telegram_refs -__v -_id')
            .sort({ id: 1 })
            .lean();

        // Sync reactions, edits, and deletions on older messages in one lightweight query
        const syncDocs = await ChatMessage.find({
            session_id: session.id,
            $or: [
                { 'reactions.0': { $exists: true } },
                { edited_at: { $ne: null } },
                { is_deleted: true }
            ]
        })
            .select('id reactions text edited_at is_deleted -_id')
            .lean();
        const messageUpdates = {};
        const reactionsByMessage = {};
        for (const doc of syncDocs) {
            messageUpdates[doc.id] = {
                reactions: doc.reactions || [],
                text: doc.text,
                edited_at: doc.edited_at || null,
                is_deleted: Boolean(doc.is_deleted)
            };
            if (doc.reactions?.length) {
                reactionsByMessage[doc.id] = doc.reactions;
            }
        }

        res.set('Cache-Control', 'no-store');
        res.json({
            session: {
                id: session.id,
                session_token: session.session_token,
                customer_name: session.customer_name,
                customer_phone: session.customer_phone,
                customer_telegram: session.customer_telegram,
                status: session.status,
                unread_admin: session.unread_admin,
                unread_customer: session.unread_customer
            },
            messages,
            reactionsByMessage,
            messageUpdates
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/chats/session/:token/read', async (req, res) => {
    try {
        await ChatSession.updateOne(
            { session_token: String(req.params.token || '') },
            { $set: { unread_customer: 0 } }
        );
        res.json({ ok: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Admin unread count badge
app.get('/api/chats/unread-count', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const agg = await ChatSession.aggregate([
            { $match: { unread_admin: { $gt: 0 } } },
            { $group: { _id: null, total: { $sum: '$unread_admin' }, chats: { $sum: 1 } } }
        ]);
        res.set('Cache-Control', 'no-store');
        res.json({
            unreadMessages: agg[0]?.total || 0,
            unreadChats: agg[0]?.chats || 0
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Admin list all chat sessions
app.get('/api/chats', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const filter = {};
        if (req.query.status === 'open' || req.query.status === 'closed') {
            filter.status = req.query.status;
        } else if (req.query.status === 'unread') {
            filter.unread_admin = { $gt: 0 };
        }
        const sessions = await ChatSession.find(filter)
            .select('-session_token -__v -_id')
            .sort({ last_message_at: -1 })
            .limit(200)
            .lean();

        const totalUnread = sessions.reduce((sum, s) => sum + (s.unread_admin || 0), 0);
        res.set('Cache-Control', 'no-store');
        res.json({ sessions, totalUnread });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Admin gets messages for one chat (clears unread_admin)
app.get('/api/chats/:id/messages', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const sessionId = Number(req.params.id);
        const session = await ChatSession.findOne({ id: sessionId })
            .select('-session_token -__v -_id')
            .lean();
        if (!session) return res.status(404).json({ error: 'Chat not found' });

        if (session.unread_admin > 0) {
            await ChatSession.updateOne({ id: sessionId }, { $set: { unread_admin: 0 } });
            session.unread_admin = 0;
        }

        const messages = await ChatMessage.find({ session_id: sessionId })
            .select('-telegram_refs -__v -_id')
            .sort({ id: 1 })
            .lean();

        res.set('Cache-Control', 'no-store');
        res.json({ session, messages });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Admin replies from Web Admin Panel
app.post('/api/chats/:id/reply', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const sessionId = Number(req.params.id);
        const { adminName, text, replyTo } = req.body || {};
        const cleanText = String(text || '').trim().slice(0, 2000);
        if (!cleanText) return res.status(400).json({ error: 'Javob matni bo\'sh bo\'lishi mumkin emas.' });

        const session = await ChatSession.findOne({ id: sessionId });
        if (!session) return res.status(404).json({ error: 'Chat topilmadi.' });

        const msgId = await getNextId(ChatMessage);
        const msg = new ChatMessage({
            id: msgId,
            session_id: session.id,
            sender: 'admin',
            admin_name: String(adminName || 'Admin').slice(0, 80),
            admin_source: 'web',
            text: cleanText,
            reply_to: sanitizeReplyTo(replyTo),
            created_at: new Date()
        });
        await msg.save();

        session.last_message_text = cleanText.slice(0, 240);
        session.last_message_sender = 'admin';
        session.last_message_at = msg.created_at;
        session.unread_customer = (session.unread_customer || 0) + 1;
        session.unread_admin = 0;
        session.status = 'open';
        await session.save();

        // Notify Telegram admins so no one accidentally double-replies
        try {
            await telegramBot.notifyAdminWebReply(session, msg.admin_name, cleanText);
        } catch (err) {
            console.warn('Telegram web-reply sync warning:', err.message);
        }

        res.json({
            message: {
                id: msg.id,
                session_id: msg.session_id,
                sender: msg.sender,
                admin_name: msg.admin_name,
                admin_source: msg.admin_source,
                text: msg.text,
                product: msg.product,
                reply_to: msg.reply_to,
                reactions: msg.reactions || [],
                edited_at: msg.edited_at || null,
                is_deleted: Boolean(msg.is_deleted),
                created_at: msg.created_at
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Edit own message (customer via sessionToken OR verified admin)
app.patch('/api/chats/messages/:messageId', async (req, res) => {
    try {
        const messageId = Number(req.params.messageId);
        const { text, sessionToken, role } = req.body || {};
        const cleanText = String(text || '').trim().slice(0, 2000);
        if (!cleanText) return res.status(400).json({ error: 'Xabar matni bo\'sh bo\'lishi mumkin emas.' });

        const msg = await ChatMessage.findOne({ id: messageId });
        if (!msg || msg.is_deleted) return res.status(404).json({ error: 'Xabar topilmadi.' });

        if (role === 'admin') {
            const authUser = await resolveAuthUser(req);
            if (!authUser) return res.status(401).json({ error: 'Authentication required' });
            if (!['admin', 'super_admin'].includes(authUser.role)) return res.status(403).json({ error: 'Forbidden' });
            if (msg.sender !== 'admin') return res.status(403).json({ error: 'Faqat o\'z xabaringizni tahrirlashingiz mumkin.' });
        } else {
            const session = await ChatSession.findOne({
                id: msg.session_id,
                session_token: String(sessionToken || '')
            }).select('id').lean();
            if (!session || msg.sender !== 'customer') {
                return res.status(403).json({ error: 'Faqat o\'z xabaringizni tahrirlashingiz mumkin.' });
            }
        }

        msg.text = cleanText;
        msg.edited_at = new Date();
        await msg.save();
        await refreshSessionPreview(msg.session_id);

        res.json({
            message: {
                id: msg.id,
                text: msg.text,
                edited_at: msg.edited_at,
                is_deleted: Boolean(msg.is_deleted)
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Delete own message (soft-delete so both sides sync cleanly)
app.delete('/api/chats/messages/:messageId', async (req, res) => {
    try {
        const messageId = Number(req.params.messageId);
        const { sessionToken, role } = req.body || req.query || {};

        const msg = await ChatMessage.findOne({ id: messageId });
        if (!msg) return res.status(404).json({ error: 'Xabar topilmadi.' });

        if (role === 'admin') {
            const authUser = await resolveAuthUser(req);
            if (!authUser) return res.status(401).json({ error: 'Authentication required' });
            if (!['admin', 'super_admin'].includes(authUser.role)) return res.status(403).json({ error: 'Forbidden' });
            if (msg.sender !== 'admin') return res.status(403).json({ error: 'Faqat o\'z xabaringizni o\'chirishingiz mumkin.' });
        } else {
            const session = await ChatSession.findOne({
                id: msg.session_id,
                session_token: String(sessionToken || '')
            }).select('id').lean();
            if (!session || msg.sender !== 'customer') {
                return res.status(403).json({ error: 'Faqat o\'z xabaringizni o\'chirishingiz mumkin.' });
            }
        }

        msg.is_deleted = true;
        msg.text = '';
        msg.product = null;
        msg.reactions = [];
        await msg.save();
        await refreshSessionPreview(msg.session_id);

        res.json({ messageId: msg.id, is_deleted: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Toggle Telegram-style emoji reaction on a chat message (customer or admin)
const ALLOWED_CHAT_REACTIONS = new Set(['❤️', '👍', '🔥', '👏', '😂', '😮', '🙏']);

app.post('/api/chats/messages/:messageId/react', async (req, res) => {
    try {
        const messageId = Number(req.params.messageId);
        const { emoji, sessionToken, role, actorName } = req.body || {};

        if (!ALLOWED_CHAT_REACTIONS.has(emoji)) {
            return res.status(400).json({ error: 'Noto\'g\'ri reaksiya belgisi.' });
        }

        const msg = await ChatMessage.findOne({ id: messageId });
        if (!msg) return res.status(404).json({ error: 'Xabar topilmadi.' });

        let actor = '';
        let label = '';
        if (role === 'admin') {
            const authUser = await resolveAuthUser(req);
            if (!authUser) return res.status(401).json({ error: 'Authentication required' });
            if (!['admin', 'super_admin'].includes(authUser.role)) return res.status(403).json({ error: 'Forbidden' });
            const cleanAdmin = String(actorName || authUser.first_name || 'Admin').trim().slice(0, 60) || 'Admin';
            actor = `admin:${cleanAdmin.toLowerCase()}`;
            label = cleanAdmin;
        } else {
            const session = await ChatSession.findOne({
                id: msg.session_id,
                session_token: String(sessionToken || '')
            }).select('customer_name').lean();
            if (!session) return res.status(403).json({ error: 'Ruxsat berilmadi.' });
            actor = 'customer';
            label = session.customer_name || 'Mijoz';
        }

        const current = Array.isArray(msg.reactions) ? [...msg.reactions] : [];
        const existingIdx = current.findIndex((r) => r.actor === actor);

        if (existingIdx >= 0 && current[existingIdx].emoji === emoji) {
            // Same emoji clicked again -> toggle off (like Telegram)
            current.splice(existingIdx, 1);
        } else if (existingIdx >= 0) {
            // Switch to new emoji
            current[existingIdx] = { emoji, actor, label };
        } else {
            current.push({ emoji, actor, label });
        }

        msg.reactions = current;
        await msg.save();

        res.json({ messageId: msg.id, reactions: msg.reactions });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Admin updates chat status (open / closed)
app.patch('/api/chats/:id/status', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const sessionId = Number(req.params.id);
        const status = req.body?.status === 'closed' ? 'closed' : 'open';
        const session = await ChatSession.findOneAndUpdate(
            { id: sessionId },
            { $set: { status, ...(status === 'closed' ? { unread_admin: 0 } : {}) } },
            { new: true }
        ).select('-session_token -__v -_id').lean();

        if (!session) return res.status(404).json({ error: 'Chat not found' });
        res.json({ session });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Telegram Webhook receiver (enables 24/7 two-way Telegram replies on Vercel Serverless)
app.post('/api/telegram/webhook', async (req, res) => {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (expectedSecret) {
        const receivedSecret = req.get('x-telegram-bot-api-secret-token');
        if (receivedSecret !== expectedSecret) {
            return res.status(401).json({ error: 'Invalid webhook secret token' });
        }
    }
    try {
        await telegramBot.handleWebhookUpdate(req.body);
    } catch (error) {
        console.error('Telegram webhook handling error:', error.message);
    }
    res.status(200).json({ ok: true });
});

app.get('/api/telegram/webhook-info', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const info = await telegramBot.getWebhookInfo();
        res.json(info);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/telegram/setup-webhook', requireRole('admin', 'super_admin'), async (req, res) => {
    try {
        const baseUrl = req.body?.url || `https://${req.get('host')}/api/telegram/webhook`;
        const secretToken = req.body?.secretToken || process.env.TELEGRAM_WEBHOOK_SECRET || undefined;
        const result = await telegramBot.setWebhook(baseUrl, secretToken);
        res.json({ url: baseUrl, secretConfigured: Boolean(secretToken), result });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    const PORT = process.env.PORT || 8000;
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
        const shouldStartBot = process.env.TELEGRAM_BOT_TOKEN && process.env.START_TELEGRAM_BOT_IN_SERVER !== 'false';
        if (shouldStartBot) {
            console.log('Starting Telegram bot polling...');
            telegramBot.start();
        } else {
            console.log('Telegram bot polling skipped (token missing or START_TELEGRAM_BOT_IN_SERVER=false).');
        }
    });
}

export default app;
