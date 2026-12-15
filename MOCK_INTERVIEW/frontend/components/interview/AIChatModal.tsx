"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Copy, Eye, Send, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toaster } from '@/components/ui/toaster';
import { getPlayerId } from '@/lib/room-session';

interface Message { role: 'user' | 'assistant'; content: string }

interface AIChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCode: string;
  language: string;
  problem: any;
  roomId: string;
}

/** Splits a reply into text and fenced code, dropping stray markdown markers from the text. */
const parts = (content: string) => content.split(/(```[\s\S]*?```)/g).filter((p) => p.trim()).map((p) => {
  const code = /^```[\w+#-]*\n?([\s\S]*?)```$/.exec(p.trim());
  return code ? { code: code[1].trimEnd() } : { text: p.replace(/\*\*|__|^#+\s*/gm, '').trim() };
});

export default function AIChatModal({ isOpen, onClose, currentCode, language, problem, roomId }: AIChatModalProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmReveal, setConfirmReveal] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [messages, loading]);
  useEffect(() => {
    if (!isOpen) return;
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const ask = async (mode: 'hint' | 'reveal', question: string) => {
    if (loading) return;
    const history: Message[] = [...messages, { role: 'user', content: question }];
    setMessages(history); setInput(''); setError(''); setConfirmReveal(false); setLoading(true);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000'}/api/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, messages: history, code: currentCode, language, problem: { title: problem?.title, description: problem?.description }, roomId, playerId: getPlayerId(roomId) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The assistant is unavailable right now.');
      setMessages([...history, { role: 'assistant', content: data.reply }]);
    } catch (err: any) {
      // Put the question back so it can be sent again.
      setMessages(messages); if (mode === 'hint') setInput(question);
      setError(err.message === 'Failed to fetch' ? 'Could not reach the assistant. Check your connection.' : err.message);
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Hints" className="relative flex h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-semibold"><Sparkles className="h-5 w-5 text-orange-600" /> Hints</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><X size={18} /></button>
        </header>

        <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto p-5 text-sm leading-relaxed" aria-live="polite">
          {messages.length === 0 && <p className="text-slate-600">Ask about the problem or your code. Each answer costs 1 point out of 10 on this question.</p>}
          {messages.map((m, i) => (
            <div key={i} className={`max-w-[92%] space-y-3 rounded-2xl px-4 py-3 ${m.role === 'user' ? 'ml-auto w-fit bg-slate-900 text-white' : 'bg-slate-100'}`}>
              {parts(m.content).map((p, k) => p.code !== undefined ? (
                <div key={k} className="relative">
                  <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 pr-12 font-mono text-xs text-slate-100">{p.code}</pre>
                  <button aria-label="Copy code" onClick={() => navigator.clipboard.writeText(p.code!).then(() => toaster.create({ title: 'Copied', type: 'success' }), () => {})} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-slate-300 hover:bg-slate-700"><Copy size={14} /></button>
                </div>
              ) : <p key={k} className="whitespace-pre-wrap">{p.text}</p>)}
            </div>
          ))}
          {loading && <p className="text-slate-500">Thinking...</p>}
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{error}</p>}
        </div>

        <footer className="space-y-3 border-t border-slate-200 p-4">
          {confirmReveal ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
              Seeing the solution costs 5 points out of 10.
              <span className="flex gap-2">
                <Button variant="outline" onClick={() => setConfirmReveal(false)} className="h-9 rounded-xl border-amber-700 bg-transparent text-xs text-amber-950 hover:bg-amber-200">Cancel</Button>
                <Button onClick={() => ask('reveal', 'Show me the full solution.')} className="h-9 rounded-xl bg-amber-900 text-xs text-white hover:bg-amber-950">Show solution</Button>
              </span>
            </div>
          ) : <button onClick={() => setConfirmReveal(true)} disabled={loading} className="flex min-h-9 items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"><Eye size={14} /> Show the solution</button>}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (input.trim()) ask('hint', input.trim()); }}>
            <input ref={field} value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} aria-label="Your question" placeholder="What should I think about first?" className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-orange-600 focus:outline-none" />
            <Button type="submit" disabled={loading || !input.trim()} aria-label="Send" className="h-12 w-12 rounded-xl bg-orange-600 p-0 text-white hover:bg-orange-700"><Send size={17} /></Button>
          </form>
        </footer>
      </div>
    </div>
  );
}
