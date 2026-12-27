/* global process */
const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';

const parseIdList = (value = '') => (
    value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
);

const escapeHtml = (value = '') => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const ORDER_STATUS_DISPLAY = {
    new: '🟡 Yangi',
    contacted: '📞 Tasdiq kutilmoqda',
    awaiting_confirmation: '📞 Klient tasdiqi kutilmoqda',
    preparing: "📦 Yig'ilmoqda",
    shipped: "🚚 Yo'lda (taksida/kuryerda)",
    delivered: '✅ Yetkazildi',
    completed: '🏁 Klient qabul qildi (tasdiqlangan)',
    done: '🏁 Yakunlandi',
    cancelled: '❌ Bekor qilindi'
};

export const buildOrderInlineKeyboard = (order = {}) => {
    const id = order.id;
    const status = order.status || 'new';
    const mark = (key, label) => ({
        text: status === key ? `✓ ${label}` : label,
        callback_data: `order_status:${id}:${key}`
    });

    return {
        inline_keyboard: [
            [
                mark('awaiting_confirmation', '📞 Tasdiq kutilmoqda'),
                mark('preparing', "📦 Yig'ilmoqda")
            ],
            [
                mark('shipped', "🚚 Yo'lda"),
                mark('delivered', '✅ Yetkazildi')
            ],
            [
                mark('cancelled', '❌ Bekor qilish')
            ]
        ]
    };
};

export const formatOrderMessage = (order = {}) => {
    const items = (order.items || []).map((item, index) => {
        const amount = ['kg', 'gr'].includes(item.unit)
            ? `${item.amount_grams || 0} gr`
            : `${item.quantity || 1} ta`;

        return `${index + 1}. ${escapeHtml(item.product_name || 'Mahsulot')} - ${amount}`;
    }).join('\n');

    const telegramLine = order.customer_telegram
        ? `\nTelegram: ${escapeHtml(order.customer_telegram)}`
        : '';

    const addressLine = order.delivery_address
        ? `\n<b>Manzil:</b> ${escapeHtml(order.delivery_address)}`
        : '';

    const noteLine = order.message
        ? `\n\nSavol/xabar:\n${escapeHtml(order.message)}`
        : '';

    const statusText = ORDER_STATUS_DISPLAY[order.status || 'new'] || '🟡 Yangi';
    const handledLine = order.handled_by
        ? `\n<b>Mas'ul admin:</b> ${escapeHtml(order.handled_by)}`
        : '';
    const confirmedLine = order.customer_confirmed
        ? '\n<b>🟢 Mijoz buyurtma kelganini tasdiqladi!</b>'
        : '';

    return [
        '<b>🛍 Buyurtma!</b>',
        `<b>Buyurtma ID:</b> #${order.id || ''}`,
        `<b>Holat:</b> ${statusText}${handledLine}${confirmedLine}`,
        '',
        `<b>Mijoz:</b> ${escapeHtml(order.customer_name || 'Noma\'lum')}`,
        `<b>Telefon:</b> ${escapeHtml(order.customer_phone || 'Kiritilmagan')}${telegramLine}${addressLine}`,
        '',
        '<b>Mahsulotlar:</b>',
        items || 'Mahsulotlar ko\'rsatilmadi',
        noteLine
    ].filter(Boolean).join('\n');
};

export const formatChatNotification = (session = {}, message = {}) => {
    const tgLine = session.customer_telegram
        ? `\nTelegram: ${escapeHtml(session.customer_telegram)}`
        : '';
    const phoneLine = session.customer_phone
        ? `\nTelefon: ${escapeHtml(session.customer_phone)}`
        : '';
    const productLine = message.product?.name
        ? `\n\n<b>🔧 Uskuna:</b> ${escapeHtml(message.product.name)}${message.product.brand ? ` (${escapeHtml(message.product.brand)})` : ''}`
        : '';
    const replyLine = message.reply_to?.text
        ? `\n\n<i>↩️ Javob berilayotgan xabar (${escapeHtml(message.reply_to.sender_name || (message.reply_to.sender === 'admin' ? 'Admin' : 'Mijoz'))}):\n«${escapeHtml(message.reply_to.text.slice(0, 120))}»</i>`
        : '';
    const pageLine = session.page_url
        ? `\n<i>Sahifa: ${escapeHtml(session.page_url)}</i>`
        : '';
    const textLine = message.text
        ? `\n\n<b>💬 Savol:</b>\n${escapeHtml(message.text)}`
        : '';

    return [
        `<b>💬 Yangi chat xabari • Chat #${session.id}</b>`,
        '',
        `<b>Mijoz:</b> ${escapeHtml(session.customer_name || 'Mehmon')}${phoneLine}${tgLine}${productLine}${replyLine}${textLine}${pageLine}`,
        '',
        '<i>↩️ Javob berish uchun aynan shu xabarga Reply qiling.</i>'
    ].join('\n');
};

export const createTelegramBot = ({
    token,
    ownerIds = [],
    envAdminIds = [],
    AdminModel,
    getNextId,
    onAdminChatReply = null,
    onAdminOrderStatusChange = null,
    onCustomerTelegramAuth = null,
    onCustomerTelegramContact = null
}) => {
    if (!token) {
        console.warn('Telegram bot token is not configured. Order notifications will be skipped.');
        return {
            notifyOrder: async () => ({ sent: 0, refs: [], skipped: true }),
            updateOrderMessages: async () => ({ updated: 0 }),
            notifyCustomerOrderStatus: async () => ({ sent: false }),
            notifyAdminsCustomerConfirmed: async () => ({ sent: 0 }),
            notifyAdminsPasswordResetCode: async () => ({ sent: 0 }),
            sendDirectMessage: async () => ({ sent: false }),
            getBotUsername: async () => '',
            notifyChatMessage: async () => ({ sent: 0, refs: [], skipped: true }),
            notifyAdminWebReply: async () => ({ sent: 0, skipped: true }),
            handleWebhookUpdate: async () => ({ handled: false }),
            setWebhook: async () => ({ ok: false }),
            getWebhookInfo: async () => ({ ok: false }),
            start: () => {}
        };
    }

    const apiUrl = `${TELEGRAM_API_BASE}${token}`;
    let offset = 0;
    let polling = false;
    let cachedBotUsername = '';

    const request = async (method, body) => {
        const response = await fetch(`${apiUrl}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Telegram ${method} failed: ${text}`);
        }

        return response.json();
    };

    const sendMessage = async (chatId, text, extra = {}) => request('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...extra
    });

    const editMessageText = async (chatId, messageId, text, extra = {}) => request('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...extra
    });

    const answerCallbackQuery = async (callbackQueryId, text = '', showAlert = false) =>
        request('answerCallbackQuery', {
            callback_query_id: callbackQueryId,
            text,
            show_alert: showAlert
        });

    const getBotUsername = async () => {
        if (cachedBotUsername) return cachedBotUsername;
        try {
            const res = await request('getMe', {});
            if (res?.result?.username) {
                cachedBotUsername = res.result.username;
                return cachedBotUsername;
            }
        } catch (error) {
            console.error('Telegram getMe error:', error.message);
        }
        return process.env.TELEGRAM_BOT_USERNAME || '';
    };

    const adminKeyboard = {
        keyboard: [
            [{ text: "👑 Adminlar ro'yxati" }, { text: "📊 Buyurtmalar statistikasi" }],
            [{ text: "➕ Admin qo'shish" }, { text: "❌ Admin o'chirish" }]
        ],
        resize_keyboard: true
    };

    const getAllAdminIds = async () => {
        const dbAdmins = await AdminModel.find();
        return Array.from(new Set([
            ...ownerIds,
            ...envAdminIds,
            ...dbAdmins.map((admin) => admin.chat_id)
        ].filter(Boolean).map(String)));
    };

    const getAllOwnerIds = async () => {
        const dbOwners = await AdminModel.find({ is_owner: true });
        return Array.from(new Set([
            ...ownerIds,
            ...dbOwners.map((admin) => admin.chat_id)
        ].filter(Boolean).map(String)));
    };

    const hasOwner = async () => (await getAllOwnerIds()).length > 0;
    const isOwner = async (chatId) => (await getAllOwnerIds()).includes(String(chatId));
    const isAdmin = async (chatId) => (await getAllAdminIds()).includes(String(chatId));

    const ensureAdmin = async (chatId, name = '', addedBy = 'env', isOwnerFlag = false) => {
        const existing = await AdminModel.findOne({ chat_id: String(chatId) });
        if (existing) {
            if (isOwnerFlag && !existing.is_owner) {
                existing.is_owner = true;
                await existing.save();
            }
            return existing;
        }

        const id = await getNextId(AdminModel);
        const admin = new AdminModel({
            id,
            chat_id: String(chatId),
            name,
            added_by: String(addedBy),
            is_owner: Boolean(isOwnerFlag)
        });
        await admin.save();
        return admin;
    };

    const updateOrderMessages = async (order) => {
        const refs = Array.isArray(order?.telegram_refs) ? order.telegram_refs : [];
        if (refs.length === 0) return { updated: 0 };
        const text = formatOrderMessage(order);
        const replyMarkup = buildOrderInlineKeyboard(order);
        let updated = 0;

        for (const ref of refs) {
            try {
                await editMessageText(ref.chat_id, Number(ref.message_id), text, { reply_markup: replyMarkup });
                updated += 1;
            } catch (error) {
                // Ignore "message is not modified" errors
                if (!String(error.message).includes('message is not modified')) {
                    console.warn(`Could not edit order #${order.id} message in ${ref.chat_id}:`, error.message);
                }
            }
        }
        return { updated };
    };

    const notifyCustomerOrderStatus = async (chatId, order) => {
        if (!chatId || !order) return { sent: false };
        const statusText = ORDER_STATUS_DISPLAY[order.status] || order.status;
        const msg = [
            `<b>📦 Buyurtma #${order.id} holati yangilandi</b>`,
            '',
            `<b>Yangi holat:</b> ${statusText}`,
            order.handled_by ? `<b>Menejer:</b> ${escapeHtml(order.handled_by)}` : '',
            order.status === 'delivered'
                ? "\n<i>Buyurtmangiz yetkazib berildi. Saytdagi Shaxsiy Kabinet (/profile) ga kirib, qabul qilganingizni tasdiqlab qo'yishingiz mumkin.</i>"
                : '',
            order.status === 'shipped'
                ? "\n<i>Uskunangiz yo'lga chiqarildi! Tez orada sizga yetib boradi.</i>"
                : ''
        ].filter(Boolean).join('\n');

        try {
            await sendMessage(chatId, msg);
            return { sent: true };
        } catch (error) {
            console.warn(`Could not notify customer ${chatId}:`, error.message);
            return { sent: false };
        }
    };

    const handleCommand = async (message) => {
        const chatId = String(message.chat.id);
        const text = message.text || '';
        const [command, ...args] = text.trim().split(/\s+/);

        if (command === '/start') {
            const payload = args[0] || '';

            // 1-click Telegram website authentication for customers & users
            if (payload.startsWith('auth_') && onCustomerTelegramAuth) {
                const code = payload.slice('auth_'.length);
                const result = await onCustomerTelegramAuth({
                    code,
                    from: message.from || {},
                    chatId
                });

                if (result?.ok) {
                    const isTgStaff = ['moderator', 'admin', 'super_admin'].includes(result.user?.role);
                    const needsPhone = !isTgStaff && !result.user?.phone;
                    const has2FA = Boolean(result.user?.two_fa_enabled);
                    const replyExtra = isTgStaff
                        ? { reply_markup: adminKeyboard }
                        : needsPhone
                            ? {
                                reply_markup: {
                                    keyboard: [[{ text: '📱 Telefon raqamni ulashish', request_contact: true }]],
                                    resize_keyboard: true,
                                    one_time_keyboard: true
                                }
                            }
                            : undefined;

                    const headerLine = isTgStaff
                        ? (result.isNewUser
                            ? '<b>👑 999 Premium Tools — Admin sifatida ro‘yxatdan o‘tdingiz!</b>'
                            : '<b>👑 999 Premium Tools — Admin sifatida tizimga kirdingiz!</b>')
                        : (result.isNewUser
                            ? '<b>✅ 999 Premium Tools — Siz ro‘yxatdan o‘tdingiz!</b>'
                            : '<b>✅ 999 Premium Tools — Tizimga kirdingiz!</b>');

                    await sendMessage(chatId, [
                        headerLine,
                        '',
                        `Xush kelibsiz, <b>${escapeHtml(result.user?.first_name || 'Mijoz')}</b>!`,
                        isTgStaff
                            ? 'Endi veb-saytga kiravering — Admin Panel siz uchun avtomatik ochiladi.'
                            : (result.isNewUser
                                ? 'Endi veb-saytga kiravering — hisobingiz avtomatik ochiladi.'
                                : 'Endi veb-saytga kiravering.'),
                        has2FA
                            ? '\n🔒 <i>Ikki bosqichli autentifikatsiya yoqilgan — veb-saytda parolingizni kiriting.</i>'
                            : '',
                        needsPhone
                            ? "\n📱 Buyurtmalarda qayta yozmaslik uchun quyidagi tugma orqali telefon raqamingizni 1 bosishda ulashishingiz mumkin:"
                            : '',
                        !isTgStaff ? '<i>Buyurtmangiz holati o‘zgarganda ham shu yerda xabar beramiz.</i>' : ''
                    ].filter(Boolean).join('\n'), replyExtra);
                } else {
                    await sendMessage(chatId, `❌ ${escapeHtml(result?.error || 'Kirish kodi noto‘g‘ri yoki eskirgan.')}`);
                }
                return;
            }

            if (!(await hasOwner())) {
                const name = [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ');
                await ensureAdmin(chatId, name || message.from?.username || 'Bot owner', 'first_start', true);
                await sendMessage(chatId, [
                    '<b>👑 999 Premium Tools Admin Bot</b>',
                    'Siz bot egasi (Owner) qilib tayinlandingiz.',
                    `Sizning Chat ID: <code>${chatId}</code>`,
                    '',
                    "Quyidagi tugmalar orqali panelni boshqarishingiz va <code>/addadmin CHAT_ID Ismi</code> yordamida admin qo'shishingiz mumkin."
                ].join('\n'), { reply_markup: adminKeyboard });
                return;
            }

            if (await isAdmin(chatId)) {
                await sendMessage(chatId, [
                    '<b>👑 999 Premium Tools Admin Panel</b>',
                    `Xush kelibsiz! Chat ID: <code>${chatId}</code>`,
                    '',
                    'Boshqaruv tugmalaridan birini tanlang:'
                ].join('\n'), { reply_markup: adminKeyboard });
                return;
            }

            await sendMessage(chatId, [
                '<b>999 Premium Tools bot</b>',
                'Professional zargarlik uskunalari va asboblari do‘koni!',
                '',
                '🌐 Sayt: https://999premiumtools.com',
                '📞 Telefon: +998 93 595 90 90',
                '📍 Manzil: Toshkent, Chilonzor 12-kvartal, 1-dom',
                `🆔 Sizning Chat ID: <code>${chatId}</code>`
            ].join('\n'));
            return;
        }

        if (!(await isAdmin(chatId))) {
            await sendMessage(chatId, `999 Premium Tools botiga xush kelibsiz! Saytimiz: https://999premiumtools.com\nSizning Chat ID: <code>${chatId}</code>`);
            return;
        }

        if (command === '/admin' || command === '/help' || text === '👑 Admin Panel') {
            await sendMessage(chatId, [
                '<b>👑 Admin Panel</b>',
                '',
                "<b>Mavjud tugmalar:</b>",
                "• <b>👑 Adminlar ro'yxati</b> - barcha adminlarni ko'rish",
                "• <b>➕ Admin qo'shish</b> - yangi admin qo'shish yo'riqnomasi",
                "• <b>❌ Admin o'chirish</b> - adminni o'chirish yo'riqnomasi",
                "• <b>📊 Buyurtmalar statistikasi</b> - xabarlar holati",
                '',
                "<b>Buyruqlar:</b>",
                "<code>/addadmin CHAT_ID Ismi</code> - yangi admin qo'shish",
                "<code>/removeadmin CHAT_ID</code> - adminni olib tashlash"
            ].join('\n'), { reply_markup: adminKeyboard });
            return;
        }

        if (text === "👑 Adminlar ro'yxati" || command === '/admins') {
            const dbAdmins = await AdminModel.find().sort({ is_owner: -1, created_at: 1 });
            const envLines = [
                ...ownerIds.map((id) => `- <code>${escapeHtml(id)}</code> 👑 Owner (.env)`),
                ...envAdminIds.map((id) => `- <code>${escapeHtml(id)}</code> 🛡 Admin (.env)`)
            ];
            const dbLines = dbAdmins.map((admin) => (
                `- <code>${escapeHtml(admin.chat_id)}</code> ${admin.is_owner ? '👑 Owner' : '🛡 Admin'}${admin.name ? ` - <b>${escapeHtml(admin.name)}</b>` : ''}`
            ));
            const lines = Array.from(new Set([...envLines, ...dbLines]));
            await sendMessage(chatId, [
                '<b>👑 Bot Adminlari Ro\'yxati:</b>',
                '',
                lines.length > 0 ? lines.join('\n') : 'Hali adminlar yo\'q',
                '',
                "Yangi admin qo'shish uchun: <code>/addadmin CHAT_ID Ismi</code>"
            ].join('\n'), { reply_markup: adminKeyboard });
            return;
        }

        if (text === "➕ Admin qo'shish") {
            await sendMessage(chatId, [
                "<b>➕ Yangi Admin Qo'shish</b>",
                "",
                "Admin qo'shish uchun quyidagi formatda xabar yuboring:",
                "<code>/addadmin CHAT_ID Ismi</code>",
                "",
                "<b>Misol:</b>",
                "<code>/addadmin 7063153677 Humoyun</code>",
                "",
                "<i>Eslatma: Qo'shilgan admindagilarga ham saytdagi barcha yangi buyurtmalar darhol yuboriladi.</i>"
            ].join('\n'), { reply_markup: adminKeyboard });
            return;
        }

        if (text === "❌ Admin o'chirish") {
            await sendMessage(chatId, [
                "<b>❌ Adminni Olib Tashlash</b>",
                "",
                "Adminni o'chirish uchun quyidagi formatda xabar yuboring:",
                "<code>/removeadmin CHAT_ID</code>",
                "",
                "<b>Misol:</b>",
                "<code>/removeadmin 7063153677</code>"
            ].join('\n'), { reply_markup: adminKeyboard });
            return;
        }

        if (text === "📊 Buyurtmalar statistikasi" || command === '/stats') {
            const allAdmins = await getAllAdminIds();
            await sendMessage(chatId, [
                "<b>📊 Bot Holati va Statistikasi</b>",
                "",
                `• Jami faol adminlar: <b>${allAdmins.length} ta</b>`,
                "• Status: 🟢 Faol (Online)",
                "• Zakazlar xabarnomasi: 🟢 Ulab qo'yilgan"
            ].join('\n'), { reply_markup: adminKeyboard });
            return;
        }

        if (command === '/addadmin') {
            if (!(await isOwner(chatId))) {
                await sendMessage(chatId, "❌ Admin qo'shish faqat bot yaratuvchisi (Owner) ga ruxsat berilgan.");
                return;
            }

            const newAdminId = args[0];
            const name = args.slice(1).join(' ');
            if (!newAdminId) {
                await sendMessage(chatId, `❌ Format xato! To'g'ri format:\n<code>/addadmin CHAT_ID Ismi</code>\n\nMisol:\n<code>/addadmin 7063153677 Humoyun</code>`);
                return;
            }

            await ensureAdmin(newAdminId, name || 'Admin', chatId);
            await sendMessage(chatId, `✅ Yangi admin muvaffaqiyatli qo'shildi!\nChat ID: <code>${escapeHtml(newAdminId)}</code>\nIsm: <b>${escapeHtml(name || 'Admin')}</b>`, { reply_markup: adminKeyboard });

            try {
                await sendMessage(newAdminId, "🎉 Siz 999 Premium Tools buyurtmalar botiga admin qilib qo'shildingiz! Endi sizga ham yangi buyurtmalar kelib turadi.", { reply_markup: adminKeyboard });
            } catch (err) {
                console.log('Could not notify new admin in Telegram:', err.message);
            }
            return;
        }

        if (command === '/removeadmin') {
            if (!(await isOwner(chatId))) {
                await sendMessage(chatId, "❌ Admin o'chirish faqat bot yaratuvchisi (Owner) ga ruxsat berilgan.");
                return;
            }

            const adminId = args[0];
            if (!adminId) {
                await sendMessage(chatId, `❌ Format xato! To'g'ri format:\n<code>/removeadmin CHAT_ID</code>`);
                return;
            }

            await AdminModel.deleteOne({ chat_id: String(adminId) });
            await sendMessage(chatId, `✅ Admin olib tashlandi: <code>${escapeHtml(adminId)}</code>`, { reply_markup: adminKeyboard });
            return;
        }

        await sendMessage(chatId, "Noma'lum buyruq. Quyidagi menyu tugmalaridan foydalaning:", { reply_markup: adminKeyboard });
    };

    const handleCallbackQuery = async (callbackQuery) => {
        if (!callbackQuery?.id || !callbackQuery?.data) return;
        const data = String(callbackQuery.data);
        const chatId = String(callbackQuery.message?.chat?.id || callbackQuery.from?.id || '');

        if (data.startsWith('order_status:')) {
            if (!(await isAdmin(chatId))) {
                await answerCallbackQuery(callbackQuery.id, 'Faqat adminlar statusni o‘zgartira oladi.', true);
                return;
            }

            const [, orderIdStr, nextStatus] = data.split(':');
            const orderId = Number(orderIdStr);
            if (!orderId || !nextStatus || !onAdminOrderStatusChange) {
                await answerCallbackQuery(callbackQuery.id, 'Buyruqni bajarib bo‘lmadi.', true);
                return;
            }

            const adminName = [callbackQuery.from?.first_name, callbackQuery.from?.last_name].filter(Boolean).join(' ')
                || callbackQuery.from?.username
                || 'Admin';

            const result = await onAdminOrderStatusChange({ orderId, status: nextStatus, adminName });
            if (!result?.ok || !result?.order) {
                await answerCallbackQuery(callbackQuery.id, result?.error || 'Xatolik yuz berdi', true);
                return;
            }

            const statusLabel = ORDER_STATUS_DISPLAY[nextStatus] || nextStatus;
            await answerCallbackQuery(callbackQuery.id, `Buyurtma #${orderId}: ${statusLabel}`);

            await updateOrderMessages(result.order);

            if (result.customerTelegramChatId) {
                await notifyCustomerOrderStatus(result.customerTelegramChatId, result.order);
            }
            return;
        }

        await answerCallbackQuery(callbackQuery.id);
    };

    const sendPhoto = async (chatId, photoUrl, caption, extra = {}) => request('sendPhoto', {
        chat_id: chatId,
        photo: photoUrl,
        caption: caption.length > 1020 ? `${caption.slice(0, 1015)}...` : caption,
        parse_mode: 'HTML',
        ...extra
    });

    const handleIncomingMessage = async (message) => {
        if (!message) return;
        const chatId = String(message.chat.id);
        const text = (message.text || message.caption || '').trim();

        // Save customer's 1-tap shared phone number to their linked website account
        if (message.contact?.phone_number && onCustomerTelegramContact) {
            const contactUserId = message.contact.user_id;
            if (!contactUserId || String(contactUserId) === String(message.from?.id || chatId)) {
                const saved = await onCustomerTelegramContact({
                    chatId,
                    phoneNumber: message.contact.phone_number
                });
                if (saved?.ok) {
                    await sendMessage(
                        chatId,
                        `✅ <b>Telefon raqamingiz saqlandi:</b> <code>${escapeHtml(saved.phone)}</code>\nEndi buyurtma va chatda avtomatik to‘ldiriladi.`,
                        { reply_markup: { remove_keyboard: true } }
                    );
                    return;
                }
            }
        }

        // Check if this is an admin replying directly to a customer chat notification!
        if (message.reply_to_message && text && !text.startsWith('/') && onAdminChatReply) {
            if (await isAdmin(chatId)) {
                const replyToId = message.reply_to_message.message_id;
                const replyText = message.reply_to_message.text || message.reply_to_message.caption || '';
                const adminName = [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ')
                    || message.from?.username
                    || 'Admin';

                const result = await onAdminChatReply({
                    telegramChatId: chatId,
                    replyToMessageId: replyToId,
                    replyToText: replyText,
                    adminName,
                    text
                });

                if (result?.matched) {
                    await sendMessage(
                        chatId,
                        `✅ <b>Javob mijozga yuborildi!</b> (Chat #${result.sessionId})`,
                        { reply_to_message_id: message.message_id }
                    );
                    return;
                }
            }
        }

        if (message.text) {
            await handleCommand(message);
        }
    };

    const poll = async () => {
        if (polling) return;
        polling = true;

        try {
            await request('deleteWebhook', { drop_pending_updates: false });
            console.log('Telegram bot polling started');
        } catch (error) {
            console.error('Telegram deleteWebhook error:', error.message);
        }

        while (polling) {
            try {
                const response = await request('getUpdates', {
                    offset,
                    timeout: 25,
                    allowed_updates: ['message', 'callback_query']
                });

                for (const update of response.result || []) {
                    offset = update.update_id + 1;
                    if (update.message) {
                        await handleIncomingMessage(update.message);
                    } else if (update.callback_query) {
                        await handleCallbackQuery(update.callback_query);
                    }
                }
            } catch (error) {
                console.error('Telegram polling error:', error.message);
                if (error.message && (error.message.includes('401') || error.message.includes('Unauthorized'))) {
                    console.error('Telegram bot token is invalid or expired. Stopping polling loop.');
                    polling = false;
                    break;
                }
                await new Promise((resolve) => setTimeout(resolve, 5000));
            }
        }
    };

    return {
        notifyOrder: async (order) => {
            const adminIds = await getAllAdminIds();
            const text = formatOrderMessage(order);
            const replyMarkup = buildOrderInlineKeyboard(order);
            const refs = [];
            let sent = 0;

            for (const chatId of adminIds) {
                try {
                    const res = await sendMessage(chatId, text, { reply_markup: replyMarkup });
                    if (res?.result?.message_id) {
                        refs.push({ chat_id: String(chatId), message_id: res.result.message_id });
                    }
                    sent += 1;
                } catch (error) {
                    console.error(`Failed to notify Telegram admin ${chatId}:`, error.message);
                }
            }

            return { sent, refs, skipped: adminIds.length === 0 };
        },
        updateOrderMessages,
        notifyCustomerOrderStatus,
        notifyAdminsCustomerConfirmed: async (order) => {
            const adminIds = await getAllAdminIds();
            const text = `<b>🏁 Mijoz buyurtma #${order.id} yetib kelganini tasdiqladi!</b>\nMijoz: ${escapeHtml(order.customer_name || '')} (${escapeHtml(order.customer_phone || '')})`;
            let sent = 0;
            for (const chatId of adminIds) {
                try {
                    await sendMessage(chatId, text);
                    sent += 1;
                } catch {
                    // non-fatal
                }
            }
            return { sent };
        },
        notifyAdminsPasswordResetCode: async (user, code) => {
            const adminIds = await getAllAdminIds();
            const text = [
                '<b>🔑 Parolni tiklash so‘rovi</b>',
                `Mijoz: ${escapeHtml([user.first_name, user.last_name].filter(Boolean).join(' ') || 'Mijoz')}`,
                `Email: <code>${escapeHtml(user.email || '')}</code>`,
                user.phone ? `Telefon: <code>${escapeHtml(user.phone)}</code>` : '',
                `Kod: <code>${escapeHtml(code)}</code> (15 daqiqa amal qiladi)`,
                '',
                '<i>Mijoz bilan bog‘lanib ushbu kodni yetkazing.</i>'
            ].filter(Boolean).join('\n');
            let sent = 0;
            for (const chatId of adminIds) {
                try {
                    await sendMessage(chatId, text);
                    sent += 1;
                } catch {
                    // non-fatal
                }
            }
            return { sent };
        },
        sendDirectMessage: async (chatId, text) => {
            try {
                await sendMessage(chatId, text);
                return { sent: true };
            } catch (error) {
                console.warn(`Direct Telegram send failed for ${chatId}:`, error.message);
                return { sent: false };
            }
        },
        getBotUsername,
        notifyChatMessage: async (session, message) => {
            const adminIds = await getAllAdminIds();
            const caption = formatChatNotification(session, message);
            const refs = [];
            let sent = 0;
            const photoUrl = message.product?.image && message.product.image.startsWith('http')
                ? message.product.image
                : '';

            for (const chatId of adminIds) {
                try {
                    let res;
                    if (photoUrl) {
                        try {
                            res = await sendPhoto(chatId, photoUrl, caption);
                        } catch {
                            res = await sendMessage(chatId, caption);
                        }
                    } else {
                        res = await sendMessage(chatId, caption);
                    }

                    if (res?.result?.message_id) {
                        refs.push({ chat_id: String(chatId), message_id: res.result.message_id });
                    }
                    sent += 1;
                } catch (error) {
                    console.error(`Failed to notify Telegram admin ${chatId} about chat #${session.id}:`, error.message);
                }
            }

            return { sent, refs, skipped: adminIds.length === 0 };
        },
        notifyAdminWebReply: async (session, adminName, text) => {
            const adminIds = await getAllAdminIds();
            const note = [
                `<b>📤 Admin javob berdi (Saytdan) • Chat #${session.id}</b>`,
                `<b>Admin:</b> ${escapeHtml(adminName || 'Admin')}`,
                `<b>Mijoz:</b> ${escapeHtml(session.customer_name || 'Mehmon')}`,
                '',
                escapeHtml(text)
            ].join('\n');

            let sent = 0;
            for (const chatId of adminIds) {
                try {
                    await sendMessage(chatId, note);
                    sent += 1;
                } catch {
                    // non-fatal
                }
            }
            return { sent };
        },
        handleWebhookUpdate: async (update) => {
            if (update?.message) {
                await handleIncomingMessage(update.message);
                return { handled: true };
            }
            if (update?.callback_query) {
                await handleCallbackQuery(update.callback_query);
                return { handled: true };
            }
            return { handled: false };
        },
        setWebhook: async (url, secretToken) => {
            const payload = {
                url,
                allowed_updates: ['message', 'callback_query'],
                drop_pending_updates: false
            };
            if (secretToken) payload.secret_token = secretToken;
            return request('setWebhook', payload);
        },
        getWebhookInfo: async () => request('getWebhookInfo', {}),
        start: () => {
            poll();
        }
    };
};

export const getTelegramConfig = () => ({
    token: process.env.TELEGRAM_BOT_TOKEN,
    ownerIds: parseIdList(process.env.TELEGRAM_BOT_OWNER_IDS),
    envAdminIds: parseIdList(process.env.TELEGRAM_ADMIN_CHAT_IDS)
});
