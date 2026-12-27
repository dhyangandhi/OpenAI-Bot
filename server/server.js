import taskRouter from "./routers/taskRouters.js";
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import "dotenv/config";
import { errorHandler } from "./data/assets.js";
import { connectDB } from "./config/db.js";
import botRouter from './routers/botRouters.js';
import authRouter from "./routers/authRouters.js"
import fileRouter from './routers/FileRouters.js';
import chatRouter from "./routers/chatRouters.js";

const app = express();

app.use(cors({
    origin: process.env.CLIENT_URL,
    credentials: true
}));

app.use(cookieParser())
app.use(express.json())

app.get("/", (_req, res) => res.send("Server is Live!"));
app.use("/api/auth", authRouter);
app.use("/api/bot", botRouter);
app.use("/api/files", fileRouter);
app.use("/api/tasks", taskRouter);
app.use("/api/chat", chatRouter);

app.use(errorHandler);

connectDB();

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is running at https://localhost:${PORT}`)
})

