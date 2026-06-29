/**
 * DES/3DES File Encryptor
 * Implements DES and Triple DES file encryption for legacy compatibility
 */

import crypto from 'crypto';
import fs from 'fs';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { Transform } from 'stream';
import EventEmitter from 'events';

export class DESEncryptor extends EventEmitter {
    constructor(options = {}) {
        super();
        this.useTripleDES = options.useTripleDES !== false; // Default to 3DES
        this.chunkSize = options.chunkSize || 64 * 1024; // 64KB chunks
    }

    /**
     * Get the algorithm name based on configuration
     */
    getAlgorithm() {
        return this.useTripleDES ? 'des-ede3-cbc' : 'des-cbc';
    }

    /**
     * Get required key size in bytes
     */
    getKeySize() {
        return this.useTripleDES ? 24 : 8; // 192 bits for 3DES, 64 bits for DES
    }

    /**
     * Encrypt a file using DES/3DES
     */
    async encryptFile(inputPath, outputPath, keyHex, ivHex = null) {
        const startTime = Date.now();
        const stats = fs.statSync(inputPath);
        const fileSize = stats.size;

        const key = Buffer.from(keyHex, 'hex');
        const iv = ivHex ? Buffer.from(ivHex, 'hex') : crypto.randomBytes(8);

        const algorithm = this.getAlgorithm();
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

        // Calculate encrypted file hash
        const encryptedHash = await this.calculateFileHash(outputPath);

        const encryptionTime = Date.now() - startTime;

        return {
            success: true,
            algorithm,
            type: this.useTripleDES ? '3DES' : 'DES',
            keySize: this.getKeySize() * 8,
            iv: iv.toString('hex'),
            inputPath,
            outputPath,
            originalSize: fileSize,
            encryptedSize: fs.statSync(outputPath).size,
            originalHash,
            encryptedHash,
            encryptionTime,
            chunksProcessed: chunkCount,
            timestamp: new Date().toISOString(),
            warning: this.useTripleDES ? null : 'DES is considered insecure. Use 3DES or AES for production.'
        };
    }

    /**
     * Decrypt a file encrypted with DES/3DES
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
        const headerSize = 48; // DES header size
        const encryptedData = fileContent.subarray(headerSize);

        const decipher = crypto.createDecipheriv(algorithm, key, iv);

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
            integrityVerified: decryptedHash.startsWith(header.originalHash),
            decryptionTime: Date.now() - startTime,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Create file header with encryption metadata
     */
    createHeader(iv, algorithm, fileSize, originalHash) {
        const header = Buffer.alloc(48);

        // Magic bytes (4 bytes)
        header.write('DESX', 0);

        // Version (1 byte)
        header.writeUInt8(1, 4);

        // Algorithm code (1 byte): 1=DES, 2=3DES
        header.writeUInt8(algorithm.includes('ede3') ? 2 : 1, 5);

        // IV (8 bytes at position 6)
        iv.copy(header, 6);

        // Original file size (8 bytes at position 16)
        header.writeBigUInt64BE(BigInt(fileSize), 16);

        // Original hash first 16 bytes (at position 24)
        Buffer.from(originalHash, 'hex').subarray(0, 16).copy(header, 24);

        // Padding flag at position 40
        header.writeUInt8(1, 40);

        return header;
    }

    /**
     * Parse file header
     */
    parseHeader(fileContent) {
        const header = fileContent.subarray(0, 48);

        const magic = header.subarray(0, 4).toString();
        if (magic !== 'DESX') {
            throw new Error('Invalid DES encrypted file format');
        }

        const version = header.readUInt8(4);
        const algoCode = header.readUInt8(5);
        const iv = header.subarray(6, 14);
        const originalSize = Number(header.readBigUInt64BE(16));
        const originalHashPartial = header.subarray(24, 40).toString('hex');

        return {
            version,
            algorithm: algoCode === 2 ? 'des-ede3-cbc' : 'des-cbc',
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
     * Generate a new DES/3DES key
     */
    generateKey() {
        const keyBytes = this.getKeySize();
        const key = crypto.randomBytes(keyBytes);
        const iv = crypto.randomBytes(8);

        return {
            key: key.toString('hex'),
            iv: iv.toString('hex'),
            algorithm: this.getAlgorithm(),
            type: this.useTripleDES ? '3DES' : 'DES',
            keySize: keyBytes * 8
        };
    }

    /**
     * Encrypt data in memory (for small data)
     */
    encryptData(data, keyHex, ivHex = null) {
        const key = Buffer.from(keyHex, 'hex');
        const iv = ivHex ? Buffer.from(ivHex, 'hex') : crypto.randomBytes(8);

        const algorithm = this.getAlgorithm();
        const cipher = crypto.createCipheriv(algorithm, key, iv);

        const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
        let encrypted = cipher.update(dataBuffer);
        encrypted = Buffer.concat([encrypted, cipher.final()]);

        return {
            encrypted: encrypted.toString('hex'),
            iv: iv.toString('hex'),
            algorithm,
            type: this.useTripleDES ? '3DES' : 'DES'
        };
    }

    /**
     * Decrypt data in memory
     */
    decryptData(encryptedHex, keyHex, ivHex) {
        const key = Buffer.from(keyHex, 'hex');
        const iv = Buffer.from(ivHex, 'hex');
        const encrypted = Buffer.from(encryptedHex, 'hex');

        const algorithm = this.getAlgorithm();
        const decipher = crypto.createDecipheriv(algorithm, key, iv);

        let decrypted = decipher.update(encrypted);
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        return decrypted;
    }
}

export default DESEncryptor;
