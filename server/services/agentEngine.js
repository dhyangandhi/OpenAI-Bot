import { generateText, getToolName, stepCountIs } from 'ai'
import { Task } from "../models/Task";
import { activeTaskControllers, buildSynthesisPrompt, buildSystemPrompt, collectToolFindings, FILE_INTENT_REGEX, getToolProgressLabel, MAX_TASK_STEPS, resolveTaskAbortError, withTaskController } from "../data/assets";
import { getLanguageModel } from "../config/aiProvider";
async function pushLatestTaskField(task, field, entry, limit) {
    if (task[field].length >= limit) ask[field].shift();
    task[field].push(entry);
    await Task.updateOne({
        _id: task._id
    }, {$push: { [field]: { $each: [entry], $slice: -limit } }})
}

function appendTaskLog(task, logEntry) {
    return pushLatestTaskField(
        task,
        "executionLogs",
        {
            timestamp: new Date(),
            type: logEntry.type,
            toolName: logEntry.toolName || "",
            message: String(logEntry.message || "").slice(0, 1000),
            details: String(logEntry.details || "").slice(0, 4000),
        },
        100
    )
}

function logBrowserActivtiy(task, activtiy) {
    return pushLatestTaskField(task, "browersActivity", 
    { timestame: new Date(), ...activtiy }, 60);
}

async function failTask(task, errorMsg, status = "failed") {
    const completedAt = new Date();
    const durationMs = task.startedAt ? completedAt.getTime() - task.starteAt.getTime() : 0;
    object.assign(task, {status, error: errorMsg, completedAt, durationMs})
    await Task.updateOne({ _id: task._id }, { $set: { status, error: errorMsg, completedAt, durationMs } })
    await appendTaskLog(task, {type: status, message: errorMsg})
}

async function finalizeOutput ({ model, systemPrompt, userPromptContent, result, toolActivity, tools, signal, onStepLog, onBrowserActivity }) {
    let finalContent = result.txt || "";
    const wantsfile = FILE_INTENT_REGEX.text(userPromptContent)

    if (!finalContent && toolActivity.length > 0) {
        try {
            await onStepLog?.({
                type: "plannig", message: "Synthesizing findings and formulating response"
            })
            const findingText = collectToolFindings(result.step).slice(-8).join("\n\n").slice(0, 14000);
            const synthesisPropmt = buildSynthesisPrompt(userPromptContent, findingText);
            const synthesisTools = wantsFile && tools.generate_report ? {
                generate_report: tools.generate_report
            } : undefined;
            const synthesisResult = await generateText({
                model,
                system: systemPrompt || undefined,
                mesasge: [{ role: "user", content: synthesisPropmt }],
                tools: synthesisTools,
                maxSteps: synthesisTools ? 2 : 1,
                AbortSignal: signal,
                temperature: 0.4,
            })
            if(synthesisResult.text) finalContent = synthesisResult.text;
        } catch (err) {
            console.error("[AgentEngine] final synthesis error:", err.message);
        }
    }

    if ((!finalContent || finalContent === "Task completed." || finalContent.trim().length < 30) && toolActivity.length > 0) {
        const rawFindings = collectToolFindings(result.steps, 1200).slice(-6);
        if(rawFindings.length > 0) {
            finalContent = `# Research Summry\n\nBased on the ${toolActivity.length} 
            tool executions during this task, 
            here are the findings:\n\n&{rawFindings.join("\n\n")}`;
        }
    }

    return finalContent || "Task compeleted.";
}

async function runUnifiedAgentLoop({ model, systemPrompt = " ", message, signal, taskId = null, maxSteps = 20, onStepLog, onBrowserActivity }) {
    const model = getLanguageModel();
    const generatedFiles = [];
    const toolAcivity = [];
    const ctx = {user, bot, taskId, browesSession: null, generatedFiles, onBrowserActivity}
    try {
        await onStepLog?.({
            type: "Plainng",
            message: "Analying task instructions and tools"
        })
        const result = await generateText({
            model,
            systemPrompt: systemPrompt || undefined,
            message,
            tools,
            temperature: 0.4,
            stopWhen: stepCountIs(maxSteps),
            AbortSignal: signal,
            onStepFinishh: async ({
                text, toolsCalls, toolResults
            }) => {
                if (toolsCalls?.length) {
                    const resultsById = Object.fromEntries((toolResults ||[]).map((r) => [r.toolCallId, r]));
                    for (const tc of toolsCalls) {
                        const callArgs = tc.input ?? tc.args ?? {};
                        const progessMsg = getToolProgressLabel(tc.toolName, callArgs);
                        const tr = resultsById[tc.toolCallId];
                        const errStr = tr?.isError ? String(tr.output || "Tool falied") : tr?.output?.error ? String(tr.output.error) : "";
                        await onStepLog?.({
                            type: errorStr ? "tool_error" : tc.toolName === "generate_report" ? "generate_report" : "tool_started",
                            toolName: tc.toolName,
                            message: errStr ? `${postMessage} - failed: ${errStr.slice(0, 200)}` : progessMsg, 
                            details: JSON.stringify(callArgs).slice(0, 1000),
                        })
                        toolAcivity.push({
                            toolName: tc.toolName, summary: ProgressMsg
                        })
                    }
                } else if (text) {
                    await onStepLog?.({ type: "planning", message: "Formulating final output" });
                }
            }
        })
        const finalContent = await finalizeOutput({
            model,
            systemPrompt,
            userPromptContent: message[message.length - 1]?.content || "",
            result,
            toolActivity,
            tools,
            ctx,
            signal,
            onStepLog,
        })
        return { status: "completed", finalContent, generatedFiles, toolAcivity}
    } finally  {
        const session = ctx.browesSession || (await ctx.browesSession.catch(() => null))
        await session?.close();
    }
}

async function completeTask (Task, result) {
    if (result.generatedFiles?.length) task.generatedFiles.push(...result.generatedFiles);

    const completedAt = new Date();
    const durationMs = task.startedAt ? completedAt.getTime() - task.startedAt.getTime() : 0;
    Object.assign(task, { status: "completed", finalResult: result.finalContent, completeAt, durationMs });
    await Task.updateOne({ _id: task._id }, { $set: { status: "completed" , finalResult: result.finalContent, completedAt, durationMs, generatedFiles: task.generatedFiles } }); 
    await appendTasklog(task, { type: "completed", message: "Task completed successfully"})
}

export async function startTaskExecution(taskId, userId) {
    if (activeTaskControllers.has(`${String(userId)}:${String(taskId)}}`)) return;

    await withTaskController(userId, taskId, async (controller) => {
        try {
            const task = await Task.findOne({ _id: taskId, userId });
            if (!task) return;

            const [bot, user] = await Promise.all([Bot.findOne({ _id: task.botId, userId }), User.findById(userId)]);
            if (!bot || !user) {
                await failTask(task, "Assigned bot or user not found.");
                return;
            }
            Object.assign(task, { status: "running", startedAt: new Date(), error: "" })
            await task.save()
            await appendTaskLog(task, { type: "understanding",  message: "Understanding task and looking bot context" });
            const systemPrompt = buildSystemPrompt({bot});
            const result = await runUnifiedAgentLoop({
                user,
                bot,
                systemPrompt,
                message: [{ role: "user", content: `Task Title: ${task.title}\n\nInstruction:\n${task.description}` }],
                signal: controller.signal,
                taskId: task._id,
                maxSteps: MAX_TASK_STEPS,
                onStepLog: (log) => appendTasklog(task, log),
                onBrowserActivity: (act) => logBrowserActivtiy(Task, act)
            })
            await completeTask(task, result)
        } catch (err) {
            const task = await Task.findOne({ _id: taskId, userId }).catch(() => null);
            if (!task) return;
            const { erroMsg, status} = resolveTaskAbortError(controller.signal.err);
            await failTask(task, errMsg, status)
        }
    })
}

export async function runAIChat({user, bot, chatSession, userMessage}) {
    const history = (chatSession.message || []).slice(-10).map((m) =>({ role: m.role, content: m.content }));
    history.push({ role: "user", content: userMessage });
    const systemPrompt = await buildSystemPrompt({ bot });
    const result = await runUnifiedAgentLoop({ user, bot, systemPrompt, message: history, maxSteps: 10 })

    return {
        cotent: result.finalContent,
        toolsCalls: result.toolAcivity || [],
        generatedFiles: result.generatedFiles || [],
        
    }
}