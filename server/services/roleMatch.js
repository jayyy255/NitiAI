// Matches role names that mean the same job ("AI / LLM Engineer" and "AI/ML Engineer"), without
// mixing up roles that only share a common word ("Data Analyst" and "Data Engineer").
const COMMON = new Set(["senior", "junior", "lead", "intern", "associate", "staff", "principal", "specialist", "of", "and", "the"]);
const JOB_WORDS = new Set(["engineer", "developer", "software"]);
const SAME = [
    ["machine learning", "ai"], ["artificial intelligence", "ai"], ["deep learning", "ai"], ["ml", "ai"], ["llm", "ai"],
    ["quality assurance", "qa"], ["sdet", "qa"], ["test", "qa"], ["tester", "qa"],
    ["cloud", "devops"], ["platform", "devops"], ["sre", "devops"],
    ["front end", "frontend"], ["back end", "backend"], ["fullstack", "full stack"],
    ["cybersecurity", "security"], ["cyber", "security"], ["android", "mobile"], ["ios", "mobile"],
];

function words(name) {
    let s = ` ${String(name || "").toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim()} `;
    for (const [from, to] of SAME) s = s.replaceAll(` ${from} `, ` ${to} `);
    const all = s.split(" ").filter((w) => w && !COMMON.has(w));
    // "data engineer" needs its second word to differ from "data analyst"; "backend engineer" does not.
    const specific = all.filter((w) => !JOB_WORDS.has(w));
    return new Set(specific.length === 1 && specific[0] === "data" ? all : specific);
}

/** The entry for the same role, or undefined. Every distinctive word of one name must be in the other. */
function closestRole(title, entries, nameOf) {
    const want = words(title);
    if (!want.size) return undefined;
    return entries.find((e) => {
        const have = words(nameOf(e));
        return have.size > 0 && ([...want].every((w) => have.has(w)) || [...have].every((w) => want.has(w)));
    });
}

module.exports = { closestRole };
