/**
 * The front page (index.html): Sports Hub, the day's sports stories and live scores.
 *
 * Stories come from one JSON file that tools/news/fetch.mjs writes (ESPN, BBC Sport, Sky Sports; the
 * grim ones left out). The live copy is on the repo's news-data branch, refreshed every 30 minutes by
 * .github/workflows/news.yml; the copy shipped with the site (news/latest.json) stands in when the live
 * one can't be reached. Scores are read straight from ESPN's scoreboards, which allow any site.
 *
 * Sports Hub's own stories (stories/*.html) are listed in OWN below and take their place among the others.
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
  own?: boolean; // one of ours (stories/*.html): opens here, not in a new tab
}
interface Feed {
  updated: number;
  stories: Story[];
  scores?: Game[];
}
interface Side {
  abbr: string;
  logo: string;
  score: string;
  win: boolean;
}
interface Game {
  sec: string;
  league: string;
  state: 'pre' | 'in' | 'post';
  detail: string;
  when: number;
  link: string;
  away: Side;
  home: Side;
}

const LIVE = atob('aHR0cHM6Ly9yYXcuZ2l0aHVidXNlcmNvbnRlbnQuY29tL3JlaWR3Y29sZW1hbi9BcGV4R1AvbmV3cy1kYXRhL2xhdGVzdC5qc29u'); // (the live copy, on the repo's news-data branch)
const SHIPPED = './news/latest.json';

// our own stories: a page in stories/, a picture in public/stories/, and a line here
const OWN: Story[] = [
  {
    t: 'Green Level scored 81 goals. Penalties ended it.',
    u: './stories/green-level-soccer.html',
    s: 'The Gators started 10-0-1, their senior striker finished with 50 career goals, and a home playoff night in Cary came down to a shootout.',
    i: './stories/green-level-soccer-card.jpg',
    d: Date.parse('2026-12-16T15:54:00Z'),
    src: 'Sports Hub',
    sec: 'football',
    r: 0,
    own: true,
  },
];
/** ours lead their sport for two weeks (the feeds' stories are gone after four days) */
const fresh = (s: Story) => !!s.own && Date.now() - s.d < 14 * 86400e3;
const byWeight = (a: Story, b: Story) => Number(fresh(b)) - Number(fresh(a)) || weight(a) - weight(b);

// each sport: its name, its colour and its glyph, the same everywhere on the page
const I = (d: string) => `<svg class="gl" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const SPORTS: { id: string; name: string; c: string; g: string }[] = [
  { id: 'top', name: 'Top', c: 'var(--acc)', g: I('<path d="M12 3.5l2.4 5.3 5.8.6-4.3 3.9 1.2 5.7L12 16.1 6.9 19l1.2-5.7-4.3-3.9 5.8-.6z"/>') },
  { id: 'football', name: 'Football', c: '#1f9d55', g: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 8l3.3 2.4-1.3 3.9h-4L8.7 10.4z"/><path d="M12 8V3.5M15.3 10.4l4.1-1.3M14 14.3l2.5 3.5M10 14.3l-2.5 3.5M8.7 10.4L4.6 9.1"/>') },
  { id: 'nfl', name: 'NFL', c: '#2a5bd7', g: I('<path d="M4.6 19.4c-1.2-4.4.2-9.4 3.5-12.2S16.9 3.4 19.4 4.6c1.2 4.4-.2 9.4-3.5 12.2s-8.8 3.8-11.3 2.6z"/><path d="M9 15l6-6M10.8 10.6l2.6 2.6M12.6 8.8l1.4 1.4M9.2 12.4l1.4 1.4"/>') },
  { id: 'nba', name: 'NBA', c: '#e8641b', g: I('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c2.8 3 2.8 9 0 12M18 6c-2.8 3-2.8 9 0 12"/>') },
  { id: 'nhl', name: 'NHL', c: '#0e8a9a', g: I('<path d="M7 3.5l5.5 11.5h6a1.8 1.8 0 0 1 0 3.6H11"/><ellipse cx="6.5" cy="18.5" rx="3" ry="1.4"/>') },
  { id: 'college', name: 'College', c: '#a1368f', g: I('<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.3c3.2 2 7.8 2 11 0v-4.3M21.5 9.5v5"/>') },
  { id: 'mlb', name: 'MLB', c: '#c8302f', g: I('<circle cx="12" cy="12" r="8.5"/><path d="M7 5.5c2.4 3.6 2.4 9.4 0 13M17 5.5c-2.4 3.6-2.4 9.4 0 13"/>') },
  { id: 'f1', name: 'F1', c: '#d81f26', g: I('<path d="M5 21V3.5"/><path d="M5 4h14v9H5"/><path d="M5 8.5h14M9.7 4v9M14.3 4v9" stroke-dasharray="2.3 2.3"/>') },
  { id: 'tennis', name: 'Tennis', c: '#7f9f12', g: I('<circle cx="12" cy="12" r="8.5"/><path d="M4.4 8.2c4.2.6 7.5 3.7 8 8.2M19.6 15.8c-4.2-.6-7.5-3.7-8-8.2"/>') },
  { id: 'golf', name: 'Golf', c: '#2e8b57', g: I('<path d="M9 20.5V3.5l8.5 4L9 11.5"/><ellipse cx="9" cy="20.5" rx="5" ry="1"/>') },
  { id: 'more', name: 'More', c: '#7a5af5', g: I('<path d="M8 4h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 6H5.5a3 3 0 0 0 3 4M16 6h2.5a3 3 0 0 1-3 4M12 13.5v3.5M8.5 20.5h7M9.5 17h5v3.5h-5z"/>') },
];
const SPORT = Object.fromEntries(SPORTS.map((s) => [s.id, s]));
const BOARDS: [sec: string, league: string, path: string][] = [
  ['nfl', 'NFL', 'football/nfl'],
  ['nba', 'NBA', 'basketball/nba'],
  ['nhl', 'NHL', 'hockey/nhl'],
  ['football', 'Premier League', 'soccer/eng.1'],
  ['college', 'College Football', 'football/college-football'],
  ['mlb', 'MLB', 'baseball/mlb'],
];

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

let feed: Feed | null = null;
let games: Game[] = [];

const ago = (d: number) => {
  if (!d) return '';
  const m = Math.max(0, Math.round((Date.now() - d) / 60000));
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? 'Yesterday' : `${days}d ago`;
};

/** how strongly a story leads: the newsroom's own order, discounted as it ages */
const weight = (s: Story) => s.r * 0.7 + (Date.now() - s.d) / 3600e3 / 2;

const sportOf = (sec: string) => SPORT[sec] ?? SPORT.more;
const chip = (sec: string) => {
  const sp = sportOf(sec);
  return `<span class="chip" style="--c:${sp.c}">${sp.g}${esc(sp.name)}</span>`;
};
const time = (s: Story) => `<time datetime="${new Date(s.d).toISOString()}">${ago(s.d)}</time>`;
const meta = (s: Story) => `<p class="meta"><span>${esc(s.src)}</span><i aria-hidden="true">·</i>${time(s)}</p>`;
const img = (s: Story, eager = false) =>
  `<img src="${esc(s.i)}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer" />`;
const glyph = (s: Story) => `<span class="noimg" style="--c:${sportOf(s.sec).c}">${sportOf(s.sec).g}</span>`;
const open = (s: Story, cls: string, inner: string, n = 0) =>
  `<a class="${cls}" href="${esc(s.u)}"${s.own ? '' : ' target="_blank" rel="noopener"'} style="--n:${n}">${inner}</a>`;

/** a story over its picture, the headline on a scrim */
const over = (s: Story, cls: string, n: number, sum = false) =>
  open(s, `over ${cls}`, `<div class="ph">${img(s, n === 0)}${glyph(s)}</div><div class="ov">${chip(s.sec)}<h2>${esc(s.t)}</h2>${sum && s.s ? `<p class="sum">${esc(s.s)}</p>` : ''}${meta(s)}</div>`, n);
/** the card: picture on top, sport, headline, source */
const card = (s: Story, n: number) =>
  open(s, `card${s.i ? '' : ' broken'}`, `<div class="ph">${s.i ? img(s) : ''}${glyph(s)}</div><div class="cb">${chip(s.sec)}<h3>${esc(s.t)}</h3>${meta(s)}</div>`, n);
/** a numbered line, for the quick hits */
const hit = (s: Story, k: number) => open(s, 'hit', `<b class="num">${k + 1}</b><div>${chip(s.sec)}<h4>${esc(s.t)}</h4>${meta(s)}</div>`, k);

function pickDistinct(list: Story[], n: number, used: Set<Story>, bySport = true) {
  // the lead stories: one per sport where it can, and never two outlets' takes on one story
  const out: Story[] = [];
  const sports = new Set<string>();
  const words = (s: Story) => new Set(s.t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
  const taken: Set<string>[] = [...used].map(words);
  for (const pass of bySport ? [true, false] : [false])
    for (const s of list) {
      if (out.length >= n) break;
      if (used.has(s) || (pass && sports.has(s.sec))) continue;
      const w = words(s);
      if (taken.some((t) => [...w].filter((x) => t.has(x)).length >= 3)) continue;
      out.push(s);
      used.add(s);
      sports.add(s.sec);
      taken.push(w);
    }
  return out;
}

function topPage(all: Story[]) {
  const used = new Set<Story>();
  const recent = all.filter((s) => Date.now() - s.d < 30 * 3600e3);
  const pool = (recent.length > 20 ? recent : all).slice().sort((a, b) => weight(a) - weight(b));
  const [hero, ...duo] = pickDistinct(pool.filter((s) => s.i), 3, used);
  const hits = pickDistinct(pool, 5, used, false);

  const html: string[] = [`<section class="bento">${hero ? over(hero, 'big', 0, true) : ''}<div class="duo">${duo.map((s, k) => over(s, 'mid', k + 1)).join('')}</div></section>`];
  html.push(`<section class="hits"><header class="sh"><h2>Quick hits</h2></header><div class="hits-in">${hits.map(hit).join('')}</div></section>`);
  for (const sp of SPORTS.slice(1)) {
    const list = all.filter((s) => s.sec === sp.id && !used.has(s)).sort(byWeight);
    const row = [...list.filter((s) => s.i), ...list.filter((s) => !s.i)].slice(0, 4);
    if (row.length < 2) continue;
    row.forEach((s) => used.add(s));
    html.push(`<section class="row" style="--c:${sp.c}"><header class="sh"><h2><span class="sg">${sp.g}</span>${esc(sp.name)}</h2><a class="all" href="#${sp.id}">See all <span aria-hidden="true">→</span></a></header><div class="cards">${row
      .map((s, k) => card(s, k))
      .join('')}</div></section>`);
  }
  return html;
}

function sportPage(id: string, all: Story[]) {
  const sp = SPORT[id];
  const list = all.filter((s) => s.sec === id).sort(byWeight);
  const head = `<header class="pg-head" style="--c:${sp.c}"><span class="big-g">${sp.g}</span><div><h1>${esc(sp.name)}</h1><p>${list.length ? `${list.length} stories today` : 'Quiet right now'}</p></div></header>`;
  if (!list.length) return [`${head}<div class="empty"><p>No ${esc(sp.name)} stories at the moment.</p><a class="btn" href="./">Back to the top stories</a></div>`];
  const used = new Set<Story>();
  const [hero, ...duo] = pickDistinct(list.filter((s) => s.i), 3, used, false);
  const rest = list.filter((s) => !used.has(s));
  const out = [`${head}<section class="bento${duo.length ? '' : ' solo'}">${hero ? over(hero, 'big', 0, true) : ''}${duo.length ? `<div class="duo">${duo.map((s, k) => over(s, 'mid', k + 1)).join('')}</div>` : ''}</section>`];
  const more = [...rest.filter((s) => s.i), ...rest.filter((s) => !s.i)];
  for (let i = 0; i < more.length; i += 8)
    out.push(`<section class="row${i ? ' more' : ''}" style="--c:${sp.c}">${i ? '' : `<header class="sh"><h2>More ${esc(sp.name)}</h2></header>`}<div class="cards grid">${more.slice(i, i + 8).map((s, k) => card(s, k)).join('')}</div></section>`);
  return out;
}

/* ---------- ads ---------- */

const PUB = 'ca-pub-6480210605786899';
/** a strip between the sections: a banner the width of a column of text, not a box in the stories' way */
const adStrip = () => `<aside class="adx" aria-label="Advertisement"><ins class="adsbygoogle" data-ad-client="${PUB}" data-ad-slot="2887667887"></ins></aside>`;
/** which sections an ad strip follows: after the quick hits, then every second row (never after the last) */
function adSpots(sec: string, n: number) {
  const at = new Set<number>();
  if (sec === 'top') for (let i = 1; i < n - 1; i += 2) at.add(i);
  else for (let i = 0; i < n - 1; i++) at.add(i);
  return at;
}
function fillAds(root: ParentNode) {
  for (const ins of root.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])')) {
    try {
      ((window as unknown as { adsbygoogle: unknown[] }).adsbygoogle ||= []).push({});
    } catch {
      /* no ads here */
    }
    void ins;
  }
}
/** the page whose layout (and ad strips) is in #main now */
let built = '';
const zoneHtml = new WeakMap<Element, string>();

function current() {
  const id = location.hash.slice(1);
  return SPORT[id] && id !== 'top' ? id : 'top';
}

function render() {
  const sec = current();
  $('#secs').innerHTML = SPORTS.map(
    (sp) => `<a href="${sp.id === 'top' ? './' : '#' + sp.id}" style="--c:${sp.c}"${sp.id === sec ? ' aria-current="page"' : ''}>${sp.g}<span>${sp.name}</span></a>`,
  ).join('');
  const on = $('#secs [aria-current]');
  if (on) $('#secs').scrollLeft = on.offsetLeft - $('#secs').clientWidth / 2 + on.clientWidth / 2;
  renderScores();
  if (!feed) return;
  const parts = sec === 'top' ? topPage(feed.stories) : sportPage(sec, feed.stories);
  const main = $('#main');
  const zones = [...main.querySelectorAll(':scope > .zone')];
  if (built !== sec || !zones.length) {
    // a page opened: its sections, with ad strips between them
    const after = adSpots(sec, parts.length);
    main.innerHTML = parts.map((h, i) => `<div class="zone">${h}</div>${after.has(i) ? adStrip() : ''}`).join('');
    main.querySelectorAll(':scope > .zone').forEach((z, i) => zoneHtml.set(z, parts[i]));
    built = sec;
    fillAds(main);
  } else {
    // the same page with newer stories: only the stories change. The ads stay as they are (an ad reloaded on
    // a timer breaks AdSense's rules), so a section more or fewer goes into or comes out of the last one
    zones.forEach((z, i) => {
      const h = i < zones.length - 1 ? (parts[i] ?? '') : parts.slice(i).join('');
      if (zoneHtml.get(z) !== h) {
        z.innerHTML = h;
        zoneHtml.set(z, h);
      }
    });
  }
  // a picture that won't load gives way to the sport's glyph
  for (const im of document.querySelectorAll<HTMLImageElement>('#main .ph img'))
    im.addEventListener('error', () => im.closest('a')?.classList.add('broken'), { once: true });
  stamp();
  document.title = sec === 'top' ? "Sports Hub: today's sports news and scores" : `${SPORT[sec].name} news and scores · Sports Hub`;
}

function stamp() {
  if (feed) $('#updated').textContent = `Stories updated ${ago(feed.updated).toLowerCase()}`;
  for (const t of document.querySelectorAll<HTMLTimeElement>('#main time')) t.textContent = ago(Date.parse(t.dateTime));
}

async function get<T>(url: string, ms = 8000): Promise<T | null> {
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), ms);
    const r = await fetch(url, { signal: ac.signal, cache: 'no-store' });
    clearTimeout(timer);
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

async function loadNews() {
  // (the live file's address changes every 5 minutes, so GitHub's cache never serves an old one for long)
  const ok = (f: Feed | null): f is Feed => !!f && Array.isArray(f.stories) && f.stories.length > 0;
  const [live, shipped] = await Promise.all([get<Feed>(`${LIVE}?v=${Math.floor(Date.now() / 300e3)}`), get<Feed>(SHIPPED)]);
  const best = [live, shipped].filter(ok).sort((a, b) => b.updated - a.updated)[0];
  if (!best) {
    if (!feed) $('#main').innerHTML = `<div class="empty"><p>The stories didn't load. Check your connection and try again.</p><a class="btn" href="./">Try again</a></div>`;
    return;
  }
  if (feed && best.updated === feed.updated) return;
  feed = { ...best, stories: [...OWN, ...best.stories] };
  render();
}

/* ---------- scores ---------- */

interface EspnTeam {
  homeAway: string;
  score?: string;
  winner?: boolean;
  team: { abbreviation: string; logo?: string };
}
interface EspnEvent {
  date: string;
  links?: { href: string }[];
  status: { type: { state: 'pre' | 'in' | 'post'; shortDetail: string } };
  competitions: { competitors: EspnTeam[] }[];
}

let scoreTimer = 0;
let scoresKnown = false;
async function loadScores(tries = 0) {
  let reached = 0;
  const boards = await Promise.all(
    BOARDS.map(async ([sec, league, path]) => {
      const j = await get<{ events?: EspnEvent[] }>(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard`, 6000);
      if (j) reached++;
      return (j?.events ?? []).flatMap((e): Game[] => {
        const cs = e.competitions?.[0]?.competitors ?? [];
        const side = (h: string): Side | null => {
          const c = cs.find((x) => x.homeAway === h);
          return c ? { abbr: c.team.abbreviation, logo: c.team.logo || '', score: c.score ?? '', win: !!c.winner } : null;
        };
        const away = side('away');
        const home = side('home');
        if (!away || !home) return [];
        return [{ sec, league, state: e.status.type.state, detail: e.status.type.shortDetail, when: Date.parse(e.date), link: e.links?.[0]?.href || '', away, home }];
      });
    }),
  );
  // (ESPN out of reach: the scores that came with the stories, and another try shortly)
  if (!reached) {
    if (!feed) await new Promise((r) => setTimeout(r, 1500));
    boards.push(feed?.scores ?? []);
  }
  const now = Date.now();
  const rank = (g: Game) => (g.state === 'in' ? 0 : g.state === 'pre' ? (g.when - now < 36 * 3600e3 ? 1 : 3) : now - g.when < 30 * 3600e3 ? 2 : 4);
  games = boards
    .flat()
    .filter((g) => rank(g) < 3)
    .sort((a, b) => rank(a) - rank(b) || (a.state === 'post' ? b.when - a.when : a.when - b.when));
  scoresKnown = true;
  renderScores();
  clearTimeout(scoreTimer);
  scoreTimer = window.setTimeout(() => loadScores(reached ? 0 : tries + 1), !reached ? Math.min(120e3, 15e3 * 2 ** tries) : games.some((g) => g.state === 'in') ? 30e3 : 5 * 60e3);
}

function renderScores() {
  const sec = current();
  const list = (sec === 'top' ? games : games.filter((g) => g.sec === sec)).slice(0, 24);
  const box = $('#scores');
  if (!scoresKnown) return; // (its placeholder holds the space meanwhile)
  box.classList.remove('wait');
  box.hidden = !list.length;
  if (!list.length) return;
  const live = list.filter((g) => g.state === 'in').length;
  $('#scores-label').textContent = live ? `${live} live now` : 'Scores';
  box.classList.toggle('is-live', live > 0);
  const team = (t: Side, g: Game) =>
    `<span class="tm${g.state === 'post' && !t.win ? ' lost' : ''}">${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : '<i></i>'}<b>${esc(t.abbr)}</b>${g.state === 'pre' ? '' : `<em>${esc(t.score)}</em>`}</span>`;
  const status = (g: Game) =>
    g.state === 'in'
      ? `<span class="st live"><i></i>${esc(g.detail)}</span>`
      : g.state === 'pre'
        ? `<span class="st">${new Date(g.when).toLocaleString([], g.when - Date.now() > 18 * 3600e3 ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric', minute: '2-digit' })}</span>`
        : `<span class="st">${esc(g.detail)}</span>`;
  $('#strip').innerHTML = list
    .map(
      (g) =>
        `<a class="game" href="${esc(g.link)}" target="_blank" rel="noopener" style="--c:${SPORT[g.sec].c}"><span class="lg">${SPORT[g.sec].g}${esc(g.league)}</span>${team(g.away, g)}${team(g.home, g)}${status(g)}</a>`,
    )
    .join('');
}

/* ---------- the 3 key ---------- */

// (the page it opens is named only in code, and not in plain text)
const NEXT = 'hub.next';
const dest = () => {
  let to = '';
  try {
    to = sessionStorage.getItem(NEXT) || '';
    sessionStorage.removeItem(NEXT);
  } catch {
    /* no storage */
  }
  return new URL(/^[\w./-]+(\?[^#]*)?(#.*)?$/.test(to) ? to : atob('cGxheS5odG1s'), location.href).href;
};
/** pop-ups blocked (a browser setting, a school policy): the same frame over this page instead */
function openHere() {
  if (document.getElementById('hub-f')) return;
  const f = document.createElement('iframe');
  f.id = 'hub-f';
  f.src = dest();
  f.allow = 'fullscreen; autoplay; gamepad; clipboard-read; clipboard-write; microphone; camera; screen-wake-lock; web-share; serial; usb; hid';
  f.allowFullscreen = true;
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483647;background:#000';
  document.body.appendChild(f);
  document.documentElement.style.overflow = 'hidden';
  quietAds(f);
  f.focus();
}
/** a game is open over this page: ask for no more ads, and keep the ones here (the banner stuck to the bottom above all) from lying on top of it */
function quietAds(f: HTMLElement) {
  const g = ((window as unknown as { adsbygoogle?: unknown[] & { pauseAdRequests?: number } }).adsbygoogle ??= []);
  g.pauseAdRequests = 1;
  const hide = () => {
    for (const e of [...document.body.children, ...document.documentElement.children]) {
      if (!(e instanceof HTMLElement) || e === f || e === document.body || e === document.head || /^(SCRIPT|STYLE|LINK)$/.test(e.tagName)) continue;
      if (e.style.display !== 'none' || e.style.getPropertyPriority('display') !== 'important') e.style.setProperty('display', 'none', 'important');
    }
  };
  hide();
  const o = new MutationObserver(hide);
  o.observe(document.documentElement, { childList: true });
  o.observe(document.body, { childList: true, subtree: false });
  o.observe(document.body, { attributes: true, attributeFilter: ['style'], subtree: true });
}
function openBlank() {
  let w: Window | null = null;
  try {
    w = window.open('about:blank', '_blank');
  } catch {
    /* blocked */
  }
  if (!w || w.closed) {
    openHere();
    return;
  }
  const d = w.document;
  d.title = 'about:blank';
  const style = d.createElement('style');
  style.textContent = 'html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{position:fixed;inset:0;width:100%;height:100%;border:0;display:block}';
  d.head.appendChild(style);
  const f = d.createElement('iframe');
  f.src = dest();
  f.allow = 'fullscreen; autoplay; gamepad; clipboard-read; clipboard-write; microphone; camera; screen-wake-lock; web-share; serial; usb; hid';
  f.allowFullscreen = true;
  d.body.appendChild(f);
  f.focus();
}
// an invite link (eplnewshub.com/?go=...): kept for the next press of 3, and the address cleaned
{
  const go = new URLSearchParams(location.search).get('go');
  if (go) {
    try {
      const to = decodeURIComponent(escape(atob(go.replace(/-/g, '+').replace(/_/g, '/'))));
      if (/^[\w.-]+(\?[^#]*)?$/.test(to)) {
        sessionStorage.setItem(NEXT, to);
        addEventListener('DOMContentLoaded', () => {
          const t = document.createElement('div');
          t.className = 'toast';
          t.textContent = 'Invite ready. Press 3 to join.';
          document.body.appendChild(t);
          setTimeout(() => t.remove(), 9000);
        });
      }
    } catch {
      /* a broken link: just the front page */
    }
    history.replaceState(null, '', location.pathname);
  }
}
addEventListener('keydown', (e) => {
  if (e.key !== '3' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  e.preventDefault();
  openBlank();
});

/* ---------- start ---------- */

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo({ top: 0 });
});
// the bar gains its hairline once the page moves under it
// (the scores' placeholder: the strip's own shape, until the scores arrive)
$('#strip').innerHTML = '<i class="game ghost"></i>'.repeat(8);
const onScroll = () => document.body.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

render();
loadNews();
loadScores();
setInterval(loadNews, 10 * 60e3);
setInterval(stamp, 60e3);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    loadNews();
    loadScores();
  }
});
