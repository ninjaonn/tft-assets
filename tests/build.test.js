import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSite } from '../lib/build.js';
import { checkAndRebuild } from '../lib/rebuild.js';
import { GET } from '../api/rebuild.js';
import { companions, damageSkins, fakeFetch, mapSkins, tftJson } from './fixtures.js';

const metadata = { version: '16.23.8418428+branch.releases-16-23.content.release' };

function upstream(extra = {}) {
  return fakeFetch({
    'latest/content-metadata.json': metadata,
    '16.23/cdragon/tft/en_us.json': tftJson(),
    '16.23/plugins/rcp-be-lol-game-data/global/default/v1/companions.json': companions,
    '16.23/plugins/rcp-be-lol-game-data/global/default/v1/tftmapskins.json': mapSkins,
    '16.23/plugins/rcp-be-lol-game-data/global/default/v1/tftdamageskins.json': damageSkins,
    ...extra,
  });
}

test('buildSite pins every download to the latest patch and writes index + meta', async (t) => {
  const outDir = await mkdtemp(join(tmpdir(), 'tft-assets-'));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const { fetch, calls } = upstream();

  const meta = await buildSite({ fetch, outDir, now: new Date('2026-12-01T00:00:00Z') });

  assert.equal(meta.version, '16.23');
  assert.ok(calls.slice(1).every((c) => c.url.includes('/16.23/')), 'a download was not pinned to 16.23');
  const index = JSON.parse(await readFile(join(outDir, 'data', 'index.json'), 'utf8'));
  const written = JSON.parse(await readFile(join(outDir, 'data', 'meta.json'), 'utf8'));
  assert.equal(index.entries.length, meta.count);
  assert.deepEqual(written, { version: '16.23', set: { number: 18, name: 'Set10', mutator: 'TFTSet18' }, builtAt: '2026-12-01T00:00:00.000Z', count: meta.count });
});

test('buildSite fails loudly when Community Dragon is down', async () => {
  const { fetch } = upstream({ '16.23/cdragon/tft/en_us.json': 503 });
  await assert.rejects(buildSite({ fetch, outDir: join(tmpdir(), 'unused') }), /en_us\.json answered 503/);
});

const site = 'https://tft-assets.example';
const hook = 'https://api.vercel.com/v1/integrations/deploy/hook-id';

test('rebuild does nothing when the site already has the latest patch', async () => {
  const { fetch, calls } = upstream({ [`${site}/data/meta.json`]: { version: '16.23' } });
  assert.deepEqual(await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), { rebuilt: false, deployed: '16.23', latest: '16.23' });
  assert.ok(!calls.some((c) => c.method === 'POST'));
});

test('rebuild calls the Deploy Hook once when the patch changed', async () => {
  const { fetch, calls } = upstream({ [`${site}/data/meta.json`]: { version: '16.22' }, [hook]: {} });
  assert.deepEqual(await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook }), { rebuilt: true, deployed: '16.22', latest: '16.23' });
  assert.deepEqual(calls.filter((c) => c.method === 'POST').map((c) => c.url), [hook]);
});

test('rebuild treats a site with no meta.json as out of date', async () => {
  const { fetch } = upstream({ [hook]: {} });
  assert.equal((await checkAndRebuild({ fetch, siteOrigin: site, deployHookUrl: hook })).rebuilt, true);
});

test('rebuild reports a failed Deploy Hook instead of claiming success', async () => {
  const { fetch } = upstream({ [`${site}/data/meta.json`]: { version: '16.22' }, [hook]: 500 });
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
