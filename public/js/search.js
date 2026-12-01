// Search used by the page (and by the tests). No DOM here.

/** "Kai'Sa" -> "kaisa", "TFT17_Jinx" -> "tft17jinx": case, accents, spaces and punctuation are ignored. */
export function normalize(text) {
  return (text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Exact name or id first, then names that start with the query, then names that
 * contain it, then ids that contain it. Ties sort by name.
 * @param {{id: string, type: string, name: string}[]} entries
 * @param {string} query
 * @param {{type?: string}} options type "all" (default) or one entry type
 */
export function search(entries, query, { type = 'all' } = {}) {
  const pool = type === 'all' ? entries : entries.filter((e) => e.type === type);
  const q = normalize(query);
  if (!q) return [...pool].sort(browseOrder);

  const ranked = [];
  for (const entry of pool) {
    const name = normalize(entry.name);
    const id = normalize(entry.id);
    let rank = -1;
    if (name === q || id === q) rank = 0;
    else if (name.startsWith(q)) rank = 1;
    else if (name.includes(q)) rank = 2;
    else if (id.includes(q)) rank = 3;
    if (rank >= 0) ranked.push({ rank, entry });
  }
  ranked.sort((a, b) => a.rank - b.rank || byName(a.entry, b.entry));
  return ranked.map((r) => r.entry);
}

function byName(a, b) {
  return a.name.localeCompare(b.name);
}

const TYPE_ORDER = ['champion', 'trait', 'item', 'augment', 'littlelegend', 'arena', 'boom'];
const typeRank = (t) => (TYPE_ORDER.includes(t) ? TYPE_ORDER.indexOf(t) : TYPE_ORDER.length);

/** With no query: champions first, by cost, then the other types; each by name. */
function browseOrder(a, b) {
  return typeRank(a.type) - typeRank(b.type) || (a.cost ?? 0) - (b.cost ?? 0) || byName(a, b);
}

/** "TFT17_Jinx" + "Splash" -> "TFT17_Jinx-splash.png", safe as a file name. */
export function downloadName(entry, image) {
  const safe = (s) => s.replace(/[^A-Za-z0-9_-]+/g, '_');
  return `${safe(entry.id)}-${safe(image.label).toLowerCase()}.png`;
}
