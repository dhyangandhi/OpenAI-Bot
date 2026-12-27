import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { cancelTask, createTask, deleteTask, getDashboardStats, getTask, listTask, retryTask } from "../controllers/taskController";
const taskRouter = Router();

taskRouter.use(requireAuth);

taskRouter.get("/dashboard", getDashboardStats);
taskRouter.get("/", listTask);
taskRouter.post("/", createTask);
taskRouter.post("/:id", getTask);
taskRouter.get("/:id/cancel", cancelTask);
taskRouter.get("/:id/retry", retryTask);
taskRouter.get("/:id", deleteTask);

export default taskRouter;