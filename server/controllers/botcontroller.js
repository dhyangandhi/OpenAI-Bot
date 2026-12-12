import { Bot } from "../models/Bot.js";
import { ChatSession } from "../models/chatSession.js";

export async function listBots(req, res) {
    res.json({bots: await Bot.find({userId: req.user._id}).sort({ createdAt: -1 })})
}

export async function getBots(req, res) {

    const bot = await Bot.findOne({_id: req.params.id, userId: req.user._id}).lean();
    if (!bot) return res.status(404).json({error: "Bot not found." });
    res.json({ bot });

}

export async function createBots(req, res) {

    const {userId, ...body} = req.body;
    const bot = await Bot.create({ ...(req.body || {}), userId: req.user._id, body});
    res.json({ bot });

}

export async function deleteBots(req, res) {

    const deleted = await Bot.findOneAndDelete({_id: req.params.id, userId: req.user._id});

    if (!deleted) return res.status(404).json({ error: "Bot not found." });
    await ChatSession.deleteMany({botId: req.params.id, userId: req.user._id})
    
    res.json({ ok: true });
    
}

