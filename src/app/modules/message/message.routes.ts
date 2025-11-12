import { Router } from "express";
import { validateRequest } from "../../middleware/ValidateRequest";
import { sendMessageSchema, sendFileMessageSchema, markAsReadSchema } from "./message.validation";
import { MessageController } from "./message.controller";
import { checkAuth } from "../../middleware/CheckAuth";
import { Role } from "../user/user.interface";
import { multerUpload } from "../../config/multer.config";

const router = Router();

// All routes are protected
router.post("/send",
    checkAuth(...Object.values(Role)),
    validateRequest(sendMessageSchema),
    MessageController.sendMessage);

router.post("/send-file",
    checkAuth(...Object.values(Role)),
    multerUpload.single("file"),
    validateRequest(sendFileMessageSchema),
    MessageController.sendFileMessage);

router.get("/conversations",
    checkAuth(...Object.values(Role)),
    MessageController.getConversations);

router.get("/:otherUserId",
    checkAuth(...Object.values(Role)),
    MessageController.getMessages);

router.post("/mark-read",
    checkAuth(...Object.values(Role)),
    validateRequest(markAsReadSchema),
    MessageController.markAsRead);

router.delete("/:messageId",
    checkAuth(...Object.values(Role)),
    MessageController.deleteMessage);

export const MessageRoutes = router;
