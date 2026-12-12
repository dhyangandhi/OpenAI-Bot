import { Router } from "express";
import { createBots, deleteBots, getBots, listBots } from "../controllers/botcontroller.js";
import { requireAuth } from "../middleware/auth.js";

const botRouter = Router();

botRouter.use(requireAuth)

botRouter.get("/", listBots);
botRouter.post("/", createBots);
botRouter.get("/:id", getBots);
botRouter.delete("/:id", deleteBots);

export default botRouter
