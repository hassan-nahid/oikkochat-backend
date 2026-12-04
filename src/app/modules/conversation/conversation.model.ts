import { Schema, model } from "mongoose";
import { ConversationType, IConversation } from "./conversation.interface";

const encryptedGroupKeySchema = new Schema(
    {
        ciphertext: { type: String, required: true },
        iv: { type: String, required: true },
        senderPublicKey: { type: String, required: true },
        keyVersion: { type: Number, default: 1 },
    },
    { _id: false, versionKey: false }
);

const ConversationSchema = new Schema<IConversation>(
    {
        type: {
            type: String,
            enum: Object.values(ConversationType),
            default: ConversationType.DIRECT,
            index: true,
        },
        name: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 500,
        },
        avatar: {
            type: String,
        },
        participants: [{
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        }],
        admins: [{
            type: Schema.Types.ObjectId,
            ref: "User",
        }],
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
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
        mutedBy: {
            type: Map,
            of: Boolean,
            default: {},
        },
        encryptedGroupKeys: {
            type: Map,
            of: encryptedGroupKeySchema,
            default: {},
        },
        keyVersion: {
            type: Number,
            default: 1,
        },
        disappearingSeconds: {
            type: Number,
            default: 0,
        },
        inviteCode: {
            type: String,
            unique: true,
            sparse: true,
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

// Validate participants based on conversation type
ConversationSchema.pre("save", function () {
    const convType = this.type || ConversationType.DIRECT;
    if (convType === ConversationType.DIRECT && this.participants.length !== 2) {
        throw new Error("Direct conversation must have exactly 2 participants");
    }
    if (convType === ConversationType.GROUP) {
        if (this.participants.length < 2) {
            throw new Error("Group conversation must have at least 2 participants");
        }
        if (!this.name || !this.name.trim()) {
            throw new Error("Group conversation must have a name");
        }
    }
});

// Indexes for finding & sorting conversations
ConversationSchema.index({ participants: 1, type: 1 });
ConversationSchema.index({ lastMessageAt: -1 });

export const Conversation = model<IConversation>("Conversation", ConversationSchema);
