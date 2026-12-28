import { createEmptySprachkraft, DAILY_GOAL_DEFAULT } from './sprachkraft.js';

const VALID_LEVELS = ['B1', 'B2', 'C1'];
const MAX_MISTAKES = 120;

function mergeGameEntry(a, b) {
  const ca = Number(a?.correct) || 0;
  const cb = Number(b?.correct) || 0;
  const aa = Number(a?.attempts) || 0;
  const ab = Number(b?.attempts) || 0;
  const attempts = Math.max(aa, ab);
  const correct = Math.min(attempts, Math.max(ca, cb));
  return {
    correct,
    attempts,
    bestScore: Math.max(Number(a?.bestScore) || 0, Number(b?.bestScore) || 0),
    rounds: Math.max(Number(a?.rounds) || 0, Number(b?.rounds) || 0),
  };
}

function mergeDaily(a, b) {
  const da = a || {};
  const db = b || {};
  const dateA = typeof da.date === 'string' ? da.date : '';
  const dateB = typeof db.date === 'string' ? db.date : '';

  let date = null;
  let todayCorrect = 0;
  let todayRounds = 0;

  if (dateA && dateB) {
    if (dateA === dateB) {
      date = dateA;
      todayCorrect = Math.max(Number(da.todayCorrect) || 0, Number(db.todayCorrect) || 0);
      todayRounds = Math.max(Number(da.todayRounds) || 0, Number(db.todayRounds) || 0);
    } else if (dateA > dateB) {
      date = dateA;
      todayCorrect = Number(da.todayCorrect) || 0;
      todayRounds = Number(da.todayRounds) || 0;
    } else {
      date = dateB;
      todayCorrect = Number(db.todayCorrect) || 0;
      todayRounds = Number(db.todayRounds) || 0;
    }
  } else if (dateA || dateB) {
    const src = dateA ? da : db;
    date = src.date;
    todayCorrect = Number(src.todayCorrect) || 0;
    todayRounds = Number(src.todayRounds) || 0;
  }

  const lastA = typeof da.lastActiveDate === 'string' ? da.lastActiveDate : '';
  const lastB = typeof db.lastActiveDate === 'string' ? db.lastActiveDate : '';
  let lastActiveDate = null;
  let streak = 0;

  if (lastA && lastB) {
    if (lastA === lastB) {
      lastActiveDate = lastA;
      streak = Math.max(Number(da.streak) || 0, Number(db.streak) || 0);
    } else if (lastA > lastB) {
      lastActiveDate = lastA;
      streak = Number(da.streak) || 0;
    } else {
      lastActiveDate = lastB;
      streak = Number(db.streak) || 0;
    }
  } else if (lastA || lastB) {
    const src = lastA ? da : db;
    lastActiveDate = src.lastActiveDate;
    streak = Number(src.streak) || 0;
  }

  const goalA = Number(da.goal);
  const goalB = Number(db.goal);
  const goal =
    goalA && goalA !== DAILY_GOAL_DEFAULT
      ? goalA
      : goalB && goalB !== DAILY_GOAL_DEFAULT
        ? goalB
        : goalA || goalB || DAILY_GOAL_DEFAULT;

  const mixDates = new Set([
    ...(Array.isArray(da.completedMixKeys) ? da.completedMixKeys : []),
    ...(Array.isArray(db.completedMixKeys) ? db.completedMixKeys : []),
  ]);

  return {
    date,
    todayCorrect,
    todayRounds,
    goal: Math.max(5, goal),
    streak: Math.max(0, streak),
    bestStreak: Math.max(Number(da.bestStreak) || 0, Number(db.bestStreak) || 0, streak),
    lastActiveDate,
    completedMixKeys: [...mixDates].slice(-30),
  };
}

/**
 * Безпечно об’єднує локальний і хмарний прогрес Sprachkraft без втрати рекордів чи серій.
 */
export function mergeSprachkraft(local, remote) {
  const a = local || createEmptySprachkraft();
  const b = remote || createEmptySprachkraft();

  const byLevel = {};
  for (const lvl of VALID_LEVELS) {
    const la = a.byLevel?.[lvl] || {};
    const lb = b.byLevel?.[lvl] || {};
    const attempts = Math.max(Number(la.attempts) || 0, Number(lb.attempts) || 0);
    const correct = Math.min(attempts, Math.max(Number(la.correct) || 0, Number(lb.correct) || 0));
    byLevel[lvl] = { correct, attempts };
  }

  const gameIds = new Set([
    ...Object.keys(a.byGame || {}),
    ...Object.keys(b.byGame || {}),
  ]);
  const byGame = {};
  for (const gid of gameIds) {
    byGame[gid] = mergeGameEntry(a.byGame?.[gid], b.byGame?.[gid]);
  }

  const byLevelGameIds = new Set([
    ...Object.keys(a.byGameByLevel || {}),
    ...Object.keys(b.byGameByLevel || {}),
  ]);
  const byGameByLevel = {};
  for (const gid of byLevelGameIds) {
    byGameByLevel[gid] = {};
    for (const lvl of VALID_LEVELS) {
      const ea = a.byGameByLevel?.[gid]?.[lvl];
      const eb = b.byGameByLevel?.[gid]?.[lvl];
      if (ea || eb) {
        byGameByLevel[gid][lvl] = mergeGameEntry(ea, eb);
      }
    }
  }

  const attempts = Math.max(Number(a.attempts) || 0, Number(b.attempts) || 0);
  const correct = Math.min(attempts, Math.max(Number(a.correct) || 0, Number(b.correct) || 0));

  return {
    power: Math.max(Number(a.power) || 0, Number(b.power) || 0),
    correct,
    attempts,
    bestCombo: Math.max(Number(a.bestCombo) || 0, Number(b.bestCombo) || 0),
    byLevel,
    byGame,
    byGameByLevel,
    daily: mergeDaily(a.daily, b.daily),
  };
}

/**
 * Об’єднує списки помилок із двох пристроїв, зберігаючи найсвіжіший стан кожного запису.
 */
export function mergeMistakes(localList, remoteList) {
  const map = new Map();
  const all = [
    ...(Array.isArray(remoteList) ? remoteList : []),
    ...(Array.isArray(localList) ? localList : []),
  ];

  for (const item of all) {
    if (!item || !item.id || !item.answer) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      continue;
    }
    const prevTime = Number(prev.updatedAt) || 0;
    const nextTime = Number(item.updatedAt) || 0;
    if (nextTime > prevTime) {
      map.set(item.id, {
        ...prev,
        ...item,
        wrongCount: Math.max(Number(prev.wrongCount) || 1, Number(item.wrongCount) || 1),
      });
    } else if (nextTime === prevTime) {
      map.set(item.id, {
        ...prev,
        ...item,
        wrongCount: Math.max(Number(prev.wrongCount) || 1, Number(item.wrongCount) || 1),
        streak: Math.max(Number(prev.streak) || 0, Number(item.streak) || 0),
      });
    }
  }

  return [...map.values()]
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, MAX_MISTAKES);
}

/**
 * Об’єднує обрані ігри без дублів, зберігаючи порядок.
 */
export function mergeFavorites(localFavs, remoteFavs) {
  const result = [];
  const seen = new Set();
  for (const id of [...(Array.isArray(localFavs) ? localFavs : []), ...(Array.isArray(remoteFavs) ? remoteFavs : [])]) {
    if (typeof id === 'string' && id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

const MAX_DICTIONARY_WORDS = 500;

/**
 * Об’єднує власний словник із двох пристроїв без дублів (за артиклем і словом),
 * зберігаючи найсвіжіший запис.
 */
export function mergeDictionary(localList, remoteList) {
  const map = new Map();
  const all = [
    ...(Array.isArray(remoteList) ? remoteList : []),
    ...(Array.isArray(localList) ? localList : []),
  ];

  for (const item of all) {
    if (!item || typeof item.word !== 'string' || !item.word.trim()) continue;
    const key = `${item.article || ''}:${item.word.trim().toLowerCase()}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
      continue;
    }
    const prevTime = Number(prev.updatedAt || prev.createdAt) || 0;
    const nextTime = Number(item.updatedAt || item.createdAt) || 0;
    if (nextTime >= prevTime) {
      map.set(key, {
        ...prev,
        ...item,
        translation: item.translation || prev.translation || '',
        example: item.example || prev.example || '',
      });
    }
  }

  return [...map.values()]
    .sort((a, b) => (Number(b.updatedAt || b.createdAt) || 0) - (Number(a.updatedAt || a.createdAt) || 0))
    .slice(0, MAX_DICTIONARY_WORDS);
}
