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
exports.UserController = void 0;
const CatchAsync_1 = require("../../utils/CatchAsync");
const sendResponse_1 = require("../../utils/sendResponse");
const http_status_codes_1 = __importDefault(require("http-status-codes"));
const user_services_1 = require("./user.services");
const socket_1 = require("../../socket/socket");
const otp_service_1 = require("../otp/otp.service");
const createUser = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_services_1.UserService.createUser(req.body);
    // Send OTP email for verification
    yield otp_service_1.OTPService.sendOTP(user.email, user.name);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.CREATED,
        message: "User Created Successfully. Please check your email for verification code.",
        data: {
            email: user.email,
            name: user.name
        }
    });
}));
const getMe = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const result = yield user_services_1.UserService.getMe(decodedToken.userId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: "Your profile Retrieved Successfully",
        data: result.data
    });
}));
const sendFriendRequest = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { receiverId } = req.body;
    const result = yield user_services_1.UserService.sendFriendRequest(decodedToken.userId, receiverId);
    // Emit socket event to receiver
    try {
        const io = (0, socket_1.getIO)();
        if (io) {
            const receiverSocketId = (0, socket_1.getOnlineUserSocketId)(receiverId);
            if (receiverSocketId) {
                io.to(receiverSocketId).emit('friend-request-received', {
                    senderId: decodedToken.userId,
                    timestamp: new Date()
                });
            }
        }
    }
    catch (error) {
        console.error('Error emitting friend-request-received event:', error);
    }
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const acceptFriendRequest = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { senderId } = req.body;
    const result = yield user_services_1.UserService.acceptFriendRequest(decodedToken.userId, senderId);
    // Emit socket events to both users
    try {
        const io = (0, socket_1.getIO)();
        if (io) {
            // Notify sender that request was accepted
            const senderSocketId = (0, socket_1.getOnlineUserSocketId)(senderId);
            if (senderSocketId) {
                io.to(senderSocketId).emit('friend-request-accepted', {
                    acceptedBy: decodedToken.userId,
                    timestamp: new Date()
                });
            }
            // Notify accepter (update their UI too)
            const accepterSocketId = (0, socket_1.getOnlineUserSocketId)(decodedToken.userId);
            if (accepterSocketId) {
                io.to(accepterSocketId).emit('friend-added', {
                    friendId: senderId,
                    timestamp: new Date()
                });
            }
        }
    }
    catch (error) {
        console.error('Error emitting friend-request-accepted event:', error);
    }
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const rejectFriendRequest = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { senderId } = req.body;
    const result = yield user_services_1.UserService.rejectFriendRequest(decodedToken.userId, senderId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const removeFriend = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { friendId } = req.body;
    const result = yield user_services_1.UserService.removeFriend(decodedToken.userId, friendId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const blockUser = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { blockUserId } = req.body;
    const result = yield user_services_1.UserService.blockUser(decodedToken.userId, blockUserId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const unblockUser = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { blockedUserId } = req.body;
    const result = yield user_services_1.UserService.unblockUser(decodedToken.userId, blockedUserId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const reportUser = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { reportedUserId, reason } = req.body;
    const result = yield user_services_1.UserService.reportUser(decodedToken.userId, reportedUserId, reason);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: result.message,
        data: null
    });
}));
const searchUsers = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { query, page, limit } = req.query;
    const result = yield user_services_1.UserService.searchUsers(query, decodedToken.userId, page ? Number(page) : 1, limit ? Number(limit) : 10);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: "Users retrieved successfully",
        data: result.data,
        meta: result.meta
    });
}));
const getSingleUser = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const { userId } = req.params;
    const result = yield user_services_1.UserService.getSingleUser(userId, decodedToken.userId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: "User retrieved successfully",
        data: result.data
    });
}));
const getOnlineFriends = (0, CatchAsync_1.catchAsync)((req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    const decodedToken = req.user;
    const result = yield user_services_1.UserService.getOnlineFriends(decodedToken.userId);
    (0, sendResponse_1.sendResponse)(res, {
        success: true,
        statusCode: http_status_codes_1.default.OK,
        message: "Online friends retrieved successfully",
        data: result.data
    });
}));
exports.UserController = {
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
};
