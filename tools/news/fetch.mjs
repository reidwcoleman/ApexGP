#!/usr/bin/env node
// The front page's sports headlines: reads ESPN's news API and the BBC Sport and Sky Sports RSS
// feeds, keeps the friendly sports stories (nothing about wars, crime, AI, cyber attacks, politics or
// betting promos), and writes one small JSON file (public/news/latest.json by default, or the path
// given). Run by .github/workflows/news.yml every 30 minutes (to the news-data branch, which the page
// reads live) and before every site build (the copy shipped with the site). No dependencies.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] || 'public/news/latest.json';

const espn = (p) => `https://site.api.espn.com/apis/site/v2/sports/${p}/news?limit=40`;
const FEEDS = [
  { src: 'ESPN', sec: 'nfl', url: espn('football/nfl'), json: true },
  { src: 'ESPN', sec: 'nba', url: espn('basketball/nba'), json: true },
  { src: 'ESPN', sec: 'nhl', url: espn('hockey/nhl'), json: true },
  { src: 'ESPN', sec: 'mlb', url: espn('baseball/mlb'), json: true },
  { src: 'ESPN', sec: 'college', url: espn('football/college-football'), json: true },
  { src: 'ESPN', sec: 'college', url: espn('basketball/mens-college-basketball'), json: true },
  { src: 'ESPN', sec: 'football', url: espn('soccer/eng.1'), json: true },
  { src: 'BBC Sport', sec: 'football', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml' },
  { src: 'Sky Sports', sec: 'football', url: 'https://www.skysports.com/rss/11095' },
  { src: 'BBC Sport', sec: 'f1', url: 'https://feeds.bbci.co.uk/sport/formula1/rss.xml' },
  { src: 'BBC Sport', sec: 'tennis', url: 'https://feeds.bbci.co.uk/sport/tennis/rss.xml' },
  { src: 'BBC Sport', sec: 'golf', url: 'https://feeds.bbci.co.uk/sport/golf/rss.xml' },
  { src: 'BBC Sport', sec: 'more', url: 'https://feeds.bbci.co.uk/sport/cricket/rss.xml' },
  { src: 'BBC Sport', sec: 'more', url: 'https://feeds.bbci.co.uk/sport/rugby-union/rss.xml' },
];

// the stories the page leaves out: anything grim, political, AI or cyber, and the betting promos
const GRIM = /\b(wars?|warfare|military|soldiers?|kill(?:ed|ing|s)?|dies|died|dead|deaths?|murder\w*|shoot\w*|stabb\w*|attack\w*|assault\w*|abus\w*|arrest\w*|charged|charges|court|trial|lawsuit|sue[ds]?|jail\w*|prison\w*|police|crim\w*|cyber\w*|hack\w*|ai|a\.i\.|artificial intelligence|chatbot|racis\w*|sexual\w*|suicide|crash\w*|gaza|ukrain\w*|russia\w*|israel\w*|iran\w*|terror\w*|bomb\w*|missiles?|guns?|domestic|investigat\w*|doping|gambl\w*|bett(?:ing|or)|bets?|sportsbooks?|parlays?|odds|promo|picks|predictions?|politic\w*|trump|elections?|protests?|harass\w*|cancer|tragic|tragedy|funeral|condolences?|grief|mourn\w*|tribute|obituary|scandal|fraud|threat\w*|sanction\w*|fantasy)\b/i;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
const decode = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const text = (s) => decode(decode(s || '')).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
};
const attr = (xml, name, a) => {
  const m = xml.match(new RegExp(`<${name}\\s[^>]*${a}="([^"]+)"`, 'i'));
  return m ? decode(m[1]) : '';
};

function image(item) {
  // the biggest picture the item names: media:content (NYT), media:thumbnail (BBC), enclosure, or an <img> in the body
  const cands = [];
  for (const m of item.matchAll(/<media:(?:content|thumbnail)\s[^>]*>/gi)) {
    const u = m[0].match(/url="([^"]+)"/i);
    const w = m[0].match(/width="(\d+)"/i);
    if (u && !/medium="video"/i.test(m[0])) cands.push({ u: decode(u[1]), w: w ? +w[1] : 0 });
  }
  for (const m of item.matchAll(/<enclosure\s[^>]*>/gi)) {
    const u = m[0].match(/url="([^"]+)"/i);
    if (u && /type="image/i.test(m[0])) cands.push({ u: decode(u[1]), w: 0 });
  }
  const img = decode(item).match(/<img[^>]+src="([^"]+)"/i);
  if (img) cands.push({ u: img[1], w: 0 });
  cands.sort((a, b) => b.w - a.w);
  let u = cands[0]?.u || '';
  // BBC's thumbnails are 240 wide; the same picture comes at 800
  u = u.replace(/(ichef\.bbci\.co\.uk\/(?:ace\/standard|news))\/\d+\//, '$1/800/').replace(/(ichef\.bbci\.co\.uk\/images\/ic)\/\d+x\d+\//, '$1/800x450/');
  // and Sky's come at 1920, more than a card needs
  u = u.replace(/(365dm\.com\/\d+\/\d+)\/\d+x\d+\//, '$1/768x432/');
  return u.startsWith('https://') ? u : '';
}

const clip = (s) => (s.length > 240 ? s.slice(0, 237).replace(/\s+\S*$/, '') + '…' : s);

async function read(feed) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(feed.url, { signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 (sports front page; RSS reader)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (feed.json) {
      const j = await r.json();
      return (j.articles || []).flatMap((a, rank) => {
        const u = a.links?.web?.href || '';
        if (!a.headline || !/^https:\/\//.test(u) || a.type === 'Media' || /\/video\//.test(u)) return [];
        const pic = (a.images || []).find((im) => im.url && (im.width || 0) >= 400) || (a.images || [])[0];
        const sum = text(a.description || '');
        return [{ t: text(a.headline), u, s: sum === text(a.headline) ? '' : clip(sum), i: pic?.url?.startsWith('https://') ? pic.url : '', d: Date.parse(a.published || '') || 0, src: feed.src, sec: feed.sec, r: rank }];
      });
    }
    const xml = await r.text();
    const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((m) => m[0]);
    return items.slice(0, 30).flatMap((it, rank) => {
      const title = text(tag(it, 'title'));
      const link = text(tag(it, 'link')) || attr(it, 'link', 'href') || text(tag(it, 'guid'));
      if (!title || !/^https?:\/\//.test(link)) return [];
      const when = Date.parse(text(tag(it, 'pubDate')) || text(tag(it, 'dc:date')) || '') || 0;
      if (/\/(videos?|av)\//.test(link)) return [];
      const sum = clip(text(tag(it, 'description')));
      return [{ t: title, u: link.replace(/\?(at_medium=RSS|traffic_source=rss).*$/, ''), s: sum, i: image(it), d: when, src: feed.src, sec: feed.sec, r: rank }];
    });
  } catch (e) {
    console.warn(`! ${feed.src} ${feed.sec}: ${e.message}`);
    return [];
  } finally {
    clearTimeout(t);
  }
}

const key = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 3).slice(0, 6).join(' ');

const all = (await Promise.all(FEEDS.map(read))).flat();
const now = Date.now();
const seen = new Set();
const stories = all
  .filter((s) => !s.d || now - s.d < 4 * 86400e3) // nothing older than four days
  .filter((s) => !GRIM.test(s.t + ' ' + s.s))
  .sort((a, b) => b.d - a.d)
  .filter((s) => {
    const k = s.u + '|' + key(s.t);
    const dup = seen.has(s.u) || seen.has(key(s.t));
    seen.add(s.u);
    seen.add(key(s.t));
    return !dup && k;
  });

if (stories.length < 30) {
  console.error(`only ${stories.length} stories; keeping the previous file`);
  process.exit(fs.existsSync(OUT) ? 0 : 1);
}
// the scoreboards too, for a page that can't reach ESPN itself (it reads them live when it can)
const BOARDS = [['nfl', 'NFL', 'football/nfl'], ['nba', 'NBA', 'basketball/nba'], ['nhl', 'NHL', 'hockey/nhl'], ['football', 'Premier League', 'soccer/eng.1'], ['college', 'College Football', 'football/college-football'], ['mlb', 'MLB', 'baseball/mlb']];
const games = (
  await Promise.all(
    BOARDS.map(async ([sec, league, p]) => {
      try {
        const j = await (await fetch(`https://site.api.espn.com/apis/site/v2/sports/${p}/scoreboard`)).json();
        return (j.events || []).flatMap((e) => {
          const cs = e.competitions?.[0]?.competitors || [];
          const side = (h) => {
            const c = cs.find((x) => x.homeAway === h);
            return c && { abbr: c.team.abbreviation, logo: c.team.logo || '', score: c.score ?? '', win: !!c.winner };
          };
          const away = side('away');
          const home = side('home');
          return away && home ? [{ sec, league, state: e.status.type.state, detail: e.status.type.shortDetail, when: Date.parse(e.date), link: e.links?.[0]?.href || '', away, home }] : [];
        });
      } catch {
        return [];
      }
    }),
  )
).flat();
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ updated: now, stories, scores: games }));
const by = {};
for (const s of stories) by[s.sec] = (by[s.sec] || 0) + 1;
console.log(`${stories.length} stories, ${games.length} games -> ${OUT}`, by);
