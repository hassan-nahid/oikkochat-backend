"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.User = void 0;
const mongoose_1 = require("mongoose");
const user_interface_1 = require("./user.interface");
const user_interface_2 = require("./user.interface");
const authProviderSchema = new mongoose_1.Schema({
    provider: { type: String, required: true },
    providerId: { type: String, required: true }
}, {
    versionKey: false,
    _id: false
});
// Main User Schema
const UserSchema = new mongoose_1.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        index: true,
    },
    username: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        index: true,
    },
    password: {
        type: String,
    },
    picture: {
        type: String,
    },
    address: {
        type: String,
    },
    // Account status
    isVerified: {
        type: Boolean,
        default: false,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
    isActive: {
        type: String,
        enum: Object.values(user_interface_1.IsActive),
        default: user_interface_1.IsActive.ACTIVE,
    },
    role: {
        type: String,
        enum: Object.values(user_interface_1.Role),
        default: user_interface_1.Role.USER,
    },
    // Auth providers
    auths: [authProviderSchema],
    // Chat System Fields
    friends: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],
    pendingRequests: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],
    sentRequests: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],
    blockedUsers: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],
    blockedBy: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],
    reportedUsers: [{
            user: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
            reason: { type: String, required: true },
            createdAt: { type: Date, default: Date.now },
        }],
    // Realtime properties
    lastSeen: {
        type: Date,
    },
    isOnline: {
        type: Boolean,
        default: false,
    },
    preferredLanguage: {
        type: String,
        default: "en",
    },
    gender: {
        type: String,
        enum: Object.values(user_interface_2.Gender),
        default: user_interface_2.Gender.UNDISCLOSED,
    },
    // Privacy Settings
    allowFriendRequests: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true, // automatically add createdAt + updatedAt
});
// Index for faster search
UserSchema.index({ name: "text", username: "text" });
exports.User = (0, mongoose_1.model)("User", UserSchema);
