// Unit tests for the services behind the planner, voice resume, resume files, recommendations and
// the system design interview. No network, database or AI.
const test = require("node:test");
const assert = require("node:assert");
const zlib = require("node:zlib");
const { EventEmitter } = require("node:events");

const { normalizeRoadmap } = require("../services/roadmapService");
const voice = require("../services/voiceInterview");
const { resumeLatex } = require("../services/latex");
const { docxText } = require("../services/docx");
const { closestRole } = require("../services/roleMatch");
const design = require("../services/systemDesignInterview");

test("roadmap: odd AI output becomes valid tasks", () => {
    const r = normalizeRoadmap({
        milestones: [{ title: "", tasks: [{ title: "Learn SQL", priority: "URGENT!!", estimated_hours: "lots" }, { title: "Build an app", prerequisites: [0, 1, 99] }] }],
    }, "Backend Developer");
    assert.ok(r.title);
    assert.ok(r.milestones[0].title);
    const tasks = r.milestones.flatMap((m) => m.tasks);
    assert.equal(tasks.length, 2);
    for (const t of tasks) assert.ok(["low", "medium", "high", "critical"].includes(t.priority), t.priority);
});

test("voice resume: every topic is reached with at most one follow-up", () => {
    let state = { stepIndex: 0, followedUp: false, done: false };
    let turns = 0;
    while (!state.done) {
        state = voice.nextTurn({ ...state, answered: true, followUp: "Anything else?", totalSteps: 5 });
        assert.ok(++turns <= 10, "never ends");
    }
    assert.equal(turns, 10);
    // An unanswered question is repeated once and then skipped.
    const repeat = voice.nextTurn({ stepIndex: 2, followedUp: false, answered: false, followUp: "", totalSteps: 5 });
    assert.deepEqual([repeat.stepIndex, repeat.followedUp], [2, true]);
    assert.equal(voice.nextTurn({ ...repeat, answered: false, followUp: "", totalSteps: 5 }).stepIndex, 3);
});

test("voice resume: a section the AI forgets is kept, and years are not counted twice", () => {
    const before = voice.cleanResume({ name: "Asha", technical_skills: ["Java"] });
    const after = voice.cleanResume({ name: "", technical_skills: ["Java", "java", "SQL"] });
    const kept = voice.keepCollected(before, after);
    assert.equal(kept.name, "Asha");
    assert.deepEqual(kept.technical_skills, ["Java", "SQL"]);
    assert.equal(voice.yearsOfExperience([{ start_date: "2020-01", end_date: "2022-01" }, { start_date: "2021-01", end_date: "2023-01" }]), 3);
    assert.equal(voice.yearsOfExperience([{ title: "Intern" }]), null);
    assert.ok(voice.isEmpty({ foo: "bar" }));
});

test("LaTeX: text is escaped, sections follow the layout, links are checked", () => {
    const out = resumeLatex({
        extracted_name: "R&D_Lead 100% {x} \\input{/etc/passwd}", technical_skills: ["C#", "Node.js"], professional_summary: "Saves $5 ~ daily",
        experience: [{ title: "Dev", company: "A&B", start_date: "2020", end_date: "Present", description: "- one\n- two" }],
        projects: [{ name: "P", url: "javascript:alert(1)", technologies: ["Go"] }],
        template_layouts: { classic: { section_order: ["skills", "experience"] } },
    }, "classic");
    assert.ok(out.includes("R\\&D\\_Lead 100\\% \\{x\\} \\textbackslash{}input\\{/etc/passwd\\}"));
    assert.ok(out.includes("C\\#"));
    assert.ok(out.indexOf("section*{Skills}") < out.indexOf("section*{Experience}"));
    assert.ok(out.includes("\\item {}one"));
    assert.ok(!/\\href\{[^}]*javascript/.test(out.replace("https://javascript", "")) );
    assert.equal((out.match(/\\begin\{/g) || []).length, (out.match(/\\end\{/g) || []).length);
    assert.match(resumeLatex({}, "__proto__"), /\\documentclass/);
});

function zip(name, content) {
    const data = zlib.deflateRawSync(Buffer.from(content));
    const file = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt16LE(file.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt16LE(file.length, 28);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + file.length + data.length, 16);
    return Buffer.concat([local, file, data, central, file, end]);
}

test("DOCX: text is read, and a broken file gives a clear error", () => {
    const xml = "<w:document><w:p><w:r><w:t>Asha &amp; Co</w:t></w:r></w:p><w:p><w:r><w:t>Java</w:t><w:tab/><w:t>&#8377;5</w:t></w:r></w:p></w:document>";
    assert.equal(docxText(zip("word/document.xml", xml)), "Asha & Co\nJava\t₹5");
    for (const bad of [Buffer.from("hello"), Buffer.alloc(0), zip("other.xml", "x"), zip("word/document.xml", xml).subarray(40)])
        assert.throws(() => docxText(bad), (e) => e.status === 400);
});

test("roles: the same job is matched, a similar name is not", () => {
    const market = ["AI/ML Engineer", "Data Scientist", "Data Engineer", "Data Analyst", "Backend Developer", "DevOps / Cloud Engineer"];
    const find = (t) => closestRole(t, market, (x) => x);
    assert.equal(find("Machine Learning Engineer"), "AI/ML Engineer");
    assert.equal(find("Data Analyst"), "Data Analyst");
    assert.equal(find("Data Engineer"), "Data Engineer");
    assert.equal(find("Cloud Engineer"), "DevOps / Cloud Engineer");
    assert.equal(find("Product Manager"), undefined);
    assert.equal(find(""), undefined);
});

test("system design: the interviewer answers, joins waiting answers and leaves the drawing alone while it is small", async () => {
    const io = new EventEmitter();
    const asked = [];
    let release;
    design.attach(io, {
        ask: async ({ messages, system, accept }) => {
            asked.push({ said: messages[0].content, system });
            if (asked.length === 1) await new Promise((r) => { release = r; });
            return accept('{"reply":"Where do writes go?","stage":"feedback"}');
        },
        voice: async () => "QUJD",
    });
    const socket = new EventEmitter();
    const sent = [];
    const send = socket.emit.bind(socket);
    socket.data = { user: { id: "u1" } };
    socket.connected = true;
    io.emit("connection", socket);
    socket.emit = (name, data) => { sent.push([name, data]); };
    const tick = () => new Promise((r) => setTimeout(r, 5));

    send("evaluate_architecture", { triggerSource: "user_pause", transcript: "hi" });
    assert.equal(sent[0][0], "architecture_evaluation_error");

    send("interview_start", { challengeId: "c", challengePrompt: "Design a URL shortener" });
    const graph = { nodes: [{ id: "a", data: { label: "Client" } }, { id: "b", data: { label: "Cache" } }], edges: [{ source: "a", target: "b" }, { source: "a", target: "zzz" }] };
    send("canvas_update", graph);
    send("evaluate_architecture", { triggerSource: "canvas", graph });
    await tick();
    assert.equal(asked.length, 0, "one line is too little to comment on");

    for (const transcript of ["first", "second", "third"]) send("evaluate_architecture", { triggerSource: "user_pause", transcript, languageCode: "hi-IN" });
    await tick();
    release();
    await tick();
    assert.equal(asked.length, 2);
    assert.match(asked[0].system, /Client -> Cache/);
    assert.match(asked[1].said, /second third/);
    const replies = sent.filter(([n, d]) => n === "architecture_evaluation" && d.kind !== "introduction").map(([, d]) => d);
    assert.deepEqual(replies.map((r) => r.nextStage), ["drawing", "deep_dive"], "stages move one at a time");
    assert.ok(sent.some(([n]) => n === "critique_audio"));
});
