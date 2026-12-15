const test = require("node:test");
const assert = require("node:assert/strict");
const bank = require("../services/problemBank");
const { buildProblem, firstJson, fromBank } = require("../services/problemService");
const { gradeSubmission } = require("../services/codeGrader");

test("every library problem builds with all its tests", () => {
  for (const b of bank) {
    const p = buildProblem(b, "library");
    assert.ok(p, b.title);
    assert.equal(p.testCases.length, b.tests.length, b.title);
    for (const l of ["javascript", "python", "cpp"]) assert.match(p.boilerplates[l], new RegExp(`\\b${b.functionName}\\(`));
  }
});

test("library picks respect difficulty and topic and do not repeat", () => {
  const used = new Set();
  const a = fromBank("Easy", "strings", used), b = fromBank("Easy", "strings", used);
  assert.notEqual(a.title, b.title);
  assert.equal(a.difficulty, "Easy");
  assert.equal(fromBank("Hard", "graphs", new Set()).title, "Course Order");
});

test("JSON is recovered from messy replies and bad specs are rejected", () => {
  assert.deepEqual(firstJson('Sure!\n```json\n{"a": "}{", "b": [1]}}\n``` done'), { a: "}{", b: [1] });
  assert.equal(firstJson("no json"), null);
  const ok = { title: "T", description: "d", functionName: "f", params: [{ name: "n", type: "int" }], returnType: "int", tests: [{ args: [1], expected: 1 }, { args: ["x"], expected: 1 }, { args: [1, 2], expected: 1 }] };
  assert.equal(buildProblem(ok, "ai").testCases.length, 1, "tests that do not fit the signature are dropped");
  assert.equal(buildProblem({ ...ok, params: [{ name: "n", type: "ListNode" }] }, "ai"), null);
  assert.equal(buildProblem({ ...ok, functionName: "f; rm" }, "ai"), null);
});

const URL = process.env.PISTON_URL;
test("library solutions pass, and untouched starters run but fail, in every language", { skip: !URL }, async () => {
  for (const b of bank) {
    const p = buildProblem(b, "library");
    const common = { testCases: p.testCases, executionUrl: URL, functionName: p.functionName };
    const r = await gradeSubmission({ ...common, code: b.solution, language: "python" });
    assert.ok(r.success, `${b.title}: ${JSON.stringify(r.results.filter((x) => !x.passed))}`);
    for (const language of ["javascript", "python", "cpp"]) {
      const s = await gradeSubmission({ ...common, code: p.boilerplates[language], language });
      assert.ok(!s.success, `${b.title} ${language} starter should not pass`);
      assert.ok(!s.error, `${b.title} ${language} starter should run: ${s.error} ${s.compilerOutput}`);
    }
  }
});
