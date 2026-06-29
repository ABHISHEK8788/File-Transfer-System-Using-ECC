/**
 * ECC Key Decryptor
 * Decrypts symmetric keys using ECC private key
 */

import elliptic from 'elliptic';
import crypto from 'crypto';

const { ec: EC } = elliptic;
const ec = new EC('secp256k1');

export class KeyDecryptor {
    constructor() {
        this.curve = 'secp256k1';
    }

    /**
     * Decrypt a symmetric key using recipient's ECC private key
     * 
     * @param {Object} encryptedKeyData - Encrypted key package
     * @param {string} privateKeyHex - Recipient's private key in hex
     * @returns {Object} Decrypted key info
     */
    decryptSymmetricKey(encryptedKeyData, privateKeyHex) {
        const startTime = Date.now();

        const {
            ephemeralPublicKey,
            encryptedKey,
            iv,
            authTag
        } = encryptedKeyData;

        // Import private key
        const recipientKeyPair = ec.keyFromPrivate(privateKeyHex);

        // Import ephemeral public key from sender
        const ephemeralPublic = ec.keyFromPublic(ephemeralPublicKey, 'hex');

        // Derive shared secret using ECDH
        const sharedSecret = recipientKeyPair.derive(ephemeralPublic.getPublic());

        // Derive decryption key from shared secret using HKDF
        const derivedKey = this.deriveKey(sharedSecret.toArray());

        // Decrypt the symmetric key using AES-256-GCM
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            derivedKey,
            Buffer.from(iv, 'hex')
        );
        decipher.setAuthTag(Buffer.from(authTag, 'hex'));

        let decrypted = decipher.update(Buffer.from(encryptedKey, 'hex'));
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        const decryptionTime = Date.now() - startTime;

        // Calculate Time Saved vs RSA (Estimated)
        // RSA-2048 Decrypt is expensive (~15-20ms)
        // ECC ECDH + AES is cheap (~1ms)
        const estimatedRSATime = 15.0; // ms
        const timeSaved = Math.max(0, estimatedRSATime - decryptionTime).toFixed(2);
        const speedup = (estimatedRSATime / (decryptionTime || 0.1)).toFixed(1);

        return {
            key: decrypted.toString('hex'),
            keyBuffer: decrypted,
            algorithm: encryptedKeyData.keyMetadata?.algorithm || 'unknown',
            keyLength: encryptedKeyData.keyMetadata?.keyLength || decrypted.length * 8,
            fileIv: encryptedKeyData.fileIv,
            decryptionTime,
            timeSaved,
            speedup,
            verified: true,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Derive decryption key from shared secret using HKDF
     * Must match the derivation in KeyEncryptor
     */
    deriveKey(sharedSecret) {
        const salt = Buffer.alloc(32, 0);
        const info = Buffer.from('ecc-symmetric-key-encryption');

        // HKDF Extract
        const prk = crypto.createHmac('sha256', salt)
            .update(Buffer.from(sharedSecret))
            .digest();

        // HKDF Expand
        const infoBuffer = Buffer.concat([info, Buffer.from([1])]);
        const okm = crypto.createHmac('sha256', prk)
            .update(infoBuffer)
            .digest();

        return okm;
    }

    /**
     * Decrypt an encrypted key package
     * Full workflow for decrypting received encrypted key
     */
    decryptKeyPackage(encryptedPackage, privateKeyHex) {
        // Verify package integrity
        if (!this.verifyPackageIntegrity(encryptedPackage)) {
            throw new Error('Invalid encrypted key package');
        }

        const decryptedKey = this.decryptSymmetricKey(encryptedPackage, privateKeyHex);

        return {
            ...decryptedKey,
            sender: encryptedPackage.sender,
            originalTimestamp: encryptedPackage.timestamp,
            keyMetadata: encryptedPackage.keyMetadata
        };
    }

    /**
     * Verify the integrity of an encrypted key package
     */
    verifyPackageIntegrity(encryptedPackage) {
        const requiredFields = [
            'ephemeralPublicKey',
            'encryptedKey',
            'iv',
            'authTag'
        ];

        for (const field of requiredFields) {
            if (!encryptedPackage[field]) {
                return false;
            }
        }

        // Verify ephemeral public key is valid
        try {
            const key = ec.keyFromPublic(encryptedPackage.ephemeralPublicKey, 'hex');
            if (!key.validate().result) {
                return false;
            }
        } catch (error) {
            return false;
        }

        return true;
    }

    /**
     * Verify a private key matches a public key
     */
    verifyKeyPair(privateKeyHex, publicKeyHex) {
        try {
            const keyPair = ec.keyFromPrivate(privateKeyHex);
            const derivedPublic = keyPair.getPublic('hex');
            return derivedPublic === publicKeyHex;
        } catch (error) {
            return false;
        }
    }

    /**
     * Import and validate a private key
     */
    importPrivateKey(privateKeyHex) {
        try {
            const keyPair = ec.keyFromPrivate(privateKeyHex);
            return {
                valid: true,
                keyPair,
                publicKey: keyPair.getPublic('hex')
            };
        } catch (error) {
            return {
                valid: false,
                error: error.message
            };
        }
    }
}

export default KeyDecryptor;
