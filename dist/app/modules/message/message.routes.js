"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageRoutes = void 0;
const express_1 = require("express");
const ValidateRequest_1 = require("../../middleware/ValidateRequest");
const message_validation_1 = require("./message.validation");
const message_controller_1 = require("./message.controller");
const CheckAuth_1 = require("../../middleware/CheckAuth");
const user_interface_1 = require("../user/user.interface");
const multer_config_1 = require("../../config/multer.config");
const router = (0, express_1.Router)();
// All routes are protected
router.post("/send", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(message_validation_1.sendMessageSchema), message_controller_1.MessageController.sendMessage);
router.post("/send-file", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), multer_config_1.multerUpload.single("file"), (0, ValidateRequest_1.validateRequest)(message_validation_1.sendFileMessageSchema), message_controller_1.MessageController.sendFileMessage);
router.get("/conversations", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), message_controller_1.MessageController.getConversations);
router.get("/:otherUserId", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), message_controller_1.MessageController.getMessages);
router.post("/mark-read", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), (0, ValidateRequest_1.validateRequest)(message_validation_1.markAsReadSchema), message_controller_1.MessageController.markAsRead);
router.delete("/:messageId", (0, CheckAuth_1.checkAuth)(...Object.values(user_interface_1.Role)), message_controller_1.MessageController.deleteMessage);
exports.MessageRoutes = router;
