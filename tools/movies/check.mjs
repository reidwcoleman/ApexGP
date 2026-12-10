// Opens every copy of every film in Chrome, checks it plays and is about the right length, and saves a frame from a
// third of the way in to look at. Then it puts right what it found: copies that don't play go, the quicker one comes
// first, and a film with no free poster gets a still from itself.   node tools/movies/check.mjs <out dir> [film-id ...]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';
const sharp = createRequire(path.join(process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln'), 'package.json'))('sharp');
const out = process.argv[2], ids = process.argv.slice(3), wanted = (f) => !ids.length || ids.includes(f.id);
fs.mkdirSync(out, { recursive: true });
const FILE = new URL('../../public/movies/films.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(FILE));
const { films } = data;
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const jobs = films.filter(wanted).flatMap((f) => f.copies.map((c, i) => ({ f, c, i }))), bad = [];
await Promise.all(Array.from({ length: 7 }, async () => {
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  await p.setContent('<body style="margin:0;background:#000"><video muted style="width:400px;height:300px;object-fit:contain"></video>');
  for (let j; (j = jobs.shift()); ) {
    const url = 'https://archive.org/download/' + j.c.src.split('/').map(encodeURIComponent).join('/');
    const r = await p.evaluate(async (u) => {
      const v = document.querySelector('video'), t0 = performance.now();
      const on = (e, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow ' + e)), ms); v.addEventListener(e, () => { clearTimeout(t); ok(); }, { once: true }); v.onerror = () => { clearTimeout(t); no(new Error('media error ' + v.error?.code)); }; });
      try { v.src = u; v.load(); await on('loadeddata', 60000); const t = performance.now() - t0; v.currentTime = v.duration / 3; await on('seeked', 60000); return { s: v.duration, w: v.videoWidth, h: v.videoHeight, t: Math.round(t) }; } catch (e) { return { e: e.message }; }
    }, url).catch((e) => ({ e: e.message }));
    if (r.e || !r.w || Math.abs(r.s / j.c.s - 1) > 0.05) (j.c.bad = true), bad.push(`${j.f.title} copy ${j.i}: ${JSON.stringify(r)} ${j.c.src}`);
    else await p.screenshot({ path: path.join(out, `${j.f.id}.${j.i}.jpg`), type: 'jpeg', quality: 70 });
    if (r.t) j.c.t = r.t;
  }
}));
const ts = films.flatMap((f) => f.copies.map((c) => c.t)).filter(Boolean).sort((a, b) => a - b);
console.log(`${ts.length} copies play; first picture after ${ts[ts.length >> 1]} ms (median), ${ts.at(-1)} ms (slowest)\n${bad.length} bad\n${bad.join('\n')}`);
await b.close();

// ---------- put right ----------
// (seen by eye: the first copy's title cards are in Russian)
const FIRST = { 'battleship-potemkin-1925': 'PhantasmagoriaTheater' };
for (const f of films) {
  f.copies = f.copies.filter((c) => !c.bad);
  f.copies.sort((a, c) => (a.t > 12000) - (c.t > 12000));
  if (FIRST[f.id]) f.copies.sort((a, c) => c.src.startsWith(FIRST[f.id]) - a.src.startsWith(FIRST[f.id]));
  for (const c of f.copies) delete c.t;
}
data.films = films.filter((f) => f.copies.length);
const b2 = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const need = data.films.filter((f) => !f.art && wanted(f));
await Promise.all(Array.from({ length: 4 }, async () => {
  const p = await b2.newPage({ viewport: { width: 960, height: 720 } });
  for (let f; (f = need.shift()); ) {
    await p.setContent('<body style="margin:0;background:#000"><video muted style="width:960px;height:720px;object-fit:cover"></video>');
    let best = null;
    for (const at of [0.12, 0.22, 0.31, 0.42, 0.55, 0.64, 0.73, 0.82]) {
      const ok = await p.evaluate(async ([u, at]) => {
        const v = document.querySelector('video');
        const on = (e) => new Promise((ok, no) => { const t = setTimeout(no, 45000); v.addEventListener(e, () => { clearTimeout(t); ok(); }, { once: true }); });
        try { if (!v.src) { v.src = u; await on('loadeddata'); } v.currentTime = v.duration * at; await on('seeked'); return true; } catch { return false; }
      }, ['https://archive.org/download/' + f.copies[0].src.split('/').map(encodeURIComponent).join('/'), at]);
      if (!ok) continue;
      const shot = await p.screenshot({ type: 'png' });
      // the liveliest picture: plenty of light and dark, neither black nor washed out, detail in the middle
      const st = await sharp(shot).extract({ left: 240, top: 0, width: 480, height: 720 }).greyscale().stats();
      const c = st.channels[0], score = st.entropy * 10 + c.stdev * 0.5 - Math.abs(c.mean - 95) * 0.35;
      if (!best || score > best.score) best = { score, shot };
    }
    if (!best) { f.poster = false; continue; }
    await sharp(best.shot).resize(400, 600, { fit: 'cover', position: 'attention' }).modulate({ brightness: 1.06 }).webp({ quality: 78 }).toFile(new URL(`../../public/movies/posters/${f.id}.webp`, import.meta.url).pathname);
    f.poster = true;
  }
}));
await b2.close();
fs.writeFileSync(FILE, JSON.stringify(data));
console.log(`${data.films.length} films kept`);
