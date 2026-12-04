import { Types } from "mongoose";

export enum ConversationType {
    DIRECT = "direct",
    GROUP = "group",
}

export interface IEncryptedGroupKeyEntry {
    ciphertext: string;
    iv: string;
    senderPublicKey: string;
    keyVersion: number;
}

export interface IConversation {
    _id?: Types.ObjectId;
    type: ConversationType;
    name?: string;
    description?: string;
    avatar?: string;
    participants: Types.ObjectId[];
    admins?: Types.ObjectId[];
    createdBy?: Types.ObjectId;
    lastMessage?: Types.ObjectId;
    lastMessageAt?: Date;
    unreadCount?: Map<string, number>;
    isArchived?: Map<string, boolean>;
    mutedBy?: Map<string, boolean>;
    encryptedGroupKeys?: Map<string, IEncryptedGroupKeyEntry>;
    keyVersion?: number;
    disappearingSeconds?: number;
    inviteCode?: string;
    createdAt?: Date;
    updatedAt?: Date;
}
