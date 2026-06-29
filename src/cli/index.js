#!/usr/bin/env node

/**
 * ECC-FT CLI
 * Main CLI entry point for ECC Hybrid File Transfer System
 */

import { Command } from 'commander';
import chalk from 'chalk';
import figlet from 'figlet';
import gradient from 'gradient-string';
import dotenv from 'dotenv';

import { keygenCommand, keyinfoCommand, exportKeyCommand, importKeyCommand } from './commands/key-commands.js';
import { encryptCommand, decryptCommand } from './commands/encrypt-commands.js';
import { verifyCommand, historyCommand, showProofCommand } from './commands/verify-commands.js';
import { statusCommand, monitorCommand, testCryptoCommand, verifyAuditCommand } from './commands/status-commands.js';
import { sendCommand, receiveCommand, listTransfersCommand } from './commands/transfer-commands.js';

// Load environment variables
dotenv.config();

const program = new Command();

// Display banner
function displayBanner() {
    const banner = figlet.textSync('ECC-FT', {
        font: 'ANSI Shadow',
        horizontalLayout: 'default'
    });

    console.log('');
    console.log(gradient.pastel.multiline(banner));
    console.log(chalk.gray('  Secure File Transfer with ECC Encryption'));
    console.log(chalk.gray('  ─────────────────────────────────────────'));
    console.log('');
}

// Setup CLI
program
    .name('ecc-ft')
    .description('ECC-Based Hybrid File Transfer System')
    .version('1.0.0')
    .hook('preAction', (thisCommand) => {
        if (!process.argv.includes('--quiet') && !process.argv.includes('-q')) {
            displayBanner();
        }
    });

// Key Management Commands
program
    .command('keygen')
    .description('Generate ECC key pair')
    .option('-n, --name <name>', 'Name for the key pair')
    .option('-p, --passphrase <passphrase>', 'Passphrase to encrypt private key')
    .option('--key-path <path>', 'Path to store keys', './keys')
    .option('--no-visualize', 'Disable visual output')
    .action(keygenCommand);

program
    .command('keyinfo')
    .description('Show key information')
    .option('-n, --name <name>', 'Key name to show')
    .option('--show-pubkey', 'Show full public key')
    .option('--key-path <path>', 'Path to keys', './keys')
    .action(keyinfoCommand);

program
    .command('export-key')
    .description('Export public key')
    .option('-n, --name <name>', 'Key name to export')
    .option('-o, --output <file>', 'Output file path')
    .option('--key-path <path>', 'Path to keys', './keys')
    .action(exportKeyCommand);

program
    .command('import-key <keyFile>')
    .description('Import public key from file')
    .option('-n, --name <name>', 'Name for imported key')
    .option('--key-path <path>', 'Path to store key', './keys')
    .action(importKeyCommand);

// Encryption Commands
program
    .command('encrypt <file>')
    .description('Encrypt a file')
    .option('-r, --recipient <key>', 'Recipient public key or key name')
    .option('-a, --algo <algorithm>', 'Encryption algorithm (aes-256, des, 3des, dh-aes)', 'aes-256')
    .option('-o, --output <file>', 'Output file path')
    .option('-s, --sender <name>', 'Sender name')
    .option('--key-path <path>', 'Path to keys', './keys')
    .option('--no-visual', 'Disable visual output')
    .action(encryptCommand);

program
    .command('decrypt <file>')
    .description('Decrypt a file')
    .option('-k, --key <key>', 'Private key name or path')
    .option('-p, --passphrase <passphrase>', 'Passphrase for encrypted private key')
    .option('--key-package <file>', 'Path to key package file')
    .option('-o, --output <file>', 'Output file path')
    .option('--key-path <path>', 'Path to keys', './keys')
    .option('--no-visual', 'Disable visual output')
    .action(decryptCommand);

// Verification Commands
program
    .command('verify <file>')
    .description('Verify file encryption')
    .option('-d, --detailed', 'Show detailed proof')
    .action(verifyCommand);

program
    .command('history')
    .description('Show encryption history')
    .option('-l, --limit <number>', 'Number of records to show', '10')
    .option('-u, --user <name>', 'Filter by user')
    .action(historyCommand);

program
    .command('proof <proofId>')
    .description('Show proof certificate details')
    .option('--json', 'Output as JSON')
    .action(showProofCommand);

// Transfer Commands
program
    .command('send <file>')
    .description('Send encrypted file to server')
    .option('-t, --to <url>', 'Server WebSocket URL', 'ws://localhost:8081')
    .option('--show-encryption', 'Show encryption details during transfer')
    .action(sendCommand);

program
    .command('receive')
    .description('Listen for incoming file transfers')
    .option('-l, --listen <port>', 'Port to listen on', '8081')
    .option('-o, --output <dir>', 'Output directory', './transfers/incoming')
    .option('--decrypt', 'Auto-decrypt received files')
    .option('-k, --key <key>', 'Private key for auto-decrypt')
    .action(receiveCommand);

program
    .command('transfers')
    .description('List file transfers')
    .option('-s, --status <status>', 'Filter by status')
    .action(listTransfersCommand);

// Status Commands
program
    .command('status')
    .description('Show system status and statistics')
    .option('-d, --days <number>', 'Number of days to show', '7')
    .action(statusCommand);

program
    .command('monitor')
    .description('Real-time encryption monitor')
    .option('-f, --follow', 'Follow mode')
    .action(monitorCommand);

program
    .command('test-crypto')
    .description('Test cryptographic algorithms')
    .option('--ecc', 'Test ECC')
    .option('--aes', 'Test AES')
    .option('--des', 'Test DES/3DES')
    .option('--dh', 'Test Diffie-Hellman')
    .action(testCryptoCommand);

program
    .command('verify-audit')
    .description('Verify audit chain integrity')
    .option('-d, --date <date>', 'Date to verify (YYYY-MM-DD)')
    .action(verifyAuditCommand);

// Admin Commands
program
    .command('report')
    .description('Generate encryption report')
    .option('-f, --format <format>', 'Output format (json, csv, pdf)', 'json')
    .option('-o, --output <file>', 'Output file path')
    .action(async (options) => {
        console.log(chalk.cyan('Generating report...'));
        // Report generation logic
    });

program
    .command('admin')
    .description('Admin commands')
    .command('transfers')
    .description('View all encrypted transfers')
    .option('-s, --status <status>', 'Filter by status')
    .action(async (options) => {
        console.log(chalk.cyan('Admin: Viewing transfers...'));
        // Admin transfers logic
    });

// Parse arguments
program.parse();

// If no args, show help
if (process.argv.length === 2) {
    displayBanner();
    program.help();
}
