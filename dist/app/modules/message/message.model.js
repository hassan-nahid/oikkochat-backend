"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Message = void 0;
const mongoose_1 = require("mongoose");
const message_interface_1 = require("./message.interface");
const MessageSchema = new mongoose_1.Schema({
    conversationId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Conversation",
        required: true,
        index: true,
    },
    sender: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
    },
    receiver: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
    },
    messageType: {
        type: String,
        enum: Object.values(message_interface_1.MessageType),
        default: message_interface_1.MessageType.TEXT,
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
        enum: Object.values(message_interface_1.MessageStatus),
        default: message_interface_1.MessageStatus.SENT,
    },
    isDeleted: {
        type: Boolean,
        default: false,
    },
    deletedBy: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
        }],
    readAt: {
        type: Date,
    },
}, {
    timestamps: true,
});
// Indexes for efficient querying
MessageSchema.index({ conversationId: 1, createdAt: -1 });
MessageSchema.index({ sender: 1, receiver: 1 });
exports.Message = (0, mongoose_1.model)("Message", MessageSchema);
