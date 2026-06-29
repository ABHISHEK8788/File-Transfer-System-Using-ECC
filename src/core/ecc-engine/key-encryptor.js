/**
 * ECC Key Encryptor
 * Encrypts symmetric keys (AES/DES) using ECC public key
 */

import elliptic from 'elliptic';
import crypto from 'crypto';

const { ec: EC } = elliptic;
const ec = new EC('secp256k1');

export class KeyEncryptor {
    constructor() {
        this.curve = 'secp256k1';
    }

    /**
     * Encrypt a symmetric key using recipient's ECC public key
     * Uses ECIES (Elliptic Curve Integrated Encryption Scheme)
     * 
     * @param {Buffer|string} symmetricKey - The symmetric key to encrypt
     * @param {string} recipientPublicKeyHex - Recipient's public key in hex
     * @returns {Object} Encrypted key data
     */
    encryptSymmetricKey(symmetricKey, recipientPublicKeyHex) {
        const startTime = Date.now();
        const logs = [];

        logs.push(`[${new Date().toISOString()}] Starting ECC-based key encryption (ECIES)`);

        // Generate ephemeral key pair
        const ephemeralKeyPair = ec.genKeyPair();
        const ephemeralPublicKey = ephemeralKeyPair.getPublic('hex');
        logs.push(`[Generating Ephemeral Key] Created temporary secp256k1 key pair`);
        logs.push(`[Ephemeral Public Key] ${ephemeralPublicKey.substring(0, 32)}...`);

        // Import recipient's public key
        const recipientPublicKey = ec.keyFromPublic(recipientPublicKeyHex, 'hex');
        logs.push(`[Importing Recipient Key] Loaded recipient public key`);

        // Derive shared secret using ECDH
        const sharedSecret = ephemeralKeyPair.derive(recipientPublicKey.getPublic());
        logs.push(`[ECDH Key Exchange] Derived shared secret from ephemeral priv + recipient pub`);

        // Derive encryption key from shared secret using HKDF
        const derivedKey = this.deriveKey(sharedSecret.toArray());
        logs.push(`[HKDF Derivation] Derived AES-256 wrapping key from shared secret`);

        // Encrypt the symmetric key using AES-256-GCM
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);

        const keyBuffer = Buffer.isBuffer(symmetricKey)
            ? symmetricKey
            : Buffer.from(symmetricKey, 'hex');

        let encrypted = cipher.update(keyBuffer);
        encrypted = Buffer.concat([encrypted, cipher.final()]);
        const authTag = cipher.getAuthTag();

        const encryptionTime = Date.now() - startTime;
        
        // Calculate Time Saved (Comparing to Ephemeral RSA-2048 which requires approx 300ms for KeyGen + Encrypt)
        const estimatedRSATime = 300.0; // ms
        const timeSaved = Math.max(0, estimatedRSATime - encryptionTime).toFixed(2);
        const speedup = (estimatedRSATime / (encryptionTime || 0.1)).toFixed(1);

        logs.push(`[Performance] ECC Usage Time: ${encryptionTime}ms`);
        logs.push(`[Performance] RSA Equivalent: ~${estimatedRSATime}ms`);
        logs.push(`[Performance] Time Saved: ${timeSaved}ms (${speedup}x speedup)`);
        logs.push(`[Encryption Complete] Wrapped symmetric key in ${encryptionTime}ms`);

        return {
            ephemeralPublicKey,
            encryptedKey: encrypted.toString('hex'),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex'),
            algorithm: 'ECIES-AES-256-GCM',
            curve: this.curve,
            encryptionTime,
            timeSaved,
            speedup,
            timestamp: new Date().toISOString(),
            logs
        };
    }

    /**
     * Decrypt a symmetric key using recipient's ECC private key
     * Returns detailed object with metrics
     */
    decryptSymmetricKey(encryptedData, recipientPrivateKeyHex) {
        const startTime = Date.now();
        const logs = [];

        logs.push(`[${new Date().toISOString()}] Starting ECC Decryption`);

        // Import recipient's private key
        const recipientKey = ec.keyFromPrivate(recipientPrivateKeyHex);
        logs.push(`[Private Key] Loaded recipient private key`);

        // Import ephemeral public key
        const ephemeralPublicKey = ec.keyFromPublic(encryptedData.ephemeralPublicKey, 'hex');
        logs.push(`[Public Key] Loaded sender's ephemeral public key`);

        // Derive shared secret using ECDH
        const sharedSecret = recipientKey.derive(ephemeralPublicKey.getPublic());
        logs.push(`[ECDH] Derived shared secret`);

        // Derive decryption key from shared secret using HKDF
        const derivedKey = this.deriveKey(sharedSecret.toArray());
        logs.push(`[HKDF] Derived AES-256 unwrapping key`);

        // Decrypt the symmetric key using AES-256-GCM
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            derivedKey,
            Buffer.from(encryptedData.iv, 'hex')
        );
        decipher.setAuthTag(Buffer.from(encryptedData.authTag, 'hex'));

        let decrypted = decipher.update(Buffer.from(encryptedData.encryptedKey, 'hex'));
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        logs.push(`[AES-GCM] Unwrapped symmetric key`);

        const decryptionTime = Date.now() - startTime;
        
        // Calculate Time Saved (Comparing to Ephemeral RSA-2048 which requires approx 300ms for KeyGen + Decrypt)
        const estimatedRSATime = 300.0; // ms
        const timeSaved = Math.max(0, estimatedRSATime - decryptionTime).toFixed(2);
        const speedup = (estimatedRSATime / (decryptionTime || 0.1)).toFixed(1);

        logs.push(`[Performance] ECC Decryption Time: ${decryptionTime}ms`);
        logs.push(`[Performance] RSA Equivalent: ~${estimatedRSATime}ms`);
        logs.push(`[Performance] Time Saved: ${timeSaved}ms`);

        return {
            key: decrypted.toString('hex'),
            decryptionTime,
            timeSaved,
            speedup,
            logs
        };
    }

    /**
     * Derive encryption key from shared secret using HKDF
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
     * Generate a new random symmetric key for file encryption
     * @param {string} algorithm - 'aes-256' | 'aes-128' | 'des' | '3des'
     * @returns {Object} Generated key info
     */
    generateSymmetricKey(algorithm = 'aes-256') {
        let keyLength;
        let ivLength;

        switch (algorithm.toLowerCase()) {
            case 'aes-256':
                keyLength = 32; // 256 bits
                ivLength = 16;
                break;
            case 'aes-128':
                keyLength = 16; // 128 bits
                ivLength = 16;
                break;
            case 'des':
                keyLength = 8; // 56 bits (8 bytes with parity)
                ivLength = 8;
                break;
            case '3des':
            case 'des3':
                keyLength = 24; // 168 bits (24 bytes)
                ivLength = 8;
                break;
            default:
                keyLength = 32;
                ivLength = 16;
        }

        const key = crypto.randomBytes(keyLength);
        const iv = crypto.randomBytes(ivLength);

        return {
            key: key.toString('hex'),
            iv: iv.toString('hex'),
            algorithm,
            keyLength: keyLength * 8,
            ivLength: ivLength * 8,
            generatedAt: new Date().toISOString()
        };
    }

    /**
     * Create encrypted key package for transfer
     * Combines ECC-encrypted symmetric key with metadata
     */
    createEncryptedKeyPackage(symmetricKeyInfo, recipientPublicKeyHex, senderName = 'unknown') {
        const encryptedKeyData = this.encryptSymmetricKey(
            symmetricKeyInfo.key,
            recipientPublicKeyHex
        );

        // Separate logs from key package
        const { logs, ...keyPackageData } = encryptedKeyData;

        return {
            ...keyPackageData,
            keyMetadata: {
                algorithm: symmetricKeyInfo.algorithm,
                keyLength: symmetricKeyInfo.keyLength,
                ivLength: symmetricKeyInfo.ivLength
            },
            fileIv: symmetricKeyInfo.iv,
            sender: senderName,
            version: '1.0',
            logs // Include logs so caller can use them
        };
    }

    /**
     * Verify a public key is valid
     */
    verifyPublicKey(publicKeyHex) {
        try {
            const key = ec.keyFromPublic(publicKeyHex, 'hex');
            return key.validate().result;
        } catch (error) {
            return false;
        }
    }
}

export default KeyEncryptor;
