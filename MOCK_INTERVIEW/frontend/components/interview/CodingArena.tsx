"use client";

import React, { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Send, Layout, Terminal, Moon, Sun, Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toaster } from '@/components/ui/toaster';
import AIChatModal from './AIChatModal';
import { evaluateCode } from '@/lib/ai-generator';
import type { Draft, Language } from '@/lib/room-session';

const LANGUAGES: Array<[Language, string, string]> = [['javascript', 'JavaScript', 'js'], ['python', 'Python', 'py'], ['cpp', 'C++', 'cpp']];

interface CodingArenaProps {
  roomId: string;
  problem: any;
  questionIndex: number;
  questionCount: number;
  draft?: Draft;
  timeRemaining: number | null;
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;
  onDraft: (language: Language, code: string) => void;
  /** Resolves with the server's verdict; `accepted` means this question is done. */
  onSubmit: (language: Language, code: string, final: boolean) => Promise<any>;
}

const describe = (result: any) => {
  const tests = (result.results || []).map((r: any, i: number) =>
    [`${r.passed ? '✓ Passed' : '✗ Failed'}  Test ${i + 1}`, `  Input:    ${r.input}`, `  Expected: ${r.expected}`, r.error ? `  Error:    ${r.error}` : `  Returned: ${r.actual}`, r.stdout && `  Printed:  ${r.stdout}`].filter(Boolean).join('\n'));
  const allSame = result.error && (result.results || []).every((r: any) => r.error === result.error);
  const head = result.compilerOutput || (allSame ? result.error : '') || (!tests.length && (result.error || result.output)) || '';
  return [head, allSame ? '' : tests.join('\n\n')].filter(Boolean).join('\n\n') || 'No output.';
};

/** One coding question. The parent remounts it (by key) for the next question. */
export default function CodingArena({ roomId, problem, questionIndex, questionCount, draft, timeRemaining, isDarkMode, setIsDarkMode, onDraft, onSubmit }: CodingArenaProps) {
  const starter = (l: Language): string => problem.boilerplates?.[l] || '';
  const [language, setLanguage] = useState<Language>(draft?.language || 'javascript');
  // Each language keeps its own code, so switching never loses work.
  const [codes, setCodes] = useState<Partial<Record<Language, string>>>({ javascript: draft?.javascript, python: draft?.python, cpp: draft?.cpp });
  const code = codes[language] ?? starter(language);
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [confirming, setConfirming] = useState<{ passed: number; total: number } | null>(null);
  const [showAssistant, setShowAssistant] = useState(false);
  const latest = useRef({ language, code });
  latest.current = { language, code };

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const edit = (value: string) => {
    setCodes((c) => ({ ...c, [language]: value }));
    setConfirming(null); // the previous verdict was for different code
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => onDraft(language, value), 800);
  };
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const switchLanguage = (next: Language) => {
    setLanguage(next); setOutput(''); setConfirming(null);
    onDraft(next, codes[next] ?? starter(next));
  };

  const run = async () => {
    if (busy) return;
    setBusy('run'); setOutput('Running your code against the test cases...');
    const result = await evaluateCode({ code, language, testCases: problem.testCases || [], problemTitle: problem.title, functionName: problem.functionName, anyOrder: problem.anyOrder });
    setOutput(describe(result)); setBusy(null);
  };

  const submit = async (final: boolean) => {
    if (busy) return;
    const sent = latest.current;
    setBusy('submit'); setOutput('Checking your solution...');
    const res = await onSubmit(sent.language, sent.code, final);
    setBusy(null);
    if (!res.ok) {
      setOutput(res.error);
      toaster.create({ title: 'Not submitted', description: res.error, type: 'error' });
    } else if (res.accepted) {
      toaster.create({ title: 'Solution submitted', type: 'success' });
    } else {
      setOutput(describe(res.result));
      const tests = res.result.results || [];
      setConfirming({ passed: tests.filter((t: any) => t.passed).length, total: tests.length });
    }
  };

  // When the clock runs out, hand in whatever was written. The server then closes the round.
  const timedOut = useRef(false);
  useEffect(() => {
    if (timeRemaining === 0 && !timedOut.current && !busy) { timedOut.current = true; if (code.trim() !== starter(language).trim()) submit(true); }
  });

  const line = isDarkMode ? 'border-slate-800' : 'border-slate-200';
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const box = `rounded-xl border p-4 font-mono text-xs ${line} ${isDarkMode ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-800'}`;
  const subtle = `h-10 rounded-xl px-4 text-xs font-medium ${isDarkMode ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white' : 'border-slate-200 text-slate-800 hover:bg-slate-50'}`;

  return (
    <div className={`flex flex-col font-sans lg:h-[calc(100dvh-115px)] lg:min-h-[480px] lg:flex-row ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-white text-slate-900'}`}>
      <section aria-label="Problem" className={`border-b p-5 sm:p-8 lg:w-2/5 lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-1/3 ${line} ${isDarkMode ? 'bg-slate-900' : 'bg-white'}`}>
        {questionCount > 1 && <p className={`mb-2 text-xs ${muted}`}>Question {questionIndex + 1} of {questionCount}</p>}
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 className="flex items-start gap-2.5 text-lg font-semibold tracking-tight"><Layout className="mt-1 h-5 w-5 shrink-0 text-orange-500" />{problem.title}</h2>
          <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${line}`}>{problem.difficulty}</span>
        </div>
        <div className="space-y-5 text-sm leading-relaxed">
          <p className="whitespace-pre-line">{problem.description}</p>
          {problem.source === 'library' && <p className={`text-xs ${muted}`}>From our problem library, because a new problem could not be generated in time.</p>}
          <div className="space-y-2">
            <h3 className={`text-xs font-semibold ${muted}`}>Test cases</h3>
            {(problem.testCases || []).map((tc: any, i: number) => (
              <dl key={i} className={`${box} grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 break-words`}>
                <dt className={muted}>In</dt><dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{tc.input}</dd>
                <dt className={muted}>Out</dt><dd className={`min-w-0 [overflow-wrap:anywhere] font-semibold ${isDarkMode ? 'text-orange-400' : 'text-orange-700'}`}>{tc.output}</dd>
              </dl>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="Your solution" className="flex min-w-0 flex-1 flex-col">
        <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 sm:px-6 ${line} ${isDarkMode ? 'bg-slate-900' : 'bg-white'}`}>
          <div className="flex items-center gap-2">
            <select aria-label="Language" value={language} onChange={(e) => switchLanguage(e.target.value as Language)} disabled={busy !== null} className={`h-10 cursor-pointer rounded-xl border px-3 text-xs font-semibold ${line} ${isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}`}>
              {LANGUAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <button type="button" onClick={() => setIsDarkMode(!isDarkMode)} aria-label={isDarkMode ? 'Use light editor' : 'Use dark editor'} className={`grid h-10 w-10 place-items-center rounded-xl ${muted} ${isDarkMode ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
              {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <Button type="button" onClick={() => setShowAssistant(true)} variant="outline" className={subtle}><Sparkles size={14} className="mr-1.5 text-orange-500" /> Hints</Button>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" onClick={run} disabled={busy !== null} variant="outline" className={subtle}>
              {busy === 'run' ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Play size={14} className="mr-2" />} Run code
            </Button>
            <Button type="button" onClick={() => submit(false)} disabled={busy !== null} className="h-10 rounded-xl bg-emerald-700 px-5 text-xs font-medium text-white hover:bg-emerald-800">
              {busy === 'submit' ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Send size={14} className="mr-2" />} Submit
            </Button>
          </div>
        </div>

        {confirming && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 bg-amber-100 px-4 py-3 text-sm text-amber-950 sm:px-6">
            <span>{confirming.passed} of {confirming.total} tests pass. You can keep working, or submit this for partial credit. You can&apos;t come back to it afterwards.</span>
            <span className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirming(null)} className="h-9 rounded-xl border-amber-700 bg-transparent text-xs text-amber-950 hover:bg-amber-200">Keep working</Button>
              <Button type="button" onClick={() => submit(true)} disabled={busy !== null} className="h-9 rounded-xl bg-amber-900 text-xs text-white hover:bg-amber-950">Submit anyway</Button>
            </span>
          </div>
        )}

        <div className={`h-[380px] border-b lg:h-auto lg:min-h-0 lg:flex-1 ${line}`}>
          <Editor
            height="100%"
            path={`question-${questionIndex}.${LANGUAGES.find(([id]) => id === language)![2]}`}
            language={language}
            theme={isDarkMode ? 'vs-dark' : 'light'}
            value={code}
            onChange={(value) => edit(value || '')}
            options={{ minimap: { enabled: false }, fontSize: 14, lineHeight: 24, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 16, bottom: 16 }, fontFamily: "'Geist Mono', 'Fira Code', monospace", renderLineHighlight: 'none' }}
          />
        </div>

        <div className={`flex flex-col lg:h-1/3 lg:min-h-[150px] ${isDarkMode ? 'bg-slate-950' : 'bg-slate-50'}`}>
          <h3 className={`flex items-center gap-2 border-b px-4 py-2.5 text-xs font-semibold sm:px-6 ${line} ${muted}`}><Terminal size={13} className="text-orange-500" /> Output</h3>
          <pre aria-live="polite" tabIndex={0} className={`min-h-[120px] flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed [overflow-wrap:anywhere] sm:px-6 lg:min-h-0 ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>{output || 'Run your code to see the results here.'}</pre>
        </div>
      </section>

      <AIChatModal isOpen={showAssistant} onClose={() => setShowAssistant(false)} currentCode={code} language={language} problem={problem} roomId={roomId} />
    </div>
  );
}
