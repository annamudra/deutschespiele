import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { LEVELS } from '../src/data/levels.js';
import { ARTIKEL_WORDS } from '../src/data/artikel.js';
import { CONTEXT_QUESTIONS } from '../src/data/context.js';
import { KASUS_SPRINT_ITEMS } from '../src/data/kasus.js';
import { PAIR_SETS } from '../src/data/pairs.js';
import { PREFIX_LAB_ITEMS } from '../src/data/prefix.js';
import { RUNNER_ITEMS } from '../src/data/turm.js';
import { SNAKE_CHALLENGES } from '../src/data/snake.js';
import { SURGEON_CASES } from '../src/data/chirurg.js';
import { SWIPE_CARDS } from '../src/data/swipe.js';
import { WORT_GRID_PUZZLES } from '../src/data/wortGrid.js';
import { TRANSLATIONS } from '../src/i18n/translations.js';

const LEVEL_IDS = ['B1', 'B2', 'C1'];

describe('Цілісність даних усіх 10 ігор', () => {
  it('LEVELS містить B1, B2 та C1 із двома мовами', () => {
    for (const lvl of LEVEL_IDS) {
      assert.ok(LEVELS[lvl], `Missing level ${lvl}`);
      assert.ok(LEVELS[lvl].subtitle && LEVELS[lvl].subtitleDe);
    }
  });

  it('ARTIKEL_WORDS: коректні артиклі, без дублів на рівні, заповнені ruleDe і uaDe', () => {
    for (const lvl of LEVEL_IDS) {
      const words = ARTIKEL_WORDS[lvl];
      assert.ok(words.length >= 25, `${lvl} has too few artikel words`);
      const seen = new Set();
      for (const w of words) {
        assert.ok(['der', 'die', 'das'].includes(w.article), `Invalid article for ${w.word}`);
        assert.ok(!seen.has(w.word), `Duplicate word ${w.word} in ${lvl}`);
        seen.add(w.word);
        assert.ok(w.ruleDe && w.uaDe, `Missing DE fields for ${w.word}`);
      }
    }
  });

  it('CONTEXT_QUESTIONS: мінімум 16 на рівень, відповідь є у варіантах без дублів', () => {
    for (const lvl of LEVEL_IDS) {
      const qs = CONTEXT_QUESTIONS[lvl];
      assert.ok(qs.length >= 16, `${lvl} expected >=16 context questions`);
      for (const q of qs) {
        assert.ok(q.options.includes(q.answer), `Answer ${q.answer} missing in options`);
        assert.equal(new Set(q.options).size, q.options.length, `Duplicate options in ${q.before}`);
        assert.ok(q.explanationDe, `Missing explanationDe for ${q.before}`);
      }
    }
  });

  it('KASUS_SPRINT_ITEMS: parts + answers точно складаються у fullSentence', () => {
    const validEndings = new Set(['e', 'en', 'er', 'es', 'em', '']);
    for (const lvl of LEVEL_IDS) {
      const items = KASUS_SPRINT_ITEMS[lvl];
      assert.ok(items.length >= 15);
      for (const item of items) {
        assert.equal(item.parts.length, item.answers.length + 1, `Parts/answers mismatch in ${item.id}`);
        for (const ans of item.answers) {
          assert.ok(validEndings.has(ans), `Unexpected ending "${ans}" in ${item.id}`);
        }
        const rebuilt = item.parts.reduce(
          (acc, part, idx) => acc + part + (idx < item.answers.length ? item.answers[idx] : ''),
          ''
        );
        assert.equal(rebuilt, item.fullSentence, `Rebuilt sentence mismatch in ${item.id}`);
        assert.ok(item.hintDe && item.ruleDe, `Missing DE fields in ${item.id}`);
      }
    }
  });

  it('PAIR_SETS: унікальні id та наявні німецькі підказки', () => {
    for (const lvl of LEVEL_IDS) {
      const items = PAIR_SETS[lvl];
      assert.ok(items.length >= 18);
      const ids = new Set(items.map((i) => i.id));
      assert.equal(ids.size, items.length);
      for (const item of items) {
        if (lvl === 'B1') {
          assert.ok(item.rightDe, `Missing rightDe for ${item.id}`);
        } else {
          assert.ok(item.uaDe, `Missing uaDe for ${item.id}`);
        }
      }
    }
  });

  it('PREFIX_LAB_ITEMS: префікс + основа === fullWord і заповнені DE-поля', () => {
    for (const lvl of LEVEL_IDS) {
      const items = PREFIX_LAB_ITEMS[lvl];
      assert.ok(items.length >= 14);
      for (const item of items) {
        assert.ok(item.prefixes.includes(item.answer), `Prefix ${item.answer} missing for ${item.fullWord}`);
        assert.equal(item.answer + item.base, item.fullWord, `Word build mismatch for ${item.fullWord}`);
        assert.ok(item.uaDe && item.hintDe && item.prefixMeaningDe, `Missing DE fields for ${item.fullWord}`);
      }
    }
  });

  it('SURGEON_CASES: мінімум 16 на рівень, коректний errorIdx і correctFix у fixes', () => {
    for (const lvl of LEVEL_IDS) {
      const cases = SURGEON_CASES[lvl];
      assert.ok(cases.length >= 16, `${lvl} expected >=16 surgeon cases`);
      for (const c of cases) {
        assert.ok(c.errorIdx >= 0 && c.errorIdx < c.tokens.length, `errorIdx OOB in ${c.tokens.join(' ')}`);
        assert.ok(c.fixes.includes(c.correctFix), `correctFix missing in ${c.tokens.join(' ')}`);
        if (c.replaceSpan) {
          assert.ok(c.replaceSpan[0] >= 0 && c.replaceSpan[1] < c.tokens.length);
          assert.ok(c.replaceSpan[0] <= c.replaceSpan[1]);
        }
        assert.ok(c.errorNoteDe, `Missing errorNoteDe in ${c.tokens.join(' ')}`);
      }
    }
  });

  it('SWIPE_CARDS: збалансовані правдиві й фейкові картки та заповнені correction/noteDe', () => {
    for (const lvl of LEVEL_IDS) {
      const cards = SWIPE_CARDS[lvl];
      const valid = cards.filter((c) => c.isValid).length;
      const fake = cards.length - valid;
      assert.ok(valid >= 6 && fake >= 6);
      for (const card of cards) {
        assert.ok(card.noteDe, `Missing noteDe for ${card.text}`);
        if (!card.isValid) {
          assert.ok(card.correction, `Missing correction for fake card ${card.text}`);
        }
      }
    }
  });

  it('RUNNER_ITEMS і SNAKE_CHALLENGES: мінімум 16 на рівень, без збігу з пастками', () => {
    for (const lvl of LEVEL_IDS) {
      const runner = RUNNER_ITEMS[lvl];
      assert.ok(runner.length >= 16, `${lvl} expected >=16 runner items`);
      for (const item of runner) {
        assert.ok(!item.decoys.includes(item.target));
        assert.ok(item.uaDe && item.tipDe);
      }

      const snake = SNAKE_CHALLENGES[lvl];
      assert.ok(snake.length >= 16, `${lvl} expected >=16 snake challenges`);
      for (const item of snake) {
        assert.ok(!item.distractors.includes(item.answer));
        assert.ok(item.promptDe);
      }
    }
  });

  it('WORT_GRID_PUZZLES: мінімум 6 сіток на рівень, по 4 групи і 16 унікальних слів у кожній', () => {
    for (const lvl of LEVEL_IDS) {
      const puzzles = WORT_GRID_PUZZLES[lvl];
      assert.ok(puzzles.length >= 6, `${lvl} expected >=6 grid puzzles`);
      const puzzleIds = new Set();
      for (const p of puzzles) {
        assert.ok(!puzzleIds.has(p.id), `Duplicate puzzle id ${p.id}`);
        puzzleIds.add(p.id);
        assert.equal(p.groups.length, 4, `Puzzle ${p.id} must have 4 groups`);
        const words = p.groups.flatMap((g) => g.words);
        assert.equal(words.length, 16, `Puzzle ${p.id} must have 16 words`);
        assert.equal(new Set(words).size, 16, `Puzzle ${p.id} has duplicate words`);
        for (const g of p.groups) {
          assert.ok(g.titleDe && g.noteDe, `Missing DE fields in group ${g.id}`);
        }
      }
    }
  });

  it('TRANSLATIONS: однакові набори ключів у uk та de', () => {
    const collectKeys = (obj, prefix = '') =>
      Object.entries(obj).flatMap(([k, v]) =>
        v && typeof v === 'object' ? collectKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
      );
    const ukKeys = collectKeys(TRANSLATIONS.uk).sort();
    const deKeys = collectKeys(TRANSLATIONS.de).sort();
    assert.deepEqual(ukKeys, deKeys);
  });
});
