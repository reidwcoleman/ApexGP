// Kitefall as a cheap Chromebook has it: the lighter mode, the processor slowed 6x. Times the loading, then plays in five places, running and turning.
// node tools/kitefall/slow.mjs [url] [times slower] [folder for pictures] [places…]
// Whatever else the computer is doing slows the game too, so beside each frame a fixed little sum is timed: "on a quiet machine" is the frame's work
// put right by how slow that sum was. "on time" is how many frames would have made sixty a second.
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5291/kitefall.html?lean', rate = +(process.argv[3] ?? 6), out = process.argv[4], only = process.argv.slice(5);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage(), cdp = await p.context().newCDPSession(p);
p.on('pageerror', (e) => console.log('ERR', e.message));
const slow = (r) => cdp.send('Emulation.setCPUThrottlingRate', { rate: r });
await p.goto(url, { waitUntil: 'commit' }); await slow(rate); const t0 = Date.now();
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 240000, polling: 500 });
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's at', rate + 'x slower');
await slow(1);
await p.waitForFunction(() => kf.cast.ready.length >= 24, null, { timeout: 60000 }).catch(() => {});
await p.evaluate(() => {
  window.sum = () => { const s = performance.now(); let x = 1, q = 0; const o = [{ v: 1 }, { v: 2 }, { v: 3 }, { v: 4 }]; for (let i = 0; i < 60000; i++) { x = (x * 1.0000001 + o[i & 3].v) % 1000; q += x > 500 ? 1 : 2; } window.sunk = q; return performance.now() - s; };
  for (let i = 0; i < 400; i++) sum();
  // (the browser's clock only counts tenths of a millisecond: many at once, and the quickest lot of them)
  window.best = 1e9; for (let i = 0; i < 60; i++) { const s = performance.now(); for (let k = 0; k < 20; k++) sum(); best = Math.min(best, (performance.now() - s) / 20); }
  kf.hour = 0; kf.prog.s.games = 9; kf.solo();
  window.go = setInterval(() => { kf.me.hp = 100; kf.me.sh = 100; }, 100);
});
const measure = async (name, ms) => {
  const r = await p.evaluate(async ([ms, rate]) => {
    const gaps = [], work = [], ruler = [], fr = kf.frame, own = Object.hasOwn(kf, 'frame'), f0 = fr.bind(kf);
    kf.frame = (d) => { const s = performance.now(); f0(d); work.push(performance.now() - s); ruler.push(sum()); };
    let l = performance.now(); const end = l + ms;
    await new Promise((r) => { const f = () => { const n = performance.now(); gaps.push(n - l); l = n; n < end ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
    if (own) kf.frame = fr; else delete kf.frame;
    const at = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
    // each frame against the sums nearest it in time (the slowing-down comes in little stops and starts, so only their average means anything)
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, fair = work.map((w, i) => (w / mean(ruler.slice(Math.max(0, i - 25), i + 26))) * best * rate);
    gaps.shift();
    return { fps: (1000 * gaps.length) / gaps.reduce((a, c) => a + c, 0), p95: at(gaps, 0.95), busy: mean(ruler) / (best * rate), work: at(fair, 0.5), work95: at(fair, 0.95), worst: at(fair, 0.99), ok: fair.filter((v) => v < 15.4).length / fair.length, thrift: kf.w.thrift, calls: kf.r.info.render.calls };
  }, [ms, rate]);
  console.log(name.padEnd(9), `seen ${r.fps.toFixed(0)} fps (95th ${r.p95.toFixed(0)} ms) while the computer ran ${r.busy.toFixed(2)}x slow | on a quiet machine: ${r.work.toFixed(1)} ms a frame, 95th ${r.work95.toFixed(1)}, 99th ${r.worst.toFixed(1)}, on time ${(r.ok * 100).toFixed(0)}%`, `(thrift ${r.thrift}, ${r.calls} draws)`);
};
await slow(rate);
if (!only.length || only.includes('ferry')) { await p.waitForTimeout(2500); await measure('ferry', 5000); }
await slow(1); await p.evaluate(() => { for (let i = 0; i < 60 * 45; i++) kf.m.update(1 / 60); kf.me.air = 0; }); await slow(rate);
for (const [n, x, z] of [['cogspire', 40, 60], ['village', -190, 372], ['city', 600, -90], ['forest', 120, -440]]) {
  if (only.length && !only.includes(n)) continue;
  await p.evaluate(([x, z]) => { const a = kf.me; a.air = 0; a.b.x = x; a.b.z = z; a.b.y = kf.w.solids.floorAt(x, z, 300).y; a.b.vx = a.b.vy = a.b.vz = 0; a.soft = true; a.hp = 100; kf.w.force = true; }, [x, z]);
  await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); await p.waitForTimeout(2500);
  // (looking about by hand's speed, in the page itself, so nothing outside has to keep up)
  await p.evaluate(() => { window.spin = true; let l = performance.now(); const f = (n) => { kf.yaw += Math.min(0.1, (n - l) / 1000) * 1.9; l = n; spin && requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await measure(n, 7000);
  await p.evaluate(() => { spin = false; });
  if (out) await p.screenshot({ path: `${out}/slow-${n}.png` });
  await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
}
await b.close();
