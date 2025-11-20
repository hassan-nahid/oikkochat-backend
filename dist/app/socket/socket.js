"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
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
exports.getOnlineUserSocketId = exports.getIO = exports.getOnlineUsers = exports.initializeSocket = void 0;
const socket_io_1 = require("socket.io");
const message_service_1 = require("../modules/message/message.service");
const user_model_1 = require("../modules/user/user.model");
const message_interface_1 = require("../modules/message/message.interface");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
// Store online users
const onlineUsers = new Map(); // userId -> socketId
// Store typing status with timeout
const typingTimeouts = new Map(); // userId-receiverId -> timeout
let io;
const initializeSocket = (httpServer) => {
    io = new socket_io_1.Server(httpServer, {
        cors: {
            origin: env_1.envVars.FRONTEND_URL,
            credentials: true,
        },
    });
    // Socket authentication middleware
    io.use((socket, next) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            const token = socket.handshake.auth.token;
            if (!token) {
                return next(new Error("Authentication error"));
            }
            const decoded = jsonwebtoken_1.default.verify(token, env_1.envVars.JWT_ACCESS_SECRET);
            if (!decoded || !decoded.userId) {
                return next(new Error("Authentication error"));
            }
            // Attach user info to socket
            socket.data.userId = decoded.userId;
            next();
        }
        catch (error) {
            next(new Error("Authentication error"));
        }
    }));
    io.on("connection", (socket) => __awaiter(void 0, void 0, void 0, function* () {
        const userId = socket.data.userId;
        // eslint-disable-next-line no-console
        // Add user to online users
        onlineUsers.set(userId, socket.id);
        console.log(`✅ User ${userId} connected with socket ${socket.id}`);
        console.log(`📊 Total online users: ${onlineUsers.size}`);
        // Update user online status in database
        yield user_model_1.User.findByIdAndUpdate(userId, {
            isOnline: true,
            lastSeen: new Date(),
        });
        // Notify all friends that user is online
        const user = yield user_model_1.User.findById(userId).select("friends");
        if (user === null || user === void 0 ? void 0 : user.friends) {
            user.friends.forEach((friendId) => {
                const friendSocketId = onlineUsers.get(friendId.toString());
                if (friendSocketId) {
                    io.to(friendSocketId).emit("user-online", {
                        userId,
                        timestamp: new Date()
                    });
                }
            });
        }
        // Join user to their own room
        socket.join(userId);
        // Send current online friends list to the connected user
        if (user === null || user === void 0 ? void 0 : user.friends) {
            const onlineFriendsList = user.friends
                .map(f => f.toString())
                .filter(fId => onlineUsers.has(fId));
            socket.emit("online-friends-list", {
                onlineFriends: onlineFriendsList
            });
        }
        // Handle send message event
        socket.on("send-message", (data) => __awaiter(void 0, void 0, void 0, function* () {
            try {
                const message = yield message_service_1.MessageService.sendMessage(userId, data.receiverId, data.content);
                // Send to sender (confirmation)
                socket.emit("message-sent", message);
                // Send to receiver if online
                const receiverSocketId = onlineUsers.get(data.receiverId);
                if (receiverSocketId) {
                    io.to(receiverSocketId).emit("new-message", message);
                    // Auto-mark as delivered if receiver is online
                    setTimeout(() => __awaiter(void 0, void 0, void 0, function* () {
                        const { Message } = yield Promise.resolve().then(() => __importStar(require("../modules/message/message.model")));
                        yield Message.findByIdAndUpdate(message._id, {
                            status: message_interface_1.MessageStatus.DELIVERED
                        });
                        socket.emit("message-status-update", {
                            messageId: message._id,
                            status: message_interface_1.MessageStatus.DELIVERED
                        });
                    }), 100);
                }
            }
            catch (error) {
                socket.emit("error", { message: error.message });
            }
        }));
        // Handle typing event with auto-stop after 3 seconds
        socket.on("typing", (data) => {
            const receiverSocketId = onlineUsers.get(data.receiverId);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit("user-typing", {
                    userId,
                    timestamp: new Date()
                });
                // Clear existing timeout
                const timeoutKey = `${userId}-${data.receiverId}`;
                const existingTimeout = typingTimeouts.get(timeoutKey);
                if (existingTimeout) {
                    clearTimeout(existingTimeout);
                }
                // Auto-stop typing after 3 seconds of inactivity
                const timeout = setTimeout(() => {
                    if (receiverSocketId) {
                        io.to(receiverSocketId).emit("user-stop-typing", {
                            userId,
                            timestamp: new Date()
                        });
                    }
                    typingTimeouts.delete(timeoutKey);
                }, 3000);
                typingTimeouts.set(timeoutKey, timeout);
            }
        });
        // Handle stop typing event
        socket.on("stop-typing", (data) => {
            const receiverSocketId = onlineUsers.get(data.receiverId);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit("user-stop-typing", {
                    userId,
                    timestamp: new Date()
                });
            }
            // Clear timeout
            const timeoutKey = `${userId}-${data.receiverId}`;
            const existingTimeout = typingTimeouts.get(timeoutKey);
            if (existingTimeout) {
                clearTimeout(existingTimeout);
                typingTimeouts.delete(timeoutKey);
            }
        });
        // Handle message delivered event
        socket.on("message-delivered", (data) => __awaiter(void 0, void 0, void 0, function* () {
            try {
                const { Message } = yield Promise.resolve().then(() => __importStar(require("../modules/message/message.model")));
                const message = yield Message.findByIdAndUpdate(data.messageId, { status: message_interface_1.MessageStatus.DELIVERED }, { new: true });
                if (message) {
                    const senderSocketId = onlineUsers.get(message.sender.toString());
                    if (senderSocketId) {
                        io.to(senderSocketId).emit("message-status-update", {
                            messageId: data.messageId,
                            status: message_interface_1.MessageStatus.DELIVERED,
                        });
                    }
                }
            }
            catch (error) {
                socket.emit("error", { message: error.message });
            }
        }));
        // Handle message read event
        socket.on("message-read", (data) => __awaiter(void 0, void 0, void 0, function* () {
            try {
                yield message_service_1.MessageService.markAsRead(userId, data.conversationId);
                // Notify sender
                const { Message } = yield Promise.resolve().then(() => __importStar(require("../modules/message/message.model")));
                const messages = yield Message.find({
                    conversationId: data.conversationId,
                    receiver: userId,
                }).select("sender");
                if (messages.length > 0) {
                    const senderId = messages[0].sender.toString();
                    const senderSocketId = onlineUsers.get(senderId);
                    if (senderSocketId) {
                        io.to(senderSocketId).emit("messages-read", {
                            conversationId: data.conversationId,
                            readBy: userId,
                            timestamp: new Date()
                        });
                    }
                }
            }
            catch (error) {
                socket.emit("error", { message: error.message });
            }
        }));
        // Handle get online status of specific user
        socket.on("check-user-online", (data) => {
            const isOnline = onlineUsers.has(data.userId);
            socket.emit("user-online-status", {
                userId: data.userId,
                isOnline,
            });
        });
        // WebRTC Signaling Events
        socket.on("call-user", (data) => {
            console.log(`📞 Call initiated from ${data.from} to ${data.userToCall}`);
            const receiverSocketId = onlineUsers.get(data.userToCall);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit("call-user", {
                    signal: data.signalData,
                    from: data.from,
                    name: data.name,
                    callType: data.callType
                });
                console.log(`✅ Call signal sent to ${receiverSocketId}`);
            }
            else {
                console.log(`❌ User ${data.userToCall} not found in online users`);
            }
        });
        socket.on("answer-call", (data) => {
            console.log(`📞 Call answered by ${userId} to ${data.to}`);
            console.log(`📊 Current onlineUsers:`, Array.from(onlineUsers.entries()));
            console.log(`🔍 Looking for caller ${data.to} in onlineUsers`);
            const callerSocketId = onlineUsers.get(data.to);
            if (callerSocketId) {
                io.to(callerSocketId).emit("call-accepted", data.signal);
                console.log(`✅ Answer signal sent to ${callerSocketId}`);
            }
            else {
                console.log(`❌ Caller ${data.to} not found in online users`);
                console.log(`❌ Available user IDs:`, Array.from(onlineUsers.keys()));
            }
        });
        socket.on("ice-candidate", (data) => {
            const targetSocketId = onlineUsers.get(data.to);
            if (targetSocketId) {
                io.to(targetSocketId).emit("ice-candidate", { candidate: data.candidate });
            }
        });
        socket.on("end-call", (data) => {
            console.log(`📞 Call ended by ${userId} for ${data.to}`);
            const targetSocketId = onlineUsers.get(data.to);
            if (targetSocketId) {
                io.to(targetSocketId).emit("end-call");
            }
        });
        // Handle disconnect
        socket.on("disconnect", () => __awaiter(void 0, void 0, void 0, function* () {
            console.log(`👋 User ${userId} disconnecting from socket ${socket.id}`);
            // Remove user from online users
            onlineUsers.delete(userId);
            console.log(`✅ User ${userId} removed from onlineUsers`);
            console.log(`📊 Total online users: ${onlineUsers.size}`);
            // Clear any typing timeouts for this user
            typingTimeouts.forEach((timeout, key) => {
                if (key.startsWith(`${userId}-`)) {
                    clearTimeout(timeout);
                    typingTimeouts.delete(key);
                }
            });
            // Update user offline status in database
            const lastSeen = new Date();
            yield user_model_1.User.findByIdAndUpdate(userId, {
                isOnline: false,
                lastSeen,
            });
            // Notify all friends that user is offline
            const user = yield user_model_1.User.findById(userId).select("friends");
            if (user === null || user === void 0 ? void 0 : user.friends) {
                user.friends.forEach((friendId) => {
                    const friendSocketId = onlineUsers.get(friendId.toString());
                    if (friendSocketId) {
                        io.to(friendSocketId).emit("user-offline", {
                            userId,
                            lastSeen,
                        });
                    }
                });
            }
        }));
    }));
    return io;
};
exports.initializeSocket = initializeSocket;
const getOnlineUsers = () => {
    return Array.from(onlineUsers.keys());
};
exports.getOnlineUsers = getOnlineUsers;
const getIO = () => io;
exports.getIO = getIO;
const getOnlineUserSocketId = (userId) => {
    return onlineUsers.get(userId);
};
exports.getOnlineUserSocketId = getOnlineUserSocketId;
