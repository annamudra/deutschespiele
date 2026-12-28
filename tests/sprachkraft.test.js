import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  createEmptySprachkraft,
  applyAttempt,
  recordGameRound,
  setDailyGoal,
  markDailyMixCompleted,
  isDailyMixCompletedToday,
  getRecommendedGame,
  getGameStats,
  getDailyMeta,
  getSprachkraftMeta,
} from '../src/utils/sprachkraft.js';

describe('sprachkraft: статистика по рівнях, денна ціль і стрік', () => {
  it('розділяє статистику гри за рівнями B1 / B2 / C1', () => {
    let state = createEmptySprachkraft();
    state = applyAttempt(state, { correct: true, points: 25, combo: 1, level: 'B1', gameId: 'kasus', todayKey: '2026-12-01' });
    state = applyAttempt(state, { correct: false, points: 0, combo: 0, level: 'B1', gameId: 'kasus', todayKey: '2026-12-01' });
    state = recordGameRound(state, { gameId: 'kasus', level: 'B1', score: 140, todayKey: '2026-12-01' });

    state = applyAttempt(state, { correct: true, points: 30, combo: 1, level: 'C1', gameId: 'kasus', todayKey: '2026-12-01' });
    state = recordGameRound(state, { gameId: 'kasus', level: 'C1', score: 260, todayKey: '2026-12-01' });

    const b1 = getGameStats(state, 'kasus', 'B1');
    const b2 = getGameStats(state, 'kasus', 'B2');
    const c1 = getGameStats(state, 'kasus', 'C1');

    assert.equal(b1.accuracy, 50);
    assert.equal(b1.bestScore, 140);
    assert.equal(b2, null);
    assert.equal(c1.accuracy, 100);
    assert.equal(c1.bestScore, 260);
  });

  it('рахує денну ціль і послідовну серію днів (стрик), скидаючи при пропуску дня', () => {
    let state = createEmptySprachkraft();
    // Day 1
    state = applyAttempt(state, { correct: true, points: 20, level: 'B1', gameId: 'swipe', todayKey: '2026-12-05' });
    assert.equal(getDailyMeta(state, '2026-12-05').streak, 1);
    assert.equal(getDailyMeta(state, '2026-12-05').todayCorrect, 1);

    // Day 2 (consecutive)
    state = applyAttempt(state, { correct: true, points: 20, level: 'B1', gameId: 'swipe', todayKey: '2026-12-06' });
    const day2 = getDailyMeta(state, '2026-12-06');
    assert.equal(day2.streak, 2);
    assert.equal(day2.bestStreak, 2);
    assert.equal(day2.todayCorrect, 1);

    // Day 3 (consecutive, still active even before practicing)
    assert.equal(getDailyMeta(state, '2026-12-07').streak, 2);
    assert.equal(getDailyMeta(state, '2026-12-07').todayCorrect, 0);

    // Day 4 (gap of 1 full day -> streak breaks)
    assert.equal(getDailyMeta(state, '2026-12-08').streak, 0);
    state = applyAttempt(state, { correct: true, points: 20, level: 'B1', gameId: 'swipe', todayKey: '2026-12-08' });
    const day4 = getDailyMeta(state, '2026-12-08');
    assert.equal(day4.streak, 1);
    assert.equal(day4.bestStreak, 2);
  });

  it('коректно обчислює ранг та безпомилково працює зі старим станом без daily/byGameByLevel', () => {
    const legacyState = {
      power: 500,
      correct: 18,
      attempts: 20,
      bestCombo: 5,
      byLevel: { B1: { correct: 18, attempts: 20 } },
      byGame: { swipe: { correct: 18, attempts: 20, bestScore: 220, rounds: 2 } },
    };
    const meta = getSprachkraftMeta(legacyState, '2026-12-07');
    assert.equal(meta.rank.id, 'fokus');
    assert.equal(meta.accuracy, 90);
    assert.equal(meta.daily.todayCorrect, 0);
    assert.equal(meta.daily.streak, 0);
    assert.equal(getGameStats(legacyState, 'swipe').bestScore, 220);
  });

  it('підтримує зміну денної цілі, відмітку Міксу дня та підбір рекомендованої гри', () => {
    let state = createEmptySprachkraft();
    state = setDailyGoal(state, 50);
    assert.equal(getDailyMeta(state, '2026-12-16').goal, 50);

    assert.equal(isDailyMixCompletedToday(state, 'B1', '2026-12-16'), false);
    state = markDailyMixCompleted(state, 'B1', '2026-12-16');
    assert.equal(isDailyMixCompletedToday(state, 'B1', '2026-12-16'), true);
    assert.equal(isDailyMixCompletedToday(state, 'B2', '2026-12-16'), false);

    // 3 спроби з точністю 33% у kasus -> має рекомендувати kasus як слабку гру
    state = applyAttempt(state, { correct: true, points: 20, level: 'B1', gameId: 'kasus', todayKey: '2026-12-16' });
    state = applyAttempt(state, { correct: false, points: 0, level: 'B1', gameId: 'kasus', todayKey: '2026-12-16' });
    state = applyAttempt(state, { correct: false, points: 0, level: 'B1', gameId: 'kasus', todayKey: '2026-12-16' });

    const rec = getRecommendedGame(state, ['swipe', 'kasus', 'artikel'], 'B1');
    assert.equal(rec.gameId, 'kasus');
    assert.equal(rec.reason, 'weak');
    assert.equal(rec.accuracy, 33);
  });
});
