// What one frame of the lighter mode costs the processor, in processor time, which other programs running don't add to. Turned into "at 6x slower".
// node tools/kitefall/cost.mjs [ports, live and new: 5292,5291] [rounds] [places…]
import { chromium } from 'playwright-core';
const ports = (process.argv[2] ?? '5291').split(','), rounds = +(process.argv[3] ?? 6), only = process.argv.slice(4), N = 90;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const P = await Promise.all(ports.map(async (port) => {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage(), c = await p.context().newCDPSession(p);
  p.on('pageerror', (e) => console.log(port, 'ERR', e.message));
  await p.goto(`http://localhost:${port}/kitefall.html?lean`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done') && kf.cast.ready.length >= 24, null, { timeout: 120000 });
  await p.evaluate((T) => { let s = 9; Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; kf.hour = 0; kf.prog.s.games = 9; kf.hold = true; kf.solo(); for (let i = 0; i < 60 * 45; i++) kf.m.update(1 / 60); kf.me.air = 0; kf.w.thrift = T; kf.strain = () => { kf.w.thrift = kf.m.thrift = T; }; }, port === '5292' ? 2 : +(process.env.TH ?? 2));
  await c.send('Performance.enable', { timeDomain: 'threadTicks' });
  return { port, p, spent: async () => (await c.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value };
}));
for (const [n, x, z] of [['cogspire', 40, 60], ['village', -190, 372], ['city', 600, -90], ['forest', 120, -440]]) {
  if (only.length && !only.includes(n)) continue;
  const got = new Map(P.map((q) => [q.port, []]));
  const lap = (N) => new Promise((res) => {
    const a = kf.me; let k = 0; kf.virtual.add('KeyW');
    const f = () => { a.hp = a.sh = 100; kf.yaw += 0.032; if (Math.hypot(a.b.x - X0[0], a.b.z - X0[1]) > 45) { a.b.x = X0[0]; a.b.z = X0[1]; a.b.y = kf.w.solids.floorAt(X0[0], X0[1], 300).y; } kf.frame(1 / 60); if (++k < N) requestAnimationFrame(f); else { kf.virtual.clear(); res(kf.r.info.render.calls); } };
    requestAnimationFrame(f);
  });
  for (const { p } of P) { await p.bringToFront(); await p.evaluate(([x, z]) => { const a = kf.me; window.X0 = [x, z]; a.air = 0; a.b.x = x; a.b.z = z; a.b.y = kf.w.solids.floorAt(x, z, 300).y; a.b.vx = a.b.vy = a.b.vz = 0; kf.w.force = true; }, [x, z]); await p.evaluate(lap, 40); }
  for (let r = 0; r < rounds; r++) for (const { port, p, spent } of r & 1 ? [...P].reverse() : P) { await p.bringToFront(); const t = await spent(); const calls = await p.evaluate(lap, N); got.get(port).push({ ms: ((await spent()) - t) / N * 6000, calls }); }
  console.log(n.padEnd(9), [...got].map(([port, l]) => { l.sort((a, c) => a.ms - c.ms); return `${port}: ${l[0].ms.toFixed(1)} ms best, ${l[l.length >> 1].ms.toFixed(1)} middle, ${l[0].calls} draws`; }).join('   |   '));
}
await b.close();
