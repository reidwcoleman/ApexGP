// Where the Chromebook version stutters: the first minute after it starts, on a slowed CPU, standing then driving.
// Every script run over --over ms is listed with what it was doing (needs an unminified build: vite build --minify false).
//   node tools/saltwater/litehitch.mjs [--port 5236] [--cpu 6] [--secs 45] [--over 60]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const over = +opt('over', 60), secs = +opt('secs', 45);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE] });
const p = await b.newPage({ viewport: { width: 1366, height: 768 }, userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36' }), s = await p.context().newCDPSession(p);
await s.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 6) });
await p.goto(`http://localhost:${opt('port', 5236)}/saltwater.html?play&fresh&nohud&time=15&at=${opt('at', '590,-36,0')}${opt('query', '')}`, { waitUntil: 'commit' });
await p.waitForFunction(() => window.saltwater, null, { timeout: 180000, polling: 100 });
await s.send('Profiler.enable'); await s.send('Profiler.setSamplingInterval', { interval: 1000 }); await s.send('Profiler.start');
await p.evaluate((secs) => {
  const g = window.saltwater.game, t0 = performance.now(), P = [[-285, -300], [-285, 110], [36, 112], [36, 330], [-285, 334], [-285, 900]]; let i = 0, l = t0; const T = (window.__T = []);
  const f = () => { const t = performance.now(), e = (t - t0) / 1000; T.push([e, t - l]); l = t;
    if (e > secs * 0.5) { if (!g.inCar) { g.enter(g.parked[0]); g.inCar.place(-285, -560, 0); } const v = g.inCar; if (v) { if (Math.hypot(P[i][0] - v.pos.x, P[i][1] - v.pos.z) < 14) i = (i + 1) % P.length; const a = Math.atan2(P[i][0] - v.pos.x, P[i][1] - v.pos.z); v.vel.set(Math.sin(a) * 24, Math.cos(a) * 24); v.yaw = a; v.yawRate = 0; v.health = 1000; g.health = 100; } }
    if (e < secs) requestAnimationFrame(f); }; requestAnimationFrame(f);
}, secs);
await p.waitForTimeout((secs + 1) * 1000);
const { profile: Q } = await s.send('Profiler.stop'), by = new Map(Q.nodes.map((n) => [n.id, n])), par = new Map(); for (const n of Q.nodes) for (const k of n.children ?? []) par.set(k, n.id);
const T = await p.evaluate(() => window.__T), F = T.map((x) => x[1]).sort((a, b) => a - b);
console.log(`${T.length} frames, p50 ${F[F.length >> 1].toFixed(0)} p99 ${F[Math.floor(F.length * 0.99)].toFixed(0)} max ${F.at(-1).toFixed(0)} ms; over 50 ms: ${F.filter((x) => x > 50).length}, over 100: ${F.filter((x) => x > 100).length}, over 250: ${F.filter((x) => x > 250).length}; worst at ${T.filter((x) => x[1] > 100).map((x) => `${x[0].toFixed(0)}s:${x[1].toFixed(0)}`).slice(0, 24).join(' ')}`);
// runs: unbroken stretches of script (between idle samples)
const nm = (n) => `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`, root = (id) => { let q = id, last = id; while (par.get(q)) { last = q; q = par.get(q); } return last; };
const runs = []; let cur = null, t = 0;
Q.samples.forEach((id, i) => { const d = Q.timeDeltas[i] / 1000; t += d; const n = by.get(id), idle = /^\((idle|program)\)$/.test(n.callFrame.functionName), r = root(id); if (idle || (cur && cur.r !== r)) { if (cur) runs.push(cur); cur = null; } if (!idle) { cur ??= { r, at: t, ms: 0, m: new Map() }; cur.ms += d; const seen = new Set(); for (let q = id; q; q = par.get(q)) { const k = nm(by.get(q)); if (!seen.has(k)) seen.add(k), cur.m.set(k, (cur.m.get(k) ?? 0) + d); } } });
for (const r of runs.filter((r) => r.ms > over).sort((a, b) => b.ms - a.ms).slice(0, +opt('top', 16))) console.log(`${(r.at / 1000).toFixed(1)} s  ${r.ms.toFixed(0)} ms  ${[...r.m].filter(([k]) => !/^\(root|^\(anon/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 11).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' > ')}`);
await b.close();
