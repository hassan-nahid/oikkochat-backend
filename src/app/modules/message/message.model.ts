import { Schema, model } from "mongoose";
import { IMessage, MessageType, MessageStatus } from "./message.interface";

const MessageSchema = new Schema<IMessage>(
    {
        conversationId: {
            type: Schema.Types.ObjectId,
            ref: "Conversation",
            required: true,
            index: true,
        },
        sender: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        receiver: {
            type: Schema.Types.ObjectId,
            ref: "User",
            index: true,
        },
        messageType: {
            type: String,
            enum: Object.values(MessageType),
            default: MessageType.TEXT,
            required: true,
        },
        content: {
            type: String,
        },
        fileUrl: {
            type: String,
        },
        fileName: {
            type: String,
        },
        fileSize: {
            type: Number,
        },
        fileMetadata: {
            iv: { type: String },
            mimeType: { type: String },
            duration: { type: Number },
        },
        isEncrypted: {
            type: Boolean,
            default: false,
        },
        encryption: {
            iv: { type: String },
            keyVersion: { type: Number, default: 1 },
            algorithm: { type: String, default: "AES-GCM" },
        },
        replyTo: {
            type: Schema.Types.ObjectId,
            ref: "Message",
        },
        reactions: [{
            emoji: { type: String, required: true },
            userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        }],
        readBy: [{
            userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
            readAt: { type: Date, default: Date.now },
        }],
        status: {
            type: String,
            enum: Object.values(MessageStatus),
            default: MessageStatus.SENT,
        },
        isEdited: {
            type: Boolean,
            default: false,
        },
        editedAt: {
            type: Date,
        },
        isPinned: {
            type: Boolean,
            default: false,
        },
        expiresAt: {
            type: Date,
        },
        isDeleted: {
            type: Boolean,
            default: false,
        },
        isDeletedForEveryone: {
            type: Boolean,
            default: false,
        },
        deletedBy: [{
            type: Schema.Types.ObjectId,
            ref: "User",
        }],
        readAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
    }
);

// Indexes for efficient querying & automatic TTL deletion for disappearing messages
MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ sender: 1, receiver: 1 });
MessageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Message = model<IMessage>("Message", MessageSchema);
