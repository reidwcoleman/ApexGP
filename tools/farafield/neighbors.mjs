// Far Afield: the walk around each place. Every Mapillary photo belongs to a sequence (a drive or a
// walk), so the frames just before and after it are the road behind and ahead. For each place in
// public/farafield/locations.json this finds its sequence (`intitle:"<sequence id>"`), sorts the
// frames by the time in their titles, takes the coordinates of the nearest ones, and keeps a chain of
// steps ~12 m apart, up to 10 each way. Each step's heading is the direction of travel there, which is
// also where the middle of its photo faces (the camera looks ahead). Writes
// public/farafield/walk/<id>.json; resumable (places that already have a file are skipped).
//   node tools/farafield/neighbors.mjs [max new walks] [only this place id]
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';

const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'FarAfieldCurator/1.0';
const root = new URL('../../public/farafield/', import.meta.url);
const outDir = new URL('walk/', root);
fs.mkdirSync(outDir, { recursive: true });
const locs = JSON.parse(fs.readFileSync(new URL('locations.json', root), 'utf8'));
const cands = new Map(JSON.parse(fs.readFileSync(new URL('./candidates.json', import.meta.url), 'utf8')).map((c) => [c.pageid, c]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const curl = (u) => new Promise((res) => execFile('curl', ['-s', '-A', UA, '-w', '\n%{http_code}', u], { maxBuffer: 64 << 20 }, (e, out) => res(e ? '\n0' : out)));
async function api(params, tries = 6) {
  const u = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < tries; i++) {
    await sleep(Number(process.env.PACE || 4500));
    const out = await curl(u);
    const k = out.lastIndexOf('\n');
    const code = Number(out.slice(k + 1));
    if (code === 200) { try { const j = JSON.parse(out.slice(0, k)); if (!j.error) return j; } catch { /* retry */ } }
    console.log('  http', code, '- waiting');
    await sleep(code === 429 ? 50000 : 8000);
  }
  return {};
}

const seqOf = (t) => t.match(/ at ([A-Za-z0-9_-]{10,})(?:[ )]|\.jpe?g$)/i)?.[1] ?? t.match(/\(\d{6,}, ([A-Za-z0-9_-]{18,})\)/)?.[1] ?? t.match(/\(([A-Za-z0-9_-]{18,}) via /)?.[1] ?? t.match(/Mapillary \(([A-Za-z0-9_-]{18,})\)/)?.[1] ?? t.match(/Mapillary ([A-Za-z0-9_-]{18,}) \(/)?.[1] ?? null;
// "2026-04-25 11H36M54S958" -> ms
function timeOf(t) {
  const m = t.match(/(\d{4})-(\d\d)-(\d\d) (\d\d)H(\d\d)(?:M|mn)(\d\d)[Ss](\d{3})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]) : NaN;
}
const R = Math.PI / 180;
function dist(a, b) {
  const x = (b.lng - a.lng) * R * Math.cos(((a.lat + b.lat) / 2) * R), y = (b.lat - a.lat) * R;
  return Math.hypot(x, y) * 6371000;
}
function bearing(a, b) {
  const y = Math.sin((b.lng - a.lng) * R) * Math.cos(b.lat * R);
  const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lng - a.lng) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
}
/** The 3840 px thumbnail URL of a Commons file, from its title alone (the path is the md5 of the name). */
function thumbUrl(title) {
  const name = title.replace(/^File:/, '').replace(/ /g, '_');
  const h = createHash('md5').update(name).digest('hex');
  const enc = encodeURIComponent(name).replace(/\(/g, '%28').replace(/\)/g, '%29');
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${h[0]}/${h.slice(0, 2)}/${enc}/3840px-${enc}`;
}

const MAX = Number(process.argv[2] ?? Infinity), ONLY = process.argv[3] ? Number(process.argv[3]) : null;
let done = 0, made = 0;
for (const loc of locs) {
  done++;
  if (made >= MAX) break;
  if (ONLY !== null && loc.id !== ONLY) continue;
  const file = new URL(`${loc.id}.json`, outDir);
  if (fs.existsSync(file)) continue;
  const c = cands.get(loc.id);
  const seq = c && seqOf(c.title);
  const t0 = c && timeOf(c.title);
  if (!seq || !Number.isFinite(t0)) { fs.writeFileSync(file, JSON.stringify({ steps: [] })); continue; }
  // the sequence's frames with their coordinates, in one request a page (long drives have thousands)
  let frames = [];
  for (let off = 0; off < 2000; off += 500) {
    const r = await api({ action: 'query', generator: 'search', gsrsearch: `intitle:"${seq}"`, gsrnamespace: '6', gsrlimit: '500', gsroffset: String(off), prop: 'coordinates', colimit: 'max' });
    const got = (r.query?.pages ?? []).filter((p) => p.coordinates?.[0]).map((p) => ({ pageid: p.pageid, title: p.title, t: timeOf(p.title), lat: p.coordinates[0].lat, lng: p.coordinates[0].lon })).filter((f) => Number.isFinite(f.t));
    frames.push(...got);
    const near = frames.filter((f) => Math.abs(f.t - t0) < 120000).length;
    if ((r.query?.pages ?? []).length < 500 || near >= 30) break;
  }
  frames = [...new Map(frames.map((f) => [f.pageid, f])).values()].sort((a, b) => a.t - b.t);
  if (!frames.some((f) => f.pageid === loc.id)) frames.push({ pageid: loc.id, title: c.title, t: t0, lat: loc.lat, lng: loc.lng });
  frames.sort((a, b) => a.t - b.t);
  const at = frames.findIndex((f) => f.pageid === loc.id);
  const w = frames.slice(Math.max(0, at - 45), at + 46);
  const mid = w.findIndex((f) => f.pageid === loc.id);
  // a chain of steps ~12 m apart each way, broken by a jump (> 120 m: a gap in the drive)
  const chain = (dir) => {
    const out = [];
    let last = w[mid];
    for (let i = mid + dir; i >= 0 && i < w.length && out.length < Number(process.env.EACH || 10); i += dir) {
      const d = dist(last, w[i]);
      if (d > 120) break;
      if (d < 10) continue;
      out.push(w[i]); last = w[i];
    }
    return out;
  };
  const steps = [...chain(-1).reverse(), w[mid], ...chain(1)];
  const start = steps.indexOf(w[mid]);
  // heading of travel at each step: from the one before to the one after
  const out = steps.map((s, i) => {
    const a = steps[Math.max(0, i - 1)], b = steps[Math.min(steps.length - 1, i + 1)];
    const h = a === b ? null : Math.round(bearing(a, b));
    return { u: s.pageid === loc.id ? null : thumbUrl(s.title), lat: +s.lat.toFixed(6), lng: +s.lng.toFixed(6), h };
  });
  fs.writeFileSync(file, JSON.stringify({ start, steps: out.length > 1 ? out : [] }));
  made++;
  console.log(done, '/', locs.length, loc.country, 'steps', out.length, 'start', start);
}
console.log('walks written', made);
