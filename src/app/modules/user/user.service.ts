import AppError from "../../errorHelpers/AppError";
import { IAuthProvider, IUser } from "./user.interface";
import { User } from "./user.model";
import httpStatus from "http-status-codes";
import bcryptjs from "bcryptjs";
import { envVars } from "../../config/env";

const createUser = async (payload: Partial<IUser>) => {
    const { email, password, ...rest } = payload;
    const isUserExist = await User.findOne({ email })

    if (isUserExist) {
        throw new AppError(httpStatus.BAD_REQUEST, "User Already Exist")
    }

    const hashedPassword = await bcryptjs.hash(password as string, Number(envVars.BCRYPT_SALT_ROUND))

    const authProvider: IAuthProvider = { provider: "credentials", providerId: email as string }
    // If caller didn't provide a picture, generate a deterministic random avatar URL
    // using DiceBear (no network call required at save-time; clients can fetch the URL).
    const seed = (rest.username as string) || (email as string) || String(Date.now())
    // Use RoboHash to generate a deterministic PNG avatar that displays reliably
    // (some SVG providers can be blocked or not render in certain contexts).
    const avatarUrl = `https://robohash.org/${encodeURIComponent(seed)}.png?size=256x256`

    if (!rest.picture) {
        // assign generated avatar
        // eslint-disable-next-line no-param-reassign
        rest.picture = avatarUrl
    }

    const user = await User.create({
        email,
        password: hashedPassword,
        isVerified: true,
        auths: [authProvider],
        ...rest
    })
    return user
}

const getMe = async (userId: string) => {
    const user = await User.findById(userId)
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
    }
};

// Send friend request
const sendFriendRequest = async (senderId: string, receiverId: string) => {
    // Check if sender and receiver are the same
    if (senderId === receiverId) {
        throw new AppError(httpStatus.BAD_REQUEST, "You cannot send friend request to yourself")
    }

    const [sender, receiver] = await Promise.all([
        User.findById(senderId),
        User.findById(receiverId)
    ])

    if (!sender || !receiver) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if receiver allows friend requests
    if (!receiver.allowFriendRequests) {
        throw new AppError(httpStatus.FORBIDDEN, "This user is not accepting friend requests")
    }

    // Check if sender is blocked by receiver or vice versa
    if (sender.blockedUsers?.includes(receiver._id as any) || receiver.blockedUsers?.includes(sender._id as any)) {
        throw new AppError(httpStatus.FORBIDDEN, "Cannot send friend request")
    }

    // Check if already friends
    if (sender.friends?.includes(receiver._id as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "You are already friends")
    }

    // Check if request already sent
    if (sender.sentRequests?.includes(receiver._id as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "Friend request already sent")
    }

    // Check if receiver already sent a request to sender
    if (sender.pendingRequests?.includes(receiver._id as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "This user has already sent you a friend request. Please accept it.")
    }

    // Add to sender's sentRequests and receiver's pendingRequests
    await Promise.all([
        User.findByIdAndUpdate(senderId, { $addToSet: { sentRequests: receiverId } }),
        User.findByIdAndUpdate(receiverId, { $addToSet: { pendingRequests: senderId } })
    ])

    return { message: "Friend request sent successfully" }
}

// Accept friend request
const acceptFriendRequest = async (userId: string, senderId: string) => {
    const [user, sender] = await Promise.all([
        User.findById(userId),
        User.findById(senderId)
    ])

    if (!user || !sender) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if request exists
    if (!user.pendingRequests?.includes(sender._id as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "No friend request from this user")
    }

    // Add to friends, remove from pending/sent requests
    await Promise.all([
        User.findByIdAndUpdate(userId, {
            $addToSet: { friends: senderId },
            $pull: { pendingRequests: senderId }
        }),
        User.findByIdAndUpdate(senderId, {
            $addToSet: { friends: userId },
            $pull: { sentRequests: userId }
        })
    ])

    return { message: "Friend request accepted" }
}

// Reject friend request
const rejectFriendRequest = async (userId: string, senderId: string) => {
    const user = await User.findById(userId)

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if request exists
    if (!user.pendingRequests?.includes(senderId as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "No friend request from this user")
    }

    // Remove from pending/sent requests
    await Promise.all([
        User.findByIdAndUpdate(userId, { $pull: { pendingRequests: senderId } }),
        User.findByIdAndUpdate(senderId, { $pull: { sentRequests: userId } })
    ])

    return { message: "Friend request rejected" }
}

// Remove friend
const removeFriend = async (userId: string, friendId: string) => {
    const [user, friend] = await Promise.all([
        User.findById(userId),
        User.findById(friendId)
    ])

    if (!user || !friend) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if they are friends
    if (!user.friends?.includes(friend._id as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "You are not friends with this user")
    }

    // Remove from both friends lists
    await Promise.all([
        User.findByIdAndUpdate(userId, { $pull: { friends: friendId } }),
        User.findByIdAndUpdate(friendId, { $pull: { friends: userId } })
    ])

    return { message: "Friend removed successfully" }
}

// Block user
const blockUser = async (userId: string, blockUserId: string) => {
    if (userId === blockUserId) {
        throw new AppError(httpStatus.BAD_REQUEST, "You cannot block yourself")
    }

    const [user, blockUser] = await Promise.all([
        User.findById(userId),
        User.findById(blockUserId)
    ])

    if (!user || !blockUser) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if already blocked
    if (user.blockedUsers?.includes(blockUser._id as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "User already blocked")
    }

    // Block user and remove all connections
    await Promise.all([
        User.findByIdAndUpdate(userId, {
            $addToSet: { blockedUsers: blockUserId },
            $pull: {
                friends: blockUserId,
                pendingRequests: blockUserId,
                sentRequests: blockUserId
            }
        }),
        User.findByIdAndUpdate(blockUserId, {
            $addToSet: { blockedBy: userId },
            $pull: {
                friends: userId,
                pendingRequests: userId,
                sentRequests: userId
            }
        })
    ])

    return { message: "User blocked successfully" }
}

// Unblock user
const unblockUser = async (userId: string, blockedUserId: string) => {
    const user = await User.findById(userId)

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if user is blocked
    if (!user.blockedUsers?.includes(blockedUserId as any)) {
        throw new AppError(httpStatus.BAD_REQUEST, "User is not blocked")
    }

    // Unblock user
    await Promise.all([
        User.findByIdAndUpdate(userId, { $pull: { blockedUsers: blockedUserId } }),
        User.findByIdAndUpdate(blockedUserId, { $pull: { blockedBy: userId } })
    ])

    return { message: "User unblocked successfully" }
}

// Report user
const reportUser = async (userId: string, reportedUserId: string, reason: string) => {
    if (userId === reportedUserId) {
        throw new AppError(httpStatus.BAD_REQUEST, "You cannot report yourself")
    }

    const [user, reportedUser] = await Promise.all([
        User.findById(userId),
        User.findById(reportedUserId)
    ])

    if (!user || !reportedUser) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check if already reported
    const alreadyReported = user.reportedUsers?.some(
        (report) => report.user.toString() === reportedUserId
    )

    if (alreadyReported) {
        throw new AppError(httpStatus.BAD_REQUEST, "You have already reported this user")
    }

    // Add to reported users
    await User.findByIdAndUpdate(userId, {
        $push: {
            reportedUsers: {
                user: reportedUserId,
                reason,
                createdAt: new Date()
            }
        }
    })

    return { message: "User reported successfully" }
}

// Search users
const searchUsers = async (query: string, userId: string, page = 1, limit = 10) => {
    const skip = (page - 1) * limit

    // Search by name, username, or email
    const users = await User.find({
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
        .lean()

    const total = await User.countDocuments({
        _id: { $ne: userId },
        isDeleted: false,
        $or: [
            { name: { $regex: query, $options: "i" } },
            { username: { $regex: query, $options: "i" } },
            { email: { $regex: query, $options: "i" } }
        ]
    })

    // Get current user's relationship data
    const currentUser = await User.findById(userId).select("friends blockedUsers sentRequests pendingRequests")

    // Add relationship status to each user
    const usersWithStatus = users.map(user => {
        let relationshipStatus = "none"
        if (currentUser?.friends?.includes(user._id as any)) {
            relationshipStatus = "friend"
        } else if (currentUser?.blockedUsers?.includes(user._id as any)) {
            relationshipStatus = "blocked"
        } else if (currentUser?.sentRequests?.includes(user._id as any)) {
            relationshipStatus = "request_sent"
        } else if (currentUser?.pendingRequests?.includes(user._id as any)) {
            relationshipStatus = "request_received"
        }

        return {
            ...user,
            relationshipStatus
        }
    })

    return {
        data: usersWithStatus,
        meta: {
            page,
            limit,
            total,
            totalPage: Math.ceil(total / limit)
        }
    }
}

// Get single user
const getSingleUser = async (userId: string, requesterId: string) => {
    const user = await User.findOne({
        _id: userId,
        isDeleted: false
    })
        .select("name username email picture address phone gender isOnline lastSeen allowFriendRequests e2eePublicKey createdAt")
        .lean()

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    // Check relationship status
    const requester = await User.findById(requesterId).select("friends blockedUsers sentRequests pendingRequests")

    let relationshipStatus = "none"
    if (requester?.friends?.includes(userId as any)) {
        relationshipStatus = "friend"
    } else if (requester?.blockedUsers?.includes(userId as any)) {
        relationshipStatus = "blocked"
    } else if (requester?.sentRequests?.includes(userId as any)) {
        relationshipStatus = "request_sent"
    } else if (requester?.pendingRequests?.includes(userId as any)) {
        relationshipStatus = "request_received"
    }

    return {
        data: {
            ...user,
            relationshipStatus
        }
    }
}

// Get online friends
const getOnlineFriends = async (userId: string) => {
    const user = await User.findById(userId).select("friends")
    
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    const onlineFriends = await User.find({
        _id: { $in: user.friends },
        isOnline: true
    })
        .select("name username picture isOnline lastSeen e2eePublicKey")
        .lean()

    return { data: onlineFriends }
}

// Update user online status
const updateOnlineStatus = async (userId: string, isOnline: boolean) => {
    await User.findByIdAndUpdate(userId, {
        isOnline,
        lastSeen: new Date()
    })

    return { message: "Status updated" }
}

// Save E2EE public key
const updatePublicKey = async (userId: string, publicKey: string) => {
    const user = await User.findByIdAndUpdate(
        userId,
        { e2eePublicKey: publicKey },
        { new: true }
    ).select("_id e2eePublicKey").lean()

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    return user
}

// Get a user's E2EE public key
const getPublicKey = async (targetUserId: string) => {
    const user = await User.findById(targetUserId)
        .select("_id name username e2eePublicKey")
        .lean()

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    return user
}

// Save PIN-encrypted private key backup
const saveKeyBackup = async (
    userId: string,
    payload: { ciphertext: string; iv: string; salt: string }
) => {
    const user = await User.findByIdAndUpdate(
        userId,
        {
            encryptedKeyBackup: {
                ...payload,
                updatedAt: new Date(),
            },
        },
        { new: true }
    ).select("_id encryptedKeyBackup").lean()

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }

    return user.encryptedKeyBackup
}

// Get PIN-encrypted private key backup
const getKeyBackup = async (userId: string) => {
    const user = await User.findById(userId).select("encryptedKeyBackup").lean()
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found")
    }
    return user.encryptedKeyBackup || null
}

// Update current user's profile & optional avatar
const updateProfile = async (
    userId: string,
    payload: {
        name?: string;
        phone?: string;
        address?: string;
        allowFriendRequests?: boolean | string;
        picture?: string;
    }
) => {
    const updateData: Record<string, unknown> = {};
    if (payload.name !== undefined && payload.name.trim()) updateData.name = payload.name.trim();
    if (payload.phone !== undefined) updateData.phone = payload.phone.trim();
    if (payload.address !== undefined) updateData.address = payload.address.trim();
    if (payload.picture !== undefined) updateData.picture = payload.picture;
    if (payload.allowFriendRequests !== undefined) {
        updateData.allowFriendRequests =
            payload.allowFriendRequests === true || payload.allowFriendRequests === "true";
    }

    const updatedUser = await User.findByIdAndUpdate(userId, updateData, { new: true })
        .select("-password")
        .populate("friends", "name username email picture isOnline lastSeen e2eePublicKey")
        .populate("pendingRequests", "name username email picture")
        .populate("sentRequests", "name username email picture")
        .lean();

    if (!updatedUser) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    return updatedUser;
};

// Save Web Push subscription for current user
const savePushSubscription = async (
    userId: string,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } }
) => {
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
        throw new AppError(httpStatus.BAD_REQUEST, "Invalid push subscription payload");
    }

    await User.findByIdAndUpdate(userId, {
        $pull: { pushSubscriptions: { endpoint: subscription.endpoint } },
    });

    await User.findByIdAndUpdate(userId, {
        $push: { pushSubscriptions: subscription },
    });

    return { subscribed: true };
};

const removePushSubscription = async (userId: string, endpoint: string) => {
    if (endpoint) {
        await User.findByIdAndUpdate(userId, {
            $pull: { pushSubscriptions: { endpoint } },
        });
    }
    return { subscribed: false };
};

// Register native FCM device token (Capacitor Android/iOS)
const registerFcmToken = async (userId: string, token: string) => {
    const clean = (token || "").trim();
    if (!clean) {
        throw new AppError(httpStatus.BAD_REQUEST, "FCM token is required");
    }

    await User.findByIdAndUpdate(userId, {
        $addToSet: { fcmTokens: clean },
    });

    return { registered: true };
};

// Unregister native FCM device token (on logout)
const unregisterFcmToken = async (userId: string, token: string) => {
    const clean = (token || "").trim();
    if (clean) {
        await User.findByIdAndUpdate(userId, {
            $pull: { fcmTokens: clean },
        });
    }
    return { registered: false };
};

// Public/shareable lookup by username (/u/:username)
const getUserByUsername = async (username: string, requesterId?: string) => {
    const clean = username.replace(/^@/, "").toLowerCase().trim();
    const user = await User.findOne({ username: clean, isDeleted: false })
        .select("_id name username picture isOnline lastSeen allowFriendRequests")
        .lean();

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    let relationshipStatus = "none";
    if (requesterId) {
        const requester = await User.findById(requesterId)
            .select("friends blockedUsers sentRequests pendingRequests")
            .lean();
        const uid = user._id.toString();
        if (uid === requesterId) relationshipStatus = "self";
        else if (requester?.friends?.some((f) => f.toString() === uid)) relationshipStatus = "friend";
        else if (requester?.blockedUsers?.some((b) => b.toString() === uid)) relationshipStatus = "blocked";
        else if (requester?.sentRequests?.some((s) => s.toString() === uid)) relationshipStatus = "request_sent";
        else if (requester?.pendingRequests?.some((p) => p.toString() === uid)) relationshipStatus = "request_received";
    }

    return { ...user, relationshipStatus };
};

export const UserService = {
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
    updateOnlineStatus,
    updatePublicKey,
    getPublicKey,
    saveKeyBackup,
    getKeyBackup,
    updateProfile,
    savePushSubscription,
    removePushSubscription,
    registerFcmToken,
    unregisterFcmToken,
    getUserByUsername
}
