// Turns Community Dragon's raw JSON into one flat list of searchable assets.
// Pure functions only: build.js does the downloading.

export const CDRAGON = 'https://raw.communitydragon.org';

/** "16.23.8418428+branch..." -> "16.23" */
export function patchOf(metadataVersion) {
  const m = /^(\d+\.\d+)/.exec(metadataVersion ?? '');
  return m ? m[1] : null;
}

/**
 * "assets/ux/tft/x.tex" -> https://raw.communitydragon.org/<version>/game/assets/ux/tft/x.png
 * Community Dragon writes "None" or an unresolved hash like "{f3b734c3102f71ed}" when a unit
 * has no such image, so anything that is not an assets/ path has no URL.
 */
export function gameAssetUrl(version, path) {
  if (typeof path !== 'string' || !/^assets\//i.test(path)) return null;
  return `${CDRAGON}/${version}/game/${path.toLowerCase().replace(/\.(tex|dds)$/, '.png')}`;
}

const PLUGIN_PREFIX = '/lol-game-data/assets/';

/** "/lol-game-data/assets/ASSETS/Loadouts/x.png" -> .../plugins/rcp-be-lol-game-data/global/default/assets/loadouts/x.png */
export function pluginAssetUrl(version, path) {
  if (typeof path !== 'string' || !path.toLowerCase().startsWith(PLUGIN_PREFIX)) return null;
  return `${CDRAGON}/${version}/plugins/rcp-be-lol-game-data/global/default/${path.slice(PLUGIN_PREFIX.length).toLowerCase()}`;
}

/**
 * The live set is the highest-numbered set whose mutator is exactly "TFTSet<number>".
 * Modes such as TFTSet17_PAIRS or TFTSet16_PVEMODE are variants, not the live set.
 */
export function currentSet(tft) {
  const sets = (tft.setData ?? []).filter((s) => s.mutator === `TFTSet${s.number}`);
  if (sets.length === 0) throw new Error('Community Dragon lists no TFTSet<number> set');
  return sets.reduce((a, b) => (b.number > a.number ? b : a));
}

function formatNumber(n) {
  return String(Math.round(n * 100) / 100);
}

/** One value, or "a/b/c" for a per-star array (stars 1-3). */
function formatValue(value, multiplier) {
  if (typeof value === 'number') return formatNumber(value * multiplier);
  if (Array.isArray(value)) {
    const stars = value.length > 3 ? value.slice(1, 4) : value;
    return stars.map((v) => formatNumber(v * multiplier)).join('/');
  }
  return null;
}

/**
 * Community Dragon keys a variable it has no name for by "{<FNV-1a 32 of the lowercased name>}",
 * e.g. StonebarkTreeBonusHealth -> "{b027c2f9}".
 */
export function binHash(name) {
  let h = 0x811c9dc5;
  for (const ch of name.toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `{${h.toString(16).padStart(8, '0')}}`;
}

/**
 * Game tooltip markup -> plain text. "@Damage*100@" is filled from `vars`
 * (names match case-insensitively, or by their hash). A name with no value becomes "?",
 * which happens for values the game computes at runtime, like MagicDamageCalc.
 */
export function plainText(desc, vars = {}) {
  if (!desc) return '';
  const lower = new Map(Object.entries(vars).map(([k, v]) => [k.toLowerCase(), v]));
  const lookup = (name) => lower.get(name.toLowerCase()) ?? lower.get(binHash(name));
  return desc
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/@([^@*\s]+)(?:\*(-?\d+(?:\.\d+)?))?@/g, (_, name, mul) => formatValue(lookup(name), mul ? Number(mul) : 1) ?? '?')
    .replace(/%i:[A-Za-z]+%/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\\n/g, '\n')
    .replace(/\r/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+:/g, ':')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Labeled images, without missing or repeated URLs. */
function images(pairs) {
  const seen = new Set();
  const out = [];
  for (const [label, url] of pairs) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ label, url });
  }
  return out;
}

function champion(version, c) {
  const vars = Object.fromEntries((c.ability?.variables ?? []).map((v) => [v.name, v.value]));
  const ability = c.ability?.name ? `${c.ability.name}: ${plainText(c.ability.desc, vars)}` : '';
  const s = c.stats ?? {};
  return {
    id: c.apiName,
    type: 'champion',
    name: c.name ?? c.apiName,
    cost: c.cost,
    traits: c.traits ?? [],
    desc: ability,
    details: [
      ['Cost', c.cost],
      ['Health', s.hp],
      ['Mana', s.initialMana != null && s.mana != null ? `${s.initialMana}/${s.mana}` : null],
      ['Attack damage', s.damage],
      ['Attack speed', s.attackSpeed != null ? formatNumber(s.attackSpeed) : null],
      ['Armor', s.armor],
      ['Magic resist', s.magicResist],
      ['Range', s.range],
    ].filter(([, v]) => v != null),
    images: images([
      ['Square', gameAssetUrl(version, c.tileIcon)],
      ['Team planner', gameAssetUrl(version, c.squareIcon)],
      ['Splash', gameAssetUrl(version, c.icon)],
      ['Ability', gameAssetUrl(version, c.ability?.icon)],
    ]),
  };
}

/**
 * Trait text, filled per breakpoint the way the game does it: the n-th <row> uses the
 * n-th effect, and one <expandRow> is repeated once for every effect.
 */
function traitText(t) {
  const effects = t.effects ?? [];
  const varsOf = (e) => ({ ...e?.variables, MinUnits: e?.minUnits, MaxUnits: e?.maxUnits });
  let n = 0;
  const desc = (t.desc ?? '')
    .replace(/<row>([\s\S]*?)<\/row>/g, (_, row) => plainText(row, varsOf(effects[n++])))
    .replace(/<expandRow>([\s\S]*?)<\/expandRow>/, (_, row) => effects.map((e) => plainText(row, varsOf(e))).join('<br>'));
  return plainText(desc, varsOf(effects[0]));
}

function trait(version, t) {
  const breakpoints = (t.effects ?? []).map((e) => e.minUnits).filter((n) => n != null);
  return {
    id: t.apiName,
    type: 'trait',
    name: t.name ?? t.apiName,
    desc: traitText(t),
    details: breakpoints.length ? [['Breakpoints', breakpoints.join(' / ')]] : [],
    images: images([['Icon', gameAssetUrl(version, t.icon)]]),
  };
}

function item(version, i, isAugment) {
  return {
    id: i.apiName,
    type: isAugment ? 'augment' : 'item',
    name: i.name ?? i.apiName,
    desc: plainText(i.desc, i.effects ?? {}),
    details: [],
    images: images([['Icon', gameAssetUrl(version, i.icon)]]),
  };
}

function cosmetic(version, type, c, group) {
  return {
    id: `${type}:${c.itemId ?? c.contentId}`,
    type,
    name: c.name,
    desc: c.description ?? '',
    details: [
      ['Group', group],
      ['Rarity', c.rarity],
      ['Level', c.level],
    ].filter(([, v]) => v != null && v !== ''),
    images: images([['Icon', pluginAssetUrl(version, c.loadoutsIcon)]]),
  };
}

/** Keeps the first asset per type + name + first image, so one augment listed under several ids shows once. */
function dedupe(entries) {
  const seen = new Set();
  return entries.filter((e) => {
    const key = `${e.type}|${e.name}|${e.images[0]?.url ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The set's champions, traits, items and augments. `setVersion` is where the data came
 * from: a live patch, or "pbe" when the PBE runs a newer set than live.
 * @returns {{set: {number: number, name: string, mutator: string}, entries: object[]}}
 */
export function setIndex(setVersion, tft) {
  const set = currentSet(tft);
  const itemsById = new Map((tft.items ?? []).map((i) => [i.apiName, i]));
  const augmentIds = new Set(set.augments ?? []);

  const setItems = [];
  for (const id of new Set([...(set.items ?? []), ...augmentIds])) {
    const i = itemsById.get(id);
    if (i) setItems.push(item(setVersion, i, i.isAugment === true || augmentIds.has(id)));
  }

  return {
    set: { number: set.number, name: set.name, mutator: set.mutator },
    entries: [...(set.champions ?? []).map((c) => champion(setVersion, c)), ...(set.traits ?? []).map((t) => trait(setVersion, t)), ...setItems],
  };
}

/**
 * `version` is the live patch, used for cosmetics. The set comes from `setData` (already
 * built, e.g. from Data Dragon), or else from Community Dragon's `tft` JSON.
 * @param {{version: string, setVersion?: string, tft?: any, setData?: {set: object, entries: object[]}, companions?: any[], mapSkins?: any[], damageSkins?: any[]}} input
 * @returns {{version: string, set: object, entries: object[]}}
 */
export function buildIndex({ version, setVersion = version, tft, setData = setIndex(setVersion, tft), companions = [], mapSkins = [], damageSkins = [] }) {
  const entries = dedupe([
    ...setData.entries,
    ...companions.map((c) => cosmetic(version, 'littlelegend', c, c.speciesName)),
    ...mapSkins.map((c) => cosmetic(version, 'arena', c, c.groupName)),
    ...damageSkins.map((c) => cosmetic(version, 'boom', c, c.groupName)),
  ]);

  return { version, set: setData.set, entries };
}
