// Turns Riot's Data Dragon TFT JSON into the same entries cdragon.js makes.
// Data Dragon updates on the TFT patch schedule, sometimes before Community Dragon,
// but it only has names, costs, augment text and images: no stats, abilities or trait text.
// https://developer.riotgames.com/docs/tft#data-dragon
import { plainText, pluginAssetUrl } from './cdragon.js';
import { SKIN_SPLASHES } from './skin-splashes.js';

export const DDRAGON = 'https://ddragon.leagueoflegends.com';

export const DDRAGON_FILES = ['champion', 'trait', 'item', 'augments'];

/** The set number an id belongs to: "DA_19_Ahri", "DA_Ashe19", "DA_Akali_TrueDamage19_UniqueTrait" -> 19. */
export function setNumberOfId(id) {
  const m = /[A-Za-z_](\d+)(?=_|$)/.exec(id ?? '');
  return m ? Number(m[1]) : null;
}

/** Data Dragon has no set field, so the set is the number most champion ids carry. */
export function ddragonSetNumber(champions) {
  const counts = new Map();
  for (const id of Object.keys(champions?.data ?? {})) {
    const n = setNumberOfId(id);
    if (n != null) counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  if (counts.size === 0) throw new Error('Data Dragon champion ids carry no set number');
  return [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** Riot: when image.full is empty, do not construct or request an image URL. */
function imageUrl(version, image, file) {
  return file && image?.group ? `${DDRAGON}/cdn/${version}/img/${image.group}/${file}` : null;
}

function images(pairs) {
  const seen = new Set();
  return pairs.filter(([, url]) => url && !seen.has(url) && seen.add(url)).map(([label, url]) => ({ label, url }));
}

/** Keeps assets of this set and set-less ones (shared items and augments), drops leftovers from older sets. */
const ofSet = (number) => (x) => {
  const n = setNumberOfId(x.id);
  return n == null || n === number;
};

/**
 * @param {{version: string, cdragonVersion: string, champion: any, trait: any, item: any, augments: any, skinSplashes?: object}} input
 *   `version` is the Data Dragon version, e.g. "16.23.1"; `cdragonVersion` is the Community Dragon
 *   live patch that the 1280x720 skin splashes in `skinSplashes` link to; the others are the tft-*.json files.
 * @returns {{set: {number: number, name: string, mutator: null}, entries: object[]}}
 */
export function ddragonSetIndex({ version, cdragonVersion, champion, trait, item, augments, skinSplashes = SKIN_SPLASHES }) {
  const number = ddragonSetNumber(champion);
  const values = (file) => Object.values(file?.data ?? {}).filter(ofSet(number));

  const entries = [
    ...values(champion).map((c) => {
      const skin = skinSplashes[c.id];
      return {
        id: c.id, type: 'champion', name: c.name ?? c.id, cost: c.cost, traits: [], desc: '',
        details: [['Cost', c.cost], ['Splash art', skin?.skin]].filter(([, v]) => v != null),
        images: images([
          ['Square', imageUrl(version, c.image, c.image?.icon)],
          ['Splash', imageUrl(version, c.image, c.image?.full)],
          ['Skin splash', skin && pluginAssetUrl(cdragonVersion, skin.splash)],
        ]),
      };
    }),
    ...values(trait).map((t) => ({
      id: t.id, type: 'trait', name: t.name ?? t.id, desc: '', details: [],
      images: images([['Icon', imageUrl(version, t.image, t.image?.full)]]),
    })),
    ...[['item', item], ['augment', augments]].flatMap(([type, file]) => values(file).map((i) => ({
      id: i.id, type, name: i.name ?? i.id, desc: plainText(i.description), details: [],
      images: images([['Icon', imageUrl(version, i.image, i.image?.full)]]),
    }))),
  ];
  return { set: { number, name: `Set${number}`, mutator: null }, entries };
}
