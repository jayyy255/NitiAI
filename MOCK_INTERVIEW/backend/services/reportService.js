// Written feedback for one participant, based only on what the server recorded.
const { completeText } = require('./llmText');
const { firstJson } = require('./problemService');
const youtube = require('./youtubeService');

const ROUND = { technical: 'Technical viva', behavioral: 'Behavioural', cultural: 'Culture fit' };

function facts({ player, score }) {
    const lines = [];
    score.coding.forEach((q, i) => lines.push(q.points === null
        ? `Coding question ${i + 1} "${q.title}": not attempted.`
        : `Coding question ${i + 1} "${q.title}": ${q.passed} of ${q.total} tests passed, ${Math.max(1, Math.round(q.seconds / 60))} min, ${q.hints} hints${q.revealed ? ', solution revealed' : ''}, ${q.points}/10.\nTheir ${q.language} code:\n${q.code.slice(0, 2500)}`));
    score.voice.forEach((v) => {
        if (!v.answered) return lines.push(`${ROUND[v.round]} round: not attempted.`);
        lines.push(`${ROUND[v.round]} round: ${v.answered} answer(s)${v.points === null ? ', not scored' : `, ${v.points}/10`}.`);
        player.answers.filter((a) => a.round === v.round).slice(0, 4).forEach((a) => lines.push(`Q: ${a.question}\nA: ${a.text.slice(0, 600)}`));
    });
    return lines.join('\n');
}

const text = (v, n = 600) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const list = (v, n, map) => (Array.isArray(v) ? v : []).map(map).filter(Boolean).slice(0, n);

async function buildReport(found) {
    if (found.score.percentage === null) return null; // nothing was attempted, so there is nothing to judge
    const report = await completeText({
        system: 'You are an honest, encouraging interview coach. Judge only what is in the record. Never invent facts, scores or rounds, and do not comment on rounds marked "not attempted" beyond noting them.',
        json: true,
        messages: [{
            role: 'user',
            content: `Interview record:\n${facts(found)}\n\nWrite feedback as JSON:
{"overallAssessment":"2-3 sentences","strengths":[{"area":"...","description":"...","evidence":"quote or fact from the record"}],"weaknesses":[{"area":"...","description":"...","impact":"..."}],"topicsToLearn":[{"topic":"short searchable topic","priority":"High|Medium|Low","reason":"..."}],"nextSteps":["..."]}
Up to 3 strengths, 3 weaknesses, 3 topics and 4 next steps. Leave a list empty if the record does not support it.`,
        }],
        accept: (t) => { const j = firstJson(t); return j && text(j.overallAssessment) ? j : false; },
    });
    const topics = list(report.topicsToLearn, 3, (t) => t && text(t.topic, 80) && { topic: text(t.topic, 80), priority: ['High', 'Medium', 'Low'].includes(t.priority) ? t.priority : 'Medium', reason: text(t.reason) });
    await Promise.all(topics.map(async (t) => {
        try { t.recommendedVideos = (await youtube.searchVideos(`${t.topic} tutorial`) || []).slice(0, 2); } catch { t.recommendedVideos = []; }
    }));
    return {
        overallAssessment: text(report.overallAssessment, 1200),
        strengths: list(report.strengths, 3, (s) => s && text(s.area) && { area: text(s.area, 80), description: text(s.description), evidence: text(s.evidence) }),
        weaknesses: list(report.weaknesses, 3, (s) => s && text(s.area) && { area: text(s.area, 80), description: text(s.description), impact: text(s.impact) }),
        topicsToLearn: topics,
        nextSteps: list(report.nextSteps, 4, (s) => text(s, 300)),
    };
}

module.exports = { buildReport };
