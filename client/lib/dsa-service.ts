import { authHeaders } from "./api";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

export interface DSAQuestion {
    title: string;
    description: string;
    difficulty: "Easy" | "Medium" | "Hard";
    example: {
        input: string;
        output: string;
    };
    testCases: Array<{
        input: string;
        output: string;
    }>;
    boilerplates: {
        javascript: string;
        python: string;
        cpp: string;
    };
    functionName?: string;
    anyOrder?: boolean;
    /** "library": a checked problem used because a new one could not be generated. */
    source?: "ai" | "library";
}

/** New problems from the server. It falls back to its own checked library, so this only throws when it is unreachable. */
export async function generateCodingQuestions(domain = "DSA", difficulty = "Medium", topic = "General"): Promise<DSAQuestion[]> {
    const response = await fetch(`${API_URL}/api/coding/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ domain, difficulty, topic }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.questions?.length) throw new Error(data.error || "Problems could not be loaded.");
    return data.questions;
}

export interface TestResult {
    passed: boolean;
    input: string;
    expected: string;
    actual: string;
    stdout?: string;
    error?: string;
}

export interface ExecutionResult {
    success: boolean;
    results: TestResult[];
    compilerOutput: string;
    error?: string;
    engine?: "piston" | "ai-estimate" | "unavailable";
}

// Runs the candidate's code on the server (/api/execute), which executes it on Piston against
// every test case and compares actual vs expected output.
export async function executeCode(code: string, language: string, problem: DSAQuestion): Promise<ExecutionResult> {
    try {
        const response = await fetch(`${API_URL}/api/execute`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...authHeaders() },
            body: JSON.stringify({ code, language, testCases: problem.testCases, problemTitle: problem.title, functionName: problem.functionName, anyOrder: problem.anyOrder }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok && !data.results) {
            throw new Error(data.error || `Execution failed (${response.status})`);
        }
        return {
            success: data.success === true,
            results: Array.isArray(data.results) ? data.results : [],
            compilerOutput: [data.engine === "ai-estimate" ? data.output : "", data.compilerOutput || ""].filter(Boolean).join("\n"),
            error: data.error,
            engine: data.engine,
        };
    } catch (error: any) {
        console.error("Evaluation Error:", error);
        return {
            success: false,
            results: [],
            compilerOutput: "",
            error: `Error executing code: ${error.message}`,
        };
    }
}
