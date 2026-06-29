
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from './src/storage/database/connection.js';
import { User, ContactRequest } from './src/storage/database/models.js';

dotenv.config();

async function checkState() {
    try {
        await connectDatabase();

        const alice = await User.findOne({ username: 'alice' });
        const bob = await User.findOne({ username: 'bob' });

        console.log('--- USERS ---');
        console.log('Alice:', alice ? `Found (ID: ${alice._id})` : 'Not Found');
        if (alice) console.log('Alice Contacts:', alice.contacts.map(c => c.username));

        console.log('Bob:', bob ? `Found (ID: ${bob._id})` : 'Not Found');
        if (bob) console.log('Bob Contacts:', bob.contacts.map(c => c.username));

        console.log('\n--- CONTACT REQUESTS ---');
        const requests = await ContactRequest.find({
            $or: [
                { from: 'alice', to: 'bob' },
                { from: 'bob', to: 'alice' }
            ]
        });

        if (requests.length === 0) {
            console.log('No contact requests found between Alice and Bob.');
        } else {
            requests.forEach(r => {
                console.log(`Request: ${r.from} -> ${r.to} [Status: ${r.status}] (ID: ${r._id})`);
            });
        }

    } catch (e) {
        console.error('Error:', e);
    } finally {
        await disconnectDatabase();
    }
}

checkState();
