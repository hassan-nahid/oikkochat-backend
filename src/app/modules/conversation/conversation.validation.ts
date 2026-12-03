import { z } from "zod";

const encryptedGroupKeyEntrySchema = z.object({
    ciphertext: z.string().min(1),
    iv: z.string().min(1),
    senderPublicKey: z.string().min(1),
    keyVersion: z.number().int().positive().optional(),
});

export const createGroupSchema = z.object({
    name: z.string().trim().min(1, "Group name is required").max(100),
    description: z.string().trim().max(500).optional(),
    avatar: z.string().url().optional(),
    participantIds: z.array(z.string().min(1)).min(1, "Select at least 1 member"),
    encryptedGroupKeys: z.record(z.string(), encryptedGroupKeyEntrySchema).optional(),
});

export const updateGroupSchema = z.object({
    name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    avatar: z.string().url().optional(),
});

export const addGroupMembersSchema = z.object({
    memberIds: z.array(z.string().min(1)).min(1, "Select at least 1 member"),
    encryptedGroupKeys: z.record(z.string(), encryptedGroupKeyEntrySchema).optional(),
});

export const updateGroupKeysSchema = z.object({
    encryptedGroupKeys: z.record(z.string(), encryptedGroupKeyEntrySchema),
    keyVersion: z.number().int().positive().optional(),
});

export const ConversationValidation = {
    createGroupSchema,
    updateGroupSchema,
    addGroupMembersSchema,
    updateGroupKeysSchema,
};
