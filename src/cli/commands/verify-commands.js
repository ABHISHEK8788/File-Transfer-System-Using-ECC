/**
 * Verify Commands
 * CLI commands for verification and proofs
 */

import { HybridManager } from '../../core/file-engine/index.js';
import { ProofGenerator, StatusDisplay } from '../../core/crypto-visualizer/index.js';
import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs/promises';
import crypto from 'crypto';
import { createReadStream } from 'fs';
import path from 'path';

const display = new StatusDisplay();
const proofGenerator = new ProofGenerator();

/**
 * Verify encrypted file
 */
export async function verifyCommand(filePath, options, program) {
    const spinner = ora();

    try {
        spinner.start('Verifying encryption...');

        // Check file exists
        try {
            await fs.access(filePath);
        } catch {
            spinner.fail(`File not found: ${filePath}`);
            return;
        }

        const results = {
            file: path.basename(filePath),
            checks: []
        };

        // Check file header
        const fileContent = await fs.readFile(filePath);
        const magic = fileContent.subarray(0, 4).toString();

        let fileFormat = 'unknown';
        let algorithm = 'unknown';

        if (magic === 'ECCF') {
            fileFormat = 'ECC-AES';
            const algoCode = fileContent.readUInt8(5);
            algorithm = algoCode === 1 ? 'AES-256-GCM' : 'AES-256-CBC';
            results.checks.push({ name: 'File Format', status: 'PASS', value: 'ECC-AES' });
        } else if (magic === 'DESX') {
            fileFormat = 'ECC-DES';
            const algoCode = fileContent.readUInt8(5);
            algorithm = algoCode === 2 ? '3DES' : 'DES';
            results.checks.push({ name: 'File Format', status: 'PASS', value: 'ECC-DES' });
        } else if (magic === 'DHAE') {
            fileFormat = 'DH-AES';
            algorithm = 'DH-AES-256-GCM';
            results.checks.push({ name: 'File Format', status: 'PASS', value: 'DH-AES' });
        } else {
            results.checks.push({ name: 'File Format', status: 'FAIL', value: 'Unknown' });
        }

        // Check for key package
        const keyPackagePath = filePath + '.key';
        try {
            const keyPkg = JSON.parse(await fs.readFile(keyPackagePath, 'utf8'));
            results.checks.push({
                name: 'Key Package',
                status: 'PASS',
                value: keyPkg.algorithm || 'ECIES-AES-256-GCM'
            });

            // Verify ephemeral public key
            if (keyPkg.ephemeralPublicKey) {
                results.checks.push({
                    name: 'ECC Key',
                    status: 'PASS',
                    value: `Ephemeral (${keyPkg.curve || 'secp256k1'})`
                });
            }
        } catch {
            if (fileFormat !== 'DH-AES') {
                results.checks.push({ name: 'Key Package', status: 'MISSING', value: 'Not found' });
            }
        }

        // Check for proof
        const proofPath = filePath + '.proof';
        try {
            const proof = JSON.parse(await fs.readFile(proofPath, 'utf8'));

            // Verify proof signature
            const signatureValid = proofGenerator.verifyProofSignature(proof);

            results.checks.push({
                name: 'Proof Certificate',
                status: signatureValid ? 'PASS' : 'TAMPERED',
                value: proof.header.proofId.substring(0, 8)
            });

            results.proof = proof;
        } catch {
            results.checks.push({ name: 'Proof Certificate', status: 'MISSING', value: 'Not found' });
        }

        // Calculate file hash
        const fileHash = crypto.createHash('sha256').update(fileContent).digest('hex');
        results.fileHash = fileHash;

        spinner.stop();

        // Display results
        console.log('');
        console.log(chalk.bold.cyan('🔍 ENCRYPTION VERIFICATION'));
        console.log(chalk.gray('━'.repeat(60)));
        console.log(`📁 File: ${chalk.yellow(filePath)}`);
        console.log('');

        for (const check of results.checks) {
            let statusIcon;
            let statusColor;

            switch (check.status) {
                case 'PASS':
                    statusIcon = '✓';
                    statusColor = chalk.green;
                    break;
                case 'FAIL':
                case 'TAMPERED':
                    statusIcon = '✗';
                    statusColor = chalk.red;
                    break;
                case 'MISSING':
                    statusIcon = '⚠';
                    statusColor = chalk.yellow;
                    break;
                default:
                    statusIcon = '?';
                    statusColor = chalk.gray;
            }

            console.log(`  ${statusColor(statusIcon)} ${check.name}: ${statusColor(check.status)} ${chalk.gray(`(${check.value})`)}`);
        }

        console.log('');

        if (options.detailed && results.proof) {
            console.log(chalk.bold.white('📋 PROOF DETAILS'));
            console.log(chalk.gray('─'.repeat(50)));
            console.log(proofGenerator.generateCertificateArt(results.proof));
        }

        console.log('');
        console.log(`🔗 File Hash: ${chalk.gray(fileHash.substring(0, 32))}...`);
        console.log('');
        console.log(chalk.gray('━'.repeat(60)));

        const allPassed = results.checks.every(c => c.status === 'PASS');
        if (allPassed) {
            console.log(chalk.green.bold('✅ All verification checks passed'));
        } else {
            console.log(chalk.yellow('⚠️  Some checks require attention'));
        }
        console.log('');

        return results;
    } catch (error) {
        spinner.fail('Verification failed');
        display.displayError(error);
        throw error;
    }
}

/**
 * Show encryption history
 */
export async function historyCommand(options, program) {
    try {
        const proofs = await proofGenerator.listProofs();

        if (proofs.length === 0) {
            console.log(chalk.yellow('No encryption history found.'));
            return;
        }

        console.log('');
        console.log(chalk.bold.cyan('📜 ENCRYPTION HISTORY'));
        console.log(chalk.gray('━'.repeat(70)));

        const limit = options.limit || 10;
        const displayProofs = proofs.slice(-limit);

        for (const proof of displayProofs) {
            const icon = proof.type === 'ENCRYPTION_CERTIFICATE' ? '🔒' : '🔓';
            const typeColor = proof.type === 'ENCRYPTION_CERTIFICATE' ? chalk.green : chalk.blue;

            console.log(`${icon} ${typeColor(proof.file?.substring(0, 30) || 'unknown')}`);
            console.log(`   ${chalk.gray('ID:')} ${proof.proofId.substring(0, 16)}...`);
            console.log(`   ${chalk.gray('Time:')} ${proof.generatedAt}`);
            console.log('');
        }

        console.log(chalk.gray('━'.repeat(70)));
        console.log(`Showing ${displayProofs.length} of ${proofs.length} records`);
        console.log('');
    } catch (error) {
        display.displayError(error);
        throw error;
    }
}

/**
 * Show proof details
 */
export async function showProofCommand(proofId, options, program) {
    try {
        const proof = await proofGenerator.loadProof(proofId);

        console.log('');
        console.log(proofGenerator.generateCertificateArt(proof));
        console.log('');

        if (options.json) {
            console.log(JSON.stringify(proof, null, 2));
        }
    } catch (error) {
        display.displayError(error);
        throw error;
    }
}

export default {
    verify: verifyCommand,
    history: historyCommand,
    showProof: showProofCommand
};
