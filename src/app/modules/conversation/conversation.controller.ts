import { Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { ConversationService } from "./conversation.service";
import { getIO, joinUsersToConversationRoom } from "../../socket/socket";

const getConversations = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.getUserConversations(user.userId);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Conversations retrieved successfully",
        data: result,
    });
});

const getConversationById = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.getConversationById(
        user.userId,
        req.params.conversationId
    );

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Conversation retrieved successfully",
        data: result,
    });
});

const createGroup = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.createGroupConversation(user.userId, req.body);

    try {
        const io = getIO();
        if (io && result) {
            const memberIds = (result.participants as any[]).map((p) => p._id.toString());
            joinUsersToConversationRoom(result._id.toString(), memberIds);
            io.to(`conversation:${result._id.toString()}`).emit("group-created", result);
        }
    } catch {
        // Non-blocking socket notification
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Group created successfully",
        data: result,
    });
});

const updateGroup = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.updateGroupConversation(
        user.userId,
        req.params.conversationId,
        req.body
    );

    try {
        const io = getIO();
        if (io) {
            io.to(`conversation:${req.params.conversationId}`).emit("group-updated", result);
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Group updated successfully",
        data: result,
    });
});

const addMembers = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.addGroupMembers(
        user.userId,
        req.params.conversationId,
        req.body.memberIds,
        req.body.encryptedGroupKeys
    );

    try {
        const io = getIO();
        if (io) {
            joinUsersToConversationRoom(req.params.conversationId, req.body.memberIds);
            io.to(`conversation:${req.params.conversationId}`).emit("group-updated", result);
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Members added successfully",
        data: result,
    });
});

const removeMember = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.removeGroupMember(
        user.userId,
        req.params.conversationId,
        req.params.memberId
    );

    try {
        const io = getIO();
        if (io) {
            io.to(`conversation:${req.params.conversationId}`).emit("group-updated", result);
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Member removed successfully",
        data: result,
    });
});

const leaveGroup = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.leaveGroup(
        user.userId,
        req.params.conversationId
    );

    try {
        const io = getIO();
        if (io) {
            io.to(`conversation:${req.params.conversationId}`).emit("group-member-left", {
                conversationId: req.params.conversationId,
                userId: user.userId,
            });
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Left group successfully",
        data: result,
    });
});

const updateGroupKeys = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.updateGroupKeys(
        user.userId,
        req.params.conversationId,
        req.body.encryptedGroupKeys,
        req.body.keyVersion
    );

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Group encryption keys updated",
        data: result,
    });
});

const updateDisappearingTimer = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.updateDisappearingTimer(
        user.userId,
        req.params.conversationId,
        Number(req.body.disappearingSeconds) || 0
    );

    try {
        const io = getIO();
        if (io) {
            io.to(`conversation:${req.params.conversationId}`).emit("group-updated", result);
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Disappearing messages timer updated",
        data: result,
    });
});

const getInviteCode = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.getOrCreateGroupInviteCode(
        user.userId,
        req.params.conversationId
    );

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Group invite link ready",
        data: result,
    });
});

const joinByInviteCode = catchAsync(async (req: Request, res: Response) => {
    const user = req.user as JwtPayload;
    const result = await ConversationService.joinGroupByInviteCode(
        user.userId,
        req.params.inviteCode
    );

    try {
        const io = getIO();
        if (io && result) {
            joinUsersToConversationRoom(result._id.toString(), [user.userId]);
            io.to(`conversation:${result._id.toString()}`).emit("group-updated", result);
        }
    } catch {
        // Non-blocking
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Joined group successfully",
        data: result,
    });
});

export const ConversationController = {
    getConversations,
    getConversationById,
    createGroup,
    updateGroup,
    addMembers,
    removeMember,
    leaveGroup,
    updateGroupKeys,
    updateDisappearingTimer,
    getInviteCode,
    joinByInviteCode,
};
