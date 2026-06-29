/**
 * Database Connection
 * MongoDB connection and configuration
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/ecc-transfer';

export async function connectDatabase() {
    try {
        await mongoose.connect(MONGODB_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });

        console.log('[DB] Connected to MongoDB');

        mongoose.connection.on('error', (err) => {
            console.error('[DB] MongoDB error:', err);
        });

        mongoose.connection.on('disconnected', () => {
            console.log('[DB] MongoDB disconnected');
        });

        return mongoose.connection;
    } catch (error) {
        console.error('[DB] Failed to connect to MongoDB:', error.message);
        throw error;
    }
}

export async function disconnectDatabase() {
    await mongoose.disconnect();
    console.log('[DB] Database connection closed');
}

export default { connect: connectDatabase, disconnect: disconnectDatabase };
