// Plain-text AI replies with a fallback provider. Keep in sync with
// MOCK_INTERVIEW/backend/services/llmText.js (identical copy; a test checks it).
const axios = require("axios");

async function sarvam(system, messages, json) {
    const { data } = await axios.post("https://api.sarvam.ai/v1/chat/completions", {
        model: "sarvam-105b", temperature: 0.3, max_tokens: 8192, // reasoning counts against the limit
        messages: [{ role: "system", content: system + (json ? " Reply with JSON only." : "") }, ...messages],
    }, { headers: { "api-subscription-key": process.env.SARVAM_API_KEY }, timeout: 60000 });
    return data.choices[0].message.content;
}

async function gemini(system, messages, json) {
    // The full model is often overloaded (503); the lite one usually still answers.
    const models = [...new Set([process.env.GEMINI_MODEL || "gemini-flash-latest", "gemini-flash-lite-latest"])];
    for (const [i, model] of models.entries()) {
        try {
            const { data } = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
                systemInstruction: { parts: [{ text: system }] },
                contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
                generationConfig: { temperature: 0.4, ...(json ? { responseMimeType: "application/json" } : {}) },
            }, { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY }, timeout: 45000 });
            return data.candidates[0].content.parts.map((p) => p.text || "").join("");
        } catch (err) { if (i === models.length - 1) throw err; }
    }
}

const providers = () => [process.env.SARVAM_API_KEY && sarvam, process.env.GEMINI_API_KEY && gemini].filter(Boolean);

/**
 * messages: [{ role: "user" | "assistant", content }]. Throws if every provider fails.
 * fast: ask the quicker provider first, for conversations where someone is waiting for the next line.
 */
async function completeText({ system, messages, json = false, fast = false, accept = (t) => t }) {
    let last = new Error("No AI provider is configured");
    for (const ask of fast ? providers().reverse() : providers()) {
        try {
            const text = String((await ask(system, messages, json)) || "").trim();
            const ok = text && accept(text);
            if (ok) return ok === true ? text : ok;
            last = new Error("unusable reply");
        } catch (err) { last = err; }
        console.warn(`[ai] ${ask.name} failed:`, (last.response && last.response.status) || last.message);
    }
    throw last;
}

/** Chat turns from the browser, cleaned: known roles only, starts with the user, bounded size. */
function cleanTurns(messages, max = 12) {
    const turns = (Array.isArray(messages) ? messages : [])
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
        .slice(-max).map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    while (turns.length && turns[0].role !== "user") turns.shift();
    return turns;
}

/** Coding help for a problem. mode "reveal" gives the solution, otherwise hints only. */
function codingHelp({ problem = {}, code = "", language = "javascript", messages, mode = "hint" }) {
    const reveal = mode === "reveal";
    const turns = reveal ? [{ role: "user", content: "Show me the full solution." }] : cleanTurns(messages);
    if (!turns.length || turns[turns.length - 1].role !== "user") return Promise.reject(Object.assign(new Error("Ask a question first."), { status: 400 }));
    const system = `You are a friendly coding interview assistant. ${reveal
        ? `Give one clean, correct ${language} solution in a fenced code block, then two sentences on how it works and its complexity.`
        : "Answer the latest question about the problem below. Give hints and explain ideas, but do not write the complete solution. Keep it under 150 words."}
Problem: ${String(problem.title || "").slice(0, 200)}
${String(problem.description || "").slice(0, 3000)}
The candidate's current ${language} code:
${String(code).slice(0, 6000)}`;
    return completeText({ system, messages: turns });
}

module.exports = { providers, completeText, cleanTurns, codingHelp };
