import { CDRAGON, patchOf } from './cdragon.js';
import { latestDdragonVersion } from './build.js';
import { getJson } from './http.js';

/** Reads a source the site does not need to be up; null when it is down. */
async function maybe(load) {
  try {
    return await load();
  } catch {
    return null;
  }
}

/**
 * Calls the Vercel Deploy Hook when the site is out of date: Community Dragon has a new
 * live patch, a new PBE build, or Riot has a new Data Dragon version (any of these may carry
 * a new set). The build itself decides which set to show, so the cron only has to notice
 * that something changed.
 * @returns {Promise<{rebuilt: boolean, reason: string}>}
 */
export async function checkAndRebuild({ fetch, siteOrigin, deployHookUrl }) {
  const latest = patchOf((await getJson(fetch, `${CDRAGON}/latest/content-metadata.json`)).version);
  if (!latest) throw new Error('Community Dragon sent no patch number');

  // A PBE or Data Dragon that is down only means its change is noticed on a later day.
  const pbeBuild = await maybe(async () => (await getJson(fetch, `${CDRAGON}/pbe/content-metadata.json`)).version ?? null);
  const ddragonVersion = await maybe(() => latestDdragonVersion(fetch));
  // A site with no meta.json yet (first deploy failed) counts as out of date.
  const deployed = await maybe(() => getJson(fetch, `${siteOrigin}/data/meta.json`));

  let reason = null;
  if (!deployed) reason = 'site has no meta.json';
  else if (deployed.version !== latest) reason = `live patch ${deployed.version} -> ${latest}`;
  else if (pbeBuild && deployed.pbeBuild !== pbeBuild) reason = `PBE build ${deployed.pbeBuild} -> ${pbeBuild}`;
  else if (ddragonVersion && deployed.ddragonVersion !== ddragonVersion) reason = `Data Dragon ${deployed.ddragonVersion ?? 'none'} -> ${ddragonVersion}`;
  if (!reason) return { rebuilt: false, reason: 'up to date' };

  const response = await fetch(deployHookUrl, { method: 'POST' });
  if (!response.ok) throw new Error(`Deploy Hook answered ${response.status}`);
  return { rebuilt: true, reason };
}
