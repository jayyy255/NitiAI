"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Loader2 } from 'lucide-react';

export interface LanguageContextType {
  currentLanguage: string;
  changeLanguage: (langCode: string) => void;
  translateText: (text: string) => Promise<string>;
  isPageTranslating: boolean;
}

const LanguageContext = createContext<LanguageContextType>({
  currentLanguage: 'en',
  changeLanguage: () => {},
  translateText: async (t) => t,
  isPageTranslating: false,
});

export const SUPPORTED_SITE_LANGUAGES = [
  { code: 'en', label: 'English (Default)' },
  { code: 'hi-IN', label: 'Hindi (हिंदी)' },
  { code: 'mr-IN', label: 'Marathi (मराठी)' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)' },
  { code: 'te-IN', label: 'Telugu (తెలుగు)' },
  { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'gu-IN', label: 'Gujarati (ગુજરાતી)' },
  { code: 'bn-IN', label: 'Bengali (বাংলা)' },
  { code: 'pa-IN', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'ml-IN', label: 'Malayalam (മലയാളം)' },
  { code: 'od-IN', label: 'Odia (ଓଡ଼ିଆ)' },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5555';
const BATCH = 25;
const PARALLEL = 4;
const SKIP = 'script,style,noscript,code,pre,svg,textarea,select,[contenteditable="true"],[translate="no"],.notranslate,.monaco-editor';

// Translations live in memory only: page text can contain personal details, so it is not stored.
const cache = new Map<string, string>(); // "language\ntext" -> translation
const keyOf = (lang: string, text: string) => `${lang}\n${text}`;
// What each text node said before it was translated, so English can be put back.
const translated = new WeakMap<Text, { original: string; shown: string }>();

async function fetchBatch(lang: string, texts: string[]) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}/api/sarvam/translate-batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ texts, targetLanguage: lang }),
  });
  if (!res.ok) throw new Error(`translate-batch ${res.status}`);
  const { translations } = await res.json();
  if (!Array.isArray(translations) || translations.length !== texts.length) throw new Error('translate-batch: unexpected answer');
  texts.forEach((text, i) => cache.set(keyOf(lang, text), translations[i] || text));
}

function textNodes(): Text[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement && !node.parentElement.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
  });
  const found: Text[] = [];
  while (walker.nextNode()) found.push(walker.currentNode as Text);
  return found;
}

/** The English text of a node, also when a translation is showing. New text from React counts as English. */
function englishOf(node: Text) {
  const known = translated.get(node);
  const now = node.nodeValue || '';
  return known && known.shown === now ? known.original : now;
}

function restoreEnglish() {
  for (const node of textNodes()) {
    const original = englishOf(node);
    translated.delete(node);
    if (node.nodeValue !== original) node.nodeValue = original;
  }
}

/** Show every translation already known; returns the English texts still missing. */
function applyKnown(lang: string): string[] {
  const missing = new Set<string>();
  for (const node of textNodes()) {
    const original = englishOf(node);
    const text = original.trim();
    if (text.length < 2 || text.length > 500 || !/[a-zA-Z]{2}/.test(text)) continue;
    const result = cache.get(keyOf(lang, text));
    if (result === undefined) { missing.add(text); continue; }
    const shown = original.replace(text, () => result);
    if (node.nodeValue !== shown) node.nodeValue = shown;
    translated.set(node, { original, shown });
  }
  return [...missing];
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [currentLanguage, setCurrentLanguage] = useState('en');
  const [isPageTranslating, setIsPageTranslating] = useState(false);
  const [failed, setFailed] = useState(false);
  const wasTranslated = useRef(false);
  const pathname = usePathname();

  useEffect(() => {
    const saved = localStorage.getItem('site_language');
    const code = saved === 'or-IN' ? 'od-IN' : saved; // the old code for Odia
    if (code && SUPPORTED_SITE_LANGUAGES.some((l) => l.code === code)) setCurrentLanguage(code);
  }, []);

  useEffect(() => {
    const lang = currentLanguage;
    document.documentElement.lang = lang.split('-')[0];
    setFailed(false);
    if (lang === 'en') {
      setIsPageTranslating(false);
      if (wasTranslated.current) restoreEnglish();
      wasTranslated.current = false;
      return;
    }
    wasTranslated.current = true;

    let active = true;
    let running = false;
    let again = false;
    const given = new Set<string>(); // asked for and not received; not asked again on this page

    const run = async () => {
      if (running) { again = true; return; }
      running = true;
      do {
        again = false;
        const missing = applyKnown(lang).filter((t) => !given.has(t));
        if (!missing.length) break;
        setIsPageTranslating(true);
        const batches: string[][] = [];
        for (let i = 0; i < missing.length; i += BATCH) batches.push(missing.slice(i, i + BATCH));
        const worker = async () => {
          for (let batch = batches.shift(); batch && active; batch = batches.shift()) {
            try {
              await fetchBatch(lang, batch);
              if (active) applyKnown(lang);
            } catch {
              batch.forEach((t) => given.add(t));
              if (active) setFailed(true);
            }
          }
        };
        await Promise.all(Array.from({ length: PARALLEL }, worker));
      } while (active && again);
      running = false;
      if (active) setIsPageTranslating(false);
    };

    // The page keeps changing after it loads, so translate whatever appears later as well.
    let timer = window.setTimeout(run, 150);
    const observer = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 250);
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });

    return () => {
      active = false;
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [currentLanguage, pathname]);

  const changeLanguage = useCallback((langCode: string) => {
    localStorage.setItem('site_language', langCode);
    setCurrentLanguage(langCode);

    const token = localStorage.getItem('token');
    if (!token) return;
    fetch(`${API_URL}/api/users/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ native_language: langCode }),
    }).catch(() => {}); // the choice is already kept in this browser
  }, []);

  const translateText = useCallback(async (text: string) => {
    if (!text || currentLanguage === 'en') return text;
    try {
      if (!cache.has(keyOf(currentLanguage, text))) await fetchBatch(currentLanguage, [text]);
      return cache.get(keyOf(currentLanguage, text)) || text;
    } catch {
      return text;
    }
  }, [currentLanguage]);

  return (
    <LanguageContext.Provider value={{ currentLanguage, changeLanguage, translateText, isPageTranslating }}>
      {children}
      {(isPageTranslating || failed) && (
        <div role="status" translate="no" className="pointer-events-none fixed bottom-4 left-4 z-[100] flex items-center gap-2 rounded-full border border-[#e8e1da] bg-white px-4 py-2 text-xs font-semibold text-[#252321] shadow-md">
          {isPageTranslating && <Loader2 className="size-3.5 animate-spin text-[#ef4a18]" />}
          {isPageTranslating ? 'Translating this page…' : 'Some text could not be translated.'}
        </div>
      )}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
