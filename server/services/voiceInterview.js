// The voice resume conversation: what has been collected, and which question comes next.
const { completeText } = require("./llmText");

const str = (v, max = 300) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
const list = (v, max = 60) => (Array.isArray(v) ? v : []).map((x) => str(x && typeof x === "object" ? x.name : x, 120)).filter(Boolean)
    .filter((x, i, all) => all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, max);
const rows = (v, fields, need) => (Array.isArray(v) ? v : []).slice(0, 20)
    .filter((r) => r && typeof r === "object")
    .map((r) => Object.fromEntries(Object.entries(fields).map(([k, max]) => [k, max ? str(r[k], max) : list(r[k], 20)])))
    .filter((r) => need.some((k) => r[k]));

/** Only known fields in known shapes; the same shape the resume table and templates use. */
function cleanResume(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    return {
        name: str(r.name, 120), email: str(r.email, 200), phone: str(r.phone, 40), location: str(r.location, 120),
        title: str(r.title, 120), summary: str(r.summary, 1500),
        education: rows(r.education, { degree: 150, institution: 200, field_of_study: 150, graduation_year: 20 }, ["degree", "institution"]),
        experience: rows(r.experience, { title: 150, company: 200, start_date: 20, end_date: 20, description: 1500 }, ["title", "company"]),
        technical_skills: list(r.technical_skills), soft_skills: list(r.soft_skills),
        projects: rows(r.projects, { name: 150, description: 1000, technologies: 0, url: 300 }, ["name"]),
        certifications: list(r.certifications, 20),
    };
}

const isEmpty = (r) => !Object.values(cleanResume(r)).some((v) => v.length);

/**
 * Read one answer. Returns the whole updated resume and whether the question was answered.
 * `followUp` is a short question in English, or "" when nothing important is missing.
 */
async function readAnswer({ step, answer, original, resume, lastQuestion }) {
    const system = `You turn spoken answers into resume data. Use only facts the person said: never invent or guess names, dates, employers or skills, and leave unknown fields empty.
Return JSON: {"resume": {...}, "answered": true|false, "follow_up": ""}.
"resume" is the COMPLETE updated resume: keep everything already collected, add the new facts, and apply any correction the person makes, also to earlier topics. Shape:
{"name":"","email":"","phone":"","location":"","title":"","summary":"","education":[{"degree":"","institution":"","field_of_study":"","graduation_year":""}],"experience":[{"title":"","company":"","start_date":"YYYY-MM","end_date":"YYYY-MM or Present","description":""}],"technical_skills":[],"soft_skills":[],"projects":[{"name":"","description":"","technologies":[],"url":""}],"certifications":[]}
Write values in English, but keep personal names as the person says them. Convert spoken emails and numbers ("at", "dot", "double nine") to written form.
"answered" is true when the person answered the current topic, or said they have nothing to add or want to skip it.
"follow_up" is one short, friendly question about the most important missing detail of the current topic, or "".`;
    const user = `Current topic: ${step.title} (${step.fields.join(", ")})
Question asked: ${str(lastQuestion || step.questions["en-IN"], 600)}
Collected so far: ${JSON.stringify(cleanResume(resume))}
Answer in English: ${str(answer, 4000)}${original && original !== answer ? `\nOriginal words (use for names): ${str(original, 4000)}` : ""}`;
    return completeText({
        system, messages: [{ role: "user", content: user }], json: true, fast: true,
        accept: (text) => {
            const out = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
            if (!out.resume || typeof out.resume !== "object") return null;
            return { resume: keepCollected(cleanResume(resume), cleanResume(out.resume)), answered: out.answered !== false, followUp: str(out.follow_up, 300) };
        },
    });
}

/** The AI sometimes forgets a section it was told to keep; an empty section never replaces a filled one. */
function keepCollected(before, after) {
    return Object.fromEntries(Object.keys(after).map((k) => [k, after[k].length ? after[k] : before[k]]));
}

/** Where the conversation goes next. Each topic gets at most one follow-up question. */
function nextTurn({ stepIndex, followedUp, answered, followUp, totalSteps }) {
    if (!followedUp && followUp) return { stepIndex, followedUp: true, say: followUp, done: false };
    if (!answered && !followedUp) return { stepIndex, followedUp: true, say: "", done: false }; // repeat the question once
    const next = stepIndex + 1;
    return { stepIndex: Math.min(next, totalSteps), followedUp: false, say: "", done: next >= totalSteps };
}

/** Plain text version, used for job matching and the AI tools that read resume_text. */
function resumeText(r) {
    const c = cleanResume(r);
    const line = (...parts) => parts.filter(Boolean).join(" | ");
    return [
        c.name, c.title, line(c.email, c.phone, c.location),
        c.summary && `SUMMARY\n${c.summary}`,
        c.experience.length && `EXPERIENCE\n${c.experience.map((e) => `${line(e.title, e.company, [e.start_date, e.end_date].filter(Boolean).join(" - "))}\n${e.description}`).join("\n")}`,
        c.education.length && `EDUCATION\n${c.education.map((e) => line(e.degree, e.field_of_study, e.institution, e.graduation_year)).join("\n")}`,
        (c.technical_skills.length || c.soft_skills.length) && `SKILLS\n${[...c.technical_skills, ...c.soft_skills].join(", ")}`,
        c.projects.length && `PROJECTS\n${c.projects.map((p) => `${line(p.name, p.technologies.join(", "), p.url)}\n${p.description}`).join("\n")}`,
        c.certifications.length && `CERTIFICATIONS\n${c.certifications.join("\n")}`,
    ].filter(Boolean).join("\n\n");
}

/** Years covered by the jobs, counting overlapping jobs once. null when no dates are known. */
function yearsOfExperience(experience, now = new Date()) {
    const month = (d, end) => {
        if (end && /present|current|now/i.test(d)) return now.getFullYear() * 12 + now.getMonth();
        const m = /^(\d{4})(?:-(\d{1,2}))?/.exec(d || "");
        return m ? Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0) : null;
    };
    const spans = experience.map((e) => [month(e.start_date), month(e.end_date, true)]).filter(([a, b]) => a !== null && b !== null && b >= a).sort((x, y) => x[0] - y[0]);
    if (!spans.length) return null;
    let total = 0, until = -Infinity;
    for (const [a, b] of spans) { total += Math.max(0, b - Math.max(a, until)); until = Math.max(until, b); }
    return Math.floor(total / 12);
}

module.exports = { cleanResume, isEmpty, readAnswer, keepCollected, nextTurn, resumeText, yearsOfExperience };
