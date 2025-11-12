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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserService = void 0;
const AppError_1 = __importDefault(require("../../errorHelpers/AppError"));
const user_model_1 = require("./user.model");
const http_status_codes_1 = __importDefault(require("http-status-codes"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const env_1 = require("../../config/env");
const createUser = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    const { email, password } = payload, rest = __rest(payload, ["email", "password"]);
    const isUserExist = yield user_model_1.User.findOne({ email });
    if (isUserExist) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "User Already Exist");
    }
    const hashedPassword = yield bcryptjs_1.default.hash(password, Number(env_1.envVars.BCRYPT_SALT_ROUND));
    const authProvider = { provider: "credentials", providerId: email };
    // If caller didn't provide a picture, generate a deterministic random avatar URL
    // using DiceBear (no network call required at save-time; clients can fetch the URL).
    const seed = rest.username || email || String(Date.now());
    // Use RoboHash to generate a deterministic PNG avatar that displays reliably
    // (some SVG providers can be blocked or not render in certain contexts).
    const avatarUrl = `https://robohash.org/${encodeURIComponent(seed)}.png?size=256x256`;
    if (!rest.picture) {
        // assign generated avatar
        // eslint-disable-next-line no-param-reassign
        rest.picture = avatarUrl;
    }
    const user = yield user_model_1.User.create(Object.assign({ email, password: hashedPassword, auths: [authProvider] }, rest));
    return user;
});
const getMe = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.findById(userId)
        .select("-password")
        .populate({
        path: 'friends',
        select: 'name username email picture isOnline lastSeen'
    })
        .populate({
        path: 'pendingRequests',
        select: 'name username email picture isOnline lastSeen'
    })
        .populate({
        path: 'sentRequests',
        select: 'name username email picture isOnline lastSeen'
    });
    return {
        data: user
    };
});
// Send friend request
const sendFriendRequest = (senderId, receiverId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e;
    // Check if sender and receiver are the same
    if (senderId === receiverId) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "You cannot send friend request to yourself");
    }
    const [sender, receiver] = yield Promise.all([
        user_model_1.User.findById(senderId),
        user_model_1.User.findById(receiverId)
    ]);
    if (!sender || !receiver) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if receiver allows friend requests
    if (!receiver.allowFriendRequests) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "This user is not accepting friend requests");
    }
    // Check if sender is blocked by receiver or vice versa
    if (((_a = sender.blockedUsers) === null || _a === void 0 ? void 0 : _a.includes(receiver._id)) || ((_b = receiver.blockedUsers) === null || _b === void 0 ? void 0 : _b.includes(sender._id))) {
        throw new AppError_1.default(http_status_codes_1.default.FORBIDDEN, "Cannot send friend request");
    }
    // Check if already friends
    if ((_c = sender.friends) === null || _c === void 0 ? void 0 : _c.includes(receiver._id)) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "You are already friends");
    }
    // Check if request already sent
    if ((_d = sender.sentRequests) === null || _d === void 0 ? void 0 : _d.includes(receiver._id)) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "Friend request already sent");
    }
    // Check if receiver already sent a request to sender
    if ((_e = sender.pendingRequests) === null || _e === void 0 ? void 0 : _e.includes(receiver._id)) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "This user has already sent you a friend request. Please accept it.");
    }
    // Add to sender's sentRequests and receiver's pendingRequests
    yield Promise.all([
        user_model_1.User.findByIdAndUpdate(senderId, { $addToSet: { sentRequests: receiverId } }),
        user_model_1.User.findByIdAndUpdate(receiverId, { $addToSet: { pendingRequests: senderId } })
    ]);
    return { message: "Friend request sent successfully" };
});
// Accept friend request
const acceptFriendRequest = (userId, senderId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const [user, sender] = yield Promise.all([
        user_model_1.User.findById(userId),
        user_model_1.User.findById(senderId)
    ]);
    if (!user || !sender) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if request exists
    if (!((_a = user.pendingRequests) === null || _a === void 0 ? void 0 : _a.includes(sender._id))) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "No friend request from this user");
    }
    // Add to friends, remove from pending/sent requests
    yield Promise.all([
        user_model_1.User.findByIdAndUpdate(userId, {
            $addToSet: { friends: senderId },
            $pull: { pendingRequests: senderId }
        }),
        user_model_1.User.findByIdAndUpdate(senderId, {
            $addToSet: { friends: userId },
            $pull: { sentRequests: userId }
        })
    ]);
    return { message: "Friend request accepted" };
});
// Reject friend request
const rejectFriendRequest = (userId, senderId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const user = yield user_model_1.User.findById(userId);
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if request exists
    if (!((_a = user.pendingRequests) === null || _a === void 0 ? void 0 : _a.includes(senderId))) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "No friend request from this user");
    }
    // Remove from pending/sent requests
    yield Promise.all([
        user_model_1.User.findByIdAndUpdate(userId, { $pull: { pendingRequests: senderId } }),
        user_model_1.User.findByIdAndUpdate(senderId, { $pull: { sentRequests: userId } })
    ]);
    return { message: "Friend request rejected" };
});
// Remove friend
const removeFriend = (userId, friendId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const [user, friend] = yield Promise.all([
        user_model_1.User.findById(userId),
        user_model_1.User.findById(friendId)
    ]);
    if (!user || !friend) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if they are friends
    if (!((_a = user.friends) === null || _a === void 0 ? void 0 : _a.includes(friend._id))) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "You are not friends with this user");
    }
    // Remove from both friends lists
    yield Promise.all([
        user_model_1.User.findByIdAndUpdate(userId, { $pull: { friends: friendId } }),
        user_model_1.User.findByIdAndUpdate(friendId, { $pull: { friends: userId } })
    ]);
    return { message: "Friend removed successfully" };
});
// Block user
const blockUser = (userId, blockUserId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    if (userId === blockUserId) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "You cannot block yourself");
    }
    const [user, blockUser] = yield Promise.all([
        user_model_1.User.findById(userId),
        user_model_1.User.findById(blockUserId)
    ]);
    if (!user || !blockUser) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if already blocked
    if ((_a = user.blockedUsers) === null || _a === void 0 ? void 0 : _a.includes(blockUser._id)) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "User already blocked");
    }
    // Block user and remove all connections
    yield Promise.all([
        user_model_1.User.findByIdAndUpdate(userId, {
            $addToSet: { blockedUsers: blockUserId },
            $pull: {
                friends: blockUserId,
                pendingRequests: blockUserId,
                sentRequests: blockUserId
            }
        }),
        user_model_1.User.findByIdAndUpdate(blockUserId, {
            $addToSet: { blockedBy: userId },
            $pull: {
                friends: userId,
                pendingRequests: userId,
                sentRequests: userId
            }
        })
    ]);
    return { message: "User blocked successfully" };
});
// Unblock user
const unblockUser = (userId, blockedUserId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const user = yield user_model_1.User.findById(userId);
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if user is blocked
    if (!((_a = user.blockedUsers) === null || _a === void 0 ? void 0 : _a.includes(blockedUserId))) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "User is not blocked");
    }
    // Unblock user
    yield Promise.all([
        user_model_1.User.findByIdAndUpdate(userId, { $pull: { blockedUsers: blockedUserId } }),
        user_model_1.User.findByIdAndUpdate(blockedUserId, { $pull: { blockedBy: userId } })
    ]);
    return { message: "User unblocked successfully" };
});
// Report user
const reportUser = (userId, reportedUserId, reason) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    if (userId === reportedUserId) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "You cannot report yourself");
    }
    const [user, reportedUser] = yield Promise.all([
        user_model_1.User.findById(userId),
        user_model_1.User.findById(reportedUserId)
    ]);
    if (!user || !reportedUser) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check if already reported
    const alreadyReported = (_a = user.reportedUsers) === null || _a === void 0 ? void 0 : _a.some((report) => report.user.toString() === reportedUserId);
    if (alreadyReported) {
        throw new AppError_1.default(http_status_codes_1.default.BAD_REQUEST, "You have already reported this user");
    }
    // Add to reported users
    yield user_model_1.User.findByIdAndUpdate(userId, {
        $push: {
            reportedUsers: {
                user: reportedUserId,
                reason,
                createdAt: new Date()
            }
        }
    });
    return { message: "User reported successfully" };
});
// Search users
const searchUsers = (query_1, userId_1, ...args_1) => __awaiter(void 0, [query_1, userId_1, ...args_1], void 0, function* (query, userId, page = 1, limit = 10) {
    const skip = (page - 1) * limit;
    // Search by name, username, or email
    const users = yield user_model_1.User.find({
        _id: { $ne: userId }, // Exclude current user
        isDeleted: false,
        $or: [
            { name: { $regex: query, $options: "i" } },
            { username: { $regex: query, $options: "i" } },
            { email: { $regex: query, $options: "i" } }
        ]
    })
        .select("name username email picture isOnline lastSeen")
        .skip(skip)
        .limit(limit)
        .lean();
    const total = yield user_model_1.User.countDocuments({
        _id: { $ne: userId },
        isDeleted: false,
        $or: [
            { name: { $regex: query, $options: "i" } },
            { username: { $regex: query, $options: "i" } },
            { email: { $regex: query, $options: "i" } }
        ]
    });
    // Get current user's relationship data
    const currentUser = yield user_model_1.User.findById(userId).select("friends blockedUsers sentRequests pendingRequests");
    // Add relationship status to each user
    const usersWithStatus = users.map(user => {
        var _a, _b, _c, _d;
        let relationshipStatus = "none";
        if ((_a = currentUser === null || currentUser === void 0 ? void 0 : currentUser.friends) === null || _a === void 0 ? void 0 : _a.includes(user._id)) {
            relationshipStatus = "friend";
        }
        else if ((_b = currentUser === null || currentUser === void 0 ? void 0 : currentUser.blockedUsers) === null || _b === void 0 ? void 0 : _b.includes(user._id)) {
            relationshipStatus = "blocked";
        }
        else if ((_c = currentUser === null || currentUser === void 0 ? void 0 : currentUser.sentRequests) === null || _c === void 0 ? void 0 : _c.includes(user._id)) {
            relationshipStatus = "request_sent";
        }
        else if ((_d = currentUser === null || currentUser === void 0 ? void 0 : currentUser.pendingRequests) === null || _d === void 0 ? void 0 : _d.includes(user._id)) {
            relationshipStatus = "request_received";
        }
        return Object.assign(Object.assign({}, user), { relationshipStatus });
    });
    return {
        data: usersWithStatus,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.ceil(total / limit)
        }
    };
});
// Get single user
const getSingleUser = (userId, requesterId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const user = yield user_model_1.User.findOne({
        _id: userId,
        isDeleted: false
    })
        .select("name username email picture address phone gender isOnline lastSeen allowFriendRequests createdAt")
        .lean();
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    // Check relationship status
    const requester = yield user_model_1.User.findById(requesterId).select("friends blockedUsers sentRequests pendingRequests");
    let relationshipStatus = "none";
    if ((_a = requester === null || requester === void 0 ? void 0 : requester.friends) === null || _a === void 0 ? void 0 : _a.includes(userId)) {
        relationshipStatus = "friend";
    }
    else if ((_b = requester === null || requester === void 0 ? void 0 : requester.blockedUsers) === null || _b === void 0 ? void 0 : _b.includes(userId)) {
        relationshipStatus = "blocked";
    }
    else if ((_c = requester === null || requester === void 0 ? void 0 : requester.sentRequests) === null || _c === void 0 ? void 0 : _c.includes(userId)) {
        relationshipStatus = "request_sent";
    }
    else if ((_d = requester === null || requester === void 0 ? void 0 : requester.pendingRequests) === null || _d === void 0 ? void 0 : _d.includes(userId)) {
        relationshipStatus = "request_received";
    }
    return {
        data: Object.assign(Object.assign({}, user), { relationshipStatus })
    };
});
// Get online friends
const getOnlineFriends = (userId) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.findById(userId).select("friends");
    if (!user) {
        throw new AppError_1.default(http_status_codes_1.default.NOT_FOUND, "User not found");
    }
    const onlineFriends = yield user_model_1.User.find({
        _id: { $in: user.friends },
        isOnline: true
    })
        .select("name username picture isOnline lastSeen")
        .lean();
    return { data: onlineFriends };
});
// Update user online status
const updateOnlineStatus = (userId, isOnline) => __awaiter(void 0, void 0, void 0, function* () {
    yield user_model_1.User.findByIdAndUpdate(userId, {
        isOnline,
        lastSeen: new Date()
    });
    return { message: "Status updated" };
});
exports.UserService = {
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
    updateOnlineStatus
};
