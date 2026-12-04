import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { User } from "../user/user.model";
import { Message } from "../message/message.model";
import { MessageStatus, MessageType } from "../message/message.interface";
import { Conversation } from "./conversation.model";
import { ConversationType, IEncryptedGroupKeyEntry } from "./conversation.interface";

const formatConversationForUser = (conv: any, userId: string) => {
    const participants = (conv.participants || []) as any[];
    const type = conv.type || ConversationType.DIRECT;
    const otherUser =
        type === ConversationType.DIRECT
            ? participants.find((p: any) => p && p._id && p._id.toString() !== userId.toString()) || null
            : null;

    let unreadCount = 0;
    if (conv.unreadCount) {
        if (conv.unreadCount instanceof Map) {
            unreadCount = conv.unreadCount.get(userId) || 0;
        } else {
            unreadCount = conv.unreadCount[userId] || 0;
        }
    }

    let myGroupKey: IEncryptedGroupKeyEntry | null = null;
    if (conv.encryptedGroupKeys) {
        if (conv.encryptedGroupKeys instanceof Map) {
            myGroupKey = conv.encryptedGroupKeys.get(userId) || null;
        } else {
            myGroupKey = conv.encryptedGroupKeys[userId] || null;
        }
    }

    return {
        _id: conv._id,
        type,
        name: conv.name || null,
        description: conv.description || null,
        avatar: conv.avatar || null,
        participants,
        admins: (conv.admins || []).map((a: any) => a.toString()),
        createdBy: conv.createdBy ? conv.createdBy.toString() : null,
        otherUser,
        lastMessage: conv.lastMessage || null,
        lastMessageAt: conv.lastMessageAt || conv.createdAt,
        unreadCount,
        keyVersion: conv.keyVersion || 1,
        disappearingSeconds: conv.disappearingSeconds || 0,
        inviteCode: conv.inviteCode || null,
        myEncryptedGroupKey: myGroupKey,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
    };
};

const getUserConversations = async (userId: string) => {
    const conversations = await Conversation.find({
        participants: userId,
    })
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .populate({
            path: "participants",
            select: "name username picture isOnline lastSeen e2eePublicKey",
        })
        .populate({
            path: "lastMessage",
            select: "content messageType isEncrypted encryption fileName createdAt sender isDeletedForEveryone",
            populate: { path: "sender", select: "name username picture" },
        })
        .lean()
        .exec();

    return conversations.map((conv) => formatConversationForUser(conv, userId));
};

const getConversationById = async (userId: string, conversationId: string) => {
    const conv = await Conversation.findById(conversationId)
        .populate({
            path: "participants",
            select: "name username picture isOnline lastSeen e2eePublicKey",
        })
        .populate({
            path: "lastMessage",
            select: "content messageType isEncrypted encryption fileName createdAt sender isDeletedForEveryone",
        })
        .lean();

    if (!conv) {
        throw new AppError(httpStatus.NOT_FOUND, "Conversation not found");
    }

    const isMember = (conv.participants as any[]).some(
        (p) => p._id.toString() === userId.toString()
    );
    if (!isMember) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this conversation");
    }

    return formatConversationForUser(conv, userId);
};

const createGroupConversation = async (
    creatorId: string,
    payload: {
        name: string;
        description?: string;
        avatar?: string;
        participantIds: string[];
        encryptedGroupKeys?: Record<string, IEncryptedGroupKeyEntry>;
    }
) => {
    const uniqueMemberIds = Array.from(new Set([creatorId, ...payload.participantIds]));
    if (uniqueMemberIds.length < 2) {
        throw new AppError(httpStatus.BAD_REQUEST, "A group must have at least 2 participants");
    }

    const validUsers = await User.find({
        _id: { $in: uniqueMemberIds },
        isDeleted: false,
    }).select("_id name");

    if (validUsers.length !== uniqueMemberIds.length) {
        throw new AppError(httpStatus.BAD_REQUEST, "One or more selected users do not exist");
    }

    const unreadCount: Record<string, number> = {};
    const isArchived: Record<string, boolean> = {};
    uniqueMemberIds.forEach((id) => {
        unreadCount[id] = 0;
        isArchived[id] = false;
    });

    const conversation = await Conversation.create({
        type: ConversationType.GROUP,
        name: payload.name.trim(),
        description: payload.description?.trim(),
        avatar: payload.avatar,
        participants: uniqueMemberIds.map((id) => new Types.ObjectId(id)),
        admins: [new Types.ObjectId(creatorId)],
        createdBy: new Types.ObjectId(creatorId),
        unreadCount,
        isArchived,
        encryptedGroupKeys: payload.encryptedGroupKeys || {},
        keyVersion: 1,
        lastMessageAt: new Date(),
    });

    const creator = validUsers.find((u) => u._id.toString() === creatorId);
    const systemMsg = await Message.create({
        conversationId: conversation._id,
        sender: new Types.ObjectId(creatorId),
        messageType: MessageType.SYSTEM,
        content: `${creator?.name || "Someone"} created the group "${conversation.name}"`,
        status: MessageStatus.SENT,
    });

    conversation.lastMessage = systemMsg._id;
    await conversation.save();

    return getConversationById(creatorId, conversation._id.toString());
};

const updateGroupConversation = async (
    userId: string,
    conversationId: string,
    payload: { name?: string; description?: string; avatar?: string }
) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
        throw new AppError(httpStatus.NOT_FOUND, "Group conversation not found");
    }

    const isAdmin = conv.admins?.some((a) => a.toString() === userId);
    if (!isAdmin) {
        throw new AppError(httpStatus.FORBIDDEN, "Only group admins can update group settings");
    }

    if (payload.name !== undefined) conv.name = payload.name.trim();
    if (payload.description !== undefined) conv.description = payload.description.trim();
    if (payload.avatar !== undefined) conv.avatar = payload.avatar;

    await conv.save();
    return getConversationById(userId, conversationId);
};

const addGroupMembers = async (
    userId: string,
    conversationId: string,
    memberIds: string[],
    encryptedGroupKeys?: Record<string, IEncryptedGroupKeyEntry>
) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
        throw new AppError(httpStatus.NOT_FOUND, "Group conversation not found");
    }

    const isAdmin = conv.admins?.some((a) => a.toString() === userId);
    if (!isAdmin) {
        throw new AppError(httpStatus.FORBIDDEN, "Only group admins can add members");
    }

    const existingSet = new Set(conv.participants.map((p) => p.toString()));
    const newIds = memberIds.filter((id) => !existingSet.has(id));

    if (newIds.length === 0) {
        return getConversationById(userId, conversationId);
    }

    const newUsers = await User.find({ _id: { $in: newIds }, isDeleted: false }).select("_id name");
    newUsers.forEach((u) => {
        conv.participants.push(u._id);
        conv.unreadCount?.set(u._id.toString(), 0);
        conv.isArchived?.set(u._id.toString(), false);
    });

    if (encryptedGroupKeys) {
        Object.entries(encryptedGroupKeys).forEach(([uid, keyEntry]) => {
            conv.encryptedGroupKeys?.set(uid, keyEntry);
        });
    }

    await conv.save();
    return getConversationById(userId, conversationId);
};

const removeGroupMember = async (
    userId: string,
    conversationId: string,
    memberId: string
) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
        throw new AppError(httpStatus.NOT_FOUND, "Group conversation not found");
    }

    const isAdmin = conv.admins?.some((a) => a.toString() === userId);
    if (!isAdmin) {
        throw new AppError(httpStatus.FORBIDDEN, "Only group admins can remove members");
    }

    if (memberId === userId) {
        throw new AppError(httpStatus.BAD_REQUEST, "Use the leave endpoint to leave the group");
    }

    conv.participants = conv.participants.filter((p) => p.toString() !== memberId);
    conv.admins = (conv.admins || []).filter((a) => a.toString() !== memberId);
    conv.encryptedGroupKeys?.delete(memberId);

    await conv.save();
    return getConversationById(userId, conversationId);
};

const leaveGroup = async (userId: string, conversationId: string) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
        throw new AppError(httpStatus.NOT_FOUND, "Group conversation not found");
    }

    conv.participants = conv.participants.filter((p) => p.toString() !== userId);
    conv.admins = (conv.admins || []).filter((a) => a.toString() !== userId);
    conv.encryptedGroupKeys?.delete(userId);

    if (conv.participants.length < 2) {
        await Conversation.findByIdAndDelete(conversationId);
        return { deleted: true, conversationId };
    }

    // Ensure at least one admin remains
    if (conv.admins.length === 0 && conv.participants.length > 0) {
        conv.admins.push(conv.participants[0]);
    }

    await conv.save();
    return { deleted: false, conversationId };
};

const updateGroupKeys = async (
    userId: string,
    conversationId: string,
    encryptedGroupKeys: Record<string, IEncryptedGroupKeyEntry>,
    keyVersion?: number
) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
        throw new AppError(httpStatus.NOT_FOUND, "Group conversation not found");
    }

    const isMember = conv.participants.some((p) => p.toString() === userId);
    if (!isMember) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this group");
    }

    Object.entries(encryptedGroupKeys).forEach(([uid, entry]) => {
        conv.encryptedGroupKeys?.set(uid, entry);
    });
    if (keyVersion) {
        conv.keyVersion = keyVersion;
    } else {
        conv.keyVersion = (conv.keyVersion || 1) + 1;
    }

    await conv.save();
    return getConversationById(userId, conversationId);
};

const updateDisappearingTimer = async (
    userId: string,
    conversationId: string,
    disappearingSeconds: number
) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv) {
        throw new AppError(httpStatus.NOT_FOUND, "Conversation not found");
    }
    const isMember = conv.participants.some((p) => p.toString() === userId);
    if (!isMember) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this conversation");
    }

    conv.disappearingSeconds = Math.max(0, Number(disappearingSeconds) || 0);
    await conv.save();
    return getConversationById(userId, conversationId);
};

const getOrCreateGroupInviteCode = async (userId: string, conversationId: string) => {
    const conv = await Conversation.findById(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
        throw new AppError(httpStatus.NOT_FOUND, "Group conversation not found");
    }
    const isMember = conv.participants.some((p) => p.toString() === userId);
    if (!isMember) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not a member of this group");
    }

    if (!conv.inviteCode) {
        conv.inviteCode = `${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
        await conv.save();
    }

    return { inviteCode: conv.inviteCode, conversationId: conv._id };
};

const joinGroupByInviteCode = async (userId: string, inviteCode: string) => {
    const conv = await Conversation.findOne({ inviteCode, type: ConversationType.GROUP });
    if (!conv) {
        throw new AppError(httpStatus.NOT_FOUND, "Invalid or expired invite link");
    }

    const alreadyMember = conv.participants.some((p) => p.toString() === userId);
    if (!alreadyMember) {
        conv.participants.push(new Types.ObjectId(userId));
        conv.unreadCount?.set(userId, 0);
        conv.isArchived?.set(userId, false);
        await conv.save();
    }

    return getConversationById(userId, conv._id.toString());
};

export const ConversationService = {
    getUserConversations,
    getConversationById,
    createGroupConversation,
    updateGroupConversation,
    addGroupMembers,
    removeGroupMember,
    leaveGroup,
    updateGroupKeys,
    updateDisappearingTimer,
    getOrCreateGroupInviteCode,
    joinGroupByInviteCode,
    formatConversationForUser,
};
