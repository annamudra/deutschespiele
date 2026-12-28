import { safeGetItem, safeSetItem } from './storage.js';

const STORAGE_KEY = 'da_sprachkraft';
const LEGACY_XP_KEY = 'da_xp';
const VALID_LEVELS = ['B1', 'B2', 'C1'];

export const DAILY_GOAL_DEFAULT = 25;
export const DAILY_GOAL_OPTIONS = [15, 25, 50];

export const SPRACHKRAFT_RANKS = [
  {
    id: 'einstieg',
    min: 0,
    accent: '#38bdf8',
    title: { uk: 'Старт', de: 'Einstieg' },
  },
  {
    id: 'flow',
    min: 150,
    accent: '#34d399',
    title: { uk: 'Потік', de: 'Flow' },
  },
  {
    id: 'fokus',
    min: 450,
    accent: '#a855f7',
    title: { uk: 'Фокус', de: 'Fokus' },
  },
  {
    id: 'sprachkraft',
    min: 1000,
    accent: '#fbbf24',
    title: { uk: 'Sprachkraft', de: 'Sprachkraft' },
  },
  {
    id: 'meister',
    min: 2200,
    accent: '#fb7185',
    title: { uk: 'Майстер', de: 'Meister' },
  },
];

/**
 * Повертає локальну календарну дату у форматі YYYY-MM-DD.
 */
export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Повертає попередню календарну дату для ключа YYYY-MM-DD.
 */
export function getYesterdayDateKey(dateKey) {
  const [y, m, d] = String(dateKey || getLocalDateKey())
    .split('-')
    .map(Number);
  if (!y || !m || !d) return getLocalDateKey(new Date(Date.now() - 86400000));
  return getLocalDateKey(new Date(y, m - 1, d - 1));
}

function normalizeByLevel(rawByLevel) {
  const result = {};
  for (const lvl of VALID_LEVELS) {
    const entry = rawByLevel?.[lvl];
    result[lvl] = {
      correct: Number(entry?.correct) || 0,
      attempts: Number(entry?.attempts) || 0,
    };
  }
  return result;
}

function normalizeGameEntry(entry) {
  return {
    correct: Number(entry?.correct) || 0,
    attempts: Number(entry?.attempts) || 0,
    bestScore: Number(entry?.bestScore) || 0,
    rounds: Number(entry?.rounds) || 0,
  };
}

function normalizeByGame(rawByGame) {
  const result = {};
  if (!rawByGame || typeof rawByGame !== 'object') return result;
  for (const [gameId, entry] of Object.entries(rawByGame)) {
    if (!entry || typeof entry !== 'object') continue;
    result[gameId] = normalizeGameEntry(entry);
  }
  return result;
}

function normalizeByGameByLevel(raw) {
  const result = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [gameId, levelsObj] of Object.entries(raw)) {
    if (!levelsObj || typeof levelsObj !== 'object') continue;
    result[gameId] = {};
    for (const lvl of VALID_LEVELS) {
      if (levelsObj[lvl] && typeof levelsObj[lvl] === 'object') {
        result[gameId][lvl] = normalizeGameEntry(levelsObj[lvl]);
      }
    }
  }
  return result;
}

function normalizeDaily(rawDaily) {
  const goal = Math.max(5, Number(rawDaily?.goal) || DAILY_GOAL_DEFAULT);
  const completedMixKeys = Array.isArray(rawDaily?.completedMixKeys)
    ? [...new Set(rawDaily.completedMixKeys.filter((k) => typeof k === 'string'))].slice(-30)
    : [];
  return {
    date: typeof rawDaily?.date === 'string' ? rawDaily.date : null,
    todayCorrect: Math.max(0, Number(rawDaily?.todayCorrect) || 0),
    todayRounds: Math.max(0, Number(rawDaily?.todayRounds) || 0),
    goal,
    streak: Math.max(0, Number(rawDaily?.streak) || 0),
    bestStreak: Math.max(0, Number(rawDaily?.bestStreak) || 0),
    lastActiveDate: typeof rawDaily?.lastActiveDate === 'string' ? rawDaily.lastActiveDate : null,
    completedMixKeys,
  };
}

/**
 * Повертає чистий початковий стан Sprachkraft.
 */
export function createEmptySprachkraft() {
  return {
    power: 0,
    correct: 0,
    attempts: 0,
    bestCombo: 0,
    byLevel: normalizeByLevel(),
    byGame: {},
    byGameByLevel: {},
    daily: normalizeDaily(),
  };
}

export const EMPTY_SPRACHKRAFT = createEmptySprachkraft();

/**
 * Завантажує стан Sprachkraft з localStorage із міграцією старого формату.
 */
export function loadSprachkraft() {
  try {
    const raw = safeGetItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        power: Number(parsed.power) || 0,
        correct: Number(parsed.correct) || 0,
        attempts: Number(parsed.attempts) || 0,
        bestCombo: Number(parsed.bestCombo) || 0,
        byLevel: normalizeByLevel(parsed.byLevel),
        byGame: normalizeByGame(parsed.byGame),
        byGameByLevel: normalizeByGameByLevel(parsed.byGameByLevel),
        daily: normalizeDaily(parsed.daily),
      };
    }

    const legacyXp = Number(safeGetItem(LEGACY_XP_KEY) || 0);
    if (legacyXp > 0) {
      const estimatedAttempts = Math.max(1, Math.round(legacyXp / 25));
      return {
        ...createEmptySprachkraft(),
        power: legacyXp,
        correct: estimatedAttempts,
        attempts: estimatedAttempts,
      };
    }
  } catch {
    // Ігноруємо пошкоджений JSON у localStorage
  }
  return createEmptySprachkraft();
}

/**
 * Зберігає стан Sprachkraft у localStorage.
 */
export function saveSprachkraft(stats) {
  safeSetItem(STORAGE_KEY, JSON.stringify(stats));
}

function advanceDailyOnActivity(rawDaily, { todayKey, addCorrect = 0, addRounds = 0, markActive = false }) {
  const cur = normalizeDaily(rawDaily);
  const isSameDay = cur.date === todayKey;
  let todayCorrect = isSameDay ? cur.todayCorrect : 0;
  let todayRounds = isSameDay ? cur.todayRounds : 0;

  todayCorrect += addCorrect;
  todayRounds += addRounds;

  let { streak, bestStreak, lastActiveDate } = cur;
  if (markActive) {
    if (lastActiveDate !== todayKey) {
      const yesterday = getYesterdayDateKey(todayKey);
      streak = lastActiveDate === yesterday ? streak + 1 : 1;
      bestStreak = Math.max(bestStreak, streak);
      lastActiveDate = todayKey;
    }
  }

  return {
    ...cur,
    date: todayKey,
    todayCorrect,
    todayRounds,
    streak,
    bestStreak,
    lastActiveDate,
  };
}

/**
 * Змінює денну ціль користувача (наприклад, 15 / 25 / 50).
 */
export function setDailyGoal(prev, goal) {
  const normalizedGoal = Math.max(5, Math.min(200, Math.round(Number(goal) || DAILY_GOAL_DEFAULT)));
  return {
    ...prev,
    daily: {
      ...normalizeDaily(prev?.daily),
      goal: normalizedGoal,
    },
  };
}

/**
 * Позначає сьогоднішній «Мікс дня» виконаним для обраного рівня.
 */
export function markDailyMixCompleted(prev, level, todayKey = getLocalDateKey()) {
  const curDaily = normalizeDaily(prev?.daily);
  const key = `${todayKey}:${level}`;
  const keys = curDaily.completedMixKeys.includes(key)
    ? curDaily.completedMixKeys
    : [...curDaily.completedMixKeys, key].slice(-30);
  return {
    ...prev,
    daily: {
      ...curDaily,
      completedMixKeys: keys,
    },
  };
}

/**
 * Перевіряє, чи виконано сьогоднішній «Мікс дня» для обраного рівня.
 */
export function isDailyMixCompletedToday(stats, level, todayKey = getLocalDateKey()) {
  const curDaily = normalizeDaily(stats?.daily);
  return curDaily.completedMixKeys.includes(`${todayKey}:${level}`);
}

/**
 * Оновлює статистику після відповіді в грі.
 * Прапорець `countAttempt: false` дозволяє нарахувати бонусні бали без викривлення точності.
 */
export function applyAttempt(
  prev,
  { correct, points = 0, combo = 0, level, gameId, countAttempt = true, todayKey = getLocalDateKey() }
) {
  const prevByLevel = normalizeByLevel(prev.byLevel);
  const prevByGame = normalizeByGame(prev.byGame);
  const prevByGameByLevel = normalizeByGameByLevel(prev.byGameByLevel);

  if (countAttempt && level && prevByLevel[level]) {
    prevByLevel[level] = {
      correct: prevByLevel[level].correct + (correct ? 1 : 0),
      attempts: prevByLevel[level].attempts + 1,
    };
  }

  if (countAttempt && gameId) {
    const cur = prevByGame[gameId] || normalizeGameEntry();
    prevByGame[gameId] = {
      ...cur,
      correct: cur.correct + (correct ? 1 : 0),
      attempts: cur.attempts + 1,
    };

    if (level && VALID_LEVELS.includes(level)) {
      const gameLevels = { ...(prevByGameByLevel[gameId] || {}) };
      const curLvl = gameLevels[level] || normalizeGameEntry();
      gameLevels[level] = {
        ...curLvl,
        correct: curLvl.correct + (correct ? 1 : 0),
        attempts: curLvl.attempts + 1,
      };
      prevByGameByLevel[gameId] = gameLevels;
    }
  }

  const nextDaily = countAttempt
    ? advanceDailyOnActivity(prev.daily, {
        todayKey,
        addCorrect: correct ? 1 : 0,
        markActive: true,
      })
    : normalizeDaily(prev.daily);

  return {
    power: prev.power + (correct ? Math.max(0, points) : 0),
    correct: prev.correct + (countAttempt && correct ? 1 : 0),
    attempts: prev.attempts + (countAttempt ? 1 : 0),
    bestCombo: Math.max(prev.bestCombo, combo || 0),
    byLevel: prevByLevel,
    byGame: prevByGame,
    byGameByLevel: prevByGameByLevel,
    daily: nextDaily,
  };
}

/**
 * Фіксує завершений раунд гри та оновлює особистий рекорд (загальний і для обраного рівня).
 */
export function recordGameRound(prev, { gameId, level, score = 0, todayKey = getLocalDateKey() }) {
  if (!gameId) return prev;
  const roundedScore = Math.max(0, Math.round(score));
  const prevByGame = normalizeByGame(prev.byGame);
  const prevByGameByLevel = normalizeByGameByLevel(prev.byGameByLevel);

  const cur = prevByGame[gameId] || normalizeGameEntry();
  prevByGame[gameId] = {
    ...cur,
    bestScore: Math.max(cur.bestScore, roundedScore),
    rounds: cur.rounds + 1,
  };

  if (level && VALID_LEVELS.includes(level)) {
    const gameLevels = { ...(prevByGameByLevel[gameId] || {}) };
    const curLvl = gameLevels[level] || normalizeGameEntry();
    gameLevels[level] = {
      ...curLvl,
      bestScore: Math.max(curLvl.bestScore, roundedScore),
      rounds: curLvl.rounds + 1,
    };
    prevByGameByLevel[gameId] = gameLevels;
  }

  const nextDaily = advanceDailyOnActivity(prev.daily, {
    todayKey,
    addRounds: 1,
    markActive: true,
  });

  return {
    ...prev,
    byGame: prevByGame,
    byGameByLevel: prevByGameByLevel,
    daily: nextDaily,
  };
}

/**
 * Повертає статистику для конкретної гри (за рівнем, якщо передано `level`, або сумарно).
 */
export function getGameStats(stats, gameId, level = null) {
  const entry = level ? stats?.byGameByLevel?.[gameId]?.[level] : stats?.byGame?.[gameId];
  if (!entry || (entry.attempts === 0 && entry.bestScore === 0 && entry.rounds === 0)) {
    return null;
  }
  const accuracy =
    entry.attempts > 0 ? Math.round((entry.correct / entry.attempts) * 100) : null;
  return {
    accuracy,
    bestScore: entry.bestScore || 0,
    rounds: entry.rounds || 0,
    attempts: entry.attempts || 0,
  };
}

/**
 * Підбирає 1 рекомендовану гру на обраному рівні:
 * спершу шукає гру з найнижчою точністю (< 85%, мін. 3 спроби), інакше — ще не зіграну гру.
 */
export function getRecommendedGame(stats, gameIds, level) {
  if (!Array.isArray(gameIds) || gameIds.length === 0) return null;

  let weakest = null;
  let firstUnplayed = null;

  for (const id of gameIds) {
    const gStats = getGameStats(stats, id, level);
    if (!gStats) {
      if (!firstUnplayed) firstUnplayed = id;
      continue;
    }
    if (gStats.attempts >= 3 && gStats.accuracy !== null && gStats.accuracy < 85) {
      if (!weakest || gStats.accuracy < weakest.accuracy) {
        weakest = { gameId: id, reason: 'weak', accuracy: gStats.accuracy };
      }
    }
  }

  if (weakest) return weakest;
  if (firstUnplayed) return { gameId: firstUnplayed, reason: 'new', accuracy: null };

  // Якщо всі зіграні з високою точністю — беремо найнижчу точність із усіх
  let fallback = null;
  for (const id of gameIds) {
    const gStats = getGameStats(stats, id, level);
    if (gStats && gStats.accuracy !== null) {
      if (!fallback || gStats.accuracy < fallback.accuracy) {
        fallback = { gameId: id, reason: 'weak', accuracy: gStats.accuracy };
      }
    }
  }
  return fallback;
}

/**
 * Повертає метадані денної цілі та активної серії днів.
 */
export function getDailyMeta(stats, todayKey = getLocalDateKey()) {
  const daily = normalizeDaily(stats?.daily);
  const isToday = daily.date === todayKey;
  const todayCorrect = isToday ? daily.todayCorrect : 0;
  const todayRounds = isToday ? daily.todayRounds : 0;
  const yesterday = getYesterdayDateKey(todayKey);
  const practicedToday = daily.lastActiveDate === todayKey;
  const activeStreak =
    daily.lastActiveDate === todayKey || daily.lastActiveDate === yesterday ? daily.streak : 0;
  const goal = daily.goal || DAILY_GOAL_DEFAULT;
  const goalPct = Math.min(100, Math.round((todayCorrect / goal) * 100));

  return {
    todayCorrect,
    todayRounds,
    goal,
    goalPct,
    goalReached: todayCorrect >= goal,
    streak: activeStreak,
    bestStreak: daily.bestStreak,
    practicedToday,
    completedMixKeys: daily.completedMixKeys,
  };
}

/**
 * Повертає поточний ранг, точність (%) та прогрес до наступного рангу.
 */
export function getSprachkraftMeta(stats, todayKey = getLocalDateKey()) {
  const accuracy =
    stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : null;

  let rankIndex = 0;
  for (let i = 0; i < SPRACHKRAFT_RANKS.length; i++) {
    if (stats.power >= SPRACHKRAFT_RANKS[i].min) {
      rankIndex = i;
    }
  }

  const rank = SPRACHKRAFT_RANKS[rankIndex];
  const nextRank = SPRACHKRAFT_RANKS[rankIndex + 1] || null;

  let progressPct = 100;
  if (nextRank) {
    const span = nextRank.min - rank.min;
    const done = Math.max(0, stats.power - rank.min);
    progressPct = Math.min(100, Math.round((done / span) * 100));
  }

  const byLevel = normalizeByLevel(stats.byLevel);
  const levelAccuracy = {};
  for (const lvl of VALID_LEVELS) {
    const { correct, attempts } = byLevel[lvl];
    levelAccuracy[lvl] = {
      accuracy: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
      correct,
      attempts,
    };
  }

  return {
    accuracy,
    rank,
    nextRank,
    progressPct,
    levelAccuracy,
    daily: getDailyMeta(stats, todayKey),
  };
}
