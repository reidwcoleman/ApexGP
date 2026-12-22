// The pictures of weapons and supplies in the bag and on the shelf, taken from the game itself and packed for it: run after changing how any of them looks.
// node tools/kitefall/icons.mjs   (dev server on 5291) writes public/kitefall/icons.webp + icons_lean.webp and src/kitefall/icons.json (which is where)
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
let keys = [];
for (const q of ['', '&lean']) {
  const p = await b.newPage({ viewport: { width: 900, height: 506 } });
  await p.goto('http://localhost:5291/kitefall.html?drawicons' + q);
  await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done') && !kf.toDraw.size, null, { timeout: 120000 });
  const r = await p.evaluate(() => {
    const l = [...kf.hud.icons.entries()], c = document.createElement('canvas'), n = 8;
    c.width = n * 128; c.height = Math.ceil(l.length / n) * 128;
    const g = c.getContext('2d');
    l.forEach(([, im], i) => g.drawImage(im, (i % n) * 128, Math.floor(i / n) * 128, 128, 128));
    return { keys: l.map(([k]) => k), url: c.toDataURL('image/webp', 1) };
  });
  keys = r.keys;
  const d = Buffer.from(r.url.split(',')[1], 'base64');
  writeFileSync(`public/kitefall/icons${q ? '_lean' : ''}.webp`, d);
  console.log(q || 'regular', keys.length, 'pictures', (d.length / 1024).toFixed(0), 'KB');
  if (!q) globalThis.first = keys.join(); else if (globalThis.first !== keys.join()) throw new Error('the two modes made them in a different order');
}
writeFileSync('src/kitefall/icons.json', JSON.stringify(keys));
await b.close();
