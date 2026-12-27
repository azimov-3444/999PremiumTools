import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '../.env') });

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

export const connectDB = async () => {
    if (mongoose.connection.readyState >= 1) {
        return;
    }
    if (!MONGO_URI) {
        throw new Error('MONGO_URI environment variable is required');
    }
    try {
        await mongoose.connect(MONGO_URI);
        console.log('MongoDB Connected to premium_tools_db');
    } catch (error) {
        console.error('MongoDB connection error:', error);
        throw error;
    }
};
