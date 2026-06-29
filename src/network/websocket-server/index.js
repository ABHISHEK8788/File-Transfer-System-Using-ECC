/**
 * WebSocket Server
 * Real-time file transfer server
 */

import { Server } from 'socket.io';
import { createServer } from 'http';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export class WebSocketServer {
    constructor(options = {}) {
        this.port = options.port || 8081;
        this.transfersPath = options.transfersPath || './transfers';
        this.sessions = new Map();
        this.transfers = new Map();

        this.httpServer = createServer();
        this.io = new Server(this.httpServer, {
            cors: {
                origin: options.corsOrigin || '*',
                methods: ['GET', 'POST']
            },
            maxHttpBufferSize: 100 * 1024 * 1024 // 100MB max
        });

        this.setupHandlers();
    }

    setupHandlers() {
        this.io.on('connection', (socket) => {
            console.log(`[WS] Client connected: ${socket.id}`);

            // Create session
            const session = {
                id: socket.id,
                connectedAt: new Date().toISOString(),
                transfers: []
            };
            this.sessions.set(socket.id, session);

            // Authenticate
            socket.on('authenticate', (data, callback) => {
                // Check token against secret
                const secret = process.env.API_SECRET || 'ecc-secret-key-123';
                
                if (data.token !== secret) {
                    console.warn(`[WS] Auth failed for socket ${socket.id}`);
                    return callback({ success: false, error: 'Invalid token' });
                }

                session.authenticated = true;
                session.user = data.user || 'anonymous';
                callback({ success: true });
            });

            // File transfer
            socket.on('file-transfer', async (data) => {
                if (!session.authenticated) {
                    socket.emit('transfer-error', { message: 'Authentication required' });
                    return;
                }

                try {
                    const transferId = crypto.randomUUID();

                    const transfer = {
                        id: transferId,
                        fileName: data.fileName,
                        fileSize: data.fileContent.length,
                        sender: session.user || socket.id,
                        receivedAt: new Date().toISOString(),
                        status: 'receiving'
                    };

                    this.transfers.set(transferId, transfer);

                    // Save file
                    const incomingPath = path.join(this.transfersPath, 'incoming');
                    await fs.mkdir(incomingPath, { recursive: true });

                    const filePath = path.join(incomingPath, data.fileName);
                    const fileContent = Buffer.from(data.fileContent, 'base64');

                    await fs.writeFile(filePath, fileContent);

                    // Save key package if present
                    if (data.keyPackage) {
                        await fs.writeFile(filePath + '.key', JSON.stringify(data.keyPackage, null, 2));
                    }

                    transfer.status = 'completed';
                    transfer.savedPath = filePath;

                    // Broadcast to room
                    this.io.emit('transfer-notification', {
                        type: 'incoming',
                        transfer
                    });

                    socket.emit('transfer-complete', {
                        transferId,
                        receivedAt: transfer.receivedAt,
                        fileName: data.fileName
                    });

                    console.log(`[WS] File received: ${data.fileName} (${transferId})`);

                } catch (error) {
                    console.error(`[WS] Transfer error: ${error.message}`);
                    socket.emit('transfer-error', { message: error.message });
                }
            });

            // Get transfer status
            socket.on('transfer-status', (transferId, callback) => {
                const transfer = this.transfers.get(transferId);
                if (transfer) {
                    callback({ success: true, transfer });
                } else {
                    callback({ success: false, error: 'Transfer not found' });
                }
            });

            // List transfers
            socket.on('list-transfers', (options, callback) => {
                const transfers = Array.from(this.transfers.values());
                callback({ success: true, transfers });
            });

            // Key exchange
            socket.on('key-exchange-init', (data) => {
                // Forward to target
                const target = this.io.sockets.sockets.get(data.targetId);
                if (target) {
                    target.emit('key-exchange-request', {
                        from: socket.id,
                        publicKey: data.publicKey
                    });
                } else {
                    socket.emit('key-exchange-error', { message: 'Target not found' });
                }
            });

            socket.on('key-exchange-response', (data) => {
                const target = this.io.sockets.sockets.get(data.targetId);
                if (target) {
                    target.emit('key-exchange-complete', {
                        from: socket.id,
                        publicKey: data.publicKey
                    });
                }
            });

            // Disconnect
            socket.on('disconnect', () => {
                console.log(`[WS] Client disconnected: ${socket.id}`);
                this.sessions.delete(socket.id);
            });
        });
    }

    start() {
        return new Promise((resolve) => {
            this.httpServer.listen(this.port, () => {
                console.log(`[WS] WebSocket server running on port ${this.port}`);
                resolve(this.port);
            });
        });
    }

    stop() {
        return new Promise((resolve) => {
            this.io.close(() => {
                this.httpServer.close(() => {
                    console.log('[WS] Server stopped');
                    resolve();
                });
            });
        });
    }

    getStats() {
        return {
            activeSessions: this.sessions.size,
            totalTransfers: this.transfers.size,
            completedTransfers: Array.from(this.transfers.values())
                .filter(t => t.status === 'completed').length
        };
    }
}

export default WebSocketServer;
