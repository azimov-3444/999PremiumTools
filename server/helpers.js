/* global process */
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { Counter, ChatSession, ChatMessage, Order, User, AuthCode, TelegramAdmin } from './models.js';

const parseEnvIdList = (value = '') =>
    String(value || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

export const normalizePhone = (phone = '') => String(phone || '').replace(/\D+/g, '');

export const ORDER_STATUS_META = {
    new: { label: 'Yangi', emoji: '🟡' },
    contacted: { label: 'Tasdiq kutilmoqda', emoji: '📞' },
    awaiting_confirmation: { label: 'Klient tasdiqi kutilmoqda', emoji: '📞' },
    preparing: { label: "Yig'ilmoqda", emoji: '📦' },
    shipped: { label: "Yo'lda", emoji: '🚚' },
    delivered: { label: 'Yetkazildi', emoji: '✅' },
    completed: { label: 'Klient tasdiqladi', emoji: '🏁' },
    done: { label: 'Yakunlandi', emoji: '🏁' },
    cancelled: { label: 'Bekor qilindi', emoji: '❌' }
};

export const ADMIN_SETTABLE_ORDER_STATUSES = [
    'awaiting_confirmation',
    'preparing',
    'shipped',
    'delivered',
    'cancelled'
];

/**
 * Updates an order's status (called by Telegram bot inline buttons or admin API)
 * and appends a history entry. Also returns linked customer's telegram_chat_id if present.
 */
export const handleTelegramOrderStatusChange = async ({ orderId, status, adminName = 'Admin' }) => {
    try {
        if (!ADMIN_SETTABLE_ORDER_STATUSES.includes(status)) {
            return { ok: false, error: 'Noto‘g‘ri status' };
        }
        const order = await Order.findOne({ id: Number(orderId) });
        if (!order) {
            return { ok: false, error: 'Buyurtma topilmadi' };
        }

        order.status = status;
        order.handled_by = String(adminName || 'Admin').slice(0, 80);
        order.status_history = Array.isArray(order.status_history) ? order.status_history : [];
        order.status_history.push({
            status,
            changed_by: order.handled_by,
            at: new Date()
        });
        await order.save();

        let customerTelegramChatId = '';
        if (order.user_id) {
            const owner = await User.findOne({ id: order.user_id }).select('telegram_chat_id').lean();
            if (owner?.telegram_chat_id) customerTelegramChatId = String(owner.telegram_chat_id);
        }

        return { ok: true, order, customerTelegramChatId };
    } catch (error) {
        console.error('Order status change error:', error);
        return { ok: false, error: error.message };
    }
};

/**
 * Approves a pending website 1-click Telegram login code and creates/links the User account.
 */
export const handleTelegramCustomerAuth = async ({ code, from = {}, chatId }) => {
    try {
        const cleanCode = String(code || '').trim();
        if (!cleanCode) return { ok: false, error: 'Kod topilmadi' };

        const authCode = await AuthCode.findOne({
            code: cleanCode,
            type: 'telegram_login',
            status: 'pending'
        });

        if (!authCode || authCode.expires_at < new Date()) {
            return { ok: false, error: 'Kirish kodi eskirgan yoki ishlatilgan. Saytdan qaytadan urinib ko‘ring.' };
        }

        const tgChatId = String(chatId);
        const tgUsername = from.username ? `@${from.username}` : '';
        const firstName = String(from.first_name || 'Mijoz').trim().slice(0, 80);
        const lastName = String(from.last_name || '').trim().slice(0, 80);

        let user = await User.findOne({ telegram_chat_id: tgChatId });
        if (!user && tgUsername) {
            user = await User.findOne({ telegram: new RegExp(`^${tgUsername.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
        }

        // Check if this Telegram user is a configured bot Owner or Admin
        const ownerIds = parseEnvIdList(process.env.TELEGRAM_BOT_OWNER_IDS);
        const envAdminIds = parseEnvIdList(process.env.TELEGRAM_ADMIN_CHAT_IDS);
        const dbAdmin = await TelegramAdmin.findOne({ chat_id: tgChatId }).lean();
        const isTgOwner = ownerIds.includes(tgChatId) || Boolean(dbAdmin?.is_owner);
        const isTgAdmin = isTgOwner || envAdminIds.includes(tgChatId) || Boolean(dbAdmin);

        let isNewUser = false;
        if (!user) {
            isNewUser = true;
            const randomPassword = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
            user = new User({
                id: uuidv4(),
                email: `tg_${tgChatId}@telegram.999tools.local`,
                first_name: firstName,
                last_name: lastName,
                password: randomPassword,
                telegram: tgUsername,
                telegram_chat_id: tgChatId,
                role: isTgOwner ? 'super_admin' : isTgAdmin ? 'admin' : 'user'
            });
            await user.save();
        } else {
            let changed = false;
            if (!user.telegram_chat_id) {
                user.telegram_chat_id = tgChatId;
                changed = true;
            }
            if (!user.telegram && tgUsername) {
                user.telegram = tgUsername;
                changed = true;
            }
            if (isTgOwner && user.role !== 'super_admin') {
                user.role = 'super_admin';
                changed = true;
            } else if (isTgAdmin && user.role === 'user') {
                user.role = 'admin';
                changed = true;
            }
            if (changed) await user.save();
        }

        authCode.status = 'approved';
        authCode.user_id = user.id;
        authCode.telegram_chat_id = tgChatId;
        authCode.telegram_username = tgUsername;
        authCode.first_name = firstName;
        authCode.last_name = lastName;
        await authCode.save();

        return { ok: true, user, isNewUser };
    } catch (error) {
        console.error('Telegram customer auth error:', error);
        return { ok: false, error: 'Tizim xatoligi yuz berdi' };
    }
};

/**
 * Saves a customer's Telegram-shared contact phone number onto their linked User profile.
 */
export const handleTelegramCustomerContact = async ({ chatId, phoneNumber }) => {
    try {
        const tgChatId = String(chatId || '').trim();
        const rawPhone = String(phoneNumber || '').trim();
        if (!tgChatId || !rawPhone) return { ok: false };

        const formattedPhone = rawPhone.startsWith('+') ? rawPhone : `+${rawPhone.replace(/\D+/g, '')}`;
        const user = await User.findOne({ telegram_chat_id: tgChatId });
        if (!user) return { ok: false };

        user.phone = formattedPhone;
        await user.save();
        return { ok: true, phone: formattedPhone };
    } catch (error) {
        console.error('Telegram contact save error:', error);
        return { ok: false };
    }
};

/**
 * Atomic auto-increment ID generator backed by the MongoDB `counters` collection.
 * Eliminates duplicate-key race conditions under concurrent requests.
 */
export const getNextId = async (Model) => {
    const key = Model?.collection?.name || Model?.modelName;
    if (!key) {
        throw new Error('getNextId requires a valid Mongoose model');
    }

    const existingCounter = await Counter.findOneAndUpdate(
        { _id: key },
        { $inc: { seq: 1 } },
        { new: true }
    );
    if (existingCounter) {
        return existingCounter.seq;
    }

    // First-time seed for existing collections
    const highest = await Model.findOne().sort('-id').select('id').lean();
    const initialSeq = highest && Number.isFinite(Number(highest.id)) ? Number(highest.id) : 0;

    await Counter.findOneAndUpdate(
        { _id: key },
        { $setOnInsert: { seq: initialSeq } },
        { upsert: true, new: true }
    );

    const incremented = await Counter.findOneAndUpdate(
        { _id: key },
        { $inc: { seq: 1 } },
        { new: true }
    );
    return incremented.seq;
};

/**
 * Saves a Telegram admin Reply straight into the matching website customer chat.
 * Shared between the Express server and standalone telegrambot process.
 */
export const handleTelegramAdminChatReply = async ({
    telegramChatId,
    replyToMessageId,
    replyToText,
    adminName,
    text
}) => {
    try {
        let sessionId = null;

        // 1. Exact lookup via stored Telegram message_id mapping
        const matchedMsg = await ChatMessage.findOne({
            telegram_refs: {
                $elemMatch: {
                    chat_id: String(telegramChatId),
                    message_id: Number(replyToMessageId)
                }
            }
        }).select('session_id').lean();

        if (matchedMsg?.session_id) {
            sessionId = matchedMsg.session_id;
        } else if (replyToText) {
            // 2. Fallback: extract Chat #ID from replied notification caption/text
            const m = replyToText.match(/Chat\s*#(\d+)/i);
            if (m) sessionId = Number(m[1]);
        }

        if (!sessionId) return { matched: false };

        const session = await ChatSession.findOne({ id: sessionId });
        if (!session) return { matched: false };

        const msgId = await getNextId(ChatMessage);
        const msg = new ChatMessage({
            id: msgId,
            session_id: session.id,
            sender: 'admin',
            admin_name: String(adminName || 'Admin').slice(0, 80),
            admin_source: 'telegram',
            text: String(text || '').slice(0, 2000),
            created_at: new Date()
        });
        await msg.save();

        session.last_message_text = msg.text.slice(0, 240);
        session.last_message_sender = 'admin';
        session.last_message_at = msg.created_at;
        session.unread_customer = (session.unread_customer || 0) + 1;
        session.unread_admin = 0;
        session.status = 'open';
        await session.save();

        return { matched: true, sessionId: session.id, messageId: msg.id };
    } catch (error) {
        console.error('Telegram admin reply error:', error);
        return { matched: false };
    }
};

/**
 * Legacy client-side 32-bit hash matching src/utils/passwordUtils.js exactly.
 * Used solely for transparent login migration to bcrypt.
 */
export const legacyHashPassword = (password) => {
    let hash = 0;
    const str = String(password) + 'SALT_999_PREMIUM_TOOLS';

    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }

    return globalThis.Buffer.from(hash.toString(), 'latin1').toString('base64');
};
