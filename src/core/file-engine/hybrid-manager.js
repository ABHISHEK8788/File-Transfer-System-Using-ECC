/**
 * Hybrid Manager
 * Orchestrates ECC key encryption + file encryption (AES/DES/DH)
 */

import { KeyGenerator, KeyEncryptor, KeyDecryptor, KeyExchange } from '../ecc-engine/index.js';
import { AESEncryptor } from './aes-encryptor.js';
import { DESEncryptor } from './des-encryptor.js';
import { DHEncryptor } from './dh-encryptor.js';
import EventEmitter from 'events';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

export class HybridManager extends EventEmitter {
    constructor(options = {}) {
        super();
        this.keyStoragePath = options.keyStoragePath || './keys';

        // Initialize components
        this.keyGenerator = new KeyGenerator(this.keyStoragePath);
        this.keyEncryptor = new KeyEncryptor();
        this.keyDecryptor = new KeyDecryptor();
        this.keyExchange = new KeyExchange();

        this.aesEncryptor = new AESEncryptor(options.aes);
        this.desEncryptor = new DESEncryptor(options.des);
        this.dhEncryptor = new DHEncryptor(options.dh);

        // Forward progress events
        this.aesEncryptor.on('progress', (data) => this.emit('progress', { ...data, phase: 'file-encryption' }));
        this.desEncryptor.on('progress', (data) => this.emit('progress', { ...data, phase: 'file-encryption' }));
        this.dhEncryptor.on('progress', (data) => this.emit('progress', { ...data, phase: 'file-encryption' }));
    }

    /**
     * Complete hybrid encryption workflow
     * 1. Generate symmetric key for file encryption
     * 2. Encrypt file with chosen algorithm (AES/DES/DH)
     * 3. Encrypt symmetric key with recipient's ECC public key
     * 4. Generate encryption proof
     */
    async encryptFile(inputPath, outputPath, options = {}) {
        const {
            algorithm = 'aes-256',
            recipientPublicKey,
            senderName = 'anonymous'
        } = options;

        const startTime = Date.now();
        const proofData = {
            steps: [],
            timestamps: {}
        };

        this.emit('step', { step: 1, name: 'Generating symmetric key', algorithm });
        proofData.timestamps.keyGenStart = Date.now();

        // Step 1: Generate symmetric key based on algorithm
        let symmetricKey;
        let encryptor;
        let fileEncryptResult;

        const algoLower = algorithm.toLowerCase();

        if (algoLower.includes('dh')) {
            // DH-based encryption (forward secrecy)
            encryptor = this.dhEncryptor;

            this.emit('step', { step: 2, name: 'Encrypting file with DH-AES', algorithm: 'DH-AES-256-GCM' });
            proofData.timestamps.fileEncStart = Date.now();

            // DH encryption generates ephemeral keys internally
            fileEncryptResult = await encryptor.encryptFile(inputPath, outputPath, recipientPublicKey);

            proofData.timestamps.fileEncEnd = Date.now();
            proofData.steps.push({
                step: 2,
                action: 'File Encryption',
                algorithm: 'DH-AES-256-GCM',
                details: 'Ephemeral DH key pair generated, shared secret computed, file encrypted with derived AES key'
            });

            // For DH, the key package is embedded in the encrypted file
            const encryptedKeyPackage = {
                type: 'DH-EMBEDDED',
                ephemeralPublicKey: fileEncryptResult.ephemeralPublicKey,
                dhGroup: fileEncryptResult.dhGroup
            };

            // Create proof
            const proof = await this.generateProof({
                inputPath,
                outputPath,
                algorithm: 'DH-AES-256-GCM',
                recipientPublicKey,
                fileEncryptResult,
                proofData
            });

            return {
                success: true,
                inputPath,
                outputPath,
                algorithm: 'DH-AES-256-GCM',
                keyEncryption: 'DH (Ephemeral)',
                fileEncryption: 'AES-256-GCM',
                encryptedKeyPackage,
                fileEncryptResult,
                proof,
                totalTime: Date.now() - startTime
            };
        }

        // AES or DES encryption path
        if (algoLower.includes('aes')) {
            encryptor = this.aesEncryptor;
            symmetricKey = encryptor.generateKey();
        } else if (algoLower.includes('des') || algoLower.includes('3des')) {
            encryptor = this.desEncryptor;
            symmetricKey = encryptor.generateKey();
        } else {
            throw new Error(`Unknown algorithm: ${algorithm}`);
        }

        proofData.timestamps.keyGenEnd = Date.now();
        proofData.steps.push({
            step: 1,
            action: 'Symmetric Key Generation',
            algorithm: symmetricKey.algorithm,
            keySize: symmetricKey.keySize
        });

        // Step 2: Encrypt file with symmetric key
        this.emit('step', { step: 2, name: 'Encrypting file', algorithm: symmetricKey.algorithm });
        proofData.timestamps.fileEncStart = Date.now();

        fileEncryptResult = await encryptor.encryptFile(
            inputPath,
            outputPath,
            symmetricKey.key,
            symmetricKey.iv
        );

        proofData.timestamps.fileEncEnd = Date.now();
        proofData.steps.push({
            step: 2,
            action: 'File Encryption',
            algorithm: fileEncryptResult.algorithm,
            originalSize: fileEncryptResult.originalSize,
            encryptedSize: fileEncryptResult.encryptedSize
        });

        // Step 3: Encrypt symmetric key with ECC
        this.emit('step', { step: 3, name: 'Encrypting symmetric key with ECC', curve: 'secp256k1' });
        proofData.timestamps.keyEncStart = Date.now();

        const encryptedKeyPackage = this.keyEncryptor.createEncryptedKeyPackage(
            symmetricKey,
            recipientPublicKey,
            senderName
        );

        // Emit detailed logs for UI
        if (encryptedKeyPackage.logs) {
            this.emit('log', {
                phase: 'KEY_ENCRYPTION',
                details: encryptedKeyPackage.logs
            });
            proofData.logs = encryptedKeyPackage.logs;
        }

        proofData.timestamps.keyEncEnd = Date.now();
        proofData.steps.push({
            step: 3,
            action: 'ECC Key Encryption',
            algorithm: 'ECIES-AES-256-GCM',
            curve: 'secp256k1',
            logs: encryptedKeyPackage.logs
        });

        // Save encrypted key package alongside the encrypted file
        const keyPackagePath = outputPath + '.key';
        await fs.writeFile(keyPackagePath, JSON.stringify(encryptedKeyPackage, null, 2));

        // Step 4: Generate proof
        this.emit('step', { step: 4, name: 'Generating encryption proof' });

        const proof = await this.generateProof({
            inputPath,
            outputPath,
            algorithm,
            recipientPublicKey,
            symmetricKey,
            encryptedKeyPackage,
            fileEncryptResult,
            proofData
        });

        // Save proof
        const proofPath = outputPath + '.proof';
        await fs.writeFile(proofPath, JSON.stringify(proof, null, 2));

        return {
            success: true,
            inputPath,
            outputPath,
            keyPackagePath,
            proofPath,
            algorithm,
            keyEncryption: 'ECC (secp256k1)',
            fileEncryption: fileEncryptResult.algorithm,
            forwardSecrecy: true, // Ephemeral keys used for every encryption
            encryptedKeyPackage,
            fileEncryptResult,
            proof,
            totalTime: Date.now() - startTime
        };
    }

    /**
     * Complete hybrid decryption workflow
     */
    async decryptFile(inputPath, outputPath, options = {}) {
        const {
            privateKey,
            passphrase,
            keyPackage
        } = options;

        const startTime = Date.now();

        this.emit('step', { step: 1, name: 'Loading keys' });

        // Load or use provided private key
        let privateKeyHex;
        if (typeof privateKey === 'string') {
            // Check if it's a hex key (64+ chars of hex)
            if (/^[0-9a-f]{64,}$/i.test(privateKey)) {
                privateKeyHex = privateKey;
            } else if (privateKey.includes('.key')) {
                // Load from file path
                const keyData = await this.keyGenerator.loadKeyPair(
                    path.basename(privateKey, '.key'),
                    passphrase
                );
                privateKeyHex = keyData.privateKey;
            } else {
                // Assume it's a key name, load from key storage
                const keyData = await this.keyGenerator.loadKeyPair(privateKey, passphrase || '');
                privateKeyHex = keyData.privateKey;
            }
        } else {
            throw new Error('Private key is required for decryption');
        }

        // Load key package if path provided
        let keyPkg = keyPackage;
        if (typeof keyPackage === 'string') {
            keyPkg = JSON.parse(await fs.readFile(keyPackage, 'utf8'));
        }

        let decryptResult;

        // Check if DH-based encryption
        if (keyPkg?.type === 'DH-EMBEDDED') {
            this.emit('step', { step: 2, name: 'Decrypting with DH key exchange' });

            decryptResult = await this.dhEncryptor.decryptFile(
                inputPath,
                outputPath,
                privateKeyHex
            );
        } else {
            // ECC + AES/DES decryption
            this.emit('step', { step: 2, name: 'Decrypting symmetric key with ECC' });

            const decryptedKey = this.keyDecryptor.decryptKeyPackage(keyPkg, privateKeyHex);

            this.emit('step', { step: 3, name: 'Decrypting file' });

            // Determine encryptor based on algorithm
            const algorithm = decryptedKey.algorithm || keyPkg.keyMetadata?.algorithm || 'aes-256';
            let encryptor;

            if (algorithm.includes('des')) {
                encryptor = this.desEncryptor;
            } else {
                encryptor = this.aesEncryptor;
            }

            decryptResult = await encryptor.decryptFile(
                inputPath,
                outputPath,
                decryptedKey.key,
                decryptedKey.fileIv || keyPkg.fileIv
            );
        }

        // Verify integrity
        this.emit('step', { step: 4, name: 'Verifying integrity' });

        return {
            success: true,
            inputPath,
            outputPath,
            decryptResult,
            integrityVerified: decryptResult.integrityVerified,
            totalTime: Date.now() - startTime
        };
    }

    /**
     * Generate encryption proof certificate
     */
    async generateProof(data) {
        const {
            inputPath,
            outputPath,
            algorithm,
            recipientPublicKey,
            fileEncryptResult,
            proofData
        } = data;

        const proofId = crypto.randomUUID();

        // Create proof signature
        const proofContent = JSON.stringify({
            proofId,
            inputFile: path.basename(inputPath),
            outputFile: path.basename(outputPath),
            algorithm,
            originalHash: fileEncryptResult.originalHash,
            encryptedHash: fileEncryptResult.encryptedHash,
            timestamp: new Date().toISOString()
        });

        const proofHash = crypto.createHash('sha256').update(proofContent).digest('hex');

        return {
            proofId,
            version: '1.0',
            type: 'ENCRYPTION_PROOF',

            file: {
                originalName: path.basename(inputPath),
                encryptedName: path.basename(outputPath),
                originalSize: fileEncryptResult.originalSize,
                encryptedSize: fileEncryptResult.encryptedSize
            },

            keyEncryption: {
                algorithm: 'ECC',
                curve: 'secp256k1',
                recipientKeyFingerprint: crypto.createHash('sha256')
                    .update(recipientPublicKey)
                    .digest('hex')
                    .substring(0, 16)
            },

            fileEncryption: {
                algorithm: fileEncryptResult.algorithm,
                mode: fileEncryptResult.mode || 'GCM'
            },

            integrity: {
                originalHash: fileEncryptResult.originalHash,
                encryptedHash: fileEncryptResult.encryptedHash,
                proofHash
            },

            timing: {
                keyGeneration: proofData.timestamps.keyGenEnd - proofData.timestamps.keyGenStart,
                fileEncryption: proofData.timestamps.fileEncEnd - proofData.timestamps.fileEncStart,
                keyEncryption: proofData.timestamps.keyEncEnd
                    ? proofData.timestamps.keyEncEnd - proofData.timestamps.keyEncStart
                    : null,
                totalTime: Date.now() - proofData.timestamps.keyGenStart
            },

            steps: proofData.steps,

            metadata: {
                createdAt: new Date().toISOString(),
                verifiable: true
            }
        };
    }

    /**
     * Verify encryption proof
     */
    async verifyProof(proofPath, encryptedFilePath) {
        const proof = JSON.parse(await fs.readFile(proofPath, 'utf8'));

        // Recalculate encrypted file hash
        const actualHash = await this.aesEncryptor.calculateFileHash(encryptedFilePath);

        const isValid = actualHash === proof.integrity.encryptedHash;

        return {
            valid: isValid,
            proof,
            actualHash,
            expectedHash: proof.integrity.encryptedHash,
            verifiedAt: new Date().toISOString()
        };
    }
}

export default HybridManager;
