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
exports.MessageController = void 0;
const CatchAsync_1 = require("../../utils/CatchAsync");
const sendResponse_1 = require("../../utils/sendResponse");
const http_status_codes_1 = __importDefault(require("http-status-codes"));
const message_service_1 = require("./message.service");
const socket_1 = require("../../socket/socket");
const sendMessage = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { receiverId, content } = req.body;
    const result = yield message_service_1.MessageService.sendMessage(decodedToken.userId, receiverId, content);
    // Emit socket event to receiver if online
    try {
        const io = (0, socket_1.getIO)();
        if (io) {
            const receiverSocketId = (0, socket_1.getOnlineUserSocketId)(receiverId);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('new-message', result);
            }
            else {
                console.log('⚠️ Receiver is offline');
            }
        }
        else {
            console.log('❌ IO instance is null/undefined');
        }
    }
    catch (error) {
        console.error('❌ Error emitting socket event:', error);
    }
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.CREATED,
        message: "Message sent successfully",
        data: result
    });
}));
const sendFileMessage = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { receiverId, messageType } = req.body;
    const file = req.file;
    if (!file) {
        return (0, sendResponse_1.sendResponse)(res, {
            success: false,
            statusCode: http_status_codes_1.default.BAD_REQUEST,
            message: "No file uploaded",
            data: null
        });
    }
    const result = yield message_service_1.MessageService.sendFileMessage(decodedToken.userId, receiverId, file, messageType);
    // Emit socket event to receiver
    try {
        const io = (0, socket_1.getIO)();
        if (io) {
            const receiverSocketId = (0, socket_1.getOnlineUserSocketId)(receiverId);
            if (receiverSocketId) {
                console.log('📤 Sending file message to:', receiverId);
                io.to(receiverSocketId).emit('new-message', result);
                console.log('✅ File message event emitted');
            }
        }
    }
    catch (error) {
        console.error('❌ Error emitting file message socket event:', error);
    }
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.CREATED,
        message: "File sent successfully",
        data: result
    });
}));
const getMessages = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { otherUserId } = req.params;
    const { page, limit } = req.query;
    const result = yield message_service_1.MessageService.getMessages(decodedToken.userId, otherUserId, page ? Number(page) : 1, limit ? Number(limit) : 50);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: "Messages retrieved successfully",
        data: result.data,
        meta: result.meta
    });
}));
const getConversations = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const result = yield message_service_1.MessageService.getConversations(decodedToken.userId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: "Conversations retrieved successfully",
        data: result
    });
}));
const markAsRead = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { conversationId } = req.body;
    const result = yield message_service_1.MessageService.markAsRead(decodedToken.userId, conversationId);
    // Emit socket event to notify the sender that messages were read
    try {
        const io = (0, socket_1.getIO)();
        if (io) {
            // Get the conversation to find the other user
            const Conversation = require('./conversation.model').default;
            const conversation = yield Conversation.findById(conversationId);
            if (conversation) {
                const otherUserId = conversation.participants.find((p) => p.toString() !== decodedToken.userId);
                if (otherUserId) {
                    const otherUserSocketId = (0, socket_1.getOnlineUserSocketId)(otherUserId.toString());
                    if (otherUserSocketId) {
                        io.to(otherUserSocketId).emit('messages-read', {
                            conversationId,
                            readBy: decodedToken.userId
                        });
                    }
                }
            }
        }
    }
    catch (error) {
        console.error('❌ Error emitting messages-read event:', error);
    }
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const deleteMessage = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { messageId } = req.params;
    const result = yield message_service_1.MessageService.deleteMessage(decodedToken.userId, messageId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
exports.MessageController = {
    sendMessage,
    sendFileMessage,
    getMessages,
    getConversations,
    markAsRead,
    deleteMessage
};
