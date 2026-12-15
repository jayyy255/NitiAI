// Builds a room's questions on the server, so every participant gets the same set even if the host
// closes their tab.
const { generateProblems, firstJson } = require('./problemService');
const { completeText } = require('./llmText');

const ROUNDS = ['technical', 'behavioral', 'cultural'];

const SPARE = {
    technical: [
        'Walk me through a project you are proud of. What was the hardest technical decision?',
        'How would you find out why an API endpoint has become slow in production?',
        'When would you choose a relational database over a document store?',
    ],
    behavioral: [
        'Tell me about a time you disagreed with a teammate. What happened?',
        'Describe a mistake you made and what you changed afterwards.',
        'Tell me about a time you had to learn something quickly to finish a task.',
    ],
    cultural: [
        'What kind of team helps you do your best work?',
        'How do you like to give and receive feedback?',
        'What do you do when priorities change halfway through your work?',
    ],
};

/** Interview shape derived from the host's settings; everything the server relies on is bounded here. */
function normaliseConfig(raw = {}) {
    const type = ['hybrid', 'viva', 'coding'].includes(raw.type) ? raw.type : 'hybrid';
    const rounds = type === 'coding' ? [] : ROUNDS.filter((r) => (Array.isArray(raw.rounds) ? raw.rounds : ROUNDS).includes(r));
    const bound = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(Math.max(Math.round(Number(v)), lo), hi) : d);
    const dsaCount = type === 'viva' || raw.includeDSA === false ? 0 : bound(raw.dsaCount, 1, 3, 1);
    const vivaCount = rounds.length ? bound(raw.vivaCount, 1, 4, 2) : 0;
    const minutes = raw.duration === 'auto' || !raw.duration ? dsaCount * 20 + rounds.length * vivaCount * 3 : bound(raw.duration, 5, 120, 30);
    return {
        type, rounds, dsaCount, vivaCount,
        difficulty: ['easy', 'medium', 'hard'].includes(String(raw.difficulty).toLowerCase()) ? String(raw.difficulty).toLowerCase() : 'medium',
        capacity: bound(raw.capacity, 1, 10, 5),
        seconds: Math.max(minutes, 5) * 60,
        context: String(raw.candidateContext || raw.resumeContext || '').slice(0, 4000),
    };
}

async function voiceQuestions({ rounds, vivaCount, difficulty, context }) {
    if (!rounds.length) return [];
    const spare = () => rounds.flatMap((round) => SPARE[round].slice(0, vivaCount).map((question) => ({ question, round })));
    try {
        const list = await completeText({
            system: 'You are an experienced interviewer.',
            json: true,
            messages: [{
                role: 'user',
                content: `Write ${vivaCount} spoken interview question(s) for each of these rounds: ${rounds.join(', ')}. Difficulty: ${difficulty}.
${context ? `Base them on this candidate background, but never include their name or contact details:\n${context}` : ''}
Return {"questions":[{"round":"technical","question":"..."}]}`,
            }],
            accept: (text) => {
                const out = ((firstJson(text) || {}).questions || []).filter((q) => q && rounds.includes(q.round) && typeof q.question === 'string' && q.question.trim());
                return rounds.every((r) => out.some((q) => q.round === r)) && out;
            },
        });
        return rounds.flatMap((r) => list.filter((q) => q.round === r).slice(0, vivaCount).map((q) => ({ question: q.question.trim(), round: r })));
    } catch {
        return spare();
    }
}

async function buildContent(config) {
    const [dsa, voice] = await Promise.all([
        config.dsaCount
            ? generateProblems({ count: config.dsaCount, difficulty: config.difficulty, profile: config.context, executionUrl: process.env.EXECUTION_API_URL })
            : [],
        voiceQuestions(config),
    ]);
    return { dsa, voice };
}

module.exports = { buildContent, normaliseConfig };
