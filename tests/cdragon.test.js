import test from 'node:test';
import assert from 'node:assert/strict';
import { binHash, buildIndex, currentSet, gameAssetUrl, patchOf, plainText, pluginAssetUrl } from '../lib/cdragon.js';
import { companions, damageSkins, mapSkins, tftJson, VERSION } from './fixtures.js';

const index = () => buildIndex({ version: VERSION, tft: tftJson(), companions, mapSkins, damageSkins });
const byId = (id) => index().entries.find((e) => e.id === id);

test('patchOf keeps major.minor from content-metadata', () => {
  assert.equal(patchOf('16.23.8418428+branch.releases-16-23.content.release'), '16.23');
  assert.equal(patchOf('pbe'), null);
  assert.equal(patchOf(undefined), null);
});

test('gameAssetUrl lowercases, swaps .tex for .png and pins the patch', () => {
  assert.equal(
    gameAssetUrl('16.23', 'ASSETS/Characters/TFT18_Gromp/TFT18_Gromp_Square.tex'),
    'https://raw.communitydragon.org/16.23/game/assets/characters/tft18_gromp/tft18_gromp_square.png',
  );
  assert.equal(gameAssetUrl('16.23', 'assets/a/b.dds'), 'https://raw.communitydragon.org/16.23/game/assets/a/b.png');
});

test('gameAssetUrl has no URL for "None", unresolved hashes and missing paths', () => {
  assert.equal(gameAssetUrl('16.23', 'None'), null);
  assert.equal(gameAssetUrl('16.23', '{f3b734c3102f71ed}'), null);
  assert.equal(gameAssetUrl('16.23', undefined), null);
});

test('pluginAssetUrl maps /lol-game-data/assets/ into the game-data plugin folder', () => {
  assert.equal(
    pluginAssetUrl('16.23', '/lol-game-data/assets/ASSETS/Loadouts/Companions/Tooltip_X.png'),
    'https://raw.communitydragon.org/16.23/plugins/rcp-be-lol-game-data/global/default/assets/loadouts/companions/tooltip_x.png',
  );
  assert.equal(pluginAssetUrl('16.23', 'assets/x.png'), null);
});

test('currentSet is the highest TFTSet<number>, never a mode variant', () => {
  const set = currentSet(tftJson());
  assert.equal(set.mutator, 'TFTSet18');
  assert.throws(() => currentSet({ setData: [{ number: 3, mutator: 'TFTSet3_PAIRS' }] }), /no TFTSet/);
});

test('plainText fills variables, multipliers and per-star arrays, and strips markup', () => {
  assert.equal(plainText('+@AD*100@% <b>AD</b>', { ad: 0.1 }), '+10% AD');
  assert.equal(plainText('Deal @Damage@ %i:scaleAP% damage', { Damage: [0, 100, 150, 225, 400] }), 'Deal 100/150/225 damage');
  assert.equal(plainText('Line one<br><br><br><br>Line&nbsp;two @Missing@'), 'Line one\n\nLine two ?');
  assert.equal(plainText('a\r\\nb'), 'a\nb');
  assert.equal(plainText('<Bright>Adaptor </Bright>%i:scaleAP%<Bright>:</Bright> Belch'), 'Adaptor: Belch');
});

test('plainText finds variables Community Dragon keyed by name hash', () => {
  assert.equal(binHash('StonebarkTreeBonusHealth'), '{b027c2f9}');
  assert.equal(plainText('gain @StonebarkTreeBonusHealth@ Health', { '{b027c2f9}': 200 }), 'gain 200 Health');
  assert.equal(plainText('@BrawlerHealthPercent*100@%', { '{f1ed73eb}': 0.4000000059604645 }), '40%');
});

test('index holds only the current set, plus every cosmetic', () => {
  const ids = index().entries.map((e) => e.id);
  assert.ok(ids.includes('TFT18_KaiSa'));
  assert.ok(!ids.includes('TFT17_Jinx'), 'Set 17 champion leaked into the index');
  assert.ok(!ids.includes('TFT17_OldItem'), 'Set 17 item leaked into the index');
  assert.deepEqual(index().set, { number: 18, name: 'Set10', mutator: 'TFTSet18' });
  assert.ok(ids.includes('littlelegend:13019'));
  assert.ok(ids.includes('arena:1027'));
  assert.ok(ids.includes('boom:33003'));
});

test('champion keeps every real image, ability text and stats', () => {
  const kaisa = byId('TFT18_KaiSa');
  assert.equal(kaisa.type, 'champion');
  assert.equal(kaisa.cost, 5);
  assert.deepEqual(kaisa.images.map((i) => i.label), ['Square', 'Team planner', 'Splash']);
  assert.equal(kaisa.desc, 'Belchy Bubble: Deal 100/150/225 magic damage.');
  assert.deepEqual(Object.fromEntries(kaisa.details), {
    Cost: 5, Health: 550, Mana: '0/45', 'Attack damage': 30, 'Attack speed': '0.7', Armor: 30, 'Magic resist': 30, Range: 4,
  });
});

test('champion whose splash is an unresolved hash still lists its other images', () => {
  assert.deepEqual(byId('DA_Gromp18_AP').images.map((i) => i.label), ['Square', 'Team planner']);
});

test('trait <expandRow> is repeated once per breakpoint', () => {
  const trait = byId('TFT18_Riftbeast');
  assert.equal(trait.desc, 'Beasts gain Armor.\n\n(2) 20 Armor\n(4) 50 Armor');
  assert.deepEqual(trait.details, [['Breakpoints', '2 / 4']]);
});

test('trait <row> n is filled from breakpoint n, not the first one', () => {
  const tft = tftJson();
  tft.setData[1].traits = [{
    apiName: 'TFT18_Elderwood',
    name: 'Elderwood',
    desc: 'Gain plants.<br><row>(@MinUnits@) A tree</row><br><row>(@MinUnits@) Trees gain @Health@ Health</row>',
    effects: [{ minUnits: 3, variables: {} }, { minUnits: 5, variables: { Health: 200 } }],
  }];
  const trait = buildIndex({ version: VERSION, tft }).entries.find((e) => e.id === 'TFT18_Elderwood');
  assert.equal(trait.desc, 'Gain plants.\n(3) A tree\n(5) Trees gain 200 Health');
});

test('augments are typed apart from items and listed once per name', () => {
  const entries = index().entries;
  assert.equal(byId('TFT_Item_BFSword').type, 'item');
  assert.equal(byId('TFT_Item_BFSword').desc, '+10% Attack Damage');
  const bags = entries.filter((e) => e.name === 'Big Grab Bag');
  assert.equal(bags.length, 1);
  assert.equal(bags[0].type, 'augment');
});

test('cosmetics carry group, rarity and level', () => {
  assert.deepEqual(byId('littlelegend:13019').details, [['Group', 'Ossia'], ['Rarity', 'Legendary'], ['Level', 1]]);
  assert.deepEqual(byId('boom:33003').details, [['Rarity', 'Epic'], ['Level', 3]]);
  assert.match(byId('arena:1027').images[0].url, /\/16\.23\/plugins\/.*square_battlefield_lg_astronaut\.png$/);
});
