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
import { SATZ_EXPRESS_ITEMS } from '../src/data/satz.js';
import { WORT_ALCHEMIE_ITEMS } from '../src/data/alchemie.js';
import { STIL_SWITCH_ITEMS } from '../src/data/stil.js';
import { TRANSLATIONS } from '../src/i18n/translations.js';

const LEVEL_IDS = ['B1', 'B2', 'C1'];

describe('Цілісність даних усіх 12 ігор', () => {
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

  it('CONTEXT_QUESTIONS: мінімум 24 на рівень, відповідь є у варіантах без дублів', () => {
    for (const lvl of LEVEL_IDS) {
      const qs = CONTEXT_QUESTIONS[lvl];
      assert.ok(qs.length >= 24, `${lvl} expected >=24 context questions`);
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
      assert.ok(items.length >= 24, `${lvl} expected >=24 kasus items`);
      const seenIds = new Set();
      for (const item of items) {
        assert.ok(!seenIds.has(item.id), `Duplicate kasus id ${item.id}`);
        seenIds.add(item.id);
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
      assert.ok(items.length >= 24, `${lvl} expected >=24 prefix items`);
      const seenWords = new Set();
      for (const item of items) {
        assert.ok(!seenWords.has(item.fullWord), `Duplicate prefix word ${item.fullWord} in ${lvl}`);
        seenWords.add(item.fullWord);
        assert.ok(item.prefixes.includes(item.answer), `Prefix ${item.answer} missing for ${item.fullWord}`);
        assert.equal(item.answer + item.base, item.fullWord, `Word build mismatch for ${item.fullWord}`);
        assert.ok(item.uaDe && item.hintDe && item.prefixMeaningDe, `Missing DE fields for ${item.fullWord}`);
      }
    }
  });

  it('SURGEON_CASES: мінімум 24 на рівень, коректний errorIdx і correctFix у fixes', () => {
    for (const lvl of LEVEL_IDS) {
      const cases = SURGEON_CASES[lvl];
      assert.ok(cases.length >= 24, `${lvl} expected >=24 surgeon cases`);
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
      assert.ok(cards.length >= 24, `${lvl} expected >=24 swipe cards`);
      const valid = cards.filter((c) => c.isValid).length;
      const fake = cards.length - valid;
      assert.ok(valid >= 10 && fake >= 10);
      for (const card of cards) {
        assert.ok(card.noteDe, `Missing noteDe for ${card.text}`);
        if (!card.isValid) {
          assert.ok(card.correction, `Missing correction for fake card ${card.text}`);
        }
      }
    }
  });

  it('RUNNER_ITEMS і SNAKE_CHALLENGES: мінімум 24 на рівень, без збігу з пастками', () => {
    for (const lvl of LEVEL_IDS) {
      const runner = RUNNER_ITEMS[lvl];
      assert.ok(runner.length >= 24, `${lvl} expected >=24 runner items`);
      for (const item of runner) {
        assert.ok(!item.decoys.includes(item.target));
        assert.ok(item.uaDe && item.tipDe);
      }

      const snake = SNAKE_CHALLENGES[lvl];
      assert.ok(snake.length >= 24, `${lvl} expected >=24 snake challenges`);
      for (const item of snake) {
        assert.ok(!item.distractors.includes(item.answer));
        assert.ok(item.promptDe);
      }
    }
  });

  it('SATZ_EXPRESS_ITEMS: мінімум 18 речень на рівень, унікальні id і заповнені UK/DE поля', () => {
    for (const lvl of LEVEL_IDS) {
      const items = SATZ_EXPRESS_ITEMS[lvl];
      assert.ok(items.length >= 18, `${lvl} expected >=18 satz items`);
      const ids = new Set();
      for (const item of items) {
        assert.ok(item.id && !ids.has(item.id), `Duplicate or missing id ${item.id}`);
        ids.add(item.id);
        assert.ok(Array.isArray(item.tokens) && item.tokens.length >= 5, `Too few tokens in ${item.id}`);
        assert.ok(item.topic && item.ua && item.uaDe, `Missing prompt fields in ${item.id}`);
        assert.ok(item.hint && item.hintDe, `Missing hint fields in ${item.id}`);
        assert.ok(item.rule && item.ruleDe, `Missing rule fields in ${item.id}`);
        if (item.altSentences) {
          const baseSorted = [...item.tokens].join(' ').split(/\s+/).sort();
          for (const alt of item.altSentences) {
            assert.deepEqual(alt.split(/\s+/).sort(), baseSorted, `altSentence mismatch in ${item.id}`);
          }
        }
      }
    }
  });

  it('WORT_ALCHEMIE_ITEMS: мінімум 18 слів на рівень, parts збираються у word без конфліктних decoys', () => {
    for (const lvl of LEVEL_IDS) {
      const items = WORT_ALCHEMIE_ITEMS[lvl];
      assert.ok(items.length >= 18, `${lvl} expected >=18 alchemie items`);
      const ids = new Set();
      const words = new Set();
      for (const item of items) {
        assert.ok(item.id && !ids.has(item.id), `Duplicate or missing id ${item.id}`);
        ids.add(item.id);
        assert.ok(item.word && !words.has(item.word), `Duplicate word ${item.word} in ${lvl}`);
        words.add(item.word);
        assert.ok(['der', 'die', 'das'].includes(item.article), `Invalid article in ${item.id}`);
        assert.ok(item.grundwort && item.grundwort.startsWith(`${item.article} `), `grundwort mismatch in ${item.id}`);
        assert.equal(item.parts.join('').toLowerCase(), item.word.toLowerCase(), `parts mismatch in ${item.id}`);
        for (const d of item.decoys || []) {
          assert.ok(!item.parts.includes(d), `Decoy "${d}" collides with parts in ${item.id}`);
        }
        assert.ok(item.ua && item.uaDe && item.example, `Missing prompt/example in ${item.id}`);
        assert.ok(item.hint && item.hintDe && item.rule && item.ruleDe, `Missing UK/DE notes in ${item.id}`);
      }
    }
  });

  it('STIL_SWITCH_ITEMS: мінімум 18 завдань на рівень, 4 унікальні варіанти, відповідь у варіантах та UK/DE поля', () => {
    for (const lvl of LEVEL_IDS) {
      const items = STIL_SWITCH_ITEMS[lvl];
      assert.ok(items.length >= 18, `${lvl} expected >=18 stil items`);
      const ids = new Set();
      for (const item of items) {
        assert.ok(item.id && !ids.has(item.id), `Duplicate or missing id ${item.id}`);
        ids.add(item.id);
        assert.ok(item.source && item.answer, `Missing source/answer in ${item.id}`);
        assert.equal(item.options.length, 4, `Expected 4 options in ${item.id}`);
        assert.equal(new Set(item.options).size, 4, `Duplicate options in ${item.id}`);
        assert.ok(item.options.includes(item.answer), `Answer missing from options in ${item.id}`);
        assert.ok(item.fromTag && item.fromTagDe && item.toTag && item.toTagDe, `Missing register tags in ${item.id}`);
        assert.ok(item.situation && item.situationDe, `Missing situation in ${item.id}`);
        assert.ok(item.hint && item.hintDe && item.explain && item.explainDe, `Missing UK/DE explanations in ${item.id}`);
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
