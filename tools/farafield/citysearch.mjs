// Far Afield: find street panoramas around real cities. Random samples of the Mapillary imports keep
// landing on the same long drives, so this asks Commons' search for 360° Mapillary photos within a few
// km of each city of 100,000+ people (GeoNames cities15000, CC BY 4.0), country by country in turn
// (biggest city first), and keeps up to 3 different drives per city, one frame from the middle of each.
// Their coordinates and country go into tools/farafield/located.json, the same list curate.mjs fills;
// ml/urban.mjs, urbanpick.mjs, neighbors.mjs and build.mjs take it from there. Resumable: the cities
// already searched are in citysearch.json.
//   node tools/farafield/citysearch.mjs <cities15000.txt> [max cities this run]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const world = require('world-atlas/countries-50m.json');
const countries = feature(world, world.objects.countries).features;
const dir = new URL('./', import.meta.url);
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'FarAfieldCurator/1.0';
const PACE = Number(process.env.PACE || 4000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const curl = (u) => new Promise((res) => execFile('curl', ['-s', '-A', UA, '-w', '\n%{http_code}', u], { maxBuffer: 64 << 20 }, (e, out) => res(e ? '\n0' : out)));
async function api(params, tries = 6) {
  const u = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < tries; i++) {
    await sleep(PACE);
    const out = await curl(u);
    const k = out.lastIndexOf('\n');
    const code = Number(out.slice(k + 1));
    if (code === 200) { try { const j = JSON.parse(out.slice(0, k)); if (!j.error) return j; console.log('  api error', j.error.code); } catch { /* retry */ } }
    else console.log('  http', code, '- waiting');
    await sleep(code === 429 ? 50000 : 8000);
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
    for (const p of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) if (inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))) return f.properties.name;
  }
  return null;
}
const seqOf = (t) => t.match(/ at ([A-Za-z0-9_-]{10,})(?:[ )]|\.jpe?g$)/i)?.[1] ?? t.match(/\(\d{6,}, ([A-Za-z0-9_-]{18,})\)/)?.[1] ?? t.match(/\(([A-Za-z0-9_-]{18,}) via /)?.[1] ?? t.match(/Mapillary \(([A-Za-z0-9_-]{18,})\)/)?.[1] ?? t.match(/Mapillary ([A-Za-z0-9_-]{18,}) \(/)?.[1] ?? null;
const BAD = /interior|inside|innen|museum|church|kirche|cathedral|tunnel|underwater|aerial|drone|dji|mall|stadium|arena|hotel|restaurant|room/i;

const file = process.argv[2];
if (!file) { console.error('usage: node citysearch.mjs <cities15000.txt> [max]'); process.exit(1); }
const MAX = Number(process.argv[3] ?? Infinity);
const cities = fs.readFileSync(file, 'utf8').split('\n').map((l) => l.split('\t')).filter((c) => c.length > 14 && Number(c[14]) >= Number(process.env.MINPOP || 100000))
  .map((c) => ({ id: c[0], name: c[1], lat: Number(c[4]), lng: Number(c[5]), cc: c[8], pop: Number(c[14]) }));
// country by country in turn, the biggest city first
const byCc = new Map();
for (const c of cities.sort((a, b) => b.pop - a.pop)) byCc.set(c.cc, [...(byCc.get(c.cc) ?? []), c]);
const order = [];
for (let r = 0; order.length < cities.length; r++) for (const list of byCc.values()) if (list[r]) order.push(list[r]);

const STATE = new URL('citysearch.json', dir);
const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { done: [] };
const done = new Set(state.done);
const LOC = new URL('located.json', dir);
const located = JSON.parse(fs.readFileSync(LOC, 'utf8'));
const have = new Set(located.map((l) => l.pageid));
// only drives already in the game are left out: a drive that was sampled before but never became a
// place (too close to another, or the sampled frame was out of town) can give a city-centre place now
const seqSeen = new Set();
const cands = JSON.parse(fs.readFileSync(new URL('candidates.json', dir), 'utf8'));
for (const c of cands) { const s = seqOf(c.title); if (s) seqSeen.add(s); }

// Existing places and picks so far, so new ones keep their distance (a ~1 km grid of buckets)
const pts = new Map();
const key = (lat, lng) => `${Math.round(lat * 100)}:${Math.round(lng * 100)}`;
const addPt = (lat, lng) => { const k = key(lat, lng); pts.set(k, [...(pts.get(k) ?? []), [lat, lng]]); };
const near = (lat, lng, km) => {
  const la = Math.round(lat * 100), ln = Math.round(lng * 100), r = Math.ceil(km / 1.1) + 1;
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const [a, b] of pts.get(`${la + i}:${ln + j}`) ?? []) {
    if (Math.hypot((a - lat) * 111, (b - lng) * 111 * Math.cos((lat * Math.PI) / 180)) < km) return true;
  }
  return false;
};
for (const c of cands) addPt(c.lat, c.lng);
for (const l of located) if (l.city) addPt(l.lat, l.lng);
const PER = Number(process.env.PER || 5), GAP = Number(process.env.GAP || 1.2);
let searched = 0, added = 0;
const save = () => { fs.writeFileSync(LOC, JSON.stringify(located)); fs.writeFileSync(STATE, JSON.stringify({ done: [...done] })); };
for (const city of order) {
  if (searched >= MAX) break;
  if (done.has(city.id)) continue;
  // the city's street panoramas with their coordinates, in random order, in one request; then frames at
  // least GAP km from each other and from every place we have: a long drive through town gives several
  // different streets
  const r = await api({ action: 'query', generator: 'search', gsrsearch: `intitle:Mapillary hastemplate:Pano360 nearcoord:${process.env.KM || 8}km,${city.lat},${city.lng}`, gsrnamespace: '6', gsrlimit: '500', gsrsort: 'random', prop: 'coordinates', colimit: 'max' });
  done.add(city.id);
  searched++;
  const pages = (r.query?.pages ?? []).filter((p) => p.coordinates?.[0] && !BAD.test(p.title) && !have.has(p.pageid)).sort(() => Math.random() - 0.5);
  let got = 0;
  for (const p of pages) {
    if (got >= PER) break;
    const { lat, lon } = p.coordinates[0];
    if (near(lat, lon, GAP)) continue;
    const country = countryAt(lon, lat);
    if (!country || country === 'Antarctica') continue;
    located.push({ pageid: p.pageid, title: p.title, lat, lng: lon, country, city: city.name });
    have.add(p.pageid);
    addPt(lat, lon);
    got++; added++;
  }
  if (process.env.VERBOSE || searched % 10 === 0) { console.log(searched, city.cc, city.name, 'photos', pages.length, 'new', got, '| new so far', added); save(); }
}
save();
console.log('cities searched', searched, 'new located', added, 'located now', located.length);
