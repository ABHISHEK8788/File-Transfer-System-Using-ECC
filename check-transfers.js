
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from './src/storage/database/connection.js';
import { Transfer } from './src/storage/database/models.js';

dotenv.config();

async function checkTransfers() {
    try {
        await connectDatabase();
        console.log('--- Checking Transfers ---');

        const transfers = await Transfer.find({
            $or: [
                { sender: 'alice', recipient: 'bob' },
                { sender: 'bob', recipient: 'alice' }
            ]
        }).sort({ createdAt: -1 });

        if (transfers.length === 0) {
            console.log('No transfers found between Alice and Bob.');
        } else {
            console.log(`Found ${transfers.length} transfers:`);
            transfers.forEach(t => {
                console.log(`\nID: ${t._id}`);
                console.log(`From: ${t.sender}`);
                console.log(`To: ${t.recipient}`);
                console.log(`File: ${t.originalName} -> ${t.fileName}`);
                console.log(`Status: ${t.status}`);
                console.log(`Created At: ${t.createdAt}`);
                console.log(`Cloudinary URL: ${t.encryptedFileUrl ? 'Yes' : 'No'}`);
            });
        }

    } catch (e) {
        console.error('Error:', e);
    } finally {
        await disconnectDatabase();
    }
}

checkTransfers();
