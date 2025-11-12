import { Types } from "mongoose";

export enum MessageType {
    TEXT = "TEXT",
    IMAGE = "IMAGE",
    VIDEO = "VIDEO",
    FILE = "FILE",
    AUDIO = "AUDIO"
}

export enum MessageStatus {
    SENT = "SENT",
    DELIVERED = "DELIVERED",
    READ = "READ"
}

export interface IMessage {
    _id?: Types.ObjectId;
    conversationId: Types.ObjectId;
    sender: Types.ObjectId;
    receiver: Types.ObjectId;
    messageType: MessageType;
    content?: string; // text message content
    fileUrl?: string; // cloudinary URL for files
    fileName?: string; // original file name
    fileSize?: number; // file size in bytes
    status: MessageStatus;
    isDeleted?: boolean;
    deletedBy?: Types.ObjectId[];
    readAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}
