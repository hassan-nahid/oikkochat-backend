"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Conversation = void 0;
const mongoose_1 = require("mongoose");
const ConversationSchema = new mongoose_1.Schema({
    participants: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        }],
    lastMessage: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Message",
    },
    lastMessageAt: {
        type: Date,
    },
    unreadCount: {
        type: Map,
        of: Number,
        default: {},
    },
    isArchived: {
        type: Map,
        of: Boolean,
        default: {},
    },
}, {
    timestamps: true,
});
// Ensure only 2 participants
ConversationSchema.pre("save", function (next) {
    if (this.participants.length !== 2) {
        next(new Error("Conversation must have exactly 2 participants"));
    }
    next();
});
// Index for finding conversations
ConversationSchema.index({ participants: 1 });
ConversationSchema.index({ lastMessageAt: -1 });
exports.Conversation = (0, mongoose_1.model)("Conversation", ConversationSchema);
