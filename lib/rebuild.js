import { CDRAGON, patchOf } from './cdragon.js';
import { getJson } from './http.js';

/**
 * Calls the Vercel Deploy Hook when the site is out of date: Community Dragon has a new
 * live patch, or a new PBE build (which may carry a new set). The build itself decides
 * whether the PBE set is newer, so the cron only has to notice that something changed.
 * @returns {Promise<{rebuilt: boolean, reason: string}>}
 */
export async function checkAndRebuild({ fetch, siteOrigin, deployHookUrl }) {
  const latest = patchOf((await getJson(fetch, `${CDRAGON}/latest/content-metadata.json`)).version);
  if (!latest) throw new Error('Community Dragon sent no patch number');

  // A PBE that is down only means its change is noticed on a later day.
  let pbeBuild = null;
  try {
    pbeBuild = (await getJson(fetch, `${CDRAGON}/pbe/content-metadata.json`)).version ?? null;
  } catch {
    pbeBuild = null;
  }

  // A site with no meta.json yet (first deploy failed) counts as out of date.
  let deployed = null;
  try {
    deployed = await getJson(fetch, `${siteOrigin}/data/meta.json`);
  } catch {
    deployed = null;
  }

  let reason = null;
  if (!deployed) reason = 'site has no meta.json';
  else if (deployed.version !== latest) reason = `live patch ${deployed.version} -> ${latest}`;
  else if (pbeBuild && deployed.pbeBuild !== pbeBuild) reason = `PBE build ${deployed.pbeBuild} -> ${pbeBuild}`;
  if (!reason) return { rebuilt: false, reason: 'up to date' };

  const response = await fetch(deployHookUrl, { method: 'POST' });
  if (!response.ok) throw new Error(`Deploy Hook answered ${response.status}`);
  return { rebuilt: true, reason };
}
