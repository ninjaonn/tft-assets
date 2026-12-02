import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildIndex, CDRAGON, currentSet, patchOf, setIndex } from './cdragon.js';
import { DDRAGON, DDRAGON_FILES, ddragonSetIndex } from './ddragon.js';
import { getJson } from './http.js';

const PLUGIN = 'plugins/rcp-be-lol-game-data/global/default/v1';

/** Newest Data Dragon version, e.g. "16.23.1". Riot says to always use the most recent one. */
export async function latestDdragonVersion(fetch) {
  const versions = await getJson(fetch, `${DDRAGON}/api/versions.json`);
  if (!Array.isArray(versions) || typeof versions[0] !== 'string') throw new Error('Data Dragon sent no version list');
  return versions[0];
}

/** An optional source: a failure is logged and the source is skipped, never fatal. */
async function optional(label, load) {
  try {
    return await load();
  } catch (err) {
    console.warn(`${label} skipped: ${err.message}`);
    return null;
  }
}

/**
 * Which set to show, from three sources:
 * - Community Dragon live: richest data (stats, abilities, trait text).
 * - Riot Data Dragon: official, follows the TFT patch schedule, so it can have a new set
 *   before Community Dragon does, but only names, costs, augment text and images.
 * - Community Dragon PBE: the next set during the 2-3 weeks before it launches.
 * The highest set number wins. On a tie the order above decides: live data first, then
 * the official export, then the test server. Data Dragon or PBE being down never blocks the build.
 * @returns {Promise<{channel: 'live' | 'ddragon' | 'pbe', setData: object, pbeBuild: string | null, ddragonVersion: string | null}>}
 */
export async function chooseSet({ fetch, version, liveTft }) {
  let pbeBuild = null;
  const pbe = await optional('PBE check', async () => {
    pbeBuild = (await getJson(fetch, `${CDRAGON}/pbe/content-metadata.json`)).version ?? null;
    return setIndex('pbe', await getJson(fetch, `${CDRAGON}/pbe/cdragon/tft/en_us.json`));
  });
  let ddragonVersion = null;
  const ddragon = await optional('Data Dragon check', async () => {
    ddragonVersion = await latestDdragonVersion(fetch);
    const files = await Promise.all(DDRAGON_FILES.map((f) => getJson(fetch, `${DDRAGON}/cdn/${ddragonVersion}/data/en_US/tft-${f}.json`)));
    return ddragonSetIndex({ version: ddragonVersion, cdragonVersion: version, ...Object.fromEntries(DDRAGON_FILES.map((f, i) => [f, files[i]])) });
  });

  const candidates = [
    ['live', setIndex(version, liveTft)],
    ['ddragon', ddragon],
    ['pbe', pbe],
  ].filter(([, setData]) => setData);
  const [channel, setData] = candidates.reduce((a, b) => (b[1].set.number > a[1].set.number ? b : a));
  return { channel, setData, pbeBuild, ddragonVersion };
}

/**
 * Downloads the set to show and the cosmetics and writes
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
  const { channel, setData, pbeBuild, ddragonVersion } = await chooseSet({ fetch, version, liveTft });

  const index = buildIndex({ version, setData, companions, mapSkins, damageSkins });
  const meta = { version, channel, pbeBuild, ddragonVersion, set: index.set, builtAt: now.toISOString(), count: index.entries.length };

  const dataDir = join(outDir, 'data');
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, 'index.json'), JSON.stringify({ ...meta, entries: index.entries }));
  await writeFile(join(dataDir, 'meta.json'), JSON.stringify(meta));
  return meta;
}
