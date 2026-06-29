
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from './src/storage/database/connection.js';
import { Transfer } from './src/storage/models/Transfer.js';

dotenv.config();

async function verify() {
    console.log('1. Connecting to MongoDB...');
    try {
        await connectDatabase();
    } catch (e) {
        console.error('Failed to connect:', e);
        process.exit(1);
    }

    if (mongoose.connection.readyState !== 1) {
        console.error('MongoDB is not connected (readyState !== 1)');
        process.exit(1);
    }
    console.log('✅ MongoDB Connected');

    console.log('2. Creating test Transfer record...');
    const testId = `test-${Date.now()}`;
    const transfer = new Transfer({
        transferId: testId,
        type: 'encryption',
        status: 'pending',
        file: {
            originalName: 'test.txt',
            encryptedName: 'test.txt.enc',
            originalSize: 1024,
            encryptedSize: 1048
        },
        encryption: {
            keyEncryption: 'ECC',
            fileEncryption: 'aes-256-gcm',
            mode: 'GCM'
        },
        hashes: {
            originalHash: 'test-hash',
            encryptedHash: 'test-enc-hash'
        },
        sender: {
            keyId: 'sender-key',
            name: 'verifier'
        },
        recipient: {
            keyId: 'recipient-key',
            name: 'verifier',
            publicKeyFingerprint: 'test-print'
        }
    });

    try {
        await transfer.save();
        console.log('✅ Transfer record saved to MongoDB');
    } catch (e) {
        console.error('❌ Failed to save Transfer record:', e);
        await disconnectDatabase();
        process.exit(1);
    }

    console.log('3. Verifying record persistence...');
    try {
        const found = await Transfer.findOne({ transferId: testId });
        if (found) {
            console.log('✅ Record found in MongoDB:', found.transferId);
            console.log('   ID:', found._id);
            console.log('   Type:', found.type);
        } else {
            console.error('❌ Record NOT found in MongoDB');
        }

        // Cleanup
        await Transfer.deleteOne({ transferId: testId });
        console.log('✅ Test record cleaned up');

    } catch (e) {
        console.error('❌ Verification failed:', e);
    }

    await disconnectDatabase();
}

verify();
