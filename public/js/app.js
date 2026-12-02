import { downloadName, search } from './search.js';

const TYPES = [
  ['all', 'All'],
  ['champion', 'Champions'],
  ['trait', 'Traits'],
  ['item', 'Items'],
  ['augment', 'Augments'],
  ['littlelegend', 'Little Legends'],
  ['arena', 'Arenas'],
  ['boom', 'Booms'],
];
const PAGE = 120;

const $ = (id) => document.getElementById(id);
const state = { entries: [], byId: new Map(), query: '', type: 'all', shown: PAGE, matches: [] };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

/** URL holds q, type and id, so a search or an open asset can be shared as a link. */
function readUrl() {
  const p = new URLSearchParams(location.search);
  state.query = p.get('q') ?? '';
  state.type = TYPES.some(([t]) => t === p.get('type')) ? p.get('type') : 'all';
  return p.get('id');
}

function writeUrl(id) {
  const p = new URLSearchParams();
  if (state.query) p.set('q', state.query);
  if (state.type !== 'all') p.set('type', state.type);
  if (id) p.set('id', id);
  const qs = p.toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
}

function renderTypes() {
  const counts = new Map();
  for (const e of state.entries) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  $('types').replaceChildren(
    ...TYPES.map(([type, label]) => {
      const n = type === 'all' ? state.entries.length : (counts.get(type) ?? 0);
      const button = el('button', { type: 'button', textContent: `${label} (${n})` });
      button.setAttribute('aria-pressed', String(state.type === type));
      button.addEventListener('click', () => {
        state.type = type;
        update();
      });
      return button;
    }),
  );
}

function card(entry) {
  const image = entry.images[0];
  const placeholder = () => el('div', { className: 'noimg', textContent: '?' });
  let thumb = placeholder();
  if (image) {
    thumb = el('img', { src: image.url, alt: '', loading: 'lazy' });
    thumb.addEventListener('error', () => thumb.replaceWith(placeholder()), { once: true });
  }
  const button = el(
    'button',
    { type: 'button', className: `card type-${entry.type}${entry.cost ? ` cost-${entry.cost}` : ''}`, title: entry.id },
    thumb,
    el('span', { className: 'name', textContent: entry.name }),
  );
  button.addEventListener('click', () => openDetail(entry));
  return button;
}

function renderResults() {
  const visible = state.matches.slice(0, state.shown);
  $('results').replaceChildren(...visible.map(card));
  $('count').textContent = `${state.matches.length} result${state.matches.length === 1 ? '' : 's'}`;
  $('more').hidden = state.matches.length <= state.shown;
}

function update() {
  state.shown = PAGE;
  state.matches = search(state.entries, state.query, { type: state.type });
  renderTypes();
  renderResults();
  writeUrl(null);
}

/** Cross-origin <a download> is ignored by browsers, so fetch the image and save it as a blob. */
async function download(entry, image, button) {
  button.disabled = true;
  button.textContent = 'Downloading…';
  try {
    const response = await fetch(image.url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const url = URL.createObjectURL(await response.blob());
    el('a', { href: url, download: downloadName(entry, image) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    button.textContent = 'Download';
  } catch (err) {
    button.textContent = `Failed (${err.message})`;
  } finally {
    button.disabled = false;
  }
}

function imageBlock(entry, image) {
  const size = el('span', { className: 'muted' });
  const img = el('img', { src: image.url, alt: `${entry.name} ${image.label}` });
  img.addEventListener('load', () => { size.textContent = `${img.naturalWidth}×${img.naturalHeight}`; });
  img.addEventListener('error', () => { size.textContent = 'image not found on Community Dragon'; });
  const save = el('button', { type: 'button', textContent: 'Download' });
  save.addEventListener('click', () => download(entry, image, save));
  return el(
    'figure',
    {},
    el('a', { href: image.url, target: '_blank', rel: 'noopener' }, img),
    el('figcaption', {}, el('strong', { textContent: image.label }), ' ', size, ' ', save),
  );
}

function openDetail(entry) {
  const traits = entry.traits?.length ? el('p', { className: 'muted', textContent: `Traits: ${entry.traits.join(', ')}` }) : null;
  const details = entry.details?.length
    ? el('table', {}, ...entry.details.map(([k, v]) => el('tr', {}, el('th', { textContent: k }), el('td', { textContent: String(v) }))))
    : null;
  $('detail-body').replaceChildren(el('div', {},
    el('h2', { textContent: entry.name }),
    el('p', { className: 'muted' }, el('code', { textContent: entry.id }), ` · ${entry.type}`),
    traits,
    entry.desc ? el('p', { className: 'desc', textContent: entry.desc }) : null,
    /(^|\s)\?(\s|$|[.,%])/.test(entry.desc ?? '')
      ? el('p', { className: 'muted', textContent: '? = a value the game calculates during play; Community Dragon does not publish it.' })
      : null,
    details,
    entry.images.length ? el('div', { className: 'images' }, ...entry.images.map((image) => imageBlock(entry, image))) : el('p', { textContent: 'No images.' }),
  ));
  writeUrl(entry.id);
  if (!$('detail').open) $('detail').showModal();
}

async function main() {
  const openId = readUrl();
  $('query').value = state.query;

  let data;
  try {
    const response = await fetch('/data/index.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
  } catch (err) {
    $('status').textContent = `Could not load the asset index (${err.message}). Run npm run build first.`;
    return;
  }

  state.entries = data.entries;
  state.byId = new Map(data.entries.map((e) => [e.id, e]));
  const source = { pbe: ' (PBE)', ddragon: ` (Data Dragon ${data.ddragonVersion})` }[data.channel] ?? '';
  $('status').textContent = `Set ${data.set.number}${source} · live patch ${data.version} · updated ${new Date(data.builtAt).toLocaleDateString()}`;
  $('pbe-banner').hidden = data.channel !== 'pbe';
  $('ddragon-banner').hidden = data.channel !== 'ddragon';

  $('query').addEventListener('input', () => {
    state.query = $('query').value;
    update();
  });
  $('more').addEventListener('click', () => {
    state.shown += PAGE;
    renderResults();
  });
  $('detail').addEventListener('close', () => writeUrl(null));

  update();
  const entry = openId && state.byId.get(openId);
  if (entry) openDetail(entry);
}

main();
