/**
 * Proof Model
 * MongoDB schema for encryption proofs
 */

import mongoose from 'mongoose';

const proofSchema = new mongoose.Schema({
    proofId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },

    version: {
        type: String,
        default: '1.0.0'
    },

    type: {
        type: String,
        enum: ['ENCRYPTION_CERTIFICATE', 'DECRYPTION_CERTIFICATE'],
        required: true
    },

    signature: {
        type: String,
        required: true
    },

    // File Information
    file: {
        originalName: String,
        encryptedName: String,
        originalSize: Number,
        encryptedSize: Number
    },

    // Key Encryption Details
    keyEncryption: {
        algorithm: { type: String, default: 'ECC' },
        curve: { type: String, default: 'secp256k1' },
        keySize: { type: Number, default: 256 },
        method: { type: String, default: 'ECIES-AES-256-GCM' },
        status: String
    },

    // File Encryption Details
    fileEncryption: {
        algorithm: String,
        mode: String,
        keySize: Number,
        authenticatedEncryption: Boolean,
        status: String
    },

    // Integrity Hashes
    integrity: {
        hashAlgorithm: { type: String, default: 'SHA-256' },
        originalHash: String,
        encryptedHash: String,
        verified: Boolean
    },

    // Participants
    participants: {
        sender: {
            name: String,
            keyId: String
        },
        recipientKeyFingerprint: String
    },

    // Process Steps
    steps: [{
        step: Number,
        action: String,
        algorithm: String,
        details: mongoose.Schema.Types.Mixed,
        timestamp: Date
    }],

    // Timing
    timing: {
        keyGeneration: Number,
        fileEncryption: Number,
        keyEncryption: Number,
        totalTime: Number
    },

    // Related transfer
    transferId: {
        type: String,
        index: true
    },

    // Owner
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },

    // Verification
    verifications: [{
        verifiedAt: Date,
        verifiedBy: String,
        result: Boolean,
        notes: String
    }]
}, {
    timestamps: true
});

// Indexes
proofSchema.index({ type: 1, createdAt: -1 });
proofSchema.index({ 'file.originalName': 1 });

// Static methods
proofSchema.statics.findByTransfer = function (transferId) {
    return this.findOne({ transferId });
};

proofSchema.statics.getRecentProofs = function (limit = 10) {
    return this.find()
        .sort({ createdAt: -1 })
        .limit(limit)
        .select('proofId type file createdAt');
};

// Instance methods
proofSchema.methods.addVerification = async function (verifiedBy, result, notes = '') {
    this.verifications.push({
        verifiedAt: new Date(),
        verifiedBy,
        result,
        notes
    });
    await this.save();
};

export const Proof = mongoose.model('Proof', proofSchema);
export default Proof;
