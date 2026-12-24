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

    const noteLine = order.message
        ? `\n\nSavol/xabar:\n${escapeHtml(order.message)}`
        : '';

    return [
        '<b>🛍 Yangi buyurtma!</b>',
        `<b>Buyurtma ID:</b> #${order.id || ''}`,
        '',
        `<b>Mijoz:</b> ${escapeHtml(order.customer_name || 'Noma\'lum')}`,
        `<b>Telefon:</b> ${escapeHtml(order.customer_phone || 'Kiritilmagan')}${telegramLine}`,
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

export const createTelegramBot = ({ token, ownerIds = [], envAdminIds = [], AdminModel, getNextId, onAdminChatReply = null }) => {
    if (!token) {
        console.warn('Telegram bot token is not configured. Order notifications will be skipped.');
        return {
            notifyOrder: async () => ({ sent: 0, skipped: true }),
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

    const handleCommand = async (message) => {
        const chatId = String(message.chat.id);
        const text = message.text || '';
        const [command, ...args] = text.trim().split(/\s+/);

        if (command === '/start') {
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
                `Sizning chat ID: <code>${chatId}</code>`,
                '',
                "Admin bo'lish uchun bot yaratuvchisiga shu Chat ID ni yuboring."
            ].join('\n'));
            return;
        }
        
        if (!(await isAdmin(chatId))) {
            await sendMessage(chatId, `Bu bot faqat adminlar uchun. Sizning Chat ID: <code>${chatId}</code>. ID ni yaratuvchiga yuboring.`);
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
                    allowed_updates: ['message']
                });

                for (const update of response.result || []) {
                    offset = update.update_id + 1;
                    if (update.message) {
                        await handleIncomingMessage(update.message);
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
            let sent = 0;

            for (const chatId of adminIds) {
                try {
                    await sendMessage(chatId, text);
                    sent += 1;
                } catch (error) {
                    console.error(`Failed to notify Telegram admin ${chatId}:`, error.message);
                }
            }

            return { sent, skipped: adminIds.length === 0 };
        },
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
            return { handled: false };
        },
        setWebhook: async (url, secretToken) => {
            const payload = {
                url,
                allowed_updates: ['message'],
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

