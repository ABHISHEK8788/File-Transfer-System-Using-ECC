/**
 * ECC Key Generator
 * Generates ECC key pairs using secp256k1 curve
 */

import elliptic from 'elliptic';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

const { ec: EC } = elliptic;
const ec = new EC('secp256k1');

export class KeyGenerator {
    constructor(keyStoragePath = './keys') {
        this.keyStoragePath = keyStoragePath;
        this.curve = 'secp256k1';
    }

    /**
     * Generate a new ECC key pair
     * @param {string} name - Name/identifier for the key pair
     * @param {string} passphrase - Passphrase to encrypt private key
     * @returns {Object} Generated key pair info
     */
    async generateKeyPair(name, passphrase = '') {
        // Generate key pair
        const keyPair = ec.genKeyPair();

        const publicKey = keyPair.getPublic('hex');
        const privateKey = keyPair.getPrivate('hex');

        // Encrypt private key if passphrase provided
        const encryptedPrivateKey = passphrase
            ? this.encryptPrivateKey(privateKey, passphrase)
            : privateKey;

        const keyInfo = {
            name,
            curve: this.curve,
            publicKey,
            privateKey: encryptedPrivateKey,
            isEncrypted: !!passphrase,
            createdAt: new Date().toISOString(),
            keyId: crypto.randomUUID()
        };

        // Store keys
        await this.storeKeys(keyInfo);

        return {
            name,
            keyId: keyInfo.keyId,
            curve: this.curve,
            publicKey,
            privateKeyPath: path.join(this.keyStoragePath, 'private', `${name}.key`),
            publicKeyPath: path.join(this.keyStoragePath, 'public', `${name}.pub`),
            isEncrypted: !!passphrase,
            createdAt: keyInfo.createdAt
        };
    }

    /**
     * Encrypt private key with passphrase using AES-256-GCM
     */
    encryptPrivateKey(privateKey, passphrase) {
        const salt = crypto.randomBytes(16);
        const key = crypto.pbkdf2Sync(passphrase, salt, 100000, 32, 'sha256');
        const iv = crypto.randomBytes(12);

        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        let encrypted = cipher.update(privateKey, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        const authTag = cipher.getAuthTag();

        return JSON.stringify({
            encrypted,
            salt: salt.toString('hex'),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex')
        });
    }

    /**
     * Decrypt private key with passphrase
     */
    decryptPrivateKey(encryptedData, passphrase) {
        const { encrypted, salt, iv, authTag } = JSON.parse(encryptedData);

        const key = crypto.pbkdf2Sync(
            passphrase,
            Buffer.from(salt, 'hex'),
            100000,
            32,
            'sha256'
        );

        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            key,
            Buffer.from(iv, 'hex')
        );
        decipher.setAuthTag(Buffer.from(authTag, 'hex'));

        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        return decrypted;
    }

    /**
     * Store keys to file system
     */
    async storeKeys(keyInfo) {
        const privatePath = path.join(this.keyStoragePath, 'private');
        const publicPath = path.join(this.keyStoragePath, 'public');

        await fs.mkdir(privatePath, { recursive: true });
        await fs.mkdir(publicPath, { recursive: true });

        // Save private key (encrypted if passphrase was provided)
        await fs.writeFile(
            path.join(privatePath, `${keyInfo.name}.key`),
            JSON.stringify({
                keyId: keyInfo.keyId,
                name: keyInfo.name,
                curve: keyInfo.curve,
                privateKey: keyInfo.privateKey,
                isEncrypted: keyInfo.isEncrypted,
                createdAt: keyInfo.createdAt
            }, null, 2)
        );

        // Save public key
        await fs.writeFile(
            path.join(publicPath, `${keyInfo.name}.pub`),
            JSON.stringify({
                keyId: keyInfo.keyId,
                name: keyInfo.name,
                curve: keyInfo.curve,
                publicKey: keyInfo.publicKey,
                createdAt: keyInfo.createdAt
            }, null, 2)
        );
    }

    /**
     * Load key pair from storage
     */
    async loadKeyPair(name, passphrase = '') {
        const privatePath = path.join(this.keyStoragePath, 'private', `${name}.key`);
        const publicPath = path.join(this.keyStoragePath, 'public', `${name}.pub`);

        const privateData = JSON.parse(await fs.readFile(privatePath, 'utf8'));
        const publicData = JSON.parse(await fs.readFile(publicPath, 'utf8'));

        let privateKey = privateData.privateKey;
        if (privateData.isEncrypted) {
            if (!passphrase) {
                throw new Error('Passphrase required to decrypt private key');
            }
            privateKey = this.decryptPrivateKey(privateData.privateKey, passphrase);
        }

        return {
            ...privateData,
            privateKey,
            publicKey: publicData.publicKey,
            keyPair: ec.keyFromPrivate(privateKey)
        };
    }

    /**
     * Load public key only
     */
    async loadPublicKey(name) {
        const publicPath = path.join(this.keyStoragePath, 'public', `${name}.pub`);
        const publicData = JSON.parse(await fs.readFile(publicPath, 'utf8'));

        return {
            ...publicData,
            keyObject: ec.keyFromPublic(publicData.publicKey, 'hex')
        };
    }

    /**
     * Generate ephemeral key pair for session
     */
    generateEphemeralKeyPair() {
        const keyPair = ec.genKeyPair();
        return {
            publicKey: keyPair.getPublic('hex'),
            privateKey: keyPair.getPrivate('hex'),
            keyPair
        };
    }

    /**
     * Import public key from hex string
     */
    importPublicKey(publicKeyHex) {
        return ec.keyFromPublic(publicKeyHex, 'hex');
    }

    /**
     * Import private key from hex string
     */
    importPrivateKey(privateKeyHex) {
        return ec.keyFromPrivate(privateKeyHex);
    }

    /**
     * List all stored keys
     */
    async listKeys() {
        const publicPath = path.join(this.keyStoragePath, 'public');

        try {
            const files = await fs.readdir(publicPath);
            const keys = [];

            for (const file of files) {
                if (file.endsWith('.pub')) {
                    const data = JSON.parse(
                        await fs.readFile(path.join(publicPath, file), 'utf8')
                    );
                    keys.push(data);
                }
            }

            return keys;
        } catch (error) {
            if (error.code === 'ENOENT') {
                return [];
            }
            throw error;
        }
    }
}

export default KeyGenerator;
