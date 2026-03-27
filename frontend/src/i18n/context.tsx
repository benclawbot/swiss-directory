import type { ReactNode } from 'react';
import { createContext, useContext, useState, useEffect } from 'react';
import de from '../locales/de.json';
import fr from '../locales/fr.json';
import it from '../locales/it.json';

export type Lang = 'de' | 'fr' | 'it';

const translations = { de, fr, it };

interface I18nContextType {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextType | null>(null);

function getNestedValue(obj: Record<string, unknown>, path: string): string {
  const keys = path.split('.');
  let result: unknown = obj;
  for (const key of keys) {
    if (result && typeof result === 'object' && key in result) {
      result = (result as Record<string, unknown>)[key];
    } else {
      return path;
    }
  }
  return typeof result === 'string' ? result : path;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const stored = localStorage.getItem('lang') as Lang;
    if (stored && ['de', 'fr', 'it'].includes(stored)) return stored;
    return 'de';
  });

  useEffect(() => {
    localStorage.setItem('lang', lang);
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.setAttribute('lang', lang);
  }, [lang]);

  const setLang = (newLang: Lang) => setLangState(newLang);

  const t = (key: string): string => {
    const dict = translations[lang] as unknown as Record<string, unknown>;
    return getNestedValue(dict as Record<string, unknown>, key);
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
