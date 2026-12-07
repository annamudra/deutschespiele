import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MASTERY_STREAK,
  addMistake,
  reviewMistake,
  removeMistake,
  clearMistakes,
  getMistakesForScope,
} from '../src/utils/mistakeBank.js';

describe('mistakeBank: глобальна книга помилок та інтервальне повторення', () => {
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

  it('додає помилку й при повторі збільшує wrongCount та скидає streak', () => {
    let list = addMistake([], sample, 1000);
    assert.equal(list.length, 1);
    assert.equal(list[0].wrongCount, 1);
    assert.equal(list[0].streak, 0);

    ({ list } = reviewMistake(list, sample.id, true, 2000));
    assert.equal(list[0].streak, 1);

    list = addMistake(list, sample, 3000);
    assert.equal(list.length, 1);
    assert.equal(list[0].wrongCount, 2);
    assert.equal(list[0].streak, 0);
  });

  it('прибирає запис із черги після MASTERY_STREAK правильних повторень поспіль', () => {
    let list = addMistake([], sample, 1000);
    let mastered = false;

    for (let i = 0; i < MASTERY_STREAK - 1; i++) {
      ({ list, mastered } = reviewMistake(list, sample.id, true, 2000 + i));
      assert.equal(mastered, false);
      assert.equal(list.length, 1);
    }

    ({ list, mastered } = reviewMistake(list, sample.id, true, 3000));
    assert.equal(mastered, true);
    assert.equal(list.length, 0);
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
