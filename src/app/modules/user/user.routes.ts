import { Router } from "express";
import { validateRequest } from "../../middleware/ValidateRequest";
import { 
    createZodSchema, 
    sendFriendRequestSchema,
    acceptFriendRequestSchema,
    rejectFriendRequestSchema,
    removeFriendSchema,
    blockUserSchema,
    unblockUserSchema,
    reportUserSchema
} from "./user.validation";
import { UserController } from "./user.controller";
import { checkAuth } from "../../middleware/CheckAuth";
import { Role } from "./user.interface";

const router = Router()

// Public routes
router.post("/register",
    validateRequest(createZodSchema),
    UserController.createUser)

// Protected routes
router.get("/me", checkAuth(...Object.values(Role)), UserController.getMe)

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

router.get("/:userId", 
    checkAuth(...Object.values(Role)),
    UserController.getSingleUser)


export const UserRoutes = router;