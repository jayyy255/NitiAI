"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, PlayCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { generateEvaluationPDF } from '@/lib/pdf-generator';
import { getPlayerId, RoomState } from '@/lib/room-session';

const API = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';
const ROUND: Record<string, string> = { technical: 'Technical viva', behavioral: 'Behavioural', cultural: 'Culture fit' };
const LANG: Record<string, string> = { javascript: 'JavaScript', python: 'Python', cpp: 'C++' };

/** A participant's own results. Every number comes from the server's record of this interview. */
export default function ResultsView({ roomId, room, meId }: { roomId: string; room: RoomState; meId: string }) {
  const [data, setData] = useState<any>(null);
  const [report, setReport] = useState<any>(undefined); // undefined: loading, null: nothing to judge
  const [error, setError] = useState('');
  const [reportError, setReportError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const headers = { 'x-player-id': getPlayerId(roomId) };
    const get = async (path: string, method: string) => {
      const res = await fetch(`${API}/api/rooms/${roomId}/${path}`, { method, headers });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not reach the server.');
      return body;
    };
    setError(''); setReportError(''); setReport(undefined);
    get('results', 'GET').then((d) => { if (live) setData(d); }, (e) => { if (live) setError(e.message); });
    get('report', 'POST').then((d) => { if (live) setReport(d.report); }, (e) => { if (live) { setReport(null); setReportError(e.message); } });
    return () => { live = false; };
  }, [roomId, attempt]);

  if (error) return <div className="m-auto space-y-4 p-8 text-center"><p className="text-sm text-slate-700">{error}</p><Button onClick={() => setAttempt((n) => n + 1)} className="rounded-xl bg-orange-600 text-white hover:bg-orange-700">Try again</Button></div>;
  if (!data) return <p className="m-auto p-8 text-sm text-slate-600">Loading your results...</p>;

  const { score } = data;
  const people = [...room.participants].sort((a, b) => Number(b.stage === 'results') - Number(a.stage === 'results') || b.points - a.points || (a.finishedAt || 0) - (b.finishedAt || 0));
  const stillGoing = people.filter((p) => p.stage !== 'results').length;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-12 px-5 py-10 font-sans text-slate-900 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Your results, {data.name}</h1>
          <p className="mt-2 max-w-xl text-sm text-slate-600">
            {score.percentage === null ? 'You did not attempt any part of this interview, so there is no score.' : 'Coding is scored by test cases passed, minus hints. Spoken answers are scored for clarity, relevance, grammar and logic. Parts you skipped count as zero.'}
          </p>
        </div>
        {score.percentage !== null && <p className="text-right"><span className="text-6xl font-semibold tabular-nums tracking-tight text-orange-700">{score.percentage}%</span><span className="block text-sm text-slate-600">{score.points} of {score.max} points</span></p>}
      </header>

      <section>
        <h2 className="mb-3 text-lg font-semibold">By part</h2>
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {score.coding.map((q: any, i: number) => (
            <li key={i} className="py-4">
              <div className="flex items-baseline justify-between gap-4"><h3 className="font-medium">{q.title}</h3><span className="shrink-0 font-semibold tabular-nums">{q.points === null ? 'Not attempted' : `${q.points} / 10`}</span></div>
              {q.points !== null && <p className="mt-1 text-sm text-slate-600">{q.passed} of {q.total} tests passed in {LANG[q.language]}, {Math.max(1, Math.round(q.seconds / 60))} min{q.hints > 0 && `, ${q.hints} ${q.hints === 1 ? 'hint' : 'hints'}`}{q.revealed && ', solution shown'}</p>}
              {q.code && <details className="mt-2 text-sm"><summary className="cursor-pointer py-1 text-slate-700 underline underline-offset-4">Your code</summary><pre className="mt-2 max-h-80 overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100">{q.code}</pre></details>}
            </li>
          ))}
          {score.voice.map((v: any) => (
            <li key={v.round} className="py-4">
              <div className="flex items-baseline justify-between gap-4"><h3 className="font-medium">{ROUND[v.round] || v.round}</h3><span className="shrink-0 font-semibold tabular-nums">{!v.answered ? 'Not attempted' : v.points === null ? 'Not scored' : `${v.points} / 10`}</span></div>
              {v.answered > 0 && <p className="mt-1 text-sm text-slate-600">{v.answered} {v.answered === 1 ? 'answer' : 'answers'}</p>}
            </li>
          ))}
        </ul>
      </section>

      {people.length > 1 && (
        <section>
          <h2 className="text-lg font-semibold">Leaderboard</h2>
          {stillGoing > 0 && <p className="mt-1 text-sm text-slate-600">{stillGoing} {stillGoing === 1 ? 'person is' : 'people are'} still working. This updates live.</p>}
          <ol className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {people.map((p, i) => (
              <li key={p.id} className={`grid grid-cols-[2rem_1fr_auto] items-center gap-3 py-3 ${p.id === meId ? 'font-semibold' : ''}`}>
                <span className="tabular-nums text-slate-500">{p.stage === 'results' ? i + 1 : ''}</span>
                <span className="min-w-0 truncate">{p.name}{p.id === meId && ' (you)'}</span>
                <span className="tabular-nums">{p.stage === 'results' ? `${p.points} pts` : <span className="text-sm font-normal text-slate-600">{p.connected ? (p.stage === 'voice' ? 'Voice round' : 'Coding') : 'Disconnected'}</span>}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {score.percentage !== null && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Written feedback</h2>
          {report === undefined && <p className="text-sm text-slate-600">Writing feedback on your answers. This can take up to a minute.</p>}
          {reportError && <div className="flex flex-wrap items-center gap-4 text-sm text-slate-700"><p>{reportError}</p><Button variant="outline" onClick={() => setAttempt((n) => n + 1)} className="h-10 rounded-xl border-slate-300 text-xs">Try again</Button></div>}
          {report && (
            <div className="space-y-8 text-sm leading-relaxed text-slate-700">
              <p className="max-w-3xl text-base">{report.overallAssessment}</p>
              <div className="grid gap-8 md:grid-cols-2">
                {[['What went well', report.strengths, 'evidence'], ['What to work on', report.weaknesses, 'impact']].map(([title, items, extra]: any) => items.length > 0 && (
                  <div key={title}><h3 className="mb-2 font-semibold text-slate-900">{title}</h3><ul className="space-y-4">{items.map((s: any) => <li key={s.area}><span className="font-medium text-slate-900">{s.area}.</span> {s.description} {s[extra] && <span className="text-slate-500">{s[extra]}</span>}</li>)}</ul></div>
                ))}
              </div>
              {report.topicsToLearn.length > 0 && (
                <div><h3 className="mb-2 font-semibold text-slate-900">Topics to study</h3>
                  <ul className="space-y-4">{report.topicsToLearn.map((t: any) => (
                    <li key={t.topic}><span className="font-medium text-slate-900">{t.topic}.</span> {t.reason}
                      {(t.recommendedVideos || []).map((v: any) => <a key={v.link} href={v.link} target="_blank" rel="noreferrer" className="mt-1 flex min-h-8 items-center gap-2 text-orange-800 underline underline-offset-4"><PlayCircle className="h-4 w-4 shrink-0" />{v.title}</a>)}
                    </li>))}</ul>
                </div>
              )}
              {report.nextSteps.length > 0 && <div><h3 className="mb-2 font-semibold text-slate-900">Next steps</h3><ol className="list-decimal space-y-2 pl-5">{report.nextSteps.map((s: string) => <li key={s}>{s}</li>)}</ol></div>}
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-8">
        {report && <Button onClick={() => generateEvaluationPDF(data.name, score.percentage, { detailedEvaluation: { recommendedCourses: [], ...report }, finalScore: score.points, maxPossibleScore: score.max, dsaTotalScore: score.coding.reduce((n: number, q: any) => n + (q.points || 0), 0), voiceTotalScore: score.voice.reduce((n: number, v: any) => n + (v.points || 0), 0) })} className="h-11 rounded-xl bg-orange-600 px-5 text-sm text-white hover:bg-orange-700"><ArrowDown className="mr-2 h-4 w-4" /> Download PDF</Button>}
        <Button asChild variant="outline" className="h-11 rounded-xl border-slate-300 px-5 text-sm"><Link href="/"><RotateCcw className="mr-2 h-4 w-4" /> New interview</Link></Button>
      </div>
    </div>
  );
}
