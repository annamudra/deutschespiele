import { ARTIKEL_WORDS } from '../data/artikel.js';
import { CONTEXT_QUESTIONS } from '../data/context.js';
import { SWIPE_CARDS } from '../data/swipe.js';
import { STIL_SWITCH_ITEMS } from '../data/stil.js';
import { RUNNER_ITEMS } from '../data/turm.js';
import { KASUS_SPRINT_ITEMS } from '../data/kasus.js';
import { SURGEON_CASES } from '../data/chirurg.js';
import { PREFIX_LAB_ITEMS } from '../data/prefix.js';
import { getLocalDateKey } from './sprachkraft.js';

export const STAGE_SIZE = 3;
export const STAGE_TYPES = [
  'artikel',
  'context',
  'swipe',
  'stil',
  'turm',
  'kasus',
  'chirurg',
  'prefix',
];

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedNumber) {
  let a = seedNumber >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const KASUS_ALL_ENDINGS = ['e', 'en', 'er', 'es', 'em', ''];

function buildKasusOptions(answer, rng) {
  const distractors = seededShuffle(
    KASUS_ALL_ENDINGS.filter((e) => e !== answer),
    rng
  ).slice(0, 3);
  return seededShuffle([answer, ...distractors], rng);
}

/**
 * Генерує набір «Мікс дня» з 3 механік (9 завдань).
 * За замовчуванням детермінований для комбінації (dateKey, level); при `bonus: true` — випадковий.
 */
export function buildDailyMixDeck(level, { dateKey = getLocalDateKey(), bonus = false } = {}) {
  const rng = bonus
    ? () => Math.random()
    : createRng(hashSeed(`deutscharena-mix:${dateKey}:${level}`));

  const chosenStages = seededShuffle(STAGE_TYPES, rng).slice(0, 3);
  const deck = [];

  for (const stage of chosenStages) {
    if (stage === 'artikel') {
      const pool = seededShuffle(ARTIKEL_WORDS[level] || ARTIKEL_WORDS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((w, i) => {
        deck.push({
          id: `mix-art-${level}-${w.word}-${i}`,
          type: 'artikel',
          gameId: 'artikel',
          data: w,
        });
      });
    } else if (stage === 'context') {
      const pool = seededShuffle(CONTEXT_QUESTIONS[level] || CONTEXT_QUESTIONS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((q, i) => {
        deck.push({
          id: `mix-ctx-${level}-${i}-${q.answer}`,
          type: 'context',
          gameId: 'duel',
          data: { ...q, shuffledOptions: seededShuffle(q.options, rng) },
        });
      });
    } else if (stage === 'swipe') {
      const pool = seededShuffle(SWIPE_CARDS[level] || SWIPE_CARDS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((c, i) => {
        deck.push({
          id: `mix-swp-${level}-${i}-${c.text.slice(0, 14)}`,
          type: 'swipe',
          gameId: 'swipe',
          data: c,
        });
      });
    } else if (stage === 'stil') {
      const pool = seededShuffle(STIL_SWITCH_ITEMS[level] || STIL_SWITCH_ITEMS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((s, i) => {
        deck.push({
          id: `mix-stl-${level}-${i}-${s.id}`,
          type: 'stil',
          gameId: 'stil',
          data: { ...s, shuffledOptions: seededShuffle(s.options, rng) },
        });
      });
    } else if (stage === 'turm') {
      const pool = seededShuffle(RUNNER_ITEMS[level] || RUNNER_ITEMS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((r, i) => {
        deck.push({
          id: `mix-trm-${level}-${i}-${r.target}`,
          type: 'turm',
          gameId: 'turm',
          data: { ...r, shuffledOptions: seededShuffle([r.target, ...r.decoys.slice(0, 2)], rng) },
        });
      });
    } else if (stage === 'kasus') {
      const pool = seededShuffle(KASUS_SPRINT_ITEMS[level] || KASUS_SPRINT_ITEMS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((k, i) => {
        const answer = k.answers[0];
        deck.push({
          id: `mix-kas-${level}-${i}-${k.id}`,
          type: 'kasus',
          gameId: 'kasus',
          data: {
            ...k,
            targetAnswer: answer,
            shuffledOptions: buildKasusOptions(answer, rng),
          },
        });
      });
    } else if (stage === 'chirurg') {
      const pool = seededShuffle(SURGEON_CASES[level] || SURGEON_CASES.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((c, i) => {
        deck.push({
          id: `mix-chg-${level}-${i}-${c.tokens[c.errorIdx]}`,
          type: 'chirurg',
          gameId: 'chirurg',
          data: { ...c, shuffledOptions: seededShuffle(c.fixes, rng) },
        });
      });
    } else if (stage === 'prefix') {
      const pool = seededShuffle(PREFIX_LAB_ITEMS[level] || PREFIX_LAB_ITEMS.B1, rng).slice(0, STAGE_SIZE);
      pool.forEach((p, i) => {
        deck.push({
          id: `mix-pfx-${level}-${i}-${p.fullWord}`,
          type: 'prefix',
          gameId: 'prefix',
          data: { ...p, shuffledOptions: seededShuffle(p.prefixes, rng) },
        });
      });
    }
  }

  return deck;
}
