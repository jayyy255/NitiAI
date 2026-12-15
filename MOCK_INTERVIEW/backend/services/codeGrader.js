// Runs a candidate's solution against test cases on Piston and compares results.
// Keep in sync with MOCK_INTERVIEW/backend/services/codeGrader.js (identical copy; a test checks it).
//
// The candidate's source is handed to a small driver as data. The driver loads it inside the sandbox,
// picks the function to test, calls it once per test case with fresh arguments, and prints one result
// line per case tagged with a random marker the candidate cannot guess.
//
// Result: { success, engine, results: [{passed, input, expected, actual, stdout, error?}],
//           output, compilerOutput, error? }
const axios = require("axios");
const crypto = require("crypto");
const { parseInput, toJson, outputsMatch, isNum, isInt } = require("./codeValues");

const RUNTIMES = {
    python: { language: "python", version: "3.10.0" },
    javascript: { language: "javascript", version: "18.15.0" },
    cpp: { language: "c++", version: "10.2.0" },
};
const RUN_TIMEOUT_MS = 3000; // Piston's default maximum
const PRINT_LIMIT = 2000; // characters of the candidate's own output kept per test case

// Network failures / 5xx: the execution service is down, callers may fall back to an estimate.
class ExecutionUnavailableError extends Error {}
// The service answered but rejected this submission (4xx).
class ExecutionRequestError extends Error {}

async function piston(url, runtime, content, stdin = "") {
    try {
        const { data } = await axios.post(url, {
            language: runtime.language, version: runtime.version, files: [{ content }], stdin,
            compile_timeout: 10000, run_timeout: RUN_TIMEOUT_MS,
        }, { timeout: 25000, headers: { "Content-Type": "application/json" } });
        return data;
    } catch (err) {
        const status = err.response && err.response.status;
        if (status && status < 500) throw new ExecutionRequestError((err.response.data && err.response.data.message) || `Execution request rejected (${status})`);
        throw new ExecutionUnavailableError(err.message);
    }
}

// ---------------------------------------------------------------- Python driver

const PY_DRIVER = String.raw`
import ast, sys, io, json, copy, inspect, asyncio, traceback, collections
P = json.loads(sys.stdin.readline())
OUT = sys.stdout
def emit(o):
    OUT.write(P["mark"] + json.dumps(o) + "\n"); OUT.flush()
class ListNode:
    def __init__(self, val=0, next=None): self.val, self.next = val, next
class TreeNode:
    def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right = val, left, right
def to_list(v):
    head = cur = ListNode()
    for x in v: cur.next = ListNode(x); cur = cur.next
    return head.next
def to_tree(v):
    if not v or v[0] is None: return None
    root = TreeNode(v[0]); q = collections.deque([root]); i = 1
    while q and i < len(v):
        n = q.popleft()
        for side in ("left", "right"):
            if i < len(v):
                if v[i] is not None: c = TreeNode(v[i]); setattr(n, side, c); q.append(c)
                i += 1
    return root
def norm(v, d=0):
    if v is None or isinstance(v, (bool, int, float, str)): return v
    if d > 60: raise ValueError("return value is nested too deeply")
    if hasattr(v, "next") and hasattr(v, "val"):
        out = []
        while v is not None and len(out) < 10000: out.append(norm(v.val, d + 1)); v = v.next
        return out
    if hasattr(v, "left") and hasattr(v, "right"):
        out, q = [], collections.deque([v])
        while q:
            n = q.popleft(); out.append(None if n is None else norm(n.val, d + 1))
            if n is not None: q.append(n.left); q.append(n.right)
        while out and out[-1] is None: out.pop()
        return out
    if isinstance(v, dict): return {str(k): norm(x, d + 1) for k, x in v.items()}
    if isinstance(v, (set, frozenset)): return sorted((norm(x, d + 1) for x in v), key=lambda x: json.dumps(x))
    if hasattr(v, "__iter__"):
        out = []
        for x in v:
            out.append(norm(x, d + 1))
            if len(out) > 200000: raise ValueError("return value is too long")
        return out
    return str(v)
def why(e):
    tb = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == "solution.py"]
    return "%s: %s%s" % (type(e).__name__, e, " (line %d)" % tb[-1].lineno if tb else "")
def names_called(node):
    return {n.func.id if isinstance(n.func, ast.Name) else n.func.attr for n in ast.walk(node) if isinstance(n, ast.Call) and isinstance(n.func, (ast.Name, ast.Attribute))}
FN = (ast.FunctionDef, ast.AsyncFunctionDef)
def pick(tree, ns):
    found = []  # (name, getter, node)
    for n in tree.body:
        if isinstance(n, FN): found.append((n.name, (lambda k=n.name: ns[k]), n))
        elif isinstance(n, ast.Assign) and isinstance(n.value, ast.Lambda) and isinstance(n.targets[0], ast.Name): found.append((n.targets[0].id, (lambda k=n.targets[0].id: ns[k]), n))
        elif isinstance(n, ast.ClassDef) and n.name == "Solution":
            for m in n.body:
                if isinstance(m, FN) and not m.name.startswith("__"): found.append((m.name, (lambda k=m.name: getattr(ns["Solution"](), k)), m))
    for want in (P.get("fn"), "solution"):
        hit = [f for f in found if f[0] == want]
        if hit: return hit[-1]
    called = set()
    for f in found: called |= names_called(f[2]) - {f[0]}
    top = [f for f in found if f[0] not in called and f[0] != "main"] or found
    need = len(P["cases"][0]["args"]) if P["cases"] else None
    def count(f):
        a = f[2].value.args if isinstance(f[2], ast.Assign) else f[2].args
        return len([x for x in a.posonlyargs + a.args if x.arg not in ("self", "cls")])
    return ([f for f in top if count(f) == need] or top or [None])[-1]
def bind(case, params, required):
    a, names = case["args"], case["names"]
    if len(a) == 1 and len(params) > 1 and required > 1:
        if isinstance(a[0], list) and required <= len(a[0]) <= len(params): a, names = a[0], [None] * len(a[0])
        elif isinstance(a[0], dict) and required <= len(a[0]) <= len(params): names = list(a[0]); a = list(a[0].values())
    elif len(a) > 1 and len(params) == 1: return [a]
    if a and all(n in params for n in names) and len(set(names)) == len(names):
        m = dict(zip(names, a)); k = [p for p in params if p in m]
        if k == params[:len(k)]: return [m[p] for p in k]
    return a
try: tree = ast.parse(P["code"], "solution.py")
except SyntaxError as e:
    emit({"fatal": "SyntaxError: %s (line %s)\n%s" % (e.msg, e.lineno, (e.text or "").rstrip())}); sys.exit(0)
ns = {"__name__": "solution", "ListNode": ListNode, "TreeNode": TreeNode}
exec("from typing import *\nimport math, collections, heapq, bisect, itertools, functools, re, string\nfrom collections import *\nfrom functools import *\nfrom itertools import *\nfrom heapq import *", ns)
load = io.StringIO()
try:
    sys.stdout = load
    exec(compile(tree, "solution.py", "exec"), ns)
except BaseException as e:
    sys.stdout = OUT; emit({"fatal": why(e), "stdout": load.getvalue()[:P["cap"]]}); sys.exit(0)
finally: sys.stdout = OUT
entry = pick(tree, ns)
if entry is None: emit({"fatal": "Could not find a function to test. Put your solution in a function, for example solution(...)."}); sys.exit(0)
for i, case in enumerate(P["cases"]):
    buf = io.StringIO(); r = {"i": case["i"]}
    try:
        sys.stdout = buf
        fn = entry[1]()
        ps = [p for p in inspect.signature(fn).parameters.values() if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)]
        var = any(p.kind == p.VAR_POSITIONAL for p in inspect.signature(fn).parameters.values())
        args = copy.deepcopy(case["args"] if var else bind(case, [p.name for p in ps], len([p for p in ps if p.default is p.empty])))
        for k, p in enumerate(ps[:len(args)]):
            kind = str(p.annotation)
            if isinstance(args[k], list):
                if "ListNode" in kind: args[k] = [to_list(x) for x in args[k]] if "List[" in kind else to_list(args[k])
                elif "TreeNode" in kind: args[k] = to_tree(args[k])
        before = json.dumps(norm(args[0])) if args else None
        v = fn(*args)
        if inspect.iscoroutine(v): v = asyncio.run(v)
        r["value"] = json.dumps(norm(v))
        if v is None:
            r["void"] = True
            if args and isinstance(args[0], list): r["arg0"] = json.dumps(norm(args[0])); r["mutated"] = r["arg0"] != before
    except BaseException as e: r["error"] = why(e)
    finally: sys.stdout = OUT
    r["stdout"] = buf.getvalue()[:P["cap"]]
    emit(r)
`;

// ---------------------------------------------------------------- JavaScript driver

const JS_DRIVER = String.raw`
const vm = require("vm"), util = require("util");
const P = JSON.parse(require("fs").readFileSync(0, "utf8").split("\n")[0]);
const write = (o) => require("fs").writeSync(1, P.mark + JSON.stringify(o) + "\n");
let log = "";
const say = (...a) => { if (log.length < P.cap) log += util.format(...a) + "\n"; };
const con = {}; for (const k of ["log", "info", "warn", "error", "debug", "table", "dir", "trace"]) con[k] = say;
con.time = con.timeEnd = con.assert = con.group = con.groupEnd = () => {};
const mod = { exports: {} };
const ctx = vm.createContext({ console: con, module: mod, exports: mod.exports, require, setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, queueMicrotask, structuredClone, process: { env: {}, nextTick: process.nextTick, hrtime: process.hrtime, stdout: { write: (s) => say(String(s)) } } });
vm.runInContext("class ListNode { constructor(val, next) { this.val = val === undefined ? 0 : val; this.next = next === undefined ? null : next; } }; globalThis.ListNode = ListNode; class TreeNode { constructor(val, left, right) { this.val = val === undefined ? 0 : val; this.left = left === undefined ? null : left; this.right = right === undefined ? null : right; } }; globalThis.TreeNode = TreeNode;", vm.createContext(ctx));
const why = (e) => {
  if (!e || typeof e !== "object") return "Error: " + String(e);
  const m = /solution\.js:(\d+)/.exec(e.stack || "");
  return (e.name || "Error") + ": " + e.message + (m ? " (line " + Math.min(Number(m[1]), P.lines) + ")" : "");
};
// Blank out comments, strings and regex-free text so only real code is scanned for declarations.
function strip(s) {
  let o = "", i = 0;
  while (i < s.length) {
    const two = s.slice(i, i + 2);
    if (two === "//") { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (two === "/*") { const e = s.indexOf("*/", i + 2); i = e < 0 ? s.length : e + 2; o += " "; continue; }
    const c = s[i];
    if (c === '"' || c === "'" || c === "\x60") { i++; while (i < s.length && s[i] !== c) i += s[i] === "\\" ? 2 : 1; i++; o += "''"; continue; }
    o += c; i++;
  }
  return o;
}
// Top-level declarations, and the methods of a top-level "class Solution".
function declared(src) {
  const s = strip(src), out = []; let depth = 0, cls = null;
  const re = /[{}()\[\]]|\b(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=|\bclass\s+([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)\s*(?=\()/g;
  let m, par = 0;
  while ((m = re.exec(s))) {
    const t = m[0];
    if (t === "{") { depth++; continue; } if (t === "}") { depth--; if (depth === 0) cls = null; continue; }
    if (t === "(" || t === "[") { par++; continue; } if (t === ")" || t === "]") { par--; continue; }
    if (par) continue;
    if (depth === 0 && (m[1] || m[2])) out.push({ name: m[1] || m[2] });
    else if (depth === 0 && m[3]) cls = m[3];
    else if (depth === 1 && cls === "Solution" && m[4] && m[4] !== "constructor" && !/[.\w$]\s*$/.test(s.slice(0, m.index).replace(/\b(async|static|get|set)\s*$/, ""))) out.push({ name: m[4], method: true });
  }
  return out;
}
const get = (d) => { try { return d.method ? vm.runInContext("(Object.prototype.hasOwnProperty.call(Solution," + JSON.stringify(d.name) + ")?Solution:new Solution())", ctx) : vm.runInContext(d.name, ctx); } catch { return undefined; } };
const fnOf = (d) => { const o = get(d); return d.method ? o && o[d.name] : o; };
function pick() {
  const all = declared(P.code).filter((d) => typeof fnOf(d) === "function");
  for (const want of [P.fn, "solution"]) { const h = all.filter((d) => d.name === want); if (h.length) return h[h.length - 1]; }
  if (typeof mod.exports === "function") return { direct: mod.exports };
  const ex = Object.values(mod.exports || {}).filter((f) => typeof f === "function");
  if (ex.length === 1) return { direct: ex[0] };
  const bodies = all.map((d) => [d.name, strip(Function.prototype.toString.call(fnOf(d)))]);
  const free = all.filter((d) => d.name !== "main" && !bodies.some(([n, b]) => n !== d.name && new RegExp("(^|[^\\w$])" + d.name.replace(/\$/g, "\\$") + "\\s*\\(").test(b)));
  const top = free.length ? free : all;
  const need = P.cases.length ? P.cases[0].args.length : 0;
  const fit = top.filter((d) => fnOf(d).length === need);
  return (fit.length ? fit : top).pop();
}
function paramsOf(fn) {
  let s = strip(Function.prototype.toString.call(fn)).trim();
  const one = /^(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/.exec(s); if (one) return { names: [one[1]], rest: false };
  let i = s.indexOf("("), d = 0, cur = "", out = [];
  for (; i < s.length; i++) {
    const c = s[i];
    if ("([{".includes(c)) { if (d++) cur += c; } else if (")]}".includes(c)) { if (!--d) break; cur += c; }
    else if (c === "," && d === 1) { out.push(cur); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return { names: out.map((p) => p.split("=")[0].trim()), rest: out.some((p) => p.trim().startsWith("...")) };
}
function bind(c, names, required) {
  let a = c.args, n = c.names;
  if (a.length === 1 && names.length > 1 && required > 1) {
    const v = a[0];
    if (Array.isArray(v) && v.length >= required && v.length <= names.length) { a = v; n = v.map(() => null); }
    else if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length >= required && Object.keys(v).length <= names.length) { n = Object.keys(v); a = Object.values(v); }
  } else if (a.length > 1 && names.length === 1) return [a];
  if (a.length && n.every((x) => names.includes(x)) && new Set(n).size === n.length) {
    const k = names.filter((p) => n.includes(p));
    if (k.every((p, j) => p === names[j])) return k.map((p) => a[n.indexOf(p)]);
  }
  return a;
}
const kindOf = (src, name) => { const m = new RegExp("\\{([^}]*)\\}\\s*\\[?" + name.replace(/\$/g, "\\$") + "\\b").exec(src); return m ? m[1] : ""; };
const build = (code, v) => { ctx.__v = JSON.stringify(v); return vm.runInContext(code, ctx); };
const LIST = "((v)=>{let h=null;for(let i=v.length-1;i>=0;i--)h=new ListNode(v[i],h);return h})(JSON.parse(__v))";
const TREE = "((v)=>{if(!v.length||v[0]===null)return null;const r=new TreeNode(v[0]),q=[r];let i=1;while(q.length&&i<v.length){const n=q.shift();for(const s of ['left','right'])if(i<v.length){if(v[i]!==null){n[s]=new TreeNode(v[i]);q.push(n[s])}i++}}return r})(JSON.parse(__v))";
// Any returned value -> JSON text.
function ser(v, d = 0) {
  if (v === undefined) return d ? "null" : "undefined";
  if (v === null) return "null";
  if (typeof v === "number") return Number.isFinite(v) ? (Object.is(v, -0) ? "0" : String(v)) : JSON.stringify(String(v));
  if (typeof v === "bigint") return v.toString();
  if (typeof v === "boolean") return String(v);
  if (typeof v !== "object") return JSON.stringify(String(v));
  if (d > 60) throw new Error("return value is nested too deeply or refers to itself");
  if ("val" in v && "next" in v) { const o = []; while (v && o.length < 10000) { o.push(ser(v.val, d + 1)); v = v.next; } return "[" + o + "]"; }
  if ("val" in v && "left" in v) { const o = [], q = [v]; while (q.length) { const n = q.shift(); o.push(n ? ser(n.val, d + 1) : "null"); if (n) q.push(n.left, n.right); } while (o[o.length - 1] === "null") o.pop(); return "[" + o + "]"; }
  const tag = Object.prototype.toString.call(v);
  if (tag === "[object Map]") return "{" + [...v].map(([k, x]) => JSON.stringify(String(k)) + ":" + ser(x, d + 1)) + "}";
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return "[" + Array.from(v, (x) => ser(x, d + 1)) + "]";
  if (typeof v[Symbol.iterator] === "function") return "[" + [...v].map((x) => ser(x, d + 1)) + "]";
  return "{" + Object.keys(v).map((k) => JSON.stringify(k) + ":" + ser(v[k], d + 1)) + "}";
}
process.on("uncaughtException", (e) => { write({ fatal: why(e) }); process.exit(0); });
(async () => {
  try { new vm.Script(P.code, { filename: "solution.js" }).runInContext(ctx); }
  catch (e) { write({ fatal: why(e), stdout: log }); return process.exit(0); }
  const d = pick();
  if (!d) { write({ fatal: "Could not find a function to test. Put your solution in a function, for example solution(...)." }); return process.exit(0); }
  for (const c of P.cases) {
    log = ""; const r = { i: c.i };
    try {
      const self = d.direct ? undefined : d.method ? get(d) : undefined, fn = d.direct || (d.method ? self[d.name] : get(d));
      const ps = paramsOf(fn); let args = ps.rest ? c.args : bind(c, ps.names, fn.length || ps.names.length);
      args = args.map((a, k) => {
        const t = kindOf(P.code, ps.names[k] || "");
        if (Array.isArray(a) && t.includes("ListNode")) return /\[\]|Array/.test(t) ? build("JSON.parse(__v).map((v)=>{let h=null;for(let i=v.length-1;i>=0;i--)h=new ListNode(v[i],h);return h})", a) : build(LIST, a);
        if (Array.isArray(a) && t.includes("TreeNode")) return build(TREE, a);
        return a !== null && typeof a === "object" ? build("JSON.parse(__v)", a) : a;
      });
      const before = Array.isArray(args[0]) ? ser(args[0]) : null;
      const v = await fn.apply(self, args);
      r.value = ser(v);
      if (v === undefined) { r.void = true; if (before !== null) { r.arg0 = ser(args[0]); r.mutated = r.arg0 !== before; } }
    } catch (e) { r.error = why(e); }
    r.stdout = log.slice(0, P.cap); write(r);
  }
  process.exit(0);
})();
`;

// ---------------------------------------------------------------- C++ driver

const CPP_PRELUDE = `#include <bits/stdc++.h>
using namespace std;
`;
const CPP_PRINT = `
namespace niti {
string esc(const string& s){string o="\\"";char b[8];for(unsigned char c:s){if(c=='"'||c=='\\\\'){o+='\\\\';o+=c;}else if(c<32){snprintf(b,8,"\\\\u%04x",c);o+=b;}else o+=c;}return o+"\\"";}
string js(bool v){return v?"true":"false";}
string js(char v){return esc(string(1,v));}
string js(const string& v){return esc(v);}
string js(const char* v){return esc(v);}
template<class T> typename enable_if<is_integral<T>::value,string>::type js(T v){return to_string(v);}
template<class T> typename enable_if<is_floating_point<T>::value,string>::type js(T v){if(!isfinite(v))return "\\"NaN\\"";ostringstream s;s<<setprecision(15)<<v;return s.str();}
template<class A,class B> string js(const pair<A,B>& v);
template<class T> string js(const vector<T>& v);
template<class T> string seq(const T& v){string o="[";bool f=true;for(const auto& x:v){if(!f)o+=",";f=false;o+=js(x);}return o+"]";}
template<class T> string js(const vector<T>& v){string o="[";for(size_t i=0;i<v.size();i++){if(i)o+=",";o+=js((T)v[i]);}return o+"]";}
template<class T> string js(const set<T>& v){return seq(v);}
template<class T> string js(const unordered_set<T>& v){return seq(v);}
template<class T> string js(const deque<T>& v){return seq(v);}
template<class T> string js(const list<T>& v){return seq(v);}
template<class A,class B> string js(const pair<A,B>& v){return "["+js(v.first)+","+js(v.second)+"]";}
template<class M> string obj(const M& m){string o="{";bool f=true;for(auto& p:m){if(!f)o+=",";f=false;string k=js(p.first);o+=(k[0]=='"'?k:esc(k))+":"+js(p.second);}return o+"}";}
template<class A,class B> string js(const map<A,B>& v){return obj(v);}
template<class A,class B> string js(const unordered_map<A,B>& v){return obj(v);}
}
`;

class CppUnsupported extends Error {}

const stripCpp = (s) => s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => (m[0] === "/" ? " " : '""'));

/** Functions defined at the top level or directly inside class/struct Solution. */
function cppFunctions(code) {
    const s = stripCpp(code), out = [];
    let depth = 0, cls = null, start = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === ";") start = i + 1;
        else if (c === "}") { depth--; start = i + 1; if (depth === 0) cls = null; }
        else if (c === "{") {
            const head = s.slice(start, i).replace(/#[^\n]*\n/g, " ").replace(/\b(public|private|protected)\s*:/g, " ").replace(/\busing namespace std\b/, " ").trim();
            if (depth === 0 && /^(class|struct)\s+(\w+)/.test(head)) cls = /^(class|struct)\s+(\w+)/.exec(head)[2];
            else if (depth === 0 || (depth === 1 && cls === "Solution")) {
                const m = /^((?:static\s+|inline\s+|const\s+)*[\w:]+(?:\s+[\w:]+)*?(?:\s*<[\s\S]*>)?(?:\s*[&*])*)\s*\b(\w+)\s*\(([\s\S]*)\)\s*(?:const)?\s*(?:noexcept)?$/.exec(head);
                if (m && !/^(if|for|while|switch|return|else)$/.test(m[2])) {
                    const params = []; let d = 0, cur = "";
                    for (const ch of m[3]) { if (ch === "<") d++; if (ch === ">") d--; if (ch === "," && !d) { params.push(cur); cur = ""; } else cur += ch; }
                    if (cur.trim()) params.push(cur);
                    let e = i + 1; for (let k = 1; e < s.length && k; e++) k += s[e] === "{" ? 1 : s[e] === "}" ? -1 : 0;
                    out.push({
                        ret: m[1].replace(/\b(static|inline)\s+/g, "").trim(), name: m[2], method: depth === 1, body: s.slice(i, e),
                        params: params.map((p) => {
                            const q = /^([\s\S]*?)\b(\w+)\s*(?:=[\s\S]*)?$/.exec(p.trim());
                            const type = (q ? q[1] : p).replace(/\bconst\b|&|\bstd::/g, "").replace(/\s+/g, " ").trim();
                            return { type, name: q ? q[2] : "" };
                        }),
                    });
                }
            }
            depth++; start = i + 1;
        }
    }
    return out;
}

function cppLiteral(v, type) {
    const t = type.replace(/\s+/g, " ").trim();
    const bad = () => new CppUnsupported(`cannot pass ${toJson(v).slice(0, 40)} as ${t}`);
    const vec = /^vector\s*<([\s\S]*)>$/.exec(t);
    if (vec) {
        if (!Array.isArray(v)) throw bad();
        return `vector<${vec[1]}>{${v.map((x) => cppLiteral(x, vec[1])).join(",")}}`;
    }
    if (/^(unsigned |signed )?(int|long|long long|long long int|long int|short|size_t|int64_t|int32_t|uint32_t|uint64_t|ll)$/.test(t) || t === "unsigned") {
        if (!isNum(v) || !isInt(v.num)) throw bad();
        return `(${t === "ll" ? "long long" : t})${v.num}${/unsigned|uint|size_t/.test(t) ? "ULL" : "LL"}`;
    }
    if (t === "double" || t === "float") { if (!isNum(v)) throw bad(); return `(${t})${Number(v.num)}`; }
    if (t === "bool") { if (typeof v !== "boolean") throw bad(); return String(v); }
    if (t === "string" || t === "char") {
        const s = isNum(v) ? v.num : v;
        if (typeof s !== "string" || (t === "char" && s.length !== 1)) throw bad();
        // Octal escapes keep quotes, control characters and UTF-8 bytes intact.
        const bytes = Array.from(Buffer.from(s, "utf8"), (b) => (b >= 32 && b < 127 && b !== 34 && b !== 92 && b !== 63 ? String.fromCharCode(b) : `\\${b.toString(8).padStart(3, "0")}`)).join("");
        return t === "char" ? `"${bytes}"[0]` : `string("${bytes}")`;
    }
    throw new CppUnsupported(`parameters of type ${t} are not supported yet`);
}

function bindCpp(parsed, fn) {
    let { args, names } = parsed;
    const P = fn.params.map((p) => p.name);
    if (args.length === 1 && P.length > 1) {
        const v = args[0];
        if (Array.isArray(v) && v.length === P.length) { args = v; names = v.map(() => null); }
        else if (v && v.obj && v.obj.length === P.length) { names = v.obj.map((e) => e[0]); args = v.obj.map((e) => e[1]); }
    } else if (args.length > 1 && P.length === 1) return [args];
    if (args.length === P.length && names.every((n) => P.includes(n))) return P.map((p) => args[names.indexOf(p)]);
    return args;
}

function cppProgram(code, fn, cases, mark) {
    const tests = cases.map((c) => {
        const args = bindCpp(c.parsed, fn);
        if (args.length !== fn.params.length) throw new CppUnsupported(`${fn.name} takes ${fn.params.length} argument(s) but the test has ${args.length}`);
        const decl = fn.params.map((p, k) => `${p.type} a${k} = ${cppLiteral(args[k], p.type)};`).join(" ");
        const call = `${fn.method ? "Solution()." : ""}${fn.name}(${fn.params.map((_, k) => `a${k}`).join(",")})`;
        const isVoid = fn.ret === "void";
        return `  { ostringstream cap; auto* old = cout.rdbuf(cap.rdbuf()); string val, err;
    try { ${decl} ${isVoid ? `${call}; val = ${fn.params.length ? "niti::js(a0)" : '"null"'};` : `auto r = ${call}; val = niti::js(r);`} }
    catch (const exception& e) { err = e.what(); } catch (...) { err = "unknown exception"; }
    cout.rdbuf(old); string out = cap.str().substr(0, ${PRINT_LIMIT});
    cout << endl << "${mark}{\\"i\\":${c.i}," << (err.empty() ? "\\"value\\":" + niti::esc(val) : "\\"error\\":" + niti::esc(err)) << ",\\"stdout\\":" << niti::esc(out) << "}" << endl; }`;
    }).join("\n");
    return `${CPP_PRELUDE}#line 1 "solution.cpp"\n${code}\n${CPP_PRINT}\nint main() {\n${tests}\n  return 0;\n}\n`;
}

const cleanCompile = (text) => String(text || "").split("\n").filter((l) => !/niti::|In function 'int main\(\)'/.test(l)).join("\n").replace(/\/?piston\/jobs\/[\w-]+\//g, "").trim();

// ---------------------------------------------------------------- grading

const diagnose = (run) => {
    if (run.signal === "SIGKILL") {
        // Piston also kills programs that print too much; that is not a timeout.
        return (run.stdout || "").length + (run.stderr || "").length >= 1000 ? "Output limit exceeded: print less" : "Time limit exceeded";
    }
    if (run.signal) return `Crashed (${run.signal === "SIGSEGV" ? "segmentation fault" : run.signal})`;
    return run.code ? String(run.stderr || `Exited with code ${run.code}`).trim().split("\n").slice(-3).join("\n") : "The program stopped before this test finished";
};

/** Runs a driver once and returns { byIndex, fatal, run, compile }. */
async function runDriver(url, language, code, cases, fnName, cppFn) {
    const mark = `@@${crypto.randomBytes(12).toString("hex")}@@`;
    let data;
    if (language === "cpp") data = await piston(url, RUNTIMES.cpp, cppProgram(code, cppFn, cases, mark));
    else {
        const payload = `{"mark":${JSON.stringify(mark)},"cap":${PRINT_LIMIT},"fn":${JSON.stringify(fnName || null)},"lines":${code.split("\n").length},"code":${JSON.stringify(code)},"cases":[${cases.map((c) => `{"i":${c.i},"names":${JSON.stringify(c.parsed.names)},"args":[${c.parsed.args.map(toJson).join(",")}]}`).join(",")}]}`;
        data = await piston(url, RUNTIMES[language], language === "python" ? PY_DRIVER : JS_DRIVER, `${payload}\n`);
    }
    const compile = data.compile && data.compile.code !== 0 ? cleanCompile(data.compile.stderr || data.compile.output) || "Compilation failed" : null;
    const byIndex = new Map();
    let fatal = null;
    for (const line of String((data.run || {}).stdout || "").split("\n")) {
        const at = line.indexOf(mark);
        if (at < 0) continue;
        try {
            const r = JSON.parse(line.slice(at + mark.length));
            if (r.fatal) fatal = r; else byIndex.set(r.i, r);
        } catch { /* a line cut off by the output limit */ }
    }
    return { byIndex, fatal, run: data.run || {}, compile };
}

const failAll = (cases, error, extra = {}) => ({
    success: false, engine: "piston", error, output: error, compilerOutput: "",
    results: cases.map((c) => ({ passed: false, input: c.input, expected: c.output, actual: "", stdout: "", error })), ...extra,
});

/**
 * @param functionName  name of the function in the starter code, if known
 * @param anyOrder      results may be in any order (for example 3Sum)
 * Throws ExecutionUnavailableError only when the execution service itself cannot be reached.
 */
async function gradeSubmission({ code, language, testCases, executionUrl, functionName, anyOrder = false }) {
    const runtime = RUNTIMES[language];
    if (!runtime) return failAll([], `Unsupported language: ${language}`);
    if (typeof code !== "string" || !code.trim()) return failAll([], "Write some code first.");
    const cases = (Array.isArray(testCases) ? testCases : [])
        .filter((tc) => tc && tc.input !== undefined && tc.output !== undefined)
        .slice(0, 50)
        .map((tc, i) => ({ i, input: tc.input, output: tc.output, parsed: parseInput(tc.input) }));

    try {
        if (!cases.length) return await plainRun(code, language, runtime, executionUrl, Array.isArray(testCases) && testCases.length > 0);
        let cppFn;
        if (language === "cpp") {
            const fns = cppFunctions(code);
            if (fns.some((f) => f.name === "main" && !f.method)) return await stdinRun(code, cases, executionUrl, anyOrder);
            const free = fns.filter((f) => !fns.some((g) => g !== f && new RegExp(`\\b${f.name}\\s*\\(`).test(g.body)));
            const pool = free.length ? free : fns;
            cppFn = fns.find((f) => f.name === functionName) || fns.find((f) => f.name === "solution")
                || pool.filter((f) => f.params.length === cases[0].parsed.args.length).pop() || pool[pool.length - 1];
            if (!cppFn) return failAll(cases, "Could not find a function to test. Put your solution in class Solution or a function.");
        }

        const first = await runDriver(executionUrl, language, code, cases, functionName, cppFn);
        if (first.compile) return failAll(cases, "Compilation failed", { compilerOutput: first.compile, output: first.compile });
        if (first.fatal) return failAll(cases, first.fatal.fatal, { compilerOutput: /SyntaxError/.test(first.fatal.fatal) ? first.fatal.fatal : "" });

        const got = first.byIndex;
        const left = cases.filter((c) => !got.has(c.i));
        if (left.length) {
            // One slow or crashing test must not hide the others: each gets its own full time limit.
            const alone = left.length === 1 && cases.length === 1
                ? [first]
                : await Promise.all(left.map((c) => runDriver(executionUrl, language, code, [c], functionName, cppFn)));
            left.forEach((c, k) => got.set(c.i, alone[k].byIndex.get(c.i) || { error: diagnose(alone[k].run), stdout: "" }));
        }

        // "Modify in place" problems return nothing; judge the changed first argument instead.
        const inPlace = [...got.values()].some((r) => r.mutated);
        const results = cases.map((c) => {
            const r = got.get(c.i);
            const base = { input: c.input, expected: c.output, stdout: (r.stdout || "").trimEnd() };
            if (r.error) return { passed: false, ...base, actual: "", error: r.error };
            const actual = r.void && inPlace && r.arg0 !== undefined ? r.arg0 : r.value;
            return { passed: outputsMatch(actual, c.output, anyOrder), ...base, actual };
        });
        const bad = results.filter((r) => r.error);
        return {
            success: results.every((r) => r.passed), engine: "piston", results, compilerOutput: "",
            output: results.map((r, i) => `Test ${i + 1}: ${r.passed ? "passed" : "failed"}`).join("\n"),
            error: bad.length === results.length ? bad[0].error : undefined,
        };
    } catch (err) {
        if (err instanceof CppUnsupported) return failAll(cases, `Cannot run this C++ solution automatically: ${err.message}. Add a main() that reads the input, or use Python or JavaScript.`);
        if (err instanceof ExecutionRequestError) return failAll(cases, err.message);
        throw err;
    }
}

/** No test cases: just run the program and show its output. */
async function plainRun(code, language, runtime, url, hadInvalidCases) {
    const data = await piston(url, runtime, code);
    const compile = data.compile && data.compile.code !== 0 ? cleanCompile(data.compile.stderr || data.compile.output) : "";
    const run = data.run || {};
    const ok = !compile && run.code === 0;
    return {
        success: ok && !hadInvalidCases, engine: "piston", results: [], compilerOutput: compile, output: compile || run.output || "",
        error: compile ? "Compilation failed" : !ok ? diagnose(run) : hadInvalidCases ? "This problem has no usable test cases" : undefined,
    };
}

/** C++ with its own main(): the raw test input goes to stdin and stdout is compared. */
async function stdinRun(code, cases, url, anyOrder) {
    const runs = await Promise.all(cases.map((c) => piston(url, RUNTIMES.cpp, code, String(c.input))));
    const broken = runs.find((d) => d.compile && d.compile.code !== 0);
    if (broken) { const out = cleanCompile(broken.compile.stderr || broken.compile.output); return failAll(cases, "Compilation failed", { compilerOutput: out, output: out }); }
    const results = cases.map((c, k) => {
        const run = runs[k].run || {}, actual = (run.stdout || "").trim(), ok = run.code === 0 && !run.signal;
        return { passed: ok && outputsMatch(actual, c.output, anyOrder), input: c.input, expected: c.output, actual: actual.slice(0, PRINT_LIMIT), stdout: "", ...(ok ? {} : { error: diagnose(run) }) };
    });
    return { success: results.every((r) => r.passed), engine: "piston", results, compilerOutput: "", output: results.map((r, i) => `Test ${i + 1}: ${r.passed ? "passed" : "failed"}`).join("\n") };
}

module.exports = { gradeSubmission, cppFunctions, ExecutionUnavailableError, RUNTIMES };
