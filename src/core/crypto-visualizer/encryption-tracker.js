/**
 * Encryption Tracker
 * Tracks and records all encryption operations
 */

import EventEmitter from 'events';
import crypto from 'crypto';

export class EncryptionTracker extends EventEmitter {
    constructor() {
        super();
        this.operations = new Map();
        this.history = [];
        this.stats = {
            totalOperations: 0,
            totalBytesEncrypted: 0,
            totalBytesDecrypted: 0,
            algorithmCounts: {},
            startTime: Date.now()
        };
    }

    /**
     * Start tracking a new operation
     */
    startOperation(type, metadata = {}) {
        const operationId = crypto.randomUUID();

        const operation = {
            id: operationId,
            type, // 'encrypt' | 'decrypt' | 'key-gen' | 'key-exchange'
            status: 'started',
            progress: 0,
            startTime: Date.now(),
            endTime: null,
            metadata,
            steps: [],
            errors: []
        };

        this.operations.set(operationId, operation);
        this.stats.totalOperations++;

        this.emit('operation-start', operation);

        return operationId;
    }

    /**
     * Update operation progress
     */
    updateProgress(operationId, progress, details = {}) {
        const operation = this.operations.get(operationId);
        if (!operation) return;

        operation.progress = progress;
        operation.lastUpdate = Date.now();

        if (details.step) {
            operation.steps.push({
                time: Date.now(),
                ...details
            });
        }

        this.emit('progress', { operationId, progress, ...details });
    }

    /**
     * Add a step to operation
     */
    addStep(operationId, step) {
        const operation = this.operations.get(operationId);
        if (!operation) return;

        const stepEntry = {
            time: Date.now(),
            elapsed: Date.now() - operation.startTime,
            ...step
        };

        operation.steps.push(stepEntry);

        this.emit('step', { operationId, step: stepEntry });
    }

    /**
     * Complete an operation
     */
    completeOperation(operationId, result = {}) {
        const operation = this.operations.get(operationId);
        if (!operation) return;

        operation.status = 'completed';
        operation.progress = 100;
        operation.endTime = Date.now();
        operation.duration = operation.endTime - operation.startTime;
        operation.result = result;

        // Update stats
        if (operation.type === 'encrypt' && result.fileSize) {
            this.stats.totalBytesEncrypted += result.fileSize;
        }
        if (operation.type === 'decrypt' && result.fileSize) {
            this.stats.totalBytesDecrypted += result.fileSize;
        }

        const algorithm = result.algorithm || operation.metadata.algorithm;
        if (algorithm) {
            this.stats.algorithmCounts[algorithm] =
                (this.stats.algorithmCounts[algorithm] || 0) + 1;
        }

        // Move to history
        this.history.push({ ...operation });
        this.operations.delete(operationId);

        this.emit('operation-complete', operation);

        return operation;
    }

    /**
     * Fail an operation
     */
    failOperation(operationId, error) {
        const operation = this.operations.get(operationId);
        if (!operation) return;

        operation.status = 'failed';
        operation.endTime = Date.now();
        operation.duration = operation.endTime - operation.startTime;
        operation.error = {
            message: error.message,
            stack: error.stack,
            time: Date.now()
        };

        // Move to history
        this.history.push({ ...operation });
        this.operations.delete(operationId);

        this.emit('operation-fail', { operationId, error, operation });

        return operation;
    }

    /**
     * Get current operation status
     */
    getOperation(operationId) {
        return this.operations.get(operationId);
    }

    /**
     * Get all active operations
     */
    getActiveOperations() {
        return Array.from(this.operations.values());
    }

    /**
     * Get operation history
     */
    getHistory(limit = 50) {
        return this.history.slice(-limit);
    }

    /**
     * Get statistics
     */
    getStats() {
        return {
            ...this.stats,
            activeOperations: this.operations.size,
            historyCount: this.history.length,
            uptime: Date.now() - this.stats.startTime
        };
    }

    /**
     * Generate operation summary
     */
    generateSummary(operationId) {
        const operation = this.operations.get(operationId) ||
            this.history.find(op => op.id === operationId);

        if (!operation) return null;

        return {
            id: operation.id,
            type: operation.type,
            status: operation.status,
            duration: operation.duration || (Date.now() - operation.startTime),
            progress: operation.progress,
            steps: operation.steps.map(s => ({
                name: s.name || s.action,
                time: s.elapsed || (s.time - operation.startTime)
            })),
            algorithm: operation.result?.algorithm || operation.metadata.algorithm,
            fileSize: operation.result?.fileSize || operation.metadata.fileSize
        };
    }

    /**
     * Clear history
     */
    clearHistory() {
        const count = this.history.length;
        this.history = [];
        return count;
    }
}

export default EncryptionTracker;
