// Parsing and comparing the literal values used in test cases. Shared by the grader and the problem
// service. Keep in sync with MOCK_INTERVIEW/backend/services/codeValues.js (identical copy).
//
// Numbers are kept as { num: "123" } so large integers never lose digits.

class ParseError extends Error {}

const isNum = (v) => v !== null && typeof v === "object" && typeof v.num === "string";
const isInt = (n) => /^[+-]?\d+$/.test(n);
const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;
const WORDS = { true: true, True: true, false: false, False: false, null: null, None: null, undefined: undefined };

/** Parses JSON- or Python-style literals: 'a', "a", [1, 2], (1, 2), {"a": 1}, True, None, bare words. */
class Parser {
    constructor(text) { this.s = text; this.i = 0; }
    ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
    peek() { this.ws(); return this.s[this.i]; }
    value(stops) {
        const c = this.peek();
        if (c === undefined) throw new ParseError("unexpected end");
        if (c === '"' || c === "'") return this.string(c);
        if (c === "[" || c === "(") return this.list(c === "[" ? "]" : ")");
        if (c === "{") return this.object();
        // Bare token: number, keyword or unquoted word, up to the next separator.
        const start = this.i;
        while (this.i < this.s.length && !stops.includes(this.s[this.i])) this.i++;
        const raw = this.s.slice(start, this.i).trim();
        if (!raw) throw new ParseError("empty value");
        if (Object.prototype.hasOwnProperty.call(WORDS, raw)) return WORDS[raw];
        // "007" and "0101" are digit strings (binary numbers, codes), not integers.
        if (NUMBER.test(raw) && !/^[+-]?0\d/.test(raw)) return { num: raw.replace(/^\+/, "") };
        return raw;
    }
    string(q) {
        let out = "";
        for (this.i++; this.i < this.s.length; this.i++) {
            const c = this.s[this.i];
            if (c === q) { this.i++; return out; }
            if (c !== "\\") { out += c; continue; }
            const n = this.s[++this.i];
            if (n === "u") { out += String.fromCharCode(parseInt(this.s.slice(this.i + 1, this.i + 5), 16)); this.i += 4; }
            else out += { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", 0: "\0" }[n] ?? n;
        }
        throw new ParseError("unterminated string");
    }
    list(end) {
        const out = [];
        this.i++;
        while (this.peek() !== end) {
            out.push(this.value(`,${end}`));
            if (this.peek() === ",") this.i++;
            else if (this.peek() !== end) throw new ParseError("expected , in list");
        }
        this.i++;
        return out;
    }
    object() {
        const entries = [];
        this.i++;
        while (this.peek() !== "}") {
            const k = this.value(":,}");
            if (this.peek() === ":") { this.i++; entries.push([k, this.value(",}")]); }
            else entries.push([k]);
            if (this.peek() === ",") this.i++;
            else if (this.peek() !== "}") throw new ParseError("expected , in object");
        }
        this.i++;
        if (entries.length && entries.every((e) => e.length === 1)) return entries.map((e) => e[0]); // Python set
        return { obj: entries.map(([k, v]) => [isNum(k) ? k.num : String(k), v]) };
    }
    done() { this.ws(); return this.i >= this.s.length; }
}

/** Parses one whole value; anything that is not a literal is returned as its trimmed text. */
function parseValue(text) {
    const t = String(text ?? "").trim();
    if (!t) return "";
    try {
        const p = new Parser(t);
        const v = p.value("");
        if (p.done()) return v;
    } catch (e) { if (!(e instanceof ParseError)) throw e; }
    return t;
}

/** "nums = [2,7], target = 9" | "nums: [2,7]\ntarget: 9" | "[2,7], 9" -> { args, names } */
function parseInput(input) {
    const text = String(input ?? "").trim();
    const args = [], names = [];
    if (!text) return { args, names };
    try {
        const p = new Parser(text);
        while (!p.done()) {
            const m = /^([A-Za-z_]\w*)\s*(=(?!=)|:)\s*/.exec(p.s.slice(p.i));
            if (m) p.i += m[0].length;
            names.push(m ? m[1] : null);
            args.push(p.value(",\n"));
            // separators: comma and/or newline
            while (p.i < p.s.length && /[\s,;]/.test(p.s[p.i])) p.i++;
        }
        return { args, names };
    } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        return { args: [text], names: [null] };
    }
}

/** Parsed value -> JSON text. Integers keep every digit. */
function toJson(v) {
    if (v === undefined || v === null) return "null";
    if (isNum(v)) return isInt(v.num) ? BigInt(v.num).toString() : String(Number(v.num));
    if (Array.isArray(v)) return `[${v.map(toJson).join(",")}]`;
    if (typeof v === "object") return `{${v.obj.map(([k, x]) => `${JSON.stringify(k)}:${toJson(x)}`).join(",")}}`;
    return JSON.stringify(v);
}

function numbersEqual(a, b) {
    if (isInt(a) && isInt(b)) return BigInt(a) === BigInt(b); // exact: 1000000006 is not 1000000007
    const x = Number(a), y = Number(b);
    // A tolerance only makes sense when a fractional answer is expected.
    return isInt(b) ? x === y : Math.abs(x - y) <= 1e-5 * Math.max(1, Math.abs(y));
}

function equal(actual, expected) {
    if (isNum(expected)) return isNum(actual) ? numbersEqual(actual.num, expected.num) : false;
    if (isNum(actual)) return false;
    if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((x, i) => equal(actual[i], x));
    if (expected && typeof expected === "object") {
        if (!actual || typeof actual !== "object" || Array.isArray(actual) || actual.obj.length !== expected.obj.length) return false;
        const m = new Map(actual.obj);
        return expected.obj.every(([k, v]) => m.has(k) && equal(m.get(k), v));
    }
    return actual === expected;
}

const sortDeep = (v) => (Array.isArray(v) ? v.map(sortDeep).sort((a, b) => (toJson(a) < toJson(b) ? -1 : toJson(a) > toJson(b) ? 1 : 0)) : v);

/**
 * Compares a returned value (JSON text from the sandbox) with a test case's expected text.
 * @param anyOrder the problem says results may come in any order
 */
function outputsMatch(actualText, expectedText, anyOrder = false) {
    const raw = String(expectedText ?? "").trim();
    let a = parseValue(actualText), e = parseValue(raw);
    if (a === undefined) return e === undefined; // "returned nothing" is not null
    if (anyOrder) { a = sortDeep(a); e = sortDeep(e); }
    if (equal(a, e)) return true;
    // The function returned text and the test case wrote it without quotes: abc, 1-2-3, 12.
    return typeof a === "string" && !/^["'[{]/.test(raw) && a === raw;
}

module.exports = { parseValue, parseInput, toJson, outputsMatch, isNum, isInt };
