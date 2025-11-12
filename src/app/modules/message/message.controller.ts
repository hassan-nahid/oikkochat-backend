import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/CatchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { MessageService } from "./message.service";
import { MessageType } from "./message.interface";
import { getIO, getOnlineUserSocketId } from "../../socket/socket";

const sendMessage = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { receiverId, content } = req.body
    
    
    const result = await MessageService.sendMessage(decodedToken.userId, receiverId, content)


    // Emit socket event to receiver if online
    try {
        const io = getIO();
        
        if (io) {
            const receiverSocketId = getOnlineUserSocketId(receiverId);
            
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('new-message', result);
            } else {
                console.log('⚠️ Receiver is offline');
            }
        } else {
            console.log('❌ IO instance is null/undefined');
        }
    } catch (error) {
        console.error('❌ Error emitting socket event:', error);
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Message sent successfully",
        data: result
    })
})

const sendFileMessage = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { receiverId, messageType } = req.body
    const file = req.file

    if (!file) {
        return sendResponse(res, {
            success: false,
            statusCode: httpStatus.BAD_REQUEST,
            message: "No file uploaded",
            data: null
        })
    }

    const result = await MessageService.sendFileMessage(
        decodedToken.userId,
        receiverId,
        file,
        messageType as MessageType
    )

    // Emit socket event to receiver
    try {
        const io = getIO();
        if (io) {
            const receiverSocketId = getOnlineUserSocketId(receiverId);
            if (receiverSocketId) {
                console.log('📤 Sending file message to:', receiverId);
                io.to(receiverSocketId).emit('new-message', result);
                console.log('✅ File message event emitted');
            }
        }
    } catch (error) {
        console.error('❌ Error emitting file message socket event:', error);
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.CREATED,
        message: "File sent successfully",
        data: result
    })
})

const getMessages = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { otherUserId } = req.params
    const { page, limit } = req.query

    const result = await MessageService.getMessages(
        decodedToken.userId,
        otherUserId,
        page ? Number(page) : 1,
        limit ? Number(limit) : 50
    )

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Messages retrieved successfully",
        data: result.data,
        meta: result.meta
    })
})

const getConversations = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const result = await MessageService.getConversations(decodedToken.userId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Conversations retrieved successfully",
        data: result
    })
})

const markAsRead = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { conversationId } = req.body
    const result = await MessageService.markAsRead(decodedToken.userId, conversationId)

    // Emit socket event to notify the sender that messages were read
    try {
        const io = getIO();
        if (io) {
            // Get the conversation to find the other user
            const Conversation = require('./conversation.model').default;
            const conversation = await Conversation.findById(conversationId);
            
            if (conversation) {
                const otherUserId = conversation.participants.find(
                    (p: any) => p.toString() !== decodedToken.userId
                );
                
                if (otherUserId) {
                    const otherUserSocketId = getOnlineUserSocketId(otherUserId.toString());
                    if (otherUserSocketId) {
                        io.to(otherUserSocketId).emit('messages-read', {
                            conversationId,
                            readBy: decodedToken.userId
                        });
                    }
                }
            }
        }
    } catch (error) {
        console.error('❌ Error emitting messages-read event:', error);
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const deleteMessage = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { messageId } = req.params
    const result = await MessageService.deleteMessage(decodedToken.userId, messageId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

export const MessageController = {
    sendMessage,
    sendFileMessage,
    getMessages,
    getConversations,
    markAsRead,
    deleteMessage
}
