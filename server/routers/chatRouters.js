import { Router } from "express";
import { requireAuth } from "../middleware/auth"
import { claerBotChat, getOrCreateBotChat, sendChatMessage } from "../controllers/chatControllers";
const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.get("/:botId", getOrCreateBotChat)
chatRouter.get("/:botId/messages", sendChatMessage)
chatRouter.get("/:botId", claerBotChat)

export default chatRouter
