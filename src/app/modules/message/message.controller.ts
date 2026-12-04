import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { MessageService } from "./message.service";
import { MessageType } from "./message.interface";
import { Conversation } from "../conversation/conversation.model";
import { emitToConversation, emitToUser, joinUsersToConversationRoom } from "../../socket/socket";
import { sendPushToUsers } from "../../utils/webPush";

const sendMessage = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const { receiverId, conversationId, content, replyTo, isEncrypted, encryption } = req.body;

    const result = await MessageService.sendMessage(decodedToken.userId, {
        receiverId,
        conversationId,
        content,
        replyTo,
        isEncrypted,
        encryption,
    });

    try {
        const convId = result.conversationId.toString();
        const membersToJoin = [decodedToken.userId, ...(receiverId ? [receiverId] : [])];
        joinUsersToConversationRoom(convId, membersToJoin);
        emitToConversation(convId, "new-message", result, decodedToken.userId);
        if (receiverId) {
            emitToUser(receiverId, "new-message", result);
        }

        // Send Web Push notification to other participants
        const conv = await Conversation.findById(convId).select("participants name type").lean();
        if (conv) {
            const recipients = conv.participants
                .map((p) => p.toString())
                .filter((id) => id !== decodedToken.userId);
            const senderName = (result.sender as any)?.name || "Oikko.me";
            sendPushToUsers(recipients, {
                title: conv.type === "group" ? `${conv.name || "Group"} • ${senderName}` : senderName,
                body: isEncrypted ? "New encrypted message" : content.slice(0, 120),
                url: "/chat",
                tag: `conv-${convId}`,
            });
        }
    } catch {
        // Non-blocking socket emit
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Message sent successfully",
        data: result,
    });
});

const sendFileMessage = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const {
        receiverId,
        conversationId,
        messageType,
        content,
        replyTo,
        isEncrypted,
        encryptionIv,
        fileIv,
        mimeType,
        duration,
    } = req.body;
    const file = req.file;

    if (!file) {
        sendResponse(res, {
            success: false,
            statusCode: httpStatus.BAD_REQUEST,
            message: "No file uploaded",
            data: null,
        });
        return;
    }

    const encryptedFlag = isEncrypted === true || isEncrypted === "true";

    const result = await MessageService.sendFileMessage(
        decodedToken.userId,
        { receiverId, conversationId },
        file,
        messageType as MessageType,
        {
            content,
            replyTo,
            isEncrypted: encryptedFlag,
            encryption: encryptionIv ? { iv: encryptionIv, algorithm: "AES-GCM" } : undefined,
            fileMetadata: {
                iv: fileIv,
                mimeType: mimeType || file.mimetype,
                duration: duration ? Number(duration) : undefined,
            },
        }
    );

    try {
        const convId = result.conversationId.toString();
        const membersToJoin = [decodedToken.userId, ...(receiverId ? [receiverId] : [])];
        joinUsersToConversationRoom(convId, membersToJoin);
        emitToConversation(convId, "new-message", result, decodedToken.userId);
        if (receiverId) {
            emitToUser(receiverId, "new-message", result);
        }

        // Send Web Push notification to other participants
        const conv = await Conversation.findById(convId).select("participants name type").lean();
        if (conv) {
            const recipients = conv.participants
                .map((p) => p.toString())
                .filter((id) => id !== decodedToken.userId);
            const senderName = (result.sender as any)?.name || "Oikko.me";
            sendPushToUsers(recipients, {
                title: conv.type === "group" ? `${conv.name || "Group"} • ${senderName}` : senderName,
                body: isEncrypted ? "New encrypted message" : content.slice(0, 120),
                url: "/chat",
                tag: `conv-${convId}`,
            });
        }
    } catch {
        // Non-blocking socket emit
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "File sent successfully",
        data: result,
    });
});

const getMessagesByConversation = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const { conversationId } = req.params;
    const { page, limit } = req.query;

    const result = await MessageService.getMessagesByConversationId(
        decodedToken.userId,
        conversationId,
        page ? Number(page) : 1,
        limit ? Number(limit) : 50
    );

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Messages retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getMessages = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const { otherUserId } = req.params;
    const { page, limit } = req.query;

    const result = await MessageService.getMessages(
        decodedToken.userId,
        otherUserId,
        page ? Number(page) : 1,
        limit ? Number(limit) : 50
    );

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Messages retrieved successfully",
        data: result.data,
        meta: result.meta,
    });
});

const getConversations = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await MessageService.getConversations(decodedToken.userId);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Conversations retrieved successfully",
        data: result,
    });
});

const markAsRead = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const { conversationId } = req.body;
    const result = await MessageService.markAsRead(decodedToken.userId, conversationId);

    try {
        const conversation = await Conversation.findById(conversationId).select("participants");
        if (conversation) {
            emitToConversation(
                conversationId,
                "messages-read",
                {
                    conversationId,
                    readBy: decodedToken.userId,
                    timestamp: new Date(),
                },
                decodedToken.userId
            );
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null,
    });
});

const editMessage = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await MessageService.editMessage(
        decodedToken.userId,
        req.params.messageId,
        req.body
    );

    try {
        emitToConversation(result.conversationId.toString(), "message-edited", result);
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Message updated successfully",
        data: result,
    });
});

const toggleReaction = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await MessageService.toggleReaction(
        decodedToken.userId,
        req.params.messageId,
        req.body.emoji
    );

    try {
        emitToConversation(result.conversationId.toString(), "message-reaction", {
            messageId: result._id,
            conversationId: result.conversationId,
            reactions: result.reactions,
        });
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Reaction updated",
        data: result,
    });
});

const deleteMessage = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const { messageId } = req.params;
    const result = await MessageService.deleteMessage(decodedToken.userId, messageId);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null,
    });
});

const deleteMessageForEveryone = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await MessageService.deleteMessageForEveryone(
        decodedToken.userId,
        req.params.messageId
    );

    try {
        emitToConversation(result.conversationId.toString(), "message-deleted", {
            messageId: result._id,
            conversationId: result.conversationId,
        });
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Message unsent for everyone",
        data: result,
    });
});

const togglePinMessage = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await MessageService.togglePinMessage(
        decodedToken.userId,
        req.params.messageId
    );

    try {
        emitToConversation(result.conversationId.toString(), "message-pinned", {
            messageId: result._id,
            conversationId: result.conversationId,
            isPinned: result.isPinned,
        });
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.isPinned ? "Message pinned" : "Message unpinned",
        data: result,
    });
});

export const MessageController = {
    sendMessage,
    sendFileMessage,
    getMessages,
    getMessagesByConversation,
    getConversations,
    markAsRead,
    editMessage,
    toggleReaction,
    deleteMessage,
    deleteMessageForEveryone,
    togglePinMessage,
};
