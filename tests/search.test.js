import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadName, normalize, search } from '../public/js/search.js';

const entries = [
  { id: 'TFT18_Jinx', type: 'champion', name: 'Jinx' },
  { id: 'TFT18_KaiSa', type: 'champion', name: "Kai'Sa" },
  { id: 'TFT18_Item_JinxHat', type: 'item', name: 'Hat of Jinx' },
  { id: 'TFT18_Jayce', type: 'champion', name: 'Jayce' },
  { id: 'littlelegend:1', type: 'littlelegend', name: 'Jinxed Pengu' },
];
const names = (list) => list.map((e) => e.name);

test('normalize ignores case, accents, spaces and punctuation', () => {
  assert.equal(normalize("Kai'Sa"), 'kaisa');
  assert.equal(normalize('TFT17_Jinx'), 'tft17jinx');
  assert.equal(normalize('Nidalée'), 'nidalee');
});

test('partial, case-insensitive name search ranks exact, then prefix, then contains', () => {
  assert.deepEqual(names(search(entries, 'JINX')), ['Jinx', 'Jinxed Pengu', 'Hat of Jinx']);
  assert.deepEqual(names(search(entries, 'jin')), ['Jinx', 'Jinxed Pengu', 'Hat of Jinx']);
});

test('punctuation in names does not block a match', () => {
  assert.deepEqual(names(search(entries, 'kai sa')), ["Kai'Sa"]);
});

test('game id search works with or without the underscore', () => {
  assert.deepEqual(names(search(entries, 'TFT18_KaiSa')), ["Kai'Sa"]);
  assert.deepEqual(names(search(entries, 'tft18jayce')), ['Jayce']);
});

test('type filter limits results, and an empty query lists the type by name', () => {
  assert.deepEqual(names(search(entries, 'jinx', { type: 'champion' })), ['Jinx']);
  assert.deepEqual(names(search(entries, '', { type: 'champion' })), ['Jayce', 'Jinx', "Kai'Sa"]);
  assert.deepEqual(search(entries, 'zzz'), []);
});

test('browsing with no query shows champions by cost before other types', () => {
  const mixed = [
    { id: 'a', type: 'augment', name: '2 4-cost champions' },
    { id: 'b', type: 'champion', name: 'Zed', cost: 1 },
    { id: 'c', type: 'champion', name: 'Ahri', cost: 4 },
    { id: 'd', type: 'item', name: 'B.F. Sword' },
  ];
  assert.deepEqual(names(search(mixed, '')), ['Zed', 'Ahri', 'B.F. Sword', '2 4-cost champions']);
});

test('download file names are safe and say which image they are', () => {
  assert.equal(downloadName({ id: 'TFT18_Jinx' }, { label: 'Team planner' }), 'TFT18_Jinx-team_planner.png');
  assert.equal(downloadName({ id: 'littlelegend:13019' }, { label: 'Icon' }), 'littlelegend_13019-icon.png');
});
