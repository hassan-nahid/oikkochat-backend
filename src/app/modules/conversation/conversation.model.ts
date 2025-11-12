import { Schema, model } from "mongoose";
import { IConversation } from "./conversation.interface";

const ConversationSchema = new Schema<IConversation>(
    {
        participants: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        }],
        lastMessage: {
            type: Schema.Types.ObjectId,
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
    },
    {
        timestamps: true,
    }
);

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

export const Conversation = model<IConversation>("Conversation", ConversationSchema);
