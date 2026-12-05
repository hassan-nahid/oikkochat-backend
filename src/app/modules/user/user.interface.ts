import { Types } from "mongoose";

export enum Role {
    SUPER_ADMIN = "SUPER_ADMIN",
    ADMIN = "ADMIN",
    USER = "USER",
}

export enum Gender {
    MALE = "MALE",
    FEMALE = "FEMALE",
    OTHER = "OTHER",
    UNDISCLOSED = "UNDISCLOSED",
}



export interface IAuthProvider {
    provider: "google" | "credentials"; 
    providerId: string;

}


export enum IsActive {
    ACTIVE = "ACTIVE",
    INACTIVE = "INACTIVE",
    BLOCKED = "BLOCKED",
}

export interface IUser {
    _id?: Types.ObjectId;

    // Basic Info
    name: string;
    username: string;
    email: string;
    password?: string;
    phone?: string;
    picture?: string;
    address?: string;

    // Account Status
    isVerified?: boolean;
    isDeleted?: boolean;
    isActive?: IsActive;
    role: Role;

    // Social Login & Auth
    auths: IAuthProvider[];

    // Chat System — Core Properties
    friends?: Types.ObjectId[];               // accepted friends
    pendingRequests?: Types.ObjectId[];       // received requests
    sentRequests?: Types.ObjectId[];          // sent requests

    blockedUsers?: Types.ObjectId[];          // users this user blocked
    blockedBy?: Types.ObjectId[];             // users who blocked this user

    reportedUsers?: {
        user: Types.ObjectId;
        reason: string;
        createdAt: Date;
    }[];

    // Realtime Features
    lastSeen?: Date;                           // last online time
    isOnline?: boolean;                        // socket connect-এ update হবে
    preferredLanguage?: string;                // Bangla / Turkish / English (translate system)
    gender?: Gender;

    // Privacy Settings
    allowFriendRequests?: boolean;             // if false, no one can send friend request

    // End-to-End Encryption (E2EE)
    e2eePublicKey?: string;
    encryptedKeyBackup?: {
        ciphertext: string;
        iv: string;
        salt: string;
        updatedAt?: Date;
    };

    // Web Push Subscriptions
    pushSubscriptions?: {
        endpoint: string;
        keys: {
            p256dh: string;
            auth: string;
        };
    }[];

    // Native Mobile FCM Device Tokens (Capacitor Android/iOS)
    fcmTokens?: string[];

    // Profile flags
    createdAt?: Date;
    updatedAt?: Date;
}
