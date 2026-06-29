/**
 * Status Display
 * Real-time CLI status display for encryption operations
 */

import chalk from 'chalk';

export class StatusDisplay {
    constructor() {
        this.lastLinesCount = 0;
    }

    /**
     * Clear previous output lines
     */
    clearLines(count) {
        for (let i = 0; i < count; i++) {
            process.stdout.write('\x1B[1A\x1B[2K');
        }
    }

    /**
     * Create progress bar
     */
    createProgressBar(progress, width = 30) {
        const filled = Math.round((progress / 100) * width);
        const empty = width - filled;
        return chalk.green('█'.repeat(filled)) + chalk.gray('░'.repeat(empty));
    }

    /**
     * Format bytes to human readable
     */
    formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    /**
     * Format duration
     */
    formatDuration(ms) {
        if (ms < 1000) return `${ms}ms`;
        if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
        return `${(ms / 60000).toFixed(1)}m`;
    }

    /**
     * Display encryption progress
     */
    displayEncryptionProgress(data) {
        const {
            phase,
            progress,
            processedBytes,
            totalBytes,
            currentChunk,
            totalChunks,
            speed,
            algorithm,
            fileName
        } = data;

        const lines = [];

        lines.push('');
        lines.push(chalk.bold.cyan('🔄 ENCRYPTION IN PROGRESS'));
        lines.push(chalk.gray('─'.repeat(50)));

        if (fileName) {
            lines.push(`📁 ${chalk.white('File:')} ${chalk.yellow(fileName)}`);
        }

        if (phase) {
            lines.push(`📌 ${chalk.white('Phase:')} ${chalk.magenta(phase)}`);
        }

        if (algorithm) {
            lines.push(`🔐 ${chalk.white('Algorithm:')} ${chalk.green(algorithm)}`);
        }

        lines.push('');
        lines.push(`   Progress: ${this.createProgressBar(progress)} ${chalk.bold(progress + '%')}`);

        if (processedBytes && totalBytes) {
            lines.push(`   ${chalk.gray(this.formatBytes(processedBytes))} / ${chalk.gray(this.formatBytes(totalBytes))}`);
        }

        if (currentChunk && totalChunks) {
            lines.push(`   ${chalk.gray(`Chunk ${currentChunk}/${totalChunks}`)}`);
        }

        if (speed) {
            lines.push(`   ${chalk.gray(`Speed: ${this.formatBytes(speed)}/s`)}`);
        }

        lines.push('');

        // Clear and redraw
        this.clearLines(this.lastLinesCount);
        console.log(lines.join('\n'));
        this.lastLinesCount = lines.length;
    }

    /**
     * Display step progress
     */
    displayStep(stepData) {
        const { step, name, details } = stepData;

        const statusIcons = ['⬜', '🔄', '✅'];
        const icon = details?.completed ? '✅' : '🔄';

        console.log(`${icon} ${chalk.bold(`Step ${step}:`)} ${chalk.cyan(name)}`);

        if (details) {
            Object.entries(details).forEach(([key, value]) => {
                if (key !== 'completed') {
                    console.log(chalk.gray(`   └─ ${key}: ${value}`));
                }
            });
        }
    }

    /**
     * Display encryption result
     */
    displayEncryptionResult(result) {
        const lines = [];

        lines.push('');
        lines.push(chalk.bold.green('✅ ENCRYPTION COMPLETE'));
        lines.push(chalk.gray('━'.repeat(60)));
        lines.push('');

        // File info
        lines.push(chalk.bold.white('📁 FILE INFORMATION'));
        lines.push(`   Input:  ${chalk.yellow(result.inputPath)}`);
        lines.push(`   Output: ${chalk.green(result.outputPath)}`);
        if (result.keyPackagePath) {
            lines.push(`   Key:    ${chalk.blue(result.keyPackagePath)}`);
        }
        if (result.proofPath) {
            lines.push(`   Proof:  ${chalk.magenta(result.proofPath)}`);
        }
        lines.push('');

        // Encryption details
        lines.push(chalk.bold.white('🔐 ENCRYPTION DETAILS'));
        lines.push(`   Key Encryption:  ${chalk.cyan(result.keyEncryption || 'ECC (secp256k1)')}`);
        lines.push(`   File Encryption: ${chalk.cyan(result.fileEncryption || result.algorithm)}`);
        lines.push('');

        // Size info
        if (result.fileEncryptResult) {
            lines.push(chalk.bold.white('📊 SIZE INFORMATION'));
            lines.push(`   Original Size:  ${chalk.white(this.formatBytes(result.fileEncryptResult.originalSize))}`);
            lines.push(`   Encrypted Size: ${chalk.white(this.formatBytes(result.fileEncryptResult.encryptedSize))}`);
            lines.push('');
        }

        // Timing
        lines.push(chalk.bold.white('⏱️  TIMING'));
        lines.push(`   Total Time: ${chalk.yellow(this.formatDuration(result.totalTime))}`);
        lines.push('');

        // Hashes
        if (result.fileEncryptResult) {
            lines.push(chalk.bold.white('🔗 INTEGRITY HASHES'));
            lines.push(`   Original:  ${chalk.gray(result.fileEncryptResult.originalHash?.substring(0, 32) + '...')}`);
            lines.push(`   Encrypted: ${chalk.gray(result.fileEncryptResult.encryptedHash?.substring(0, 32) + '...')}`);
            lines.push('');
        }

        lines.push(chalk.gray('━'.repeat(60)));

        console.log(lines.join('\n'));
    }

    /**
     * Display decryption result
     */
    displayDecryptionResult(result) {
        const lines = [];

        lines.push('');
        lines.push(chalk.bold.green('✅ DECRYPTION COMPLETE'));
        lines.push(chalk.gray('━'.repeat(60)));
        lines.push('');

        lines.push(`📁 ${chalk.white('Input:')}  ${chalk.yellow(result.inputPath)}`);
        lines.push(`📁 ${chalk.white('Output:')} ${chalk.green(result.outputPath)}`);
        lines.push('');

        if (result.integrityVerified) {
            lines.push(chalk.green('✓ Integrity Verified'));
        } else {
            lines.push(chalk.red('✗ Integrity Check Failed'));
        }

        lines.push(`⏱️  ${chalk.white('Time:')} ${chalk.yellow(this.formatDuration(result.totalTime))}`);
        lines.push('');
        lines.push(chalk.gray('━'.repeat(60)));

        console.log(lines.join('\n'));
    }

    /**
     * Display error
     */
    displayError(error) {
        console.log('');
        console.log(chalk.bold.red('❌ ERROR'));
        console.log(chalk.gray('─'.repeat(50)));
        console.log(chalk.red(error.message));
        if (process.env.DEBUG) {
            console.log(chalk.gray(error.stack));
        }
        console.log('');
    }

    /**
     * Display key info
     */
    displayKeyInfo(keyInfo) {
        const lines = [];

        lines.push('');
        lines.push(chalk.bold.cyan('🔐 ECC KEY INFORMATION'));
        lines.push(chalk.gray('━'.repeat(60)));
        lines.push('');

        lines.push(`   ${chalk.white('Name:')}    ${chalk.yellow(keyInfo.name)}`);
        lines.push(`   ${chalk.white('Key ID:')} ${chalk.gray(keyInfo.keyId)}`);
        lines.push(`   ${chalk.white('Curve:')}  ${chalk.green(keyInfo.curve)}`);
        lines.push('');

        lines.push(`   ${chalk.white('Public Key:')}`);
        lines.push(`   ${chalk.gray(keyInfo.publicKey.substring(0, 40) + '...')}`);
        lines.push('');

        lines.push(`   ${chalk.white('Created:')} ${chalk.gray(keyInfo.createdAt)}`);
        lines.push(`   ${chalk.white('Encrypted:')} ${keyInfo.isEncrypted ? chalk.green('Yes ✓') : chalk.yellow('No')}`);
        lines.push('');

        lines.push(chalk.gray('━'.repeat(60)));

        console.log(lines.join('\n'));
    }

    /**
     * Display stats
     */
    displayStats(stats) {
        const lines = [];

        lines.push('');
        lines.push(chalk.bold.cyan('📊 ENCRYPTION STATISTICS'));
        lines.push(chalk.gray('━'.repeat(60)));
        lines.push('');

        lines.push(`   Total Operations: ${chalk.bold(stats.totalOperations)}`);
        lines.push(`   Bytes Encrypted:  ${chalk.green(this.formatBytes(stats.totalBytesEncrypted))}`);
        lines.push(`   Bytes Decrypted:  ${chalk.blue(this.formatBytes(stats.totalBytesDecrypted))}`);
        lines.push(`   Uptime:           ${chalk.gray(this.formatDuration(stats.uptime))}`);
        lines.push('');

        if (Object.keys(stats.algorithmCounts).length > 0) {
            lines.push('   Algorithm Usage:');
            for (const [algo, count] of Object.entries(stats.algorithmCounts)) {
                lines.push(`     └─ ${algo}: ${count}`);
            }
            lines.push('');
        }

        lines.push(chalk.gray('━'.repeat(60)));

        console.log(lines.join('\n'));
    }
}

export default StatusDisplay;
