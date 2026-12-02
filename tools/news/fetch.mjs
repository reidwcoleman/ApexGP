#!/usr/bin/env node
// The front page's headlines: reads the newsrooms' RSS feeds and writes one small JSON file
// (public/news/latest.json by default, or the path given). Run by .github/workflows/news.yml every
// 30 minutes (to the news-data branch, which the page reads live) and before every site build (the
// copy shipped with the site, used when the live one can't be reached). No dependencies.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] || 'public/news/latest.json';

const FEEDS = [
  { src: 'BBC News', sec: 'world', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { src: 'The New York Times', sec: 'world', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
  { src: 'Al Jazeera', sec: 'world', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { src: 'NPR', sec: 'world', url: 'https://feeds.npr.org/1004/rss.xml' },
  { src: 'DW', sec: 'world', url: 'https://rss.dw.com/rdf/rss-en-world' },
  { src: 'NPR', sec: 'us', url: 'https://feeds.npr.org/1001/rss.xml' },
  { src: 'The New York Times', sec: 'us', url: 'https://rss.nytimes.com/services/xml/rss/nyt/US.xml' },
  { src: 'BBC News', sec: 'business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { src: 'The New York Times', sec: 'business', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml' },
  { src: 'BBC News', sec: 'tech', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml' },
  { src: 'The New York Times', sec: 'tech', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml' },
  { src: 'BBC News', sec: 'science', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml' },
  { src: 'The New York Times', sec: 'science', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Science.xml' },
  { src: 'The New York Times', sec: 'science', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Health.xml' },
  { src: 'BBC Sport', sec: 'sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml' },
  { src: 'The New York Times', sec: 'sport', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Sports.xml' },
];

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
  const enc = item.match(/<enclosure\s[^>]*url="([^"]+)"[^>]*type="image/i);
  if (enc) cands.push({ u: decode(enc[1]), w: 0 });
  const img = decode(item).match(/<img[^>]+src="([^"]+)"/i);
  if (img) cands.push({ u: img[1], w: 0 });
  cands.sort((a, b) => b.w - a.w);
  let u = cands[0]?.u || '';
  // BBC's thumbnails are 240 wide; the same picture comes at 800
  u = u.replace(/(ichef\.bbci\.co\.uk\/(?:ace\/standard|news))\/\d+\//, '$1/800/').replace(/(ichef\.bbci\.co\.uk\/images\/ic)\/\d+x\d+\//, '$1/800x450/');
  return u.startsWith('https://') ? u : '';
}

async function read(feed) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(feed.url, { signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 (news front page; RSS reader)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = await r.text();
    const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((m) => m[0]);
    return items.slice(0, 30).flatMap((it, rank) => {
      const title = text(tag(it, 'title'));
      const link = text(tag(it, 'link')) || attr(it, 'link', 'href') || text(tag(it, 'guid'));
      if (!title || !/^https?:\/\//.test(link)) return [];
      const when = Date.parse(text(tag(it, 'pubDate')) || text(tag(it, 'dc:date')) || '') || 0;
      let sum = text(tag(it, 'description'));
      if (sum.length > 260) sum = sum.slice(0, 257).replace(/\s+\S*$/, '') + '…';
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
  .sort((a, b) => b.d - a.d)
  .filter((s) => {
    const k = s.u + '|' + key(s.t);
    const dup = seen.has(s.u) || seen.has(key(s.t));
    seen.add(s.u);
    seen.add(key(s.t));
    return !dup && k;
  });

if (stories.length < 20) {
  console.error(`only ${stories.length} stories; keeping the previous file`);
  process.exit(fs.existsSync(OUT) ? 0 : 1);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ updated: now, stories }));
const by = {};
for (const s of stories) by[s.sec] = (by[s.sec] || 0) + 1;
console.log(`${stories.length} stories -> ${OUT}`, by);
