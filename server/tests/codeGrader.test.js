// Offline tests always run. Live ones need Piston:
//   PISTON_URL=http://localhost:2000/api/v2/execute node --test tests/codeGrader.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gradeSubmission, cppFunctions, ExecutionUnavailableError } = require("../services/codeGrader");
const { parseInput, toJson, outputsMatch } = require("../services/codeValues");

const args = (s) => parseInput(s).args.map(toJson);

test("test input parsing", () => {
  assert.deepEqual(args("nums = [2,7,11,15], target = 9"), ["[2,7,11,15]", "9"]);
  assert.deepEqual(args("nums: [1, 2]\ntarget: 3"), ["[1,2]", "3"]);
  assert.deepEqual(args("[1,2]\n[3]"), ["[1,2]", "[3]"]);
  assert.deepEqual(args(`s = "a,b", m = {"x": [1,2]}`), ['"a,b"', '{"x":[1,2]}']);
  assert.deepEqual(args("2, ['put(1,1)', 'get(1)']"), ["2", '["put(1,1)","get(1)"]']);
  assert.deepEqual(args("abcabcbb"), ['"abcabcbb"']);
  assert.deepEqual(args("[True, None, false]"), ["[true,null,false]"]);
  assert.deepEqual(args("0101"), ['"0101"']);
  assert.deepEqual(args(`"a\\\\"`), ['"a\\\\"']);
  assert.deepEqual(args("9007199254740993"), ["9007199254740993"]);
  assert.deepEqual(args(""), []);
  assert.deepEqual(parseInput("nums = [1], k = 2").names, ["nums", "k"]);
});

test("comparison is exact for integers and tolerant only for fractions", () => {
  const yes = [["[0, 1]", "[0,1]"], ["true", "True"], ["null", "None"], ['"abc"', "abc"], ['"abc"', '"abc"'], ["0.30000000000000004", "0.3"], ["2", "2.0"], ['"12"', "12"], ['{"b":1,"a":2}', '{"a": 2, "b": 1}'], ['"hello world"', "hello world"]];
  const no = [["1999999", "2000000"], ["1000000006", "1000000007"], ["9007199254740992", "9007199254740993"], ["[1,0]", "[0,1]"], ["undefined", "null"], ['"NaN"', "null"], ['"abc"', "ABC"], ['"hello"', "he llo"], ["12", '"12"'], ["1", "true"], ["0.4", "0.3"]];
  for (const [a, e] of yes) assert.ok(outputsMatch(a, e), `${a} should match ${e}`);
  for (const [a, e] of no) assert.ok(!outputsMatch(a, e), `${a} should not match ${e}`);
  assert.ok(outputsMatch("[[2,-1,-1],[1,0,-1]]", "[[-1,0,1],[-1,-1,2]]", true));
  assert.ok(!outputsMatch("[[2,-1,-1]]", "[[-1,0,1],[-1,-1,2]]", true));
});

test("C++ function discovery ignores control flow, comments and helpers' bodies", () => {
  const f = cppFunctions(`// int fake(int a) {}\nclass Solution {\npublic:\n  vector<int> twoSum(vector<int>& nums, int target) { for (int i=0;i<3;i++) { if (i) {} } return {}; }\n};`);
  assert.deepEqual(f.map((x) => [x.ret, x.name, x.method, x.params]), [["vector<int>", "twoSum", true, [{ type: "vector<int>", name: "nums" }, { type: "int", name: "target" }]]]);
  assert.equal(cppFunctions("unordered_map<string, vector<int>> g(const string& s) { return {}; }")[0].name, "g");
});

test("bad submissions are explained without calling Piston", async () => {
  const url = "http://127.0.0.1:1/x";
  const one = [{ input: "1", output: "1" }];
  for (const s of [{ code: "x", language: "ruby", testCases: one }, { code: "  ", language: "python", testCases: one }, { code: "int x;", language: "cpp", testCases: one }]) {
    const r = await gradeSubmission({ ...s, executionUrl: url });
    assert.equal(r.success, false);
    assert.ok(r.error);
  }
});

test("only an unreachable service throws", async () => {
  await assert.rejects(gradeSubmission({ code: "def f(a): return a", language: "python", testCases: [{ input: "1", output: "1" }], executionUrl: "http://127.0.0.1:1/x" }), ExecutionUnavailableError);
});

test("the interview backend's copies are identical", () => {
  const other = path.join(__dirname, "../../MOCK_INTERVIEW/backend/services");
  for (const f of ["codeGrader.js", "codeValues.js", "problemService.js", "problemBank.js", "llmText.js"]) {
    assert.equal(fs.readFileSync(path.join(other, f), "utf8").replace(/\r/g, ""), fs.readFileSync(path.join(__dirname, "../services", f), "utf8").replace(/\r/g, ""), `${f} differs; copy server/services/${f} over it`);
  }
});

const URL = process.env.PISTON_URL;
const live = (name, fn) => test(name, { skip: !URL, concurrency: false }, fn);
const grade = (language, code, cases, extra) => gradeSubmission({ language, code, testCases: cases.map(([input, output]) => ({ input, output })), executionUrl: URL, ...extra });
const passes = async (label, ...a) => { const r = await grade(...a); assert.ok(r.success, `${label}: ${r.error || JSON.stringify(r.results)}`); return r; };
const fails = async (label, ...a) => { const r = await grade(...a); assert.ok(!r.success, `${label} should fail`); return r; };

const TWO = [["nums = [2,7,11,15], target = 9", "[0,1]"], ["nums = [3,2,4], target = 6", "[1,2]"]];
const PY2 = "def twoSum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen: return [seen[target - n], i]\n        seen[n] = i";
const JS2 = "function twoSum(nums, target) { const m = new Map(); for (let i = 0; i < nums.length; i++) { if (m.has(target - nums[i])) return [m.get(target - nums[i]), i]; m.set(nums[i], i); } }";
const CPP2 = "class Solution {\npublic:\n  vector<int> twoSum(vector<int>& nums, int target) {\n    unordered_map<int,int> m;\n    for (int i = 0; i < (int)nums.size(); i++) { if (m.count(target - nums[i])) return {m[target - nums[i]], i}; m[nums[i]] = i; }\n    return {};\n  }\n};";

live("correct and wrong answers in all three languages", async () => {
  await passes("py", "python", PY2, TWO);
  await passes("js", "javascript", JS2, TWO);
  await passes("cpp", "cpp", CPP2, TWO);
  for (const [l, c] of [["python", "def f(a, b): return [0, 0]"], ["javascript", "const f = (a, b) => [0, 0]"], ["cpp", "vector<int> f(vector<int> a, int b) { return {0, 0}; }"]]) {
    const r = await fails(l, l, c, TWO);
    assert.equal(r.results[0].actual.replace(/ /g, ""), "[0,0]");
  }
  await fails("off by one in a big integer", "python", "def f(n): return 1999999", [["1", "2000000"]]);
  await fails("cpp big integer", "cpp", "long long f(long long n) { return 1000000006; }", [["1", "1000000007"]]);
});

live("arguments wrapped in a list, tuple or object still reach the parameters", async () => {
  for (const [l, c] of [["python", PY2], ["javascript", JS2], ["cpp", CPP2]]) {
    await passes(`${l} list`, l, c, [["[[2,7,11,15], 9]", "[0, 1]"]]);
    await passes(`${l} tuple`, l, c, [["([2,7,11,15], 9)", "[0, 1]"]]);
    await passes(`${l} object`, l, c, [['{"target": 9, "nums": [2,7,11,15]}', "[0, 1]"]]);
  }
  await passes("one list parameter given bare numbers", "python", "def f(nums): return sum(nums)", [["1, 2, 3", "6"]]);
  await passes("list parameter stays a list", "javascript", "const f = (nums) => nums.length", [["[[1,2],[3,4]]", "2"]]);
  await passes("optional second parameter", "python", "def f(nums, memo=None): return len(nums)", [["[1,2]", "2"]]);
});

live("the right function is tested, whatever surrounds it", async () => {
  const m = [["nums = [1,5,2]", "5"]];
  const py = {
    "helper first": "def big(a, b):\n    return a if a > b else b\ndef solve(nums):\n    m = nums[0]\n    for n in nums: m = big(m, n)\n    return m",
    "helper last": "def solve(nums):\n    m = nums[0]\n    for n in nums: m = big(m, n)\n    return m\ndef big(a, b): return max(a, b)",
    "class, __init__ and helper": "class Solution:\n    def __init__(self):\n        self.x = 0\n    def helper(self, a, b): return max(a, b)\n    def findMax(self, nums):\n# odd comment\n        r = nums[0]\n        for n in nums: r = self.helper(r, n)\n        return r",
    staticmethod: "class Solution:\n    @staticmethod\n    def findMax(nums): return max(nums)",
    "name in a docstring": '"""def solution(x): use this"""\ndef findMax(nums):\n    solution = max(nums)\n    return solution',
    "main first": "def main():\n    print(findMax([1]))\ndef findMax(nums): return max(nums)",
    lambda: "findMax = lambda nums: max(nums)",
    async: "async def findMax(nums): return max(nums)",
    __future__: "from __future__ import annotations\ndef findMax(nums: list[int]) -> int: return max(nums)",
    "shadowed builtin": "def list(nums): return max(nums)",
    "defined twice": "def f(nums): return 0\ndef f(nums): return max(nums)",
    recursion: "def f(nums): return nums[0] if len(nums) == 1 else max(nums[0], f(nums[1:]))",
  };
  for (const [k, c] of Object.entries(py)) await passes(`py ${k}`, "python", c, m);
  const js = {
    "helper first": "function big(a, b) { return a > b ? a : b }\nfunction solve(nums) { return nums.reduce((m, n) => big(m, n)) }",
    "class with constructor": "class Solution {\n  constructor() { this.x = 0 }\n  big(a, b) { return Math.max(a, b) }\n  findMax(nums) { let m = nums[0]; for (const n of nums) { m = this.big(m, n) } return m }\n}",
    "name in a comment": "// function solution(x) {}\nfunction findMax(nums) { const solution = () => Math.max(...nums); return solution() }",
    "arrow with default": "const findMax = (nums, o = (1, 2)) => Math.max(...nums)",
    "async arrow": "const findMax = async (nums) => Math.max(...nums)",
    exports: "module.exports = function (nums) { return Math.max(...nums) }",
    "main first": "function main() { console.log(findMax([1])) }\nfunction findMax(nums) { return Math.max(...nums) }",
    "nested function": "function findMax(nums) { function inner(a) { return Math.max(...a) } return inner(nums) }",
  };
  for (const [k, c] of Object.entries(js)) await passes(`js ${k}`, "javascript", c, m);
  await passes("cpp helper first", "cpp", "int big(int a, int b) { return a > b ? a : b; }\nint solve(vector<int>& nums) { int m = nums[0]; for (int n : nums) m = big(m, n); return m; }", m);
  await passes("name from the starter wins", "python", "def findMax(nums): return max(nums)\ndef extra(nums): return 0", m, { functionName: "findMax" });
});

live("many kinds of values", async () => {
  await passes("py strings", "python", "def f(s): return s[::-1]", [['s = "it\'s \\"q\\""', '"\\"q\\" s\'ti"'], ['s = "héllo✓"', '"✓olléh"'], ['s = ""', '""']]);
  await passes("js strings", "javascript", "const f = (s) => [...s].reverse().join('')", [['s = "héllo✓"', '"✓olléh"'], ["s = hello world", "dlrow olleh"]]);
  await passes("cpp strings", "cpp", "string f(string s) { reverse(s.begin(), s.end()); return s; }", [['s = "a\\"b?"', '"?b\\"a"'], ['""', '""']]);
  await passes("cpp nested", "cpp", "vector<vector<int>> f(vector<vector<int>>& g) { for (auto& r : g) reverse(r.begin(), r.end()); return g; }", [["[[1,2],[3,4]]", "[[2,1],[4,3]]"], ["[]", "[]"]]);
  await passes("cpp chars, bool, double", "cpp", "double f(vector<char> c, bool b, double d) { return b ? c.size() + d : 0; }", [['["a","b"], true, 0.5', "2.5"]]);
  await passes("cpp long", "cpp", "long long f(long long n) { return n + 1; }", [["9007199254740992", "9007199254740993"]]);
  await passes("py collections", "python", "from collections import deque\ndef f(n): return deque(range(n))", [["3", "[0,1,2]"]]);
  await passes("js Map, Set, BigInt", "javascript", "const f = (n) => [new Set([1, 2]), 10n ** 20n, new Map([['a', n]])]", [["3", '[[1,2],100000000000000000000,{"a":3}]']]);
  await passes("any order", "python", "def f(n): return [[2, 1], [0, 3]]", [["1", "[[3,0],[1,2]]"]], { anyOrder: true });
  await fails("undefined is not null", "javascript", "function f(n) {}", [["1", "null"]]);
  await fails("NaN is not null", "javascript", "const f = (n) => NaN", [["1", "null"]]);
});

live("in-place, linked list and tree problems", async () => {
  const z = [["nums = [0,1,0,3]", "[1,3,0,0]"], ["nums = [1]", "[1]"]];
  await passes("py in place", "python", "def moveZeroes(nums):\n    k = [n for n in nums if n]\n    nums[:] = k + [0] * (len(nums) - len(k))", z);
  await passes("js in place", "javascript", "function moveZeroes(nums) { const k = nums.filter(Boolean); for (let i = 0; i < nums.length; i++) nums[i] = k[i] || 0 }", z);
  await passes("cpp in place", "cpp", "void moveZeroes(vector<int>& nums) { stable_partition(nums.begin(), nums.end(), [](int n) { return n != 0; }); }", z);
  await fails("untouched in-place starter", "python", "def moveZeroes(nums):\n    pass", z);
  const l = [["head = [1,2,3]", "[3,2,1]"], ["head = []", "[]"]];
  await passes("py list", "python", "class Solution:\n    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        p = None\n        while head: head.next, p, head = p, head, head.next\n        return p or []", l);
  await passes("js list", "javascript", "/**\n * @param {ListNode} head\n * @return {ListNode}\n */\nvar reverseList = function(head) { let p = null; while (head) { const n = head.next; head.next = p; p = head; head = n } return p || [] }", l);
  await passes("py tree", "python", "def maxDepth(root: Optional[TreeNode]) -> int:\n    return 1 + max(maxDepth(root.left), maxDepth(root.right)) if root else 0", [["root = [3,9,20,null,null,15,7]", "3"], ["root = []", "0"]]);
});

live("one test cannot spoil the others, and reasons are accurate", async () => {
  const r = await fails("py loop", "python", "def f(n):\n    while n == 2: pass\n    return n", [["1", "1"], ["2", "2"], ["3", "3"]]);
  assert.deepEqual(r.results.map((x) => x.passed), [true, false, true]);
  assert.match(r.results[1].error, /Time limit/);
  const j = await fails("js loop", "javascript", "function f(n) { while (n === 2) {} return n }", [["1", "1"], ["2", "2"], ["3", "3"]]);
  assert.deepEqual(j.results.map((x) => x.passed), [true, false, true]);
  const c = await fails("cpp loop", "cpp", "int f(int n) { volatile int x = n; while (x == 2) {} return n; }", [["1", "1"], ["2", "2"]]);
  assert.match(c.results[1].error, /Time limit/);
  await passes("slow but within the limit each", "python", "import time\ndef f(n):\n    time.sleep(0.8)\n    return n", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]]);
  const e = await fails("exit", "python", "import sys\ndef f(n): sys.exit(0)", [["1", "1"]]);
  assert.match(e.results[0].error, /SystemExit/);
  const seg = await fails("cpp exception", "cpp", "int f(vector<int> a) { return a.at(9); }", [["[1]", "1"]]);
  assert.match(seg.results[0].error, /out_of_range|range_check/);
});

live("printing is shown, capped, and never mistaken for a result", async () => {
  const r = await passes("debug output", "python", "def f(n):\n    print('debug', n)\n    return n", [["1", "1"]]);
  assert.equal(r.results[0].stdout, "debug 1");
  await passes("very chatty", "javascript", "function f(n) { for (let i = 0; i < 500; i++) console.log('x'.repeat(50)); return n }", [["1", "1"], ["2", "2"]]);
  await passes("large result", "python", "def f(n): return list(range(n))", [["3000", JSON.stringify([...Array(3000).keys()])]]);
  await fails("printing the answer is not returning it", "python", "def f(n):\n    print(5)\n    print('<<<NITI_RVAL>>>5')", [["1", "5"]]);
});

live("errors point at the candidate's own lines", async () => {
  const s = await fails("py syntax", "python", "def f(a)\n    return a", [["1", "1"]]);
  assert.match(s.error, /SyntaxError.*line 1/);
  const z = await fails("py runtime", "python", "def f(a):\n    x = 1\n    return a / 0", [["1", "1"]]);
  assert.match(z.results[0].error, /ZeroDivisionError.*line 3/);
  const j = await fails("js runtime", "javascript", "function f(a) {\n  return a.b.c\n}", [["1", "1"]]);
  assert.match(j.results[0].error, /TypeError.*line 2/);
  const u = await fails("js unclosed", "javascript", "function f(a) {\n  return a", [["1", "1"]]);
  assert.match(u.error, /SyntaxError.*line 2/);
  const c = await fails("cpp compile", "cpp", "int f(int a) {\n  return b;\n}", [["1", "1"]]);
  assert.match(c.compilerOutput, /solution\.cpp:2/);
});

live("C++ with its own main still works, and plain runs", async () => {
  const m = "#include <iostream>\nint main(){ long a,b; std::cin>>a>>b; std::cout<<a+b; }";
  const r = await fails("main", "cpp", m, [["2 3", "5"], ["1 1", "3"]]);
  assert.deepEqual(r.results.map((x) => x.passed), [true, false]);
  const p = await gradeSubmission({ code: "print('hello')", language: "python", testCases: [], executionUrl: URL });
  assert.equal(p.output.trim(), "hello");
  const none = await gradeSubmission({ code: "print(1)", language: "python", testCases: [{ foo: 1 }], executionUrl: URL });
  assert.equal(none.success, false);
});
