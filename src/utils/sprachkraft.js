const STORAGE_KEY = 'da_sprachkraft';
const LEGACY_XP_KEY = 'da_xp';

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

const EMPTY_LEVEL_STATS = {
  B1: { correct: 0, attempts: 0 },
  B2: { correct: 0, attempts: 0 },
  C1: { correct: 0, attempts: 0 },
};

export const EMPTY_SPRACHKRAFT = {
  power: 0,
  correct: 0,
  attempts: 0,
  bestCombo: 0,
  byLevel: {
    B1: { ...EMPTY_LEVEL_STATS.B1 },
    B2: { ...EMPTY_LEVEL_STATS.B2 },
    C1: { ...EMPTY_LEVEL_STATS.C1 },
  },
};

function normalizeByLevel(rawByLevel) {
  const result = {};
  for (const lvl of ['B1', 'B2', 'C1']) {
    const entry = rawByLevel?.[lvl];
    result[lvl] = {
      correct: Number(entry?.correct) || 0,
      attempts: Number(entry?.attempts) || 0,
    };
  }
  return result;
}

/**
 * Завантажує стан Sprachkraft з localStorage із міграцією старого da_xp.
 */
export function loadSprachkraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        power: Number(parsed.power) || 0,
        correct: Number(parsed.correct) || 0,
        attempts: Number(parsed.attempts) || 0,
        bestCombo: Number(parsed.bestCombo) || 0,
        byLevel: normalizeByLevel(parsed.byLevel),
      };
    }

    const legacyXp = Number(localStorage.getItem(LEGACY_XP_KEY) || 0);
    if (legacyXp > 0) {
      const estimatedAttempts = Math.max(1, Math.round(legacyXp / 25));
      return {
        power: legacyXp,
        correct: estimatedAttempts,
        attempts: estimatedAttempts,
        bestCombo: 0,
        byLevel: normalizeByLevel(),
      };
    }
  } catch {
    // Ігноруємо пошкоджений JSON у localStorage
  }
  return {
    ...EMPTY_SPRACHKRAFT,
    byLevel: normalizeByLevel(),
  };
}

/**
 * Зберігає стан Sprachkraft у localStorage.
 */
export function saveSprachkraft(stats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ігноруємо помилки квоти сховища
  }
}

/**
 * Оновлює статистику після відповіді в грі.
 */
export function applyAttempt(prev, { correct, points = 0, combo = 0, level }) {
  const prevByLevel = normalizeByLevel(prev.byLevel);
  if (level && prevByLevel[level]) {
    prevByLevel[level] = {
      correct: prevByLevel[level].correct + (correct ? 1 : 0),
      attempts: prevByLevel[level].attempts + 1,
    };
  }

  return {
    power: prev.power + (correct ? Math.max(0, points) : 0),
    correct: prev.correct + (correct ? 1 : 0),
    attempts: prev.attempts + 1,
    bestCombo: Math.max(prev.bestCombo, combo || 0),
    byLevel: prevByLevel,
  };
}

/**
 * Повертає поточний ранг, точність (%) та прогрес до наступного рангу.
 */
export function getSprachkraftMeta(stats) {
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
  for (const lvl of ['B1', 'B2', 'C1']) {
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
  };
}
