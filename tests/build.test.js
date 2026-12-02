import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../lib/build.js';
import { checkAndRebuild } from '../lib/rebuild.js';
import { GET } from '../api/rebuild.js';
import { companions, damageSkins, ddragonFiles, fakeFetch, mapSkins, tftJson } from './fixtures.js';

const live = { version: '16.23.8418428+branch.releases-16-23.content.release' };
const pbeMeta = { version: '16.24.8427975+branch.main.content.beta' };

/** PBE running the same set as live (fixture tops out at TFTSet18). */
function samePbe() {
  return tftJson();
}

/** PBE already running Set 19. */
function newerPbe() {
  const tft = tftJson();
  tft.setData.push({
    number: 19,
    mutator: 'TFTSet19',
    name: 'Set19',
    champions: [{ apiName: 'TFT19_Lux', name: 'Lux', cost: 3, traits: [], tileIcon: 'assets/characters/tft19_lux/hud/tft19_lux_square.tex' }],
    traits: [],
    items: [],
    augments: [],
  });
  return tft;
}

const DD = 'ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US';

/** Data Dragon routes; `set` is the set its champion ids carry. */
function ddragon(set) {
  const files = ddragonFiles(set);
  return {
    'ddragon.leagueoflegends.com/api/versions.json': ['16.23.1', '16.22.1'],
    ...Object.fromEntries(Object.entries(files).map(([f, body]) => [`${DD}/tft-${f}.json`, body])),
  };
}

function upstream(extra = {}) {
  return fakeFetch({
    ...ddragon(18),
    'latest/content-metadata.json': live,
    'pbe/content-metadata.json': pbeMeta,
    '16.23/cdragon/tft/en_us.json': tftJson(),
    'pbe/cdragon/tft/en_us.json': samePbe(),
    '16.23/plugins/rcp-be-lol-game-data/global/default/v1/companions.json': companions,
    '16.23/plugins/rcp-be-lol-game-data/global/default/v1/tftmapskins.json': mapSkins,
    '16.23/plugins/rcp-be-lol-game-data/global/default/v1/tftdamageskins.json': damageSkins,
    ...extra,
  });
}

async function build(t, fetch) {
  const outDir = await mkdtemp(join(tmpdir(), 'tft-assets-'));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const meta = await buildSite({ fetch, outDir, now: new Date('2026-12-01T00:00:00Z') });
  const index = JSON.parse(await readFile(join(outDir, 'data', 'index.json'), 'utf8'));
  const written = JSON.parse(await readFile(join(outDir, 'data', 'meta.json'), 'utf8'));
  return { meta, index, written };
}

test('live set wins while the PBE runs the same set, pinned to the live patch', async (t) => {
  const { fetch, calls } = upstream();
  const { meta, index, written } = await build(t, fetch);

  assert.equal(meta.channel, 'live');
  assert.equal(meta.set.number, 18);
  const liveDownloads = calls.filter((c) => c.url.includes('communitydragon') && !c.url.includes('/pbe/') && !c.url.includes('/latest/'));
  assert.ok(liveDownloads.every((c) => c.url.includes('/16.23/')), 'a live download was not pinned to 16.23');
  assert.ok(index.entries.find((e) => e.id === 'TFT18_KaiSa').images[0].url.includes('/16.23/'));
  assert.equal(index.entries.length, meta.count);
  assert.deepEqual(written, {
    version: '16.23', channel: 'live', pbeBuild: pbeMeta.version, ddragonVersion: '16.23.1',
    set: { number: 18, name: 'Set10', mutator: 'TFTSet18' }, builtAt: '2026-12-01T00:00:00.000Z', count: meta.count,
  });
});

test('PBE set is shown when the PBE runs a higher set than live', async (t) => {
  const { fetch } = upstream({ 'pbe/cdragon/tft/en_us.json': newerPbe() });
  const { meta, index } = await build(t, fetch);

  assert.equal(meta.channel, 'pbe');
  assert.equal(meta.version, '16.23', 'live patch still recorded for the cron');
  assert.equal(meta.set.number, 19);
  const lux = index.entries.find((e) => e.id === 'TFT19_Lux');
  assert.match(lux.images[0].url, /communitydragon\.org\/pbe\/game\//);
  assert.ok(!index.entries.some((e) => e.id === 'TFT18_KaiSa'), 'live set mixed into the PBE set');
  assert.match(index.entries.find((e) => e.id === 'littlelegend:13019').images[0].url, /\/16\.23\//, 'cosmetics should stay on live');
});

test('a PBE that is down falls back to the live set instead of failing the build', async (t) => {
  const { fetch } = upstream({ 'pbe/content-metadata.json': new Error('ECONNRESET') });
  const { meta } = await build(t, fetch);
  assert.equal(meta.channel, 'live');
  assert.equal(meta.pbeBuild, null);
});

test('Data Dragon set is shown when only Data Dragon has the new set', async (t) => {
  const { fetch } = upstream(ddragon(19));
  const { meta, index } = await build(t, fetch);

  assert.equal(meta.channel, 'ddragon');
  assert.equal(meta.ddragonVersion, '16.23.1');
  assert.deepEqual(meta.set, { number: 19, name: 'Set19', mutator: null });
  const ahri = index.entries.find((e) => e.id === 'DA_19_Ahri');
  assert.deepEqual(ahri.images.map((i) => [i.label, i.url]), [
    ['Square', 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/tft-champion/DA_19_Ahri.png'],
    ['Splash', 'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/tft-champion/DA_19_Ahri_Splash.png'],
    ['Skin splash', 'https://raw.communitydragon.org/16.23/plugins/rcp-be-lol-game-data/global/default/assets/characters/ahri/skins/skin97/images/ahri_splash_centered_97.skins_ahri_skin97.jpg'],
  ]);
  assert.deepEqual(ahri.details, [['Cost', 4], ['Splash art', 'K/DA FIRESTARTER Ahri']]);
  const ashe = index.entries.find((e) => e.id === 'DA_Ashe19');
  assert.deepEqual(ashe.images.map((i) => i.label), ['Square', 'Splash'], 'a champion with TFT-only art gets no skin splash');
  assert.ok(!index.entries.some((e) => e.id === 'TFT18_KaiSa'), 'Community Dragon set mixed into the Data Dragon set');
  assert.ok(!index.entries.some((e) => e.id === 'DA_18_FOURcing'), 'augment from the old set kept');
  assert.equal(index.entries.find((e) => e.id === 'DA_GlassCannon').desc, 'Your team deals 13% more damage.');
  assert.ok(index.entries.some((e) => e.id === 'littlelegend:13019'), 'cosmetics should still come from Community Dragon');
});

test('Data Dragon image with an empty file name gets no URL', async (t) => {
  const routes = ddragon(19);
  routes[`${DD}/tft-trait.json`].data.DA_Arcanist19.image.full = '';
  const { fetch, calls } = upstream(routes);
  const { index } = await build(t, fetch);
  assert.deepEqual(index.entries.find((e) => e.id === 'DA_Arcanist19').images, []);
  assert.ok(!calls.some((c) => c.url.endsWith('/img/tft-trait/')));
});

test('Community Dragon live wins when Data Dragon has the same set', async (t) => {
  const { fetch } = upstream();
  const { meta, index } = await build(t, fetch);
  assert.equal(meta.channel, 'live');
  assert.ok(!index.entries.some((e) => e.id.startsWith('DA_18_Lux')));
});

test('Data Dragon wins over the PBE when both have the new set', async (t) => {
  const { fetch } = upstream({ ...ddragon(19), 'pbe/cdragon/tft/en_us.json': newerPbe() });
  const { meta } = await build(t, fetch);
  assert.equal(meta.channel, 'ddragon');
});

test('a Data Dragon that is down falls back to Community Dragon', async (t) => {
  const { fetch } = upstream({ 'ddragon.leagueoflegends.com/api/versions.json': 503 });
  const { meta } = await build(t, fetch);
  assert.equal(meta.channel, 'live');
  assert.equal(meta.ddragonVersion, null);
});

test('buildSite fails loudly when the live data is down', async () => {
  const { fetch } = upstream({ '16.23/cdragon/tft/en_us.json': 503 });
  await assert.rejects(buildSite({ fetch, outDir: join(tmpdir(), 'unused') }), /en_us\.json answered 503/);
});

const site = 'https://tft-assets.example';
const hook = 'https://api.vercel.com/v1/integrations/deploy/hook-id';
const deployedMeta = (over = {}) => ({ [`${site}/data/meta.json`]: { version: '16.23', pbeBuild: pbeMeta.version, ddragonVersion: '16.23.1', ...over } });

test('rebuild does nothing when live patch and PBE build are unchanged', async () => {
  const { fetch, calls } = upstream(deployedMeta());
  assert.deepEqual(await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), { rebuilt: false, reason: 'up to date' });
  assert.ok(!calls.some((c) => c.method === 'POST'));
});

test('rebuild calls the Deploy Hook once when the live patch changed', async () => {
  const { fetch, calls } = upstream({ ...deployedMeta({ version: '16.22' }), [hook]: {} });
  assert.deepEqual(await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), { rebuilt: true, reason: 'live patch 16.22 -> 16.23' });
  assert.deepEqual(calls.filter((c) => c.method === 'POST').map((c) => c.url), [hook]);
});

test('rebuild calls the Deploy Hook when a new PBE build appears', async () => {
  const { fetch } = upstream({ ...deployedMeta({ pbeBuild: '16.24.8400000+branch.main.content.beta' }), [hook]: {} });
  const result = await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook });
  assert.equal(result.rebuilt, true);
  assert.match(result.reason, /^PBE build/);
});

test('rebuild calls the Deploy Hook when Data Dragon has a new version', async () => {
  const { fetch } = upstream({ ...deployedMeta({ ddragonVersion: '16.22.1' }), [hook]: {} });
  assert.deepEqual(await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), { rebuilt: true, reason: 'Data Dragon 16.22.1 -> 16.23.1' });
});

test('rebuild ignores a Data Dragon that is down', async () => {
  const { fetch, calls } = upstream({ ...deployedMeta(), 'ddragon.leagueoflegends.com/api/versions.json': new Error('ECONNRESET') });
  assert.equal((await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook })).rebuilt, false);
  assert.ok(!calls.some((c) => c.method === 'POST'));
});

test('rebuild ignores a PBE that is down', async () => {
  const { fetch, calls } = upstream({ ...deployedMeta(), 'pbe/content-metadata.json': 503 });
  assert.equal((await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook })).rebuilt, false);
  assert.ok(!calls.some((c) => c.method === 'POST'));
});

test('rebuild treats a site with no meta.json as out of date', async () => {
  const { fetch } = upstream({ [hook]: {} });
  assert.deepEqual(await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), { rebuilt: true, reason: 'site has no meta.json' });
});

test('rebuild reports a failed Deploy Hook instead of claiming success', async () => {
  const { fetch } = upstream({ ...deployedMeta({ version: '16.22' }), [hook]: 500 });
  await assert.rejects(checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), /Deploy Hook answered 500/);
});

test('cron endpoint rejects callers without the cron token', async (t) => {
  process.env.CRON_SECRET = 'example-cron-value';
  t.after(() => { delete process.env.CRON_SECRET; });
  const none = await GET(new Request(`${site}/api/rebuild`));
  const wrong = await GET(new Request(`${site}/api/rebuild`, { headers: { authorization: 'Bearer nope' } }));
  assert.equal(none.status, 401);
  assert.equal(wrong.status, 401);
});

test('cron endpoint refuses everyone when no token is configured', async () => {
  delete process.env.CRON_SECRET;
  const response = await GET(new Request(`${site}/api/rebuild`, { headers: { authorization: 'Bearer undefined' } }));
  assert.equal(response.status, 401);
});
