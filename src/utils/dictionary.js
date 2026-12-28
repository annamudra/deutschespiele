import { safeGetItem, safeSetItem } from './storage.js';

export const DICTIONARY_STORAGE_KEY = 'da_dictionary';
export const VALID_ARTICLES = ['', 'der', 'die', 'das'];

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `w_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeWordKey(word, article = '') {
  const cleanWord = String(word || '').trim().toLowerCase();
  const cleanArticle = VALID_ARTICLES.includes(article) ? article : '';
  return `${cleanArticle}:${cleanWord}`;
}

export function loadDictionary() {
  try {
    const raw = safeGetItem(DICTIONARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.word === 'string' && item.word.trim().length > 0);
  } catch {
    return [];
  }
}

export function saveDictionary(list) {
  safeSetItem(DICTIONARY_STORAGE_KEY, JSON.stringify(Array.isArray(list) ? list : []));
}

export function addWord(list, entry) {
  const safeList = Array.isArray(list) ? list : [];
  const word = String(entry?.word || '').trim();
  if (!word) {
    return { list: safeList, status: 'invalid', item: null };
  }

  const article = VALID_ARTICLES.includes(entry?.article) ? entry.article : '';
  const translation = String(entry?.translation || '').trim();
  const example = String(entry?.example || '').trim();
  const level = String(entry?.level || 'B1').toUpperCase();
  const key = normalizeWordKey(word, article);

  const existingIndex = safeList.findIndex(
    (item) => normalizeWordKey(item.word, item.article) === key
  );

  if (existingIndex !== -1) {
    const existing = safeList[existingIndex];
    const updated = {
      ...existing,
      word,
      article,
      translation: translation || existing.translation,
      example: example || existing.example,
      level: level || existing.level,
      updatedAt: Date.now(),
    };
    const nextList = [
      updated,
      ...safeList.filter((_, idx) => idx !== existingIndex),
    ];
    return { list: nextList, status: 'updated', item: updated };
  }

  const newItem = {
    id: createId(),
    word,
    article,
    translation,
    example,
    level,
    createdAt: Date.now(),
  };

  return { list: [newItem, ...safeList], status: 'added', item: newItem };
}

export function updateWord(list, id, patch) {
  const safeList = Array.isArray(list) ? list : [];
  return safeList.map((item) => {
    if (item.id !== id) return item;
    const nextWord = patch?.word !== undefined ? String(patch.word).trim() : item.word;
    if (!nextWord) return item;
    const nextArticle =
      patch?.article !== undefined && VALID_ARTICLES.includes(patch.article)
        ? patch.article
        : item.article;
    return {
      ...item,
      word: nextWord,
      article: nextArticle,
      translation:
        patch?.translation !== undefined ? String(patch.translation).trim() : item.translation,
      example: patch?.example !== undefined ? String(patch.example).trim() : item.example,
      level: patch?.level !== undefined ? String(patch.level).toUpperCase() : item.level,
      updatedAt: Date.now(),
    };
  });
}

export function removeWord(list, id) {
  const safeList = Array.isArray(list) ? list : [];
  return safeList.filter((item) => item.id !== id);
}

export function clearDictionary(list, targetLevel = null) {
  const safeList = Array.isArray(list) ? list : [];
  if (!targetLevel || targetLevel === 'ALL') return [];
  return safeList.filter((item) => item.level !== targetLevel);
}

export function filterDictionary(list, { query = '', level = 'ALL' } = {}) {
  const safeList = Array.isArray(list) ? list : [];
  const q = String(query || '').trim().toLowerCase();

  return safeList.filter((item) => {
    if (level && level !== 'ALL' && item.level !== level) return false;
    if (!q) return true;
    const haystack = [item.article, item.word, item.translation, item.example]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}
