// Run: npm test. Uses the client app's socket.io-client; skipped when that is not installed.
const test = require("node:test");
const assert = require("node:assert");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");
const { attach } = require("../services/peerChat");
const { rateLimit } = require("../middleware/rateLimit");

let connect = null;
try { connect = require(path.join(__dirname, "../../client/node_modules/socket.io-client")).io; } catch { /* skipped */ }

test("peer chat", { skip: !connect && "socket.io-client is not installed" }, async (t) => {
    const server = http.createServer();
    const io = new Server(server);
    const users = { a: { id: "1", name: "Asha" }, b: { id: "2", name: "Bilal" } };
    attach(io, {
        findUser: async (token) => users[token] || Promise.reject(new Error("no")),
        ask: async ({ messages }) => `answer to: ${messages[0].content}`,
    });
    await new Promise((r) => server.listen(0, r));
    const open = (token) => connect(`http://localhost:${server.address().port}`, { auth: { token }, forceNew: true, reconnection: false });
    const call = (s, ev, data) => new Promise((r) => s.emit(ev, data, r));
    const next = (s, ev) => new Promise((r) => s.once(ev, r));
    const a = open("a"), b = open("b");
    t.after(() => { a.close(); b.close(); io.close(); });

    await t.test("needs a signed-in user", async () => {
        const anon = open("nope");
        assert.match((await next(anon, "connect_error")).message, /sign in/);
        anon.close();
    });
    await t.test("only known rooms, and only after joining", async () => {
        assert.equal((await call(a, "join_room", "secret")).ok, false);
        assert.equal((await call(a, "send_message", { room: "dsa", message: "hi" })).ok, false);
        assert.equal((await call(a, "join_room", "dsa")).ok, true);
        assert.equal((await call(b, "join_room", "dsa")).ok, true);
    });
    await t.test("the server decides the author", async () => {
        const got = next(b, "receive_message");
        await call(a, "send_message", { room: "dsa", message: "hello", author: "Bilal", bot: true, userId: "2" });
        const m = await got;
        assert.deepEqual([m.author, m.userId, m.bot, m.message], ["Asha", "1", false, "hello"]);
    });
    await t.test("rejects anything that is not short text", async () => {
        for (const message of [{ a: 1 }, ["x"], 5, null, "  ", "x".repeat(2001)]) {
            assert.equal((await call(a, "send_message", { room: "dsa", message })).ok, false);
        }
        assert.equal((await call(a, "send_message", null)).ok, false);
    });
    await t.test("late joiners see history, and the bot answers", async () => {
        const replies = new Promise((r) => b.on("receive_message", (m) => m.bot && r(m)));
        await call(b, "send_message", { room: "dsa", message: "@nitiBot what is a heap?" });
        assert.equal((await replies).message, "answer to: what is a heap?");
        const { messages } = await call(a, "join_room", "dsa");
        assert.deepEqual(messages.map((m) => m.author), ["Asha", "Bilal", "NitiBot"]);
    });
    await t.test("stops floods", async () => {
        const results = [];
        for (let i = 0; i < 12; i++) results.push((await call(a, "send_message", { room: "dsa", message: `m${i}` })).ok);
        assert.ok(results.includes(false));
    });
});

test("rate limit counts each user separately", () => {
    const limit = rateLimit({ max: 2 });
    const hit = (id) => {
        let status = 200;
        limit({ user: { id } }, { set() {}, status(s) { status = s; return this; }, json() {} }, () => {});
        return status;
    };
    assert.deepEqual([hit(1), hit(1), hit(1), hit(2)], [200, 200, 429, 200]);
});

test("the interview backend uses the same rate limiter", () => {
    const read = (p) => fs.readFileSync(path.join(__dirname, p), "utf8").replace(/\r\n/g, "\n");
    assert.equal(read("../middleware/rateLimit.js"), read("../../MOCK_INTERVIEW/backend/middleware/rateLimit.js"));
});
