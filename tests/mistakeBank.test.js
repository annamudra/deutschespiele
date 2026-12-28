import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MASTERY_STREAK,
  SRS_INTERVALS_MS,
  addMistake,
  reviewMistake,
  removeMistake,
  clearMistakes,
  isMistakeDue,
  getMistakesForScope,
  getDueMistakesForScope,
  getNextReviewTime,
} from '../src/utils/mistakeBank.js';

describe('mistakeBank: глобальна книга помилок та інтервальне повторення (SRS)', () => {
  const sample = {
    id: 'artikel:B1:Abenteuer',
    gameId: 'artikel',
    level: 'B1',
    prompt: 'Abenteuer (пригода)',
    promptDe: 'Abenteuer (spannendes Erlebnis)',
    answer: 'das Abenteuer',
    speakText: 'das Abenteuer',
    rule: 'Виняток на -er: das Abenteuer',
    ruleDe: 'Ausnahme auf -er: das Abenteuer',
  };

  it('додає помилку й при повторі збільшує wrongCount та скидає streak і nextReviewAt', () => {
    let list = addMistake([], sample, 1000);
    assert.equal(list.length, 1);
    assert.equal(list[0].wrongCount, 1);
    assert.equal(list[0].streak, 0);
    assert.equal(isMistakeDue(list[0], 1000), true);

    ({ list } = reviewMistake(list, sample.id, true, 2000));
    assert.equal(list[0].streak, 1);
    assert.equal(list[0].nextReviewAt, 2000 + SRS_INTERVALS_MS[0]);
    assert.equal(isMistakeDue(list[0], 2500), false);
    assert.equal(isMistakeDue(list[0], 2000 + SRS_INTERVALS_MS[0]), true);

    list = addMistake(list, sample, 3000);
    assert.equal(list.length, 1);
    assert.equal(list[0].wrongCount, 2);
    assert.equal(list[0].streak, 0);
    assert.equal(isMistakeDue(list[0], 3000), true);
  });

  it('прибирає запис із черги після MASTERY_STREAK правильних повторень поспіль та планує інтервали', () => {
    let list = addMistake([], sample, 1000);
    let mastered = false;
    let nextIntervalKey = null;

    for (let i = 0; i < MASTERY_STREAK - 1; i++) {
      ({ list, mastered, nextIntervalKey } = reviewMistake(list, sample.id, true, 2000 + i * 100));
      assert.equal(mastered, false);
      assert.ok(nextIntervalKey);
      assert.equal(list.length, 1);
    }

    ({ list, mastered } = reviewMistake(list, sample.id, true, 5000));
    assert.equal(mastered, true);
    assert.equal(list.length, 0);
  });

  it('фільтрує due-картки за часом і обчислює найближчий час наступного повторення', () => {
    let list = addMistake([], sample, 1000);
    ({ list } = reviewMistake(list, sample.id, true, 1000));

    assert.equal(getDueMistakesForScope(list, 'B1', 1500).length, 0);
    assert.equal(getMistakesForScope(list, 'B1', 1500).length, 1);
    assert.equal(getNextReviewTime(list, 'B1', 1500), 1000 + SRS_INTERVALS_MS[0]);
    assert.equal(getDueMistakesForScope(list, 'B1', 1000 + SRS_INTERVALS_MS[0]).length, 1);
  });

  it('фільтрує за рівнем, видаляє окремий елемент та очищає обраний рівень', () => {
    let list = addMistake([], sample, 1000);
    list = addMistake(
      list,
      { ...sample, id: 'kasus:C1:c1-ks-1', gameId: 'kasus', level: 'C1', answer: 'trotz des' },
      1001
    );

    assert.equal(getMistakesForScope(list, 'B1').length, 1);
    assert.equal(getMistakesForScope(list, 'C1').length, 1);
    assert.equal(getMistakesForScope(list, 'ALL').length, 2);

    const clearedB1 = clearMistakes(list, 'B1');
    assert.equal(clearedB1.length, 1);
    assert.equal(clearedB1[0].level, 'C1');

    assert.equal(removeMistake(clearedB1, 'kasus:C1:c1-ks-1').length, 0);
  });
});
