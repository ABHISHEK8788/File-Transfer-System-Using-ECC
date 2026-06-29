/**
 * Status Commands
 * CLI commands for status and monitoring
 */

import { EncryptionTracker, AuditLogger, StatusDisplay } from '../../core/crypto-visualizer/index.js';
import { AESEncryptor, DESEncryptor, DHEncryptor } from '../../core/file-engine/index.js';
import { KeyGenerator, KeyEncryptor, KeyDecryptor, KeyExchange } from '../../core/ecc-engine/index.js';
import chalk from 'chalk';
import ora from 'ora';
import crypto from 'crypto';

const display = new StatusDisplay();
const auditLogger = new AuditLogger();

/**
 * Show system status and statistics
 */
export async function statusCommand(options, program) {
    const spinner = ora('Loading statistics...').start();

    try {
        const stats = await auditLogger.getStats(options.days || 7);

        spinner.stop();

        console.log('');
        console.log(chalk.bold.cyan('📊 ECC-FT SYSTEM STATUS'));
        console.log(chalk.gray('━'.repeat(60)));
        console.log('');

        console.log(chalk.bold.white('📈 Operations Summary (Last 7 days)'));
        console.log(`   Encryptions:     ${chalk.green(stats.encryptions)}`);
        console.log(`   Decryptions:     ${chalk.blue(stats.decryptions)}`);
        console.log(`   Keys Generated:  ${chalk.yellow(stats.keyGenerations)}`);
        console.log(`   Errors:          ${chalk.red(stats.errors)}`);
        console.log('');

        if (Object.keys(stats.byAlgorithm).length > 0) {
            console.log(chalk.bold.white('🔐 Algorithm Usage'));
            for (const [algo, count] of Object.entries(stats.byAlgorithm)) {
                const bar = '█'.repeat(Math.min(count, 20));
                console.log(`   ${algo.padEnd(15)} ${chalk.green(bar)} ${count}`);
            }
            console.log('');
        }

        console.log(chalk.gray('━'.repeat(60)));
        console.log('');
    } catch (error) {
        spinner.fail('Failed to load statistics');
        display.displayError(error);
    }
}

/**
 * Monitor encryption operations in real-time
 */
export async function monitorCommand(options, program) {
    console.log('');
    console.log(chalk.bold.cyan('👁️  REAL-TIME ENCRYPTION MONITOR'));
    console.log(chalk.gray('━'.repeat(60)));
    console.log(chalk.gray('Watching for encryption events... (Ctrl+C to stop)'));
    console.log('');

    const tracker = new EncryptionTracker();

    tracker.on('operation-start', (op) => {
        console.log(chalk.blue(`🔄 [${new Date().toISOString()}] Started: ${op.type} - ${op.id.substring(0, 8)}`));
    });

    tracker.on('operation-complete', (op) => {
        console.log(chalk.green(`✅ [${new Date().toISOString()}] Completed: ${op.type} - ${op.duration}ms`));
    });

    tracker.on('operation-fail', ({ operationId, error }) => {
        console.log(chalk.red(`❌ [${new Date().toISOString()}] Failed: ${operationId.substring(0, 8)} - ${error.message}`));
    });

    // Keep running until interrupted
    process.on('SIGINT', () => {
        console.log('');
        console.log(chalk.yellow('Monitor stopped'));
        process.exit(0);
    });

    // Keep process alive
    setInterval(() => { }, 1000);
}

/**
 * Test cryptographic algorithms
 */
export async function testCryptoCommand(options, program) {
    console.log('');
    console.log(chalk.bold.cyan('🧪 CRYPTOGRAPHIC ALGORITHM TEST'));
    console.log(chalk.gray('━'.repeat(60)));
    console.log('');

    const testData = Buffer.from('This is a test message for encryption testing. '.repeat(10));
    const results = [];

    // Test ECC
    if (options.ecc !== false) {
        console.log(chalk.bold.white('🔐 Testing ECC (secp256k1)...'));
        const spinner = ora('Generating key pair...').start();

        try {
            const startTime = Date.now();

            // Key generation
            const keyGen = new KeyGenerator('./keys/.test');
            const keys = await keyGen.generateKeyPair('test-' + Date.now());

            const keyGenTime = Date.now() - startTime;
            spinner.text = 'Testing key encryption...';

            // Key encryption/decryption
            const encryptor = new KeyEncryptor();
            const decryptor = new KeyDecryptor();

            const testKey = crypto.randomBytes(32).toString('hex');
            const encrypted = encryptor.encryptSymmetricKey(testKey, keys.publicKey);

            const keyPair = await keyGen.loadKeyPair('test-' + keys.keyId.split('-')[0], '');
            const decrypted = decryptor.decryptSymmetricKey(encrypted, keyPair.privateKey);

            const totalTime = Date.now() - startTime;
            const success = decrypted.key === testKey;

            spinner.succeed(`ECC Test ${success ? 'PASSED' : 'FAILED'}`);
            console.log(chalk.gray(`   Key Gen: ${keyGenTime}ms, Total: ${totalTime}ms`));

            results.push({ name: 'ECC', status: success ? 'PASS' : 'FAIL', time: totalTime });
        } catch (error) {
            spinner.fail('ECC Test FAILED');
            console.log(chalk.red(`   Error: ${error.message}`));
            results.push({ name: 'ECC', status: 'FAIL', error: error.message });
        }
        console.log('');
    }

    // Test AES
    if (options.aes !== false) {
        console.log(chalk.bold.white('🔒 Testing AES-256-GCM...'));
        const spinner = ora('Encrypting test data...').start();

        try {
            const aes = new AESEncryptor({ mode: 'gcm' });
            const startTime = Date.now();

            const keyInfo = aes.generateKey();
            const encrypted = aes.encryptData(testData, keyInfo.key, keyInfo.iv);
            const decrypted = aes.decryptData(encrypted.encrypted, keyInfo.key, encrypted.iv, encrypted.authTag);

            const totalTime = Date.now() - startTime;
            const success = Buffer.compare(testData, decrypted) === 0;

            spinner.succeed(`AES Test ${success ? 'PASSED' : 'FAILED'}`);
            console.log(chalk.gray(`   Time: ${totalTime}ms, Data: ${testData.length} bytes`));

            results.push({ name: 'AES-256-GCM', status: success ? 'PASS' : 'FAIL', time: totalTime });
        } catch (error) {
            spinner.fail('AES Test FAILED');
            console.log(chalk.red(`   Error: ${error.message}`));
            results.push({ name: 'AES-256-GCM', status: 'FAIL', error: error.message });
        }
        console.log('');
    }

    // Test DES
    if (options.des !== false) {
        console.log(chalk.bold.white('🔒 Testing 3DES...'));
        const spinner = ora('Encrypting test data...').start();

        try {
            const des = new DESEncryptor({ useTripleDES: true });
            const startTime = Date.now();

            const keyInfo = des.generateKey();
            const encrypted = des.encryptData(testData, keyInfo.key, keyInfo.iv);
            const decrypted = des.decryptData(encrypted.encrypted, keyInfo.key, encrypted.iv);

            const totalTime = Date.now() - startTime;
            const success = Buffer.compare(testData, decrypted) === 0;

            spinner.succeed(`3DES Test ${success ? 'PASSED' : 'FAILED'}`);
            console.log(chalk.gray(`   Time: ${totalTime}ms, Data: ${testData.length} bytes`));

            results.push({ name: '3DES', status: success ? 'PASS' : 'FAIL', time: totalTime });
        } catch (error) {
            spinner.fail('3DES Test FAILED');
            console.log(chalk.red(`   Error: ${error.message}`));
            results.push({ name: '3DES', status: 'FAIL', error: error.message });
        }
        console.log('');
    }

    // Test ECC Forward Secrecy (ECDH - Elliptic Curve Diffie-Hellman)
    if (options.dh !== false) {
        console.log(chalk.bold.white('🔒 Testing ECC Forward Secrecy (ECDH)...'));
        const spinner = ora('Performing ECC key exchange...').start();

        try {
            const dh = new DHEncryptor();
            const startTime = Date.now();

            // Generate two ECC key pairs (simulating Alice and Bob)
            const aliceKeys = dh.generateKeyPair();
            const bobKeys = dh.generateKeyPair();

            // Compute shared secrets (should be the same)
            const aliceSecret = dh.computeSharedSecret(aliceKeys.privateKey, bobKeys.publicKey);
            const bobSecret = dh.computeSharedSecret(bobKeys.privateKey, aliceKeys.publicKey);

            const totalTime = Date.now() - startTime;
            const success = aliceSecret.encryptionKey === bobSecret.encryptionKey;

            spinner.succeed(`ECC Forward Secrecy Test ${success ? 'PASSED' : 'FAILED'}`);
            console.log(chalk.gray(`   Time: ${totalTime}ms, ECDH key agreement verified`));

            results.push({ name: 'ECC-FS (ECDH)', status: success ? 'PASS' : 'FAIL', time: totalTime });
        } catch (error) {
            spinner.fail('ECC Forward Secrecy Test FAILED');
            console.log(chalk.red(`   Error: ${error.message}`));
            results.push({ name: 'ECC-FS (ECDH)', status: 'FAIL', error: error.message });
        }
        console.log('');
    }

    // Summary
    console.log(chalk.gray('━'.repeat(60)));
    console.log('');
    console.log(chalk.bold.white('📋 Test Summary'));

    const passed = results.filter(r => r.status === 'PASS').length;
    const failed = results.filter(r => r.status === 'FAIL').length;

    for (const result of results) {
        const icon = result.status === 'PASS' ? chalk.green('✓') : chalk.red('✗');
        console.log(`   ${icon} ${result.name}: ${result.status}`);
    }

    console.log('');
    console.log(`   Total: ${passed} passed, ${failed} failed`);
    console.log('');

    return { passed, failed, results };
}

/**
 * Verify audit chain integrity
 */
export async function verifyAuditCommand(options, program) {
    const spinner = ora('Verifying audit chain...').start();

    try {
        const date = options.date || new Date().toISOString().split('T')[0];
        const result = await auditLogger.verifyAuditChain(date);

        spinner.stop();

        console.log('');
        console.log(chalk.bold.cyan('🔗 AUDIT CHAIN VERIFICATION'));
        console.log(chalk.gray('━'.repeat(60)));
        console.log(`📅 Date: ${chalk.yellow(date)}`);
        console.log(`📝 Entries: ${chalk.white(result.entries)}`);
        console.log('');

        if (result.valid) {
            console.log(chalk.green.bold('✅ Audit chain integrity verified'));
            console.log(chalk.gray('   All hash links are valid and unbroken.'));
        } else {
            console.log(chalk.red.bold('❌ Audit chain integrity compromised'));
            console.log(chalk.red(`   ${result.message}`));
            if (result.invalidEntry) {
                console.log(chalk.gray(`   Entry index: ${result.invalidEntry.index}`));
            }
        }

        console.log('');
    } catch (error) {
        spinner.fail('Verification failed');
        display.displayError(error);
    }
}

export default {
    status: statusCommand,
    monitor: monitorCommand,
    testCrypto: testCryptoCommand,
    verifyAudit: verifyAuditCommand
};
