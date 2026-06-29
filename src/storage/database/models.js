import mongoose from 'mongoose';

// User Schema - stores user info and their public key
const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    publicKey: {
        type: String,
        required: true
    },
    keyId: {
        type: String,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    // Confirmed contacts (mutual)
    contacts: [{
        username: String,
        publicKey: String,
        addedAt: { type: Date, default: Date.now }
    }],
    // Blocked users
    blockedUsers: [{
        username: String,
        blockedAt: { type: Date, default: Date.now }
    }],
    online: {
        type: Boolean,
        default: false
    }
});

// Contact Request Schema - for pending contact requests
const contactRequestSchema = new mongoose.Schema({
    from: {
        type: String,
        required: true,
        lowercase: true
    },
    to: {
        type: String,
        required: true,
        lowercase: true
    },
    status: {
        type: String,
        enum: ['pending', 'accepted', 'rejected'],
        default: 'pending'
    },
    message: {
        type: String,
        default: ''
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    respondedAt: {
        type: Date
    }
});

// Ensure unique pending requests (can't send multiple pending requests to same user)
contactRequestSchema.index({ from: 1, to: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

// File Transfer Schema - stores encrypted file transfers
const transferSchema = new mongoose.Schema({
    sender: {
        type: String,
        required: true
    },
    recipient: {
        type: String,
        required: true
    },
    fileName: {
        type: String,
        required: true
    },
    originalName: {
        type: String,
        required: true
    },
    fileSize: {
        type: Number,
        required: true
    },
    algorithm: {
        type: String,
        required: true
    },
    encryptedFileUrl: {
        type: String,
        required: true
    },
    encryptedKey: {
        type: String,
        required: true
    },
    iv: {
        type: String,
        required: true
    },
    authTag: {
        type: String
    },
    fileHash: {
        type: String,
        required: true
    },
    proof: {
        type: Object
    },
    status: {
        type: String,
        enum: ['pending', 'downloaded', 'decrypted'],
        default: 'pending'
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

export const User = mongoose.model('User', userSchema);
export const ContactRequest = mongoose.model('ContactRequest', contactRequestSchema);
export const Transfer = mongoose.model('Transfer', transferSchema);

