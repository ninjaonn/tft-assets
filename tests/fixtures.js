// Small hand-made copies of Community Dragon's JSON shapes (checked against patch 16.23).

export const VERSION = '16.23';

export function tftJson() {
  const champ = (apiName, name, cost, extra = {}) => ({
    apiName,
    name,
    cost,
    traits: ['Riftbeast'],
    tileIcon: `assets/characters/${apiName.toLowerCase()}/hud/${apiName.toLowerCase()}_square.tex`,
    squareIcon: `assets/ux/tft/championsplashes/${apiName.toLowerCase()}_mobile.tex`,
    icon: `assets/ux/tft/championsplashes/${apiName.toLowerCase()}.tex`,
    ability: { name: 'Belchy Bubble', desc: 'Deal @Damage@ %i:scaleAP% magic damage.', icon: 'None', variables: [{ name: 'Damage', value: [0, 100, 150, 225, 400] }] },
    stats: { hp: 550, damage: 30, armor: 30, magicResist: 30, attackSpeed: 0.699999988079071, range: 4, initialMana: 0, mana: 45 },
    ...extra,
  });
  return {
    sets: {},
    items: [
      { apiName: 'TFT_Item_BFSword', name: 'B.F. Sword', desc: '+@AD*100@% Attack Damage', effects: { AD: 0.1 }, icon: 'assets/maps/tft/icons/items/bfsword.tex' },
      { apiName: 'DA_18_Augment_A', name: 'Big Grab Bag', desc: 'Gain @NumItems@ items.', effects: { NumItems: 3 }, isAugment: true, icon: 'assets/maps/tft/icons/augments/hexcore/biggrabbag_ii.tex' },
      { apiName: 'DA_18_Augment_A_Copy', name: 'Big Grab Bag', desc: 'Gain @NumItems@ items.', effects: { NumItems: 3 }, isAugment: true, icon: 'assets/maps/tft/icons/augments/hexcore/biggrabbag_ii.tex' },
      { apiName: 'TFT17_OldItem', name: 'Old Item', desc: '', icon: 'assets/old.tex' },
    ],
    setData: [
      { number: 17, mutator: 'TFTSet17', name: 'Set17', champions: [champ('TFT17_Jinx', 'Jinx', 4)], traits: [], items: ['TFT17_OldItem'], augments: [] },
      {
        number: 18,
        mutator: 'TFTSet18',
        name: 'Set10',
        champions: [
          champ('DA_Gromp18_AP', 'Gromp', 2, { icon: '{f3b734c3102f71ed}' }),
          champ('TFT18_KaiSa', "Kai'Sa", 5),
        ],
        traits: [
          {
            apiName: 'TFT18_Riftbeast',
            name: 'Riftbeast',
            desc: 'Beasts gain Armor.<br><br><expandRow>(@MinUnits@) @Armor@ Armor</expandRow>',
            icon: 'assets/ux/traiticons/trait_icon_18_riftbeast.tex',
            effects: [
              { minUnits: 2, maxUnits: 3, variables: { Armor: 20 } },
              { minUnits: 4, maxUnits: 25000, variables: { Armor: 50 } },
            ],
          },
        ],
        items: ['TFT_Item_BFSword', 'DA_18_Augment_A'],
        augments: ['DA_18_Augment_A', 'DA_18_Augment_A_Copy'],
      },
      { number: 19, mutator: 'TFTSet19_PVEMODE', name: 'Set19', champions: [], traits: [], items: [], augments: [] },
      { number: 18, mutator: 'TFTSet18_PAIRS', name: 'Set10', champions: [], traits: [], items: [], augments: [] },
    ],
  };
}

export const companions = [
  { itemId: 13019, name: 'Dragon Dancer Ossia', description: 'Dances.', speciesName: 'Ossia', rarity: 'Legendary', level: 1, loadoutsIcon: '/lol-game-data/assets/ASSETS/Loadouts/Companions/Tooltip_AkaliDragon_Tier1.png' },
];
export const mapSkins = [
  { itemId: 1027, name: 'Biosphere Central', description: '', groupName: 'Space Gods', rarity: 'Default', loadoutsIcon: '/lol-game-data/assets/ASSETS/Loadouts/TFTMapSkins/Square_Battlefield_Lg_Astronaut.png' },
];
export const damageSkins = [
  { itemId: 33003, name: 'Abyssal Chasm', description: '', groupName: '', rarity: 'Epic', level: 3, loadoutsIcon: '/lol-game-data/assets/ASSETS/Loadouts/TFTDamageSkins/boom_abyssal_chasm_3.png' },
];

/** Data Dragon tft-*.json files (Set 19.1 format) whose ids carry set number `set`. */
export function ddragonFiles(set) {
  const img = (group, full, extra = {}) => ({ full, group, ...extra });
  const data = (entries) => ({ type: 'tft', version: '16.23.1', data: Object.fromEntries(entries.map((e) => [e.id, e])) });
  return {
    champion: data([
      { id: `DA_${set}_Ahri`, name: 'Ahri', tier: 4, cost: 4, image: img('tft-champion', `DA_${set}_Ahri_Splash.png`, { icon: `DA_${set}_Ahri.png` }) },
      { id: `DA_Ashe${set}`, name: 'Ashe', tier: 1, cost: 1, image: img('tft-champion', `DA_Ashe${set}_Splash.png`, { icon: `DA_Ashe${set}.png` }) },
      { id: 'DA_17_Leftover', name: 'Leftover', tier: 1, cost: 1, image: img('tft-champion', 'DA_17_Leftover.png') },
    ]),
    trait: data([{ id: `DA_Arcanist${set}`, name: 'Arcanist', image: img('tft-trait', `DA_Arcanist${set}.png`) }]),
    item: data([{ id: 'DA_BFSword', name: 'B.F. Sword', image: img('tft-item', 'DA_BFSword.png') }]),
    augments: data([
      { id: 'DA_18_FOURcing', name: 'FOURcing', description: 'Gain a random 4-cost champion.', image: img('tft-augment', 'DA_18_FOURcing.png') },
      { id: 'DA_GlassCannon', name: 'Glass Cannon', description: 'Your team deals 13% more <b>damage</b>.', image: img('tft-augment', 'DA_GlassCannon.png') },
    ]),
  };
}

/** A fetch that answers from a URL -> body map and records every call. */
export function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET' });
    for (const [match, body] of Object.entries(routes)) {
      if (String(url).includes(match)) {
        if (body instanceof Error) throw body;
        if (typeof body === 'number') return new Response('', { status: body });
        return new Response(JSON.stringify(body), { status: 200 });
      }
    }
    return new Response('not found', { status: 404 });
  };
  return { fetch, calls };
}
