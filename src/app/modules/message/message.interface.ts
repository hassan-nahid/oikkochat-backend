import { Types } from "mongoose";

export enum MessageType {
    TEXT = "TEXT",
    IMAGE = "IMAGE",
    VIDEO = "VIDEO",
    FILE = "FILE",
    AUDIO = "AUDIO",
    SYSTEM = "SYSTEM",
    CALL = "CALL",
}

export enum MessageStatus {
    SENT = "SENT",
    DELIVERED = "DELIVERED",
    READ = "READ",
}

export interface IMessageReaction {
    emoji: string;
    userId: Types.ObjectId;
}

export interface IMessageReadReceipt {
    userId: Types.ObjectId;
    readAt: Date;
}

export interface IMessageEncryption {
    iv: string;
    keyVersion?: number;
    algorithm?: string;
}

export interface IMessageFileMetadata {
    iv?: string;
    mimeType?: string;
    duration?: number;
}

export interface IMessage {
    _id?: Types.ObjectId;
    conversationId: Types.ObjectId;
    sender: Types.ObjectId;
    receiver?: Types.ObjectId;
    messageType: MessageType;
    content?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    fileMetadata?: IMessageFileMetadata;
    isEncrypted?: boolean;
    encryption?: IMessageEncryption;
    replyTo?: Types.ObjectId;
    reactions?: IMessageReaction[];
    readBy?: IMessageReadReceipt[];
    status: MessageStatus;
    isEdited?: boolean;
    editedAt?: Date;
    isPinned?: boolean;
    expiresAt?: Date;
    isDeleted?: boolean;
    isDeletedForEveryone?: boolean;
    deletedBy?: Types.ObjectId[];
    readAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}
