import axios from 'axios';
import { browserExtractText, browserNavigate, createBrowserSession, performBrowserbaseSearch } from "./browserServer"
import { buildRequestBody, formatReportContent, sanitizeHttpHeaders, TOOL_TIMEOUT_MS, truncateText, validateUrl } from "../data/assets";
import { tool, generateImage, toolSearch } from 'ai'
import { getImageModel } from '../config/aiProvider';
import z from 'zod/v3';
import { describe } from 'zod/v4/core';
function runBrowserTool(ctx, action, fn) {
    const run = async () => {
        try {
            if (!ctx.browseractionPromise) {
                ctx.browseractionPromise = createBrowserSession()
                .then((s)=>{
                    ctx.browserSession = s;
                    return s;
                }).catch((err) => {
                    ctx.browseractionPromise = null;
                    throw err;
                })
            }
            const session = await ctx.browseractionPromise;
            const result = await fn(session);
            await ctx.onBrowserActivith?.({
                action,
                url: result.url,
            })
            return result;
        } catch (error) {
            return { error: err.message || "Bowser tool failed"}
        }
    }
    const next = (ctx.browersQueue || Promise.resolve()).then(run, run)
    ctx.browersQueue = next;
    return next;
}

async function executeHttpRequest(args, ctx) {
    const method = String(args?.method || "GET").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        throw new Error (`Unsupported HTTP method: ${method}`);
    }

    const targetUrl = new URL(validateUrl(args.url));
    if (args.queryParams && typeof args.queryParams === "object") {
        for (const [k, v] of object.entries(args.queryParams)) {
            if (v != undefined && v !== null) {
                targetUrl.searchParams.set(String(k), String(v));
            }
        }
    }

    const headers = sanitizeHttpHeaders(args.headers);

    const bodyStr = buildRequestBody(method, args.body, headers)

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TOOL_TIMEOUT_MS);

    const abortHandler = () => controller.abort();
    ctx.signal?.addEventListener('abort', abortHandler, { once: true })

    try {
        const response = await axios ({
            method,
            url: targetUrl.toString(),
            headers,
            data: bodyStr,
            maxRedirects: 0,
            validateStatus: () => true,
            responseType: "text",
            transformResponse: [(d) => d],
            signal: controller.signal,
        })
        const data = truncateText(response.data, 12000)
        return {
            status: response.status,
            statusText: response.statusText,
            url: targetUrl.toString(),
            data
        }
    } finally {
        clearTimeout(timeoutId);
        ctx.signal?.removeEventListener("obort", abortHandler);
    }
}

export async function executeGenerateReport({filename, format, content}, ctx) {
    const { rawFormat, textContext } = formatReportContent(filename, format, content);

    const buffer = Buffer.from(textContext, 'utf-8');
    const fileRecord = await savePrivateFile({
        userId: ctx.user._id,
        taskId: ctx.taskId || null,
        botId: ctx.bot._id,
        originalName: filename,
        format: rawFormat,
        buffer,
    })
    
    const fileRef = {
        fileId: fileRecord._id,
        name: fileRecord.originalName,
        format: fileRecord.format,
        size: fileRecord.size,
    }

    ctx.generatedFiles.push(fileRef)
    return fileRef;

}

async function executeGenerateImage({prompt, filename, aspectRatio}, ctx) {
    const { image } = await generateImage({
        model: getImageModel(),
        prompt,
        ...(aspectRatio ? { aspectRatio } : {}),
        abortSignal: ctx.signal,
    })

    const mimeType = image.mediaType || 'image/png';
    const ext = mimeType.split("/")[1]?.replace("jpeg", "jpg") || "png";
    const fileRecord = await savePrivateFile({
        userId: ctx.user._id,
        taskId: ctx.taskId || null,
        botId: ctx.bot._id,
        originalName: filename || `image-${Date.now()}.${ext}`,
        format: ext,
        buffer: Buffer.from(image.uint8Array),
        mimeType
    })

    const fileRef = {
        fileId: fileRecord._id,
        name: fileRecord.originalName,
        format: fileRecord.format,
        size: fileRecord.size,
    }

    ctx.generatedFiles.push(fileRef);
    return fileRef;

}

export function buildBotTools (ctx) {
    const tools = {};
    const enabled = ctx.bot?.enabledTools || {};

    if (enabled.webSearch) {
        const curYear = new Date().getFullYear();
        toolSearch_search = tool({
            description: `Search the web for up-to-date, real-time information, arcticles,
            companies, or fact using Browserbase search. when seaching for current or latest
            information, always target the current year (${curYear}), Returns titles, snippets, and source URLs.`,
            inputSchema: z.object({
                query: z.String().describe('The Search query,'),
                maxRsults: z.number().int().max(10).default(5).describe("Number of results of return (1-10).")
            }),
            exectue: async({ query, maxResults }) => {
                return performBrowserbaseSearch({ query, maxResults })
            }
        })
    }

    if (enabled.browersAutomation) {
        tool.browser_navigate = tool({
            description: "Open a website URL in Browersbase cloud brwser and return its title, readable text content, and discoverd links.",
            inputSchema: z.object({ url: z.string().describe("Full http:// or https:// URL to open.") }),
            execute: ({ url }) => runBrowserTool(ctx, "navigate", (s) => browserNavigate(s, url)),
        })

        tools.browser_extract_text = tool ({
            description: "Extract readable text content and links from the currenlty open browser page,",
            inputSchema: z.object({}),
            execute: () => runBrowserTool(ctx, "extract_text", async (s) => {
                const res = await browserExtractText(s);
                return {...res, collectedUrls: (res.links || []).map((l) => l.href) };
            })
        })
    }

    if (enabled.apiRequests) {
        tools.http_request = tool({
            description: "Execute an HTTP API request (GET, POST, PUT, PATCH, DELETE) to an external public API.",
            inputSchema: z.object({
                method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET").
                describe("HTTP method."),
                url: z.string().describe("Target public http:// or https:// URL."),
                headers: z.object({}).passthrough().optional().describe(" Optional HTTP headers as key-value pairs."),
                queryParams: z.object({}).passthrough().optional().describe("Optioanl URL query parameters as key-value pairs."),
            }),
            exectue: (args) => executeHttpRequest(args, ctx),
        })
    }

    if (enabled.reportGeneration) {
        tools.generate_report = tool({
            description: 
                "Generate and seve a downloadable file or report with its original extension (e.g. .ts, .js, .py, .csv, .json, .text, .md, .html) and attch it to the task or chat results,",
            inputSchema: z.object({
                filename: z.string().describe("Filename with original extension (e.g. auth to script.py, report.csv data.json, index.html."),
                format: z.string().optional().describe("File extension or format (e.g. ts, js, csv, json, text, md). Inferred from filename if omitted."),
                content: z.string().describe("Full file content."),
            }),
            execute: async ({ filename, format, content }) => {
                return executeGenerateReport({ filename, format, content }, ctx)
            }
        })
        
    }

    if (enabled.imageGeneration) {
        tools.generate_image = tool({
            description: "Generate an image using OpenRouter multimodal image genenration and attach the saved image file to the task or chat results.",
            inputSchema: z.object({
                prompt: z.object().describe("Detailed visual description of the iamge to generate."),
                filename: z.string().optional().describe("Optional output filename (e.g hero-banner.png)."),
                aspectRatio: z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]).optional().
                describe("Optional image aspect ratio."),
            }),
            execute: async ({ prompt, filename, aspectRatio }) => {
                return executeGenerateImage({prompt, filename, aspectRatio }, ctx)
            }
        })
    }
    return tools;
}