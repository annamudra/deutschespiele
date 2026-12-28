import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addWord,
  updateWord,
  removeWord,
  clearDictionary,
  filterDictionary,
} from '../src/utils/dictionary.js';
import { mergeDictionary } from '../src/utils/cloudSync.js';

test('addWord adds a valid word and rejects empty input', () => {
  const invalid = addWord([], { word: '   ' });
  assert.equal(invalid.status, 'invalid');
  assert.equal(invalid.list.length, 0);

  const added = addWord([], {
    article: 'die',
    word: 'Entscheidung',
    translation: 'рішення',
    example: 'Das ist eine gute Entscheidung.',
    level: 'B1',
  });
  assert.equal(added.status, 'added');
  assert.equal(added.list.length, 1);
  assert.equal(added.list[0].article, 'die');
  assert.equal(added.list[0].word, 'Entscheidung');
  assert.equal(added.list[0].level, 'B1');
});

test('addWord deduplicates by article + case-insensitive word and updates fields', () => {
  const first = addWord([], {
    article: 'der',
    word: 'Vorschlag',
    translation: 'пропозиція',
    level: 'B2',
  });

  const second = addWord(first.list, {
    article: 'der',
    word: 'vorschlag',
    example: 'Ich habe einen Vorschlag.',
    level: 'B2',
  });

  assert.equal(second.status, 'updated');
  assert.equal(second.list.length, 1);
  assert.equal(second.list[0].translation, 'пропозиція');
  assert.equal(second.list[0].example, 'Ich habe einen Vorschlag.');
});

test('updateWord, removeWord, filterDictionary and clearDictionary work as expected', () => {
  let list = [];
  list = addWord(list, { article: 'das', word: 'Ergebnis', translation: 'результат', level: 'B1' }).list;
  list = addWord(list, { article: '', word: 'beeinflussen', translation: 'впливати', level: 'C1' }).list;

  const targetId = list[0].id;
  list = updateWord(list, targetId, { translation: 'впливати на щось' });
  assert.equal(list[0].translation, 'впливати на щось');

  const filteredC1 = filterDictionary(list, { level: 'C1' });
  assert.equal(filteredC1.length, 1);
  assert.equal(filteredC1[0].word, 'beeinflussen');

  const filteredQuery = filterDictionary(list, { query: 'результ' });
  assert.equal(filteredQuery.length, 1);
  assert.equal(filteredQuery[0].word, 'Ergebnis');

  const afterRemove = removeWord(list, targetId);
  assert.equal(afterRemove.length, 1);

  const afterClearB1 = clearDictionary(list, 'B1');
  assert.equal(afterClearB1.length, 1);
  assert.equal(afterClearB1[0].level, 'C1');
});

test('mergeDictionary combines local and remote words without duplicates', () => {
  const local = [
    { id: '1', article: 'die', word: 'Lösung', translation: 'рішення', example: '', level: 'B1', createdAt: 100 },
    { id: '2', article: 'der', word: 'Alltag', translation: 'побут', example: '', level: 'B2', createdAt: 200 },
  ];
  const remote = [
    { id: 'r1', article: 'die', word: 'lösung', translation: 'рішення', example: 'Gute Lösung!', level: 'B1', updatedAt: 300 },
    { id: 'r2', article: 'das', word: 'Ziel', translation: 'мета', example: '', level: 'B1', createdAt: 150 },
  ];

  const merged = mergeDictionary(local, remote);
  assert.equal(merged.length, 3);
  const loesung = merged.find((w) => w.word.toLowerCase() === 'lösung');
  assert.equal(loesung.example, 'Gute Lösung!');
});
