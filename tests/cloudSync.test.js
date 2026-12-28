import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSprachkraft, mergeMistakes, mergeFavorites } from '../src/utils/cloudSync.js';

describe('cloudSync: розумне злиття прогресу, помилок та обраних ігор', () => {
  it('об’єднує статистику двох пристроїв без втрати рекордів та денної цілі', () => {
    const local = {
      power: 320,
      correct: 18,
      attempts: 20,
      bestCombo: 7,
      byLevel: {
        B1: { correct: 18, attempts: 20 },
        B2: { correct: 0, attempts: 0 },
        C1: { correct: 0, attempts: 0 },
      },
      byGame: {
        artikel: { correct: 10, attempts: 12, bestScore: 240, rounds: 2 },
      },
      byGameByLevel: {
        artikel: { B1: { correct: 10, attempts: 12, bestScore: 240, rounds: 2 } },
      },
      daily: {
        date: '2026-12-16',
        todayCorrect: 12,
        todayRounds: 2,
        goal: 50,
        streak: 4,
        bestStreak: 6,
        lastActiveDate: '2026-12-16',
        completedMixKeys: ['2026-12-16:B1'],
      },
    };

    const remote = {
      power: 410,
      correct: 22,
      attempts: 28,
      bestCombo: 5,
      byLevel: {
        B1: { correct: 12, attempts: 16 },
        B2: { correct: 10, attempts: 12 },
        C1: { correct: 0, attempts: 0 },
      },
      byGame: {
        artikel: { correct: 14, attempts: 16, bestScore: 210, rounds: 3 },
        kasus: { correct: 8, attempts: 10, bestScore: 190, rounds: 1 },
      },
      byGameByLevel: {
        artikel: { B1: { correct: 14, attempts: 16, bestScore: 210, rounds: 3 } },
        kasus: { B2: { correct: 8, attempts: 10, bestScore: 190, rounds: 1 } },
      },
      daily: {
        date: '2026-12-16',
        todayCorrect: 15,
        todayRounds: 1,
        goal: 25,
        streak: 3,
        bestStreak: 8,
        lastActiveDate: '2026-12-16',
        completedMixKeys: ['2026-12-16:B2'],
      },
    };

    const merged = mergeSprachkraft(local, remote);
    assert.equal(merged.power, 410);
    assert.equal(merged.bestCombo, 7);
    assert.equal(merged.byLevel.B1.attempts, 20);
    assert.equal(merged.byLevel.B2.attempts, 12);
    assert.equal(merged.byGame.artikel.bestScore, 240);
    assert.equal(merged.byGame.artikel.rounds, 3);
    assert.equal(merged.byGame.kasus.bestScore, 190);
    assert.equal(merged.daily.todayCorrect, 15);
    assert.equal(merged.daily.goal, 50);
    assert.equal(merged.daily.streak, 4);
    assert.equal(merged.daily.bestStreak, 8);
    assert.deepEqual(merged.daily.completedMixKeys.sort(), ['2026-12-16:B1', '2026-12-16:B2']);
  });

  it('об’єднує помилки за свіжішим updatedAt та обрані ігри без дублів', () => {
    const localMistakes = [
      { id: 'm1', answer: 'der Tisch', wrongCount: 2, streak: 1, updatedAt: 2000 },
      { id: 'm2', answer: 'die Zeit', wrongCount: 1, streak: 0, updatedAt: 1500 },
    ];
    const remoteMistakes = [
      { id: 'm1', answer: 'der Tisch', wrongCount: 3, streak: 0, updatedAt: 1000 },
      { id: 'm3', answer: 'das Haus', wrongCount: 1, streak: 0, updatedAt: 1800 },
    ];

    const merged = mergeMistakes(localMistakes, remoteMistakes);
    assert.equal(merged.length, 3);
    const m1 = merged.find((x) => x.id === 'm1');
    assert.equal(m1.streak, 1);
    assert.equal(m1.wrongCount, 3);

    assert.deepEqual(mergeFavorites(['swipe', 'kasus'], ['kasus', 'stil']), ['swipe', 'kasus', 'stil']);
  });
});
