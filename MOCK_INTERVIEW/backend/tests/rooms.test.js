// node --test tests/   Room rules, with question generation and grading replaced by fakes.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { Server } = require('socket.io');
const { io: connect } = require(path.join(__dirname, '../../frontend/node_modules/socket.io-client'));

const fake = (file, exports) => { const f = require.resolve(file); require.cache[f] = { id: f, filename: f, loaded: true, exports }; };
const real = require('../services/interviewContent');
let buildDelay = 0;
fake('../services/interviewContent', {
  ...real,
  buildContent: async (c) => {
    await new Promise((r) => setTimeout(r, buildDelay));
    return { dsa: Array.from({ length: c.dsaCount }, (_, i) => ({ title: `Q${i + 1}`, testCases: [{}, {}] })), voice: c.rounds.map((round) => ({ round, question: 'Why?' })) };
  },
});
const { ExecutionUnavailableError } = require('../services/codeGrader');
fake('../services/codeGrader', {
  ExecutionUnavailableError,
  gradeSubmission: async ({ code }) => {
    if (code === 'down') throw new ExecutionUnavailableError('x');
    const n = code === 'right' ? 2 : code === 'half' ? 1 : 0;
    return { success: n === 2, results: [{ passed: n > 0 }, { passed: n > 1 }] };
  },
});
const { init, rooms, findPlayer, recordHelp } = require('../socket');

const server = http.createServer(), io = new Server(server);
init(io, { lobbyGrace: 150, emptyLobby: 200, emptyRoom: 400, lateFinish: 100 });
let url; const open = [];
test.before(() => new Promise((r) => server.listen(0, () => { url = `http://localhost:${server.address().port}`; r(); })));
test.after(() => { open.forEach((s) => s.disconnect()); io.close(); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0; const roomId = () => `TEST${++n}`;
const CFG = { type: 'hybrid', dsaCount: 1, vivaCount: 1, rounds: ['technical'], capacity: 3 };

async function join(id, name, config, playerId = `player-${Math.random().toString(36).slice(2)}-0000000000`) {
  const s = connect(url, { forceNew: true, reconnection: false }); open.push(s);
  const p = { s, playerId, name };
  s.on('room-update', (r) => { p.room = r; }); s.on('you', (y) => { p.you = y; });
  p.send = (e, d = {}) => new Promise((r) => s.emit(e, d, r));
  p.joined = await new Promise((r) => s.emit('join-room', { roomId: id, username: name, playerId, config }, r));
  if (p.joined.ok) { p.you = p.joined.you; p.room = p.joined.room; }
  await wait(30);
  return p;
}
const ready = async (...ps) => { for (const p of ps) await p.send('player-ready', { isReady: true }); await wait(40); };
const names = (p) => p.room.participants.map((x) => x.name);

test('everyone gets the same questions, hidden until the start, and starts together', async () => {
  const id = roomId(), a = await join(id, 'Asha', CFG), b = await join(id, 'Bilal'), c = await join(id, 'Chen');
  assert.deepEqual(names(a), ['Asha', 'Bilal', 'Chen']);
  assert.equal(b.you.content, null);
  await ready(a, b);
  assert.equal(a.room.started, false);
  await ready(c);
  assert.deepEqual([a, b, c].map((p) => p.you.stage), ['coding', 'coding', 'coding']);
  assert.equal(a.you.content.dsa[0].title, c.you.content.dsa[0].title);
  assert.ok(!JSON.stringify(a.room).includes(b.playerId), 'private ids are never shared');
});

test('submitting moves only that person, and guests keep the voice round', async () => {
  const id = roomId(), a = await join(id, 'Asha', CFG), b = await join(id, 'Bilal');
  await ready(a, b);
  const r = await b.send('submit-code', { questionIndex: 0, language: 'python', code: 'right' });
  await wait(40);
  assert.equal(r.accepted, true);
  assert.equal(b.you.stage, 'voice');
  assert.equal(a.you.stage, 'coding');
  assert.equal(a.room.participants.find((p) => p.name === 'Bilal').points, 10);
  await b.send('finish-voice', { answers: [{ round: 'technical', question: 'Why?', text: 'Because', score: 7 }] });
  await wait(40);
  assert.equal(b.you.stage, 'results');
  assert.equal(a.you.stage, 'coding');
  const s = findPlayer(id, b.playerId).score;
  assert.deepEqual([s.points, s.max, s.percentage], [17, 20, 85]);
});

test('wrong answers need confirmation, earn partial credit, and cannot be changed later', async () => {
  const id = roomId(), a = await join(id, 'Asha', { ...CFG, dsaCount: 2, type: 'coding' });
  await ready(a);
  const first = await a.send('submit-code', { questionIndex: 0, language: 'python', code: 'half' });
  assert.deepEqual([first.accepted, a.you.questionIndex], [false, 0]);
  recordHelp(id, a.playerId, 'hint');
  await a.send('submit-code', { questionIndex: 0, language: 'python', code: 'half', final: true }); await wait(30);
  assert.equal(a.you.questionIndex, 1);
  assert.equal(findPlayer(id, a.playerId).score.coding[0].points, 4);
  assert.equal((await a.send('submit-code', { questionIndex: 0, language: 'python', code: 'right' })).ok, false);
  const down = await a.send('submit-code', { questionIndex: 1, language: 'python', code: 'down', final: true });
  assert.match(down.error, /cannot be checked/);
  assert.equal(findPlayer(id, a.playerId).score.coding[1].points, null);
});

test('nothing attempted means no score at all', async () => {
  const id = roomId(), a = await join(id, 'Asha', { ...CFG, dsaCount: 0, includeDSA: false });
  await ready(a);
  await a.send('finish-voice', { answers: [] }); await wait(20);
  assert.equal(findPlayer(id, a.playerId).score.percentage, null);
});

test('refreshing resumes; same names coexist; capacity is enforced', async () => {
  const id = roomId(), a = await join(id, 'Rahul', CFG), b = await join(id, 'rahul');
  assert.deepEqual(names(b), ['Rahul', 'rahul (2)']);
  await ready(a, b);
  await a.send('save-draft', { questionIndex: 0, language: 'python', code: 'draft!' });
  a.s.disconnect(); await wait(30);
  assert.equal(b.room.participants[0].connected, false);
  const back = await join(id, 'ignored', undefined, a.playerId);
  assert.deepEqual([back.you.name, back.you.stage, back.you.drafts[0].python], ['Rahul', 'coding', 'draft!']);
  const late = await join(id, 'Late');
  assert.equal(late.you.stage, 'coding');
  assert.equal((await join(id, 'Fourth')).joined.code, 'full');
});

test('the clock is shared and does not restart when people join', async () => {
  const id = roomId(), a = await join(id, 'Asha', CFG);
  await ready(a);
  rooms.get(id).deadline -= 100 * 1000;
  const b = await join(id, 'Bilal');
  assert.equal(b.room.secondsLeft, a.room.secondsLeft);
  assert.ok(b.room.secondsLeft <= CFG.dsaCount * 20 * 60 + 180 - 99);
});

test('if the only unready person leaves, the round starts; a quick refresh does not trigger it', async () => {
  const id = roomId(), a = await join(id, 'Asha', CFG), b = await join(id, 'Bilal');
  await ready(a);
  b.s.disconnect(); await wait(50);
  assert.equal(a.you.stage, 'lobby');
  const b2 = await join(id, 'Bilal', undefined, b.playerId);
  await wait(200);
  assert.equal(a.you.stage, 'lobby');
  b2.s.disconnect(); await wait(250);
  assert.equal(a.you.stage, 'coding');
  assert.deepEqual(names(a), ['Asha']);
});

test('starting before the questions are ready waits for them, then starts the clock', async () => {
  buildDelay = 150;
  const id = roomId(), a = await join(id, 'Asha', CFG); await ready(a);
  assert.deepEqual([a.you.stage, a.you.content, a.room.secondsLeft], ['coding', null, null]);
  await wait(200); buildDelay = 0;
  assert.ok(a.you.content && a.room.secondsLeft > 0);
});

test('outsiders and bad links are refused', async () => {
  const id = roomId(), a = await join(id, 'Asha', CFG);
  const x = connect(url, { forceNew: true }); open.push(x);
  const r = await new Promise((ok) => x.emit('player-ready', { roomId: id, isReady: true }, ok));
  assert.equal(r.ok, false);
  x.emit('update-room-status', { roomId: id, status: 'results' }); await wait(30);
  assert.equal(a.you.stage, 'lobby');
  assert.equal((await join('NOPE99', 'X')).joined.code, 'not-found');
  assert.equal((await join(id, '   ')).joined.code, 'name');
  assert.equal((await join(id, 'X', undefined, 'short')).joined.code, 'invalid');
});

test('time up finishes everyone; empty rooms disappear', async () => {
  const id = roomId(), a = await join(id, 'Asha', CFG);
  rooms.get(id).config.seconds = 0.1;
  await ready(a); await wait(300);
  assert.equal(a.you.stage, 'results');
  a.s.disconnect(); await wait(500);
  assert.equal(rooms.has(id), false);
});
