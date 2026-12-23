// a bot plays in the page while pictures are taken: node tools/flatline/watch.mjs OUT [--wave 3] [--secs 24] [--query '&tier=0'] [--every 3] [--url URL]. Frame times too
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; }, wave = +opt('wave', 3), secs = +opt('secs', 24), every = +opt('every', 3), q = opt('query', ''), slow = +opt('slow', 1), base = opt('url', 'http://localhost:5207/flatline.html'), out = a[0]; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message.slice(0, 400), e.stack?.split('\n')[1]); }); p.on('console', (m) => m.type() === 'error' && bad++ < 5 && console.log(m.text().slice(0, 700)));
await p.goto(`${base}?${q}`); await p.waitForFunction(() => window.__fl, null, { timeout: 90000 });
if (slow > 1) { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: slow }); }
await p.evaluate((wave) => {
  const P = __fl.play, s = P.sim, wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)); P.begin(wave); P.tips = 9; for (const g of ['smg', 'carbine', 'shotgun', 'rocket']) s.p.guns[g] = { mag: 4, spare: 200 }; s.p.guns.katana = { mag: 1, spare: Infinity };
  let t = null, n = 0, side = 1; window.__ms = []; let last = 0; const f = (x) => { if (last) __ms.push(x - last); last = x; requestAnimationFrame(f); }; requestAnimationFrame(f);
  const was = P.input.bind(P);
  P.input = (dt) => { const i = was(dt), p = s.p, e = s.eye(); n++; if (s.phase === 'pick') { if (n % 90 === 0) P.take(n % 3); return i; } if (p.heart < 45 && p.arrest <= 0) p.heart = 70; p.nades = Math.max(p.nades, 1);
    if (n % 8 === 0) t = s.foes.filter((q) => q.alive && s.s.clear(e, { x: q.x, y: q.y + 1.3, z: q.z })).sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z))[0];
    if (t?.alive) { const x = t.x - e.x, y = t.y + 1.45 * t.k.size - e.y, z = t.z - e.z, d = Math.hypot(x, z), k = 1 - Math.exp(-dt * 13); P.yaw += wrap(Math.atan2(-x, -z) - P.yaw) * k; P.pitch += (Math.atan2(y, d) - P.pitch) * k; i.fire = Math.abs(wrap(Math.atan2(-x, -z) - P.yaw)) < 0.09 && (n % 5 < 4); if (n % 50 === 0) side = -side; i.x = side; i.z = d > 9 ? -1 : d < 4 ? 0.6 : 0; i.kick = d < 2.5 || s.foes.some((q) => q.alive && q.dazed > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 6); if (n % 230 === 0 && d > 6) i.hook = true; i.hooking = true; if (n % 400 === 0) i.nade = true; if (n % 160 === 0) i.gun = ['smg', 'carbine', 'shotgun', 'katana', 'rocket'][(n / 160) % 5]; if (n % 700 === 300) i.slow = true; }
    else { const f2 = s.foes.find((q) => q.alive); if (f2) { s.bw ??= Object.assign(Object.create(s.ways), { far: new Float32Array(s.ways.at.length) }); s.ba ??= { node: -1 }; if (n % 20 === 0) s.bw.aim(f2); const g = s.bw.step(s.ba, p); if (g) { P.yaw += wrap(Math.atan2(-(g.x - p.x), -(g.z - p.z)) - P.yaw) * 0.16; P.pitch *= 0.9; i.z = -1; } } }
    i.jump = n % 130 === 0; i.dash = n % 190 === 0; i.yaw = P.yaw; i.pitch = P.pitch; return i; };
}, wave);
const t0 = Date.now(); for (let k = 0; Date.now() - t0 < secs * 1000; k++) { await p.waitForTimeout(every * 1000); await p.screenshot({ path: `${out}/w${String(k).padStart(2, '0')}.png` }); }
const r = await p.evaluate(() => { const m = __ms.slice(60).sort((x, y) => x - y), P = __fl.play; return { frames: m.length, median: m[m.length >> 1], p95: m[Math.floor(m.length * 0.95)], p99: m[Math.floor(m.length * 0.99)], worst: m[m.length - 1], ease: __fl.stage.ease, wave: P.sim.wave + 1, kills: P.sim.kills, state: P.state, bodies: P.bodies.length }; });
console.log(JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)), bad, 'errors'); await b.close(); process.exit(bad ? 1 : 0);
