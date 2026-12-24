import { normalizeSearchResults, truncateText, validateUrl } from "../data/assets";
import { Browserbase, Stagehand } from "@browserbasehq/stagehand";

function getBrowserbaseClient() {
    const apiKey = process.env.BROWSERBASE_API_KEY;
    if (!apiKey) {
        throw new Error("BROWSERBASE_API_KEY is not configured in server environment variables.");
    }
    return { apiKey, bb: new Browserbase({ apiKey }) };
}

export async function performBrowserbaseSearch({ query, maxResults = 5 } = {}) {
    if (!query) throw new Error("Search query cannot be empty.");

    const { bb } = getBrowserbaseClient();

    const response = await bb.search.web({
        query,
        numResults: maxResults,
        provider: "parallel",
        mode: "advanced"
    });

    return {
        provider: "browserbase",
        query,
        results: normalizeSearchResults(response?.results)
    };
}

export async function createBrowserbaseSession() {
    const { apiKey, bb } = getBrowserbaseClient();
    const projectId = process.env.BROWSERBASE_PROJECT_ID;
    let browser = null;
    let stagehand = null;
    let liveViewUrl = "";

    try {
        browser = await Browserbase.launch({
            apiKey,
            ...(projectId ? { projectId } : {}),
            browserSettings: {
                blockAds: true,
                solveCaptchas: true,
                recordSession: true
            }
        });

        if (browser.sessionId) {
            const debug = await bb.sessions.debug(browser.sessionId).catch(() => null);
            liveViewUrl = debug?.debuggerFullscreenUrl || debug?.debuggerUrl || "";
        }

        stagehand = await Stagehand.create({ browser });
    } catch (err) {
        await browser?.close?.().catch(() => {});
        throw new Error(`Browserbase cloud session failed: ${err.message}`);
    }

    const page = await stagehand.context.activePage();
    const sessionId = browser.sessionId || "";

    return {
        engine: "stagehand",
        sessionId,
        liveViewUrl,
        browser,
        stagehand,
        page,
        async close() {
            await stagehand?.close().catch(() => {});
            await browser?.close().catch(() => {});
            if (sessionId) {
                await bb.sessions.update(sessionId, {
                    ...(projectId ? { projectId } : {}),
                    status: "REQUEST_RELEASE"
                }).catch(() => {});
            }
        }
    };
}

export async function browserNavigate(session, newUrl) {
    const safeUrl = validateUrl(newUrl);
    const page = session.page;
    await page.goto(safeUrl);
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    const finalUrl = await page.url();
    validateUrl(finalUrl);

    const extracted = await browserExtractText(session);

    return {
        url: finalUrl,
        title: extracted.title,
        text: extracted.text,
        collectedUrls: [...new Set((extracted.links || []).map((link) => link.href))]
    };
}

export async function browserExtractText(session) {
    const page = session.page;
    let data = { title: "", text: "", links: [] };

    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            await page.waitForLoadState("domcontentloaded").catch(() => {});
            data = await page.evaluate(() => {
                const title = document.title || "";
                const mainEl = document.querySelector('main, article, [role="main"], #content') || document.body;
                const clone = mainEl ? mainEl.cloneNode(true) : null;

                if (clone) {
                    clone.querySelectorAll("script, style, noscript, svg, nav, header, footer")
                        .forEach((el) => el.remove());
                }

                const text = (clone?.innerText || document.body?.innerText || "")
                    .replace(/\n{3,}/g, "\n\n")
                    .trim();

                const links = Array.from(document.querySelectorAll("a[href]"))
                    .map((a) => ({
                        text: (a.innerText || "").trim().slice(0, 80),
                        href: typeof a.href === "string" ? a.href : a.getAttribute("href") || ""
                    }))
                    .filter((link) => link.href.startsWith("http://") || link.href.startsWith("https://"))
                    .slice(0, 20);

                return { text, links, title };
            });

            if (data.text || data.title) break;
        } catch {
            await page.waitForTimeout(500).catch(() => {});
        }
    }

    const truncatedText = truncateText(data.text, 3500, "characters");

    return {
        url: await page.url(),
        title: data.title || (await page.title().catch(() => "")),
        text: truncatedText,
        links: data.links || []
    };
}