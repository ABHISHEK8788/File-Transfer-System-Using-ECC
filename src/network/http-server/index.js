/**
 * HTTP Server
 * REST API endpoints for ECC-FT system
 */

import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';

import { HybridManager } from '../../core/file-engine/index.js';
import { KeyGenerator } from '../../core/ecc-engine/index.js';
import { AuditLogger, ProofGenerator } from '../../core/crypto-visualizer/index.js';
import userRoutes from './user-routes.js';
import { authMiddleware } from '../middleware/auth.js';
import elliptic from 'elliptic';
const ec = new elliptic.ec('secp256k1');

export class HTTPServer {
    constructor(options = {}) {
        this.port = options.port || 8080;
        this.app = express();
        this.keyStoragePath = options.keyStoragePath || './keys';
        this.transfersPath = options.transfersPath || './transfers';

        this.hybridManager = new HybridManager({ keyStoragePath: this.keyStoragePath });
        this.keyGenerator = new KeyGenerator(this.keyStoragePath);
        this.auditLogger = new AuditLogger();
        this.proofGenerator = new ProofGenerator();

        this.setupMiddleware();
        this.setupRoutes();
    }

    setupMiddleware() {
        this.app.use(cors());
        this.app.use(express.json({ limit: '10mb' }));
        this.app.use(morgan('combined'));

        // File upload middleware
        const storage = multer.diskStorage({
            destination: (req, file, cb) => {
                cb(null, path.join(this.transfersPath, 'temp'));
            },
            filename: (req, file, cb) => {
                cb(null, `${Date.now()}-${file.originalname}`);
            }
        });

        this.upload = multer({
            storage,
            limits: { fileSize: 100 * 1024 * 1024 } // 100MB
        });
    }

    setupRoutes() {
        const router = express.Router();

        // Health check
        router.get('/health', (req, res) => {
            res.json({
                status: 'ok',
                version: '1.0.0',
                timestamp: new Date().toISOString()
            });
        });

        // Performance Benchmark Endpoint
        router.get('/performance', (req, res) => {
            try {
                // Inline benchmark logic
                const benchmarkRSA = () => {
                    const start = process.hrtime.bigint();
                    crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
                    const end = process.hrtime.bigint();
                    return Number(end - start) / 1000000;
                };

                const benchmarkECC = () => {
                    const start = process.hrtime.bigint();
                    ec.genKeyPair();
                    const end = process.hrtime.bigint();
                    return Number(end - start) / 1000000;
                };

                // Run 3 iterations to average
                let rsaTotal = 0, eccTotal = 0;
                for(let i=0; i<3; i++) {
                    rsaTotal += benchmarkRSA();
                    eccTotal += benchmarkECC();
                }

                const rsaAvg = rsaTotal / 3;
                const eccAvg = eccTotal / 3;
                
                res.json({
                    success: true,
                    rsaTime: rsaAvg.toFixed(3),
                    eccTime: eccAvg.toFixed(3),
                    speedup: (rsaAvg / eccAvg).toFixed(1),
                    timeSaved: (rsaAvg - eccAvg).toFixed(3)
                });
            } catch (error) {
                res.status(500).json({ success: false, error: error.message });
            }
        });

        // Key Management
        router.post('/keys/generate', authMiddleware, async (req, res) => {
            try {
                const { name, passphrase } = req.body;
                const result = await this.keyGenerator.generateKeyPair(name, passphrase);

                await this.auditLogger.logKeyGeneration(result);

                res.json({
                    success: true,
                    keyId: result.keyId,
                    name: result.name,
                    publicKey: result.publicKey,
                    curve: result.curve
                });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        router.get('/keys', async (req, res) => {
            try {
                const keys = await this.keyGenerator.listKeys();
                res.json({ success: true, keys });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        router.get('/keys/:name', async (req, res) => {
            try {
                const publicKey = await this.keyGenerator.loadPublicKey(req.params.name);
                res.json({ success: true, key: publicKey });
            } catch (error) {
                res.status(404).json({ success: false, error: 'Key not found' });
            }
        });

        // File Encryption
        router.post('/encrypt', authMiddleware, this.upload.single('file'), async (req, res) => {
            try {
                if (!req.file) {
                    return res.status(400).json({ success: false, error: 'No file uploaded' });
                }

                const { recipientKey, algorithm = 'aes-256' } = req.body;

                // Get recipient public key
                let recipientPublicKey = recipientKey;
                if (!recipientKey.startsWith('04')) {
                    const key = await this.keyGenerator.loadPublicKey(recipientKey);
                    recipientPublicKey = key.publicKey;
                }

                const inputPath = req.file.path;
                const outputPath = inputPath + '.enc';

                const result = await this.hybridManager.encryptFile(inputPath, outputPath, {
                    algorithm,
                    recipientPublicKey,
                    senderName: req.body.sender || 'api'
                });

                // Clean up original
                await fs.unlink(inputPath);

                res.json({
                    success: true,
                    encryptedFile: path.basename(outputPath),
                    algorithm: result.algorithm,
                    proof: result.proof
                });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        router.post('/decrypt', authMiddleware, this.upload.single('file'), async (req, res) => {
            try {
                if (!req.file) {
                    return res.status(400).json({ success: false, error: 'No file uploaded' });
                }

                const { privateKey, passphrase, keyPackage } = req.body;

                const inputPath = req.file.path;
                const outputPath = inputPath.replace(/\.enc$/, '') + '.dec';

                const result = await this.hybridManager.decryptFile(inputPath, outputPath, {
                    privateKey,
                    passphrase,
                    keyPackage: keyPackage ? JSON.parse(keyPackage) : undefined
                });

                res.json({
                    success: true,
                    decryptedFile: path.basename(outputPath),
                    integrityVerified: result.integrityVerified
                });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        // Download encrypted file
        router.get('/download/:filename', async (req, res) => {
            try {
                const filePath = path.join(this.transfersPath, 'temp', req.params.filename);
                await fs.access(filePath);
                res.download(filePath);
            } catch (error) {
                res.status(404).json({ success: false, error: 'File not found' });
            }
        });

        // Proofs & Verification
        router.get('/proofs', async (req, res) => {
            try {
                const proofs = await this.proofGenerator.listProofs(req.query.type);
                res.json({ success: true, proofs });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        router.get('/proofs/:proofId', async (req, res) => {
            try {
                const proof = await this.proofGenerator.loadProof(req.params.proofId);
                res.json({ success: true, proof });
            } catch (error) {
                res.status(404).json({ success: false, error: 'Proof not found' });
            }
        });

        // Statistics
        router.get('/stats', async (req, res) => {
            try {
                const days = parseInt(req.query.days) || 7;
                const stats = await this.auditLogger.getStats(days);
                res.json({ success: true, stats });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        // Transfers
        router.get('/transfers', async (req, res) => {
            try {
                const incomingPath = path.join(this.transfersPath, 'incoming');
                const outgoingPath = path.join(this.transfersPath, 'outgoing');

                let incoming = [];
                let outgoing = [];

                try {
                    const files = await fs.readdir(incomingPath);
                    for (const file of files.filter(f => !f.endsWith('.key'))) {
                        const stats = await fs.stat(path.join(incomingPath, file));
                        incoming.push({ name: file, size: stats.size, modified: stats.mtime });
                    }
                } catch { }

                try {
                    const files = await fs.readdir(outgoingPath);
                    for (const file of files.filter(f => !f.endsWith('.key'))) {
                        const stats = await fs.stat(path.join(outgoingPath, file));
                        outgoing.push({ name: file, size: stats.size, modified: stats.mtime });
                    }
                } catch { }

                res.json({ success: true, incoming, outgoing });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        // Audit
        router.get('/audit/verify', async (req, res) => {
            try {
                const date = req.query.date || new Date().toISOString().split('T')[0];
                const result = await this.auditLogger.verifyAuditChain(date);
                res.json({ success: true, ...result });
            } catch (error) {
                res.status(400).json({ success: false, error: error.message });
            }
        });

        // Mount router
        this.app.use('/api', router);

        // User routes (authentication & file transfer)
        this.app.use('/api/user', userRoutes);
        console.log('[HTTP] User routes loaded');

        // Serve admin dashboard
        this.app.use('/admin', express.static(path.join(process.cwd(), 'src/admin/dashboard/public')));

        // Error handler
        this.app.use((err, req, res, next) => {
            console.error(err);
            res.status(500).json({ success: false, error: 'Internal server error' });
        });
    }

    async start() {
        // Ensure directories exist
        await fs.mkdir(path.join(this.transfersPath, 'temp'), { recursive: true });
        await fs.mkdir(path.join(this.transfersPath, 'incoming'), { recursive: true });
        await fs.mkdir(path.join(this.transfersPath, 'outgoing'), { recursive: true });

        return new Promise((resolve) => {
            this.server = this.app.listen(this.port, () => {
                console.log(`[HTTP] Server running on port ${this.port}`);
                console.log(`[HTTP] API: http://localhost:${this.port}/api`);
                console.log(`[HTTP] Admin: http://localhost:${this.port}/admin`);
                resolve(this.port);
            });
        });
    }

    stop() {
        return new Promise((resolve) => {
            if (this.server) {
                this.server.close(() => {
                    console.log('[HTTP] Server stopped');
                    resolve();
                });
            } else {
                resolve();
            }
        });
    }
}

export default HTTPServer;
