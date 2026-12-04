import AppError from "../../errorHelpers/AppError";
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import { Message } from "./message.model";
import { Conversation } from "../conversation/conversation.model";
import { ConversationType } from "../conversation/conversation.interface";
import { ConversationService } from "../conversation/conversation.service";
import { IMessageEncryption, IMessageFileMetadata, MessageType, MessageStatus } from "./message.interface";
import { User } from "../user/user.model";

// Get or create a direct conversation between two users
const getOrCreateConversation = async (userId1: string, userId2: string) => {
    let conversation = await Conversation.findOne({
        type: { $ne: ConversationType.GROUP },
        participants: { $all: [userId1, userId2], $size: 2 },
    });

    if (!conversation) {
        conversation = await Conversation.create({
            type: ConversationType.DIRECT,
            participants: [userId1, userId2],
            unreadCount: {
                [userId1]: 0,
                [userId2]: 0,
            },
            isArchived: {
                [userId1]: false,
                [userId2]: false,
            },
        });
    }

    return conversation;
};

interface SendMessageOptions {
    receiverId?: string;
    conversationId?: string;
    content: string;
    replyTo?: string;
    isEncrypted?: boolean;
    encryption?: IMessageEncryption;
    messageType?: MessageType;
}

const resolveTargetConversation = async (
    senderId: string,
    receiverId?: string,
    conversationId?: string
) => {
    if (conversationId) {
        const conversation = await Conversation.findById(conversationId);
        if (!conversation) {
            throw new AppError(httpStatus.NOT_FOUND, "Conversation not found");
        }
        const isMember = conversation.participants.some((p) => p.toString() === senderId);
        if (!isMember) {
            throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this conversation");
        }

        let resolvedReceiverId: string | undefined = receiverId;
        if ((conversation.type || ConversationType.DIRECT) === ConversationType.DIRECT) {
            resolvedReceiverId = conversation.participants
                .find((p) => p.toString() !== senderId)
                ?.toString();
        }

        return { conversation, resolvedReceiverId };
    }

    if (!receiverId) {
        throw new AppError(httpStatus.BAD_REQUEST, "Either receiverId or conversationId is required");
    }

    const [sender, receiver] = await Promise.all([
        User.findById(senderId),
        User.findById(receiverId),
    ]);

    if (!sender || !receiver) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    if (!sender.friends?.some((f) => f.toString() === receiverId)) {
        throw new AppError(httpStatus.FORBIDDEN, "You can only message your friends");
    }

    if (
        sender.blockedUsers?.some((b) => b.toString() === receiverId) ||
        receiver.blockedUsers?.some((b) => b.toString() === senderId)
    ) {
        throw new AppError(httpStatus.FORBIDDEN, "Cannot send message");
    }

    const conversation = await getOrCreateConversation(senderId, receiverId);
    return { conversation, resolvedReceiverId: receiverId };
};

// Send text / encrypted / call-log message (direct or group)
const sendMessage = async (
    senderId: string,
    receiverIdOrOptions: string | SendMessageOptions,
    contentArg?: string
) => {
    const options: SendMessageOptions =
        typeof receiverIdOrOptions === "string"
            ? { receiverId: receiverIdOrOptions, content: contentArg || "" }
            : receiverIdOrOptions;

    const { conversation, resolvedReceiverId } = await resolveTargetConversation(
        senderId,
        options.receiverId,
        options.conversationId
    );

    const expiresAt =
        conversation.disappearingSeconds && conversation.disappearingSeconds > 0
            ? new Date(Date.now() + conversation.disappearingSeconds * 1000)
            : undefined;

    const message = await Message.create({
        conversationId: conversation._id,
        sender: senderId,
        ...(resolvedReceiverId ? { receiver: resolvedReceiverId } : {}),
        messageType: options.messageType || MessageType.TEXT,
        content: options.content,
        isEncrypted: Boolean(options.isEncrypted),
        ...(options.encryption ? { encryption: options.encryption } : {}),
        ...(options.replyTo ? { replyTo: new Types.ObjectId(options.replyTo) } : {}),
        ...(expiresAt ? { expiresAt } : {}),
        status: MessageStatus.SENT,
        readBy: [{ userId: new Types.ObjectId(senderId), readAt: new Date() }],
    });

    // Increment unreadCount for all participants except sender
    const incPayload: Record<string, number> = {};
    conversation.participants.forEach((p) => {
        const pid = p.toString();
        if (pid !== senderId) {
            incPayload[`unreadCount.${pid}`] = 1;
        }
    });

    await Conversation.findByIdAndUpdate(conversation._id, {
        lastMessage: message._id,
        lastMessageAt: new Date(),
        ...(Object.keys(incPayload).length > 0 ? { $inc: incPayload } : {}),
    });

    await message.populate([
        { path: "sender", select: "name username picture" },
        {
            path: "replyTo",
            select: "content messageType fileName sender isEncrypted encryption isDeletedForEveryone",
            populate: { path: "sender", select: "name username" },
        },
    ]);

    return message;
};

// Send file / media / voice message (direct or group, optional E2EE)
const sendFileMessage = async (
    senderId: string,
    target: { receiverId?: string; conversationId?: string },
    file: Express.Multer.File,
    messageType: MessageType,
    extra?: {
        content?: string;
        replyTo?: string;
        isEncrypted?: boolean;
        encryption?: IMessageEncryption;
        fileMetadata?: IMessageFileMetadata;
    }
) => {
    const { conversation, resolvedReceiverId } = await resolveTargetConversation(
        senderId,
        target.receiverId,
        target.conversationId
    );

    const fileUrl = (file as any).path || (file as any).url;
    if (!fileUrl) {
        throw new AppError(httpStatus.INTERNAL_SERVER_ERROR, "File upload failed");
    }

    const expiresAt =
        conversation.disappearingSeconds && conversation.disappearingSeconds > 0
            ? new Date(Date.now() + conversation.disappearingSeconds * 1000)
            : undefined;

    const message = await Message.create({
        conversationId: conversation._id,
        sender: senderId,
        ...(resolvedReceiverId ? { receiver: resolvedReceiverId } : {}),
        messageType,
        content: extra?.content,
        fileUrl,
        fileName: file.originalname,
        fileSize: file.size,
        fileMetadata: {
            mimeType: extra?.fileMetadata?.mimeType || file.mimetype,
            iv: extra?.fileMetadata?.iv,
            duration: extra?.fileMetadata?.duration,
        },
        isEncrypted: Boolean(extra?.isEncrypted),
        ...(extra?.encryption ? { encryption: extra.encryption } : {}),
        ...(extra?.replyTo ? { replyTo: new Types.ObjectId(extra.replyTo) } : {}),
        ...(expiresAt ? { expiresAt } : {}),
        status: MessageStatus.SENT,
        readBy: [{ userId: new Types.ObjectId(senderId), readAt: new Date() }],
    });

    const incPayload: Record<string, number> = {};
    conversation.participants.forEach((p) => {
        const pid = p.toString();
        if (pid !== senderId) {
            incPayload[`unreadCount.${pid}`] = 1;
        }
    });

    await Conversation.findByIdAndUpdate(conversation._id, {
        lastMessage: message._id,
        lastMessageAt: new Date(),
        ...(Object.keys(incPayload).length > 0 ? { $inc: incPayload } : {}),
    });

    await message.populate([
        { path: "sender", select: "name username picture" },
        {
            path: "replyTo",
            select: "content messageType fileName sender isEncrypted encryption isDeletedForEveryone",
            populate: { path: "sender", select: "name username" },
        },
    ]);

    return message;
};

// Get messages by conversationId (works for BOTH direct and group chats)
const getMessagesByConversationId = async (
    userId: string,
    conversationId: string,
    page = 1,
    limit = 50
) => {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
        throw new AppError(httpStatus.NOT_FOUND, "Conversation not found");
    }

    const isMember = conversation.participants.some((p) => p.toString() === userId);
    if (!isMember) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this conversation");
    }

    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
        Message.find({
            conversationId: conversation._id,
            deletedBy: { $ne: userId },
        })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("sender", "name username picture")
            .populate("receiver", "name username picture")
            .populate({
                path: "replyTo",
                select: "content messageType fileName sender isEncrypted encryption isDeletedForEveryone",
                populate: { path: "sender", select: "name username" },
            })
            .lean(),
        Message.countDocuments({
            conversationId: conversation._id,
            deletedBy: { $ne: userId },
        }),
    ]);

    messages.reverse();

    return {
        data: messages,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.ceil(total / limit),
        },
    };
};

// Get direct messages by otherUserId (backward-compatible)
const getMessages = async (userId: string, otherUserId: string, page = 1, limit = 50) => {
    const conversation = await Conversation.findOne({
        type: { $ne: ConversationType.GROUP },
        participants: { $all: [userId, otherUserId], $size: 2 },
    });

    if (!conversation) {
        return {
            data: [],
            meta: {
                page,
                limit,
                total: 0,
                totalPage: 0,
            },
        };
    }

    return getMessagesByConversationId(userId, conversation._id.toString(), page, limit);
};

// Get all conversations (direct + group)
const getConversations = async (userId: string) => {
    return ConversationService.getUserConversations(userId);
};

// Mark conversation messages as read
const markAsRead = async (userId: string, conversationId: string) => {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
        throw new AppError(httpStatus.NOT_FOUND, "Conversation not found");
    }

    const now = new Date();

    await Message.updateMany(
        {
            conversationId,
            sender: { $ne: userId },
            "readBy.userId": { $ne: userId },
        },
        {
            $set: { status: MessageStatus.READ, readAt: now },
            $push: { readBy: { userId: new Types.ObjectId(userId), readAt: now } },
        }
    );

    await Conversation.findByIdAndUpdate(conversationId, {
        $set: { [`unreadCount.${userId}`]: 0 },
    });

    return { message: "Messages marked as read" };
};

// Edit message (sender only)
const editMessage = async (
    userId: string,
    messageId: string,
    payload: { content: string; isEncrypted?: boolean; encryption?: IMessageEncryption }
) => {
    const message = await Message.findById(messageId);
    if (!message) {
        throw new AppError(httpStatus.NOT_FOUND, "Message not found");
    }
    if (message.sender.toString() !== userId) {
        throw new AppError(httpStatus.FORBIDDEN, "You can only edit your own messages");
    }
    if (message.isDeletedForEveryone) {
        throw new AppError(httpStatus.BAD_REQUEST, "Cannot edit a deleted message");
    }

    message.content = payload.content;
    if (payload.isEncrypted !== undefined) message.isEncrypted = payload.isEncrypted;
    if (payload.encryption) message.encryption = payload.encryption;
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    await message.populate("sender", "name username picture");
    return message;
};

// Toggle emoji reaction
const toggleReaction = async (userId: string, messageId: string, emoji: string) => {
    const message = await Message.findById(messageId);
    if (!message) {
        throw new AppError(httpStatus.NOT_FOUND, "Message not found");
    }

    const reactions = message.reactions || [];
    const existingIndex = reactions.findIndex(
        (r) => r.userId.toString() === userId && r.emoji === emoji
    );

    if (existingIndex >= 0) {
        reactions.splice(existingIndex, 1);
    } else {
        reactions.push({ emoji, userId: new Types.ObjectId(userId) });
    }

    message.reactions = reactions;
    await message.save();
    return message;
};

// Delete message for self
const deleteMessage = async (userId: string, messageId: string) => {
    const message = await Message.findById(messageId);
    if (!message) {
        throw new AppError(httpStatus.NOT_FOUND, "Message not found");
    }

    if (!message.deletedBy?.some((id) => id.toString() === userId)) {
        message.deletedBy = [...(message.deletedBy || []), new Types.ObjectId(userId)];
        await message.save();
    }

    return { message: "Message deleted successfully" };
};

// Delete message for everyone (sender only)
const deleteMessageForEveryone = async (userId: string, messageId: string) => {
    const message = await Message.findById(messageId);
    if (!message) {
        throw new AppError(httpStatus.NOT_FOUND, "Message not found");
    }
    if (message.sender.toString() !== userId) {
        throw new AppError(httpStatus.FORBIDDEN, "You can only unsend your own messages");
    }

    message.isDeleted = true;
    message.isDeletedForEveryone = true;
    message.content = "";
    message.fileUrl = undefined;
    await message.save();

    return message;
};

// Toggle pin on a message
const togglePinMessage = async (userId: string, messageId: string) => {
    const message = await Message.findById(messageId);
    if (!message) {
        throw new AppError(httpStatus.NOT_FOUND, "Message not found");
    }
    const conversation = await Conversation.findById(message.conversationId);
    if (!conversation || !conversation.participants.some((p) => p.toString() === userId)) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this conversation");
    }

    message.isPinned = !message.isPinned;
    await message.save();
    await message.populate("sender", "name username picture");
    return message;
};

export const MessageService = {
    getOrCreateConversation,
    sendMessage,
    sendFileMessage,
    getMessages,
    getMessagesByConversationId,
    getConversations,
    markAsRead,
    editMessage,
    toggleReaction,
    deleteMessage,
    deleteMessageForEveryone,
    togglePinMessage,
};
