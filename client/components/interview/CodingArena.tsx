"use client";

import React, { useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Send, Layout, Terminal, Moon, Sun, Sparkles, Loader2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toaster } from '@/lib/toaster';
import AIChatModal from './AIChatModal';
import { executeCode, DSAQuestion } from '@/lib/dsa-service';

type Language = 'javascript' | 'python' | 'cpp';

const LANGUAGES: Array<[Language, string, string]> = [['javascript', 'JavaScript', 'js'], ['python', 'Python', 'py'], ['cpp', 'C++', 'cpp']];

const describe = (result: any) => {
  const tests = (result.results || []).map((r: any, i: number) =>
    [`${r.passed ? '✓ Passed' : '✗ Failed'}  Test ${i + 1}`, `  Input:    ${r.input}`, `  Expected: ${r.expected}`, r.error ? `  Error:    ${r.error}` : `  Returned: ${r.actual}`, r.stdout && `  Printed:  ${r.stdout}`].filter(Boolean).join('\n'));
  const allSame = result.error && (result.results || []).every((r: any) => r.error === result.error);
  const head = result.compilerOutput || (allSame ? result.error : '') || (!tests.length && (result.error || result.output)) || '';
  return [head, allSame ? '' : tests.join('\n\n')].filter(Boolean).join('\n\n') || 'No output.';
};

/** Practice problems. Every question stays open, so you can move between them without losing code. */
export default function CodingArena({ problems, onExit }: { problems: DSAQuestion[]; onExit?: () => void }) {
  const [current, setCurrent] = useState(0);
  const [solved, setSolved] = useState<Record<number, boolean>>({});
  const [isDarkMode, setIsDarkMode] = useState(false);
  const count = Object.values(solved).filter(Boolean).length;
  return (
    <div className="flex flex-col lg:h-full">
      {count === problems.length && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 bg-emerald-100 px-4 py-3 text-sm text-emerald-950 sm:px-6">
          You solved {problems.length === 1 ? 'the problem' : `all ${problems.length} problems`}.
          {onExit && <Button type="button" onClick={onExit} className="h-9 rounded-xl bg-emerald-800 text-xs text-white hover:bg-emerald-900">Choose another track</Button>}
        </div>
      )}
      {problems.map((problem, i) => (
        <div key={i} hidden={i !== current} className="lg:min-h-0 lg:flex-1">
          <Question problem={problem} index={i} visible={i === current} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode}
            onSolved={(value) => setSolved((s) => ({ ...s, [i]: value }))}
            nav={problems.length > 1 && (
              <nav aria-label="Questions" className="mb-4 flex gap-2">
                {problems.map((_, k) => (
                  <button key={k} type="button" aria-current={k === current} onClick={() => setCurrent(k)} className={`flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${k === current ? 'border-orange-600 text-orange-700' : isDarkMode ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
                    Question {k + 1}{solved[k] && <CheckCircle2 size={14} className="text-emerald-600" aria-label="solved" />}
                  </button>
                ))}
              </nav>
            )} />
        </div>
      ))}
    </div>
  );
}

interface QuestionProps {
  problem: DSAQuestion;
  index: number;
  visible: boolean;
  nav: React.ReactNode;
  isDarkMode: boolean;
  setIsDarkMode: (value: boolean) => void;
  onSolved: (value: boolean) => void;
}

function Question({ problem, index, visible, nav, isDarkMode, setIsDarkMode, onSolved }: QuestionProps) {
  const starter = (l: Language): string => problem.boilerplates?.[l] || '';
  const [language, setLanguage] = useState<Language>('javascript');
  // Each language keeps its own code, so switching never loses work.
  const [codes, setCodes] = useState<Partial<Record<Language, string>>>({});
  const code = codes[language] ?? starter(language);
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [showAssistant, setShowAssistant] = useState(false);
  const latest = useRef('');
  latest.current = `${language}\n${code}`;

  const switchLanguage = (next: Language) => { setLanguage(next); setOutput(''); };

  const judge = async (kind: 'run' | 'submit') => {
    if (busy) return;
    const judged = latest.current;
    setBusy(kind); setOutput('Running your code against the test cases...');
    const result = await executeCode(code, language, problem);
    setBusy(null);
    if (latest.current !== judged) return setOutput('You changed the code while it was running. Run it again to see the result.');
    setOutput(describe(result));
    if (kind !== 'submit') return;
    const passed = result.results.filter((t) => t.passed).length, total = result.results.length;
    if (result.engine !== 'piston') {
      return void toaster.create({ title: 'Not judged', description: result.error || 'The code runner is unavailable, so this submission was not counted.', type: 'error' });
    }
    if (result.success) onSolved(true); // a later failed attempt does not take this away
    toaster.create(result.success
      ? { title: 'Solved', description: `All ${total} tests pass.`, type: 'success' }
      : { title: 'Not solved yet', description: total ? `${passed} of ${total} tests pass.` : 'Your code did not run. See the output.', type: 'error' });
  };

  const line = isDarkMode ? 'border-slate-800' : 'border-slate-200';
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const box = `rounded-xl border p-4 font-mono text-xs ${line} ${isDarkMode ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-800'}`;
  const subtle = `h-10 rounded-xl px-4 text-xs font-medium ${isDarkMode ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white' : 'border-slate-200 text-slate-800 hover:bg-slate-50'}`;

  return (
    <div className={`flex flex-col font-sans lg:h-full lg:flex-row ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-white text-slate-900'}`}>
      <section aria-label="Problem" className={`border-b p-5 sm:p-8 lg:w-2/5 lg:overflow-y-auto lg:border-b-0 lg:border-r xl:w-1/3 ${line} ${isDarkMode ? 'bg-slate-900' : 'bg-white'}`}>
        {nav}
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
            <Button type="button" onClick={() => judge('run')} disabled={busy !== null} variant="outline" className={subtle}>
              {busy === 'run' ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Play size={14} className="mr-2" />} Run code
            </Button>
            <Button type="button" onClick={() => judge('submit')} disabled={busy !== null} className="h-10 rounded-xl bg-emerald-700 px-5 text-xs font-medium text-white hover:bg-emerald-800">
              {busy === 'submit' ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Send size={14} className="mr-2" />} Submit
            </Button>
          </div>
        </div>

        <div className={`h-[380px] border-b lg:h-auto lg:min-h-0 lg:flex-1 ${line}`}>
          <Editor
            height="100%"
            path={`practice-${index}.${LANGUAGES.find(([id]) => id === language)![2]}`}
            language={language}
            theme={isDarkMode ? 'vs-dark' : 'light'}
            value={code}
            onChange={(value) => setCodes((c) => ({ ...c, [language]: value || '' }))}
            options={{ minimap: { enabled: false }, fontSize: 14, lineHeight: 24, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 16, bottom: 16 }, fontFamily: "'Geist Mono', 'Fira Code', monospace", renderLineHighlight: 'none' }}
          />
        </div>

        <div className={`flex flex-col lg:h-1/3 lg:min-h-[150px] ${isDarkMode ? 'bg-slate-950' : 'bg-slate-50'}`}>
          <h3 className={`flex items-center gap-2 border-b px-4 py-2.5 text-xs font-semibold sm:px-6 ${line} ${muted}`}><Terminal size={13} className="text-orange-500" /> Output</h3>
          <pre aria-live="polite" tabIndex={0} className={`min-h-[120px] flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed [overflow-wrap:anywhere] sm:px-6 lg:min-h-0 ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>{output || 'Run your code to see the results here.'}</pre>
        </div>
      </section>

      <AIChatModal isOpen={showAssistant && visible} onClose={() => setShowAssistant(false)} currentCode={code} language={language} problem={problem} />
    </div>
  );
}
