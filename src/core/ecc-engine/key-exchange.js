/**
 * ECDH Key Exchange
 * Implements Elliptic Curve Diffie-Hellman for secure key sharing
 */

import elliptic from 'elliptic';
import crypto from 'crypto';

const { ec: EC } = elliptic;
const ec = new EC('secp256k1');

export class KeyExchange {
    constructor() {
        this.curve = 'secp256k1';
        this.sessions = new Map();
    }

    /**
     * Initialize a new key exchange session
     * @returns {Object} Session info with public key to share
     */
    initializeSession() {
        const sessionId = crypto.randomUUID();
        const keyPair = ec.genKeyPair();

        const session = {
            sessionId,
            keyPair,
            publicKey: keyPair.getPublic('hex'),
            privateKey: keyPair.getPrivate('hex'),
            status: 'initialized',
            createdAt: new Date().toISOString(),
            sharedSecret: null
        };

        this.sessions.set(sessionId, session);

        return {
            sessionId,
            publicKey: session.publicKey,
            curve: this.curve,
            status: 'initialized'
        };
    }

    /**
     * Complete key exchange by processing partner's public key
     * @param {string} sessionId - Session ID
     * @param {string} partnerPublicKeyHex - Partner's public key in hex
     * @returns {Object} Derived shared secret info
     */
    completeExchange(sessionId, partnerPublicKeyHex) {
        const session = this.sessions.get(sessionId);
        if (!session) {
            throw new Error(`Session ${sessionId} not found`);
        }

        // Import partner's public key
        const partnerPublicKey = ec.keyFromPublic(partnerPublicKeyHex, 'hex');

        // Validate partner's key
        if (!partnerPublicKey.validate().result) {
            throw new Error('Invalid partner public key');
        }

        // Derive shared secret
        const sharedPoint = session.keyPair.derive(partnerPublicKey.getPublic());
        const sharedSecret = sharedPoint.toArray();

        // Derive encryption keys from shared secret
        const derivedKeys = this.deriveEncryptionKeys(sharedSecret);

        // Update session
        session.sharedSecret = Buffer.from(sharedSecret).toString('hex');
        session.derivedKeys = derivedKeys;
        session.status = 'completed';
        session.completedAt = new Date().toISOString();
        session.partnerPublicKey = partnerPublicKeyHex;

        return {
            sessionId,
            status: 'completed',
            encryptionKey: derivedKeys.encryptionKey,
            macKey: derivedKeys.macKey,
            iv: derivedKeys.iv
        };
    }

    /**
     * Derive encryption keys from shared secret using HKDF
     */
    deriveEncryptionKeys(sharedSecret) {
        const secretBuffer = Buffer.from(sharedSecret);
        const salt = Buffer.alloc(32, 0);
        const info = Buffer.from('ecdh-key-derivation-v1');

        // HKDF Extract
        const prk = crypto.createHmac('sha256', salt)
            .update(secretBuffer)
            .digest();

        // HKDF Expand for encryption key (32 bytes)
        const encKeyInfo = Buffer.concat([info, Buffer.from('-encryption'), Buffer.from([1])]);
        const encryptionKey = crypto.createHmac('sha256', prk)
            .update(encKeyInfo)
            .digest()
            .toString('hex');

        // HKDF Expand for MAC key (32 bytes)
        const macKeyInfo = Buffer.concat([info, Buffer.from('-mac'), Buffer.from([2])]);
        const macKey = crypto.createHmac('sha256', prk)
            .update(macKeyInfo)
            .digest()
            .toString('hex');

        // HKDF Expand for IV (16 bytes)
        const ivInfo = Buffer.concat([info, Buffer.from('-iv'), Buffer.from([3])]);
        const iv = crypto.createHmac('sha256', prk)
            .update(ivInfo)
            .digest()
            .subarray(0, 16)
            .toString('hex');

        return { encryptionKey, macKey, iv };
    }

    /**
     * One-shot key exchange (ephemeral)
     * For one-time encryption without maintaining sessions
     */
    ephemeralExchange(partnerPublicKeyHex) {
        // Generate ephemeral key pair
        const ephemeralKeyPair = ec.genKeyPair();

        // Import partner's public key
        const partnerPublicKey = ec.keyFromPublic(partnerPublicKeyHex, 'hex');

        // Derive shared secret
        const sharedPoint = ephemeralKeyPair.derive(partnerPublicKey.getPublic());
        const sharedSecret = sharedPoint.toArray();

        // Derive keys
        const derivedKeys = this.deriveEncryptionKeys(sharedSecret);

        return {
            ephemeralPublicKey: ephemeralKeyPair.getPublic('hex'),
            ...derivedKeys,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Process received ephemeral exchange
     */
    processEphemeralExchange(ephemeralPublicKeyHex, privateKeyHex) {
        // Import own private key
        const ownKeyPair = ec.keyFromPrivate(privateKeyHex);

        // Import ephemeral public key
        const ephemeralPublicKey = ec.keyFromPublic(ephemeralPublicKeyHex, 'hex');

        // Derive shared secret
        const sharedPoint = ownKeyPair.derive(ephemeralPublicKey.getPublic());
        const sharedSecret = sharedPoint.toArray();

        // Derive keys
        const derivedKeys = this.deriveEncryptionKeys(sharedSecret);

        return {
            ...derivedKeys,
            verified: true,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Get session status
     */
    getSession(sessionId) {
        const session = this.sessions.get(sessionId);
        if (!session) {
            return null;
        }

        return {
            sessionId: session.sessionId,
            status: session.status,
            createdAt: session.createdAt,
            completedAt: session.completedAt,
            hasSharedSecret: !!session.sharedSecret
        };
    }

    /**
     * Close and clean up a session
     */
    closeSession(sessionId) {
        const session = this.sessions.get(sessionId);
        if (session) {
            // Securely clear sensitive data
            session.privateKey = null;
            session.sharedSecret = null;
            session.derivedKeys = null;
            session.keyPair = null;

            this.sessions.delete(sessionId);
            return true;
        }
        return false;
    }

    /**
     * List all active sessions
     */
    listSessions() {
        const sessions = [];
        for (const [sessionId, session] of this.sessions) {
            sessions.push({
                sessionId,
                status: session.status,
                createdAt: session.createdAt,
                completedAt: session.completedAt
            });
        }
        return sessions;
    }
}

export default KeyExchange;
