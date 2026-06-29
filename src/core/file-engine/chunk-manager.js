/**
 * Chunk Manager
 * Handles file splitting for large file encryption
 */

import fs from 'fs';
import { createReadStream, createWriteStream } from 'fs';
import path from 'path';
import crypto from 'crypto';
import EventEmitter from 'events';

export class ChunkManager extends EventEmitter {
    constructor(options = {}) {
        super();
        this.chunkSize = options.chunkSize || 10 * 1024 * 1024; // 10MB default
        this.tempDir = options.tempDir || './transfers/temp';
    }

    /**
     * Split a file into chunks
     */
    async splitFile(filePath, outputDir = null) {
        const targetDir = outputDir || this.tempDir;
        await fs.promises.mkdir(targetDir, { recursive: true });

        const stats = fs.statSync(filePath);
        const fileSize = stats.size;
        const totalChunks = Math.ceil(fileSize / this.chunkSize);
        const fileName = path.basename(filePath);
        const sessionId = crypto.randomUUID();

        const chunks = [];
        const readStream = createReadStream(filePath, { highWaterMark: this.chunkSize });

        let chunkIndex = 0;
        let processedBytes = 0;

        return new Promise((resolve, reject) => {
            readStream.on('data', async (data) => {
                readStream.pause();

                const chunkPath = path.join(targetDir, `${sessionId}_chunk_${chunkIndex.toString().padStart(5, '0')}`);
                const chunkHash = crypto.createHash('sha256').update(data).digest('hex');

                await fs.promises.writeFile(chunkPath, data);

                processedBytes += data.length;

                const chunkInfo = {
                    index: chunkIndex,
                    path: chunkPath,
                    size: data.length,
                    hash: chunkHash
                };

                chunks.push(chunkInfo);

                // Emit progress
                this.emit('progress', {
                    phase: 'splitting',
                    currentChunk: chunkIndex + 1,
                    totalChunks,
                    processedBytes,
                    totalBytes: fileSize,
                    progress: Math.round((processedBytes / fileSize) * 100)
                });

                chunkIndex++;
                readStream.resume();
            });

            readStream.on('end', () => {
                // Create manifest
                const manifest = {
                    sessionId,
                    originalFileName: fileName,
                    originalSize: fileSize,
                    originalHash: null, // Will be calculated
                    chunkSize: this.chunkSize,
                    totalChunks: chunks.length,
                    chunks,
                    createdAt: new Date().toISOString()
                };

                // Calculate original file hash
                this.calculateFileHash(filePath).then(hash => {
                    manifest.originalHash = hash;

                    const manifestPath = path.join(targetDir, `${sessionId}_manifest.json`);
                    fs.promises.writeFile(manifestPath, JSON.stringify(manifest, null, 2))
                        .then(() => {
                            resolve({
                                success: true,
                                sessionId,
                                manifestPath,
                                manifest,
                                chunks
                            });
                        })
                        .catch(reject);
                }).catch(reject);
            });

            readStream.on('error', reject);
        });
    }

    /**
     * Reassemble chunks into original file
     */
    async assembleChunks(manifestPath, outputPath) {
        const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));

        const writeStream = createWriteStream(outputPath);
        let processedBytes = 0;

        return new Promise(async (resolve, reject) => {
            try {
                for (let i = 0; i < manifest.chunks.length; i++) {
                    const chunk = manifest.chunks[i];
                    const chunkData = await fs.promises.readFile(chunk.path);

                    // Verify chunk integrity
                    const actualHash = crypto.createHash('sha256').update(chunkData).digest('hex');
                    if (actualHash !== chunk.hash) {
                        throw new Error(`Chunk ${i} integrity check failed`);
                    }

                    await new Promise((resolveWrite, rejectWrite) => {
                        writeStream.write(chunkData, (err) => {
                            if (err) rejectWrite(err);
                            else resolveWrite();
                        });
                    });

                    processedBytes += chunkData.length;

                    this.emit('progress', {
                        phase: 'assembling',
                        currentChunk: i + 1,
                        totalChunks: manifest.chunks.length,
                        processedBytes,
                        totalBytes: manifest.originalSize,
                        progress: Math.round((processedBytes / manifest.originalSize) * 100)
                    });
                }

                writeStream.end();

                writeStream.on('finish', async () => {
                    // Verify final file
                    const finalHash = await this.calculateFileHash(outputPath);
                    const isValid = finalHash === manifest.originalHash;

                    resolve({
                        success: true,
                        outputPath,
                        originalSize: manifest.originalSize,
                        assembledSize: processedBytes,
                        integrityVerified: isValid,
                        originalHash: manifest.originalHash,
                        assembledHash: finalHash
                    });
                });

                writeStream.on('error', reject);
            } catch (error) {
                writeStream.destroy();
                reject(error);
            }
        });
    }

    /**
     * Clean up chunk files after successful assembly
     */
    async cleanupChunks(manifestPath) {
        const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));

        const deletedFiles = [];

        for (const chunk of manifest.chunks) {
            try {
                await fs.promises.unlink(chunk.path);
                deletedFiles.push(chunk.path);
            } catch (error) {
                // Ignore errors for missing files
            }
        }

        // Delete manifest
        try {
            await fs.promises.unlink(manifestPath);
            deletedFiles.push(manifestPath);
        } catch (error) {
            // Ignore
        }

        return {
            success: true,
            deletedFiles,
            count: deletedFiles.length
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
     * Get chunk info from manifest
     */
    async getChunkInfo(manifestPath) {
        const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));

        return {
            sessionId: manifest.sessionId,
            originalFileName: manifest.originalFileName,
            originalSize: manifest.originalSize,
            chunkSize: manifest.chunkSize,
            totalChunks: manifest.totalChunks,
            createdAt: manifest.createdAt
        };
    }
}

export default ChunkManager;
