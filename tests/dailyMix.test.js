import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyMixDeck, STAGE_TYPES } from '../src/utils/dailyMixDeck.js';

describe('dailyMixDeck: детермінований Мікс дня з 8 механік', () => {
  it('містить 8 механік і генерує ідентичний набір для тієї самої дати й рівня', () => {
    assert.equal(STAGE_TYPES.length, 8);

    const deckA = buildDailyMixDeck('B2', { dateKey: '2026-12-16', bonus: false });
    const deckB = buildDailyMixDeck('B2', { dateKey: '2026-12-16', bonus: false });
    const deckNextDay = buildDailyMixDeck('B2', { dateKey: '2026-12-17', bonus: false });

    assert.equal(deckA.length, 9);
    assert.deepEqual(
      deckA.map((item) => item.id),
      deckB.map((item) => item.id)
    );
    assert.notDeepEqual(
      deckA.map((item) => item.id),
      deckNextDay.map((item) => item.id)
    );
  });

  it('створює валідний набір для всіх рівнів B1, B2, C1', () => {
    for (const lvl of ['B1', 'B2', 'C1']) {
      const deck = buildDailyMixDeck(lvl, { dateKey: '2026-12-16', bonus: false });
      assert.equal(deck.length, 9);
      const stageTypes = new Set(deck.map((d) => d.type));
      assert.equal(stageTypes.size, 3);
    }
  });
});
