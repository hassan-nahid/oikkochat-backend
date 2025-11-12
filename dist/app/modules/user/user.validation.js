"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportUserSchema = exports.unblockUserSchema = exports.blockUserSchema = exports.removeFriendSchema = exports.rejectFriendRequestSchema = exports.acceptFriendRequestSchema = exports.sendFriendRequestSchema = exports.createZodSchema = void 0;
const zod_1 = require("zod");
/**
 * Zod schema for creating a user (register)
 * - Keeps fields minimal and safe: name, username, email, password are validated
 * - Optional fields: phone, picture, address
 */
exports.createZodSchema = zod_1.z.object({
    name: zod_1.z.string().min(2, { message: "Name must be at least 2 characters" }),
    username: zod_1.z
        .string()
        .min(3, { message: "Username must be at least 3 characters" })
        .regex(/^[a-zA-Z0-9_.-]+$/, {
        message: "Username can only contain letters, numbers, underscore, dot or dash",
    }),
    email: zod_1.z.string().email({ message: "Invalid email address" }),
    password: zod_1.z.string().min(8, { message: "Password must be at least 8 characters" }),
    phone: zod_1.z.string().optional(),
    picture: zod_1.z.string().url({ message: "Picture must be a valid URL" }).optional(),
    gender: zod_1.z
        .enum(["MALE", "FEMALE", "OTHER", "UNDISCLOSED"])
        .optional(),
    address: zod_1.z.string().optional(),
});
// Friend request schemas
exports.sendFriendRequestSchema = zod_1.z.object({
    receiverId: zod_1.z.string().min(1, { message: "Receiver ID is required" }),
});
exports.acceptFriendRequestSchema = zod_1.z.object({
    senderId: zod_1.z.string().min(1, { message: "Sender ID is required" }),
});
exports.rejectFriendRequestSchema = zod_1.z.object({
    senderId: zod_1.z.string().min(1, { message: "Sender ID is required" }),
});
exports.removeFriendSchema = zod_1.z.object({
    friendId: zod_1.z.string().min(1, { message: "Friend ID is required" }),
});
exports.blockUserSchema = zod_1.z.object({
    blockUserId: zod_1.z.string().min(1, { message: "User ID is required" }),
});
exports.unblockUserSchema = zod_1.z.object({
    blockedUserId: zod_1.z.string().min(1, { message: "User ID is required" }),
});
exports.reportUserSchema = zod_1.z.object({
    reportedUserId: zod_1.z.string().min(1, { message: "User ID is required" }),
    reason: zod_1.z.string().min(10, { message: "Reason must be at least 10 characters" }),
});
