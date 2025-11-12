import { NextFunction, Request, Response } from "express"
import { catchAsync } from "../../utils/CatchAsync"
import { sendResponse } from "../../utils/sendResponse"
import httpStatus from "http-status-codes"
import { JwtPayload } from "jsonwebtoken"
import { UserService } from "./user.services"
import { getIO, getOnlineUserSocketId } from "../../socket/socket"
import { OTPService } from "../otp/otp.service"


const createUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const user = await UserService.createUser(req.body)
    
    // Send OTP email for verification
    await OTPService.sendOTP(user.email, user.name)
    
    sendResponse(res,{
        success: true,
        statusCode: httpStatus.CREATED,
        message: "User Created Successfully. Please check your email for verification code.",
        data: {
            email: user.email,
            name: user.name
        }
    })
})  

const getMe = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.getMe(decodedToken.userId);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Your profile Retrieved Successfully",
        data: result.data
    })
})

const sendFriendRequest = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { receiverId } = req.body
    const result = await UserService.sendFriendRequest(decodedToken.userId, receiverId)

    // Emit socket event to receiver
    try {
        const io = getIO();
        if (io) {
            const receiverSocketId = getOnlineUserSocketId(receiverId);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('friend-request-received', {
                    senderId: decodedToken.userId,
                    timestamp: new Date()
                });
            }
        }
    } catch (error) {
        console.error('Error emitting friend-request-received event:', error);
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const acceptFriendRequest = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { senderId } = req.body
    const result = await UserService.acceptFriendRequest(decodedToken.userId, senderId)

    // Emit socket events to both users
    try {
        const io = getIO();
        if (io) {
            // Notify sender that request was accepted
            const senderSocketId = getOnlineUserSocketId(senderId);
            if (senderSocketId) {
                io.to(senderSocketId).emit('friend-request-accepted', {
                    acceptedBy: decodedToken.userId,
                    timestamp: new Date()
                });
            }

            // Notify accepter (update their UI too)
            const accepterSocketId = getOnlineUserSocketId(decodedToken.userId);
            if (accepterSocketId) {
                io.to(accepterSocketId).emit('friend-added', {
                    friendId: senderId,
                    timestamp: new Date()
                });
            }
        }
    } catch (error) {
        console.error('Error emitting friend-request-accepted event:', error);
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const rejectFriendRequest = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { senderId } = req.body
    const result = await UserService.rejectFriendRequest(decodedToken.userId, senderId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const removeFriend = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { friendId } = req.body
    const result = await UserService.removeFriend(decodedToken.userId, friendId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const blockUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { blockUserId } = req.body
    const result = await UserService.blockUser(decodedToken.userId, blockUserId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const unblockUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { blockedUserId } = req.body
    const result = await UserService.unblockUser(decodedToken.userId, blockedUserId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const reportUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { reportedUserId, reason } = req.body
    const result = await UserService.reportUser(decodedToken.userId, reportedUserId, reason)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: result.message,
        data: null
    })
})

const searchUsers = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { query, page, limit } = req.query
    const result = await UserService.searchUsers(
        query as string,
        decodedToken.userId,
        page ? Number(page) : 1,
        limit ? Number(limit) : 10
    )

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Users retrieved successfully",
        data: result.data,
        meta: result.meta
    })
})

const getSingleUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const { userId } = req.params
    const result = await UserService.getSingleUser(userId, decodedToken.userId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "User retrieved successfully",
        data: result.data
    })
})

const getOnlineFriends = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.getOnlineFriends(decodedToken.userId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Online friends retrieved successfully",
        data: result.data
    })
})

export const UserController = {
    createUser,
    getMe,
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    removeFriend,
    blockUser,
    unblockUser,
    reportUser,
    searchUsers,
    getSingleUser,
    getOnlineFriends
}