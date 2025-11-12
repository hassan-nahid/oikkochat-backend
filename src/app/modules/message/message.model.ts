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
            required: true,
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
        status: {
            type: String,
            enum: Object.values(MessageStatus),
            default: MessageStatus.SENT,
        },
        isDeleted: {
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

// Indexes for efficient querying
MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ sender: 1, receiver: 1 });

export const Message = model<IMessage>("Message", MessageSchema);
