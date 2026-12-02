/**
 * The front page (index.html): the world's headlines, read from a JSON file that
 * tools/news/fetch.mjs writes from the newsrooms' RSS feeds. The live copy is on the repo's news-data
 * branch (refreshed every 30 minutes by .github/workflows/news.yml); the copy shipped with the site
 * (news/latest.json, written at deploy) stands in when the live one can't be reached.
 */
import './news.css';

interface Story {
  t: string; // headline
  u: string; // link to the original
  s: string; // summary
  i: string; // picture
  d: number; // published (ms)
  src: string;
  sec: string;
  r: number; // its place in the newsroom's own feed (0 = their top story)
}
interface Feed {
  updated: number;
  stories: Story[];
}

const LIVE = 'https://raw.githubusercontent.com/reidwcoleman/ApexGP/news-data/latest.json';
const SHIPPED = './news/latest.json';

const SECTIONS: [id: string, name: string][] = [
  ['top', 'Top Stories'],
  ['world', 'World'],
  ['us', 'U.S.'],
  ['business', 'Business'],
  ['tech', 'Technology'],
  ['science', 'Science & Health'],
  ['sport', 'Sport'],
];
const NAME = Object.fromEntries(SECTIONS);

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

let feed: Feed | null = null;

const ago = (d: number) => {
  if (!d) return '';
  const m = Math.max(0, Math.round((Date.now() - d) / 60000));
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const days = Math.round(h / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
};

/** how strongly a story leads: the newsroom's own order, discounted as it ages */
const weight = (s: Story) => s.r + (Date.now() - s.d) / 3600e3 / 1.5;

const meta = (s: Story, sec = false) =>
  `<p class="meta">${sec ? `<b>${esc(NAME[s.sec] ?? s.sec)}</b>` : ''}<span>${esc(s.src)}</span><time datetime="${new Date(s.d).toISOString()}">${ago(s.d)}</time></p>`;

const pic = (s: Story, cls = '') =>
  s.i ? `<figure class="pic ${cls}"><img src="${esc(s.i)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" /></figure>` : '';

const link = (s: Story, inner: string, cls = '') => `<a class="story ${cls}" href="${esc(s.u)}" target="_blank" rel="noopener">${inner}</a>`;

const lead = (s: Story) =>
  link(s, `${pic(s, 'wide')}<div class="txt"><h1>${esc(s.t)}</h1><p class="sum">${esc(s.s)}</p>${meta(s, true)}</div>`, 'lead');
const card = (s: Story, sec = false) => link(s, `${pic(s)}<h3>${esc(s.t)}</h3>${s.s ? `<p class="sum">${esc(s.s)}</p>` : ''}${meta(s, sec)}`, 'card');
const line = (s: Story, sec = false) => link(s, `<h4>${esc(s.t)}</h4>${meta(s, sec)}`, 'line');

function topPage(all: Story[]) {
  const used = new Set<Story>();
  const take = (list: Story[], n: number) => {
    const out = list.filter((s) => !used.has(s)).slice(0, n);
    out.forEach((s) => used.add(s));
    return out;
  };
  // (the lead and its column name one story once: a second outlet's take on it waits for the sections)
  const STOP = new Set(['about', 'after', 'again', 'their', 'there', 'which', 'while', 'would', 'could', 'says', 'said', 'with', 'from', 'over', 'into', 'what', 'world', 'first', 'years', 'people']);
  const words = (s: Story) => new Set(s.t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)));
  const front: Set<string>[] = [];
  const fresh = (s: Story) => {
    const w = words(s);
    if (front.some((f) => [...w].filter((x) => f.has(x)).length >= 2)) return false;
    front.push(w);
    return true;
  };
  const recent = all.filter((s) => Date.now() - s.d < 20 * 3600e3);
  const pool = (recent.length > 12 ? recent : all).slice().sort((a, b) => weight(a) - weight(b));
  const hero = pool.find((s) => s.i && (s.sec === 'world' || s.sec === 'us') && fresh(s));
  if (hero) used.add(hero);
  const side: Story[] = [];
  for (const s of pool) if (side.length < 4 && s.sec !== 'sport' && !used.has(s) && fresh(s)) side.push(s);
  side.forEach((s) => used.add(s));
  const latest = take(all, 8);

  let html = `<section class="front">${hero ? lead(hero) : ''}<div class="side"><h2 class="kick">Also leading</h2>${side
    .map((s, i) => (i === 0 ? card(s, true) : line(s, true)))
    .join('')}</div></section>`;
  html += `<section class="latest"><h2 class="kick">Latest</h2><div class="ticks">${latest
    .map((s) => link(s, `<time>${new Date(s.d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time><span>${esc(s.t)}</span><em>${esc(NAME[s.sec] ?? '')}</em>`, 'tick'))
    .join('')}</div></section>`;
  html += `<section class="blocks">${SECTIONS.slice(1)
    .map(([id, name]) => {
      const list = all.filter((s) => s.sec === id).sort((a, b) => weight(a) - weight(b));
      const top = take(list.filter((s) => s.i), 1);
      const rest = take(list, 4);
      if (!top.length && !rest.length) return '';
      return `<div class="block"><h2 class="kick"><a href="#${id}">${esc(name)} <span aria-hidden="true">→</span></a></h2>${top.map((s) => card(s)).join('')}${rest.map((s) => line(s)).join('')}</div>`;
    })
    .join('')}</section>`;
  return html;
}

function sectionPage(id: string, all: Story[]) {
  const list = all.filter((s) => s.sec === id);
  if (!list.length) return `<p class="empty">No ${esc(NAME[id] ?? id)} stories right now. Check back soon.</p>`;
  const ranked = list.slice().sort((a, b) => weight(a) - weight(b));
  const hero = ranked.find((s) => s.i) ?? ranked[0];
  const rest = ranked.filter((s) => s !== hero);
  const withPic = rest.filter((s) => s.i).slice(0, 9);
  const others = rest.filter((s) => !withPic.includes(s)).sort((a, b) => b.d - a.d);
  return `<h2 class="sechead">${esc(NAME[id] ?? id)}</h2>
    <section class="front solo">${lead(hero)}</section>
    <section class="grid">${withPic.map((s) => card(s)).join('')}</section>
    ${others.length ? `<section class="more"><h2 class="kick">More ${esc(NAME[id] ?? '')}</h2><div class="cols">${others.map((s) => line(s)).join('')}</div></section>` : ''}`;
}

function render() {
  const id = location.hash.slice(1) || 'top';
  const sec = NAME[id] ? id : 'top';
  $('#secs').innerHTML = SECTIONS.map(([k, n]) => `<a href="${k === 'top' ? './' : '#' + k}"${k === sec ? ' aria-current="page"' : ''}>${n}</a>`).join('');
  if (!feed) return;
  $('#main').innerHTML = sec === 'top' ? topPage(feed.stories) : sectionPage(sec, feed.stories);
  // a picture that won't load takes its frame with it
  for (const img of document.querySelectorAll<HTMLImageElement>('#main .pic img'))
    img.addEventListener('error', () => img.parentElement?.remove(), { once: true });
  stamp();
  document.title = sec === 'top' ? "News Hub: the world's news, as it happens" : `${NAME[sec]} · News Hub`;
}

function stamp() {
  if (feed) $('#updated').textContent = `Updated ${ago(feed.updated).toLowerCase()}`;
  for (const t of document.querySelectorAll<HTMLTimeElement>('.meta time')) t.textContent = ago(Date.parse(t.dateTime));
}

async function get(url: string): Promise<Feed | null> {
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    const r = await fetch(url, { signal: ac.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!r.ok) return null;
    const j = (await r.json()) as Feed;
    return Array.isArray(j?.stories) && j.stories.length ? j : null;
  } catch {
    return null;
  }
}

async function load() {
  // (the live file's address changes every 5 minutes, so GitHub's cache never serves an old one for long)
  const [live, shipped] = await Promise.all([get(`${LIVE}?v=${Math.floor(Date.now() / 300e3)}`), get(SHIPPED)]);
  const best = [live, shipped].filter((f): f is Feed => !!f).sort((a, b) => b.updated - a.updated)[0];
  if (!best) {
    if (!feed) $('#main').innerHTML = `<p class="empty">The news couldn't be reached just now. <a href="./">Try again</a></p>`;
    return;
  }
  if (feed && best.updated === feed.updated) return;
  feed = best;
  render();
}

$('#today').textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0 });
});
render();
load();
setInterval(load, 10 * 60e3);
setInterval(stamp, 60e3);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') load();
});
