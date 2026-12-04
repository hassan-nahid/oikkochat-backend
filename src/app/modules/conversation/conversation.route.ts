import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { ConversationController } from "./conversation.controller";
import { ConversationValidation } from "./conversation.validation";

const router = Router();
const allRoles = Object.values(Role);

router.get("/", checkAuth(...allRoles), ConversationController.getConversations);

router.post(
    "/group",
    checkAuth(...allRoles),
    validateRequest(ConversationValidation.createGroupSchema),
    ConversationController.createGroup
);

router.get("/:conversationId", checkAuth(...allRoles), ConversationController.getConversationById);

router.patch(
    "/group/:conversationId",
    checkAuth(...allRoles),
    validateRequest(ConversationValidation.updateGroupSchema),
    ConversationController.updateGroup
);

router.post(
    "/group/:conversationId/members",
    checkAuth(...allRoles),
    validateRequest(ConversationValidation.addGroupMembersSchema),
    ConversationController.addMembers
);

router.delete(
    "/group/:conversationId/members/:memberId",
    checkAuth(...allRoles),
    ConversationController.removeMember
);

router.post(
    "/group/:conversationId/leave",
    checkAuth(...allRoles),
    ConversationController.leaveGroup
);

router.put(
    "/group/:conversationId/keys",
    checkAuth(...allRoles),
    validateRequest(ConversationValidation.updateGroupKeysSchema),
    ConversationController.updateGroupKeys
);

router.patch(
    "/:conversationId/disappearing",
    checkAuth(...allRoles),
    ConversationController.updateDisappearingTimer
);

router.post(
    "/group/:conversationId/invite-code",
    checkAuth(...allRoles),
    ConversationController.getInviteCode
);

router.post(
    "/group/join/:inviteCode",
    checkAuth(...allRoles),
    ConversationController.joinByInviteCode
);

export const ConversationRoutes = router;
