// The pictures on the phone (public/saltwater/ui/{cars,homes}/*.webp), taken in the game itself with the full renderer.
// Run after adding a car or a home, with the dev server up:  node tools/saltwater/phone_photos.mjs http://localhost:5340 [cars|homes|<name> ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright-core');
const sharp = createRequire(path.join(process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln'), 'package.json'))('sharp');
const [base = 'http://localhost:5173', ...want] = process.argv.slice(2);
const OUT = path.join(ROOT, 'public/saltwater/ui');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
await p.goto(`${base}/saltwater.html?play&fresh&onfoot&nohud&lite=0&time=15.6`);
await p.waitForFunction(() => window.saltwater, null, { timeout: 120000 });
await p.waitForTimeout(9000);
// (the detailed car bodies come in behind the game)
await p.waitForFunction(() => window.swBoot.bodies, null, { timeout: 120000, polling: 500 });
console.log('bodies in', await p.evaluate(() => [swBoot.bodies, saltwater.game.d.cars.objects.get('stiletto').geometry.index.count / 3]));
await p.waitForTimeout(6000);
const doing = (kind, n) => !want.length || want.includes(kind) || want.includes(n);
const snap = async (kind, n, w, h) => {
  const png = await p.screenshot();
  fs.mkdirSync(path.join(OUT, kind), { recursive: true });
  await sharp(png).resize(w, h, { fit: 'cover' }).webp({ quality: 80 }).toFile(path.join(OUT, kind, n + '.webp'));
  console.log(kind, n);
};
// ---- cars: on Seawall Avenue, the Seaglass behind
const types = await p.evaluate(() => [...saltwater.game.d.cars.objects.entries()].filter(([, o]) => o.car).map(([k]) => k).filter((k) => !/_/.test(k)));
for (const t of types) {
  if (!doing('cars', t)) continue;
  const ok = await p.evaluate((t) => {
    const g = saltwater.game;
    if (window.__car) g.removeCar(window.__car);
    for (const h of [...g.peds.list]) g.peds.despawn(h);
    g.peds.max = 0;
    let v;
    try { v = g.spawnCar(t, 601.8, -60, Math.PI, undefined); } catch { return false; }
    const c = v.spec.paints[0];
    v.mat.userData.kit.uPaint.value.set(c);
    v.setLod?.(false);
    window.__car = v;
    g.me.pos.set(612, 0.1, -40);
    for (const c of [...g.traffic.cars]) if (Math.hypot(c.pos.x - 601, c.pos.z + 60) < 40) g.traffic.remove(c);
    // (nothing parked between it and the camera)
    for (let q; (q = g.kerbside.nearest(604, -63, 9)); ) g.kerbside.take(q.index);
    const L = v.meta.L, k = Math.max(L, 4.1) * 0.6;
    g.d.params.set('cam', [601.8 + k * 1.1, 1.3, -60 - k * 1.2, 601.8, 0.62, -60.2].join());
    return true;
  }, t);
  if (!ok) continue;
  await p.waitForTimeout(1300);
  await snap('cars', t, 560, 280);
}
// ---- homes: from across the street
const homes = await p.evaluate(() => saltwater.game.homes.places.map((q) => q.spec.id));
for (const id of homes) {
  if (!doing('homes', id)) continue;
  await p.evaluate((id) => {
    const g = saltwater.game, q = g.homes.place(id), l = q.lot, tall = /condo|tower/.test(l.type), deco = /deco/.test(l.type);
    if (window.__car) { g.removeCar(window.__car); window.__car = null; }
    const back = tall ? 62 : deco ? 25 : /med/.test(l.type) ? 16 : 9.5, side = tall ? 34 : deco ? 13 : /med/.test(l.type) ? 9 : 4.5, up = tall ? 22 : deco ? 5 : 3.1;
    const f = { x: Math.sin(l.rot), z: Math.cos(l.rot) }, d = (Math.abs(f.x) > 0.5 ? l.hw : l.hd) + back;
    g.me.pos.set(l.x + f.x * (d + 14), 0.1, l.z + f.z * (d + 14));
    g.d.params.set('cam', [l.x + f.x * d + f.z * side, up, l.z + f.z * d - f.x * side, l.x, tall ? 44 : deco ? 8 : /med/.test(l.type) ? 5.5 : 2.4, l.z].join());
  }, id);
  await p.waitForTimeout(4200);
  await snap('homes', id, 640, 360);
}
await b.close();
