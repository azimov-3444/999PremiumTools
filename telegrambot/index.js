/* global process */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from '../server/db.js';
import { TelegramAdmin } from '../server/models.js';
import {
    getNextId,
    handleTelegramAdminChatReply,
    handleTelegramOrderStatusChange,
    handleTelegramCustomerAuth,
    handleTelegramCustomerContact
} from '../server/helpers.js';
import { createTelegramBot, getTelegramConfig } from '../server/telegramBot.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

if (process.env.ALLOW_INSECURE_TLS === 'true') {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

await connectDB();

const bot = createTelegramBot({
    ...getTelegramConfig(),
    AdminModel: TelegramAdmin,
    getNextId,
    onAdminChatReply: handleTelegramAdminChatReply,
    onAdminOrderStatusChange: handleTelegramOrderStatusChange,
    onCustomerTelegramAuth: handleTelegramCustomerAuth,
    onCustomerTelegramContact: handleTelegramCustomerContact
});

bot.start();

console.log('Premium Tools Telegram bot is running');
