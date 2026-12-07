'use client';

import React, { useCallback, useEffect, useSyncExternalStore } from 'react';
import clsx from 'clsx';
import { arabicTranslations } from '@/lib/translations';

export type Language = 'en' | 'ar';

interface LanguageContextType {
  lang: Language;
  toggleLang: () => void;
  setLang: (lang: Language) => void;
  t: (en: string, ar?: string) => string;
}

const LANG_STORAGE_KEY = 'ectron-lang';
const langListeners = new Set<() => void>();

function subscribeLang(listener: () => void) {
  langListeners.add(listener);
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', listener);
  }
  return () => {
    langListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', listener);
    }
  };
}

function getClientLangSnapshot(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ar') {
      return saved;
    }
  } catch {}
  return 'en';
}

function getServerLangSnapshot(): Language {
  return 'en';
}

function setLangStore(newLang: Language) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, newLang);
    document.documentElement.lang = newLang;
  } catch {}
  langListeners.forEach((listener) => listener());
}

function translate(lang: Language, en: string, ar?: string): string {
  if (lang === 'ar') {
    const trimmed = typeof en === 'string' ? en.trim() : en;
    const dictVal = arabicTranslations[en] ?? arabicTranslations[trimmed];

    // 1. إذا كانت القيمة في القاموس مترجمة ومختلفة عن الإنجليزية
    if (dictVal !== undefined && dictVal.trim() !== '' && dictVal !== en && dictVal !== trimmed) {
      return dictVal;
    }

    // 2. إذا توفرت ترجمة عربية ممررة محلياً
    if (ar && ar.trim() !== '') {
      return ar;
    }

    // 3. إذا كانت القيمة في القاموس حتى لو مطابقة للإنجليزية
    if (dictVal !== undefined && dictVal.trim() !== '') {
      return dictVal;
    }
  }
  return en;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribeLang, getClientLangSnapshot, getServerLangSnapshot);

  useEffect(() => {
    try {
      document.documentElement.lang = lang;
    } catch {}
  }, [lang]);

  return <>{children}</>;
}

export function useLanguage(): LanguageContextType {
  const lang = useSyncExternalStore(subscribeLang, getClientLangSnapshot, getServerLangSnapshot);

  const toggleLang = useCallback(() => {
    const next = getClientLangSnapshot() === 'en' ? 'ar' : 'en';
    setLangStore(next);
  }, []);

  const t = useCallback(
    (en: string, ar?: string) => translate(lang, en, ar),
    [lang]
  );

  return { lang, toggleLang, setLang: setLangStore, t };
}

export function LanguageToggleSwitch() {
  const { lang, toggleLang } = useLanguage();
  const isArabic = lang === 'ar';

  return (
    <button
      type="button"
      onClick={toggleLang}
      role="switch"
      aria-checked={isArabic}
      title={isArabic ? 'Switch to English' : 'التبديل إلى العربية (Switch to Arabic)'}
      className={clsx(
        "relative inline-flex items-center h-9 w-[76px] rounded-full p-1 transition-all duration-300 cursor-pointer border shadow-inner select-none",
        isArabic
          ? "bg-gradient-to-r from-[#173B63] to-[#0F766E] border-[#14B8A6]/40 shadow-[0_2px_10px_rgba(20,184,166,0.25)]"
          : "bg-zinc-900 border-zinc-700 hover:border-zinc-600"
      )}
    >
      {/* Background Labels */}
      <span className="flex items-center justify-between w-full px-2 pointer-events-none text-[11px] font-bold">
        <span
          className={clsx(
            "transition-all duration-300",
            !isArabic ? "text-white opacity-90" : "text-zinc-500 opacity-50"
          )}
        >
          EN
        </span>
        <span
          className={clsx(
            "transition-all duration-300",
            isArabic ? "text-white opacity-90" : "text-zinc-500 opacity-50"
          )}
        >
          عربي
        </span>
      </span>

      {/* Sliding Knob */}
      <span
        className={clsx(
          "absolute top-1 left-1 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-300 shadow-md text-xs font-bold",
          isArabic
            ? "translate-x-[40px] bg-white text-[#0F766E]"
            : "translate-x-0 bg-gradient-to-tr from-[#1b497f] to-[#00a99d] text-white"
        )}
      >
        {isArabic ? 'ع' : 'EN'}
      </span>
    </button>
  );
}
