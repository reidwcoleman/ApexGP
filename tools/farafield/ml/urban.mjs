// Far Afield: how "street with buildings" is each place? The game should drop players in towns and
// cities, by buildings and landmarks, not on motorways, in forests or out in the fields.
// For every place in the pool and every located candidate (tools/farafield/located.json) this takes
// the 500 px thumbnail, cuts four views out of the panorama (ahead, behind, both sides) and asks CLIP
// (a local image model, Xenova/clip-vit-base-patch32) which kind of place each view is. The urban score
// is the average share of the street/town/landmark labels. Writes tools/farafield/urban.json.
//   cd tools/farafield/ml && npm install && node urban.mjs <thumb cache dir>
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import sharp from 'sharp';
import { AutoTokenizer, AutoProcessor, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';

const here = new URL('../', import.meta.url);
const cache = process.argv[2];
if (!cache) { console.error('usage: node urban.mjs <thumb cache dir>'); process.exit(1); }
fs.mkdirSync(cache, { recursive: true });
const OUT = new URL('urban.json', here);
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};

function thumbOf(title, w = 500) {
  const name = title.replace(/^File:/, '').replace(/ /g, '_');
  const h = createHash('md5').update(name).digest('hex');
  const enc = encodeURIComponent(name).replace(/\(/g, '%28').replace(/\)/g, '%29');
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${h[0]}/${h.slice(0, 2)}/${enc}/${w}px-${enc}`;
}
const pool = JSON.parse(fs.readFileSync(new URL('../../public/farafield/locations.json', here), 'utf8'));
const located = JSON.parse(fs.readFileSync(new URL('located.json', here), 'utf8'));
const items = new Map();
for (const p of pool) items.set(p.id, { id: p.id, url: p.url.replace('/3840px-', '/500px-') });
for (const l of located) if (!items.has(l.pageid)) items.set(l.pageid, { id: l.pageid, url: thumbOf(l.title) });
// Panoramax places (panoramax.mjs): their 2048 px "sd" copy
const PMX = new URL('pmx.json', here);
if (fs.existsSync(PMX)) for (const p of JSON.parse(fs.readFileSync(PMX, 'utf8')).places) if (!items.has(p.id)) items.set(p.id, { id: p.id, url: p.sd });
const todo = [...items.values()].filter((it) => prev[it.id] === undefined).slice(0, Number(process.env.LIMIT || Infinity));
console.log('places', items.size, 'to score', todo.length);

const curl = (u, file) => new Promise((res) => execFile('curl', ['-s', '-L', '-f', '-A', 'FarAfieldCurator/1.0', '-o', file, u], (e) => res(!e)));
async function fetchAll(list, n = 6) {
  let i = 0, ok = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < list.length) {
      const it = list[i++];
      const f = path.join(cache, `${it.id}.jpg`);
      if (fs.existsSync(f) && fs.statSync(f).size > 2000) { ok++; continue; }
      if (await curl(it.url, f)) ok++;
      else { try { fs.unlinkSync(f); } catch { /* none */ } }
      if (i % 200 === 0) console.log('  thumbs', i, '/', list.length);
    }
  }));
  return ok;
}
console.log('thumbs ok', await fetchAll(todo));

const LABELS = [
  ['a city street lined with buildings', 1],
  ['a town street with houses and shops', 1],
  ['a famous landmark or monument in a city square', 1],
  ['a residential street in a neighbourhood', 1],
  ['a motorway or highway', 0],
  ['a country road through fields', 0],
  ['a forest path among trees', 0],
  ['a mountain road with no buildings', 0],
  ['an empty car park or industrial yard', 0],
  ['the inside of a building', 0],
];
// CLIP by hand: the label texts are embedded once, then each view only needs the image half
const MODEL = 'Xenova/clip-vit-base-patch32';
const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const processor = await AutoProcessor.from_pretrained(MODEL);
const textModel = await CLIPTextModelWithProjection.from_pretrained(MODEL);
const visionModel = await CLIPVisionModelWithProjection.from_pretrained(MODEL);
const norm = (v) => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s); return v.map((x) => x / s); };
const { text_embeds } = await textModel(tokenizer(LABELS.map((l) => `a photo of ${l[0]}`), { padding: true, truncation: true }));
const D = text_embeds.dims[1];
const textVecs = LABELS.map((_, i) => norm(Array.from(text_embeds.data.slice(i * D, (i + 1) * D))));
async function classify(images) {
  const { image_embeds } = await visionModel(await processor(images));
  return images.map((_, k) => {
    const v = norm(Array.from(image_embeds.data.slice(k * D, (k + 1) * D)));
    const logits = textVecs.map((t) => 100 * t.reduce((a, x, j) => a + x * v[j], 0));
    const m = Math.max(...logits), ex = logits.map((l) => Math.exp(l - m)), sum = ex.reduce((a, b) => a + b, 0);
    return LABELS.map((l, i) => ({ label: l[0], score: ex[i] / sum }));
  });
}

async function views(file) {
  const img = sharp(file);
  const { width: W, height: H } = await img.metadata();
  const w = Math.round(W * 0.25), hgt = Math.round(H * 0.32), top = Math.round(H * 0.28);
  const out = [];
  for (const cx of [0.5, 0.75, 0.25, 0.999]) {
    let left = Math.round(W * cx - w / 2);
    left = Math.max(0, Math.min(W - w, left));
    const buf = await sharp(file).extract({ left, top, width: w, height: hgt }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    out.push(new RawImage(new Uint8ClampedArray(buf.data), buf.info.width, buf.info.height, 3));
  }
  return out;
}

const scores = { ...prev };
let n = 0;
for (const it of todo) {
  const f = path.join(cache, `${it.id}.jpg`);
  if (!fs.existsSync(f)) continue;
  try {
    const vs = await views(f);
    let urban = 0;
    const tally = new Map();
    // the four views in one batch
    const rs = await classify(vs);
    for (const r of rs) {
      for (const { label, score } of r) {
        tally.set(label, (tally.get(label) ?? 0) + score / vs.length);
        if (LABELS.find((l) => l[0] === label)[1]) urban += score / vs.length;
      }
    }
    const top = [...tally].sort((a, b) => b[1] - a[1])[0];
    scores[it.id] = { urban: +urban.toFixed(3), top: top[0].replace(/^an? /, '').split(' ').slice(0, 3).join(' ') };
  } catch (e) { scores[it.id] = { urban: -1, top: 'error' }; }
  if (++n % 100 === 0) { console.log('  scored', n, '/', todo.length); fs.writeFileSync(OUT, JSON.stringify(scores)); }
}
fs.writeFileSync(OUT, JSON.stringify(scores));
const vals = Object.values(scores).map((s) => s.urban).filter((v) => v >= 0).sort((a, b) => a - b);
console.log('scored', vals.length, 'median urban', vals[vals.length >> 1], 'share > 0.5:', (vals.filter((v) => v > 0.5).length / vals.length).toFixed(2));
