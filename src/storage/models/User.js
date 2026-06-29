/**
 * User Model
 * MongoDB schema for user accounts
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        index: true
    },

    password: {
        type: String,
        required: true,
        select: false
    },

    name: {
        type: String,
        required: true,
        trim: true
    },

    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },

    // Key associations
    defaultKeyId: String,

    keys: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Key'
    }],

    // Settings
    settings: {
        defaultAlgorithm: {
            type: String,
            default: 'aes-256'
        },
        autoDecrypt: {
            type: Boolean,
            default: false
        },
        notificationsEnabled: {
            type: Boolean,
            default: true
        }
    },

    // Stats
    stats: {
        filesEncrypted: { type: Number, default: 0 },
        filesDecrypted: { type: Number, default: 0 },
        keysGenerated: { type: Number, default: 0 },
        totalBytesEncrypted: { type: Number, default: 0 }
    },

    // Security
    lastLogin: Date,
    loginAttempts: { type: Number, default: 0 },
    lockUntil: Date,

    // Email verification
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationToken: String,
    emailVerificationExpires: Date,

    // Password reset
    passwordResetToken: String,
    passwordResetExpires: Date,

    // Active sessions
    sessions: [{
        token: String,
        device: String,
        ip: String,
        createdAt: { type: Date, default: Date.now }
    }]
}, {
    timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function (next) {
    if (!this.isModified('password')) return next();

    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

// Check if account is locked
userSchema.methods.isLocked = function () {
    return this.lockUntil && this.lockUntil > Date.now();
};

// Increment login attempts
userSchema.methods.incrementLoginAttempts = async function () {
    // Reset if lock has expired
    if (this.lockUntil && this.lockUntil < Date.now()) {
        await this.updateOne({
            $set: { loginAttempts: 1 },
            $unset: { lockUntil: 1 }
        });
        return;
    }

    const updates = { $inc: { loginAttempts: 1 } };

    // Lock after 5 failed attempts
    if (this.loginAttempts + 1 >= 5) {
        updates.$set = { lockUntil: Date.now() + 2 * 60 * 60 * 1000 }; // 2 hours
    }

    await this.updateOne(updates);
};

// Reset login attempts on successful login
userSchema.methods.resetLoginAttempts = async function () {
    await this.updateOne({
        $set: { loginAttempts: 0, lastLogin: new Date() },
        $unset: { lockUntil: 1 }
    });
};

// Update stats
userSchema.methods.updateStats = async function (type, bytes = 0) {
    const update = {};

    switch (type) {
        case 'encrypt':
            update['stats.filesEncrypted'] = 1;
            update['stats.totalBytesEncrypted'] = bytes;
            break;
        case 'decrypt':
            update['stats.filesDecrypted'] = 1;
            break;
        case 'keygen':
            update['stats.keysGenerated'] = 1;
            break;
    }

    await this.updateOne({ $inc: update });
};

// Hide sensitive data
userSchema.methods.toJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    delete obj.sessions;
    delete obj.emailVerificationToken;
    delete obj.passwordResetToken;
    return obj;
};

export const User = mongoose.model('User', userSchema);
export default User;
