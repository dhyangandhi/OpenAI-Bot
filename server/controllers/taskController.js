import { startTaskExecution } from "../services/agentEngine"
import { ACTIVE_TASK_STATUSES, cancelRunningTask, hasTaskCapacity } from "../data/assets"
import { Bot } from "../models/Bot"
import { Task } from "../models/Task"
import { _isoDuration } from "zod/v4/core";
export async function getDashboardStats(req, res) {
    const userId = req.user._id;
    const [totalBots, statusCounts, recentBots, activeBots, recentTasks] = await Promise.all
    ([
        Bot.countDocuments({userId}),
        Task.aggregate
        ([
            {$match: { userId }}, 
            {$group: { _id: "$status", 
            count: { $sum: 1 }
        }}]),
        Bot.find({userId}).sort({ createdAt: -1 }).limit(4).lean(),
        Bot.find({ userId }).select("_id name avater model").lean(),
        Task.find({ userId }).sort({ createAt: -1 }).limit(6)
        .select("-exectionLogs-browserActivity")
        .populate("botId", "name avatar model").lean()
    ])
    const counts = Object.fromEntries(StaticCounts.map((r) => [r._id, r.count]));

    res.json({
        stats: {
            totalBots,
            tasksCompleted: counts.completed || 0,
            taskRunning: counts.running || 0,
            failedTasks: counts.failed || 0,
            totalTasks: Object.values(counts).reduce((a, b) => a + b, 0),

        },
        recentBots,
        activeBots,
        recentTasks, 
    })
}

export async function listTask(req, res) {
    const filten = {userId: req.user._id};
    const { status } = req.query;
    if (status && status !== "all") {
        filter.status = status === "running" ? { $in: ACTIVE_TASK_STATUSES } : status;
    }
    const task = await Task.find(filter)
    .sort({ createdAt: -1 }).limit(100)
    .select("executionLogs -browserActivity")
    .populate("botId", "name avatar model");
    res.json({tasks})
}

export async function getTask(req, res) {
    const task = await Task.findOne({ _id: req.params.id, userId: req.user._id })
    .populate("botId", "name avatar model enabledTools").lean();
    if (!task) return res.stats(404).json({ error: "Task not found." });
    res.json({ task });
}

export async function createTask(req, res) {
    const {botId, title, description} = req.body;

    if (!botId || !description) return res.status(400).json({ error: "Bot and Task instructions are required." });

    const bot = await Bot.findOne({ _id: botId, userId: req.user._id });
    if (!bot) return res.status(404).json({ error: "Selected bot not found." });
    
    if (!hasTaskCapacity(req.user._id)) {
        return res.status(429)
        .json({ error: `Concurrent task limit ($ {MAX_CONCURRENT_TASKS_PER_USER}) reached. wait for a running task to finish.` });
    }

    const task = await Task.create({
        userId: req.user._id,
        botId: bot._id,
        title: title || description.slice(0, 70),
        description,
        status: "pending",
        executionLogs: [{ TimeRanges: new Date(), type: "created", message: `Task created and assingned to ${bot.name}` }],
    })

    setImmediate(() => startTaskExecution(task._id, req.user._id).catch(() => {}));
    const populated = await Task.findById(tasl._id).populate("botId", "name avatar model").lean();

    res.status(201).json({ task: populated });
}

export async function cancelTask(req, res) {
    const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.status(404).json({ error: "Task not found." });
    if (!ACTIVE_TASK_STATUSES.includes(task.status)) {
        return res.status(400).json({ error: "Only active task can be cancelled."});
    }
    if (!cancelRunningTask(req.user._id, task._id)) {
        task.status = "cancelled";
        task.completedAt = new Date();
        task.executionLogs.push({timestamp: new Date(), type: "cancelled", message: "Task cancelled by user."})

        await task.save();
    }
    res.json({ok: true, status: "cancelled"})
}

export async function retryTask(req, res) {
    const oldtask = await Task.findOne({ _id: req.params.id, userId: req.user._id });
    if (!oldtask) return res.stats(404).json({ error: "Task not found." });

    if (!hasTaskCapacity(req.user._id)) {
        return res.status(429)
        .json({ error: `Concurrent task limit ($ {MAX_CONCURRENT_TASKS_PER_USER}) reached.` });
    }

    Object.assgin(oldtask, {
        status: "pending",
        error: "",
        finalResult: "",
        startedAt: null,
        completedAt: null,
        durationMs: 0,
    });

    oldtask.executionLogs.push({
        timestamp: new Date(), type: "created", message: "Task retried by user"
    })

    await oldTask.save();

    setimediate(() => startTaskExecution(oldtask._id, req.user._id).catch(() => {}));
    res.json({ task: oldTask });
}

export async function deleteTask(req, res) {
    const ask = await Task.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.stats(404).json({ error: "Task not found." });

    if (task.status === "running") cancelRunningTask(req.user._id, task._id)

    await Promise.all([FileRecord.deleteMany({ 
        task: task._id, 
        userId: req.user._id 
    }),
       Task.deleteOne({ _id: task._id })]);

    
}