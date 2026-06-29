/**
 * Key Model
 * MongoDB schema for storing ECC key metadata
 */

import mongoose from 'mongoose';

const keySchema = new mongoose.Schema({
    keyId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },

    name: {
        type: String,
        required: true,
        index: true
    },

    curve: {
        type: String,
        default: 'secp256k1'
    },

    publicKey: {
        type: String,
        required: true
    },

    publicKeyFingerprint: {
        type: String,
        required: true,
        index: true
    },

    isEncrypted: {
        type: Boolean,
        default: false
    },

    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        index: true
    },

    imported: {
        type: Boolean,
        default: false
    },

    importedFrom: String,

    lastUsed: Date,

    usageCount: {
        type: Number,
        default: 0
    },

    tags: [String],

    metadata: {
        type: Map,
        of: String
    }
}, {
    timestamps: true
});

// Indexes
keySchema.index({ name: 1, owner: 1 }, { unique: true });
keySchema.index({ createdAt: -1 });

// Methods
keySchema.methods.incrementUsage = async function () {
    this.usageCount += 1;
    this.lastUsed = new Date();
    await this.save();
};

export const Key = mongoose.model('Key', keySchema);
export default Key;
