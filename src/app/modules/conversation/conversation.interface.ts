import { Types } from "mongoose";

export interface IConversation {
    _id?: Types.ObjectId;
    participants: Types.ObjectId[]; // 2 users
    lastMessage?: Types.ObjectId;
    lastMessageAt?: Date;
    unreadCount?: Map<string, number>; // userId -> count
    isArchived?: Map<string, boolean>; // userId -> archived status
    createdAt?: Date;
    updatedAt?: Date;
}
