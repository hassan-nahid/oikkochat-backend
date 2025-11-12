import { z } from "zod";

/**
 * Zod schema for creating a user (register)
 * - Keeps fields minimal and safe: name, username, email, password are validated
 * - Optional fields: phone, picture, address
 */
export const createZodSchema = z.object({
  name: z.string().min(2, { message: "Name must be at least 2 characters" }),
  username: z
    .string()
    .min(3, { message: "Username must be at least 3 characters" })
    .regex(/^[a-zA-Z0-9_.-]+$/, {
      message: "Username can only contain letters, numbers, underscore, dot or dash",
    }),
  email: z.string().email({ message: "Invalid email address" }),
  password: z.string().min(8, { message: "Password must be at least 8 characters" }),
  phone: z.string().optional(),
  picture: z.string().url({ message: "Picture must be a valid URL" }).optional(),
  gender: z
    .enum(["MALE", "FEMALE", "OTHER", "UNDISCLOSED"])
    .optional(),
  address: z.string().optional(),
});

export type CreateUserInput = z.infer<typeof createZodSchema>;

// Friend request schemas
export const sendFriendRequestSchema = z.object({
  receiverId: z.string().min(1, { message: "Receiver ID is required" }),
});

export const acceptFriendRequestSchema = z.object({
  senderId: z.string().min(1, { message: "Sender ID is required" }),
});

export const rejectFriendRequestSchema = z.object({
  senderId: z.string().min(1, { message: "Sender ID is required" }),
});

export const removeFriendSchema = z.object({
  friendId: z.string().min(1, { message: "Friend ID is required" }),
});

export const blockUserSchema = z.object({
  blockUserId: z.string().min(1, { message: "User ID is required" }),
});

export const unblockUserSchema = z.object({
  blockedUserId: z.string().min(1, { message: "User ID is required" }),
});

export const reportUserSchema = z.object({
  reportedUserId: z.string().min(1, { message: "User ID is required" }),
  reason: z.string().min(10, { message: "Reason must be at least 10 characters" }),
});
