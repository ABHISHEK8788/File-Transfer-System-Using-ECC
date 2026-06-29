/**
 * Main Application Entry Point
 * Starts both HTTP and WebSocket servers with MongoDB
 */

import dotenv from 'dotenv';
import { HTTPServer } from './network/http-server/index.js';
import { WebSocketServer } from './network/websocket-server/index.js';
import { connectDatabase } from './storage/database/connection.js';

// Load environment variables
dotenv.config();

const HTTP_PORT = parseInt(process.env.PORT) || 8080;
const WS_PORT = parseInt(process.env.WS_PORT) || 8081;

async function main() {
    console.log('');
    console.log('🔐 ECC-FT Server Starting...');
    console.log('─'.repeat(50));

    try {
        // Connect to MongoDB
        try {
            await connectDatabase();
        } catch (dbError) {
            console.log('[DB] MongoDB connection failed, continuing without database');
            console.log('[DB] Some features may be unavailable');
        }

        // Start HTTP server
        const httpServer = new HTTPServer({
            port: HTTP_PORT,
            keyStoragePath: process.env.KEY_STORAGE_PATH || './keys',
            transfersPath: './transfers'
        });
        await httpServer.start();

        // Start WebSocket server
        const wsServer = new WebSocketServer({
            port: WS_PORT,
            transfersPath: './transfers'
        });
        await wsServer.start();

        console.log('─'.repeat(50));
        console.log('✅ ECC-FT Server Ready');
        console.log('');
        console.log('📡 Endpoints:');
        console.log(`   HTTP API:  http://localhost:${HTTP_PORT}/api`);
        console.log(`   WebSocket: ws://localhost:${WS_PORT}`);
        console.log(`   Admin:     http://localhost:${HTTP_PORT}/admin`);
        console.log('');

        // Handle shutdown
        process.on('SIGINT', async () => {
            console.log('');
            console.log('Shutting down...');
            await httpServer.stop();
            await wsServer.stop();
            process.exit(0);
        });

        process.on('SIGTERM', async () => {
            await httpServer.stop();
            await wsServer.stop();
            process.exit(0);
        });

    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

main();
