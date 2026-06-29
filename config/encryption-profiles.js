/**
 * Encryption Profiles Configuration
 * Predefined encryption profiles for common use cases
 */

export const encryptionProfiles = {
    // Maximum security profile
    maximum: {
        name: 'Maximum Security',
        description: 'Highest security settings for sensitive data',
        keyEncryption: {
            curve: 'secp256k1',
            keySize: 256
        },
        fileEncryption: {
            algorithm: 'aes-256-gcm',
            keySize: 256,
            mode: 'gcm'
        },
        features: {
            ephemeralKeys: true,
            forwardSecrecy: true,
            multipleRecipients: false
        }
    },

    // Balanced profile (recommended for most use cases)
    balanced: {
        name: 'Balanced',
        description: 'Good security with reasonable performance',
        keyEncryption: {
            curve: 'secp256k1',
            keySize: 256
        },
        fileEncryption: {
            algorithm: 'aes-256-gcm',
            keySize: 256,
            mode: 'gcm'
        },
        features: {
            ephemeralKeys: true,
            forwardSecrecy: false,
            multipleRecipients: true
        }
    },

    // Fast encryption profile
    fast: {
        name: 'Fast Encryption',
        description: 'Optimized for speed with good security',
        keyEncryption: {
            curve: 'secp256k1',
            keySize: 256
        },
        fileEncryption: {
            algorithm: 'aes-128-gcm',
            keySize: 128,
            mode: 'gcm'
        },
        features: {
            ephemeralKeys: false,
            forwardSecrecy: false,
            multipleRecipients: true
        }
    },

    // Legacy compatibility profile
    legacy: {
        name: 'Legacy Compatibility',
        description: 'For systems requiring DES/3DES support',
        keyEncryption: {
            curve: 'secp256k1',
            keySize: 256
        },
        fileEncryption: {
            algorithm: 'des-ede3-cbc',
            keySize: 168,
            mode: 'cbc'
        },
        features: {
            ephemeralKeys: false,
            forwardSecrecy: false,
            multipleRecipients: false
        },
        warning: 'This profile uses legacy algorithms. Use only when required for compatibility.'
    },

    // Forward secrecy profile
    forwardSecrecy: {
        name: 'Forward Secrecy',
        description: 'Uses DH key exchange for perfect forward secrecy',
        keyEncryption: {
            method: 'ECDH',
            curve: 'secp256k1',
            keySize: 256
        },
        fileEncryption: {
            algorithm: 'dh-aes-256-gcm',
            keySize: 256,
            mode: 'gcm',
            dhGroup: 'modp14'
        },
        features: {
            ephemeralKeys: true,
            forwardSecrecy: true,
            multipleRecipients: false
        }
    }
};

/**
 * Get profile by name
 */
export function getProfile(name) {
    return encryptionProfiles[name] || encryptionProfiles.balanced;
}

/**
 * List all profiles
 */
export function listProfiles() {
    return Object.entries(encryptionProfiles).map(([key, profile]) => ({
        key,
        name: profile.name,
        description: profile.description,
        warning: profile.warning
    }));
}

export default encryptionProfiles;
