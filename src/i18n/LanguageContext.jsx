import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { TRANSLATIONS } from './translations';

const LanguageContext = createContext(null);

function getByPath(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem('da_lang');
    return saved === 'de' || saved === 'uk' ? saved : 'uk';
  });

  useEffect(() => {
    localStorage.setItem('da_lang', lang);
    document.documentElement.lang = lang;
    document.title = TRANSLATIONS[lang].meta.title;
  }, [lang]);

  const t = useCallback(
    (key, vars) => {
      const raw = getByPath(TRANSLATIONS[lang], key) ?? getByPath(TRANSLATIONS.uk, key) ?? key;
      if (!vars || typeof raw !== 'string') return raw;
      return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
    },
    [lang]
  );

  const pick = useCallback(
    (item, field) => {
      if (!item) return '';
      if (lang === 'de') {
        const deVal = item[`${field}De`];
        if (deVal !== undefined) return deVal;
      }
      return item[field];
    },
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, pick }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
