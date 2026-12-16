/**
 * API Service Layer
 * Handles all communication with the backend server
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

interface ApiResponse<T = unknown> {
    data?: T;
    error?: string;
    message?: string;
}

interface User {
    id: string;
    username: string;
    email: string;
    name?: string;
    phone?: string;
    location?: string;
    age?: number;
    proficiency_level?: string;
    preferred_work_mode?: string;
    availability_timeline?: string;
    career_goal_short?: string;
    career_goal_long?: string;
    onboarding_completed?: boolean;
    onboarding_step?: number;
}

interface RegisterData {
    username: string;
    email: string;
    password: string;
}

interface LoginData {
    email: string;
    password: string;
}

interface LoginResponse {
    message: string;
    user: User;
    token: string;
}

interface RegisterResponse {
    message: string;
    user: User;
}

interface BasicInfoData {
    name: string;
    phone?: string;
    age?: number;
    gender?: string;
    location?: string;
}

interface CareerGoalsData {
    role: string;
    status?: string;
    experience?: string;
}

interface SkillsData {
    skills: string[];
}

/** Sign-in header for fetch calls that do not go through apiRequest. */
export function authHeaders(): Record<string, string> {
    const token = typeof window === "undefined" ? null : localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
}

// Helper to make authenticated requests
async function apiRequest<T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<ApiResponse<T>> {
    try {
        const token = localStorage.getItem("token");

        const headers: HeadersInit = {
            "Content-Type": "application/json",
            ...(options.headers || {}),
        };

        if (token) {
            (headers as Record<string, string>)["Authorization"] = `Bearer ${token}`;
        }

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers,
            credentials: "include", // Include cookies for JWT
        });

        const data = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                console.warn("API 401 Unauthorized: Clearing stale session token");
                localStorage.removeItem("token");
                localStorage.removeItem("user");
            }
            return { error: data.error || "An error occurred" };
        }

        return { data };
    } catch (error) {
        console.error("API request failed:", error);
        return { error: "Network error. Please check your connection." };
    }
}

// ==================== AUTH API ====================

export async function register(userData: RegisterData): Promise<ApiResponse<RegisterResponse>> {
    return apiRequest<RegisterResponse>("/api/users/register", {
        method: "POST",
        body: JSON.stringify(userData),
    });
}

export async function login(credentials: LoginData): Promise<ApiResponse<LoginResponse>> {
    const result = await apiRequest<LoginResponse>("/api/users/login", {
        method: "POST",
        body: JSON.stringify(credentials),
    });

    // Store token in localStorage if login successful
    if (result.data?.token) {
        localStorage.setItem("token", result.data.token);
    }

    return result;
}

export async function logout(): Promise<ApiResponse<{ message: string }>> {
    const result = await apiRequest<{ message: string }>("/api/users/logout", {
        method: "POST",
    });

    // Clear token from localStorage
    localStorage.removeItem("token");

    return result;
}

export async function getCurrentUser(): Promise<ApiResponse<{ user: User }>> {
    return apiRequest<{ user: User }>("/api/users/me");
}

export async function updateProfile(profileData: Partial<User>): Promise<ApiResponse<{ message: string; user: User }>> {
    return apiRequest<{ message: string; user: User }>("/api/users/me", {
        method: "PUT",
        body: JSON.stringify(profileData),
    });
}

// ==================== ONBOARDING API ====================

export async function submitBasicInfo(data: BasicInfoData): Promise<ApiResponse<{ message: string; next_step: number }>> {
    return apiRequest<{ message: string; next_step: number }>("/api/onboarding/basic-info", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function submitCareerGoals(data: CareerGoalsData): Promise<ApiResponse<{ message: string; next_step: number }>> {
    return apiRequest<{ message: string; next_step: number }>("/api/onboarding/career-goals", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export async function submitSkills(data: SkillsData): Promise<ApiResponse<{ message: string }>> {
    return apiRequest<{ message: string }>("/api/onboarding/skills", {
        method: "POST",
        body: JSON.stringify(data),
    });
}

// ==================== RESUME API ====================

export interface ResumeInfo {
    extracted_name: string;
    extracted_email: string;
    extracted_phone: string;
    extracted_location: string;
    linkedin_url: string;
    portfolio_url: string;
    professional_title: string;
    years_of_experience: number;
    professional_summary: string;
    technical_skills: string[];
    soft_skills: string[];
    education: Array<{
        degree: string;
        institution: string;
        field: string;
        year?: string;
        graduation_year?: string;
        field_of_study?: string;
    }>;
    experience: Array<{
        title: string;
        company: string;
        start?: string;
        end?: string;
        start_date?: string;
        end_date?: string;
        description: string;
    }>;
    projects: Array<{
        name: string;
        description: string;
        technologies: string[];
        url: string;
    }>;
    certifications?: string[];
    template_layouts?: {
        modern?: { left_column: string[], right_column: string[] },
        classic?: { section_order: string[] },
        minimal?: { top_section: string[], bottom_grid: string[] }
    };
    completeness_score: number;
    ats_score: number;
    strengths: string[];
    improvement_areas: string[];
    career_insights?: any;
    skill_heatmap?: Array<{ category: string; value: number }>;
    uploaded_at: string;
    updated_at: string;
}

export async function uploadResume(file: File): Promise<ApiResponse<{ message: string; data: unknown }>> {
    try {
        const token = localStorage.getItem("token");
        const formData = new FormData();
        formData.append("resume", file);

        const response = await fetch(`${API_BASE_URL}/api/resume/upload`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            credentials: "include",
            body: formData,
        });

        const data = await response.json();

        if (!response.ok) {
            return { error: data.error || "Failed to upload resume" };
        }

        return { data };
    } catch (error) {
        console.error("Resume upload failed:", error);
        return { error: "Failed to upload resume. Please try again." };
    }
}

export async function getResumeInfo(): Promise<ApiResponse<ResumeInfo>> {
    return apiRequest<ResumeInfo>("/api/resume/info");
}

export interface TailoredResumeResponse {
    tailored_resume_data: ResumeInfo;
    changes_made: string[];
}

export async function tailorResume(jobDescription: string): Promise<ApiResponse<TailoredResumeResponse>> {
    return apiRequest<TailoredResumeResponse>("/api/resume/tailor", {
        method: "POST",
        body: JSON.stringify({ jobDescription }),
    });
}

/** save: false keeps the change out of the stored resume (used while editing a tailored draft). */
export async function updateResume(currentData: ResumeInfo, instruction: string, template: string, save = true): Promise<ApiResponse<ResumeInfo>> {
    return apiRequest<ResumeInfo>("/api/resume/update", {
        method: "POST",
        body: JSON.stringify({ currentData, instruction, template, save }),
    });
}

export async function generateLaTeX(data: ResumeInfo, template: string): Promise<ApiResponse<{ latex_code: string }>> {
    return apiRequest<{ latex_code: string }>("/api/resume/generate-latex", {
        method: "POST",
        body: JSON.stringify({ data, template }),
    });
}

export async function chatInsights(query: string): Promise<ApiResponse<{ response: string }>> {
    return apiRequest<{ response: string }>("/api/resume/chat-insights", {
        method: "POST",
        body: JSON.stringify({ query }),
    });
}

// ==================== MATCH ANALYSIS API ====================

export interface MatchedSkill {
    skill: string;
    context: string;
    strength: "strong" | "moderate" | "basic";
}

export interface MissingSkill {
    skill: string;
    importance: "required" | "preferred" | "nice-to-have";
    suggestion: string;
}

export interface ImprovementSuggestion {
    category: string;
    priority: "high" | "medium" | "low";
    suggestion: string;
    estimated_effort: string;
    impact: string;
}

export interface MatchAnalysisResponse {
    match_percentage: number;
    summary: string;
    matched_skills: MatchedSkill[];
    missing_skills: MissingSkill[];
    keyword_analysis: {
        jd_keywords_found: string[];
        jd_keywords_missing: string[];
        keyword_match_rate: number;
    };
    experience_match: {
        years_required: string;
        years_detected: string;
        experience_fit: string;
        notes: string;
    };
    education_match: {
        required: string;
        detected: string;
        match: boolean;
    };
    analysis_summary?: {
        current_level: string;
        primary_domain: string;
        profile_strength_score: number;
        profile_completeness: number;
    };
    improvement_suggestions: ImprovementSuggestion[];
    skill_heatmap?: Array<{ category: string; value: number }>;
    overall_verdict: string;
    confidence_score: number;
    analyzed_at: string;
}

export async function matchAnalysis(jobDescription: string): Promise<ApiResponse<MatchAnalysisResponse>> {
    // Call backend directly — this AI call can take 30-60s which exceeds Next.js proxy timeout
    const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5555";
    try {
        const token = localStorage.getItem("token");
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 120000); // 2 min timeout

        const response = await fetch(`${BACKEND_URL}/api/resume/match-analysis`, {
            method: "POST",
            headers,
            credentials: "include",
            body: JSON.stringify({ jobDescription }),
            signal: controller.signal,
        });

        clearTimeout(timeout);
        const data = await response.json();

        if (!response.ok) {
            return { error: data.error || "Match analysis failed" };
        }
        return { data };
    } catch (error: unknown) {
        if (error instanceof Error && error.name === "AbortError") {
            return { error: "Analysis timed out. Please try again." };
        }
        console.error("Match analysis failed:", error);
        return { error: "Network error. Please check your connection." };
    }
}

// ==================== DASHBOARD API ====================

export interface DashboardData {
    user_id: string;
    user_name: string;
    insights_pending?: boolean;
    profile_overview: {
        completeness_percentage: number;
        completeness_breakdown: {
            basic_info: number;
            skills: number;
            education: number;
            experience: number;
            preferences: number;
            resume: number;
            peer_learning: number;
        };
        onboarding_completed: boolean;
        has_resume: boolean;
        resume_score: number | null;
    };
    career_dashboard: {
        career_trajectory?: {
            short_term_goal: string;
            medium_term_goal: string;
        };
        action_items?: string[];
        generated_at?: string;
    } | null;
    quick_stats: {
        total_skills: number;
        technical_skills_count: number;
        years_of_experience: number;
        education_count: number;
        experience_count: number;
        current_goal: string;
    };
    generated_at: string;
}

export interface CareerRecommendation {
    title: string;
    reason: string;
    match_score: number;
    matched_skills?: string[];
    missing_skills?: string[];
    market_demand?: { postings_30d: number; share: number; median_salary: number | null } | null;
}

/** Counted from the job postings stored by the match engine. */
export interface MarketTrends {
    window_days: number;
    total_postings: number;
    roles: { role: string; postings: number; share: number; remote_share: number; median_salary: number | null; salary_samples: number }[];
    top_skills: { skill: string; postings: number; share: number }[];
    rising_skills: { skill: string; recent: number; prior: number; growth_pct: number }[];
    top_locations: { city: string; n: number }[];
}

export interface Skill {
    id: string;
    skill_name: string;
    skill_type?: string;
    proficiency?: number;
}

export interface Education {
    id: string;
    degree: string;
    major: string;
    institution: string;
    graduation_year: number;
}

export interface Experience {
    id: string;
    title: string;
    organization: string;
    description: string;
    start_date: string;
    end_date: string;
}

export async function getDashboardData(): Promise<ApiResponse<DashboardData>> {
    return apiRequest<DashboardData>("/api/recommendations/dashboard");
}

export async function getCareerRecommendations(): Promise<ApiResponse<{ user_id: string; recommendations: CareerRecommendation[] }>> {
    return apiRequest<{ user_id: string; recommendations: CareerRecommendation[] }>("/api/recommendations/career");
}

export async function getTrendingRoles(): Promise<ApiResponse<unknown>> {
    return apiRequest<unknown>("/api/recommendations/trending");
}

export async function getSkills(): Promise<ApiResponse<{ skills: Skill[] }>> {
    return apiRequest<{ skills: Skill[] }>("/api/skills");
}

// ==================== PROFILE API ====================

export async function getProfileData(): Promise<ApiResponse<{ user: User }>> {
    return apiRequest<{ user: User }>("/api/users/me");
}

export async function getEducation(): Promise<ApiResponse<{ education: Education[] }>> {
    return apiRequest<{ education: Education[] }>("/api/profile/education");
}

export async function getExperience(): Promise<ApiResponse<{ experience: Experience[] }>> {
    return apiRequest<{ experience: Experience[] }>("/api/profile/experience");
}

// ==================== VOICE RESUME API ====================

export interface VoiceSessionResponse {
    success: boolean;
    sessionId: string;
    aiResponse: string;
    aiResponseAudio: string | null;
    totalSteps: number;
}

export interface VoiceResume {
    name?: string; email?: string; phone?: string; location?: string; title?: string; summary?: string;
    education?: { degree: string; institution: string; field_of_study: string; graduation_year: string }[];
    experience?: { title: string; company: string; start_date: string; end_date: string; description: string }[];
    technical_skills?: string[]; soft_skills?: string[];
    projects?: { name: string; description: string; technologies: string[]; url: string }[];
    certifications?: string[];
}

export interface VoiceTurn {
    originalTranscript: string;
    resume: VoiceResume;
    aiResponse: string;
    aiResponseAudio: string | null;
    stepIndex: number;
    followedUp: boolean;
    done: boolean;
}

export async function startVoiceSession(
    language: string = "en-IN",
    enableTTS: boolean = false
): Promise<ApiResponse<VoiceSessionResponse>> {
    return apiRequest<VoiceSessionResponse>("/api/voice-resume/start-session", {
        method: "POST",
        body: JSON.stringify({ language, enableTTS }),
    });
}

/** Send one answer, spoken or typed, and get the updated resume and the next question. */
export async function sendVoiceAnswer(
    answer: { audio: Blob } | { text: string },
    state: { language: string; resume: VoiceResume; stepIndex: number; followedUp: boolean; lastQuestion: string; enableTTS: boolean }
): Promise<ApiResponse<VoiceTurn>> {
    const form = new FormData();
    if ("audio" in answer) {
        const type = answer.audio.type;
        form.append("audio", answer.audio, `recording.${type.includes("webm") ? "webm" : type.includes("mp4") ? "m4a" : "wav"}`);
    } else {
        form.append("text", answer.text);
    }
    for (const [key, value] of Object.entries(state)) form.append(key, key === "resume" ? JSON.stringify(value) : String(value));
    try {
        // No Content-Type: the browser adds it together with the form boundary.
        const response = await fetch(`${API_BASE_URL}/api/voice-resume/process-audio`, { method: "POST", headers: authHeaders(), body: form, credentials: "include" });
        const data = await response.json().catch(() => ({}));
        return response.ok ? { data } : { error: data.error || "Your answer could not be processed. Please try again." };
    } catch {
        return { error: "The server could not be reached. Check your connection and try again." };
    }
}

/** `exists` means the user already has a resume; ask before sending `replace`. */
export async function saveVoiceResume(resume: VoiceResume, replace: boolean): Promise<{ ok: boolean; exists?: boolean; error?: string }> {
    try {
        const response = await fetch(`${API_BASE_URL}/api/voice-resume/save`, {
            method: "POST", credentials: "include",
            headers: { "Content-Type": "application/json", ...authHeaders() },
            body: JSON.stringify({ resume, replace }),
        });
        const data = await response.json().catch(() => ({}));
        return { ok: response.ok, exists: data.exists === true, error: response.ok ? undefined : data.error || "Could not save your resume." };
    } catch {
        return { ok: false, error: "The server could not be reached. Your resume is not saved yet." };
    }
}

export async function getVoiceTTS(
    text: string,
    language: string = "en-IN",
    speaker: string = "ritu"
): Promise<ApiResponse<{ success: boolean; audio: string }>> {
    return apiRequest<{ success: boolean; audio: string }>("/api/voice-resume/tts", {
        method: "POST",
        body: JSON.stringify({ text, language, speaker }),
    });
}

export async function getVoiceLanguages(): Promise<ApiResponse<{
    success: boolean;
    languages: Record<string, string>;
    steps: Array<{ id: string; title: string; fields: string[] }>;
}>> {
    return apiRequest("/api/voice-resume/languages");
}

export async function translateVoiceQuestion(
    stepIndex: number,
    targetLanguage: string
): Promise<ApiResponse<{ success: boolean; translatedText: string; originalText: string }>> {
    return apiRequest("/api/voice-resume/translate-question", {
        method: "POST",
        body: JSON.stringify({ stepIndex, targetLanguage }),
    });
}

/** "Mar 2024 – Present" from the date fields a resume entry actually has; empty when it has none. */
export function period(entry: { start?: string; end?: string; start_date?: string; end_date?: string }): string {
    const pretty = (d?: string) => {
        const m = /^(\d{4})-(0[1-9]|1[0-2])/.exec(d || "");
        return m ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1]} ${m[1]}` : d || "";
    };
    return [pretty(entry.start || entry.start_date), pretty(entry.end || entry.end_date)].filter(Boolean).join(" – ");
}

export const getGithubStatus = () =>
    apiRequest<{ connected: boolean; expired: boolean; username: string | null }>("/api/github/check-status");

/** Returns GitHub's consent page for the signed-in user. */
export const startGithubConnect = () => apiRequest<{ url: string }>("/api/github/auth/start", { method: "POST" });

export const completeGithubConnect = (code: string, state: string) =>
    apiRequest<{ username: string }>("/api/github/auth/complete", { method: "POST", body: JSON.stringify({ code, state }) });

export const disconnectGithub = () => apiRequest<{ success: boolean }>("/api/github/disconnect", { method: "POST" });

export async function getDeepAudit(username?: string): Promise<ApiResponse<any>> {
    const param = username ? `?username=${encodeURIComponent(username)}` : "";
    return apiRequest(`/api/github/deep-audit${param}`);
}

// Export types
export type { User, RegisterData, LoginData, BasicInfoData, CareerGoalsData, SkillsData };


// ==================== MATCH ENGINE / CAREER AGENT ====================

export interface MatchComponents {
    semantic: number;
    skill_overlap: number;
    location: number;
    preferences: number;
    experience: number;
}

export interface MatchExplanation {
    job_id: string;
    score: number;
    headline: string;
    strengths: { skill: string; profile_quote: string; job_quote: string }[];
    gaps: string[];
    concerns: string[];
    grounded: boolean;
    generator: "llm" | "template";
    dropped_claims: number;
}

export async function explainMatch(jobId: string): Promise<ApiResponse<{ match: { score: number; components: MatchComponents }; explanation: MatchExplanation }>> {
    return apiRequest("/api/match/explain", { method: "POST", body: JSON.stringify({ job_id: jobId }) });
}

export async function agentChat(message: string): Promise<ApiResponse<{ response: string; tool_calls: { tool: string; args: Record<string, unknown>; ok: boolean }[] }>> {
    return apiRequest("/api/agent/chat", { method: "POST", body: JSON.stringify({ message }) });
}

export async function getAgentMemory(): Promise<ApiResponse<{ memory: { kind: string; key: string; value: string }[] }>> {
    return apiRequest("/api/agent/memory");
}

export async function forgetAgentMemory(kind: string, key: string): Promise<ApiResponse<{ deleted: number }>> {
    return apiRequest("/api/agent/memory", { method: "DELETE", body: JSON.stringify({ kind, key }) });
}

export async function getMarketTrends(days = 30): Promise<ApiResponse<MarketTrends>> {
    return apiRequest(`/api/market/trends?days=${days}`);
}

export interface MetricsSummary {
    window_hours: number;
    routes: { route: string; method: string; n: number; p50: number; p95: number; p99: number; errors: number }[];
    hourly: { hour: string; n: number; p95: number }[];
    jobs: { active: number; total: number; pending_embed: number };
    last_ingest: { started_at: string; finished_at: string | null; fetched: number; inserted: number; updated: number; expired: number; embedded: number; errors: unknown[] } | null;
    events: Record<string, number>;
    eval: { run_at: string; retrieval: Record<string, { "recall@20": number; "ndcg@10": number; p50_ms: number }> } | null;
    health: { db: boolean; llm: boolean; embedding_model: string; reranker: string; weights: Record<string, number> } | null;
}

export async function getMetricsSummary(hours = 24): Promise<ApiResponse<MetricsSummary>> {
    return apiRequest(`/api/metrics/summary?hours=${hours}`);
}

export async function triggerIngestion(): Promise<ApiResponse<{ started: boolean }>> {
    return apiRequest("/api/metrics/ingest", { method: "POST" });
}

export async function trainRankingWeights(): Promise<ApiResponse<Record<string, unknown>>> {
    return apiRequest("/api/metrics/train-ltr", { method: "POST" });
}
