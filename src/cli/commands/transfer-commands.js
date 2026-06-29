/**
 * Transfer Commands
 * CLI commands for file transfer
 */

import { HybridManager, ChunkManager } from '../../core/file-engine/index.js';
import { StatusDisplay } from '../../core/crypto-visualizer/index.js';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import fs from 'fs/promises';
import path from 'path';
import { io } from 'socket.io-client';

const display = new StatusDisplay();

/**
 * Send encrypted file
 */
export async function sendCommand(filePath, options, program) {
    const spinner = ora();

    try {
        // Check file exists
        try {
            await fs.access(filePath);
        } catch {
            console.log(chalk.red(`File not found: ${filePath}`));
            return;
        }

        const serverUrl = options.to || 'ws://localhost:8081';

        console.log('');
        console.log(chalk.bold.cyan('📤 SENDING ENCRYPTED FILE'));
        console.log(chalk.gray('─'.repeat(50)));
        console.log(`📁 File: ${chalk.yellow(filePath)}`);
        console.log(`🌐 Server: ${chalk.blue(serverUrl)}`);
        console.log('');

        spinner.start('Connecting to server...');

        // Connect to server
        const socket = io(serverUrl, {
            transports: ['websocket'],
            timeout: 10000
        });

        return new Promise((resolve, reject) => {
            socket.on('connect', async () => {
                spinner.succeed('Connected to server');
                spinner.start('Reading file...');

                try {
                    const fileContent = await fs.readFile(filePath);
                    const fileName = path.basename(filePath);

                    // Read key package if exists
                    let keyPackage = null;
                    try {
                        keyPackage = JSON.parse(await fs.readFile(filePath + '.key', 'utf8'));
                    } catch {
                        // No key package
                    }

                    spinner.text = 'Sending file...';

                    // Send file
                    socket.emit('file-transfer', {
                        fileName,
                        fileContent: fileContent.toString('base64'),
                        keyPackage,
                        timestamp: new Date().toISOString()
                    });

                    socket.on('transfer-complete', (response) => {
                        spinner.succeed('File sent successfully!');
                        console.log('');
                        console.log(chalk.green('✅ Transfer Complete'));
                        console.log(`   Transfer ID: ${chalk.gray(response.transferId)}`);
                        console.log(`   Received by: ${chalk.gray(response.receivedAt)}`);
                        console.log('');

                        socket.disconnect();
                        resolve(response);
                    });

                    socket.on('transfer-error', (error) => {
                        spinner.fail('Transfer failed');
                        console.log(chalk.red(`Error: ${error.message}`));
                        socket.disconnect();
                        reject(new Error(error.message));
                    });

                    // Progress updates
                    socket.on('transfer-progress', (progress) => {
                        spinner.text = `Sending... ${progress.percent}%`;
                    });

                } catch (error) {
                    spinner.fail('Failed to read file');
                    socket.disconnect();
                    reject(error);
                }
            });

            socket.on('connect_error', (error) => {
                spinner.fail('Connection failed');
                console.log(chalk.red(`Error: ${error.message}`));
                console.log(chalk.gray('Make sure the server is running.'));
                reject(error);
            });

            // Timeout
            setTimeout(() => {
                if (!socket.connected) {
                    spinner.fail('Connection timeout');
                    socket.disconnect();
                    reject(new Error('Connection timeout'));
                }
            }, 30000);
        });
    } catch (error) {
        spinner.fail('Send failed');
        display.displayError(error);
        throw error;
    }
}

/**
 * Receive encrypted files
 */
export async function receiveCommand(options, program) {
    const port = options.listen || 8081;
    const outputDir = options.output || './transfers/incoming';

    console.log('');
    console.log(chalk.bold.cyan('📥 RECEIVING MODE'));
    console.log(chalk.gray('─'.repeat(50)));
    console.log(`🌐 Listening on port: ${chalk.blue(port)}`);
    console.log(`📁 Output directory: ${chalk.yellow(outputDir)}`);
    console.log(chalk.gray('Press Ctrl+C to stop'));
    console.log('');

    await fs.mkdir(outputDir, { recursive: true });

    // Start local server
    const { createServer } = await import('http');
    const { Server } = await import('socket.io');

    const httpServer = createServer();
    const io = new Server(httpServer, {
        cors: { origin: '*' }
    });

    io.on('connection', (socket) => {
        console.log(chalk.blue(`📡 Client connected: ${socket.id}`));

        socket.on('file-transfer', async (data) => {
            console.log(chalk.yellow(`📥 Receiving: ${data.fileName}`));

            try {
                const filePath = path.join(outputDir, data.fileName);
                const fileContent = Buffer.from(data.fileContent, 'base64');

                await fs.writeFile(filePath, fileContent);

                // Save key package if present
                if (data.keyPackage) {
                    await fs.writeFile(filePath + '.key', JSON.stringify(data.keyPackage, null, 2));
                }

                console.log(chalk.green(`✅ Saved: ${filePath}`));

                // Auto-decrypt if requested
                if (options.decrypt && options.key) {
                    console.log(chalk.yellow('🔓 Auto-decrypting...'));
                    // Decrypt logic would go here
                }

                socket.emit('transfer-complete', {
                    transferId: crypto.randomUUID(),
                    receivedAt: new Date().toISOString(),
                    fileName: data.fileName
                });

            } catch (error) {
                console.log(chalk.red(`❌ Error: ${error.message}`));
                socket.emit('transfer-error', { message: error.message });
            }
        });

        socket.on('disconnect', () => {
            console.log(chalk.gray(`📡 Client disconnected: ${socket.id}`));
        });
    });

    httpServer.listen(port, () => {
        console.log(chalk.green(`✅ Server running on port ${port}`));
    });

    // Handle shutdown
    process.on('SIGINT', () => {
        console.log('');
        console.log(chalk.yellow('Shutting down...'));
        httpServer.close();
        process.exit(0);
    });
}

/**
 * List transfers
 */
export async function listTransfersCommand(options, program) {
    const incomingDir = './transfers/incoming';
    const outgoingDir = './transfers/outgoing';

    console.log('');
    console.log(chalk.bold.cyan('📋 FILE TRANSFERS'));
    console.log(chalk.gray('━'.repeat(60)));
    console.log('');

    // List incoming
    console.log(chalk.bold.white('📥 Incoming:'));
    try {
        const incoming = await fs.readdir(incomingDir);
        if (incoming.length === 0) {
            console.log(chalk.gray('   No incoming files'));
        } else {
            for (const file of incoming.filter(f => !f.endsWith('.key'))) {
                const stats = await fs.stat(path.join(incomingDir, file));
                console.log(`   ${chalk.green(file)} (${display.formatBytes(stats.size)})`);
            }
        }
    } catch {
        console.log(chalk.gray('   No incoming directory'));
    }

    console.log('');

    // List outgoing
    console.log(chalk.bold.white('📤 Outgoing:'));
    try {
        const outgoing = await fs.readdir(outgoingDir);
        if (outgoing.length === 0) {
            console.log(chalk.gray('   No outgoing files'));
        } else {
            for (const file of outgoing.filter(f => !f.endsWith('.key'))) {
                const stats = await fs.stat(path.join(outgoingDir, file));
                console.log(`   ${chalk.blue(file)} (${display.formatBytes(stats.size)})`);
            }
        }
    } catch {
        console.log(chalk.gray('   No outgoing directory'));
    }

    console.log('');
}

export default {
    send: sendCommand,
    receive: receiveCommand,
    listTransfers: listTransfersCommand
};
