// Generates coding problems that are guaranteed to be solvable as shown.
// Keep in sync with MOCK_INTERVIEW/backend/services/problemService.js (identical copy).
//
// The AI only writes the problem, its signature, some tests and a reference solution. Starter code is
// built here from the signature, and a test is kept only if the reference solution, run on Piston,
// returns exactly what the test expects. If that fails twice, a problem from problemBank.js is used
// and marked source: "library" so the UI can say so.
const { gradeSubmission } = require("./codeGrader");
const { providers } = require("./llmText");
const bank = require("./problemBank");

const BASE = { int: ["number", "int", "int", "0"], long: ["number", "int", "long long", "0"], float: ["number", "float", "double", "0"], bool: ["boolean", "bool", "bool", "false"], string: ["string", "str", "string", '""'] };

function typeInfo(type) {
    const m = /^(int|long|float|bool|string)((?:\[\]){0,3})$/.exec(String(type || "").trim());
    if (!m) return null;
    const depth = m[2].length / 2, [js, py, cpp, zero] = BASE[m[1]];
    let pyT = py, cppT = cpp;
    for (let i = 0; i < depth; i++) { pyT = `list[${pyT}]`; cppT = `vector<${cppT}>`; }
    return { js: js + m[2], py: pyT, cpp: cppT, zero: depth ? "{}" : zero, base: m[1], depth };
}

function fits(value, { base, depth }) {
    if (depth) return Array.isArray(value) && value.every((v) => fits(v, { base, depth: depth - 1 }));
    if (base === "string") return typeof value === "string";
    if (base === "bool") return typeof value === "boolean";
    return typeof value === "number" && Number.isFinite(value) && (base === "float" || Number.isSafeInteger(value));
}

const show = (v) => JSON.stringify(v).replace(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/g, ", ");

/** Signature + tests -> the shape the clients use. Returns null if the spec is not usable. */
function buildProblem(spec, source) {
    const { functionName: fn, params, returnType } = spec || {};
    if (!/^[A-Za-z_]\w*$/.test(fn || "") || !Array.isArray(params) || !params.length || typeof spec.description !== "string" || !spec.title) return null;
    const types = params.map((p) => typeInfo(p.type)), ret = typeInfo(returnType);
    if (!ret || types.some((t) => !t) || params.some((p) => !/^[A-Za-z_]\w*$/.test(p.name || ""))) return null;
    const right = (args) => Array.isArray(args) && args.length === params.length && args.every((a, i) => fits(a, types[i]));
    const tests = (Array.isArray(spec.tests) ? spec.tests : [])
        // Models sometimes wrap the arguments one time too many: [["abc"]] for a single string.
        .map((t) => (t && !right(t.args) && Array.isArray(t.args) && t.args.length === 1 && right(t.args[0]) ? { ...t, args: t.args[0] } : t))
        .filter((t) => t && Array.isArray(t.args) && t.args.length === params.length && t.args.every((a, i) => fits(a, types[i])) && fits(t.expected, ret))
        .map((t) => ({ input: t.args.map((a, i) => `${params[i].name} = ${show(a)}`).join(", "), output: show(t.expected) }));
    if (!tests.length) return null;
    const names = params.map((p) => p.name);
    return {
        title: String(spec.title).replace(/^LeetCode\s*#?\d*\s*[-:.]?\s*/i, "").trim() || "Coding Problem",
        description: spec.description.trim(),
        difficulty: spec.difficulty,
        functionName: fn,
        anyOrder: spec.anyOrder === true,
        example: { input: tests[0].input, output: tests[0].output },
        testCases: tests,
        boilerplates: {
            javascript: `/**\n${params.map((p, i) => ` * @param {${types[i].js}} ${p.name}`).join("\n")}\n * @return {${ret.js}}\n */\nfunction ${fn}(${names.join(", ")}) {\n  // Write your solution here\n}\n`,
            python: `def ${fn}(${params.map((p, i) => `${p.name}: ${types[i].py}`).join(", ")}) -> ${ret.py}:\n    # Write your solution here\n    pass\n`,
            cpp: `class Solution {\npublic:\n    ${ret.cpp} ${fn}(${params.map((p, i) => `${types[i].cpp}${types[i].depth ? "&" : ""} ${p.name}`).join(", ")}) {\n        // Write your solution here\n        return ${ret.zero};\n    }\n};\n`,
        },
        source,
    };
}

// ---------------------------------------------------------------- AI

const promptFor = ({ difficulty, topic, profile, avoid }) => `Write ONE original coding interview problem.
Difficulty: ${difficulty}. Topic: ${topic}.
${profile ? `Candidate background (use it only to choose a relevant theme): ${profile.slice(0, 600)}` : ""}
${avoid.length ? `Do not repeat: ${avoid.join("; ")}.` : ""}
Rules:
- One pure function. Allowed types only: int, long, float, bool, string, and arrays of them such as int[], string[], int[][].
- The statement must be complete and unambiguous, with constraints, and must not mention LeetCode.
- 5 small tests with different edge cases. "args" holds exactly one entry per parameter, in order: for f(s: string, k: int) use "args": ["abc", 2]; for f(nums: int[]) use "args": [[1, 2]].
- "solution" is a correct Python 3 function with the same name. Keep it short.
- "anyOrder" is true only if the statement says the result may be in any order.
Return ONLY this JSON, nothing else:
{"title":"...","description":"...","functionName":"camelCase","params":[{"name":"word","type":"string"},{"name":"nums","type":"int[]"}],"returnType":"int","anyOrder":false,"tests":[{"args":["ab",[1,2]],"expected":5}],"solution":"def camelCase(word, nums):\\n    return len(word) + sum(nums)"}`;

/** First complete JSON object in a model reply, ignoring fences, prose and trailing junk. */
function firstJson(text) {
    const s = String(text || "");
    for (let start = s.indexOf("{"); start >= 0; start = s.indexOf("{", start + 1)) {
        let depth = 0, inStr = false;
        for (let i = start; i < s.length; i++) {
            const c = s[i];
            if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
            if (c === '"') inStr = true;
            else if (c === "{") depth++;
            else if (c === "}" && --depth === 0) {
                try { return JSON.parse(s.slice(start, i + 1)); } catch { break; }
            }
        }
    }
    return null;
}

/** Keeps only the tests that the reference solution confirms; needs at least three. */
async function verify(spec, problem, executionUrl) {
    const r = await gradeSubmission({ code: spec.solution, language: "python", testCases: problem.testCases, executionUrl, functionName: spec.functionName, anyOrder: problem.anyOrder });
    const good = problem.testCases.filter((_, i) => r.results[i] && r.results[i].passed);
    if (good.length < 3) throw new Error(`${r.error ? `${r.error}; ` : ""}reference solution confirms only ${good.length} of ${problem.testCases.length} tests`);
    return { ...problem, testCases: good, example: { input: good[0].input, output: good[0].output } };
}

async function generateOne(opts) {
    for (const ask of providers()) {
        try {
            const spec = firstJson(await ask("You write precise coding interview problems. Reply with JSON only.", [{ role: "user", content: promptFor(opts) }], true));
            const problem = spec && buildProblem({ ...spec, difficulty: opts.difficulty }, "ai");
            if (!problem) throw new Error("reply was not a usable problem");
            return await verify(spec, problem, opts.executionUrl);
        } catch (err) {
            console.warn(`[problems] ${ask.name} attempt rejected:`, (err.response && err.response.status) || err.message);
        }
    }
    return null;
}

const capital = (s) => { const t = String(s || "").trim().toLowerCase(); return ["easy", "medium", "hard"].includes(t) ? t[0].toUpperCase() + t.slice(1) : "Medium"; };

function fromBank(difficulty, topic, used) {
    const free = bank.filter((b) => !used.has(b.title));
    const level = free.filter((b) => b.difficulty === difficulty);
    const words = String(topic || "").toLowerCase();
    const onTopic = level.filter((b) => b.topics.some((t) => words.includes(t) || t.includes(words)));
    const pool = words && onTopic.length ? onTopic : level.length ? level : free.length ? free : bank;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    used.add(pick.title);
    return buildProblem(pick, "library");
}

/** Always resolves to `count` working problems. */
async function generateProblems({ count = 1, difficulty, topic = "data structures and algorithms", profile = "", executionUrl }) {
    const level = capital(difficulty), n = Math.min(Math.max(Number(count) || 1, 1), 5);
    // Slightly different topics keep parallel requests from producing the same problem.
    const angles = ["", " (focus on arrays or strings)", " (focus on hashing, stacks or queues)", " (focus on graphs or matrices)", " (focus on greedy or dynamic programming)"];
    const made = await Promise.all(Array.from({ length: n }, (_, i) => generateOne({ difficulty: level, topic: topic + (n > 1 ? angles[(i % 4) + 1] : ""), profile, avoid: [], executionUrl })));
    const used = new Set(), out = [];
    for (const problem of made) {
        if (problem && !used.has(problem.title)) { used.add(problem.title); out.push(problem); }
        else out.push(fromBank(level, topic, used));
    }
    return out;
}

module.exports = { generateProblems, buildProblem, firstJson, fromBank };
