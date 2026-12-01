import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildIndex, CDRAGON, currentSet, patchOf } from './cdragon.js';
import { getJson } from './http.js';

const PLUGIN = 'plugins/rcp-be-lol-game-data/global/default/v1';

/**
 * Which set to show. Live wins unless the PBE already runs a higher-numbered set,
 * which happens for the 2-3 weeks before a new set launches. A PBE that is down or
 * sends broken data never blocks the build: the live set is used.
 * @returns {{channel: 'live' | 'pbe', tft: any, pbeBuild: string | null}}
 */
export async function chooseSet({ fetch, liveTft }) {
  let pbeBuild = null;
  try {
    pbeBuild = (await getJson(fetch, `${CDRAGON}/pbe/content-metadata.json`)).version ?? null;
    const pbeTft = await getJson(fetch, `${CDRAGON}/pbe/cdragon/tft/en_us.json`);
    if (currentSet(pbeTft).number > currentSet(liveTft).number) return { channel: 'pbe', tft: pbeTft, pbeBuild };
  } catch (err) {
    console.warn(`PBE check skipped: ${err.message}`);
  }
  return { channel: 'live', tft: liveTft, pbeBuild };
}

/**
 * Downloads the set to show and the cosmetics from Community Dragon and writes
 * <outDir>/data/index.json (everything the page searches) and
 * <outDir>/data/meta.json (small, read by the rebuild cron).
 * Live URLs are pinned to one patch number, so data and images always match.
 * PBE has no pinned folders, so a PBE set links to /pbe/.
 */
export async function buildSite({ fetch = globalThis.fetch, outDir, now = new Date() }) {
  const metadata = await getJson(fetch, `${CDRAGON}/latest/content-metadata.json`);
  const version = patchOf(metadata.version);
  if (!version) throw new Error(`Community Dragon sent no patch number (version: ${metadata.version})`);

  const base = `${CDRAGON}/${version}`;
  const [liveTft, companions, mapSkins, damageSkins] = await Promise.all([
    getJson(fetch, `${base}/cdragon/tft/en_us.json`),
    getJson(fetch, `${base}/${PLUGIN}/companions.json`),
    getJson(fetch, `${base}/${PLUGIN}/tftmapskins.json`),
    getJson(fetch, `${base}/${PLUGIN}/tftdamageskins.json`),
  ]);
  const { channel, tft, pbeBuild } = await chooseSet({ fetch, liveTft });

  const index = buildIndex({ version, setVersion: channel === 'pbe' ? 'pbe' : version, tft, companions, mapSkins, damageSkins });
  const meta = { version, channel, pbeBuild, set: index.set, builtAt: now.toISOString(), count: index.entries.length };

  const dataDir = join(outDir, 'data');
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, 'index.json'), JSON.stringify({ ...meta, entries: index.entries }));
  await writeFile(join(dataDir, 'meta.json'), JSON.stringify(meta));
  return meta;
}
