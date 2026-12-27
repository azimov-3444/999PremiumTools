import { Counter, ChatSession, ChatMessage } from './models.js';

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
