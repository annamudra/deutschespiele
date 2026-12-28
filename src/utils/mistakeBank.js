import { safeGetItem, safeSetItem } from './storage.js';

const STORAGE_KEY = 'da_mistakes';
export const MASTERY_STREAK = 3;
const MAX_MISTAKES = 120;

export const SRS_INTERVALS_MS = [
  10 * 60 * 1000, // 10 хвилин після 1-го правильного повторення
  24 * 60 * 60 * 1000, // 1 день після 2-го правильного повторення
  3 * 24 * 60 * 60 * 1000, // 3 дні (резервний інтервал)
];

const SRS_INTERVAL_KEYS = ['interval10m', 'interval1d', 'interval3d'];

export function getSrsIntervalKey(streakAfterReview) {
  const idx = Math.max(0, Math.min(SRS_INTERVAL_KEYS.length - 1, streakAfterReview - 1));
  return SRS_INTERVAL_KEYS[idx];
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id || !raw.answer) return null;
  const updatedAt = Number(raw.updatedAt) || Date.now();
  const nextReviewAt =
    typeof raw.nextReviewAt === 'number' && Number.isFinite(raw.nextReviewAt)
      ? raw.nextReviewAt
      : 0;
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
    updatedAt,
    nextReviewAt,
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
 * Перевіряє, чи настав час повторювати картку.
 */
export function isMistakeDue(item, now = Date.now()) {
  if (!item) return false;
  return (Number(item.nextReviewAt) || 0) <= now;
}

/**
 * Додає або оновлює помилку в книзі помилок (скидає серію повторень, робить одразу доступною до повторення).
 */
export function addMistake(list, rawEntry, now = Date.now()) {
  const normalized = normalizeEntry({ ...rawEntry, updatedAt: now, nextReviewAt: now });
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
      nextReviewAt: now,
    };
    return [updated, ...list.filter((_, i) => i !== existingIdx)].slice(0, MAX_MISTAKES);
  }

  return [
    { ...normalized, wrongCount: 1, streak: 0, updatedAt: now, nextReviewAt: now },
    ...list,
  ].slice(0, MAX_MISTAKES);
}

/**
 * Фіксує результат повторення помилки з реальними часовими інтервалами (SRS).
 * Після MASTERY_STREAK (3) правильних повторень поспіль елемент вважається засвоєним і видаляється з черги.
 */
export function reviewMistake(list, id, remembered, now = Date.now()) {
  const idx = list.findIndex((item) => item.id === id);
  if (idx < 0) return { list, mastered: false, nextIntervalKey: null };

  const cur = list[idx];
  if (remembered) {
    const nextStreak = cur.streak + 1;
    if (nextStreak >= MASTERY_STREAK) {
      return {
        list: list.filter((item) => item.id !== id),
        mastered: true,
        nextIntervalKey: null,
      };
    }
    const intervalMs = SRS_INTERVALS_MS[Math.min(nextStreak - 1, SRS_INTERVALS_MS.length - 1)];
    const updated = {
      ...cur,
      streak: nextStreak,
      updatedAt: now,
      nextReviewAt: now + intervalMs,
    };
    return {
      list: [...list.filter((_, i) => i !== idx), updated],
      mastered: false,
      nextIntervalKey: getSrsIntervalKey(nextStreak),
    };
  }

  const updated = {
    ...cur,
    streak: 0,
    wrongCount: cur.wrongCount + 1,
    updatedAt: now,
    nextReviewAt: now,
  };
  return {
    list: [...list.filter((_, i) => i !== idx), updated],
    mastered: false,
    nextIntervalKey: null,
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
 * Повертає всі активні помилки для рівня (або всі, якщо level === 'ALL'),
 * відсортовані за пріоритетом: прострочені / на часі вище, менша серія та більше помилок — вище.
 */
export function getMistakesForScope(list, level = 'ALL', now = Date.now()) {
  const filtered = level === 'ALL' ? list : list.filter((item) => item.level === level);
  return [...filtered].sort((a, b) => {
    const aDue = isMistakeDue(a, now) ? 0 : 1;
    const bDue = isMistakeDue(b, now) ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    if (a.streak !== b.streak) return a.streak - b.streak;
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    return (Number(a.nextReviewAt) || a.updatedAt) - (Number(b.nextReviewAt) || b.updatedAt);
  });
}

/**
 * Повертає лише картки, які вже настав час повторити (SRS due).
 */
export function getDueMistakesForScope(list, level = 'ALL', now = Date.now()) {
  return getMistakesForScope(list, level, now).filter((item) => isMistakeDue(item, now));
}

/**
 * Повертає найближчий timestamp наступного повторення серед відкладених карток.
 */
export function getNextReviewTime(list, level = 'ALL', now = Date.now()) {
  const scoped = level === 'ALL' ? list : list.filter((item) => item.level === level);
  let earliest = null;
  for (const item of scoped) {
    const ts = Number(item.nextReviewAt) || 0;
    if (ts > now && (earliest === null || ts < earliest)) {
      earliest = ts;
    }
  }
  return earliest;
}
