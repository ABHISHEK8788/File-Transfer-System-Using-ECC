/**
 * Encrypt Commands
 * CLI commands for file encryption
 */

import { HybridManager } from '../../core/file-engine/index.js';
import { KeyGenerator } from '../../core/ecc-engine/index.js';
import { StatusDisplay, AuditLogger } from '../../core/crypto-visualizer/index.js';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import fs from 'fs/promises';
import path from 'path';

const display = new StatusDisplay();
const auditLogger = new AuditLogger();

/**
 * Encrypt a file
 */
export async function encryptCommand(filePath, options, program) {
    const spinner = ora();

    try {
        // Validate input file exists
        try {
            await fs.access(filePath);
        } catch {
            console.log(chalk.red(`File not found: ${filePath}`));
            return;
        }

        let recipientPublicKey = options.recipient;
        let algorithm = options.algo || 'aes-256';
        const keyPath = options.keyPath || './keys';

        // Interactive mode if recipient not provided
        if (!recipientPublicKey) {
            const keyGenerator = new KeyGenerator(keyPath);
            const keys = await keyGenerator.listKeys();

            if (keys.length === 0) {
                console.log(chalk.yellow('No keys found. Please generate or import a key first.'));
                console.log(chalk.gray('Generate: ecc-ft keygen --name <name>'));
                return;
            }

            const answers = await inquirer.prompt([
                {
                    type: 'list',
                    name: 'recipient',
                    message: 'Select recipient\'s public key:',
                    choices: keys.map(k => ({
                        name: `${k.name} (${k.publicKey.substring(0, 20)}...)`,
                        value: k.publicKey
                    }))
                },
                {
                    type: 'list',
                    name: 'algorithm',
                    message: 'Select encryption algorithm:',
                    choices: [
                        { name: 'AES-256-GCM (Recommended)', value: 'aes-256' },
                        { name: 'AES-128', value: 'aes-128' },
                        { name: '3DES (Legacy)', value: '3des' },
                        { name: 'DES (Not recommended)', value: 'des' },
                        { name: 'DH-AES (Forward Secrecy)', value: 'dh-aes' }
                    ],
                    default: 'aes-256'
                }
            ]);

            recipientPublicKey = answers.recipient;
            algorithm = answers.algorithm;
        } else {
            // Check if recipient is a key name or file
            if (!recipientPublicKey.startsWith('04')) {
                const keyGenerator = new KeyGenerator(keyPath);
                try {
                    const key = await keyGenerator.loadPublicKey(recipientPublicKey);
                    recipientPublicKey = key.publicKey;
                } catch {
                    // Try reading as file
                    try {
                        const content = await fs.readFile(recipientPublicKey, 'utf8');
                        const match = content.match(/([0-9a-f]{66,})/i);
                        if (match) {
                            recipientPublicKey = match[1];
                        }
                    } catch {
                        console.log(chalk.red(`Could not load recipient key: ${recipientPublicKey}`));
                        return;
                    }
                }
            }
        }

        // Determine output path
        const outputPath = options.output || `${filePath}.enc`;

        // Show encryption plan
        if (options.visual !== false) {
            console.log('');
            console.log(chalk.bold.cyan('📋 ENCRYPTION PLAN'));
            console.log(chalk.gray('─'.repeat(50)));
            console.log(`📁 File: ${chalk.yellow(filePath)}`);
            console.log(`🔐 Key Encryption: ${chalk.green('ECC (secp256k1)')}`);
            console.log(`🔒 File Encryption: ${chalk.green(algorithm.toUpperCase())}`);
            console.log(`📤 Output: ${chalk.blue(outputPath)}`);
            console.log(chalk.gray('─'.repeat(50)));
            console.log('');
        }

        // Create hybrid manager
        const hybridManager = new HybridManager({ keyStoragePath: keyPath });

        // Set up progress display
        hybridManager.on('step', (stepData) => {
            if (options.visual !== false) {
                display.displayStep(stepData);
            }
        });

        hybridManager.on('progress', (progressData) => {
            if (options.visual !== false) {
                display.displayEncryptionProgress({
                    ...progressData,
                    fileName: path.basename(filePath),
                    algorithm
                });
            }
        });

        spinner.start('Starting encryption...');

        // Perform encryption
        const result = await hybridManager.encryptFile(filePath, outputPath, {
            algorithm,
            recipientPublicKey,
            senderName: options.sender || 'cli-user'
        });

        spinner.stop();

        // Log operation
        await auditLogger.logEncryption(result);

        // Display result
        if (options.visual !== false) {
            display.displayEncryptionResult(result);
        } else {
            console.log(chalk.green(`✅ Encrypted: ${outputPath}`));
        }

        return result;
    } catch (error) {
        spinner.fail('Encryption failed');
        display.displayError(error);
        await auditLogger.logError(error, { filePath, operation: 'encrypt' });
        throw error;
    }
}

/**
 * Decrypt a file
 */
export async function decryptCommand(filePath, options, program) {
    const spinner = ora();

    try {
        // Validate input file exists
        try {
            await fs.access(filePath);
        } catch {
            console.log(chalk.red(`File not found: ${filePath}`));
            return;
        }

        const keyPath = options.keyPath || './keys';
        let privateKey = options.key;
        let passphrase = options.passphrase;
        let keyPackagePath = options.keyPackage || `${filePath}.key`;

        // Interactive mode
        if (!privateKey) {
            const keyGenerator = new KeyGenerator(keyPath);
            const keys = await keyGenerator.listKeys();

            if (keys.length === 0) {
                console.log(chalk.yellow('No keys found. Please specify private key with --key'));
                return;
            }

            const answers = await inquirer.prompt([
                {
                    type: 'list',
                    name: 'keyName',
                    message: 'Select your private key:',
                    choices: keys.map(k => ({
                        name: `${k.name} (${k.publicKey.substring(0, 20)}...)`,
                        value: k.name
                    }))
                },
                {
                    type: 'password',
                    name: 'passphrase',
                    message: 'Enter passphrase (if encrypted):',
                    mask: '*'
                }
            ]);

            privateKey = answers.keyName;
            passphrase = answers.passphrase;
        }

        // Load key package if exists
        let keyPackage = null;
        try {
            const keyPkgContent = await fs.readFile(keyPackagePath, 'utf8');
            keyPackage = JSON.parse(keyPkgContent);
        } catch {
            // Key package might be embedded (DH mode)
            keyPackage = { type: 'DH-EMBEDDED' };
        }

        // Determine output path
        let outputPath = options.output;
        if (!outputPath) {
            outputPath = filePath.replace(/\.enc$/, '');
            if (outputPath === filePath) {
                outputPath = filePath + '.dec';
            }
        }

        spinner.start('Decrypting...');

        // Create hybrid manager
        const hybridManager = new HybridManager({ keyStoragePath: keyPath });

        hybridManager.on('step', (stepData) => {
            if (options.visual !== false) {
                spinner.text = stepData.name;
            }
        });

        // Perform decryption
        const result = await hybridManager.decryptFile(filePath, outputPath, {
            privateKey,
            passphrase,
            keyPackage
        });

        spinner.stop();

        // Log operation
        await auditLogger.logDecryption(result);

        // Display result
        if (options.visual !== false) {
            display.displayDecryptionResult(result);
        } else {
            console.log(chalk.green(`✅ Decrypted: ${outputPath}`));
        }

        return result;
    } catch (error) {
        spinner.fail('Decryption failed');
        display.displayError(error);
        await auditLogger.logError(error, { filePath, operation: 'decrypt' });
        throw error;
    }
}

export default {
    encrypt: encryptCommand,
    decrypt: decryptCommand
};
