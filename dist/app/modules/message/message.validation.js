"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markAsReadSchema = exports.sendFileMessageSchema = exports.sendMessageSchema = void 0;
const zod_1 = require("zod");
exports.sendMessageSchema = zod_1.z.object({
    receiverId: zod_1.z.string().min(1, { message: "Receiver ID is required" }),
    content: zod_1.z.string().min(1, { message: "Message content is required" }),
});
exports.sendFileMessageSchema = zod_1.z.object({
    receiverId: zod_1.z.string().min(1, { message: "Receiver ID is required" }),
    messageType: zod_1.z.enum(["IMAGE", "VIDEO", "FILE", "AUDIO"], {
        message: "Invalid message type"
    }),
});
exports.markAsReadSchema = zod_1.z.object({
    conversationId: zod_1.z.string().min(1, { message: "Conversation ID is required" }),
});
