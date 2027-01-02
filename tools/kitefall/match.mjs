// A real match as a cheap Chromebook has it: the lighter mode, the processor slowed 6x, an autopilot playing from the leap onwards, every frame timed.
// node tools/kitefall/match.mjs [url] [--secs 50] [--from 0] [--rate 6] [--full] [--shots dir]
// --from: start timing this far into the match (what comes before is run unslowed and undrawn). --full: leap to the end of the match, in real time.
// "seen" is what really came up on the screen; "own work" is the game's share of a frame, put right for whatever else the computer was doing.
import { chromium } from 'playwright-core';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = (n) => process.argv.includes('--' + n);
const url = /^http/.test(process.argv[2] ?? '') ? process.argv[2] : 'http://localhost:5291/kitefall.html?lean', rate = +arg('rate', 6), secs = has('full') ? 1500 : +arg('secs', 50), from = +arg('from', 0), dir = arg('shots', '');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage(), cdp = await p.context().newCDPSession(p);
let errs = 0; p.on('pageerror', (e) => (errs++, console.log('ERR', e.message, (e.stack ?? '').split('\n')[1] ?? '')));
const slow = (r) => cdp.send('Emulation.setCPUThrottlingRate', { rate: r });
await p.goto(url, { waitUntil: 'commit' });
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 240000, polling: 300 });
await p.waitForFunction(() => kf.cast.ready.length >= kf.cast.ids.length, null, { timeout: 60000 }).catch(() => {});
await p.evaluate(async (from) => {
  window.sum = () => { let x = 1, q = 0; const o = [{ v: 1 }, { v: 2 }, { v: 3 }, { v: 4 }]; for (let i = 0; i < 30000; i++) { x = (x * 1.0000001 + o[i & 3].v) % 1000; q += x > 500 ? 1 : 2; } return q; };
  for (let i = 0; i < 400; i++) sum();
  window.best = 1e9; for (let i = 0; i < 60; i++) { const s = performance.now(); for (let k = 0; k < 20; k++) sum(); best = Math.min(best, (performance.now() - s) / 20); }
  const g = kf; g.hour = 0; g.prog.s.games = 9; g.solo(); const m = g.m, me = g.me;
  // the autopilot sits where the keys and mouse do; it is kept on its feet so the whole stretch is played
  let yaw = 0, pitch = 0; g.readInput = () => { const i = m.think(me, 1 / 60); yaw = i.yaw; pitch = i.pitch; const d = ((yaw - g.yaw + 9.4248) % 6.2832) - 3.1416; g.yaw += Math.max(-0.12, Math.min(0.12, d)); g.pitch += Math.max(-0.08, Math.min(0.08, pitch - g.pitch)); i.yaw = g.yaw; i.pitch = g.pitch; return i; };
  window.god = setInterval(() => { if (me.alive) { me.hp = 100; me.sh = Math.max(me.sh, 60); } }, 100);
  if (from) { g.noDraw = true; g.hold = true; for (let n = 0; n < from * 30 && g.state === 'play'; n++) { g.frame(1 / 30); if (n % 60 === 0) { me.hp = 100; await new Promise((r) => setTimeout(r, 0)); } } g.noDraw = false; g.hold = false; }
  const L = (window.log = []), f0 = g.frame.bind(g); g.frame = (d) => { const s = performance.now(); f0(d); const e = performance.now(); sum(); L.push([s, e - s, performance.now() - e, g.r.info.render.calls, g.r.info.render.triangles, g.w.thrift]); };
}, from);
await slow(rate); await p.waitForTimeout(1500); await p.evaluate(() => { log.length = 0; });
const t0 = Date.now(); let n = 0;
while (Date.now() - t0 < secs * 1000) { await p.waitForTimeout(Math.min(10000, secs * 1000 - (Date.now() - t0) + 20)); if (dir) await p.screenshot({ path: `${dir}/m${from}-${n++}.jpg`, quality: 70 }); if (await p.evaluate(() => kf.state !== 'play')) break; }
const R = await p.evaluate((rate) => {
  const L = log, out = [], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, at = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))];
  const fair = L.map((l, i) => (l[1] / mean(L.slice(Math.max(0, i - 25), i + 26).map((q) => q[2]))) * best * rate), gaps = L.map((l, i) => (i ? l[0] - L[i - 1][0] : 16.7));
  const row = (a, z) => { const g = gaps.slice(a, z), w = fair.slice(a, z), q = L.slice(a, z); return { fps: (1000 * g.length) / g.reduce((x, y) => x + y, 0), on: g.filter((v) => v < 18.5).length / g.length, worst: Math.max(...g), p99: at(g, 0.99), work: at(w, 0.5), w95: at(w, 0.95), w99: at(w, 0.99), fit: w.filter((v) => v < 15.4).length / w.length, busy: mean(q.map((e) => e[2])) / (best * rate), calls: mean(q.map((e) => e[3])), tris: mean(q.map((e) => e[4])), thrift: mean(q.map((e) => e[5])) }; };
  let a = 1; for (let i = 1; i <= L.length; i++) if (i === L.length || L[i][0] - L[a][0] > 10000) { if (i - a > 30) out.push(row(a, i)); a = i; }
  const big = gaps.map((g, i) => [g, i]).filter(([g]) => g > 50).map(([g, i]) => [Math.round(g), +((L[i][0] - L[0][0]) / 1000).toFixed(1), Math.round(L[i - 1]?.[1] ?? 0)]);
  return { out, all: row(1, L.length), big, t: kf.m?.t, left: kf.m?.left, kills: kf.me.kills, state: kf.state };
}, rate);
const line = (k, r) => console.log(k.padEnd(9), `seen ${r.fps.toFixed(1)} fps, ${(r.on * 100).toFixed(0)}% of frames on time, worst ${r.worst.toFixed(0)} ms | own work ${r.work.toFixed(1)} ms, 95th ${r.w95.toFixed(1)}, 99th ${r.w99.toFixed(1)}, fits ${(r.fit * 100).toFixed(0)}% | computer ${r.busy.toFixed(2)}x, ${r.calls.toFixed(0)} draws, ${(r.tris / 1000).toFixed(0)}k tris, thrift ${r.thrift.toFixed(1)}`);
R.out.forEach((r, i) => line(`${from + i * 10} s`, r)); line('ALL', R.all);
console.log(`over 50 ms: ${R.big.length}`, JSON.stringify(R.big.slice(0, 30)), `| clock ${R.t?.toFixed(0)} s, ${R.left} left, ${R.kills} out by us, ${R.state}, errors ${errs}`);
await b.close();
