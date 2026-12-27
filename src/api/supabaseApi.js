import axios from 'axios';

const DEFAULT_LIVE_API_URL = 'https://999-premium-tools.vercel.app/api';

// Guard against stale legacy Render env vars (e.g. old Netlify VITE_API_URL pointing to onrender.com)
const normalizeApiUrl = (rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed || /onrender\.com/i.test(trimmed)) {
        return DEFAULT_LIVE_API_URL;
    }
    return trimmed.replace(/\/+$/, '');
};

const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);
const FALLBACK_API_URL = normalizeApiUrl(import.meta.env.VITE_FALLBACK_API_URL);
const ORDER_API_URL = normalizeApiUrl(import.meta.env.VITE_ORDER_API_URL || API_URL);

const API_ORIGIN = (() => {
    try {
        return new URL(API_URL).origin;
    } catch {
        return '';
    }
})();

const AUTH_TOKEN_KEY = 'authToken';

export const getAuthToken = () => {
    try {
        const token = localStorage.getItem(AUTH_TOKEN_KEY);
        if (token) return token;
        const savedUser = localStorage.getItem('currentUser');
        if (savedUser) {
            const parsed = JSON.parse(savedUser);
            return parsed?.token || '';
        }
        return '';
    } catch {
        return '';
    }
};

export const setAuthToken = (token) => {
    try {
        if (token) {
            localStorage.setItem(AUTH_TOKEN_KEY, token);
        } else {
            localStorage.removeItem(AUTH_TOKEN_KEY);
        }
    } catch {
        // ignore storage errors
    }
};

export const clearAuthToken = () => {
    try {
        localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
        // ignore storage errors
    }
};

const attachAuthHeader = (config) => {
    const token = getAuthToken();
    if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
};

const api = axios.create({
    baseURL: API_URL,
    timeout: 25000,
});
api.interceptors.request.use(attachAuthHeader);

const fallbackApi = axios.create({
    baseURL: FALLBACK_API_URL,
    timeout: 25000,
});
fallbackApi.interceptors.request.use(attachAuthHeader);

const orderApi = axios.create({
    baseURL: ORDER_API_URL,
    timeout: 25000,
});
orderApi.interceptors.request.use(attachAuthHeader);

// Deduplicate simultaneous identical GET requests (e.g. React StrictMode double effects)
const inflightGets = new Map();

const getPublic = async (endpoint) => {
    if (inflightGets.has(endpoint)) {
        return inflightGets.get(endpoint);
    }

    const request = (async () => {
        try {
            return await api.get(endpoint);
        } catch (error) {
            if (API_URL === FALLBACK_API_URL) throw error;
            console.warn(`Primary API failed for ${endpoint}, using fallback API:`, error.message);
            return fallbackApi.get(endpoint);
        } finally {
            inflightGets.delete(endpoint);
        }
    })();

    inflightGets.set(endpoint, request);
    return request;
};

// Resolve relative /api/... image URLs returned by optimized backend endpoints
const resolveMediaUrl = (url) => {
    if (typeof url !== 'string') return url;
    if (url.startsWith('/api/') && API_ORIGIN) {
        return `${API_ORIGIN}${url}`;
    }
    return url;
};

// Lazy-load Supabase client ONLY when an admin actually uploads an image
let supabaseClientPromise = null;
const getSupabaseClient = async () => {
    if (!supabaseClientPromise) {
        supabaseClientPromise = import('../supabase').then((mod) => mod.supabase);
    }
    return supabaseClientPromise;
};

// Helper to compress image file to small Data URL if Supabase storage fails or is unavailable
export const compressImageFile = async (file, maxWidth = 1200, maxHeight = 1200, quality = 0.8) => {
    if (!file) return '';
    if (typeof file === 'string') return file;

    return new Promise((resolve) => {
        if (typeof window === 'undefined' || !(file instanceof Blob)) {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target?.result || '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                let width = img.width;
                let height = img.height;

                if (width > maxWidth || height > maxHeight) {
                    if (width > height) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    } else {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(dataUrl);
            };
            img.onerror = () => resolve(e.target?.result || '');
            img.src = e.target.result;
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
    });
};

// Helper: Upload image to Supabase Storage (with retry and Data URL fallback)
export const uploadImage = async (file, bucket = 'products') => {
    if (!file) return '';
    if (typeof file === 'string') return file;

    const fileExt = file.name ? file.name.split('.').pop() : 'jpg';
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `${fileName}`;

    let lastError = null;
    const supabase = await getSupabaseClient();

    // Try Supabase storage upload with up to 2 attempts
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const { data, error } = await supabase.storage
                .from(bucket)
                .upload(filePath, file, { upsert: true });

            if (!error && data) {
                const { data: { publicUrl } } = supabase.storage
                    .from(bucket)
                    .getPublicUrl(filePath);
                if (publicUrl) return publicUrl;
            } else if (error) {
                lastError = error;
            }
        } catch (err) {
            lastError = err;
        }

        if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 800));
        }
    }

    console.warn(`Supabase storage error/timeout for bucket '${bucket}', using compressed image data URL fallback:`, lastError);

    // Fallback: compress image file and return base64 Data URL
    const fallbackUrl = await compressImageFile(file);
    if (fallbackUrl) return fallbackUrl;

    throw lastError || new Error("Rasm yuklashda kutilmagan xatolik yuz berdi");
};

// Converters
const normalizeImagesArray = (product) => {
    if (Array.isArray(product.images) && product.images.length > 0) {
        return product.images.map((img) => {
            if (typeof img === 'string') {
                return { url: resolveMediaUrl(img), is_primary: true };
            }
            return { ...img, url: resolveMediaUrl(img?.url) };
        });
    }
    if (product.image) {
        return [{ url: resolveMediaUrl(product.image), is_primary: true }];
    }
    return [];
};

const convertProductToCamelCase = (product) => {
    if (!product) return null;
    return {
        ...product,
        id: product.id,
        categoryId: product.category_id || product.categoryId,
        stock: product.stock,
        inStock: (product.stock !== undefined && product.stock !== null) ? (product.stock > 0) : true,
        price: product.price,
        image: resolveMediaUrl(product.image),
        images: normalizeImagesArray(product),
        discount: product.discount || 0,
        bestSeller: product.best_seller || product.bestSeller || false,
        unit: product.unit || 'piece',
        nameUz: product.name_uz || product.nameUz || product.name || '',
        nameRu: product.name_ru || product.nameRu || product.name || '',
        nameEn: product.name_en || product.nameEn || product.name || '',
        descriptionUz: product.description_uz || product.descriptionUz || product.description || '',
        descriptionRu: product.description_ru || product.descriptionRu || product.description || '',
        descriptionEn: product.description_en || product.descriptionEn || product.description || ''
    };
};

const convertCategoryToCamelCase = (category) => ({
    ...category,
    nameUz: category.name_uz || category.name,
    nameRu: category.name_ru || category.name,
    nameEn: category.name_en || category.name
});

const convertCarouselItemToCamelCase = (item) => ({
    ...item,
    image: resolveMediaUrl(item.image),
    buttonText: item.button_text,
    titleUz: item.title_uz || item.title,
    titleRu: item.title_ru || item.title,
    titleEn: item.title_en || item.title,
    descriptionUz: item.description_uz || item.description,
    descriptionRu: item.description_ru || item.description,
    descriptionEn: item.description_en || item.description,
    buttonTextUz: item.button_text_uz || item.button_text,
    buttonTextRu: item.button_text_ru || item.button_text,
    buttonTextEn: item.button_text_en || item.button_text
});

const convertUserToCamelCase = (user) => ({
    ...user,
    firstName: user.first_name ?? user.firstName ?? '',
    lastName: user.last_name ?? user.lastName ?? '',
    phone: user.phone || '',
    telegram: user.telegram || '',
    telegramChatId: user.telegram_chat_id || user.telegramChatId || '',
    companyName: user.company_name || user.companyName || '',
    savedAddresses: Array.isArray(user.saved_addresses)
        ? user.saved_addresses.map((a) => ({
            id: a.id,
            label: a.label || '',
            address: a.address || '',
            isDefault: Boolean(a.is_default ?? a.isDefault)
        }))
        : [],
    favourites: Array.isArray(user.favourites) ? user.favourites : [],
    cart: Array.isArray(user.cart) ? user.cart : [],
    twoFaEnabled: Boolean(user.two_fa_enabled ?? user.twoFaEnabled),
    twoFaHint: user.two_fa_hint ?? user.twoFaHint ?? '',
    registeredAt: user.created_at
});


// ==================== USER API ====================

export const registerUser = async (userData) => {
    const res = await api.post('/users/register', userData);
    const user = convertUserToCamelCase(res.data[0]);
    if (user?.token) setAuthToken(user.token);
    return user;
};

export const loginUser = async (email, password) => {
    try {
        const res = await api.post('/users/login', { email, password });
        const user = convertUserToCamelCase(res.data);
        if (user?.token) setAuthToken(user.token);
        return user;
    } catch {
        throw new Error('Invalid credentials');
    }
};

export const getAllUsers = async () => {
    const res = await api.get('/users');
    return res.data.map(convertUserToCamelCase);
};

export const updateUserRole = async (email, role) => {
    const res = await api.put('/users/role', { email, role });
    return convertUserToCamelCase(res.data[0]);
};

export const updateUserPassword = async (email, newPassword) => {
    const res = await api.put('/users/password', { email, password: newPassword });
    return convertUserToCamelCase(res.data[0]);
};

// ==================== CATEGORY API ====================

export const getAllCategories = async () => {
    const res = await getPublic('/categories');
    return res.data;
};

export const addCategory = async (categoryData) => {
    let insertData = {};

    if (typeof categoryData === 'string') {
        insertData = { name: categoryData, name_uz: categoryData };
    } else {
        const nameFallback = categoryData.nameUz || categoryData.nameRu || categoryData.nameEn || 'No Name';
        insertData = {
            name: nameFallback,
            name_uz: categoryData.nameUz || null,
            name_ru: categoryData.nameRu || null,
            name_en: categoryData.nameEn || null
        };
    }
    const res = await api.post('/categories', insertData);
    return convertCategoryToCamelCase(res.data);
};

export const updateCategory = async (categoryId, categoryData) => {
    const nameFallback = categoryData.nameUz || categoryData.nameRu || categoryData.nameEn || 'No Name';
    const updateData = {
        name: nameFallback,
        name_uz: categoryData.nameUz || null,
        name_ru: categoryData.nameRu || null,
        name_en: categoryData.nameEn || null
    };

    const res = await api.put(`/categories/${categoryId}`, updateData);
    return convertCategoryToCamelCase(res.data);
};

export const deleteCategory = async (categoryId) => {
    await api.delete(`/categories/${categoryId}`);
};

// ==================== PRODUCT API ====================

// Uses ?lite=1 so the upgraded backend strips duplicate base64 blobs & serves cached image URLs
// (older deployments simply ignore ?lite=1 and return the standard list seamlessly).
export const getAllProducts = async () => {
    const res = await getPublic('/products?lite=1');
    return res.data.map(convertProductToCamelCase);
};

export const addProduct = async (productData) => {
    const insertFields = {
        name: productData.nameUz || productData.name,
        name_uz: productData.nameUz,
        name_ru: productData.nameRu,
        name_en: productData.nameEn,
        price: Number(productData.price),
        category_id: Number(productData.categoryId),
        images: productData.images || [],
        stock: Number(productData.stock),
        description: productData.descriptionUz || productData.description,
        description_uz: productData.descriptionUz,
        description_ru: productData.descriptionRu,
        description_en: productData.descriptionEn,
        discount: Number(productData.discount || 0),
        unit: productData.unit || 'piece'
    };

    const res = await api.post('/products', insertFields);
    return convertProductToCamelCase(res.data);
};

export const updateProductStock = async (productId, stock) => {
    const res = await api.put(`/products/${productId}`, { stock });
    return convertProductToCamelCase(res.data);
};

export const updateProductCategory = async (productId, categoryId) => {
    const res = await api.put(`/products/${productId}`, { category_id: categoryId });
    return convertProductToCamelCase(res.data);
};

export const deleteProduct = async (productId) => {
    await api.delete(`/products/${productId}`);
};

export const getProductById = async (productId) => {
    const numId = Number(productId);
    if (!Number.isInteger(numId) || numId <= 0) return null;
    try {
        const res = await getPublic(`/products/${numId}`);
        return convertProductToCamelCase(res.data);
    } catch (error) {
        if (error?.response?.status === 404) return null;
        throw error;
    }
};

export const updateProduct = async (productId, productData) => {
    const updateFields = {};
    if (productData.nameUz !== undefined) { updateFields.name_uz = productData.nameUz; updateFields.name = productData.nameUz; }
    if (productData.nameRu !== undefined) updateFields.name_ru = productData.nameRu;
    if (productData.nameEn !== undefined) updateFields.name_en = productData.nameEn;
    if (productData.descriptionUz !== undefined) { updateFields.description_uz = productData.descriptionUz; updateFields.description = productData.descriptionUz; }
    if (productData.descriptionRu !== undefined) updateFields.description_ru = productData.descriptionRu;
    if (productData.descriptionEn !== undefined) updateFields.description_en = productData.descriptionEn;
    if (productData.price !== undefined) updateFields.price = Number(productData.price);
    if (productData.categoryId !== undefined) updateFields.category_id = Number(productData.categoryId);
    if (productData.images !== undefined) updateFields.images = productData.images;
    if (productData.stock !== undefined) updateFields.stock = Number(productData.stock);
    if (productData.discount !== undefined) updateFields.discount = Number(productData.discount);
    if (productData.unit !== undefined) updateFields.unit = productData.unit;
    if (productData.bestSeller !== undefined) updateFields.best_seller = Boolean(productData.bestSeller);

    const res = await api.put(`/products/${productId}`, updateFields);
    return convertProductToCamelCase(res.data);
};


// ==================== CAROUSEL API ====================

export const getAllCarouselItems = async () => {
    const res = await getPublic('/carousel?lite=1');
    return res.data.map(convertCarouselItemToCamelCase);
};

export const addCarouselItem = async (itemData) => {
    const data = {
        title: itemData.titleUz || itemData.titleRu || itemData.titleEn || 'No Title',
        description: itemData.descriptionUz || itemData.descriptionRu || itemData.descriptionEn || '',
        image: itemData.image,
        button_text: itemData.buttonTextUz || itemData.buttonTextRu || itemData.buttonTextEn || 'Click',
        link: itemData.link,
        title_uz: itemData.titleUz || null,
        title_ru: itemData.titleRu || null,
        title_en: itemData.titleEn || null,
        description_uz: itemData.descriptionUz || null,
        description_ru: itemData.descriptionRu || null,
        description_en: itemData.descriptionEn || null,
        button_text_uz: itemData.buttonTextUz || null,
        button_text_ru: itemData.buttonTextRu || null,
        button_text_en: itemData.buttonTextEn || null
    };
    const res = await api.post('/carousel', data);
    return convertCarouselItemToCamelCase(res.data);
};

export const deleteCarouselItem = async (itemId) => {
    await api.delete(`/carousel/${itemId}`);
};

export const updateCarouselItem = async (itemId, itemData) => {
    const updateData = {
        title: itemData.titleUz || itemData.titleRu || itemData.titleEn || 'No Title',
        description: itemData.descriptionUz || itemData.descriptionRu || itemData.descriptionEn || '',
        image: itemData.image,
        button_text: itemData.buttonTextUz || itemData.buttonTextRu || itemData.buttonTextEn || 'Click',
        link: itemData.link,
        title_uz: itemData.titleUz || null,
        title_ru: itemData.titleRu || null,
        title_en: itemData.titleEn || null,
        description_uz: itemData.descriptionUz || null,
        description_ru: itemData.descriptionRu || null,
        description_en: itemData.descriptionEn || null,
        button_text_uz: itemData.buttonTextUz || null,
        button_text_ru: itemData.buttonTextRu || null,
        button_text_en: itemData.buttonTextEn || null
    };
    const res = await api.put(`/carousel/${itemId}`, updateData);
    return convertCarouselItemToCamelCase(res.data);
};

// ==================== VISIT STATS API ====================

export const trackVisit = async (sessionId, path) => {
    try {
        await api.post('/visit_stats', { session_id: sessionId, path });
    } catch (error) {
        console.error('Visit tracking error:', error);
    }
};

export const getVisitStats = async () => {
    const res = await api.get('/visit_stats');
    const data = res.data;

    const uniqueSessions = {};
    data.forEach(visit => {
        if (!uniqueSessions[visit.session_id]) {
            uniqueSessions[visit.session_id] = {
                sessionId: visit.session_id,
                firstVisit: visit.timestamp
            };
        } else {
            if (new Date(visit.timestamp) < new Date(uniqueSessions[visit.session_id].firstVisit)) {
                uniqueSessions[visit.session_id].firstVisit = visit.timestamp;
            }
        }
    });

    const uniqueVisitorsArray = Object.values(uniqueSessions);

    return {
        totalVisits: data.length,
        uniqueVisitors: uniqueVisitorsArray,
        pageViews: data
    };
};

// ==================== REVIEWS API ====================

export const getProductReviews = async (productId) => {
    const res = await getPublic(`/reviews/product/${productId}`);
    return res.data;
};

export const getAllReviews = async () => {
    const res = await getPublic('/reviews');
    return res.data;
};

export const getReviewSummaries = async () => {
    try {
        const res = await getPublic('/reviews/summary');
        return res.data;
    } catch (error) {
        console.info('Review summaries are unavailable, trying full reviews:', error.message);
        let reviews = [];

        try {
            reviews = await getAllReviews();
        } catch (reviewsError) {
            console.info('Reviews are unavailable, continuing without review summaries:', reviewsError.message);
            return [];
        }

        const summaryMap = new Map();

        reviews.forEach((review) => {
            const productId = Number(review.product_id);
            const current = summaryMap.get(productId) || { product_id: productId, reviewCount: 0, ratingTotal: 0 };
            current.reviewCount += 1;
            current.ratingTotal += Number(review.rating) || 0;
            summaryMap.set(productId, current);
        });

        return Array.from(summaryMap.values()).map((summary) => ({
            product_id: summary.product_id,
            reviewCount: summary.reviewCount,
            rating: summary.reviewCount > 0 ? summary.ratingTotal / summary.reviewCount : 0
        }));
    }
};

export const addReview = async (reviewData) => {
    const res = await api.post('/reviews', {
        product_id: reviewData.productId,
        user_name: reviewData.userName,
        user_email: reviewData.userEmail || null,
        rating: reviewData.rating,
        comment: reviewData.comment
    });
    return res.data;
};

export const deleteReview = async (reviewId) => {
    await api.delete(`/reviews/${reviewId}`);
};

// ==================== ORDER API ====================

export const createOrder = async (orderData) => {
    try {
        const res = await orderApi.post('/orders', orderData);
        return res.data;
    } catch (error) {
        console.warn('Primary order API failed, trying fallback API...', error.message);
        try {
            const fallbackRes = await fallbackApi.post('/orders', orderData);
            return fallbackRes.data;
        } catch (fallbackError) {
            if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
                throw new Error('Order API is not running.');
            }
            throw fallbackError || error;
        }
    }
};

export const getAverageRating = async (productId) => {
    const reviews = await getProductReviews(productId);
    if (reviews.length === 0) return 0;
    const sum = reviews.reduce((acc, review) => acc + review.rating, 0);
    return sum / reviews.length;
};

// ==================== BEST SELLER API ====================

export const updateProductBestSeller = async (productId, isBestSeller) => {
    const res = await api.put(`/products/${productId}`, { best_seller: isBestSeller });
    return convertProductToCamelCase(res.data);
};

export const getBestSellers = async () => {
    const products = await getAllProducts();
    return products.filter(p => p.bestSeller);
};

//  ==================== DISCOUNT API ====================

export const getDiscountedProducts = async () => {
    const products = await getAllProducts();
    return products.filter(p => p.discount > 0).sort((a, b) => b.discount - a.discount);
};

export const updateProductDiscount = async (productId, discount) => {
    const res = await api.put(`/products/${productId}`, { discount });
    return convertProductToCamelCase(res.data);
};

// ==================== LIVE CHAT API ====================

export const sendCustomerChatMessage = async (payload) => {
    const res = await api.post('/chats/messages', payload);
    return res.data;
};

export const getCustomerChatSession = async (token, afterId = 0) => {
    const qs = afterId > 0 ? `?afterId=${afterId}` : '';
    const res = await api.get(`/chats/session/${token}${qs}`);
    return res.data;
};

export const markCustomerChatRead = async (token) => {
    const res = await api.post(`/chats/session/${token}/read`);
    return res.data;
};

export const getAdminChats = async (status = '') => {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await api.get(`/chats${qs}`);
    return res.data;
};

export const getAdminChatMessages = async (sessionId) => {
    const res = await api.get(`/chats/${sessionId}/messages`);
    return res.data;
};

export const sendAdminChatReply = async (sessionId, { adminName, text, replyTo = null }) => {
    const res = await api.post(`/chats/${sessionId}/reply`, { adminName, text, replyTo });
    return res.data;
};

export const updateChatStatus = async (sessionId, status) => {
    const res = await api.patch(`/chats/${sessionId}/status`, { status });
    return res.data;
};

export const getAdminChatsUnread = async () => {
    const res = await api.get('/chats/unread-count');
    return res.data;
};

export const toggleChatMessageReaction = async (messageId, payload) => {
    const res = await api.post(`/chats/messages/${messageId}/react`, payload);
    return res.data;
};

export const editChatMessage = async (messageId, payload) => {
    const res = await api.patch(`/chats/messages/${messageId}`, payload);
    return res.data;
};

export const deleteChatMessage = async (messageId, payload) => {
    const res = await api.delete(`/chats/messages/${messageId}`, { data: payload });
    return res.data;
};

// ==================== CLIENT PROFILE, CLOUD SYNC & ORDERS API ====================

export const getMyProfile = async () => {
    const res = await api.get('/profile');
    return convertUserToCamelCase(res.data);
};

export const updateMyProfile = async (profileData) => {
    const res = await api.put('/profile', profileData);
    return convertUserToCamelCase(res.data);
};

export const syncMyCloudData = async ({ favourites, cart }) => {
    const res = await api.put('/profile/sync', { favourites, cart });
    return res.data;
};

export const getMyOrders = async () => {
    const res = await api.get('/profile/orders');
    return res.data;
};

export const confirmOrderDelivered = async (orderId) => {
    const res = await api.post(`/profile/orders/${orderId}/confirm`);
    return res.data;
};

export const getMyChats = async () => {
    const res = await api.get('/profile/chats');
    return res.data;
};

export const getMyChatMessages = async (sessionId) => {
    const res = await api.get(`/profile/chats/${sessionId}/messages`);
    return res.data;
};

export const getRecentPublicOrders = async (limit = 5) => {
    const res = await getPublic(`/orders/recent?limit=${limit}`);
    return res.data;
};

export const initTelegramLogin = async () => {
    const res = await api.post('/auth/telegram/init');
    return res.data;
};

export const checkTelegramLoginStatus = async (code) => {
    const res = await api.get(`/auth/telegram/status/${encodeURIComponent(code)}`);
    if (res.data?.user?.token) {
        setAuthToken(res.data.user.token);
    }
    return res.data?.user
        ? { ...res.data, user: convertUserToCamelCase(res.data.user) }
        : res.data;
};

export const requestPasswordReset = async (identifier) => {
    const res = await api.post('/auth/forgot-password', { identifier });
    return res.data;
};

export const resetPassword = async ({ identifier, code, newPassword }) => {
    const res = await api.post('/auth/reset-password', { identifier, code, newPassword });
    if (res.data?.user?.token) {
        setAuthToken(res.data.user.token);
    }
    return res.data?.user ? convertUserToCamelCase(res.data.user) : null;
};

export const verifyTelegram2FA = async (code, password) => {
    const res = await api.post('/auth/telegram/verify-2fa', { code, password });
    if (res.data?.user?.token) {
        setAuthToken(res.data.user.token);
    }
    return res.data?.user ? convertUserToCamelCase(res.data.user) : null;
};

export const updateMy2FA = async (payload) => {
    const res = await api.put('/profile/2fa', payload);
    return convertUserToCamelCase(res.data);
};

// ==================== AUTO-TRANSLATION API ====================
export const autoTranslateFields = async ({ name = '', description = '', sourceLang = 'auto' }) => {
    const res = await api.post('/translate', { name, description, sourceLang });
    return res.data;
};
