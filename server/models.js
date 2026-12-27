import mongoose from 'mongoose';

const SavedAddressSchema = new mongoose.Schema({
    id: { type: String, required: true },
    label: { type: String, default: '' },
    address: { type: String, required: true },
    is_default: { type: Boolean, default: false }
}, { _id: false });

const CloudCartItemSchema = new mongoose.Schema({
    productId: { type: Number, required: true },
    quantity: { type: Number, default: 1 },
    amountGrams: Number
}, { _id: false });

const UserSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true }, // Mapped from Supabase UUID
    email: { type: String, required: true, unique: true },
    first_name: String,
    last_name: String,
    password: { type: String, required: true },
    phone: { type: String, default: '' },
    telegram: { type: String, default: '' },
    telegram_chat_id: { type: String, default: '', index: true },
    company_name: { type: String, default: '' },
    saved_addresses: { type: [SavedAddressSchema], default: [] },
    favourites: { type: [Number], default: [] },
    cart: { type: [CloudCartItemSchema], default: [] },
    two_fa_enabled: { type: Boolean, default: false },
    two_fa_password: { type: String, default: '' },
    two_fa_hint: { type: String, default: '' },
    role: { type: String, default: 'user', enum: ['user', 'moderator', 'admin', 'super_admin'] },
    created_at: { type: Date, default: Date.now }
});

const CategorySchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    name: { type: String, required: true },
    name_uz: String,
    name_ru: String,
    name_en: String,
    created_at: { type: Date, default: Date.now }
});

const ProductSchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    name: { type: String, required: true },
    name_uz: String,
    name_ru: String,
    name_en: String,
    price: { type: Number, required: true },
    category_id: { type: Number },
    image: String,
    images: [{ url: String, is_primary: Boolean }],
    stock: { type: Number, default: 0 },
    in_stock: { type: Boolean, default: true },
    featured: { type: Boolean, default: false },
    best_seller: { type: Boolean, default: false },
    discount: { type: Number, default: 0 },
    unit: { type: String, default: 'piece' },
    description: String,
    description_uz: String,
    description_ru: String,
    description_en: String,
    created_at: { type: Date, default: Date.now }
});

const ReviewSchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    product_id: { type: Number },
    user_name: { type: String, required: true },
    user_email: String,
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true },
    created_at: { type: Date, default: Date.now }
});

const CarouselItemSchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    title: { type: String, required: true },
    title_uz: String,
    title_ru: String,
    title_en: String,
    description: String,
    description_uz: String,
    description_ru: String,
    description_en: String,
    image: { type: String, required: true },
    button_text: String,
    button_text_uz: String,
    button_text_ru: String,
    button_text_en: String,
    link: String,
    created_at: { type: Date, default: Date.now }
});

const VisitStatSchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    session_id: { type: String, required: true },
    path: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
});

const OrderItemSchema = new mongoose.Schema({
    product_id: { type: Number, required: true },
    product_name: { type: String, required: true },
    unit: { type: String, default: 'piece' },
    quantity: { type: Number, default: 1 },
    amount_grams: Number
}, { _id: false });

const OrderStatusHistorySchema = new mongoose.Schema({
    status: { type: String, required: true },
    changed_by: { type: String, default: '' },
    at: { type: Date, default: Date.now }
}, { _id: false });

const TelegramRefSchema = new mongoose.Schema({
    chat_id: String,
    message_id: Number
}, { _id: false });

const OrderSchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    user_id: { type: String, default: '', index: true },
    customer_name: { type: String, required: true },
    customer_phone: { type: String, required: true },
    customer_telegram: String,
    delivery_address: { type: String, default: '' },
    message: String,
    items: [OrderItemSchema],
    status: {
        type: String,
        default: 'new',
        enum: ['new', 'contacted', 'awaiting_confirmation', 'preparing', 'shipped', 'delivered', 'completed', 'done', 'cancelled']
    },
    handled_by: { type: String, default: '' },
    status_history: { type: [OrderStatusHistorySchema], default: [] },
    customer_confirmed: { type: Boolean, default: false },
    customer_confirmed_at: { type: Date, default: null },
    telegram_refs: { type: [TelegramRefSchema], default: [] },
    created_at: { type: Date, default: Date.now }
});

const TelegramAdminSchema = new mongoose.Schema({
    id: { type: Number, unique: true },
    chat_id: { type: String, required: true, unique: true },
    name: String,
    added_by: String,
    is_owner: { type: Boolean, default: false },
    created_at: { type: Date, default: Date.now }
});

// Dedicated binary media store so product listings stay lightweight & images are CDN-cached
const MediaAssetSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    content_type: { type: String, default: 'image/webp' },
    data: { type: Buffer, required: true },
    size: { type: Number },
    updated_at: { type: Date, default: Date.now }
});

// Live Customer Support Chat schemas
const ChatProductSnapshotSchema = new mongoose.Schema({
    id: Number,
    name: String,
    image: String,
    brand: String
}, { _id: false });

const ChatReactionSchema = new mongoose.Schema({
    emoji: { type: String, required: true },
    actor: { type: String, required: true }, // 'customer' | 'admin:<name>'
    label: { type: String, default: '' }
}, { _id: false });

const ChatReplyToSchema = new mongoose.Schema({
    id: Number,
    sender: String,
    sender_name: String,
    text: String
}, { _id: false });

const ChatSessionSchema = new mongoose.Schema({
    id: { type: Number, required: true, unique: true },
    session_token: { type: String, required: true, unique: true, index: true },
    user_id: { type: String, default: '', index: true },
    customer_name: { type: String, default: 'Mehmon' },
    customer_phone: { type: String, default: '' },
    customer_telegram: { type: String, default: '' },
    page_url: { type: String, default: '' },
    status: { type: String, default: 'open', enum: ['open', 'closed'] },
    unread_admin: { type: Number, default: 0 },
    unread_customer: { type: Number, default: 0 },
    last_message_text: { type: String, default: '' },
    last_message_sender: { type: String, default: 'customer' },
    last_message_at: { type: Date, default: Date.now },
    created_at: { type: Date, default: Date.now }
});

const ChatMessageSchema = new mongoose.Schema({
    id: { type: Number, required: true, unique: true },
    session_id: { type: Number, required: true, index: true },
    sender: { type: String, required: true, enum: ['customer', 'admin'] },
    admin_name: { type: String, default: '' },
    admin_source: { type: String, default: '' }, // 'web' | 'telegram'
    text: { type: String, default: '' },
    product: { type: ChatProductSnapshotSchema, default: null },
    reply_to: { type: ChatReplyToSchema, default: null },
    reactions: { type: [ChatReactionSchema], default: [] },
    edited_at: { type: Date, default: null },
    is_deleted: { type: Boolean, default: false },
    telegram_refs: { type: [TelegramRefSchema], default: [] },
    created_at: { type: Date, default: Date.now }
});

const AuthCodeSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true, index: true },
    type: { type: String, required: true, enum: ['telegram_login', 'password_reset'] },
    status: { type: String, default: 'pending', enum: ['pending', 'approved', 'used'] },
    user_id: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    telegram_chat_id: { type: String, default: '' },
    telegram_username: { type: String, default: '' },
    first_name: { type: String, default: '' },
    last_name: { type: String, default: '' },
    expires_at: { type: Date, required: true },
    created_at: { type: Date, default: Date.now }
});

const CounterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 }
});

// Auto-increment sequence values are stored atomically in the `counters` collection via server/helpers.js

export const User = mongoose.model('users', UserSchema);
export const Category = mongoose.model('categories', CategorySchema);
export const Product = mongoose.model('products', ProductSchema);
export const Review = mongoose.model('reviews', ReviewSchema);
export const CarouselItem = mongoose.model('carousel_items', CarouselItemSchema);
export const VisitStat = mongoose.model('visit_stats', VisitStatSchema);
export const Order = mongoose.model('orders', OrderSchema);
export const TelegramAdmin = mongoose.model('telegram_admins', TelegramAdminSchema);
export const MediaAsset = mongoose.model('media_assets', MediaAssetSchema);
export const ChatSession = mongoose.model('chat_sessions', ChatSessionSchema);
export const ChatMessage = mongoose.model('chat_messages', ChatMessageSchema);
export const AuthCode = mongoose.model('auth_codes', AuthCodeSchema);
export const Counter = mongoose.model('counters', CounterSchema);
