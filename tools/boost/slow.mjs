// A real match in Chromebook mode on a processor slowed down (6x by default): frames a second, the worst of
// them, and where the time goes.
//   node tools/boost/slow.mjs [port] [map] [cars a side] [slower by] [seconds] [profile 1|0] [weather] [time]
// GPU=6: the picture drawn with six times the pixels, so the graphics chip has six times the filling to do too.
// The slowing is of the page's own thread only, so what the browser's drawing process spends on each frame is
// measured too and multiplied up: it works alongside, so it has a frame's time (16.7 ms) of its own.
// (Not taskpolicy -b: macOS starves anything in the background, an empty page gets 5 frames a second.)
// Best on a static build with its names left in (the dev server compiles as it goes).
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port = '5233', map = 'tokyo', size = '3', rate = '6', secs = '14', prof = '1', weather = 'clear', time = 'day'] = process.argv.slice(2);
// (a busy machine spoils it: waits up to 45 s for other browsers' tests to finish, and says so if they don't)
const busy = () => +execSync("ps -Ao pcpu,comm | awk '/Chrome|node|blender|WebKit/ {s += $1} END {print s + 0}'").toString();
for (let i = 0; i < +(process.env.WAIT ?? 15) && busy() > 90; i++) await new Promise((q) => setTimeout(q, 3000));
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => m.type() === 'error' && /shader|program/i.test(m.text()) && errs.push(m.text().slice(0, 200)));
const cdp = await p.context().newCDPSession(p);
await p.goto(`http://localhost:${port}/boost.html?auto=1&size=${size}&skill=0.8&min=9&map=${map}&weather=${weather}&time=${time}&chromebook=1&seed=1`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +rate });
// (your own car driven at the ball, boosting, so there's action round the camera)
await p.evaluate(() => {
  const g = window.__boost;
  g.inputHook = () => {
    const w = g.world, c = w.cars[g.me], b = w.ball.pos;
    if (!c) return null;
    const f = c.rot.f, dx = b.x - c.pos.x, dy = b.y - c.pos.y;
    const s = f.x * dy - f.y * dx, d = f.x * dx + f.y * dy;
    const steer = Math.max(-1, Math.min(1, (Math.atan2(s, d) * 2.2)));
    return { throttle: 1, steer, pitch: 0, yaw: 0, roll: 0, jump: Math.random() < 0.02, boost: Math.abs(steer) < 0.4, handbrake: Math.abs(steer) > 0.95, airRoll: false };
  };
});
// GOALS=1: a goal every few seconds, for the explosions, the thrown cars and the replays
if (process.env.GOALS)
  await p.evaluate(() => {
    let s = 1;
    setInterval(() => {
      const w = window.__boost.world;
      if (w.phase === 'replay') window.__boost.skipReplay?.();
      if (w.phase !== 'play') return;
      w.placeBall(200, s * 4300, 300);
      w.ball.vel.set(0, s * 2600, 60);
      s = -s;
    }, 1500);
  });
const gpu = +(process.env.GPU ?? 1);
await p.evaluate((k) => {
  const s = window.__boost.stage;
  if (k <= 1) return;
  s.autoQuality = false;
  s.renderer.setPixelRatio(s.renderer.getPixelRatio() * Math.sqrt(k));
  s.renderer.setSize(innerWidth, innerHeight, false);
}, gpu);
await p.waitForTimeout(3500);
if (prof === '1') {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
}
const sys = await b.newBrowserCDPSession();
const gpuCpu = async () => (await sys.send('SystemInfo.getProcessInfo')).processInfo.find((x) => x.type === 'GPU').cpuTime * 1000;
// (a second at a time: other work on the machine only ever makes a second slower, so the quarter of them that
// were left in peace say what the game itself costs)
const wins = [];
const one = () => p.evaluate(async () => {
  const t = [];
  let last = performance.now();
  const end = last + 1000;
  while (last < end) {
    await new Promise((q) => requestAnimationFrame(q));
    const n = performance.now();
    t.push(n - last);
    last = n;
  }
  const s = window.__boost.stage, r = s.renderer.info.render;
  return { t, calls: r.calls, tris: r.triangles, px: s.canvas.width + 'x' + s.canvas.height, scale: s.scale, phase: window.__boost.world.phase };
});
for (let i = 0; i < +secs; i++) {
  const g0 = await gpuCpu();
  const w = await one();
  const sum = w.t.reduce((a, b) => a + b, 0);
  wins.push({ ...w, fps: (w.t.length / sum) * 1000, draw: (((await gpuCpu()) - g0) / w.t.length) * +rate });
}
const all = wins.flatMap((w) => w.t).sort((a, b) => a - b);
const q = (k, up) => { const v = wins.map((w) => w[k]).sort((a, b) => (up ? b - a : a - b)); return v[Math.floor(v.length / 4)]; };
const mid = (k) => wins.map((w) => w[k]).sort((a, b) => a - b)[wins.length >> 1];
const at = (k) => all[Math.min(all.length - 1, Math.floor(all.length * k))];
const r = { fps: all.length / (all.reduce((a, b) => a + b, 0) / 1000) };
const e = wins.at(-1);
const load = busy();
console.log(`${map} ${size}v${size} ${weather}${process.env.GOALS ? ' with goals' : ''}, ${rate}x slower, ${e.px}: ${q('fps', true).toFixed(1)} fps undisturbed (${r.fps.toFixed(1)} over all, half the seconds over ${mid('fps').toFixed(1)}); frame ${at(0.5).toFixed(1)} ms, 1 in 20 over ${at(0.95).toFixed(1)}, 1 in 100 over ${at(0.99).toFixed(1)}; drawing process ${q('draw').toFixed(1)} ms a frame at ${rate}x (half under ${mid('draw').toFixed(1)}); ${e.calls} draws, ${(e.tris / 1000) | 0}k tris, scale ${e.scale}${load > 260 ? ` [other work: ${load | 0}%]` : ''}${errs.length ? ' ERRORS ' + errs[0] : ''}`);
if (prof === '1') {
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const S = {}, T = {};
  let all = 0;
  for (const [id, us] of self) {
    const n = byId.get(id), nm = (x) => `${x.callFrame.functionName || '(anon)'}:${x.callFrame.lineNumber + 1}`;
    all += us;
    S[nm(n)] = (S[nm(n)] ?? 0) + us;
    const seen = new Set();
    for (let k = id; k !== undefined; k = parent.get(k)) {
      const m = nm(byId.get(k));
      if (!seen.has(m)) T[m] = (T[m] ?? 0) + us;
      seen.add(m);
    }
  }
  const pf = profile.endTime - profile.startTime, frames = r.fps * +secs;
  const show = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1000 / frames).toFixed(2).padStart(6)} ${k}`);
  const a = show(S, 34), c = show(T, 60).filter((x) => !/\((root|program|idle)\)/.test(x));
  console.log('ms a frame, itself                      | with what it calls');
  for (let i = 0; i < Math.max(a.length, 50); i++) console.log((a[i] ?? '').padEnd(42) + '| ' + (c[i] ?? ''));
}
await b.close();
