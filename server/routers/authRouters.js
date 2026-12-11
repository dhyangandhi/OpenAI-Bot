import { Router } from "express";
import { signup } from "../controllers/authcontroller.js";
import { login } from "../controllers/authcontroller.js";
import { requireAuth } from "../middleware/auth.js";

const authRouter = Router();

authRouter.post("/signup", signup)
authRouter.post("/login", login)
authRouter.post("/logout", requireAuth, logout)
authRouter.post("/logout", requireAuth, logout)
authRouter.post("/me", requireAuth, me)

export default authRouter;