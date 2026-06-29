/**
 * Cloudinary Service
 * Cloud storage for encrypted files
 */

import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

// Configure Cloudinary
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

export class CloudinaryService {
    constructor() {
        this.folder = 'ecc-ft-transfers';
    }

    /**
     * Upload encrypted file to Cloudinary
     */
    async uploadFile(filePath, options = {}) {
        const {
            fileName,
            transferId,
            userId,
            metadata = {}
        } = options;

        try {
            const result = await cloudinary.uploader.upload(filePath, {
                resource_type: 'raw', // For non-image files
                folder: this.folder,
                public_id: transferId || path.basename(filePath, path.extname(filePath)),
                overwrite: true,
                context: {
                    fileName: fileName || path.basename(filePath),
                    userId: userId || 'anonymous',
                    uploadedAt: new Date().toISOString(),
                    ...metadata
                },
                tags: ['ecc-ft', 'encrypted']
            });

            return {
                success: true,
                publicId: result.public_id,
                url: result.url,
                secureUrl: result.secure_url,
                format: result.format,
                resourceType: result.resource_type,
                bytes: result.bytes,
                createdAt: result.created_at
            };
        } catch (error) {
            console.error('[Cloudinary] Upload failed:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Upload encrypted file from buffer
     */
    async uploadBuffer(buffer, options = {}) {
        return new Promise((resolve, reject) => {
            const uploadStream = cloudinary.uploader.upload_stream(
                {
                    resource_type: 'raw',
                    folder: this.folder,
                    public_id: options.publicId || `buffer_${Date.now()}`,
                    context: options.metadata || {}
                },
                (error, result) => {
                    if (error) {
                        reject({
                            success: false,
                            error: error.message
                        });
                    } else {
                        resolve({
                            success: true,
                            publicId: result.public_id,
                            url: result.url,
                            secureUrl: result.secure_url,
                            bytes: result.bytes
                        });
                    }
                }
            );

            uploadStream.end(buffer);
        });
    }

    /**
     * Download file from Cloudinary
     */
    async downloadFile(publicId, outputPath) {
        try {
            const resource = await cloudinary.api.resource(publicId, {
                resource_type: 'raw'
            });

            const response = await fetch(resource.secure_url);
            const buffer = Buffer.from(await response.arrayBuffer());

            await fs.promises.writeFile(outputPath, buffer);

            return {
                success: true,
                outputPath,
                bytes: buffer.length
            };
        } catch (error) {
            console.error('[Cloudinary] Download failed:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get file URL (with optional transformation)
     */
    getFileUrl(publicId, options = {}) {
        return cloudinary.url(publicId, {
            resource_type: 'raw',
            secure: true,
            ...options
        });
    }

    /**
     * Delete file from Cloudinary
     */
    async deleteFile(publicId) {
        try {
            const result = await cloudinary.uploader.destroy(publicId, {
                resource_type: 'raw'
            });

            return {
                success: result.result === 'ok',
                result: result.result
            };
        } catch (error) {
            console.error('[Cloudinary] Delete failed:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * List all uploaded files
     */
    async listFiles(options = {}) {
        try {
            const result = await cloudinary.api.resources({
                resource_type: 'raw',
                type: 'upload',
                prefix: this.folder,
                max_results: options.limit || 50,
                ...options
            });

            return {
                success: true,
                files: result.resources.map(r => ({
                    publicId: r.public_id,
                    secureUrl: r.secure_url,
                    bytes: r.bytes,
                    format: r.format,
                    createdAt: r.created_at
                })),
                nextCursor: result.next_cursor
            };
        } catch (error) {
            console.error('[Cloudinary] List failed:', error.message);
            return {
                success: false,
                error: error.message,
                files: []
            };
        }
    }

    /**
     * Get storage usage
     */
    async getUsage() {
        try {
            const result = await cloudinary.api.usage();

            return {
                success: true,
                usage: {
                    storage: {
                        used: result.storage.usage,
                        limit: result.storage.limit || 'unlimited'
                    },
                    bandwidth: {
                        used: result.bandwidth.usage,
                        limit: result.bandwidth.limit || 'unlimited'
                    },
                    objects: result.resources
                }
            };
        } catch (error) {
            console.error('[Cloudinary] Usage check failed:', error.message);
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Create signed URL for secure download
     */
    getSignedUrl(publicId, expiresIn = 3600) {
        const timestamp = Math.round(Date.now() / 1000) + expiresIn;

        return cloudinary.utils.private_download_url(publicId, '', {
            resource_type: 'raw',
            expires_at: timestamp
        });
    }
}

export default CloudinaryService;
