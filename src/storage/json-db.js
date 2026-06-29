import fs from 'fs';
import path from 'path';

const DB_FILE = path.join(process.cwd(), 'data', 'local-db.json');

// Ensure data directory exists
if (!fs.existsSync(path.dirname(DB_FILE))) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}

// Initialize DB with empty structure if not exists
if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ users: [], transfers: [], contactRequests: [] }, null, 2));
}

export class JsonDbManager {
    constructor() {
        this.dbPath = DB_FILE;
    }

    read() {
        try {
            if (!fs.existsSync(this.dbPath)) {
                return { users: [], transfers: [], contactRequests: [] };
            }
            const data = fs.readFileSync(this.dbPath, 'utf-8');
            return JSON.parse(data);
        } catch (error) {
            console.error('Error reading local DB:', error);
            return { users: [], transfers: [], contactRequests: [] };
        }
    }

    write(data) {
        try {
            fs.writeFileSync(this.dbPath, JSON.stringify(data, null, 2));
        } catch (error) {
            console.error('Error writing local DB:', error);
        }
    }

    // User methods
    async findUser(query) {
        const db = this.read();
        // Simple exact match for username
        if (query.username) {
            const user = db.users.find(u => u.username === query.username.toLowerCase());

            // If user not in DB but keys exist, create them (Migration for file-based keys)
            if (!user && query.username) {
                const keyPath = path.join(process.cwd(), 'keys', 'public', `${query.username.toLowerCase()}.pub`);
                if (fs.existsSync(keyPath)) {
                    const publicKey = fs.readFileSync(keyPath, 'utf-8');
                    const newUser = {
                        username: query.username.toLowerCase(),
                        publicKey: publicKey.trim(),
                        keyId: 'legacy-file-key',
                        createdAt: new Date(),
                        contacts: [],
                        blockedUsers: [],
                        online: false
                    };
                    db.users.push(newUser);
                    this.write(db);
                    return newUser;
                }
            }
            return user || null;
        }
        return null;
    }

    async saveUser(userData) {
        const db = this.read();
        const existingIndex = db.users.findIndex(u => u.username === userData.username);

        if (existingIndex >= 0) {
            db.users[existingIndex] = { ...db.users[existingIndex], ...userData };
        } else {
            db.users.push(userData);
        }
        this.write(db);
        return db.users.find(u => u.username === userData.username);
    }

    async updateUser(query, update) {
        const db = this.read();
        const index = db.users.findIndex(u => u.username === query.username);
        if (index === -1) return null;

        let user = db.users[index];

        // Handle $addToSet and $pull simple emulation
        if (update.$addToSet) {
            if (update.$addToSet.contacts) {
                const newContact = update.$addToSet.contacts;
                if (!user.contacts.some(c => c.username === newContact.username)) {
                    user.contacts.push(newContact);
                }
            }
        }

        if (update.$pull) {
            if (update.$pull.contacts) {
                const target = update.$pull.contacts.username;
                user.contacts = user.contacts.filter(c => c.username !== target);
            }
        }

        // Simple set
        if (update.online !== undefined) user.online = update.online;
        if (update.$set) Object.assign(user, update.$set);

        db.users[index] = user;
        this.write(db);
        return user;
    }

    async findAllUsers() {
        const db = this.read();
        return db.users;
    }

    // Contact Requests
    async findContactRequest(query) {
        const db = this.read();
        return db.contactRequests.find(r => {
            let match = true;
            if (query.from) match = match && r.from === query.from;
            if (query.to) match = match && r.to === query.to;
            if (query.status) match = match && r.status === query.status;
            if (query._id) match = match && r._id === query._id;
            return match;
        });
    }

    async findContactRequestById(id) {
        const db = this.read();
        return db.contactRequests.find(r => r._id === id);
    }

    async findContactRequests(query) {
        const db = this.read();
        return db.contactRequests.filter(r => {
            let match = true;
            if (query.from) match = match && r.from === query.from;
            if (query.to) match = match && r.to === query.to;
            if (query.status) match = match && r.status === query.status;
            return match;
        }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    async saveContactRequest(reqData) {
        const db = this.read();
        if (!reqData._id) {
            reqData._id = Date.now().toString();
            reqData.createdAt = new Date();
            db.contactRequests.push(reqData);
        } else {
            const index = db.contactRequests.findIndex(r => r._id === reqData._id);
            if (index !== -1) {
                db.contactRequests[index] = reqData;
            } else {
                db.contactRequests.push(reqData);
            }
        }
        this.write(db);
        return reqData;
    }

    async deleteContactRequests(query) {
        const db = this.read();
        db.contactRequests = db.contactRequests.filter(r => {
            // If ANY condition does NOT match, keep it (de Morgan's: remove if ALL match)
            // Wait, query is matches to DELETE.
            // We want to keep item if NOT matches.
            let match = true;
            // Handle $or
            if (query.$or) {
                match = query.$or.some(cond => {
                    return (cond.from && cond.from === r.from && cond.to && cond.to === r.to) ||
                        (cond.from === r.from && cond.to && cond.to === r.to);
                    // The query in code is: 
                    // { $or: [ {from: u, to: b}, {from: b, to: u} ], status: 'pending' }
                });
            } else {
                if (query.from && query.from !== r.from) match = false;
                if (query.to && query.to !== r.to) match = false;
            }

            if (query.status && query.status !== r.status) match = false;

            return !match; // Keep if not match
        });
        this.write(db);
    }

    // Transfers
    async saveTransfer(transferData) {
        const db = this.read();
        if (!transferData._id) {
            transferData._id = Date.now().toString(); // Simple ID
            transferData.createdAt = new Date();
            db.transfers.push(transferData);
        } else {
            const index = db.transfers.findIndex(t => t._id === transferData._id.toString());
            if (index !== -1) {
                db.transfers[index] = transferData;
            } else {
                db.transfers.push(transferData);
            }
        }
        this.write(db);
        return transferData;
    }

    async findTransfers(query) {
        const db = this.read();
        return db.transfers.filter(t => {
            let match = true;
            if (query.sender) match = match && t.sender === query.sender;
            if (query.recipient) match = match && t.recipient === query.recipient;
            return match;
        }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    async findTransferById(id) {
        const db = this.read();
        return db.transfers.find(t => t._id === id);
    }

    async updateTransferStatus(id, status) {
        const db = this.read();
        const t = db.transfers.find(t => t._id === id);
        if (t) {
            t.status = status;
            this.write(db);
        }
        return t;
    }
}

export const jsonDb = new JsonDbManager();
