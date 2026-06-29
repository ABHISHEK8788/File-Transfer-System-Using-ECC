/**
 * ECDH-AES Encryptor
 * Uses Elliptic Curve Diffie-Hellman for key exchange + AES for file encryption
 * Now uses secp256k1 (same as other ECC operations) for consistency
 */

import elliptic from 'elliptic';
import crypto from 'crypto';
import fs from 'fs';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { Transform } from 'stream';
import EventEmitter from 'events';

const { ec: EC } = elliptic;
const ec = new EC('secp256k1');

export class DHEncryptor extends EventEmitter {
    constructor(options = {}) {
        super();
        this.curve = 'secp256k1';
        this.chunkSize = options.chunkSize || 64 * 1024;
    }

    /**
     * Generate ECDH key pair (compatible with existing ECC keys)
     */
    generateKeyPair() {
        const keyPair = ec.genKeyPair();

        return {
            publicKey: keyPair.getPublic('hex'),
            privateKey: keyPair.getPrivate('hex'),
            curve: this.curve
        };
    }

    /**
     * Compute shared secret from peer's public key using ECDH
     * Works with existing ECC (secp256k1) keys
     */
    computeSharedSecret(ownPrivateKeyHex, peerPublicKeyHex) {
        // Import own private key
        const ownKeyPair = ec.keyFromPrivate(ownPrivateKeyHex);

        // Import peer's public key
        const peerPublicKey = ec.keyFromPublic(peerPublicKeyHex, 'hex');

        // Derive shared secret using ECDH
        const sharedPoint = ownKeyPair.derive(peerPublicKey.getPublic());
        const sharedSecret = Buffer.from(sharedPoint.toArray());

        // Derive AES key from shared secret using HKDF
        const derivedKey = this.deriveKey(sharedSecret);

        return {
            sharedSecret: sharedSecret.toString('hex'),
            encryptionKey: derivedKey.key,
            iv: derivedKey.iv,
            macKey: derivedKey.macKey
        };
    }

    /**
     * Derive encryption keys from shared secret using HKDF
     */
    deriveKey(sharedSecret) {
        const salt = Buffer.alloc(32, 0);
        const info = Buffer.from('ecdh-aes-file-encryption-v1');

        // HKDF Extract
        const prk = crypto.createHmac('sha256', salt)
            .update(sharedSecret)
            .digest();

        // HKDF Expand for encryption key
        const keyInfo = Buffer.concat([info, Buffer.from('-key'), Buffer.from([1])]);
        const key = crypto.createHmac('sha256', prk)
            .update(keyInfo)
            .digest();

        // HKDF Expand for IV
        const ivInfo = Buffer.concat([info, Buffer.from('-iv'), Buffer.from([2])]);
        const iv = crypto.createHmac('sha256', prk)
            .update(ivInfo)
            .digest()
            .subarray(0, 12); // 12 bytes for GCM

        // HKDF Expand for MAC key
        const macInfo = Buffer.concat([info, Buffer.from('-mac'), Buffer.from([3])]);
        const macKey = crypto.createHmac('sha256', prk)
            .update(macInfo)
            .digest();

        return {
            key: key.toString('hex'),
            iv: iv.toString('hex'),
            macKey: macKey.toString('hex')
        };
    }

    /**
     * Encrypt a file using ECDH-derived key + AES-256-GCM
     * Uses recipient's ECC public key (secp256k1)
     */
    async encryptFile(inputPath, outputPath, recipientPublicKeyHex) {
        const startTime = Date.now();
        const stats = fs.statSync(inputPath);
        const fileSize = stats.size;

        // Generate ephemeral ECC key pair
        const ephemeralKeyPair = this.generateKeyPair();

        // Compute shared secret using ECDH
        const secret = this.computeSharedSecret(ephemeralKeyPair.privateKey, recipientPublicKeyHex);

        const key = Buffer.from(secret.encryptionKey, 'hex');
        const iv = Buffer.from(secret.iv, 'hex');

        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

        // Track progress
        let processedBytes = 0;
        let chunkCount = 0;
        const totalChunks = Math.ceil(fileSize / this.chunkSize);

        // Calculate original file hash
        const originalHash = await this.calculateFileHash(inputPath);

        // Create progress transform stream
        const progressTransform = new Transform({
            transform: (chunk, encoding, callback) => {
                processedBytes += chunk.length;
                chunkCount++;

                const progress = Math.round((processedBytes / fileSize) * 100);
                this.emit('progress', {
                    progress,
                    processedBytes,
                    totalBytes: fileSize,
                    currentChunk: chunkCount,
                    totalChunks,
                    speed: processedBytes / ((Date.now() - startTime) / 1000)
                });

                callback(null, chunk);
            }
        });

        // Create output file with header
        const header = this.createHeader(ephemeralKeyPair.publicKey, this.curve, fileSize, originalHash);
        fs.writeFileSync(outputPath, header);

        // Encrypt file
        const readStream = createReadStream(inputPath, { highWaterMark: this.chunkSize });
        const writeStream = createWriteStream(outputPath, { flags: 'a' });

        await pipeline(readStream, progressTransform, cipher, writeStream);

        // Append auth tag
        const authTag = cipher.getAuthTag();
        fs.appendFileSync(outputPath, authTag);

        // Calculate encrypted file hash
        const encryptedHash = await this.calculateFileHash(outputPath);

        const encryptionTime = Date.now() - startTime;

        return {
            success: true,
            algorithm: 'ECC-AES-256-GCM',
            curve: this.curve,
            ephemeralPublicKey: ephemeralKeyPair.publicKey,
            inputPath,
            outputPath,
            originalSize: fileSize,
            encryptedSize: fs.statSync(outputPath).size,
            originalHash,
            encryptedHash,
            encryptionTime,
            chunksProcessed: chunkCount,
            forwardSecrecy: true,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Decrypt a file encrypted with ECDH + AES
     */
    async decryptFile(inputPath, outputPath, ownPrivateKeyHex) {
        const startTime = Date.now();

        const fileContent = fs.readFileSync(inputPath);

        // Parse header to get ephemeral public key
        const header = this.parseHeader(fileContent);

        // Compute shared secret using sender's ephemeral public key
        const secret = this.computeSharedSecret(ownPrivateKeyHex, header.ephemeralPublicKey);

        const key = Buffer.from(secret.encryptionKey, 'hex');
        const iv = Buffer.from(secret.iv, 'hex');

        // Extract encrypted data and auth tag
        const headerSize = 256; // ECDH header size
        const authTag = fileContent.subarray(fileContent.length - 16);
        const encryptedData = fileContent.subarray(headerSize, fileContent.length - 16);

        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(authTag);

        let decrypted = decipher.update(encryptedData);
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        fs.writeFileSync(outputPath, decrypted);

        const decryptedHash = await this.calculateFileHash(outputPath);

        return {
            success: true,
            algorithm: 'ECC-AES-256-GCM',
            inputPath,
            outputPath,
            decryptedSize: decrypted.length,
            decryptedHash,
            originalHash: header.originalHash,
            integrityVerified: decryptedHash.startsWith(header.originalHash),
            decryptionTime: Date.now() - startTime,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Create file header with ECDH parameters
     */
    createHeader(ephemeralPublicKey, curve, fileSize, originalHash) {
        const header = Buffer.alloc(256);

        // Magic bytes (4 bytes) - changed to ECDH
        header.write('ECDH', 0);

        // Version (1 byte)
        header.writeUInt8(1, 4);

        // Curve name length and name (1 + 10 bytes at position 5)
        header.writeUInt8(curve.length, 5);
        header.write(curve, 6);

        // Original file size (8 bytes at position 20)
        header.writeBigUInt64BE(BigInt(fileSize), 20);

        // Original hash first 16 bytes (at position 28)
        Buffer.from(originalHash, 'hex').subarray(0, 16).copy(header, 28);

        // Ephemeral public key length (2 bytes at position 44)
        const pubKeyBuffer = Buffer.from(ephemeralPublicKey, 'hex');
        header.writeUInt16BE(pubKeyBuffer.length, 44);

        // Ephemeral public key (starting at position 46)
        pubKeyBuffer.copy(header, 46);

        return header;
    }

    /**
     * Parse file header
     */
    parseHeader(fileContent) {
        const header = fileContent.subarray(0, 256);

        const magic = header.subarray(0, 4).toString();
        if (magic !== 'ECDH' && magic !== 'DHAE') {
            throw new Error('Invalid ECDH-AES encrypted file format');
        }

        const version = header.readUInt8(4);
        const curveLength = header.readUInt8(5);
        const curve = header.subarray(6, 6 + curveLength).toString();
        const originalSize = Number(header.readBigUInt64BE(20));
        const originalHashPartial = header.subarray(28, 44).toString('hex');
        const pubKeyLength = header.readUInt16BE(44);
        const ephemeralPublicKey = header.subarray(46, 46 + pubKeyLength).toString('hex');

        return {
            version,
            curve,
            originalSize,
            originalHash: originalHashPartial,
            ephemeralPublicKey
        };
    }

    /**
     * Calculate SHA-256 hash of a file
     */
    async calculateFileHash(filePath) {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash('sha256');
            const stream = createReadStream(filePath);

            stream.on('data', data => hash.update(data));
            stream.on('end', () => resolve(hash.digest('hex')));
            stream.on('error', reject);
        });
    }

    /**
     * Encrypt data in memory using ECDH
     */
    encryptData(data, recipientPublicKeyHex) {
        // Generate ephemeral key pair
        const keyPair = this.generateKeyPair();

        // Compute shared secret
        const secret = this.computeSharedSecret(keyPair.privateKey, recipientPublicKeyHex);

        const key = Buffer.from(secret.encryptionKey, 'hex');
        const iv = Buffer.from(secret.iv, 'hex');

        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

        const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
        let encrypted = cipher.update(dataBuffer);
        encrypted = Buffer.concat([encrypted, cipher.final()]);

        return {
            encrypted: encrypted.toString('hex'),
            authTag: cipher.getAuthTag().toString('hex'),
            ephemeralPublicKey: keyPair.publicKey,
            curve: this.curve,
            algorithm: 'ECDH-AES-256-GCM'
        };
    }

    /**
     * Decrypt data in memory using ECDH
     */
    decryptData(encryptedHex, authTagHex, ephemeralPublicKeyHex, ownPrivateKeyHex) {
        // Compute shared secret
        const secret = this.computeSharedSecret(ownPrivateKeyHex, ephemeralPublicKeyHex);

        const key = Buffer.from(secret.encryptionKey, 'hex');
        const iv = Buffer.from(secret.iv, 'hex');

        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

        let decrypted = decipher.update(Buffer.from(encryptedHex, 'hex'));
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        return decrypted;
    }
}

export default DHEncryptor;
