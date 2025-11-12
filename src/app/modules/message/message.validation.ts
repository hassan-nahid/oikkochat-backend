import { z } from "zod";

export const sendMessageSchema = z.object({
  receiverId: z.string().min(1, { message: "Receiver ID is required" }),
  content: z.string().min(1, { message: "Message content is required" }),
});

export const sendFileMessageSchema = z.object({
  receiverId: z.string().min(1, { message: "Receiver ID is required" }),
  messageType: z.enum(["IMAGE", "VIDEO", "FILE", "AUDIO"], {
    message: "Invalid message type"
  }),
});

export const markAsReadSchema = z.object({
  conversationId: z.string().min(1, { message: "Conversation ID is required" }),
});
