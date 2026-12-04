import { Router } from "express";
import { validateRequest } from "../../middlewares/validateRequest";
import {
    sendMessageSchema,
    sendFileMessageSchema,
    markAsReadSchema,
    editMessageSchema,
    reactMessageSchema,
} from "./message.validation";
import { MessageController } from "./message.controller";
import { checkAuth } from "../../middlewares/checkAuth";
import { Role } from "../user/user.interface";
import { multerUpload } from "../../config/multer.config";

const router = Router();
const allRoles = Object.values(Role);

router.post(
    "/send",
    checkAuth(...allRoles),
    validateRequest(sendMessageSchema),
    MessageController.sendMessage
);

router.post(
    "/send-file",
    checkAuth(...allRoles),
    multerUpload.single("file"),
    validateRequest(sendFileMessageSchema),
    MessageController.sendFileMessage
);

router.get(
    "/conversations",
    checkAuth(...allRoles),
    MessageController.getConversations
);

router.get(
    "/conversation/:conversationId",
    checkAuth(...allRoles),
    MessageController.getMessagesByConversation
);

router.post(
    "/mark-read",
    checkAuth(...allRoles),
    validateRequest(markAsReadSchema),
    MessageController.markAsRead
);

router.patch(
    "/:messageId/edit",
    checkAuth(...allRoles),
    validateRequest(editMessageSchema),
    MessageController.editMessage
);

router.post(
    "/:messageId/react",
    checkAuth(...allRoles),
    validateRequest(reactMessageSchema),
    MessageController.toggleReaction
);

router.patch(
    "/:messageId/pin",
    checkAuth(...allRoles),
    MessageController.togglePinMessage
);

router.delete(
    "/:messageId/everyone",
    checkAuth(...allRoles),
    MessageController.deleteMessageForEveryone
);

router.get(
    "/:otherUserId",
    checkAuth(...allRoles),
    MessageController.getMessages
);

router.delete(
    "/:messageId",
    checkAuth(...allRoles),
    MessageController.deleteMessage
);

export const MessageRoutes = router;
