// Far Afield: places from Panoramax (panoramax.xyz), the open, federated street-level imagery
// commons (CC BY-SA 4.0, no key, CORS open). Its 360° coverage is strongest where Commons' Mapillary
// imports are thin (France, Belgium, Spain, Japan...). City by city (GeoNames, 100,000+ people, country
// by country in turn), this takes up to PER (3) 360° photos at least GAP km (1.5) from each other and from
// every place we have, each with a walk along its own sequence (one bbox search scoped to the sequence,
// steps 10–120 m apart, up to EACH (16) each way, 4+ photos or it is skipped), written to
// public/farafield/walk/<id>.json. Places go into tools/farafield/pmx.json; ml/urban.mjs scores them and
// build.mjs adds the ones that pass, under per-country caps. Resumable.
//   node tools/farafield/panoramax.mjs <cities15000.txt> [max cities]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-50m.json');
const countries = feature(world, world.objects.countries).features;
const dir = new URL('./', import.meta.url);
const walkDir = new URL('../../public/farafield/walk/', import.meta.url);
const API = 'https://api.panoramax.xyz/api/search';
const PACE = Number(process.env.PACE || 700), GAP = Number(process.env.GAP || 1.5), PER = Number(process.env.PER || 3), EACH = Number(process.env.EACH || 16);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function search(params) {
  for (let i = 0; i < 5; i++) {
    await sleep(PACE);
    try {
      const r = await fetch(API + '?' + new URLSearchParams(params), { headers: { 'User-Agent': 'FarAfieldCurator/1.0' } });
      if (r.ok) return (await r.json()).features ?? [];
      console.log('  http', r.status, '- waiting');
    } catch (e) { console.log('  fetch failed - waiting'); }
    await sleep(10000 * (i + 1));
  }
  return [];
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
    for (const p of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) if (inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))) return f.properties.name;
  }
  return null;
}
const R = Math.PI / 180;
const dist = (a, b) => Math.hypot((b.lng - a.lng) * R * Math.cos(((a.lat + b.lat) / 2) * R), (b.lat - a.lat) * R) * 6371000;
const grid = new Map();
const gk = (lat, lng) => `${Math.round(lat * 100)}:${Math.round(lng * 100)}`;
const addPt = (lat, lng) => { const k = gk(lat, lng); grid.set(k, [...(grid.get(k) ?? []), { lat, lng }]); };
const near = (p, km) => {
  const la = Math.round(p.lat * 100), ln = Math.round(p.lng * 100), r = Math.ceil(km / 1.1) + 1;
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const o of grid.get(`${la + i}:${ln + j}`) ?? []) if (dist(o, p) < km * 1000) return true;
  return false;
};
// the game finds the quick copy from the full one's address (pano.ts lowRes): keep only photos whose
// servers follow that pattern
const sdOf = (hd) => hd.replace('/images/', '/derivates/').replace(/\.jpg$/, '/sd.jpg');
const item = (f) => ({ id: f.id, cid: f.collection, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], hd: f.assets?.hd?.href, sd: f.assets?.sd?.href, thumb: f.assets?.thumb?.href, h: f.properties['view:azimuth'], rank: f.properties['geovisio:rank_in_collection'], who: f.properties['geovisio:producer'], date: String(f.properties.datetime ?? '').slice(0, 10), lic: f.properties.license });

const file = process.argv[2];
if (!file) { console.error('usage: node panoramax.mjs <cities15000.txt> [max]'); process.exit(1); }
const MAX = Number(process.argv[3] ?? Infinity);
const cities = fs.readFileSync(file, 'utf8').split('\n').map((l) => l.split('\t')).filter((c) => c.length > 14 && Number(c[14]) >= Number(process.env.MINPOP || 100000))
  .map((c) => ({ id: c[0], name: c[1], lat: Number(c[4]), lng: Number(c[5]), cc: c[8], pop: Number(c[14]) }));
const byCc = new Map();
for (const c of cities.sort((a, b) => b.pop - a.pop)) byCc.set(c.cc, [...(byCc.get(c.cc) ?? []), c]);
const order = [];
for (let r = 0; order.length < cities.length; r++) for (const list of byCc.values()) if (list[r]) order.push(list[r]);

const OUT = new URL('pmx.json', dir);
const state = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { cities: [], places: [] };
const done = new Set(state.cities);
for (const p of JSON.parse(fs.readFileSync(new URL('../../public/farafield/locations.json', import.meta.url), 'utf8'))) addPt(p.lat, p.lng);
for (const p of state.places) addPt(p.lat, p.lng);

let n = 0;
for (const city of order) {
  if (n >= MAX) break;
  if (done.has(city.id)) continue;
  n++;
  const dy = 0.045, dx = 0.045 / Math.max(0.2, Math.cos(city.lat * R));
  const found = (await search({ bbox: `${city.lng - dx},${city.lat - dy},${city.lng + dx},${city.lat + dy}`, limit: '400', filter: 'field_of_view=360' })).map(item)
    .filter((f) => f.hd && f.sd && sdOf(f.hd) === f.sd && typeof f.h === 'number');
  // spread the picks: one sequence at a time, in random order
  const bySeq = new Map();
  for (const f of found.sort(() => Math.random() - 0.5)) bySeq.set(f.cid, [...(bySeq.get(f.cid) ?? []), f]);
  let got = 0;
  const why = { near: 0, lost: 0, walk: 0 };
  for (const list of bySeq.values()) {
    if (got >= PER) break;
    const f = list.find((x) => !near(x, GAP));
    if (!f) { why.near++; continue; }
    // the walk: this sequence's photos within ~450 m, in sequence order
    const seq = (await search({ bbox: `${f.lng - 0.006},${f.lat - 0.004},${f.lng + 0.006},${f.lat + 0.004}`, limit: '300', collections: f.cid })).map(item).filter((x) => x.hd && sdOf(x.hd) === x.sd && typeof x.h === 'number').sort((a, b) => a.rank - b.rank);
    const at = seq.findIndex((x) => x.id === f.id);
    if (at < 0) { why.lost++; continue; }
    const chain = (d) => {
      const out = [];
      let last = seq[at];
      for (let j = at + d; j >= 0 && j < seq.length && out.length < EACH; j += d) {
        const g = dist(last, seq[j]);
        if (g > 120) break;
        if (g < 10) continue;
        out.push(seq[j]); last = seq[j];
      }
      return out;
    };
    const back = chain(-1), fwd = chain(1);
    if (back.length + fwd.length < 3) { why.walk++; continue; }
    const country = countryAt(f.lng, f.lat);
    if (!country || country === 'Antarctica') continue;
    const steps = [...back.reverse(), seq[at], ...fwd];
    // the place is the middle of its walk, so there is road both ways
    const mid = steps.length >> 1, c = steps[mid];
    fs.writeFileSync(new URL(`${c.id}.json`, walkDir), JSON.stringify({ start: mid, steps: steps.map((s) => ({ u: s.id === c.id ? null : s.hd, lat: +s.lat.toFixed(6), lng: +s.lng.toFixed(6), h: Math.round(s.h) })) }));
    state.places.push({ id: c.id, lat: c.lat, lng: c.lng, country, city: city.name, url: c.hd, sd: c.sd, thumb: c.thumb, h: Math.round(c.h), artist: c.who, date: c.date, license: 'CC BY-SA 4.0', page: `https://api.panoramax.xyz/#focus=pic&pic=${c.id}` });
    addPt(c.lat, c.lng);
    got++;
  }
  done.add(city.id);
  state.cities = [...done];
  if (got || n % 20 === 0) fs.writeFileSync(OUT, JSON.stringify(state));
  if (got || found.length || n % 20 === 0) console.log(n, city.cc, city.name, '360 photos', found.length, 'sequences', bySeq.size, 'new', got, JSON.stringify(why), '| total', state.places.length);
}
fs.writeFileSync(OUT, JSON.stringify(state));
console.log('cities', n, 'places', state.places.length);
