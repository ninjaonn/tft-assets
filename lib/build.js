import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildIndex, CDRAGON, patchOf } from './cdragon.js';
import { getJson } from './http.js';

const PLUGIN = 'plugins/rcp-be-lol-game-data/global/default/v1';

/**
 * Downloads the current set from Community Dragon and writes
 * <outDir>/data/index.json (everything the page searches) and
 * <outDir>/data/meta.json (small, read by the rebuild cron).
 * Every URL is pinned to one patch number, so data and images always match.
 */
export async function buildSite({ fetch = globalThis.fetch, outDir, now = new Date() }) {
  const metadata = await getJson(fetch, `${CDRAGON}/latest/content-metadata.json`);
  const version = patchOf(metadata.version);
  if (!version) throw new Error(`Community Dragon sent no patch number (version: ${metadata.version})`);

  const base = `${CDRAGON}/${version}`;
  const [tft, companions, mapSkins, damageSkins] = await Promise.all([
    getJson(fetch, `${base}/cdragon/tft/en_us.json`),
    getJson(fetch, `${base}/${PLUGIN}/companions.json`),
    getJson(fetch, `${base}/${PLUGIN}/tftmapskins.json`),
    getJson(fetch, `${base}/${PLUGIN}/tftdamageskins.json`),
  ]);

  const index = buildIndex({ version, tft, companions, mapSkins, damageSkins });
  const meta = { version, set: index.set, builtAt: now.toISOString(), count: index.entries.length };

  const dataDir = join(outDir, 'data');
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, 'index.json'), JSON.stringify({ ...meta, entries: index.entries }));
  await writeFile(join(dataDir, 'meta.json'), JSON.stringify(meta));
  return meta;
}
