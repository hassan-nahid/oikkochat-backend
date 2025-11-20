import { Server as SocketIOServer, Socket } from "socket.io";
import { Server as HTTPServer } from "http";
import { MessageService } from "../modules/message/message.service";
import { User } from "../modules/user/user.model";
import { MessageType, MessageStatus } from "../modules/message/message.interface";
import jwt from "jsonwebtoken";
import { envVars } from "../config/env";

// Store online users
const onlineUsers = new Map<string, string>(); // userId -> socketId

// Store typing status with timeout
const typingTimeouts = new Map<string, NodeJS.Timeout>(); // userId-receiverId -> timeout

let io: SocketIOServer;

export const initializeSocket = (httpServer: HTTPServer) => {
    io = new SocketIOServer(httpServer, {
        cors: {
            origin: envVars.FRONTEND_URL,
            credentials: true,
        },
    });

    // Socket authentication middleware
    io.use(async (socket: any, next: any) => {
        try {
            const token = socket.handshake.auth.token;

            if (!token) {
                return next(new Error("Authentication error"));
            }

            const decoded = jwt.verify(token, envVars.JWT_ACCESS_SECRET) as jwt.JwtPayload;

            if (!decoded || !decoded.userId) {
                return next(new Error("Authentication error"));
            }

            // Attach user info to socket
            socket.data.userId = decoded.userId;
            next();
        } catch (error) {
            next(new Error("Authentication error"));
        }
    });

    io.on("connection", async (socket: Socket) => {
        const userId = socket.data.userId;

        // eslint-disable-next-line no-console

        // Add user to online users
        onlineUsers.set(userId, socket.id);
        console.log(`✅ User ${userId} connected with socket ${socket.id}`);
        console.log(`📊 Total online users: ${onlineUsers.size}`);

        // Update user online status in database
        await User.findByIdAndUpdate(userId, {
            isOnline: true,
            lastSeen: new Date(),
        });

        // Notify all friends that user is online
        const user = await User.findById(userId).select("friends");
        if (user?.friends) {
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
        if (user?.friends) {
            const onlineFriendsList = user.friends
                .map(f => f.toString())
                .filter(fId => onlineUsers.has(fId));

            socket.emit("online-friends-list", {
                onlineFriends: onlineFriendsList
            });
        }

        // Handle send message event
        socket.on("send-message", async (data: {
            receiverId: string;
            content: string;
        }) => {
            try {
                const message = await MessageService.sendMessage(
                    userId,
                    data.receiverId,
                    data.content
                );

                // Send to sender (confirmation)
                socket.emit("message-sent", message);

                // Send to receiver if online
                const receiverSocketId = onlineUsers.get(data.receiverId);
                if (receiverSocketId) {
                    io.to(receiverSocketId).emit("new-message", message);

                    // Auto-mark as delivered if receiver is online
                    setTimeout(async () => {
                        const { Message } = await import("../modules/message/message.model");
                        await Message.findByIdAndUpdate(message._id, {
                            status: MessageStatus.DELIVERED
                        });

                        socket.emit("message-status-update", {
                            messageId: message._id,
                            status: MessageStatus.DELIVERED
                        });
                    }, 100);
                }
            } catch (error: any) {
                socket.emit("error", { message: error.message });
            }
        });

        // Handle typing event with auto-stop after 3 seconds
        socket.on("typing", (data: { receiverId: string }) => {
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
        socket.on("stop-typing", (data: { receiverId: string }) => {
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
        socket.on("message-delivered", async (data: { messageId: string }) => {
            try {
                const { Message } = await import("../modules/message/message.model");
                const message = await Message.findByIdAndUpdate(
                    data.messageId,
                    { status: MessageStatus.DELIVERED },
                    { new: true }
                );

                if (message) {
                    const senderSocketId = onlineUsers.get(message.sender.toString());
                    if (senderSocketId) {
                        io.to(senderSocketId).emit("message-status-update", {
                            messageId: data.messageId,
                            status: MessageStatus.DELIVERED,
                        });
                    }
                }
            } catch (error: any) {
                socket.emit("error", { message: error.message });
            }
        });

        // Handle message read event
        socket.on("message-read", async (data: { conversationId: string }) => {
            try {
                await MessageService.markAsRead(userId, data.conversationId);

                // Notify sender
                const { Message } = await import("../modules/message/message.model");
                const messages = await Message.find({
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
            } catch (error: any) {
                socket.emit("error", { message: error.message });
            }
        });

        // Handle get online status of specific user
        socket.on("check-user-online", (data: { userId: string }) => {
            const isOnline = onlineUsers.has(data.userId);
            socket.emit("user-online-status", {
                userId: data.userId,
                isOnline,
            });
        });

        // WebRTC Signaling Events
        socket.on("call-user", (data: { userToCall: string; signalData: any; from: string; name: string; callType: 'video' | 'audio' }) => {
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
            } else {
                console.log(`❌ User ${data.userToCall} not found in online users`);
            }
        });

        socket.on("answer-call", (data: { to: string; signal: any }) => {
            console.log(`📞 Call answered by ${userId} to ${data.to}`);
            console.log(`📊 Current onlineUsers:`, Array.from(onlineUsers.entries()));
            console.log(`🔍 Looking for caller ${data.to} in onlineUsers`);

            const callerSocketId = onlineUsers.get(data.to);
            if (callerSocketId) {
                io.to(callerSocketId).emit("call-accepted", data.signal);
                console.log(`✅ Answer signal sent to ${callerSocketId}`);
            } else {
                console.log(`❌ Caller ${data.to} not found in online users`);
                console.log(`❌ Available user IDs:`, Array.from(onlineUsers.keys()));
            }
        });

        socket.on("ice-candidate", (data: { to: string; candidate: any }) => {
            const targetSocketId = onlineUsers.get(data.to);
            if (targetSocketId) {
                io.to(targetSocketId).emit("ice-candidate", { candidate: data.candidate });
            }
        });

        socket.on("end-call", (data: { to: string }) => {
            console.log(`📞 Call ended by ${userId} for ${data.to}`);
            const targetSocketId = onlineUsers.get(data.to);
            if (targetSocketId) {
                io.to(targetSocketId).emit("end-call");
            }
        });

        // Handle disconnect
        socket.on("disconnect", async () => {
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
            await User.findByIdAndUpdate(userId, {
                isOnline: false,
                lastSeen,
            });

            // Notify all friends that user is offline
            const user = await User.findById(userId).select("friends");
            if (user?.friends) {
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
        });
    });

    return io;
};

export const getOnlineUsers = () => {
    return Array.from(onlineUsers.keys());
};

export const getIO = () => io;

export const getOnlineUserSocketId = (userId: string) => {
    return onlineUsers.get(userId);
};
