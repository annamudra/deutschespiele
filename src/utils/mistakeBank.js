import { safeGetItem, safeSetItem } from './storage.js';

const STORAGE_KEY = 'da_mistakes';
export const MASTERY_STREAK = 2;
const MAX_MISTAKES = 120;

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.answer) return null;
  return {
    id: String(raw.id),
    gameId: String(raw.gameId || 'unknown'),
    level: ['B1', 'B2', 'C1'].includes(raw.level) ? raw.level : 'B1',
    prompt: String(raw.prompt || ''),
    promptDe: String(raw.promptDe || raw.prompt || ''),
    answer: String(raw.answer),
    speakText: String(raw.speakText || raw.answer),
    rule: String(raw.rule || ''),
    ruleDe: String(raw.ruleDe || raw.rule || ''),
    wrongCount: Math.max(1, Number(raw.wrongCount) || 1),
    streak: Math.max(0, Number(raw.streak) || 0),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

/**
 * Завантажує список активних помилок із localStorage.
 */
export function loadMistakes() {
  try {
    const raw = safeGetItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeEntry).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Зберігає список помилок у localStorage.
 */
export function saveMistakes(list) {
  safeSetItem(STORAGE_KEY, JSON.stringify(list));
}

/**
 * Додає або оновлює помилку в книзі помилок (скидає серію повторень і збільшує лічильник).
 */
export function addMistake(list, rawEntry, now = Date.now()) {
  const normalized = normalizeEntry({ ...rawEntry, updatedAt: now });
  if (!normalized) return list;

  const existingIdx = list.findIndex((item) => item.id === normalized.id);
  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    const updated = {
      ...existing,
      ...normalized,
      wrongCount: existing.wrongCount + 1,
      streak: 0,
      updatedAt: now,
    };
    return [updated, ...list.filter((_, i) => i !== existingIdx)].slice(0, MAX_MISTAKES);
  }

  return [{ ...normalized, wrongCount: 1, streak: 0, updatedAt: now }, ...list].slice(
    0,
    MAX_MISTAKES
  );
}

/**
 * Фіксує результат повторення помилки.
 * Після MASTERY_STREAK (2) правильних повторень поспіль елемент вважається засвоєним і видаляється з черги.
 */
export function reviewMistake(list, id, remembered, now = Date.now()) {
  const idx = list.findIndex((item) => item.id === id);
  if (idx < 0) return { list, mastered: false };

  const cur = list[idx];
  if (remembered) {
    const nextStreak = cur.streak + 1;
    if (nextStreak >= MASTERY_STREAK) {
      return {
        list: list.filter((item) => item.id !== id),
        mastered: true,
      };
    }
    const updated = { ...cur, streak: nextStreak, updatedAt: now };
    return {
      list: [...list.filter((_, i) => i !== idx), updated],
      mastered: false,
    };
  }

  const updated = {
    ...cur,
    streak: 0,
    wrongCount: cur.wrongCount + 1,
    updatedAt: now,
  };
  return {
    list: [...list.filter((_, i) => i !== idx), updated],
    mastered: false,
  };
}

/**
 * Видаляє конкретний запис із книги помилок.
 */
export function removeMistake(list, id) {
  return list.filter((item) => item.id !== id);
}

/**
 * Очищає помилки для обраного рівня або повністю.
 */
export function clearMistakes(list, level = null) {
  if (!level) return [];
  return list.filter((item) => item.level !== level);
}

/**
 * Повертає активні помилки для рівня (або всі, якщо level === 'ALL'),
 * відсортовані за пріоритетом: менша серія повторень і більше помилок — вище.
 */
export function getMistakesForScope(list, level = 'ALL') {
  const filtered = level === 'ALL' ? list : list.filter((item) => item.level === level);
  return [...filtered].sort((a, b) => {
    if (a.streak !== b.streak) return a.streak - b.streak;
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    return a.updatedAt - b.updatedAt;
  });
}
