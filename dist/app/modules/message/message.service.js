"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageService = void 0;
const AppError_1 = __importDefault(require("../../errorHelpers/AppError"));
const http_status_codes_1 = __importDefault(require("http-status-codes"));
const message_model_1 = require("./message.model");
const conversation_model_1 = require("../conversation/conversation.model");
const message_interface_1 = require("./message.interface");
const user_model_1 = require("../user/user.model");
// Get or create conversation between two users
const getOrCreateConversation = (userId1, userId2) => __awaiter(void 0, void 0, void 0, function* () {
    // Find existing conversation
    let conversation = yield conversation_model_1.Conversation.findOne({
        participants: { $all: [userId1, userId2] }
    });
    // If no conversation exists, create one
    if (!conversation) {
        conversation = yield conversation_model_1.Conversation.create({
            participants: [userId1, userId2],
            unreadCount: {
                [userId1]: 0,
                [userId2]: 0
            },
            isArchived: {
                [userId1]: false,
                [userId2]: false
            }
        });
    }
    return conversation;
});
// Send text message
const sendMessage = (senderId, receiverId, content) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    // Verify both users exist and are friends
    const [sender, receiver] = yield Promise.all([
        user_model_1.User.findById(senderId),
        user_model_1.User.findById(receiverId)
    ]);
    if (!sender || !receiver) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if they are friends
    if (!((_a = sender.friends) === null || _a === void 0 ? void 0 : _a.includes(receiverId))) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "You can only message your friends");
    }
    // Check if blocked
    if (((_b = sender.blockedUsers) === null || _b === void 0 ? void 0 : _b.includes(receiverId)) || ((_c = receiver.blockedUsers) === null || _c === void 0 ? void 0 : _c.includes(senderId))) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "Cannot send message");
    }
    // Get or create conversation
    const conversation = yield getOrCreateConversation(senderId, receiverId);
    // Create message
    const message = yield message_model_1.Message.create({
        conversationId: conversation._id,
        sender: senderId,
        receiver: receiverId,
        messageType: message_interface_1.MessageType.TEXT,
        content,
        status: message_interface_1.MessageStatus.SENT
    });
    // Update conversation
    yield conversation_model_1.Conversation.findByIdAndUpdate(conversation._id, {
        lastMessage: message._id,
        lastMessageAt: new Date(),
        $inc: { [`unreadCount.${receiverId}`]: 1 }
    });
    // Populate sender info
    yield message.populate('sender', 'name username picture');
    return message;
});
// Send file message
const sendFileMessage = (senderId, receiverId, file, messageType) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    // Verify both users exist and are friends
    const [sender, receiver] = yield Promise.all([
        user_model_1.User.findById(senderId),
        user_model_1.User.findById(receiverId)
    ]);
    if (!sender || !receiver) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    if (!((_a = sender.friends) === null || _a === void 0 ? void 0 : _a.includes(receiverId))) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "You can only message your friends");
    }
    if (((_b = sender.blockedUsers) === null || _b === void 0 ? void 0 : _b.includes(receiverId)) || ((_c = receiver.blockedUsers) === null || _c === void 0 ? void 0 : _c.includes(senderId))) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "Cannot send message");
    }
    // File is already uploaded to Cloudinary by multer CloudinaryStorage
    // Get the URL from the file object
    const fileUrl = file.path || file.url;
    if (!fileUrl) {
        throw new AppError_1.default(http_status_codes_1.default.INTERNAL_SERVER_ERROR, "File upload failed");
    }
    // Get or create conversation
    const conversation = yield getOrCreateConversation(senderId, receiverId);
    // Create message
    const message = yield message_model_1.Message.create({
        conversationId: conversation._id,
        sender: senderId,
        receiver: receiverId,
        messageType,
        fileUrl: fileUrl,
        fileName: file.originalname,
        fileSize: file.size,
        status: message_interface_1.MessageStatus.SENT
    });
    // Update conversation
    yield conversation_model_1.Conversation.findByIdAndUpdate(conversation._id, {
        lastMessage: message._id,
        lastMessageAt: new Date(),
        $inc: { [`unreadCount.${receiverId}`]: 1 }
    });
    yield message.populate('sender', 'name username picture');
    return message;
});
// Get messages in a conversation
const getMessages = (userId_1, otherUserId_1, ...args_1) => __awaiter(void 0, [userId_1, otherUserId_1, ...args_1], void 0, function* (userId, otherUserId, page = 1, limit = 50) {
    // Check if conversation exists
    const conversation = yield conversation_model_1.Conversation.findOne({
        participants: { $all: [userId, otherUserId] }
    });
    if (!conversation) {
        return {
            data: [],
            meta: {
                page,
                limit,
                total: 0,
                totalPage: 0
            }
        };
    }
    const skip = (page - 1) * limit;
    // Get messages
    const messages = yield message_model_1.Message.find({
        conversationId: conversation._id,
        deletedBy: { $ne: userId }
    })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender', 'name username picture')
        .populate('receiver', 'name username picture')
        .lean();
    const total = yield message_model_1.Message.countDocuments({
        conversationId: conversation._id,
        deletedBy: { $ne: userId }
    });
    // Reverse to show oldest first
    messages.reverse();
    return {
        data: messages,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.ceil(total / limit)
        }
    };
});
// Get all conversations for a user
const getConversations = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        // Simple query - just find conversations where user is a participant
        const conversations = yield conversation_model_1.Conversation.find({
            participants: userId
        })
            .sort({ lastMessageAt: -1 })
            .populate({
            path: 'participants',
            select: 'name username picture isOnline lastSeen'
        })
            .populate({
            path: 'lastMessage',
            select: 'content messageType createdAt sender'
        })
            .lean()
            .exec();
        // If no conversations, return empty array
        if (!conversations || conversations.length === 0) {
            return [];
        }
        // Format response
        const formattedConversations = conversations.map(conv => {
            // Find the other user (not the current user)
            const participants = conv.participants;
            const otherUser = participants.find((p) => p && p._id && p._id.toString() !== userId.toString());
            // Get unread count for this user - handle both Map and Object
            let unreadCount = 0;
            if (conv.unreadCount) {
                if (conv.unreadCount instanceof Map) {
                    unreadCount = conv.unreadCount.get(userId) || 0;
                }
                else {
                    const unreadObj = conv.unreadCount;
                    unreadCount = unreadObj[userId] || 0;
                }
            }
            return {
                _id: conv._id,
                otherUser,
                lastMessage: conv.lastMessage || null,
                lastMessageAt: conv.lastMessageAt || conv.createdAt,
                unreadCount,
                createdAt: conv.createdAt,
                updatedAt: conv.updatedAt
            };
        });
        return formattedConversations;
    }
    catch (error) {
        console.error('❌ Error in getConversations:', error.message);
        console.error('Full error:', error);
        // Don't throw, just return empty array
        return [];
    }
});
// Mark messages as read
const markAsRead = (userId, conversationId) => __awaiter(void 0, void 0, void 0, function* () {
    const conversation = yield conversation_model_1.Conversation.findOne({
        _id: conversationId,
        participants: userId
    });
    if (!conversation) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "Conversation not found");
    }
    // Update all unread messages where current user is the receiver
    const result = yield message_model_1.Message.updateMany({
        conversationId,
        receiver: userId,
        status: { $in: [message_interface_1.MessageStatus.SENT, message_interface_1.MessageStatus.DELIVERED] } // Update SENT or DELIVERED to READ
    }, {
        $set: {
            status: message_interface_1.MessageStatus.READ,
            readAt: new Date()
        }
    });
    console.log(`✅ Marked ${result.modifiedCount} messages as READ for user ${userId} in conversation ${conversationId}`);
    // Reset unread count for this user in the conversation
    yield conversation_model_1.Conversation.findByIdAndUpdate(conversationId, {
        [`unreadCount.${userId}`]: 0
    });
    return { message: "Messages marked as read", updatedCount: result.modifiedCount };
});
// Delete message for user
const deleteMessage = (userId, messageId) => __awaiter(void 0, void 0, void 0, function* () {
    const message = yield message_model_1.Message.findById(messageId);
    if (!message) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "Message not found");
    }
    // Check if user is part of the conversation
    if (message.sender.toString() !== userId && message.receiver.toString() !== userId) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "Unauthorized");
    }
    // Add user to deletedBy array
    yield message_model_1.Message.findByIdAndUpdate(messageId, {
        $addToSet: { deletedBy: userId }
    });
    return { message: "Message deleted" };
});
exports.MessageService = {
    sendMessage,
    sendFileMessage,
    getMessages,
    getConversations,
    markAsRead,
    deleteMessage,
    getOrCreateConversation
};
