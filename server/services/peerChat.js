// Peer learning chat rooms. The server decides who wrote a message; clients only send text.
const jwt = require("jsonwebtoken");
const pool = require("../config/dbConfig");
const { completeText } = require("./llmText");

const ROOMS = new Set(["frontend", "backend", "system-design", "dsa"]);
const MAX_LENGTH = 2000;
const HISTORY = 50;

async function userFromToken(token) {
    const { userId } = jwt.verify(String(token || ""), process.env.JWT_SECRET);
    const { rows } = await pool.query("SELECT id, COALESCE(NULLIF(name, ''), username) AS name FROM users WHERE id = $1", [userId]);
    if (!rows[0]) throw new Error("unknown user");
    return rows[0];
}

function attach(io, { findUser = userFromToken, ask = completeText } = {}) {
    const history = new Map([...ROOMS].map((r) => [r, []])); // kept until the server restarts
    const sent = new Map(); // user id -> times of recent messages
    let nextId = 1;

    const post = (room, message) => {
        const full = { id: nextId++, room, time: new Date().toISOString(), bot: false, ...message };
        const list = history.get(room);
        list.push(full);
        if (list.length > HISTORY) list.shift();
        io.to(room).emit("receive_message", full);
        return full;
    };

    io.use(async (socket, next) => {
        try { socket.data.user = await findUser(socket.handshake.auth?.token); next(); }
        catch { next(new Error("Please sign in again.")); }
    });

    io.on("connection", (socket) => {
        const { user } = socket.data;

        socket.on("join_room", (room, ack) => {
            const reply = typeof ack === "function" ? ack : () => {};
            if (!ROOMS.has(room)) return reply({ ok: false, error: "This room does not exist." });
            socket.join(room);
            reply({ ok: true, you: user.id, messages: history.get(room) });
        });

        socket.on("send_message", async (data, ack) => {
            const reply = typeof ack === "function" ? ack : () => {};
            const room = data?.room;
            const text = typeof data?.message === "string" ? data.message.trim() : "";
            if (!ROOMS.has(room) || !socket.rooms.has(room)) return reply({ ok: false, error: "Join the room first." });
            if (!text) return reply({ ok: false, error: "Write a message first." });
            if (text.length > MAX_LENGTH) return reply({ ok: false, error: `Messages can have up to ${MAX_LENGTH} characters.` });

            const now = Date.now();
            const recent = (sent.get(user.id) || []).filter((t) => now - t < 10000);
            if (recent.length >= 8) return reply({ ok: false, error: "You are sending messages too quickly." });
            sent.set(user.id, [...recent, now]);

            post(room, { userId: user.id, author: user.name, message: text });
            reply({ ok: true });

            if (!/@nitibot\b/i.test(text)) return;
            io.to(room).emit("bot_typing", true);
            let answer;
            try {
                const context = history.get(room).slice(-7, -1).map((m) => `${m.author}: ${m.message.slice(0, 500)}`).join("\n");
                answer = await ask({
                    system: `You are NitiBot, a helpful assistant in a peer learning chat about ${room}. Answer the question in under 120 words, plain text or light markdown. Recent discussion, for context only:\n${context}`,
                    messages: [{ role: "user", content: text.replace(/@nitibot\b/gi, "").trim() || "Hello" }],
                });
            } catch { answer = "Sorry, I can't answer right now. Please try again in a minute."; }
            io.to(room).emit("bot_typing", false);
            post(room, { author: "NitiBot", bot: true, message: String(answer).slice(0, 4000) });
        });
    });
}

module.exports = { attach, ROOMS, MAX_LENGTH };
