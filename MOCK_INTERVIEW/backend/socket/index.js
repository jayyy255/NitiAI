// Shared interview rooms. The server owns the questions, the clock, the grading and the scores.
// Each participant moves through coding -> voice -> results at their own pace.
//
// A participant is identified by a private playerId kept in their browser tab, so a refresh resumes
// their place and two people may share a name. Only the public `id` is ever sent to other people.
// Rooms live in memory: restarting the server ends them.
const crypto = require('crypto');
const { buildContent, normaliseConfig } = require('../services/interviewContent');
const { gradeSubmission, ExecutionUnavailableError } = require('../services/codeGrader');

const rooms = new Map();
const TIMES = {
    lobbyGrace: 8 * 1000, // a refresh in the lobby must not remove or start without that person
    emptyLobby: 2 * 60 * 1000,
    emptyRoom: 30 * 60 * 1000, // keep results available for a while
    lateFinish: 30 * 1000, // extra time for browsers to hand in work when the clock runs out
};
const HINT_COST = 1, REVEAL_COST = 5; // points out of 10 per question

const stagesOf = (config) => [config.dsaCount ? 'coding' : null, config.rounds.length ? 'voice' : null, 'results'].filter(Boolean);
const nextStage = (room, stage) => { const s = stagesOf(room.config); return s[s.indexOf(stage) + 1] || 'results'; };
const cleanName = (name) => String(name || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);

function uniqueName(room, wanted) {
    const taken = new Set([...room.players.values()].map((p) => p.name.toLowerCase()));
    if (!taken.has(wanted.toLowerCase())) return wanted;
    for (let i = 2; ; i++) if (!taken.has(`${wanted} (${i})`.toLowerCase())) return `${wanted} (${i})`;
}

// ---------------------------------------------------------------- scoring

function questionPoints(q) {
    if (!q || !q.submitted) return null;
    return Math.max(0, Math.round((10 * (q.total ? q.passed / q.total : 0) - q.hints * HINT_COST - (q.revealed ? REVEAL_COST : 0)) * 10) / 10);
}

function scoreOf(room, player) {
    const coding = Array.from({ length: room.config.dsaCount }, (_, i) => {
        const q = player.questions[i];
        return {
            title: room.content && room.content.dsa[i] ? room.content.dsa[i].title : `Question ${i + 1}`,
            points: questionPoints(q), passed: q && q.submitted ? q.passed : 0, total: q && q.submitted ? q.total : 0,
            language: q && q.submitted ? q.language : null, code: q && q.submitted ? q.code : null,
            hints: q ? q.hints : 0, revealed: Boolean(q && q.revealed), seconds: q && q.submitted ? q.seconds : null,
        };
    });
    const voice = room.config.rounds.map((round) => {
        const scored = player.answers.filter((a) => a.round === round && a.score !== null);
        return { round, answered: player.answers.filter((a) => a.round === round).length, points: scored.length ? Math.round((scored.reduce((n, a) => n + a.score, 0) / scored.length) * 10) / 10 : null };
    });
    const parts = [...coding, ...voice];
    const points = Math.round(parts.reduce((n, p) => n + (p.points || 0), 0) * 10) / 10;
    const max = parts.length * 10;
    const attempted = parts.some((p) => p.points !== null);
    return { coding, voice, points, max, percentage: attempted && max ? Math.round((points / max) * 100) : null };
}

// ---------------------------------------------------------------- what browsers receive

function publicRoom(room) {
    return {
        id: room.id, started: Boolean(room.startedAt),
        config: { type: room.config.type, rounds: room.config.rounds, dsaCount: room.config.dsaCount, difficulty: room.config.difficulty, capacity: room.config.capacity, seconds: room.config.seconds },
        stages: stagesOf(room.config), contentReady: Boolean(room.content), contentError: room.contentError || null,
        // Browsers count down from this, so clocks agree even if the device time is wrong.
        secondsLeft: room.deadline ? Math.max(0, Math.round((room.deadline - Date.now()) / 1000)) : null,
        participants: [...room.players.values()].map((p) => {
            const s = scoreOf(room, p);
            return { id: p.id, name: p.name, isReady: p.ready, connected: Boolean(p.socketId), stage: p.stage, submitted: s.coding.filter((q) => q.points !== null).length, solved: s.coding.filter((q) => q.total && q.passed === q.total).length, points: s.points, finishedAt: p.finishedAt };
        }),
    };
}

// Questions are only revealed once the interview has started for that person.
const privateState = (room, p) => ({ id: p.id, name: p.name, stage: p.stage, questionIndex: p.questionIndex, drafts: p.drafts, content: p.stage === 'lobby' ? null : room.content });

function init(io, overrides = {}) {
    const times = { ...TIMES, ...overrides };
    const broadcast = (room) => io.to(room.id).emit('room-update', publicRoom(room));
    const tell = (room, p) => p.socketId && io.to(p.socketId).emit('you', privateState(room, p));
    const connected = (room) => [...room.players.values()].filter((p) => p.socketId);

    function destroy(room) {
        clearTimeout(room.clock); clearTimeout(room.cleanup);
        rooms.delete(room.id);
    }
    function scheduleCleanup(room) {
        clearTimeout(room.cleanup);
        if (connected(room).length) return;
        room.cleanup = setTimeout(() => { if (!connected(room).length) destroy(room); }, room.startedAt ? times.emptyRoom : times.emptyLobby);
        if (room.cleanup.unref) room.cleanup.unref();
    }

    function startClock(room) {
        if (room.deadline || !room.startedAt || !room.content) return;
        room.deadline = Date.now() + room.config.seconds * 1000;
        for (const p of room.players.values()) p.questionStart = Date.now();
        room.clock = setTimeout(() => {
            for (const p of room.players.values()) if (p.stage !== 'results') finish(room, p);
            broadcast(room);
        }, room.config.seconds * 1000 + times.lateFinish);
        if (room.clock.unref) room.clock.unref();
    }

    function maybeStart(room) {
        const here = connected(room);
        if (room.startedAt || !here.length || !here.every((p) => p.ready)) return;
        room.startedAt = Date.now();
        for (const p of room.players.values()) p.stage = stagesOf(room.config)[0];
        startClock(room);
        for (const p of room.players.values()) tell(room, p);
    }

    function finish(room, p) { p.stage = 'results'; p.finishedAt = p.finishedAt || Date.now(); tell(room, p); }
    function advance(room, p) {
        const to = nextStage(room, p.stage);
        if (to === 'results') return finish(room, p);
        p.stage = to; tell(room, p);
    }

    async function loadContent(room) {
        if (room.loading || room.content) return;
        room.loading = true; room.contentError = null;
        try { room.content = await buildContent(room.config); }
        catch (err) { console.error(`Room ${room.id}: could not build questions:`, err.message); room.contentError = 'Could not prepare the questions.'; }
        room.loading = false;
        if (!rooms.has(room.id)) return;
        startClock(room);
        for (const p of room.players.values()) tell(room, p);
        broadcast(room);
    }

    io.on('connection', (socket) => {
        let room = null, me = null;
        const on = (event, handler) => socket.on(event, async (data, ack) => {
            const reply = typeof ack === 'function' ? ack : typeof data === 'function' ? data : () => {};
            try {
                // Only a participant's own current connection may act, and only on their own room.
                if (!room || !me || me.socketId !== socket.id) return reply({ ok: false, error: 'You are not in this room.' });
                reply({ ok: true, ...((await handler(data && typeof data === 'object' ? data : {})) || {}) });
            } catch (err) {
                if (!err.expected) console.error(`Room event ${event} failed:`, err);
                reply({ ok: false, error: err.expected ? err.message : 'Something went wrong. Please try again.' });
            }
        });
        const refuse = (message) => Object.assign(new Error(message), { expected: true });

        // A config creates the room; without one the room must already exist.
        socket.on('join-room', (data, ack) => {
            const reply = typeof ack === 'function' ? ack : () => {};
            const { roomId, username, playerId, config } = data || {};
            const id = String(roomId || '').toUpperCase();
            if (!/^[A-Z0-9-]{4,24}$/.test(id) || !/^[\w-]{16,64}$/.test(playerId || '')) return reply({ ok: false, code: 'invalid', error: 'This link is not valid.' });
            if (room) return reply({ ok: false, code: 'invalid', error: 'Already in a room.' });

            let r = rooms.get(id);
            if (!r) {
                if (!config) return reply({ ok: false, code: 'not-found', error: 'This room does not exist or has ended.' });
                r = { id, config: normaliseConfig(config), players: new Map(), content: null, startedAt: null, deadline: null, createdAt: Date.now() };
                rooms.set(id, r);
                loadContent(r);
            }
            let p = r.players.get(playerId);
            if (!p) {
                const name = cleanName(username);
                if (!name) return reply({ ok: false, code: 'name', error: 'Enter your name to join.' });
                if (r.players.size >= r.config.capacity) return reply({ ok: false, code: 'full', error: `This room is full (${r.config.capacity} people).` });
                if (r.deadline && Date.now() > r.deadline) return reply({ ok: false, code: 'ended', error: 'This interview has already ended.' });
                p = { id: crypto.randomBytes(6).toString('hex'), name: uniqueName(r, name), ready: false, stage: r.startedAt ? stagesOf(r.config)[0] : 'lobby', questionIndex: 0, questions: [], answers: [], drafts: {}, questionStart: Date.now(), finishedAt: null };
                r.players.set(playerId, p);
            }
            clearTimeout(p.leaving);
            if (p.socketId && p.socketId !== socket.id) io.to(p.socketId).emit('replaced'); // same tab opened twice
            p.socketId = socket.id;
            room = r; me = p;
            socket.join(id);
            clearTimeout(r.cleanup);
            reply({ ok: true, you: privateState(r, p), room: publicRoom(r) });
            broadcast(r);
        });

        on('player-ready', ({ isReady }) => {
            if (room.startedAt) return;
            me.ready = isReady === true;
            maybeStart(room);
            broadcast(room);
        });

        on('retry-content', () => { loadContent(room); broadcast(room); });

        on('save-draft', ({ questionIndex, language, code }) => {
            if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= room.config.dsaCount || !['javascript', 'python', 'cpp'].includes(language) || typeof code !== 'string') return;
            me.drafts[questionIndex] = { ...(me.drafts[questionIndex] || {}), language, [language]: code.slice(0, 20000) };
        });

        // Grades on the server. If some tests fail, nothing is final until the person confirms.
        on('submit-code', async ({ questionIndex, language, code, final }) => {
            if (me.stage !== 'coding') throw refuse('You have already finished coding.');
            if (questionIndex !== me.questionIndex) throw refuse('That question was already submitted.');
            const problem = room.content && room.content.dsa[questionIndex];
            if (!problem) throw refuse('The question is still loading.');
            if (me.grading) throw refuse('Your last submission is still being checked.');
            me.grading = true;
            let result;
            try {
                result = await gradeSubmission({ code: String(code || '').slice(0, 50000), language, testCases: problem.testCases, functionName: problem.functionName, anyOrder: problem.anyOrder, executionUrl: process.env.EXECUTION_API_URL });
            } catch (err) {
                if (err instanceof ExecutionUnavailableError) throw refuse('Code cannot be checked right now. Your work is kept; please try again shortly.');
                throw err;
            } finally { me.grading = false; }
            if (me.stage !== 'coding' || questionIndex !== me.questionIndex) return { result, accepted: false };
            const passed = result.results.filter((t) => t.passed).length, total = problem.testCases.length;
            if (!result.success && final !== true) return { result, accepted: false };
            const prev = me.questions[questionIndex] || { hints: 0, revealed: false };
            me.questions[questionIndex] = { ...prev, submitted: true, passed, total, language, code: String(code || '').slice(0, 20000), seconds: Math.round((Date.now() - me.questionStart) / 1000) };
            me.questionStart = Date.now();
            if (questionIndex + 1 < room.content.dsa.length) { me.questionIndex++; tell(room, me); } else advance(room, me);
            broadcast(room);
            return { result, accepted: true };
        });

        on('finish-voice', ({ answers }) => {
            if (me.stage !== 'voice') return;
            me.answers = (Array.isArray(answers) ? answers : []).slice(0, 60)
                .filter((a) => a && room.config.rounds.includes(a.round) && typeof a.text === 'string' && a.text.trim())
                .map((a) => ({ round: a.round, question: String(a.question || '').slice(0, 1000), text: a.text.slice(0, 4000), score: Number.isFinite(a.score) ? Math.min(10, Math.max(0, a.score)) : null }));
            advance(room, me);
            broadcast(room);
        });

        on('leave-room', () => {
            if (!room.startedAt) for (const [k, p] of room.players) if (p === me) room.players.delete(k);
            me.socketId = null;
            socket.leave(room.id);
            maybeStart(room); broadcast(room); scheduleCleanup(room);
            room = me = null;
        });

        socket.on('disconnect', () => {
            if (!room || !me || me.socketId !== socket.id) return;
            const r = room, p = me;
            p.socketId = null;
            broadcast(r);
            if (!r.startedAt) {
                p.leaving = setTimeout(() => {
                    if (p.socketId || r.startedAt) return;
                    for (const [k, x] of r.players) if (x === p) r.players.delete(k);
                    maybeStart(r); broadcast(r);
                }, times.lobbyGrace);
                if (p.leaving.unref) p.leaving.unref();
            }
            scheduleCleanup(r);
        });
    });
}

/** Records help used on the question a participant is currently on. */
function recordHelp(roomId, playerId, mode) {
    const room = rooms.get(String(roomId || '').toUpperCase()), p = room && room.players.get(playerId);
    if (!p || p.stage !== 'coding') return;
    const q = (p.questions[p.questionIndex] = p.questions[p.questionIndex] || { hints: 0, revealed: false });
    if (mode === 'reveal') q.revealed = true; else q.hints++;
}

function findPlayer(roomId, playerId) {
    const room = rooms.get(String(roomId || '').toUpperCase()), player = room && room.players.get(playerId);
    return player ? { room, player, score: scoreOf(room, player) } : null;
}

module.exports = { init, rooms, recordHelp, findPlayer, publicRoom };
