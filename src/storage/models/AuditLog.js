/**
 * Audit Log Model
 * MongoDB schema for audit trail
 */

import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema({
    logId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },

    type: {
        type: String,
        enum: [
            'ENCRYPTION',
            'DECRYPTION',
            'KEY_GENERATION',
            'KEY_IMPORT',
            'KEY_EXPORT',
            'TRANSFER_SEND',
            'TRANSFER_RECEIVE',
            'LOGIN',
            'LOGOUT',
            'SECURITY_EVENT',
            'ERROR'
        ],
        required: true,
        index: true
    },

    severity: {
        type: String,
        enum: ['info', 'warning', 'error', 'critical'],
        default: 'info'
    },

    // Hash chain for tamper detection
    previousHash: {
        type: String,
        required: true
    },

    hash: {
        type: String,
        required: true,
        index: true
    },

    // Event data
    data: {
        type: mongoose.Schema.Types.Mixed,
        required: true
    },

    // Related entities
    relatedEntities: {
        userId: mongoose.Schema.Types.ObjectId,
        keyId: String,
        transferId: String,
        proofId: String
    },

    // Client info
    client: {
        ip: String,
        userAgent: String,
        device: String
    },

    // Processing
    processed: {
        type: Boolean,
        default: false
    },

    processedAt: Date,

    // Retention
    expiresAt: {
        type: Date,
        index: true
    }
}, {
    timestamps: true
});

// Indexes
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ type: 1, createdAt: -1 });
auditLogSchema.index({ 'relatedEntities.userId': 1, createdAt: -1 });

// TTL index for automatic cleanup (optional, default 90 days)
auditLogSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Static methods
auditLogSchema.statics.getChainForDate = async function (date) {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    return this.find({
        createdAt: { $gte: startOfDay, $lte: endOfDay }
    }).sort({ createdAt: 1 });
};

auditLogSchema.statics.verifyChain = async function (date) {
    const logs = await this.getChainForDate(date);

    if (logs.length === 0) {
        return { valid: true, entries: 0, message: 'No logs to verify' };
    }

    let previousHash = '0'.repeat(64);

    for (let i = 0; i < logs.length; i++) {
        const log = logs[i];

        if (log.previousHash !== previousHash) {
            return {
                valid: false,
                entries: logs.length,
                brokenAt: i,
                message: `Chain broken at entry ${i}`
            };
        }

        previousHash = log.hash;
    }

    return {
        valid: true,
        entries: logs.length,
        message: 'Chain verified successfully'
    };
};

auditLogSchema.statics.getStats = async function (days = 7) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const pipeline = [
        { $match: { createdAt: { $gte: startDate } } },
        {
            $group: {
                _id: '$type',
                count: { $sum: 1 }
            }
        }
    ];

    const results = await this.aggregate(pipeline);

    const stats = {
        encryptions: 0,
        decryptions: 0,
        keyGenerations: 0,
        transfers: 0,
        errors: 0
    };

    for (const result of results) {
        switch (result._id) {
            case 'ENCRYPTION':
                stats.encryptions = result.count;
                break;
            case 'DECRYPTION':
                stats.decryptions = result.count;
                break;
            case 'KEY_GENERATION':
                stats.keyGenerations = result.count;
                break;
            case 'TRANSFER_SEND':
            case 'TRANSFER_RECEIVE':
                stats.transfers += result.count;
                break;
            case 'ERROR':
                stats.errors = result.count;
                break;
        }
    }

    return stats;
};

auditLogSchema.statics.getRecentActivity = function (limit = 20) {
    return this.find({ type: { $ne: 'ERROR' } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select('logId type data createdAt');
};

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;
