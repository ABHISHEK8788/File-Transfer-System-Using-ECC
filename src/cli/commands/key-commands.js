/**
 * Key Commands
 * CLI commands for ECC key management
 */

import { KeyGenerator } from '../../core/ecc-engine/index.js';
import { StatusDisplay } from '../../core/crypto-visualizer/index.js';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import fs from 'fs/promises';
import path from 'path';

const display = new StatusDisplay();

/**
 * Generate ECC key pair
 */
export async function keygenCommand(options, program) {
    const spinner = ora();

    try {
        let name = options.name;
        let passphrase = options.passphrase;
        const keyPath = options.keyPath || './keys';

        // Interactive mode if name not provided
        if (!name) {
            const answers = await inquirer.prompt([
                {
                    type: 'input',
                    name: 'name',
                    message: 'Enter a name for this key:',
                    validate: (input) => input.length > 0 || 'Name is required'
                },
                {
                    type: 'password',
                    name: 'passphrase',
                    message: 'Enter passphrase to protect private key (optional):',
                    mask: '*'
                },
                {
                    type: 'password',
                    name: 'confirmPassphrase',
                    message: 'Confirm passphrase:',
                    mask: '*',
                    when: (answers) => answers.passphrase,
                    validate: (input, answers) =>
                        input === answers.passphrase || 'Passphrases do not match'
                }
            ]);

            name = answers.name;
            passphrase = answers.passphrase;
        }

        spinner.start('Generating ECC key pair...');

        const keyGenerator = new KeyGenerator(keyPath);
        const result = await keyGenerator.generateKeyPair(name, passphrase);

        spinner.succeed('ECC key pair generated!');

        if (options.visualize !== false) {
            console.log('');
            console.log(chalk.bold.cyan('🔐 ECC KEY GENERATION'));
            console.log(chalk.gray('├─') + ` Curve: ${chalk.green('secp256k1')}`);
            console.log(chalk.gray('├─') + ` Private Key: ${chalk.yellow('●'.repeat(16))} ${passphrase ? chalk.green('(encrypted)') : chalk.yellow('(unencrypted)')}`);
            console.log(chalk.gray('└─') + ` Public Key: ${chalk.cyan(result.publicKey.substring(0, 20))}...`);
            console.log('');
            console.log(chalk.green('✅ Keys saved to:'));
            console.log(chalk.gray('   Private:') + ` ${result.privateKeyPath}`);
            console.log(chalk.gray('   Public:') + ` ${result.publicKeyPath}`);
            console.log('');
        }

        return result;
    } catch (error) {
        spinner.fail('Key generation failed');
        display.displayError(error);
        throw error;
    }
}

/**
 * Show key information
 */
export async function keyinfoCommand(options, program) {
    try {
        const keyPath = options.keyPath || './keys';
        const keyGenerator = new KeyGenerator(keyPath);

        if (options.name) {
            // Show specific key
            const publicKey = await keyGenerator.loadPublicKey(options.name);
            display.displayKeyInfo(publicKey);

            if (options.showPubkey) {
                console.log(chalk.bold.white('Full Public Key:'));
                console.log(chalk.gray(publicKey.publicKey));
                console.log('');
            }
        } else {
            // List all keys
            const keys = await keyGenerator.listKeys();

            if (keys.length === 0) {
                console.log(chalk.yellow('No keys found. Generate keys with: ecc-ft keygen'));
                return;
            }

            console.log('');
            console.log(chalk.bold.cyan('🔑 Available Keys'));
            console.log(chalk.gray('━'.repeat(60)));

            for (const key of keys) {
                console.log('');
                console.log(`  ${chalk.bold(key.name)}`);
                console.log(`    ${chalk.gray('ID:')} ${key.keyId}`);
                console.log(`    ${chalk.gray('Curve:')} ${key.curve}`);
                console.log(`    ${chalk.gray('Created:')} ${key.createdAt}`);
                console.log(`    ${chalk.gray('Public:')} ${key.publicKey.substring(0, 30)}...`);
            }

            console.log('');
            console.log(chalk.gray('━'.repeat(60)));
            console.log(`Total: ${chalk.bold(keys.length)} key(s)`);
            console.log('');
        }
    } catch (error) {
        display.displayError(error);
        throw error;
    }
}

/**
 * Export public key
 */
export async function exportKeyCommand(options, program) {
    try {
        const keyPath = options.keyPath || './keys';
        const keyGenerator = new KeyGenerator(keyPath);

        if (!options.name) {
            console.log(chalk.red('Please specify key name with --name'));
            return;
        }

        const publicKey = await keyGenerator.loadPublicKey(options.name);

        const outputPath = options.output || `${options.name}.pub.pem`;

        const pemContent = `-----BEGIN ECC PUBLIC KEY-----
Name: ${publicKey.name}
Curve: ${publicKey.curve}
KeyId: ${publicKey.keyId}
Created: ${publicKey.createdAt}

${publicKey.publicKey}
-----END ECC PUBLIC KEY-----
`;

        await fs.writeFile(outputPath, pemContent);

        console.log(chalk.green(`✅ Public key exported to: ${outputPath}`));
    } catch (error) {
        display.displayError(error);
        throw error;
    }
}

/**
 * Import public key
 */
export async function importKeyCommand(keyFile, options, program) {
    try {
        const keyPath = options.keyPath || './keys';

        const content = await fs.readFile(keyFile, 'utf8');

        // Parse PEM format
        const nameMatch = content.match(/Name: (.+)/);
        const keyIdMatch = content.match(/KeyId: (.+)/);
        const publicKeyMatch = content.match(/\n([0-9a-f]{66,})\n/i);

        if (!publicKeyMatch) {
            throw new Error('Invalid public key file format');
        }

        const name = options.name || nameMatch?.[1] || path.basename(keyFile, '.pub.pem');
        const keyId = keyIdMatch?.[1] || crypto.randomUUID();
        const publicKey = publicKeyMatch[1].trim();

        const publicPath = path.join(keyPath, 'public');
        await fs.mkdir(publicPath, { recursive: true });

        await fs.writeFile(
            path.join(publicPath, `${name}.pub`),
            JSON.stringify({
                keyId,
                name,
                curve: 'secp256k1',
                publicKey,
                imported: true,
                importedFrom: keyFile,
                createdAt: new Date().toISOString()
            }, null, 2)
        );

        console.log(chalk.green(`✅ Public key imported as: ${name}`));
    } catch (error) {
        display.displayError(error);
        throw error;
    }
}

export default {
    keygen: keygenCommand,
    keyinfo: keyinfoCommand,
    exportKey: exportKeyCommand,
    importKey: importKeyCommand
};
