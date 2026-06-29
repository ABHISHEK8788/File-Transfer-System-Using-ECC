
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from './src/storage/database/connection.js';
import { User, ContactRequest } from './src/storage/database/models.js';

dotenv.config();

async function acceptRequest() {
    try {
        await connectDatabase();

        // Find the pending request
        const request = await ContactRequest.findOne({
            from: 'alice',
            to: 'bob',
            status: 'pending'
        });

        if (!request) {
            console.log('No pending request found to accept.');
            return;
        }

        console.log(`Found pending request: ${request.from} -> ${request.to}`);

        // Update request status
        request.status = 'accepted';
        request.respondedAt = new Date();
        await request.save();
        console.log('✅ Request marked as accepted.');

        // Add to each other's contacts
        const alice = await User.findOne({ username: 'alice' });
        const bob = await User.findOne({ username: 'bob' });

        if (alice && bob) {
            // Add Bob to Alice's contacts
            await User.findOneAndUpdate(
                { username: 'alice' },
                { $addToSet: { contacts: { username: 'bob', publicKey: bob.publicKey } } }
            );
            console.log('✅ Bob added to Alice\'s contacts.');

            // Add Alice to Bob's contacts
            await User.findOneAndUpdate(
                { username: 'bob' },
                { $addToSet: { contacts: { username: 'alice', publicKey: alice.publicKey } } }
            );
            console.log('✅ Alice added to Bob\'s contacts.');
        } else {
            console.error('Could not find both users to update contacts.');
        }

    } catch (e) {
        console.error(e);
    } finally {
        await disconnectDatabase();
    }
}

acceptRequest();
