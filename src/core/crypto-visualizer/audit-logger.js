/**
 * Audit Logger
 * Tamper-evident logging for encryption operations
 */

import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export class AuditLogger {
    constructor(options = {}) {
        this.logsPath = options.logsPath || './logs';
        this.encryptionLogsPath = path.join(this.logsPath, 'encryption-logs');
        this.auditLogsPath = path.join(this.logsPath, 'audit-logs');
        this.errorLogsPath = path.join(this.logsPath, 'error-logs');

        this.currentAuditChain = null;
        this.logQueue = [];
        this.flushInterval = options.flushInterval || 5000;

        this.initialize();
    }

    async initialize() {
        await fs.mkdir(this.encryptionLogsPath, { recursive: true });
        await fs.mkdir(this.auditLogsPath, { recursive: true });
        await fs.mkdir(this.errorLogsPath, { recursive: true });

        // Start flush timer
        setInterval(() => this.flush(), this.flushInterval);
    }

    /**
     * Create a chained log entry (tamper-evident)
     */
    createChainedEntry(type, data) {
        const entry = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            type,
            data,
            previousHash: this.currentAuditChain?.hash || '0'.repeat(64)
        };

        // Calculate entry hash including previous hash
        const content = JSON.stringify({
            id: entry.id,
            timestamp: entry.timestamp,
            type: entry.type,
            data: entry.data,
            previousHash: entry.previousHash
        });

        entry.hash = crypto.createHash('sha256').update(content).digest('hex');
        this.currentAuditChain = entry;

        return entry;
    }

    /**
     * Log encryption operation
     */
    async logEncryption(encryptionData) {
        const entry = this.createChainedEntry('ENCRYPTION', {
            inputFile: encryptionData.inputPath,
            outputFile: encryptionData.outputPath,
            algorithm: encryptionData.algorithm,
            keyEncryption: encryptionData.keyEncryption,
            originalSize: encryptionData.fileEncryptResult?.originalSize,
            encryptedSize: encryptionData.fileEncryptResult?.encryptedSize,
            originalHash: encryptionData.fileEncryptResult?.originalHash,
            encryptedHash: encryptionData.fileEncryptResult?.encryptedHash,
            duration: encryptionData.totalTime
        });

        this.logQueue.push({
            path: this.encryptionLogsPath,
            entry
        });

        return entry;
    }

    /**
     * Log decryption operation
     */
    async logDecryption(decryptionData) {
        const entry = this.createChainedEntry('DECRYPTION', {
            inputFile: decryptionData.inputPath,
            outputFile: decryptionData.outputPath,
            integrityVerified: decryptionData.integrityVerified,
            duration: decryptionData.totalTime
        });

        this.logQueue.push({
            path: this.encryptionLogsPath,
            entry
        });

        return entry;
    }

    /**
     * Log key generation
     */
    async logKeyGeneration(keyData) {
        const entry = this.createChainedEntry('KEY_GENERATION', {
            keyId: keyData.keyId,
            name: keyData.name,
            curve: keyData.curve,
            publicKeyFingerprint: crypto.createHash('sha256')
                .update(keyData.publicKey)
                .digest('hex')
                .substring(0, 16),
            isEncrypted: keyData.isEncrypted
        });

        this.logQueue.push({
            path: this.auditLogsPath,
            entry
        });

        return entry;
    }

    /**
     * Log security event
     */
    async logSecurityEvent(event) {
        const entry = this.createChainedEntry('SECURITY_EVENT', event);

        this.logQueue.push({
            path: this.auditLogsPath,
            entry
        });

        return entry;
    }

    /**
     * Log error
     */
    async logError(error, context = {}) {
        const entry = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            type: 'ERROR',
            error: {
                message: error.message,
                stack: error.stack,
                code: error.code
            },
            context
        };

        this.logQueue.push({
            path: this.errorLogsPath,
            entry
        });

        return entry;
    }

    /**
     * Flush log queue to files
     */
    async flush() {
        if (this.logQueue.length === 0) return;

        const entries = [...this.logQueue];
        this.logQueue = [];

        const grouped = {};

        for (const item of entries) {
            if (!grouped[item.path]) {
                grouped[item.path] = [];
            }
            grouped[item.path].push(item.entry);
        }

        for (const [logPath, logEntries] of Object.entries(grouped)) {
            const date = new Date().toISOString().split('T')[0];
            const filename = `${date}.jsonl`;
            const filepath = path.join(logPath, filename);

            const content = logEntries
                .map(entry => JSON.stringify(entry))
                .join('\n') + '\n';

            await fs.appendFile(filepath, content);
        }
    }

    /**
     * Read logs for a specific date
     */
    async readLogs(date, type = 'encryption') {
        const logsPath = type === 'encryption'
            ? this.encryptionLogsPath
            : type === 'audit'
                ? this.auditLogsPath
                : this.errorLogsPath;

        const filename = `${date}.jsonl`;
        const filepath = path.join(logsPath, filename);

        try {
            const content = await fs.readFile(filepath, 'utf8');
            return content
                .split('\n')
                .filter(line => line.trim())
                .map(line => JSON.parse(line));
        } catch (error) {
            if (error.code === 'ENOENT') {
                return [];
            }
            throw error;
        }
    }

    /**
     * Verify audit chain integrity
     */
    async verifyAuditChain(date) {
        const logs = await this.readLogs(date, 'audit');

        if (logs.length === 0) {
            return { valid: true, entries: 0, message: 'No logs to verify' };
        }

        let previousHash = '0'.repeat(64);
        let invalidEntry = null;

        for (let i = 0; i < logs.length; i++) {
            const entry = logs[i];

            // Verify previous hash link
            if (entry.previousHash !== previousHash) {
                invalidEntry = { index: i, entry, expected: previousHash };
                break;
            }

            // Verify entry hash
            const content = JSON.stringify({
                id: entry.id,
                timestamp: entry.timestamp,
                type: entry.type,
                data: entry.data,
                previousHash: entry.previousHash
            });

            const expectedHash = crypto.createHash('sha256').update(content).digest('hex');

            if (entry.hash !== expectedHash) {
                invalidEntry = { index: i, entry, reason: 'Hash mismatch' };
                break;
            }

            previousHash = entry.hash;
        }

        return {
            valid: !invalidEntry,
            entries: logs.length,
            invalidEntry,
            message: invalidEntry
                ? `Chain broken at entry ${invalidEntry.index}`
                : 'Audit chain verified successfully'
        };
    }

    /**
     * Get log statistics
     */
    async getStats(days = 7) {
        const stats = {
            encryptions: 0,
            decryptions: 0,
            keyGenerations: 0,
            errors: 0,
            byAlgorithm: {}
        };

        const today = new Date();

        for (let i = 0; i < days; i++) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];

            try {
                const encLogs = await this.readLogs(dateStr, 'encryption');
                for (const log of encLogs) {
                    if (log.type === 'ENCRYPTION') {
                        stats.encryptions++;
                        const algo = log.data.algorithm || 'unknown';
                        stats.byAlgorithm[algo] = (stats.byAlgorithm[algo] || 0) + 1;
                    } else if (log.type === 'DECRYPTION') {
                        stats.decryptions++;
                    }
                }

                const auditLogs = await this.readLogs(dateStr, 'audit');
                for (const log of auditLogs) {
                    if (log.type === 'KEY_GENERATION') {
                        stats.keyGenerations++;
                    }
                }

                const errorLogs = await this.readLogs(dateStr, 'error');
                stats.errors += errorLogs.length;
            } catch (error) {
                // Ignore missing log files
            }
        }

        return stats;
    }
}

export default AuditLogger;
