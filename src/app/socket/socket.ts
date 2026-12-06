import { Server as SocketIOServer, Socket } from "socket.io";
import { Server as HTTPServer } from "http";
import jwt from "jsonwebtoken";
import { MessageService } from "../modules/message/message.service";
import { User } from "../modules/user/user.model";
import { Conversation } from "../modules/conversation/conversation.model";
import { Message } from "../modules/message/message.model";
import { MessageStatus, MessageType, IMessageEncryption } from "../modules/message/message.interface";
import { envVars } from "../config/env";
import { logger } from "../utils/logger";
import { sendPushToUsers } from "../utils/webPush";

// Multi-device online presence: userId -> Set<socketId>
const onlineUsers = new Map<string, Set<string>>();

// Typing timeouts: `${userId}-${targetId}` -> timeout
const typingTimeouts = new Map<string, NodeJS.Timeout>();

// Grace timers for active calls during brief mobile Wi-Fi/4G switches: userId -> timeout
const callDisconnectGraceTimers = new Map<string, NodeJS.Timeout>();

// Active 1-on-1 calls for automatic call logging + replay when callee opens app from push notification
const activeDirectCalls = new Map<
    string,
    {
        callerId: string;
        calleeId: string;
        callType: "video" | "audio";
        startedAt: number;
        answeredAt?: number;
        signal?: unknown;
        from?: string;
        name?: string;
        picture?: string;
        queuedIceCandidates?: unknown[];
    }
>();

const getCallKey = (a: string, b: string) => [a, b].sort().join(":");

const persistCallLog = async (params: {
    callerId: string;
    calleeId: string;
    callType: "video" | "audio";
    outcome: "completed" | "missed" | "declined";
    durationSec?: number;
}) => {
    try {
        const message = await MessageService.sendMessage(params.callerId, {
            receiverId: params.calleeId,
            messageType: MessageType.CALL,
            content: JSON.stringify({
                callType: params.callType,
                outcome: params.outcome,
                duration: params.durationSec || 0,
            }),
        });

        const convId = message.conversationId.toString();
        joinUsersToConversationRoom(convId, [params.callerId, params.calleeId]);
        emitToUser(params.callerId, "new-message", message);
        emitToUser(params.calleeId, "new-message", message);
    } catch {
        // Non-blocking call log
    }
};

// Active group call rooms: conversationId -> Map<userId, { name: string; picture?: string; socketId: string }>
const groupCallRooms = new Map<
    string,
    Map<string, { userId: string; name: string; picture?: string; socketId: string }>
>();

let io: SocketIOServer;

export const emitToUser = (userId: string, event: string, payload: unknown) => {
    if (!io) return;
    io.to(`user:${userId}`).emit(event, payload);
};

export const emitToConversation = (
    conversationId: string,
    event: string,
    payload: unknown,
    excludeUserId?: string
) => {
    if (!io) return;
    const room = `conversation:${conversationId}`;
    if (excludeUserId) {
        io.to(room).except(`user:${excludeUserId}`).emit(event, payload);
    } else {
        io.to(room).emit(event, payload);
    }
};

export const joinUsersToConversationRoom = (conversationId: string, userIds: string[]) => {
    if (!io) return;
    const room = `conversation:${conversationId}`;
    userIds.forEach((uid) => {
        const sockets = onlineUsers.get(uid);
        if (sockets) {
            sockets.forEach((sid) => {
                const s = io.sockets.sockets.get(sid);
                if (s) s.join(room);
            });
        }
    });
};

const SOCKET_ALLOWED_ORIGINS = [
    envVars.FRONTEND_URL,
    "capacitor://localhost",
    "ionic://localhost",
    "https://localhost",
    "http://localhost",
].filter(Boolean);

export const initializeSocket = (httpServer: HTTPServer) => {
    io = new SocketIOServer(httpServer, {
        cors: {
            origin: envVars.NODE_ENV === "development" ? true : SOCKET_ALLOWED_ORIGINS,
            credentials: true,
        },
    });

    // Socket JWT authentication middleware
    io.use(async (socket: Socket, next) => {
        try {
            const token = socket.handshake.auth?.token;
            if (!token) {
                return next(new Error("Authentication error"));
            }

            const decoded = jwt.verify(token, envVars.JWT_ACCESS_SECRET) as jwt.JwtPayload;
            if (!decoded || !decoded.userId) {
                return next(new Error("Authentication error"));
            }

            socket.data.userId = decoded.userId;
            next();
        } catch {
            next(new Error("Authentication error"));
        }
    });

    io.on("connection", async (socket: Socket) => {
        const userId: string = socket.data.userId;

        // Track multi-device sockets
        const existingSockets = onlineUsers.get(userId) || new Set<string>();
        const wasOffline = existingSockets.size === 0;
        existingSockets.add(socket.id);
        onlineUsers.set(userId, existingSockets);

        // Cancel any pending call-disconnect grace timer if user reconnected quickly
        const pendingGraceTimer = callDisconnectGraceTimers.get(userId);
        if (pendingGraceTimer) {
            clearTimeout(pendingGraceTimer);
            callDisconnectGraceTimers.delete(userId);
        }

        // Join personal rooms (both `user:<id>` and raw `<id>` for backward compatibility)
        socket.join(`user:${userId}`);
        socket.join(userId);

        // If someone is currently ringing this user (e.g. user just tapped Push Notification to open app),
        // immediately replay the pending incoming call screen & queued ICE candidates!
        for (const [callKey, call] of activeDirectCalls.entries()) {
            const ageMs = Date.now() - call.startedAt;
            if (call.calleeId === userId && !call.answeredAt && call.signal && ageMs < 65_000) {
                socket.emit("call-user", {
                    signal: call.signal,
                    from: call.from || call.callerId,
                    name: call.name || "Caller",
                    picture: call.picture,
                    callType: call.callType,
                });
                if (call.queuedIceCandidates?.length) {
                    call.queuedIceCandidates.forEach((candidate) => {
                        socket.emit("ice-candidate", {
                            from: call.callerId,
                            candidate,
                        });
                    });
                }
                break;
            } else if (!call.answeredAt && ageMs >= 65_000) {
                activeDirectCalls.delete(callKey);
            }
        }

        // Join all conversation rooms this user belongs to
        const userConversations = await Conversation.find({ participants: userId }).select("_id").lean();
        userConversations.forEach((conv) => {
            socket.join(`conversation:${conv._id.toString()}`);
        });

        logger.debug("Socket connected", { userId, socketId: socket.id, devices: existingSockets.size });

        if (wasOffline) {
            await User.findByIdAndUpdate(userId, {
                isOnline: true,
                lastSeen: new Date(),
            });
        }

        const user = await User.findById(userId).select("friends name picture").lean();
        if (user?.friends) {
            if (wasOffline) {
                user.friends.forEach((friendId) => {
                    emitToUser(friendId.toString(), "user-online", {
                        userId,
                        timestamp: new Date(),
                    });
                });
            }

            const onlineFriendsList = user.friends
                .map((f) => f.toString())
                .filter((fId) => onlineUsers.has(fId));

            socket.emit("online-friends-list", {
                onlineFriends: onlineFriendsList,
            });
        }

        // Allow client to join a newly created conversation room (verified participant only)
        socket.on("join-conversation", async (data: { conversationId: string }) => {
            if (!data?.conversationId) return;
            try {
                const isMember = await Conversation.exists({
                    _id: data.conversationId,
                    participants: userId,
                });
                if (isMember) {
                    socket.join(`conversation:${data.conversationId}`);
                }
            } catch {
                // Ignore malformed conversationId
            }
        });

        // Unified send-message (supports both direct & group + E2EE + replyTo)
        socket.on(
            "send-message",
            async (data: {
                receiverId?: string;
                conversationId?: string;
                content: string;
                replyTo?: string;
                isEncrypted?: boolean;
                encryption?: IMessageEncryption;
                tempId?: string;
            }) => {
                try {
                    const message = await MessageService.sendMessage(userId, {
                        receiverId: data.receiverId,
                        conversationId: data.conversationId,
                        content: data.content,
                        replyTo: data.replyTo,
                        isEncrypted: data.isEncrypted,
                        encryption: data.encryption,
                    });

                    const convId = message.conversationId.toString();
                    socket.join(`conversation:${convId}`);

                    // Confirm to sender (and sync sender's other devices)
                    socket.emit("message-sent", { ...message.toObject(), tempId: data.tempId });
                    emitToConversation(convId, "new-message", message, userId);

                    if (data.receiverId) {
                        // Ensure direct receiver gets it even if they haven't joined the room yet
                        joinUsersToConversationRoom(convId, [data.receiverId]);
                        if (onlineUsers.has(data.receiverId)) {
                            await Message.findByIdAndUpdate(message._id, {
                                status: MessageStatus.DELIVERED,
                            });
                            emitToUser(userId, "message-status-update", {
                                messageId: message._id,
                                conversationId: convId,
                                status: MessageStatus.DELIVERED,
                            });
                        }
                    }
                } catch (error: any) {
                    socket.emit("error", { message: error.message });
                }
            }
        );

        // Typing indicator (emits to both conversation room and direct receiver so it never misses)
        socket.on("typing", (data: { receiverId?: string; conversationId?: string }) => {
            const targetKey = data.conversationId || data.receiverId;
            if (!targetKey) return;

            const payload = {
                userId,
                userName: user?.name,
                conversationId: data.conversationId,
                timestamp: new Date(),
            };

            if (data.conversationId) {
                emitToConversation(data.conversationId, "user-typing", payload, userId);
            }
            if (data.receiverId) {
                emitToUser(data.receiverId, "user-typing", payload);
            }

            const timeoutKey = `${userId}-${targetKey}`;
            const existingTimeout = typingTimeouts.get(timeoutKey);
            if (existingTimeout) clearTimeout(existingTimeout);

            const timeout = setTimeout(() => {
                if (data.conversationId) {
                    emitToConversation(data.conversationId, "user-stop-typing", payload, userId);
                }
                if (data.receiverId) {
                    emitToUser(data.receiverId, "user-stop-typing", payload);
                }
                typingTimeouts.delete(timeoutKey);
            }, 3000);

            typingTimeouts.set(timeoutKey, timeout);
        });

        socket.on("stop-typing", (data: { receiverId?: string; conversationId?: string }) => {
            const targetKey = data.conversationId || data.receiverId;
            if (!targetKey) return;

            const payload = {
                userId,
                conversationId: data.conversationId,
                timestamp: new Date(),
            };

            if (data.conversationId) {
                emitToConversation(data.conversationId, "user-stop-typing", payload, userId);
            }
            if (data.receiverId) {
                emitToUser(data.receiverId, "user-stop-typing", payload);
            }

            const timeoutKey = `${userId}-${targetKey}`;
            const existingTimeout = typingTimeouts.get(timeoutKey);
            if (existingTimeout) {
                clearTimeout(existingTimeout);
                typingTimeouts.delete(timeoutKey);
            }
        });

        // Message delivered (only non-sender participants of the conversation may mark delivered)
        socket.on("message-delivered", async (data: { messageId: string }) => {
            if (!data?.messageId) return;
            try {
                const existing = await Message.findById(data.messageId).select("sender conversationId status");
                if (!existing || existing.sender.toString() === userId) return;

                const isMember = await Conversation.exists({
                    _id: existing.conversationId,
                    participants: userId,
                });
                if (!isMember) return;

                if (existing.status === MessageStatus.SENT) {
                    existing.status = MessageStatus.DELIVERED;
                    await existing.save();
                }

                emitToUser(existing.sender.toString(), "message-status-update", {
                    messageId: data.messageId,
                    conversationId: existing.conversationId.toString(),
                    status: MessageStatus.DELIVERED,
                });
            } catch (error: any) {
                socket.emit("error", { message: error.message });
            }
        });

        // Message read (works for both direct & group)
        socket.on("message-read", async (data: { conversationId: string }) => {
            try {
                await MessageService.markAsRead(userId, data.conversationId);
                emitToConversation(
                    data.conversationId,
                    "messages-read",
                    {
                        conversationId: data.conversationId,
                        readBy: userId,
                        timestamp: new Date(),
                    },
                    userId
                );
            } catch (error: any) {
                socket.emit("error", { message: error.message });
            }
        });

        socket.on("check-user-online", (data: { userId: string }) => {
            socket.emit("user-online-status", {
                userId: data.userId,
                isOnline: onlineUsers.has(data.userId),
            });
        });

        // ==========================================
        // 1-on-1 WebRTC Call Signaling + Call Logging
        // ==========================================
        socket.on(
            "call-user",
            async (data: {
                userToCall: string;
                signalData: unknown;
                from: string;
                name: string;
                picture?: string;
                callType: "video" | "audio";
            }) => {
                const cType = data.callType || "video";
                const calleeOnline = onlineUsers.has(data.userToCall);

                // Even if callee is offline/backgrounded, keep ringing if they can receive a push notification
                if (!calleeOnline) {
                    const callee = await User.findById(data.userToCall)
                        .select("fcmTokens pushSubscriptions")
                        .lean();
                    const canReachViaPush = Boolean(
                        (callee?.fcmTokens && callee.fcmTokens.length > 0) ||
                        (callee?.pushSubscriptions && callee.pushSubscriptions.length > 0)
                    );

                    if (!canReachViaPush) {
                        socket.emit("call-unavailable", {
                            userToCall: data.userToCall,
                            reason: "User is offline",
                        });
                        await persistCallLog({
                            callerId: userId,
                            calleeId: data.userToCall,
                            callType: cType,
                            outcome: "missed",
                        });
                        return;
                    }
                }

                const callKey = getCallKey(userId, data.userToCall);
                const callerDisplayName = user?.name || data.name || "Caller";
                const callerPicture = user?.picture || data.picture;
                activeDirectCalls.set(callKey, {
                    callerId: userId,
                    calleeId: data.userToCall,
                    callType: cType,
                    startedAt: Date.now(),
                    signal: data.signalData,
                    from: userId,
                    name: callerDisplayName,
                    picture: callerPicture,
                    queuedIceCandidates: [],
                });

                if (calleeOnline) {
                    emitToUser(data.userToCall, "call-user", {
                        signal: data.signalData,
                        from: userId,
                        name: callerDisplayName,
                        picture: callerPicture,
                        callType: cType,
                    });
                }

                sendPushToUsers([data.userToCall], {
                    type: "call",
                    callerName: callerDisplayName,
                    callType: cType,
                    title: `Incoming ${cType === "video" ? "Video" : "Audio"} Call`,
                    body: `${callerDisplayName} is calling you on Oikko.me`,
                    url: "/chat",
                    tag: `call-${userId}`,
                });
            }
        );

        socket.on("answer-call", (data: { to: string; signal: unknown }) => {
            const callKey = getCallKey(userId, data.to);
            const existing = activeDirectCalls.get(callKey);
            if (existing) {
                existing.answeredAt = Date.now();
            }
            emitToUser(data.to, "call-accepted", data.signal);
            // Dismiss ringing call notification on callee's devices immediately
            sendPushToUsers([userId], {
                type: "call-ended",
                title: "Call answered",
                body: "",
            });
        });

        socket.on("reject-call", async (data: { to: string; reason?: string }) => {
            const callKey = getCallKey(userId, data.to);
            const existing = activeDirectCalls.get(callKey);
            activeDirectCalls.delete(callKey);

            emitToUser(data.to, "call-rejected", {
                from: userId,
                reason: data.reason || "Call declined",
            });
            sendPushToUsers([userId, data.to], {
                type: "call-ended",
                title: "Call declined",
                body: "",
            });

            if (existing) {
                await persistCallLog({
                    callerId: existing.callerId,
                    calleeId: existing.calleeId,
                    callType: existing.callType,
                    outcome: "declined",
                });
            }
        });

        socket.on("ice-candidate", (data: { to: string; candidate: unknown }) => {
            const callKey = getCallKey(userId, data.to);
            const existing = activeDirectCalls.get(callKey);
            if (existing && !existing.answeredAt && existing.callerId === userId) {
                existing.queuedIceCandidates = existing.queuedIceCandidates || [];
                if (existing.queuedIceCandidates.length < 40) {
                    existing.queuedIceCandidates.push(data.candidate);
                }
            }
            emitToUser(data.to, "ice-candidate", {
                from: userId,
                candidate: data.candidate,
            });
        });

        // Mid-call WebRTC ICE-restart SDP renegotiation (recovers frozen audio / Wi-Fi <-> 4G drops seamlessly)
        socket.on("call-renegotiate", (data: { to: string; signal: unknown }) => {
            if (!data?.to || !data?.signal) return;
            emitToUser(data.to, "call-renegotiate", {
                from: userId,
                signal: data.signal,
            });
        });

        socket.on("call-renegotiate-answer", (data: { to: string; signal: unknown }) => {
            if (!data?.to || !data?.signal) return;
            emitToUser(data.to, "call-renegotiate-answer", {
                from: userId,
                signal: data.signal,
            });
        });

        socket.on("end-call", async (data: { to: string }) => {
            const callKey = getCallKey(userId, data.to);
            const existing = activeDirectCalls.get(callKey);
            activeDirectCalls.delete(callKey);

            emitToUser(data.to, "end-call", { from: userId });
            sendPushToUsers([userId, data.to], {
                type: "call-ended",
                title: "Call ended",
                body: "",
            });

            if (existing) {
                if (existing.answeredAt) {
                    const durationSec = Math.max(
                        1,
                        Math.round((Date.now() - existing.answeredAt) / 1000)
                    );
                    await persistCallLog({
                        callerId: existing.callerId,
                        calleeId: existing.calleeId,
                        callType: existing.callType,
                        outcome: "completed",
                        durationSec,
                    });
                } else {
                    await persistCallLog({
                        callerId: existing.callerId,
                        calleeId: existing.calleeId,
                        callType: existing.callType,
                        outcome: "missed",
                    });
                }
            }
        });

        // ==========================================
        // Group Video/Audio Call Mesh Signaling
        // ==========================================
        socket.on(
            "group-call:join",
            async (data: { conversationId: string; callType: "video" | "audio" }) => {
                const { conversationId, callType } = data;
                if (!conversationId) return;

                try {
                    const isMember = await Conversation.exists({
                        _id: conversationId,
                        participants: userId,
                    });
                    if (!isMember) return;
                } catch {
                    return;
                }

                const callRoom = `call:${conversationId}`;
                socket.join(callRoom);

                const roomMap = groupCallRooms.get(conversationId) || new Map();
                const existingParticipants = Array.from(roomMap.values());

                roomMap.set(userId, {
                    userId,
                    name: user?.name || "User",
                    picture: user?.picture,
                    socketId: socket.id,
                });
                groupCallRooms.set(conversationId, roomMap);

                // Tell joining user who is already in the call
                socket.emit("group-call:participants", {
                    conversationId,
                    participants: existingParticipants,
                });

                // Notify existing call members
                socket.to(callRoom).emit("group-call:user-joined", {
                    conversationId,
                    user: {
                        userId,
                        name: user?.name || "User",
                        picture: user?.picture,
                    },
                });

                // Notify conversation members that a group call is active
                emitToConversation(
                    conversationId,
                    "group-call:active",
                    {
                        conversationId,
                        callType,
                        startedBy: { userId, name: user?.name },
                        participantCount: roomMap.size,
                    },
                    userId
                );
            }
        );

        socket.on(
            "group-call:signal",
            (data: { conversationId: string; targetUserId: string; signal: unknown }) => {
                emitToUser(data.targetUserId, "group-call:signal", {
                    conversationId: data.conversationId,
                    fromUserId: userId,
                    fromName: user?.name || "User",
                    signal: data.signal,
                });
            }
        );

        socket.on("group-call:leave", (data: { conversationId: string }) => {
            const { conversationId } = data;
            if (!conversationId) return;

            const callRoom = `call:${conversationId}`;
            socket.leave(callRoom);

            const roomMap = groupCallRooms.get(conversationId);
            if (roomMap) {
                roomMap.delete(userId);
                if (roomMap.size === 0) {
                    groupCallRooms.delete(conversationId);
                }
            }

            socket.to(callRoom).emit("group-call:user-left", {
                conversationId,
                userId,
            });
        });

        // Handle disconnect
        socket.on("disconnect", async () => {
            const userSockets = onlineUsers.get(userId);
            if (userSockets) {
                userSockets.delete(socket.id);
                if (userSockets.size === 0) {
                    onlineUsers.delete(userId);
                }
            }

            // Leave any active group calls on this socket
            groupCallRooms.forEach((roomMap, conversationId) => {
                const entry = roomMap.get(userId);
                if (entry && entry.socketId === socket.id) {
                    roomMap.delete(userId);
                    io.to(`call:${conversationId}`).emit("group-call:user-left", {
                        conversationId,
                        userId,
                    });
                    if (roomMap.size === 0) {
                        groupCallRooms.delete(conversationId);
                    }
                }
            });

            // Only mark offline if ALL devices for this user disconnected
            if (!onlineUsers.has(userId)) {
                // Give a 10-second reconnect grace period so brief Wi-Fi/4G switches or
                // Android background-to-foreground wakes do not drop active/ringing calls
                const hasRelevantCall = Array.from(activeDirectCalls.values()).some(
                    (call) =>
                        call.callerId === userId ||
                        (call.calleeId === userId && Boolean(call.answeredAt))
                );

                if (hasRelevantCall) {
                    const prevTimer = callDisconnectGraceTimers.get(userId);
                    if (prevTimer) clearTimeout(prevTimer);

                    const graceTimer = setTimeout(async () => {
                        callDisconnectGraceTimers.delete(userId);
                        if (onlineUsers.has(userId)) return; // Reconnected in time!

                        for (const [callKey, call] of activeDirectCalls.entries()) {
                            const isCaller = call.callerId === userId;
                            const isAnsweredCallee = call.calleeId === userId && Boolean(call.answeredAt);
                            if (!isCaller && !isAnsweredCallee) continue;

                            const peerId = isCaller ? call.calleeId : call.callerId;
                            activeDirectCalls.delete(callKey);
                            emitToUser(peerId, "end-call", { from: userId });
                            sendPushToUsers([peerId], {
                                type: "call-ended",
                                title: "Call ended",
                                body: "",
                            });

                            if (call.answeredAt) {
                                const durationSec = Math.max(
                                    1,
                                    Math.round((Date.now() - call.answeredAt) / 1000)
                                );
                                await persistCallLog({
                                    callerId: call.callerId,
                                    calleeId: call.calleeId,
                                    callType: call.callType,
                                    outcome: "completed",
                                    durationSec,
                                });
                            } else {
                                await persistCallLog({
                                    callerId: call.callerId,
                                    calleeId: call.calleeId,
                                    callType: call.callType,
                                    outcome: "missed",
                                });
                            }
                        }
                    }, 10_000);

                    callDisconnectGraceTimers.set(userId, graceTimer);
                }

                typingTimeouts.forEach((timeout, key) => {
                    if (key.startsWith(`${userId}-`)) {
                        clearTimeout(timeout);
                        typingTimeouts.delete(key);
                    }
                });

                const lastSeen = new Date();
                await User.findByIdAndUpdate(userId, {
                    isOnline: false,
                    lastSeen,
                });

                const currentUser = await User.findById(userId).select("friends").lean();
                if (currentUser?.friends) {
                    currentUser.friends.forEach((friendId) => {
                        emitToUser(friendId.toString(), "user-offline", {
                            userId,
                            lastSeen,
                        });
                    });
                }
            }
        });
    });

    return io;
};

export const getOnlineUsers = () => Array.from(onlineUsers.keys());

export const getIO = () => io;

export const getOnlineUserSocketId = (userId: string) => {
    const sockets = onlineUsers.get(userId);
    if (!sockets || sockets.size === 0) return undefined;
    return Array.from(sockets)[0];
};
