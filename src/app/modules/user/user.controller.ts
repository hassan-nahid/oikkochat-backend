import { NextFunction, Request, Response } from "express"
import { catchAsync } from "../../utils/catchAsync"
import { sendResponse } from "../../utils/sendResponse"
import httpStatus from "http-status-codes"
import { JwtPayload } from "jsonwebtoken"
import { UserService } from "./user.service"
import { emitToUser } from "../../socket/socket"
import { OTPService } from "../otp/otp.service"
import { envVars } from "../../config/env"


const createUser = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const user = await UserService.createUser(req.body)

    // Send OTP email non-blockingly so SMTP/Redis hiccups never fail account creation
    void OTPService.sendOTP(user.email, user.name).catch((err) => {
        console.warn("Non-blocking OTP email failed after registration:", err?.message || err)
    })

    sendResponse(res,{
        success: true,
        statusCode: httpStatus.CREATED,
        message: "Account created successfully. You can sign in now.",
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

    // Emit socket event to all devices of receiver
    try {
        emitToUser(receiverId, "friend-request-received", {
            senderId: decodedToken.userId,
            timestamp: new Date(),
        });
    } catch {
        // Non-blocking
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

    // Emit socket events to all devices of both users
    try {
        emitToUser(senderId, "friend-request-accepted", {
            acceptedBy: decodedToken.userId,
            timestamp: new Date(),
        });
        emitToUser(decodedToken.userId, "friend-added", {
            friendId: senderId,
            timestamp: new Date(),
        });
    } catch {
        // Non-blocking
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

    try {
        emitToUser(senderId, "friend-request-rejected", {
            rejectedBy: decodedToken.userId,
            timestamp: new Date(),
        });
    } catch {
        // Non-blocking
    }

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

    try {
        emitToUser(friendId, "friend-removed", {
            removedBy: decodedToken.userId,
            timestamp: new Date(),
        });
    } catch {
        // Non-blocking
    }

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

const updatePublicKey = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.updatePublicKey(decodedToken.userId, req.body.publicKey)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "E2EE public key updated successfully",
        data: result
    })
})

const getPublicKey = catchAsync(async (req: Request, res: Response) => {
    const { userId } = req.params
    const result = await UserService.getPublicKey(userId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "E2EE public key retrieved successfully",
        data: result
    })
})

const saveKeyBackup = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.saveKeyBackup(decodedToken.userId, req.body)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "E2EE key backup saved successfully",
        data: result
    })
})

const getKeyBackup = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.getKeyBackup(decodedToken.userId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "E2EE key backup retrieved successfully",
        data: result
    })
})

const updateProfile = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload
    const file = req.file as (Express.Multer.File & { url?: string }) | undefined
    const pictureUrl = file?.path || file?.url

    const result = await UserService.updateProfile(decodedToken.userId, {
        ...req.body,
        ...(pictureUrl ? { picture: pictureUrl } : {}),
    })

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Profile updated successfully",
        data: result
    })
})

const getVapidPublicKey = catchAsync(async (_req: Request, res: Response) => {
    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "VAPID public key retrieved",
        data: { publicKey: envVars.VAPID_PUBLIC_KEY || null }
    })
})

const subscribePush = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.savePushSubscription(decodedToken.userId, req.body)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Push notifications enabled",
        data: result
    })
})

const unsubscribePush = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload
    const result = await UserService.removePushSubscription(decodedToken.userId, req.body?.endpoint)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Push notifications disabled",
        data: result
    })
})

const getUserByUsername = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload | undefined
    const result = await UserService.getUserByUsername(req.params.username, decodedToken?.userId)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "User profile retrieved",
        data: result
    })
})

const registerFcmToken = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await UserService.registerFcmToken(decodedToken.userId, req.body.token);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "FCM device token registered",
        data: result,
    });
});

const unregisterFcmToken = catchAsync(async (req: Request, res: Response) => {
    const decodedToken = req.user as JwtPayload;
    const result = await UserService.unregisterFcmToken(decodedToken.userId, req.body.token);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "FCM device token unregistered",
        data: result,
    });
});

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
    getOnlineFriends,
    updatePublicKey,
    getPublicKey,
    saveKeyBackup,
    getKeyBackup,
    updateProfile,
    getVapidPublicKey,
    subscribePush,
    unsubscribePush,
    registerFcmToken,
    unregisterFcmToken,
    getUserByUsername
}