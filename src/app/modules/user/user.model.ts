import { Schema, model } from "mongoose";
import { IUser, Role, IsActive, IAuthProvider,  } from "./user.interface";
import { Gender } from "./user.interface";

const authProviderSchema = new Schema<IAuthProvider>({
    provider: {type: String, required: true},
    providerId: {type: String, required: true}
},{
    versionKey: false,
    _id: false
})

// Main User Schema
const UserSchema = new Schema<IUser>(
    {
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
            enum: Object.values(IsActive),
            default: IsActive.ACTIVE,
        },

        role: {
            type: String,
            enum: Object.values(Role),
            default: Role.USER,
        },

        // Auth providers
          auths: [authProviderSchema],


        // Chat System Fields
        friends: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],

        pendingRequests: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],

        sentRequests: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],

        blockedUsers: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],

        blockedBy: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            default: [],
        }],

        reportedUsers: [{
            user: { type: Schema.Types.ObjectId, ref: "User", required: true },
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
            enum: Object.values(Gender),
            default: Gender.UNDISCLOSED,
        },

        // Privacy Settings
        allowFriendRequests: {
            type: Boolean,
            default: true,
        },

        // End-to-End Encryption (E2EE)
        e2eePublicKey: {
            type: String,
        },
        encryptedKeyBackup: {
            ciphertext: { type: String },
            iv: { type: String },
            salt: { type: String },
            updatedAt: { type: Date },
        },

        // Web Push Subscriptions
        pushSubscriptions: [{
            endpoint: { type: String, required: true },
            keys: {
                p256dh: { type: String, required: true },
                auth: { type: String, required: true },
            },
        }],

        // Native Mobile FCM Device Tokens (Capacitor Android/iOS)
        fcmTokens: [{
            type: String,
        }],

    },
    {
        timestamps: true, // automatically add createdAt + updatedAt
    }
);

// Index for faster search
UserSchema.index({ name: "text", username: "text" });

export const User = model<IUser>("User", UserSchema);
