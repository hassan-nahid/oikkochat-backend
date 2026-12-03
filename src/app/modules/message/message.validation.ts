import { z } from "zod";

const encryptionMetaSchema = z.object({
    iv: z.string().min(1),
    keyVersion: z.number().int().positive().optional(),
    algorithm: z.string().optional(),
});

export const sendMessageSchema = z.object({
    receiverId: z.string().min(1).optional(),
    conversationId: z.string().min(1).optional(),
    content: z.string().min(1, { message: "Message content is required" }),
    replyTo: z.string().optional(),
    isEncrypted: z.boolean().optional(),
    encryption: encryptionMetaSchema.optional(),
}).refine((data) => Boolean(data.receiverId || data.conversationId), {
    message: "Either receiverId or conversationId is required",
});

export const sendFileMessageSchema = z.object({
    receiverId: z.string().min(1).optional(),
    conversationId: z.string().min(1).optional(),
    messageType: z.enum(["IMAGE", "VIDEO", "FILE", "AUDIO"], {
        message: "Invalid message type",
    }),
    content: z.string().optional(),
    replyTo: z.string().optional(),
    isEncrypted: z.union([z.boolean(), z.string()]).optional(),
    encryptionIv: z.string().optional(),
    fileIv: z.string().optional(),
    mimeType: z.string().optional(),
    duration: z.union([z.number(), z.string()]).optional(),
}).refine((data) => Boolean(data.receiverId || data.conversationId), {
    message: "Either receiverId or conversationId is required",
});

export const markAsReadSchema = z.object({
    conversationId: z.string().min(1, { message: "Conversation ID is required" }),
});

export const editMessageSchema = z.object({
    content: z.string().min(1, { message: "Updated content is required" }),
    isEncrypted: z.boolean().optional(),
    encryption: encryptionMetaSchema.optional(),
});

export const reactMessageSchema = z.object({
    emoji: z.string().min(1, { message: "Emoji is required" }).max(16),
});
