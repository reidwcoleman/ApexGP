// The frame rate through one whole match in Chromebook mode on a processor slowed down: every frame from
// kickoff to the final whistle, goals and replays included.
//   node tools/boost/match.mjs [port] [map] [minutes] [slower by] [cars a side]
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port = '5233', map = 'park', min = '5', rate = '6', size = '3'] = process.argv.slice(2);
const load = () => execSync('sysctl -n vm.loadavg').toString().trim();
const l0 = load();
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
const cdp = await p.context().newCDPSession(p);
await p.goto(`http://localhost:${port}/boost.html?auto=1&size=${size}&skill=0.8&min=${min}&map=${map}&weather=clear&time=day&chromebook=1&seed=1`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
await p.evaluate(() => {
  const g = window.__boost, F = (window.__f = []);
  // (your own car driven at the ball, boosting, so there's action round the camera)
  g.inputHook = () => {
    const w = g.world, c = w.cars[g.me], b = w.ball.pos;
    if (!c) return null;
    const f = c.rot.f, dx = b.x - c.pos.x, dy = b.y - c.pos.y;
    const steer = Math.max(-1, Math.min(1, Math.atan2(f.x * dy - f.y * dx, f.x * dx + f.y * dy) * 2.2));
    return { throttle: 1, steer, pitch: 0, yaw: 0, roll: 0, jump: Math.random() < 0.02, boost: Math.abs(steer) < 0.4, handbrake: Math.abs(steer) > 0.95, airRoll: false };
  };
  let last = performance.now();
  const tick = () => {
    const n = performance.now();
    F.push([n - last, g.world.phase, g.stage.canvas.width]);
    last = n;
    window.__over = g.world.phase === 'end' || g.world.phase === 'over';
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const t0 = Date.now(), most = (+min * 60 + 240) * 1000;
while (Date.now() - t0 < most && !(await p.evaluate(() => window.__over))) await p.waitForTimeout(4000);
const { F, score } = await p.evaluate(() => ({ F: window.__f, score: window.__boost.world.score }));
await b.close();
const fps = (a) => (a.length * 1000) / a.reduce((s, x) => s + x[0], 0);
const T = F.map((x) => x[0]).sort((a, c) => a - c), at = (k) => T[Math.min(T.length - 1, Math.floor(T.length * k))];
// the match in ten-second pieces
const P = [];
let cur = [], sum = 0;
for (const x of F) { cur.push(x); sum += x[0]; if (sum >= 10000) { P.push(fps(cur)); cur = []; sum = 0; } }
const by = {};
for (const x of F) (by[x[1]] ??= []).push(x);
console.log(`${map} ${size}v${size}, ${min}-minute match, ${rate}x slower: ${fps(F).toFixed(1)} fps on average over ${(F.reduce((s, x) => s + x[0], 0) / 1000).toFixed(0)} s, ${F.length} frames, score ${JSON.stringify(score)}, ended ${F.at(-1)[1]}`);
console.log(`frames: half under ${at(0.5).toFixed(1)} ms, 1 in 20 over ${at(0.95).toFixed(1)}, 1 in 100 over ${at(0.99).toFixed(1)}, worst ${T.at(-1).toFixed(0)}; ${T.filter((x) => x > 80).length} over 80 ms, ${T.filter((x) => x > 25).length} over 25 ms`);
console.log('each 10 s:', P.map((x) => x.toFixed(0)).join(' '));
console.log('by phase:', Object.entries(by).map(([k, v]) => `${k} ${fps(v).toFixed(1)} (${(v.reduce((s, x) => s + x[0], 0) / 1000).toFixed(0)} s)`).join(', '), '| widths', [...new Set(F.map((x) => x[2]))].join(','));
console.log(`load ${l0} -> ${load()}`, errs.length ? 'ERRORS ' + errs[0] : 'no errors');
