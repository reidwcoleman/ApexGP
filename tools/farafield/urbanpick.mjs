// Far Afield: refill the pool with town and city streets. Reads urban.json (ml/urban.mjs: CLIP's
// "street with buildings or a landmark" share per place), keeps the pool's places that pass, and adds
// the most urban located candidates (located.json) per country, under the same caps as curate.mjs, at
// least 2 km apart. New ones get their metadata (thumb, author, licence, place category) and are marked
// `new` for review.py. build.mjs then drops anything under the threshold.
//   node tools/farafield/urbanpick.mjs [threshold=0.6]
import fs from 'node:fs';
import { execFile } from 'node:child_process';

const T = Number(process.argv[2] ?? 0.6);
const dir = new URL('./', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const urban = read('urban.json');
const cands = read('candidates.json');
const located = read('located.json');
const reject = new Set(read('reject.json'));
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'FarAfieldCurator/1.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const curl = (u) => new Promise((res) => execFile('curl', ['-s', '-A', UA, '-w', '\n%{http_code}', u], { maxBuffer: 64 << 20 }, (e, out) => res(e ? '\n0' : out)));
async function api(params, tries = 6) {
  const u = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < tries; i++) {
    await sleep(4500);
    const out = await curl(u);
    const k = out.lastIndexOf('\n');
    const code = Number(out.slice(k + 1));
    if (code === 200) { try { const j = JSON.parse(out.slice(0, k)); if (!j.error) return j; } catch { /* retry */ } }
    console.log('  http', code, '- waiting');
    await sleep(code === 429 ? 50000 : 8000);
  }
  return {};
}

const over = fs.existsSync(new URL('urban_override.json', dir)) ? read('urban_override.json') : { keep: [], drop: [] };
const score = (id) => (over.drop.includes(id) ? -1 : over.keep.includes(id) ? 1 : urban[id]?.urban ?? -1);
for (const c of cands) delete c.new;
const kept = cands.filter((c) => !reject.has(c.pageid) && score(c.pageid) >= T);
console.log('pool places passing', kept.length, 'of', cands.filter((c) => !reject.has(c.pageid)).length);

const BIG = new Set(['United States of America', 'Russia', 'Canada', 'Brazil', 'Australia', 'China', 'India', 'Argentina', 'Kazakhstan', 'Mexico', 'Indonesia']);
// small islands and city states: a handful each, however many drives were uploaded there
const TINY = new Set(['Turks and Caicos Is.', 'Bermuda', 'Cayman Is.', 'Faeroe Is.', 'Åland', 'Luxembourg', 'Malta', 'Andorra', 'Monaco', 'Liechtenstein', 'San Marino', 'Singapore', 'Gibraltar', 'Jersey', 'Guernsey', 'Isle of Man', 'Aruba', 'Curaçao', 'Bahrain', 'Barbados', 'U.S. Virgin Is.', 'British Virgin Is.', 'Puerto Rico', 'Hong Kong', 'Macao']);
const byCountry = new Map();
for (const c of kept) byCountry.set(c.country, [...(byCountry.get(c.country) ?? []), c]);
const have = new Set(cands.map((c) => c.pageid));
const fresh = located.filter((l) => !have.has(l.pageid) && !reject.has(l.pageid) && score(l.pageid) >= T).sort((a, b) => score(b.pageid) - score(a.pageid));
const add = [];
for (const l of fresh) {
  const list = byCountry.get(l.country) ?? [];
  if (list.length >= (BIG.has(l.country) ? Number(process.env.CAP_BIG || 50) : TINY.has(l.country) ? 8 : Number(process.env.CAP || 22))) continue;
  if (list.some((o) => Math.hypot(o.lat - l.lat, (o.lng - l.lng) * Math.cos((l.lat * Math.PI) / 180)) < Number(process.env.SPACE || 0.02))) continue; // ~2 km
  list.push(l);
  byCountry.set(l.country, list);
  add.push(l);
}
console.log('adding', add.length, 'urban candidates');

const strip = (v) => String(v?.value ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const added = [];
for (let i = 0; i < add.length; i += 40) {
  const batch = add.slice(i, i + 40);
  const r = await api({ action: 'query', pageids: batch.map((b) => b.pageid).join('|'), prop: 'imageinfo|categories', cllimit: 'max', clshow: '!hidden', iiprop: 'size|url|extmetadata', iiurlwidth: '3840', iiextmetadatafilter: 'Artist|LicenseShortName|DateTimeOriginal' });
  for (const p of r.query?.pages ?? []) {
    const ii = p.imageinfo?.[0];
    if (!ii) continue;
    const ratio = ii.width / ii.height;
    if (ratio < 1.96 || ratio > 2.04 || ii.width < 3800) continue;
    const src = batch.find((b) => b.pageid === p.pageid);
    const em = ii.extmetadata ?? {};
    const place = (p.categories ?? []).map((c) => c.title.match(/^Category:Panoramics in (.+?) from Mapillary/)?.[1]).find(Boolean) ?? '';
    added.push({ pageid: p.pageid, title: p.title, w: ii.width, h: ii.height, url: ii.thumburl ?? ii.url, page: ii.descriptionurl, artist: strip(em.Artist).replace(/^Mapillary user /i, '').slice(0, 80), license: strip(em.LicenseShortName), date: strip(em.DateTimeOriginal).slice(0, 10), lat: src.lat, lng: src.lng, country: src.country, place, new: true });
  }
  console.log('  metadata', Math.min(i + 40, add.length), '/', add.length, 'usable', added.length);
}
fs.writeFileSync(new URL('candidates.json', dir), JSON.stringify([...cands, ...added], null, 1));
console.log('candidates now', cands.length + added.length, '(new', added.length + ')');
