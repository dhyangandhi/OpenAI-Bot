import { runAIChat } from "../services/agentEngine"
import { Bot } from '../models/Bot';
import { ChatSession } from '../models/chatSession'
export async function getOrCreateBotChat(req, res) {
    const bot = await Bot.findOne({
        _id: req.params.botId, userId: req.user._id
    }).lean();
    if (!bot) return res.status(404).json({ error: "Bot not found. " });

    let session = await ChatSession.findOne({
        userId: req.user._id, botId: bot._id
    }).sort({ updatedAt: -1 });

    if (!session) {
        session = await ChatSession.create({ userId: req.user._id, botId: bot._id, message: []});
    }

    res.json({ bot, session });
}

export async function sendChatMessage(req, res) {
    const messageText = req.body.message?.trim();
    if (!messageText) return res.status(400).json({ error: "Message cannot be empty." });

    const bot = await Bot.findOne({_id: req.params.botId, userId: req.user._id })
    if (!bot) return res.status(404).json({ error: "Bot not found." });

    let session = await ChatSession.findOne({userId: req.user._id, botId: bot._id}).sort({ updatedAt: -1 });

    if(!session) {
        session = await ChatSession.create({userId: req.user._id, botId: bot._id, messages: []})
    }

    const turnResult = await runAIChat({user: req.user, bot, ChatSession: session, userMessage: messageText });

    const reply = {
        role: "assistant",
        content: turnResult.content,
        toolCalls: turnResult.toolCalls || [],
        generatedFiles: turnResult.generatedFiles || [],
        timestamp: new Date(),
    }

    session.message.push({role: "user", content: messageText, timestamp: new Date()}, reply)
    if (session.message.length > 100) session.message = session.message.slice(-100);
    await session.save();

    res.json({ session, reply });
}

export async function claerBotChat(req, res) {
    await Promise.all([ChatSession.deleteMany({
        userId: req.user._id, botId: req.params.botId
    }), FileRecord.deleteMany
    ({
        userId: req.user._id, botId: req.params.botId, taskId: null
    })]);

    res.json({ bot, session });
}