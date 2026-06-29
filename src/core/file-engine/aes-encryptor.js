/**
 * AES File Encryptor
 * Implements AES-256-GCM and AES-256-CBC file encryption
 */

import crypto from 'crypto';
import fs from 'fs';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { Transform } from 'stream';
import EventEmitter from 'events';

export class AESEncryptor extends EventEmitter {
    constructor(options = {}) {
        super();
        this.mode = options.mode || 'gcm'; // 'gcm' or 'cbc'
        this.keySize = options.keySize || 256;
        this.chunkSize = options.chunkSize || 64 * 1024; // 64KB chunks
    }

    /**
     * Encrypt a file using AES
     * @param {string} inputPath - Path to input file
     * @param {string} outputPath - Path to output encrypted file
     * @param {string} keyHex - Encryption key in hex
     * @param {string} ivHex - IV in hex (optional for GCM, required for CBC)
     * @returns {Object} Encryption result with metadata
     */
    async encryptFile(inputPath, outputPath, keyHex, ivHex = null) {
        const startTime = Date.now();
        const stats = fs.statSync(inputPath);
        const fileSize = stats.size;

        const key = Buffer.from(keyHex, 'hex');
        const iv = ivHex
            ? Buffer.from(ivHex, 'hex')
            : crypto.randomBytes(this.mode === 'gcm' ? 12 : 16);

        const algorithm = this.mode === 'gcm' ? 'aes-256-gcm' : 'aes-256-cbc';
        const cipher = crypto.createCipheriv(algorithm, key, iv);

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
        const header = this.createHeader(iv, algorithm, fileSize, originalHash);
        fs.writeFileSync(outputPath, header);

        // Encrypt file
        const readStream = createReadStream(inputPath, { highWaterMark: this.chunkSize });
        const writeStream = createWriteStream(outputPath, { flags: 'a' });

        await pipeline(readStream, progressTransform, cipher, writeStream);

        // For GCM, append auth tag
        let authTag = null;
        if (this.mode === 'gcm') {
            authTag = cipher.getAuthTag();
            fs.appendFileSync(outputPath, authTag);
        }

        // Calculate encrypted file hash
        const encryptedHash = await this.calculateFileHash(outputPath);

        const encryptionTime = Date.now() - startTime;

        return {
            success: true,
            algorithm,
            mode: this.mode.toUpperCase(),
            keySize: this.keySize,
            iv: iv.toString('hex'),
            authTag: authTag ? authTag.toString('hex') : null,
            inputPath,
            outputPath,
            originalSize: fileSize,
            encryptedSize: fs.statSync(outputPath).size,
            originalHash,
            encryptedHash,
            encryptionTime,
            chunksProcessed: chunkCount,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Decrypt a file encrypted with AES
     */
    async decryptFile(inputPath, outputPath, keyHex, ivHex = null) {
        const startTime = Date.now();

        const key = Buffer.from(keyHex, 'hex');
        const fileContent = fs.readFileSync(inputPath);

        // Parse header
        const header = this.parseHeader(fileContent);
        const algorithm = header.algorithm;
        const iv = ivHex ? Buffer.from(ivHex, 'hex') : header.iv;

        // Extract encrypted data
        let encryptedData;
        let authTag = null;

        const headerSize = 64; // Fixed header size

        if (algorithm.includes('gcm')) {
            // Last 16 bytes are auth tag
            authTag = fileContent.subarray(fileContent.length - 16);
            encryptedData = fileContent.subarray(headerSize, fileContent.length - 16);
        } else {
            encryptedData = fileContent.subarray(headerSize);
        }

        const decipher = crypto.createDecipheriv(algorithm, key, iv);

        if (authTag) {
            decipher.setAuthTag(authTag);
        }

        let decrypted = decipher.update(encryptedData);
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        fs.writeFileSync(outputPath, decrypted);

        const decryptedHash = await this.calculateFileHash(outputPath);

        return {
            success: true,
            algorithm,
            inputPath,
            outputPath,
            decryptedSize: decrypted.length,
            decryptedHash,
            originalHash: header.originalHash,
            integrityVerified: decryptedHash === header.originalHash,
            decryptionTime: Date.now() - startTime,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Create file header with encryption metadata
     */
    createHeader(iv, algorithm, fileSize, originalHash) {
        const header = Buffer.alloc(64);

        // Magic bytes (4 bytes)
        header.write('ECCF', 0);

        // Version (1 byte)
        header.writeUInt8(1, 4);

        // Algorithm code (1 byte): 1=GCM, 2=CBC
        header.writeUInt8(algorithm.includes('gcm') ? 1 : 2, 5);

        // IV length (1 byte)
        header.writeUInt8(iv.length, 6);

        // IV (12-16 bytes)
        iv.copy(header, 7);

        // Original file size (8 bytes at position 24)
        header.writeBigUInt64BE(BigInt(fileSize), 24);

        // Original hash first 16 bytes (at position 32)
        Buffer.from(originalHash, 'hex').subarray(0, 16).copy(header, 32);

        return header;
    }

    /**
     * Parse file header
     */
    parseHeader(fileContent) {
        const header = fileContent.subarray(0, 64);

        const magic = header.subarray(0, 4).toString();
        if (magic !== 'ECCF') {
            throw new Error('Invalid encrypted file format');
        }

        const version = header.readUInt8(4);
        const algoCode = header.readUInt8(5);
        const ivLength = header.readUInt8(6);
        const iv = header.subarray(7, 7 + ivLength);
        const originalSize = Number(header.readBigUInt64BE(24));
        const originalHashPartial = header.subarray(32, 48).toString('hex');

        return {
            version,
            algorithm: algoCode === 1 ? 'aes-256-gcm' : 'aes-256-cbc',
            iv,
            originalSize,
            originalHash: originalHashPartial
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
     * Generate a new AES key
     */
    generateKey() {
        const keyBytes = this.keySize / 8;
        const key = crypto.randomBytes(keyBytes);
        const iv = crypto.randomBytes(this.mode === 'gcm' ? 12 : 16);

        return {
            key: key.toString('hex'),
            iv: iv.toString('hex'),
            algorithm: `aes-${this.keySize}-${this.mode}`,
            keySize: this.keySize,
            mode: this.mode
        };
    }

    /**
     * Encrypt data in memory (for small data)
     */
    encryptData(data, keyHex, ivHex = null) {
        const key = Buffer.from(keyHex, 'hex');
        const iv = ivHex
            ? Buffer.from(ivHex, 'hex')
            : crypto.randomBytes(this.mode === 'gcm' ? 12 : 16);

        const algorithm = this.mode === 'gcm' ? 'aes-256-gcm' : 'aes-256-cbc';
        const cipher = crypto.createCipheriv(algorithm, key, iv);

        const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
        let encrypted = cipher.update(dataBuffer);
        encrypted = Buffer.concat([encrypted, cipher.final()]);

        const result = {
            encrypted: encrypted.toString('hex'),
            iv: iv.toString('hex'),
            algorithm
        };

        if (this.mode === 'gcm') {
            result.authTag = cipher.getAuthTag().toString('hex');
        }

        return result;
    }

    /**
     * Decrypt data in memory
     */
    decryptData(encryptedHex, keyHex, ivHex, authTagHex = null) {
        const key = Buffer.from(keyHex, 'hex');
        const iv = Buffer.from(ivHex, 'hex');
        const encrypted = Buffer.from(encryptedHex, 'hex');

        const algorithm = this.mode === 'gcm' ? 'aes-256-gcm' : 'aes-256-cbc';
        const decipher = crypto.createDecipheriv(algorithm, key, iv);

        if (this.mode === 'gcm' && authTagHex) {
            decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
        }

        let decrypted = decipher.update(encrypted);
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        return decrypted;
    }
}

export default AESEncryptor;
