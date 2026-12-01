// Far Afield: builds the candidate pool of 360° street-level panoramas from Wikimedia Commons (the
// Mapillary imports, CC BY-SA). Random samples, one per sequence, coordinates, a per-country cap,
// then metadata (a 3840 px thumb, author, licence, the place category). Writes
// tools/farafield/candidates.json; review.py makes contact sheets and build.mjs writes the shipped
// public/farafield/locations.json from the ones that pass.
//   node tools/farafield/curate.mjs [samples=24]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-50m.json');
const countries = feature(world, world.objects.countries).features;
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'FarAfieldCurator/1.0';
const OUT = new URL('./candidates.json', import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Commons rate-limits hard (429 + retry-after ~45 s) and is stricter with Node's fetch than with
// curl, so requests go through curl, one at a time, paced, honouring retry-after.
import { execFile } from 'node:child_process';
const curl = (u) => new Promise((res) => execFile('curl', ['-s', '-A', UA, '-w', '\n%{http_code}', u], { maxBuffer: 64 << 20 }, (e, out) => res(e ? '\n0' : out)));
async function api(params, tries = 6) {
  const u = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < tries; i++) {
    await sleep(1600);
    const out = await curl(u);
    const k = out.lastIndexOf('\n');
    const code = Number(out.slice(k + 1));
    if (code === 200) { try { return JSON.parse(out.slice(0, k)); } catch { return {}; } }
    console.log('  http', code, '- waiting');
    await sleep(code === 429 ? 50000 : 5000);
  }
  return {};
}

function inRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function countryAt(lng, lat) {
  for (const f of countries) {
    const g = f.geometry; if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const p of polys) if (inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))) return f.properties.name;
  }
  return null;
}

// Geo searches (nearcoord, geosearch) get "Search is currently too busy" / 429 from here, so instead:
// big random samples of the whole street-level set, one photo per Mapillary sequence, then
// coordinates (a cheap database read), then a per-country cap so no one country floods the pool.
const BAD = /interior|inside|innen|intérieur|interno|church|kirche|église|iglesia|chiesa|cathedral|kathedrale|museum|room|zimmer|cave|höhle|grotte|tunnel|wikimania|group photo|planet|stereographic|hotel|restaurant|kitchen|bedroom|bathroom|office|underwater|aerial|drone|dji|crypt|chapel|kapelle|shop|mall|library|theatre|theater|stadium|arena|concert|altar|nave|aquarium|kofun/i;
const SAMPLES = Number(process.argv[2] ?? 24);
const seqSeen = new Set();
const sampled = [];
for (let i = 0; i < SAMPLES; i++) {
  const r = await api({ action: 'query', list: 'search', srsearch: 'intitle:Mapillary hastemplate:Pano360', srnamespace: '6', srlimit: '500', srsort: 'random', srprop: '' });
  for (const h of r.query?.search ?? []) {
    if (BAD.test(h.title)) continue;
    const seq = h.title.match(/ at ([A-Za-z0-9_-]{10,})\)/)?.[1] ?? h.title.match(/\(([A-Za-z0-9_-]{18,})\)/)?.[1] ?? h.title;
    if (seqSeen.has(seq)) continue;
    seqSeen.add(seq);
    sampled.push({ pageid: h.pageid, title: h.title, seq });
  }
  console.log('sample', i + 1, '/', SAMPLES, 'sequences', sampled.length);
  await sleep(2500);
}
const located = [];
for (let i = 0; i < sampled.length; i += 50) {
  const batch = sampled.slice(i, i + 50);
  const r = await api({ action: 'query', pageids: batch.map((b) => b.pageid).join('|'), prop: 'coordinates', colimit: 'max' });
  for (const p of r.query?.pages ?? []) {
    const c = p.coordinates?.[0];
    if (!c) continue;
    const country = countryAt(c.lon, c.lat);
    if (!country || country === 'Antarctica') continue;
    located.push({ pageid: p.pageid, title: p.title, lat: c.lat, lng: c.lon, country });
  }
  if ((i / 50) % 10 === 0) console.log('coords', i, '/', sampled.length, 'located', located.length);
}
const BIG = new Set(['United States of America', 'Russia', 'Canada', 'Brazil', 'Australia', 'China', 'India', 'Argentina', 'Kazakhstan', 'Mexico', 'Indonesia']);
const byCountry = new Map();
for (const l of located.sort(() => Math.random() - 0.5)) {
  const list = byCountry.get(l.country) ?? [];
  const cap = BIG.has(l.country) ? 30 : 14;
  if (list.length >= cap) continue;
  if (list.some((o) => Math.hypot(o.lat - l.lat, (o.lng - l.lng) * Math.cos((l.lat * Math.PI) / 180)) < 0.25)) continue; // ~25 km apart
  list.push(l);
  byCountry.set(l.country, list);
}
const picked = new Map([...byCountry.values()].flat().map((l) => [l.pageid, l]));
console.log('picked', picked.size, 'from', located.length, 'located');

// metadata
const items = [...picked.values()];

const meta = [];
for (let i = 0; i < items.length; i += 40) {
  const batch = items.slice(i, i + 40);
  const r = await api({ action: 'query', pageids: batch.map((b) => b.pageid).join('|'), prop: 'imageinfo|categories', cllimit: 'max', clshow: '!hidden', iiprop: 'size|url|extmetadata', iiurlwidth: '3840', iiextmetadatafilter: 'Artist|LicenseShortName|DateTimeOriginal|ImageDescription' });
  for (const p of r.query?.pages ?? []) {
    const ii = p.imageinfo?.[0]; if (!ii) continue;
    const ratio = ii.width / ii.height;
    if (ratio < 1.96 || ratio > 2.04 || ii.width < 3800) continue;
    const em = ii.extmetadata ?? {};
    const strip = (v) => String(v?.value ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const src = picked.get(p.pageid);
    const place = (p.categories ?? []).map((c) => c.title.match(/^Category:Panoramics in (.+?) from Mapillary/)?.[1]).find(Boolean) ?? '';
    const m = { pageid: p.pageid, title: p.title, w: ii.width, h: ii.height, url: ii.thumburl ?? ii.url, page: ii.descriptionurl, artist: strip(em.Artist).replace(/^Mapillary user /i, '').slice(0, 80), license: strip(em.LicenseShortName), date: strip(em.DateTimeOriginal).slice(0, 10), lat: src.lat, lng: src.lng, country: src.country, place };
    meta.push(m);
  }
  await sleep(200);
}
const withCoords = meta;
fs.writeFileSync(OUT, JSON.stringify(withCoords, null, 1));
const byC = {};
for (const m of withCoords) byC[m.country] = (byC[m.country] ?? 0) + 1;
console.log('candidates', withCoords.length, 'countries', Object.keys(byC).length);
console.log(Object.entries(byC).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));
