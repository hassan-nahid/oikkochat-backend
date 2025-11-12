import AppError from "../../errorHelpers/AppError";
import httpStatus from "http-status-codes";
import { Message } from "./message.model";
import { Conversation } from "../conversation/conversation.model";
import { IMessage, MessageType, MessageStatus } from "./message.interface";
import { User } from "../user/user.model";
import { uploadBufferToCloudinary } from "../../config/cloudinary.config";

// Get or create conversation between two users
const getOrCreateConversation = async (userId1: string, userId2: string) => {
    // Find existing conversation
    let conversation = await Conversation.findOne({
        participants: { $all: [userId1, userId2] }
    })

    // If no conversation exists, create one
    if (!conversation) {
        conversation = await Conversation.create({
            participants: [userId1, userId2],
            unreadCount: {
                [userId1]: 0,
                [userId2]: 0
            },
            isArchived: {
                [userId1]: false,
                [userId2]: false
            }
        })
    }

    return conversation
}

// Send text message
const sendMessage = async (senderId: string, receiverId: string, content: string) => {
    // Verify both users exist and are friends
    const [sender, receiver] = await Promise.all([
        User.findById(senderId),
        User.findById(receiverId)
    ])

    if (!sender || !receiver) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if they are friends
    if (!sender.friends?.includes(receiverId as any)) {
        throw new AppError(httpStatus.FORBIDDEN, "You can only message your friends")
    }

    // Check if blocked
    if (sender.blockedUsers?.includes(receiverId as any) || receiver.blockedUsers?.includes(senderId as any)) {
        throw new AppError(httpStatus.FORBIDDEN, "Cannot send message")
    }

    // Get or create conversation
    const conversation = await getOrCreateConversation(senderId, receiverId)

    // Create message
    const message = await Message.create({
        conversationId: conversation._id,
        sender: senderId,
        receiver: receiverId,
        messageType: MessageType.TEXT,
        content,
        status: MessageStatus.SENT
    })

    // Update conversation
    await Conversation.findByIdAndUpdate(conversation._id, {
        lastMessage: message._id,
        lastMessageAt: new Date(),
        $inc: { [`unreadCount.${receiverId}`]: 1 }
    })

    // Populate sender info
    await message.populate('sender', 'name username picture')

    return message
}

// Send file message
const sendFileMessage = async (
    senderId: string,
    receiverId: string,
    file: Express.Multer.File,
    messageType: MessageType
) => {
    // Verify both users exist and are friends
    const [sender, receiver] = await Promise.all([
        User.findById(senderId),
        User.findById(receiverId)
    ])

    if (!sender || !receiver) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    if (!sender.friends?.includes(receiverId as any)) {
        throw new AppError(httpStatus.FORBIDDEN, "You can only message your friends")
    }

    if (sender.blockedUsers?.includes(receiverId as any) || receiver.blockedUsers?.includes(senderId as any)) {
        throw new AppError(httpStatus.FORBIDDEN, "Cannot send message")
    }

    // File is already uploaded to Cloudinary by multer CloudinaryStorage
    // Get the URL from the file object
    const fileUrl = (file as any).path || (file as any).url;
    
    if (!fileUrl) {
        throw new AppError(httpStatus.INTERNAL_SERVER_ERROR, "File upload failed")
    }

    // Get or create conversation
    const conversation = await getOrCreateConversation(senderId, receiverId)

    // Create message
    const message = await Message.create({
        conversationId: conversation._id,
        sender: senderId,
        receiver: receiverId,
        messageType,
        fileUrl: fileUrl,
        fileName: file.originalname,
        fileSize: file.size,
        status: MessageStatus.SENT
    })

    // Update conversation
    await Conversation.findByIdAndUpdate(conversation._id, {
        lastMessage: message._id,
        lastMessageAt: new Date(),
        $inc: { [`unreadCount.${receiverId}`]: 1 }
    })

    await message.populate('sender', 'name username picture')

    return message
}

// Get messages in a conversation
const getMessages = async (userId: string, otherUserId: string, page = 1, limit = 50) => {
    // Check if conversation exists
    const conversation = await Conversation.findOne({
        participants: { $all: [userId, otherUserId] }
    })

    if (!conversation) {
        return {
            data: [],
            meta: {
                page,
                limit,
                total: 0,
                totalPage: 0
            }
        }
    }

    const skip = (page - 1) * limit

    // Get messages
    const messages = await Message.find({
        conversationId: conversation._id,
        deletedBy: { $ne: userId }
    })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender', 'name username picture')
        .populate('receiver', 'name username picture')
        .lean()

    const total = await Message.countDocuments({
        conversationId: conversation._id,
        deletedBy: { $ne: userId }
    })

    // Reverse to show oldest first
    messages.reverse()

    return {
        data: messages,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.ceil(total / limit)
        }
    }
}

// Get all conversations for a user
const getConversations = async (userId: string) => {
    try {
        // Simple query - just find conversations where user is a participant
        const conversations = await Conversation.find({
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
            .exec()

        // If no conversations, return empty array
        if (!conversations || conversations.length === 0) {
            return []
        }


        // Format response
        const formattedConversations = conversations.map(conv => {
            // Find the other user (not the current user)
            const participants = conv.participants as any[]
            const otherUser = participants.find(
                (p: any) => p && p._id && p._id.toString() !== userId.toString()
            )
            
            // Get unread count for this user - handle both Map and Object
            let unreadCount = 0
            if (conv.unreadCount) {
                if (conv.unreadCount instanceof Map) {
                    unreadCount = conv.unreadCount.get(userId) || 0
                } else {
                    const unreadObj = conv.unreadCount as any
                    unreadCount = unreadObj[userId] || 0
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
            }
        })

        return formattedConversations
    } catch (error: any) {
        console.error('❌ Error in getConversations:', error.message)
        console.error('Full error:', error)
        // Don't throw, just return empty array
        return []
    }
}

// Mark messages as read
const markAsRead = async (userId: string, conversationId: string) => {
    const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: userId
    })

    if (!conversation) {
        throw new AppError(httpStatus.NOT_FOUND, "Conversation not found")
    }

    // Update all unread messages where current user is the receiver
    const result = await Message.updateMany(
        {
            conversationId,
            receiver: userId,
            status: { $in: [MessageStatus.SENT, MessageStatus.DELIVERED] }  // Update SENT or DELIVERED to READ
        },
        {
            $set: {
                status: MessageStatus.READ,
                readAt: new Date()
            }
        }
    )

    console.log(`✅ Marked ${result.modifiedCount} messages as READ for user ${userId} in conversation ${conversationId}`);

    // Reset unread count for this user in the conversation
    await Conversation.findByIdAndUpdate(conversationId, {
        [`unreadCount.${userId}`]: 0
    })

    return { message: "Messages marked as read", updatedCount: result.modifiedCount }
}

// Delete message for user
const deleteMessage = async (userId: string, messageId: string) => {
    const message = await Message.findById(messageId)

    if (!message) {
        throw new AppError(httpStatus.NOT_FOUND, "Message not found")
    }

    // Check if user is part of the conversation
    if (message.sender.toString() !== userId && message.receiver.toString() !== userId) {
        throw new AppError(httpStatus.FORBIDDEN, "Unauthorized")
    }

    // Add user to deletedBy array
    await Message.findByIdAndUpdate(messageId, {
        $addToSet: { deletedBy: userId }
    })

    return { message: "Message deleted" }
}

export const MessageService = {
    sendMessage,
    sendFileMessage,
    getMessages,
    getConversations,
    markAsRead,
    deleteMessage,
    getOrCreateConversation
}
