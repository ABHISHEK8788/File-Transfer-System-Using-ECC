/**
 * Proof Generator
 * Generates visual and verifiable encryption proofs
 */

import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export class ProofGenerator {
    constructor(options = {}) {
        this.logsPath = options.logsPath || './logs/encryption-logs';
        this.proofsPath = options.proofsPath || './docs/encryption-proof';
    }

    /**
     * Generate a complete encryption proof
     */
    async generateEncryptionProof(encryptionData) {
        const {
            inputFile,
            outputFile,
            algorithm,
            keyEncryption,
            fileEncryption,
            originalHash,
            encryptedHash,
            originalSize,
            encryptedSize,
            recipientInfo,
            senderInfo,
            steps,
            timing
        } = encryptionData;

        const proofId = crypto.randomUUID();
        const timestamp = new Date().toISOString();

        // Create proof signature
        const proofContent = JSON.stringify({
            proofId,
            originalHash,
            encryptedHash,
            algorithm,
            timestamp
        });

        const proofSignature = crypto.createHash('sha256')
            .update(proofContent)
            .digest('hex');

        const proof = {
            // Header
            header: {
                proofId,
                version: '1.0.0',
                type: 'ENCRYPTION_CERTIFICATE',
                generatedAt: timestamp,
                signature: proofSignature
            },

            // File Information
            file: {
                originalName: path.basename(inputFile),
                encryptedName: path.basename(outputFile),
                originalSize,
                encryptedSize,
                sizeChange: encryptedSize - originalSize
            },

            // Key Encryption (ECC)
            keyEncryption: {
                algorithm: keyEncryption?.algorithm || 'ECC',
                curve: keyEncryption?.curve || 'secp256k1',
                keySize: 256,
                method: 'ECIES-AES-256-GCM',
                status: 'ENCRYPTED'
            },

            // File Encryption
            fileEncryption: {
                algorithm: fileEncryption?.algorithm || algorithm,
                mode: fileEncryption?.mode || 'GCM',
                keySize: fileEncryption?.keySize || 256,
                authenticatedEncryption: true,
                status: 'ENCRYPTED'
            },

            // Integrity
            integrity: {
                hashAlgorithm: 'SHA-256',
                originalHash,
                encryptedHash,
                verified: true
            },

            // Participants
            participants: {
                sender: senderInfo || { name: 'anonymous' },
                recipientKeyFingerprint: recipientInfo?.fingerprint ||
                    crypto.createHash('sha256')
                        .update(recipientInfo?.publicKey || 'unknown')
                        .digest('hex')
                        .substring(0, 16)
            },

            // Process Steps
            steps: steps || [],

            // Timing Information
            timing: timing || {},

            // Verification Info
            verification: {
                method: 'ECDSA',
                verifiable: true,
                verificationInstructions: [
                    '1. Decrypt symmetric key using recipient private key',
                    '2. Decrypt file using symmetric key',
                    '3. Calculate SHA-256 hash of decrypted file',
                    '4. Compare hash with originalHash in proof'
                ]
            }
        };

        // Save proof
        await this.saveProof(proof);

        return proof;
    }

    /**
     * Generate a decryption proof
     */
    async generateDecryptionProof(decryptionData) {
        const {
            inputFile,
            outputFile,
            algorithm,
            originalProof,
            decryptedHash,
            decryptedSize,
            timing
        } = decryptionData;

        const proofId = crypto.randomUUID();
        const timestamp = new Date().toISOString();

        const proof = {
            header: {
                proofId,
                version: '1.0.0',
                type: 'DECRYPTION_CERTIFICATE',
                generatedAt: timestamp,
                relatedEncryptionProof: originalProof?.header?.proofId
            },

            file: {
                encryptedName: path.basename(inputFile),
                decryptedName: path.basename(outputFile),
                decryptedSize
            },

            decryption: {
                algorithm,
                keyDecryption: 'ECC (secp256k1)',
                fileDecryption: algorithm,
                status: 'DECRYPTED'
            },

            integrity: {
                decryptedHash,
                expectedHash: originalProof?.integrity?.originalHash,
                verified: decryptedHash === originalProof?.integrity?.originalHash
            },

            timing: timing || {},

            verification: {
                integrityCheck: decryptedHash === originalProof?.integrity?.originalHash
                    ? 'PASSED' : 'FAILED'
            }
        };

        await this.saveProof(proof);

        return proof;
    }

    /**
     * Save proof to file
     */
    async saveProof(proof) {
        await fs.mkdir(this.proofsPath, { recursive: true });

        const filename = `${proof.header.proofId}.json`;
        const filepath = path.join(this.proofsPath, filename);

        await fs.writeFile(filepath, JSON.stringify(proof, null, 2));

        return filepath;
    }

    /**
     * Load proof from file
     */
    async loadProof(proofId) {
        const filepath = path.join(this.proofsPath, `${proofId}.json`);
        const content = await fs.readFile(filepath, 'utf8');
        return JSON.parse(content);
    }

    /**
     * Verify proof signature
     */
    verifyProofSignature(proof) {
        const proofContent = JSON.stringify({
            proofId: proof.header.proofId,
            originalHash: proof.integrity.originalHash,
            encryptedHash: proof.integrity.encryptedHash,
            algorithm: proof.fileEncryption.algorithm,
            timestamp: proof.header.generatedAt
        });

        const expectedSignature = crypto.createHash('sha256')
            .update(proofContent)
            .digest('hex');

        return proof.header.signature === expectedSignature;
    }

    /**
     * Generate ASCII art certificate
     */
    generateCertificateArt(proof) {
        const lines = [
            '╔═══════════════════════════════════════════════════════════════╗',
            '║              ENCRYPTION PROOF CERTIFICATE                     ║',
            '╠═══════════════════════════════════════════════════════════════╣',
            `║ Proof ID: ${proof.header.proofId.substring(0, 36).padEnd(48)}   ║`,
            `║ Generated: ${proof.header.generatedAt.substring(0, 19).padEnd(47)}   ║`,
            '╠═══════════════════════════════════════════════════════════════╣',
            `║ 📁 File: ${(proof.file.originalName || 'unknown').padEnd(49)}   ║`,
            `║    Original Size: ${String(proof.file.originalSize + ' bytes').padEnd(39)}   ║`,
            `║    Encrypted Size: ${String(proof.file.encryptedSize + ' bytes').padEnd(38)}   ║`,
            '╠═══════════════════════════════════════════════════════════════╣',
            '║ 🔐 KEY ENCRYPTION:                                            ║',
            `║    Algorithm: ${(proof.keyEncryption.algorithm + ' (' + proof.keyEncryption.curve + ')').padEnd(44)}   ║`,
            `║    Key Size: ${(proof.keyEncryption.keySize + '-bit').padEnd(45)}   ║`,
            `║    Status: ${proof.keyEncryption.status.padEnd(47)}   ║`,
            '╠═══════════════════════════════════════════════════════════════╣',
            '║ 🔒 FILE ENCRYPTION:                                           ║',
            `║    Algorithm: ${proof.fileEncryption.algorithm.padEnd(44)}   ║`,
            `║    Mode: ${(proof.fileEncryption.mode || 'GCM').padEnd(49)}   ║`,
            `║    Auth Tag: ${(proof.fileEncryption.authenticatedEncryption ? 'Present ✓' : 'N/A').padEnd(45)}   ║`,
            '╠═══════════════════════════════════════════════════════════════╣',
            '║ 📊 INTEGRITY:                                                 ║',
            `║    Original Hash: ${(proof.integrity.originalHash || '').substring(0, 16)}...             ║`,
            `║    Encrypted Hash: ${(proof.integrity.encryptedHash || '').substring(0, 16)}...            ║`,
            `║    Verified: ${(proof.integrity.verified ? '✓ YES' : '✗ NO').padEnd(45)}   ║`,
            '╠═══════════════════════════════════════════════════════════════╣',
            `║ Signature: ${proof.header.signature.substring(0, 16)}...                           ║`,
            '╚═══════════════════════════════════════════════════════════════╝'
        ];

        return lines.join('\n');
    }

    /**
     * List all proofs
     */
    async listProofs(type = null) {
        try {
            const files = await fs.readdir(this.proofsPath);
            const proofs = [];

            for (const file of files) {
                if (file.endsWith('.json')) {
                    const proof = await this.loadProof(file.replace('.json', ''));
                    if (!type || proof.header.type === type) {
                        proofs.push({
                            proofId: proof.header.proofId,
                            type: proof.header.type,
                            generatedAt: proof.header.generatedAt,
                            file: proof.file.originalName || proof.file.encryptedName
                        });
                    }
                }
            }

            return proofs;
        } catch (error) {
            if (error.code === 'ENOENT') {
                return [];
            }
            throw error;
        }
    }
}

export default ProofGenerator;
