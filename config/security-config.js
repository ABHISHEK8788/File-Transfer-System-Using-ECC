/**
 * Security Configuration
 * Security settings for encryption and authentication
 */

export const securityConfig = {
    // ECC Settings
    ecc: {
        curve: 'secp256k1',
        keySize: 256,
        signatureAlgorithm: 'ECDSA'
    },

    // Key Storage
    keyStorage: {
        path: process.env.KEY_STORAGE_PATH || './keys',
        encryption: {
            algorithm: 'aes-256-gcm',
            iterations: 100000, // PBKDF2 iterations
            saltLength: 16,
            ivLength: 12
        }
    },

    // File Encryption Defaults
    fileEncryption: {
        defaultAlgorithm: 'aes-256-gcm',
        allowedAlgorithms: ['aes-256-gcm', 'aes-256-cbc', 'aes-128-gcm', 'des-ede3-cbc', 'dh-aes-256-gcm'],
        chunkSize: 64 * 1024
    },

    // Authentication
    auth: {
        jwtSecret: process.env.JWT_SECRET || 'change-this-in-production',
        jwtExpiry: '24h',
        sessionSecret: process.env.SESSION_SECRET || 'change-this-too',
        bcryptRounds: 12
    },

    // Rate Limiting
    rateLimit: {
        keyGeneration: {
            windowMs: 60 * 60 * 1000, // 1 hour
            max: 10 // 10 key generations per hour
        },
        encryption: {
            windowMs: 60 * 60 * 1000,
            max: 100 // 100 encryptions per hour
        },
        login: {
            windowMs: 15 * 60 * 1000, // 15 minutes
            max: 5 // 5 login attempts per 15 minutes
        }
    },

    // Audit
    audit: {
        enabled: true,
        retentionDays: 90,
        hashChain: true
    },

    // Password Policy
    passwordPolicy: {
        minLength: 8,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecial: false
    }
};

export default securityConfig;
