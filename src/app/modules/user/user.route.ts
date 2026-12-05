import { Router } from "express";
import { validateRequest } from "../../middlewares/validateRequest";
import { 
    createZodSchema, 
    sendFriendRequestSchema,
    acceptFriendRequestSchema,
    rejectFriendRequestSchema,
    removeFriendSchema,
    blockUserSchema,
    unblockUserSchema,
    reportUserSchema,
    updatePublicKeySchema,
    updateKeyBackupSchema,
    updateProfileSchema
} from "./user.validation";
import { multerUpload } from "../../config/multer.config";
import { UserController } from "./user.controller";
import { checkAuth } from "../../middlewares/checkAuth";
import { Role } from "./user.interface";

const router = Router()

// Public routes
router.post("/register",
    validateRequest(createZodSchema),
    UserController.createUser)

// Protected routes
router.get("/me", checkAuth(...Object.values(Role)), UserController.getMe)
router.patch(
    "/profile",
    checkAuth(...Object.values(Role)),
    multerUpload.single("picture"),
    validateRequest(updateProfileSchema),
    UserController.updateProfile
)

// Friend management
router.post("/friend-request/send", 
    checkAuth(...Object.values(Role)),
    validateRequest(sendFriendRequestSchema),
    UserController.sendFriendRequest)

router.post("/friend-request/accept", 
    checkAuth(...Object.values(Role)),
    validateRequest(acceptFriendRequestSchema),
    UserController.acceptFriendRequest)

router.post("/friend-request/reject", 
    checkAuth(...Object.values(Role)),
    validateRequest(rejectFriendRequestSchema),
    UserController.rejectFriendRequest)

router.delete("/friend/remove", 
    checkAuth(...Object.values(Role)),
    validateRequest(removeFriendSchema),
    UserController.removeFriend)

// Block/Unblock
router.post("/block", 
    checkAuth(...Object.values(Role)),
    validateRequest(blockUserSchema),
    UserController.blockUser)

router.post("/unblock", 
    checkAuth(...Object.values(Role)),
    validateRequest(unblockUserSchema),
    UserController.unblockUser)

// Report user
router.post("/report", 
    checkAuth(...Object.values(Role)),
    validateRequest(reportUserSchema),
    UserController.reportUser)

// Search and view users
router.get("/search", 
    checkAuth(...Object.values(Role)),
    UserController.searchUsers)

router.get("/online-friends", 
    checkAuth(...Object.values(Role)),
    UserController.getOnlineFriends)

// E2EE key management
router.put("/e2ee/public-key",
    checkAuth(...Object.values(Role)),
    validateRequest(updatePublicKeySchema),
    UserController.updatePublicKey)

router.get("/e2ee/public-key/:userId",
    checkAuth(...Object.values(Role)),
    UserController.getPublicKey)

router.put("/e2ee/backup",
    checkAuth(...Object.values(Role)),
    validateRequest(updateKeyBackupSchema),
    UserController.saveKeyBackup)

router.get("/e2ee/backup",
    checkAuth(...Object.values(Role)),
    UserController.getKeyBackup)

// Web Push subscriptions
router.get("/push/vapid-key",
    checkAuth(...Object.values(Role)),
    UserController.getVapidPublicKey)

router.post("/push/subscribe",
    checkAuth(...Object.values(Role)),
    UserController.subscribePush)

router.post("/push/unsubscribe",
    checkAuth(...Object.values(Role)),
    UserController.unsubscribePush)

// Native FCM device tokens (Capacitor Android/iOS)
router.post("/push/fcm-token",
    checkAuth(...Object.values(Role)),
    UserController.registerFcmToken)

router.delete("/push/fcm-token",
    checkAuth(...Object.values(Role)),
    UserController.unregisterFcmToken)

// Shareable username lookup
router.get("/by-username/:username",
    checkAuth(...Object.values(Role)),
    UserController.getUserByUsername)

router.get("/:userId", 
    checkAuth(...Object.values(Role)),
    UserController.getSingleUser)


export const UserRoutes = router;