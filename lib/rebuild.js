import { CDRAGON, patchOf } from './cdragon.js';
import { getJson } from './http.js';

/**
 * Calls the Vercel Deploy Hook only when Community Dragon's latest patch differs
 * from the patch the live site was built from.
 * @returns {Promise<{rebuilt: boolean, deployed: string | null, latest: string}>}
 */
export async function checkAndRebuild({ fetch, siteOrigin, deployHookUrl }) {
  const latest = patchOf((await getJson(fetch, `${CDRAGON}/latest/content-metadata.json`)).version);
  if (!latest) throw new Error('Community Dragon sent no patch number');

  // A site with no meta.json yet (first deploy failed) counts as out of date.
  let deployed = null;
  try {
    deployed = (await getJson(fetch, `${siteOrigin}/data/meta.json`)).version ?? null;
  } catch {
    deployed = null;
  }
  if (deployed === latest) return { rebuilt: false, deployed, latest };

  const response = await fetch(deployHookUrl, { method: 'POST' });
  if (!response.ok) throw new Error(`Deploy Hook answered ${response.status}`);
  return { rebuilt: true, deployed, latest };
}
