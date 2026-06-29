
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from './src/storage/database/connection.js';
import { ContactRequest } from './src/storage/database/models.js';

dotenv.config();

async function checkPending() {
    try {
        await connectDatabase();
        console.log('Connected to DB');

        const requests = await ContactRequest.find({
            $or: [
                { from: 'alice', to: 'bob' },
                { from: 'bob', to: 'alice' }
            ]
        });

        console.log(`Found ${requests.length} requests between Alice and Bob:`);
        requests.forEach(r => {
            console.log(`- ${r.from} -> ${r.to}: ${r.status}`);
        });

    } catch (e) {
        console.error(e);
    } finally {
        await disconnectDatabase();
    }
}

checkPending();
