// The AI tech lead on the system design page. It answers what the candidate says and looks at the canvas.
// Sockets are already signed in: peerChat.attach() checks the token for every connection.
const { completeText } = require("./llmText");
const sarvam = require("./sarvamService");

const STAGES = ["discovery", "drawing", "deep_dive", "feedback"];
const LANGUAGES = { "en-IN": "English", "hi-IN": "Hindi", "bn-IN": "Bengali", "ta-IN": "Tamil", "te-IN": "Telugu", "kn-IN": "Kannada", "ml-IN": "Malayalam", "mr-IN": "Marathi", "gu-IN": "Gujarati", "pa-IN": "Punjabi", "od-IN": "Odia" };
const PER_MINUTE = 12;
const CANVAS_PAUSE = 25000; // connecting boxes happens in bursts; comment on the result, not on every line

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Plain description of the drawing: "Client -> Load Balancer". */
function describeGraph(graph) {
    const nodes = (Array.isArray(graph?.nodes) ? graph.nodes : []).slice(0, 80);
    const names = new Map();
    const counts = new Map();
    for (const n of nodes) {
        const label = str(n?.data?.label, 60) || str(n?.data?.kind, 40);
        if (!label || typeof n.id !== "string") continue;
        counts.set(label, (counts.get(label) || 0) + 1);
        names.set(n.id, counts.get(label) > 1 ? `${label} ${counts.get(label)}` : label);
    }
    const edges = (Array.isArray(graph?.edges) ? graph.edges : []).slice(0, 160)
        .filter((e) => names.has(e?.source) && names.has(e?.target)).map((e) => `${names.get(e.source)} -> ${names.get(e.target)}`);
    if (!names.size) return { text: "The canvas is empty.", edges: 0 };
    return { text: `Components: ${[...names.values()].join(", ")}.\nConnections: ${edges.join("; ") || "none yet"}.`, edges: edges.length };
}

/** Stages only move forward, one at a time. */
function nextStage(current, wanted) {
    const now = STAGES.indexOf(current);
    return STAGES.indexOf(wanted) > now ? STAGES[now + 1] : current;
}

async function reply({ ask, state, transcript, languageCode }) {
    const system = `You are a senior tech lead running a spoken system design interview. Challenge: ${state.prompt}
Stage now: ${state.stage}. Stages in order: discovery (requirements and assumptions), drawing (candidate draws on a canvas), deep_dive (trade-offs, failures, scaling), feedback (honest summary of strengths and gaps).
The drawing so far:
${describeGraph(state.graph).text}
React to what the candidate actually said or drew. Refer only to components that are in the drawing. Point out one concrete problem or strength, then ask exactly one question. Do not give the full solution. Do not praise an answer that is wrong, empty or off topic.
Write at most 60 words of plain spoken ${LANGUAGES[languageCode]}, without markdown.
Return JSON: {"reply": "...", "stage": "the stage the interview should be in after this reply"}`;
    const turn = transcript ? `The candidate said: ${transcript}` : "The candidate changed the drawing without speaking. Comment on it.";
    const messages = [{ role: "user", content: `${state.history.length ? `Conversation so far:\n${state.history.map((h) => `${h.who}: ${h.text}`).join("\n")}\n\n` : ""}${turn}` }];
    return ask({
        system, messages, json: true, fast: true,
        accept: (text) => {
            const out = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
            const critique = str(out.reply, 900);
            return critique ? { critique, stage: nextStage(state.stage, out.stage) } : null;
        },
    });
}

async function speak(text, languageCode) {
    const result = await sarvam.textToSpeech(text, languageCode, "priya");
    return result?.audios?.[0] || null;
}

function attach(io, { ask = completeText, voice = speak, now = Date.now } = {}) {
    const asked = new Map(); // user id -> times of recent AI replies

    io.on("connection", (socket) => {
        let state = null;
        let busy = false;
        let waiting = null;
        let lastCanvas = -Infinity;

        socket.on("interview_start", (data) => {
            const prompt = str(data?.challengePrompt, 2000);
            if (!prompt) return;
            state = { id: str(data.challengeId, 100), prompt, stage: "discovery", graph: null, history: [] };
            waiting = null;
            socket.emit("architecture_evaluation", {
                kind: "introduction", languageCode: "en-IN", nextStage: "discovery",
                critique: `Welcome, I'm your tech lead for today. The challenge: ${prompt} We start with requirements, then you draw the architecture, and at the end we look at trade-offs.`,
            });
        });

        socket.on("canvas_update", (graph) => {
            if (state) state.graph = { nodes: graph?.nodes, edges: graph?.edges };
            socket.emit("canvas_synced");
        });

        socket.on("evaluate_architecture", (data) => {
            if (!state) return socket.emit("architecture_evaluation_error", { message: "Choose a challenge first." });
            if (data?.graph) state.graph = { nodes: data.graph.nodes, edges: data.graph.edges };
            const transcript = data?.triggerSource === "user_pause" ? str(data.transcript, 3000) : "";
            if (!transcript) {
                if (data?.triggerSource === "user_pause") return;
                if (busy || now() - lastCanvas < CANVAS_PAUSE || describeGraph(state.graph).edges < 2) return;
                lastCanvas = now();
            }
            const request = { transcript, languageCode: LANGUAGES[data?.languageCode] ? data.languageCode : "en-IN" };
            if (busy) { // join an answer given while the previous one is being read
                waiting = waiting ? { ...request, transcript: `${waiting.transcript} ${transcript}` } : request;
                return;
            }
            void run(request);
        });

        async function run(request) {
            const userId = socket.data.user?.id ?? socket.id;
            const recent = (asked.get(userId) || []).filter((t) => now() - t < 60000);
            if (recent.length >= PER_MINUTE) return socket.emit("architecture_evaluation_error", { message: "The interviewer needs a short break. Try again in a minute." });
            asked.set(userId, [...recent, now()]);

            busy = true;
            const current = state;
            try {
                const { critique, stage } = await reply({ ask, state: current, ...request });
                if (current !== state || !socket.connected) return; // another challenge was started meanwhile
                current.stage = stage;
                current.history.push(...(request.transcript ? [{ who: "Candidate", text: request.transcript.slice(0, 800) }] : []), { who: "Interviewer", text: critique });
                current.history = current.history.slice(-12);
                socket.emit("architecture_evaluation", { critique, languageCode: request.languageCode, nextStage: stage });
                const audioBase64 = await Promise.resolve(voice(critique, request.languageCode)).catch(() => null);
                if (current !== state) return;
                if (audioBase64) socket.emit("critique_audio", { audioBase64, mimeType: "audio/wav" });
                else socket.emit("critique_audio_error", { message: "The voice is unavailable right now. You can read the reply instead." });
            } catch {
                if (current === state) socket.emit("architecture_evaluation_error", { message: "The interviewer could not answer. Please say that again." });
            } finally {
                busy = false;
                const next = waiting;
                waiting = null;
                if (next && socket.connected) void run(next);
            }
        }

        socket.on("disconnect", () => {
            waiting = null;
            const userId = socket.data.user?.id ?? socket.id;
            if (!(asked.get(userId) || []).some((t) => now() - t < 60000)) asked.delete(userId);
        });
    });
}

module.exports = { attach, describeGraph, nextStage };
