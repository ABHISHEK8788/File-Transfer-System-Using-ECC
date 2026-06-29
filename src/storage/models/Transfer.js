/**
 * Transfer Model
 * MongoDB schema for file transfer records
 */

import mongoose from 'mongoose';

const transferSchema = new mongoose.Schema({
    transferId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },

    type: {
        type: String,
        enum: ['encryption', 'decryption', 'transfer'],
        required: true
    },

    status: {
        type: String,
        enum: ['pending', 'in-progress', 'completed', 'failed'],
        default: 'pending'
    },

    // File Information
    file: {
        originalName: String,
        encryptedName: String,
        originalSize: Number,
        encryptedSize: Number,
        mimeType: String
    },

    // Encryption Details
    encryption: {
        keyEncryption: {
            type: String,
            default: 'ECC'
        },
        curve: {
            type: String,
            default: 'secp256k1'
        },
        fileEncryption: String,
        mode: String
    },

    // Hashes
    hashes: {
        originalHash: String,
        encryptedHash: String
    },

    // Participants
    sender: {
        keyId: String,
        name: String
    },

    recipient: {
        keyId: String,
        name: String,
        publicKeyFingerprint: String
    },

    // Proof
    proofId: {
        type: String,
        index: true
    },

    // Timing
    timing: {
        keyGeneration: Number,
        keyEncryption: Number,
        fileEncryption: Number,
        total: Number
    },

    // Transfer specific
    transfer: {
        method: {
            type: String,
            enum: ['websocket', 'http', 'direct'],
        },
        serverUrl: String,
        receivedAt: Date
    },

    // Error handling
    error: {
        message: String,
        code: String,
        stack: String
    },

    // Cloudinary (for cloud storage)
    cloudinary: {
        publicId: String,
        url: String,
        secureUrl: String
    },

    // Owner
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },

    metadata: {
        type: Map,
        of: mongoose.Schema.Types.Mixed
    }
}, {
    timestamps: true
});

// Indexes
transferSchema.index({ status: 1, createdAt: -1 });
transferSchema.index({ 'sender.name': 1 });
transferSchema.index({ 'recipient.name': 1 });
transferSchema.index({ type: 1, status: 1 });

// Virtual for duration
transferSchema.virtual('duration').get(function () {
    return this.timing?.total || 0;
});

// Static methods
transferSchema.statics.getStats = async function (days = 7) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const stats = await this.aggregate([
        { $match: { createdAt: { $gte: startDate } } },
        {
            $group: {
                _id: '$type',
                count: { $sum: 1 },
                totalSize: { $sum: '$file.originalSize' }
            }
        }
    ]);

    return stats;
};

transferSchema.statics.getAlgorithmDistribution = async function () {
    return this.aggregate([
        { $match: { type: 'encryption', status: 'completed' } },
        {
            $group: {
                _id: '$encryption.fileEncryption',
                count: { $sum: 1 }
            }
        }
    ]);
};

export const Transfer = mongoose.model('Transfer', transferSchema);
export default Transfer;
