"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserRoutes = void 0;
const express_1 = require("express");
const ValidateRequest_1 = require("../../middleware/ValidateRequest");
const user_validation_1 = require("./user.validation");
const user_controller_1 = require("./user.controller");
const CheckAuth_1 = require("../../middleware/CheckAuth");
const user_interface_1 = require("./user.interface");
const router = (0, express_1.Router)();
// Public routes
router.post("/register", (0, ValidateRequest_1.validateRequest)(user_validation_1.createZodSchema), user_controller_1.UserController.createUser);
// Protected routes
router.get("/me", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), user_controller_1.UserController.getMe);
// Friend management
router.post("/friend-request/send", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.sendFriendRequestSchema), user_controller_1.UserController.sendFriendRequest);
router.post("/friend-request/accept", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.acceptFriendRequestSchema), user_controller_1.UserController.acceptFriendRequest);
router.post("/friend-request/reject", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.rejectFriendRequestSchema), user_controller_1.UserController.rejectFriendRequest);
router.delete("/friend/remove", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.removeFriendSchema), user_controller_1.UserController.removeFriend);
// Block/Unblock
router.post("/block", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.blockUserSchema), user_controller_1.UserController.blockUser);
router.post("/unblock", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.unblockUserSchema), user_controller_1.UserController.unblockUser);
// Report user
router.post("/report", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(user_validation_1.reportUserSchema), user_controller_1.UserController.reportUser);
// Search and view users
router.get("/search", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), user_controller_1.UserController.searchUsers);
router.get("/online-friends", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), user_controller_1.UserController.getOnlineFriends);
router.get("/:userId", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), user_controller_1.UserController.getSingleUser);
exports.UserRoutes = router;
