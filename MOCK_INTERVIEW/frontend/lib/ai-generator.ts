"use client";

export interface DSAQuestion {
    title: string;
    description: string;
    difficulty: string;
    example: {
        input: string;
        output: string;
    };
    testCases: Array<{
        input: string;
        output: string;
    }>;
    boilerplates?: {
        javascript: string;
        python: string;
        cpp: string;
    };
}

export interface VoiceQuestion {
    question: string;
    answer: string;
    round: 'technical' | 'behavioral' | 'cultural';
}

export interface InterviewContent {
    dsa: DSAQuestion[];
    voice: VoiceQuestion[];
}

export async function evaluateCode({
    code,
    language,
    testCases,
    problemTitle,
    functionName,
    anyOrder
}: {
    code: string;
    language: string;
    testCases: Array<{ input: string; output: string }>;
    problemTitle?: string;
    functionName?: string;
    anyOrder?: boolean;
}) {
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

    // The backend runs the code on Piston against every test case and compares outputs.
    // Never fabricate a pass: if the backend can't be reached, report the failure.
    try {
        const res = await fetch(`${backendUrl}/api/execute`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ language, code, testCases, problemTitle, functionName, anyOrder })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok || Array.isArray(data.results)) {
            return {
                success: data.success === true,
                results: Array.isArray(data.results) ? data.results : [],
                compilerOutput: [data.engine === "ai-estimate" ? data.output : "", data.compilerOutput || ""].filter(Boolean).join("\n"),
                error: data.error as string | undefined,
                engine: data.engine as string | undefined,
            };
        }
        throw new Error(data.error || `Execution failed (${res.status})`);
    } catch (err: any) {
        console.warn("Backend execution API call failed:", err);
        return {
            success: false,
            results: (testCases || []).map((tc) => ({
                passed: false, input: tc.input, expected: tc.output, actual: "", stdout: "", error: "Not run"
            })),
            compilerOutput: "",
            error: `Code execution service unavailable: ${err?.message || "network error"}`,
            engine: "unavailable",
        };
    }
}

