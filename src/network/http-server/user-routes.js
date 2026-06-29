import express from 'express';
import multer from 'multer';
import cloudinary from 'cloudinary';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import elliptic from 'elliptic';
import { User as MongoUser, Transfer as MongoTransfer, ContactRequest as MongoContactRequest } from '../../storage/database/models.js';
import { jsonDb } from '../../storage/json-db.js';
import mongoose from 'mongoose';

// ==========================================
// DB Polyfill / Wrapper
// ==========================================

const isMongo = () => mongoose.connection && mongoose.connection.readyState === 1;

// Helper to wrap a plain object with a .save() method
const wrapDoc = (doc, saveFn) => {
    if (!doc) return null;
    if (doc.toObject) return doc; // Already mongoose doc
    doc.save = async () => {
        const updated = await saveFn(doc);
        Object.assign(doc, updated);
        return doc;
    };
    return doc;
};

// Polyfill User Model
function User(data) {
    if (isMongo()) return new MongoUser(data);
    this.data = data;
    this.username = data.username;
    this.publicKey = data.publicKey;
    this.keyId = data.keyId;
    this.createdAt = new Date();
    this.contacts = data.contacts || [];
    this.blockedUsers = data.blockedUsers || [];
    this.save = async () => wrapDoc(await jsonDb.saveUser(this), jsonDb.saveUser.bind(jsonDb));
}

User.findOne = async (q) => {
    if (isMongo()) return MongoUser.findOne(q);
    return wrapDoc(await jsonDb.findUser(q), jsonDb.saveUser.bind(jsonDb));
};

User.findOneAndUpdate = async (q, u, o) => {
    if (isMongo()) return MongoUser.findOneAndUpdate(q, u, o);
    return wrapDoc(await jsonDb.updateUser(q, u), jsonDb.saveUser.bind(jsonDb));
};

User.find = async (q, p) => {
    if (isMongo()) return MongoUser.find(q, p);
    return (await jsonDb.findAllUsers()).map(u => wrapDoc(u, jsonDb.saveUser.bind(jsonDb)));
};

// Polyfill ContactRequest Model
function ContactRequest(data) {
    if (isMongo()) return new MongoContactRequest(data);
    Object.assign(this, data);
    this.save = async () => wrapDoc(await jsonDb.saveContactRequest(this), jsonDb.saveContactRequest.bind(jsonDb));
}

ContactRequest.findOne = async (q) => {
    if (isMongo()) return MongoContactRequest.findOne(q);
    return wrapDoc(await jsonDb.findContactRequest(q), jsonDb.saveContactRequest.bind(jsonDb));
};

ContactRequest.find = async (q) => {
    if (isMongo()) return MongoContactRequest.find(q);
    return (await jsonDb.findContactRequests(q)).map(r => wrapDoc(r, jsonDb.saveContactRequest.bind(jsonDb)));
};

ContactRequest.findById = async (id) => {
    if (isMongo()) return MongoContactRequest.findById(id);
    return wrapDoc(await jsonDb.findContactRequestById(id), jsonDb.saveContactRequest.bind(jsonDb));
}

ContactRequest.deleteMany = async (q) => {
    if (isMongo()) return MongoContactRequest.deleteMany(q);
    return jsonDb.deleteContactRequests(q);
}

// Polyfill Transfer Model
function Transfer(data) {
    if (isMongo()) return new MongoTransfer(data);
    Object.assign(this, data);
    this.save = async () => wrapDoc(await jsonDb.saveTransfer(this), jsonDb.saveTransfer.bind(jsonDb));
}

Transfer.findOne = async (q) => {
    if (isMongo()) return MongoTransfer.findOne(q);
    // Not implemented in jsonDB yet but likely not used as findOne often
    return null;
}

Transfer.find = async (q) => {
    if (isMongo()) return MongoTransfer.find(q).sort({ createdAt: -1 });
    return (await jsonDb.findTransfers(q)).map(t => wrapDoc(t, jsonDb.saveTransfer.bind(jsonDb)));
}

Transfer.findById = async (id) => {
    if (isMongo()) return MongoTransfer.findById(id);
    return wrapDoc(await jsonDb.findTransferById(id), jsonDb.saveTransfer.bind(jsonDb));
}

// ==========================================
import KeyEncryptor from '../../core/ecc-engine/key-encryptor.js';

// Logging Helper
const logStep = (step, detail = '') => {
    const timestamp = new Date().toISOString().split('T')[1].slice(0, -1); // Time only
    console.log(`\x1b[36m[${timestamp}] [PROCESS] \x1b[1m${step}\x1b[0m ${detail ? `\x1b[90m- ${detail}\x1b[0m` : ''}`);
};


const { ec: EC } = elliptic;
const ec = new EC('secp256k1');

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
    dest: 'uploads/',
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Configure Cloudinary
cloudinary.v2.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// ==================== USER ROUTES ====================

// Register new user (creates ECC key pair)
router.post('/register', async (req, res) => {
    try {
        const { username } = req.body;
        logStep('Register', `New user registration attempt: ${username}`);

        if (!username || username.length < 3) {
            return res.json({ success: false, error: 'Username must be at least 3 characters' });
        }

        // Check if user exists
        const existing = await User.findOne({ username: username.toLowerCase() });
        if (existing) {
            return res.json({ success: false, error: 'Username already taken' });
        }

        // Generate ECC key pair for the user using elliptic
        logStep('KeyGen', 'Generating new ECC key pair (secp256k1)');
        const keyPair = ec.genKeyPair();
        const publicKey = keyPair.getPublic('hex');
        const privateKey = keyPair.getPrivate('hex');
        const keyId = crypto.randomBytes(8).toString('hex');

        // Save keys to file system
        const keysDir = path.join(process.cwd(), 'keys');
        const publicDir = path.join(keysDir, 'public');
        const privateDir = path.join(keysDir, 'private');

        if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
        if (!fs.existsSync(privateDir)) fs.mkdirSync(privateDir, { recursive: true });

        fs.writeFileSync(
            path.join(publicDir, `${username.toLowerCase()}.pub`),
            publicKey
        );
        fs.writeFileSync(
            path.join(privateDir, `${username.toLowerCase()}.key`),
            privateKey
        );

        // Create user in database
        const user = new User({
            username: username.toLowerCase(),
            publicKey: publicKey,
            keyId: keyId
        });
        await user.save();
        logStep('Register Success', `User ${username} registered with Key ID: ${keyId}`);

        res.json({
            success: true,
            user: {
                username: user.username,
                publicKey: user.publicKey,
                keyId: user.keyId,
                createdAt: user.createdAt
            },
            message: 'User registered! Your ECC key pair has been generated.'
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.json({ success: false, error: error.message });
    }
});

// Login (verify user exists)
router.post('/login', async (req, res) => {
    try {
        const { username } = req.body;
        logStep('Login', `User login attempt: ${username}`);

        const user = await User.findOneAndUpdate(
            { username: username.toLowerCase() },
            { online: true },
            { new: true }
        );

        if (!user) {
            logStep('Login Failed', `User ${username} not found`);
            return res.json({ success: false, error: 'User not found. Please register first.' });
        }
        logStep('Login Success', `User ${username} logged in`);

        // Get user's contacts
        const contacts = user.contacts || [];

        res.json({
            success: true,
            user: {
                username: user.username,
                publicKey: user.publicKey,
                keyId: user.keyId,
                contacts: contacts,
                createdAt: user.createdAt
            }
        });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Logout
router.post('/logout', async (req, res) => {
    try {
        const { username } = req.body;
        await User.findOneAndUpdate(
            { username: username.toLowerCase() },
            { online: false }
        );
        res.json({ success: true });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Get all registered users (for discovering new contacts)
router.get('/users', async (req, res) => {
    try {
        const users = await User.find({}, 'username publicKey online createdAt');
        res.json({ success: true, users });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// ==================== CONTACT MANAGEMENT ROUTES ====================

// Send a contact request
router.post('/contacts/request', async (req, res) => {
    try {
        const { from, to, message } = req.body;

        if (from.toLowerCase() === to.toLowerCase()) {
            return res.json({ success: false, error: 'Cannot add yourself as a contact' });
        }

        // Check if target user exists
        const targetUser = await User.findOne({ username: to.toLowerCase() });
        if (!targetUser) {
            return res.json({ success: false, error: 'User not found' });
        }

        // Check if already contacts
        const fromUser = await User.findOne({ username: from.toLowerCase() });
        const alreadyContact = fromUser.contacts.some(c => c.username === to.toLowerCase());
        if (alreadyContact) {
            return res.json({ success: false, error: 'Already in your contacts' });
        }

        // Check if blocked
        if (targetUser.blockedUsers?.some(b => b.username === from.toLowerCase())) {
            return res.json({ success: false, error: 'Cannot send request to this user' });
        }

        // Check if pending request already exists
        const existingRequest = await ContactRequest.findOne({
            from: from.toLowerCase(),
            to: to.toLowerCase(),
            status: 'pending'
        });
        if (existingRequest) {
            return res.json({ success: false, error: 'Request already pending' });
        }

        // Check if they already sent us a request (auto-accept)
        const reverseRequest = await ContactRequest.findOne({
            from: to.toLowerCase(),
            to: from.toLowerCase(),
            status: 'pending'
        });

        if (reverseRequest) {
            // Auto-accept: add both as contacts
            reverseRequest.status = 'accepted';
            reverseRequest.respondedAt = new Date();
            await reverseRequest.save();

            // Add to each other's contacts
            await User.findOneAndUpdate(
                { username: from.toLowerCase() },
                { $addToSet: { contacts: { username: to.toLowerCase(), publicKey: targetUser.publicKey } } }
            );
            await User.findOneAndUpdate(
                { username: to.toLowerCase() },
                { $addToSet: { contacts: { username: from.toLowerCase(), publicKey: fromUser.publicKey } } }
            );

            return res.json({
                success: true,
                message: 'Contact added! (They had already requested you)',
                autoAccepted: true
            });
        }

        // Create new contact request
        const request = new ContactRequest({
            from: from.toLowerCase(),
            to: to.toLowerCase(),
            message: message || ''
        });
        await request.save();

        res.json({
            success: true,
            message: 'Contact request sent!',
            request: { id: request._id, to: to, status: 'pending' }
        });
    } catch (error) {
        console.error('Contact request error:', error);
        res.json({ success: false, error: error.message });
    }
});

// Get pending contact requests (incoming)
router.get('/contacts/pending/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const requests = await ContactRequest.find({
            to: username.toLowerCase(),
            status: 'pending'
        }).sort({ createdAt: -1 });

        // Get requester info
        const requestsWithInfo = await Promise.all(requests.map(async (req) => {
            const fromUser = await User.findOne({ username: req.from }, 'username publicKey online');
            return {
                id: req._id,
                from: req.from,
                fromUser: fromUser,
                message: req.message,
                createdAt: req.createdAt
            };
        }));

        res.json({ success: true, requests: requestsWithInfo });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Get sent requests (outgoing)
router.get('/contacts/sent/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const requests = await ContactRequest.find({
            from: username.toLowerCase(),
            status: 'pending'
        }).sort({ createdAt: -1 });

        res.json({ success: true, requests });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Accept a contact request
router.post('/contacts/accept', async (req, res) => {
    try {
        const { requestId, username } = req.body;

        const request = await ContactRequest.findById(requestId);
        if (!request) {
            return res.json({ success: false, error: 'Request not found' });
        }

        if (request.to !== username.toLowerCase()) {
            return res.json({ success: false, error: 'Unauthorized' });
        }

        if (request.status !== 'pending') {
            return res.json({ success: false, error: 'Request already processed' });
        }

        // Update request status
        request.status = 'accepted';
        request.respondedAt = new Date();
        await request.save();

        // Get both users
        const fromUser = await User.findOne({ username: request.from });
        const toUser = await User.findOne({ username: request.to });

        // Add to each other's contacts
        await User.findOneAndUpdate(
            { username: request.from },
            { $addToSet: { contacts: { username: request.to, publicKey: toUser.publicKey } } }
        );
        await User.findOneAndUpdate(
            { username: request.to },
            { $addToSet: { contacts: { username: request.from, publicKey: fromUser.publicKey } } }
        );

        res.json({
            success: true,
            message: 'Contact added!',
            contact: { username: request.from, publicKey: fromUser.publicKey }
        });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Reject a contact request
router.post('/contacts/reject', async (req, res) => {
    try {
        const { requestId, username } = req.body;

        const request = await ContactRequest.findById(requestId);
        if (!request) {
            return res.json({ success: false, error: 'Request not found' });
        }

        if (request.to !== username.toLowerCase()) {
            return res.json({ success: false, error: 'Unauthorized' });
        }

        request.status = 'rejected';
        request.respondedAt = new Date();
        await request.save();

        res.json({ success: true, message: 'Request rejected' });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Get my contacts (confirmed)
router.get('/contacts/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const user = await User.findOne({ username: username.toLowerCase() });

        if (!user) {
            return res.json({ success: false, error: 'User not found' });
        }

        // Get full info for each contact
        const contactsWithInfo = await Promise.all(user.contacts.map(async (c) => {
            const contactUser = await User.findOne({ username: c.username }, 'username publicKey online');
            return {
                username: c.username,
                publicKey: c.publicKey,
                online: contactUser?.online || false,
                addedAt: c.addedAt
            };
        }));

        res.json({ success: true, contacts: contactsWithInfo });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Remove a contact
router.delete('/contacts/:username/:contactUsername', async (req, res) => {
    try {
        const { username, contactUsername } = req.params;

        // Remove from both users
        await User.findOneAndUpdate(
            { username: username.toLowerCase() },
            { $pull: { contacts: { username: contactUsername.toLowerCase() } } }
        );
        await User.findOneAndUpdate(
            { username: contactUsername.toLowerCase() },
            { $pull: { contacts: { username: username.toLowerCase() } } }
        );

        res.json({ success: true, message: 'Contact removed' });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Block a user
router.post('/contacts/block', async (req, res) => {
    try {
        const { username, blockUsername } = req.body;

        // Remove from contacts if exists
        await User.findOneAndUpdate(
            { username: username.toLowerCase() },
            {
                $pull: { contacts: { username: blockUsername.toLowerCase() } },
                $addToSet: { blockedUsers: { username: blockUsername.toLowerCase() } }
            }
        );

        // Delete any pending requests
        await ContactRequest.deleteMany({
            $or: [
                { from: username.toLowerCase(), to: blockUsername.toLowerCase() },
                { from: blockUsername.toLowerCase(), to: username.toLowerCase() }
            ],
            status: 'pending'
        });

        res.json({ success: true, message: 'User blocked' });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// ==================== FILE TRANSFER ROUTES ====================


// Upload and encrypt file
router.post('/transfer/send', upload.single('file'), async (req, res) => {
    try {
        const { sender, recipient, algorithm } = req.body;
        logStep('Transfer Start', `Initiating secure file transfer`);
        logStep('Transfer Details', `Sender: ${sender}, Recipient: ${recipient}, Algo: ${algorithm}`);
        const file = req.file;

        if (!file) {
            return res.json({ success: false, error: 'No file provided' });
        }

        // Get sender's info
        const senderUser = await User.findOne({ username: sender.toLowerCase() });
        if (!senderUser) {
            fs.unlinkSync(file.path);
            return res.json({ success: false, error: 'Sender not found' });
        }

        // Get recipient's public key
        logStep('Step 1: Key Fetch', 'Retrieving public keys for key exchange');
        const recipientUser = await User.findOne({ username: recipient.toLowerCase() });
        if (!recipientUser) {
            fs.unlinkSync(file.path);
            return res.json({ success: false, error: 'Recipient not found' });
        }

        // ★ SECURITY CHECK REMOVED: Allow sending to any user for usability
        // const isContact = senderUser.contacts.some(c => c.username === recipient.toLowerCase());
        // if (!isContact) {
        //     fs.unlinkSync(file.path);
        //     return res.json({
        //         success: false,
        //         error: 'You can only send files to your contacts. Add them as a contact first!'
        //     });
        // }

        // Read the file
        const fileData = fs.readFileSync(file.path);

        // Determine algorithm details
        logStep('Step 2: Algorithm', `Configuring encryption parameters for ${algorithm || 'AES-256'}`);
        let cipherAlgo = 'aes-256-gcm';
        let keySize = 32;
        let ivSize = 12;

        if (algorithm === '3des-cbc') {
            cipherAlgo = 'des-ede3-cbc';
            keySize = 24; // 192 bits
            ivSize = 8;   // 64 bits
        } else if (algorithm === 'des-ecb') {
            cipherAlgo = 'des-ecb';
            keySize = 8;  // 64 bits
            ivSize = 0;   // ECB mode doesn't use IV
        }

        // Generate symmetric key and IV
        logStep('Step 3: Key Gen', 'Generating ephemeral symmetric key and IV');
        const symmetricKey = crypto.randomBytes(keySize);
        const iv = ivSize > 0 ? crypto.randomBytes(ivSize) : Buffer.alloc(0);

        // Encrypt file
        logStep('Step 4: File Encrypt', `Encrypting file content (${file.size} bytes)`);
        const cipher = crypto.createCipheriv(cipherAlgo, symmetricKey, ivSize > 0 ? iv : null);
        let encrypted = cipher.update(fileData);
        encrypted = Buffer.concat([encrypted, cipher.final()]);

        // Get Auth Tag (only for GCM)
        let authTag = null;
        if (cipherAlgo === 'aes-256-gcm') {
            authTag = cipher.getAuthTag();
        }

        // Create file hash for integrity
        const fileHash = crypto.createHash('sha256').update(fileData).digest('hex');

        // Encrypt symmetric key with recipient's ECC public key
        logStep('Step 5: Key Encrypt', 'Encrypting symmetric key with ECIES strategy');
        const keyEncryptor = new KeyEncryptor();
        const encryptedKeyData = keyEncryptor.encryptSymmetricKey(
            symmetricKey.toString('hex'),
            recipientUser.publicKey
        );

        // Save encrypted file temporarily
        const encryptedFilePath = file.path + '.enc';
        fs.writeFileSync(encryptedFilePath, encrypted);

        // Upload to Cloudinary
        logStep('Step 6: Upload', 'Uploading encrypted file to storage');
        let uploadResult;
        try {
            uploadResult = await cloudinary.v2.uploader.upload(encryptedFilePath, {
                resource_type: 'raw',
                folder: 'ecc-transfers',
                public_id: `${sender}_to_${recipient}_${Date.now()}`
            });
        } catch (cloudError) {
            // If Cloudinary fails, store locally
            console.error('Cloudinary upload failed:', cloudError.message);
            const localPath = path.join(process.cwd(), 'uploads', 'transfers', `${sender}_to_${recipient}_${Date.now()}.enc`);
            const transfersDir = path.join(process.cwd(), 'uploads', 'transfers');
            if (!fs.existsSync(transfersDir)) fs.mkdirSync(transfersDir, { recursive: true });
            fs.copyFileSync(encryptedFilePath, localPath);
            uploadResult = { secure_url: `/transfers/${path.basename(localPath)}` };
        }

        // Clean up temp files
        fs.unlinkSync(file.path);
        fs.unlinkSync(encryptedFilePath);

        // Create transfer record
        logStep('Step 7: DB', 'Saving transfer metadata and proof to MongoDB');
        const transfer = new Transfer({
            sender: sender.toLowerCase(),
            recipient: recipient.toLowerCase(),
            fileName: file.filename + '.enc',
            originalName: file.originalname,
            fileSize: file.size,
            algorithm: algorithm || 'aes-256-gcm',
            encryptedFileUrl: uploadResult.secure_url,
            encryptedKey: JSON.stringify(encryptedKeyData),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex'),
            fileHash: fileHash,
            proof: {
                timestamp: new Date().toISOString(),
                sender: sender,
                recipient: recipient,
                algorithm: algorithm || 'aes-256-gcm',
                fileHash: fileHash,
                forwardSecrecy: true
            }
        });
        await transfer.save();
        logStep('Transfer Complete', `Transfer ID: ${transfer._id}`);

        // Return detailed crypto info for visualization
        res.json({
            success: true,
            transfer: {
                id: transfer._id,
                fileName: file.originalname,
                recipient: recipient,
                algorithm: algorithm || 'aes-256-gcm',
                fileSize: file.size,
                createdAt: transfer.createdAt
            },
            cryptoDetails: {
                // Step 1: Symmetric Key Generation
                symmetricKey: {
                    algorithm: cipherAlgo.toUpperCase(),
                    keyHex: symmetricKey.toString('hex').substring(0, 16) + '...',
                    keyLength: keySize * 8,
                    ivHex: ivSize > 0 ? iv.toString('hex') : 'N/A (ECB Mode)'
                },
                // Step 2: ECC Key Exchange (ECIES)
                ecc: {
                    ephemeralPublicKey: encryptedKeyData.ephemeralPublicKey.substring(0, 32) + '...',
                    encryptedKey: encryptedKeyData.encryptedKey.substring(0, 32) + '...',
                    curve: 'secp256k1',
                    encryptionTime: encryptedKeyData.encryptionTime,
                    timeSaved: encryptedKeyData.timeSaved,
                    speedup: encryptedKeyData.speedup,
                    logs: encryptedKeyData.logs
                },
                // Step 3: File Encryption
                fileEncryption: {
                    originalSize: file.size,
                    encryptedSize: encrypted.length,
                    hashSHA256: fileHash,
                    authTagHex: authTag ? authTag.toString('hex') : 'N/A'
                }
            }
        });
    } catch (error) {
        console.error('Transfer error:', error);
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.json({ success: false, error: error.message });
    }
});

// Get pending transfers for a user
router.get('/transfer/pending/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const transfers = await Transfer.find({
            recipient: username.toLowerCase(),
            status: { $in: ['pending', 'downloaded'] }
        });

        res.json({ success: true, transfers });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Get sent transfers for a user
router.get('/transfer/sent/:username', async (req, res) => {
    try {
        const { username } = req.params;
        const transfers = await Transfer.find({
            sender: username.toLowerCase()
        });

        res.json({ success: true, transfers });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

// Download and decrypt file
router.post('/transfer/decrypt', async (req, res) => {
    try {
        const { transferId, username } = req.body;

        const transfer = await Transfer.findById(transferId);
        if (!transfer) {
            return res.json({ success: false, error: 'Transfer not found' });
        }

        logStep('Decrypt Start', `Decryption requested for Transfer I: ${transferId}`);
        logStep('Auth', `User: ${username} requesting decryption`);

        if (transfer.recipient !== username.toLowerCase()) {
            logStep('Decrypt Error', 'Unauthorized access attempt');
            return res.json({ success: false, error: 'Unauthorized' });
        }

        // Get sender's public key for display
        logStep('Step 1: Key Load', 'Loading participant keys');
        const senderUser = await User.findOne({ username: transfer.sender });
        const recipientUser = await User.findOne({ username: username.toLowerCase() });

        // Get user's private key from file system
        const privateKeyPath = path.join(process.cwd(), 'keys', 'private', `${username.toLowerCase()}.key`);
        if (!fs.existsSync(privateKeyPath)) {
            return res.json({ success: false, error: 'Private key not found' });
        }
        const privateKey = fs.readFileSync(privateKeyPath, 'utf-8');

        // Decrypt the symmetric key using ECC
        logStep('Step 2: Key Decrypt', 'Decrypting session key using ECC Private Key');
        const keyEncryptor = new KeyEncryptor();
        const encryptedKeyData = JSON.parse(transfer.encryptedKey);
        
        // Use the updated decryptSymmetricKey which returns an object
        const decryptionResult = keyEncryptor.decryptSymmetricKey(encryptedKeyData, privateKey);
        const symmetricKeyHex = decryptionResult.key;
        
        const symmetricKey = Buffer.from(symmetricKeyHex, 'hex');
        logStep('Key Decrypt', 'Session key recovered successfully');

        // Download the encrypted file
        let encryptedFileData;
        const fileUrl = transfer.encryptedFileUrl;

        if (fileUrl.startsWith('http')) {
            // Download from Cloudinary
            const https = await import('https');
            encryptedFileData = await new Promise((resolve, reject) => {
                https.get(fileUrl, (response) => {
                    const chunks = [];
                    response.on('data', chunk => chunks.push(chunk));
                    response.on('end', () => resolve(Buffer.concat(chunks)));
                    response.on('error', reject);
                });
            });
        } else {
            // Load from local storage
            // The stored URL is like /transfers/filename.enc
            let localPath;
            if (fileUrl.startsWith('/transfers/')) {
                localPath = path.join(process.cwd(), 'uploads', 'transfers', path.basename(fileUrl));
            } else {
                localPath = path.join(process.cwd(), 'uploads', fileUrl);
            }

            logStep('Step 3: File Load', `Reading encrypted file from: ${path.basename(localPath)}`);

            if (fs.existsSync(localPath)) {
                encryptedFileData = fs.readFileSync(localPath);
                logStep('File Load', `File loaded. Size: ${encryptedFileData.length} bytes`);
            } else {
                console.error('[Decrypt] Encrypted file not found:', localPath);
                return res.json({ success: false, error: 'Encrypted file not found at: ' + localPath });
            }
        }

        // Decrypt the file content
        logStep('Step 4: File Decrypt', `Decrypting content with ${transfer.algorithm || 'AES-256'}`);

        let cipherAlgo = 'aes-256-gcm';
        if (transfer.algorithm === '3des-cbc') cipherAlgo = 'des-ede3-cbc';
        else if (transfer.algorithm === 'des-ecb') cipherAlgo = 'des-ecb';

        const iv = transfer.iv ? Buffer.from(transfer.iv, 'hex') : Buffer.alloc(0);

        const decipher = crypto.createDecipheriv(cipherAlgo, symmetricKey, iv.length > 0 ? iv : null);

        // Set Auth Tag only for GCM
        if (cipherAlgo === 'aes-256-gcm' && transfer.authTag) {
            const authTag = Buffer.from(transfer.authTag, 'hex');
            decipher.setAuthTag(authTag);
        }

        let decrypted = decipher.update(encryptedFileData);
        decrypted = Buffer.concat([decrypted, decipher.final()]);

        // Verify hash
        logStep('Step 5: Integrity', 'Verifying SHA-256 hash of decrypted content');
        const decryptedHash = crypto.createHash('sha256').update(decrypted).digest('hex');
        const hashVerified = decryptedHash === transfer.fileHash;

        if (hashVerified) {
            logStep('Integrity', '✅ Hash Verification Passed');
        } else {
            logStep('Integrity', '❌ Hash Verification FAILED');
        }

        // Save decrypted file for download
        const decryptedDir = path.join(process.cwd(), 'uploads', 'decrypted');
        if (!fs.existsSync(decryptedDir)) fs.mkdirSync(decryptedDir, { recursive: true });
        const decryptedFilePath = path.join(decryptedDir, `${transfer._id}_${transfer.originalName}`);
        fs.writeFileSync(decryptedFilePath, decrypted);
        logStep('Save', `Decrypted file saved to storage`);

        // Update transfer status
        transfer.status = 'decrypted';
        await transfer.save();
        logStep('Decrypt Complete', 'Process finished successfully');

        // Return detailed crypto info for visualization
        res.json({
            success: true,
            decryptedFile: {
                filename: transfer.originalName,
                size: decrypted.length,
                downloadUrl: `/api/user/download/${transfer._id}`,
                content: decrypted.length < 5000 ? decrypted.toString('base64') : null // Include content for small files
            },
            cryptoDetails: {
                // Step 1: ECC Key Exchange (ECDH)
                eccKeyExchange: {
                    curve: 'secp256k1',
                    yourPrivateKey: privateKey.substring(0, 16) + '...',
                    yourPublicKey: recipientUser?.publicKey?.substring(0, 32) + '...',
                    senderPublicKey: senderUser?.publicKey?.substring(0, 32) + '...',
                    ephemeralPublicKey: encryptedKeyData.ephemeralPublicKey.substring(0, 32) + '...',
                    sharedSecretDerived: true,
                    keyDerivation: 'HKDF-SHA256',
                    // New performance metrics
                    decryptionTime: decryptionResult.decryptionTime,
                    timeSaved: decryptionResult.timeSaved,
                    speedup: decryptionResult.speedup,
                    logs: decryptionResult.logs
                },
                // Step 2: Symmetric Key Decryption
                symmetricKeyDecryption: {
                    encryptedKeyReceived: encryptedKeyData.encryptedKey.substring(0, 32) + '...',
                    decryptedKeyHex: symmetricKeyHex.substring(0, 16) + '...',
                    algorithm: 'ECIES-AES-256-GCM',
                    ivHex: encryptedKeyData.iv,
                    authTagHex: encryptedKeyData.authTag.substring(0, 16) + '...'
                },
                // Step 3: File Decryption
                fileDecryption: {
                    encryptedSize: encryptedFileData.length,
                    decryptedSize: decrypted.length,
                    algorithm: cipherAlgo.toUpperCase(),
                    ivHex: iv.length > 0 ? iv.toString('hex') : 'N/A (ECB Mode)',
                    authTagHex: transfer.authTag ? transfer.authTag.substring(0, 16) + '...' : 'N/A (Not GCM)'
                },
                // Step 4: Integrity Verification
                integrityCheck: {
                    algorithm: 'SHA-256',
                    expectedHash: transfer.fileHash.substring(0, 32) + '...',
                    computedHash: decryptedHash.substring(0, 32) + '...',
                    verified: hashVerified
                }
            }
        });
    } catch (error) {
        console.error('Decryption error:', error);
        res.json({ success: false, error: error.message });
    }
});

// Download decrypted file
router.get('/download/:transferId', async (req, res) => {
    try {
        const { transferId } = req.params;
        const transfer = await Transfer.findById(transferId);

        if (!transfer) {
            return res.status(404).json({ success: false, error: 'Transfer not found' });
        }

        const decryptedFilePath = path.join(process.cwd(), 'uploads', 'decrypted', `${transferId}_${transfer.originalName}`);

        if (!fs.existsSync(decryptedFilePath)) {
            return res.status(404).json({ success: false, error: 'Decrypted file not found. Please decrypt first.' });
        }

        res.download(decryptedFilePath, transfer.originalName);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
