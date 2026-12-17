// Saltwater on a pretend Chromebook: the built game (vite preview) in headless Chrome with a ChromeOS user agent and a
// slowed CPU. Loads it, stands about, drives through town, starts a chase; reports load time, frame times (the bad ones
// too), where the script time goes and how much memory it holds.
// --soft draws in software: the cost of pixels and vertices, which a fast Mac hides (compare runs with each other, not with a real machine)
//   node tools/saltwater/litebench.mjs [--port 5234] [--cpu 6] [--net] [--soft] [--scale 0.6] [--profile] [--only stand,drive,chase] [--secs 12]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, has = (k) => A.includes('--' + k);
const port = opt('port', '5234'), cpu = +opt('cpu', 6), secs = +opt('secs', 12), only = opt('only', 'stand,drive,chase').split(',');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [has('soft') ? '--use-angle=swiftshader' : ANGLE, '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36' });
const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
const errs = [];
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
let bytes = 0; await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
if (has('net')) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (20e6 / 8), uploadThroughput: 1e6 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
const t0 = Date.now();
await page.goto(`http://localhost:${port}/saltwater.html?play&fresh&nohud&time=${opt('time', 15)}&at=${opt('at', '590,-36,0')}${A.includes('--scale') ? '&scale=' + opt('scale') : ''}${opt('query', '')}`, { waitUntil: 'commit' });
await page.waitForFunction(() => window.saltwater, null, { timeout: 180000, polling: 100 });
const load = (Date.now() - t0) / 1000, b0 = bytes;
console.log(`playable after ${load.toFixed(1)} s, ${(b0 / 1e6).toFixed(1)} MB  boot ${JSON.stringify(await page.evaluate(() => window.swBoot))}`);
// one yardstick sum, so a busy Mac shows
const yard = () => page.evaluate(() => { const t = performance.now(); let x = 0; for (let i = 0; i < 4e6; i++) x += Math.sqrt(i); return performance.now() - t + (x < 0 ? 1 : 0); });
const rec = async (name, setup, each) => {
  await page.evaluate(setup);
  await page.waitForTimeout(1500);
  if (has('profile')) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const r = await page.evaluate(async ([secs, each]) => {
    const S = window.saltwater, g = S.game, T = [], J = [], f = each ? new Function('S', 'g', 't', each) : null, info = S.pipe.renderer.info;
    let calls = 0, tris = 0, n = 0; const up = g.update.bind(g); let gu = 0;
    g.update = (d) => { const a = performance.now(); up(d); gu += performance.now() - a; };
    const orig = S.pipe.render.bind(S.pipe); let ru = 0; S.pipe.render = (d) => { const a = performance.now(); orig(d); ru += performance.now() - a; calls += info.render.calls; tris += info.render.triangles; n++; };
    const t0 = performance.now(); let l = t0;
    await new Promise((done) => { const step = () => { const t = performance.now(); T.push(t - l); l = t; f?.(S, g, (t - t0) / 1000); if (t - t0 > secs * 1000) done(); else requestAnimationFrame(step); }; requestAnimationFrame(step); });
    g.update = up; S.pipe.render = orig; T.shift(); const s = [...T].sort((a, b) => a - b), q = (k) => s[Math.min(s.length - 1, Math.floor(s.length * k))];
    return { fps: (T.length / T.reduce((a, b) => a + b, 0)) * 1000, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), over50: T.filter((x) => x > 50).length, game: gu / n, render: ru / n, calls: calls / n, tris: tris / n / 1e3, ratio: S.pipe.renderer.getPixelRatio(), crowd: S.pipe.crowd, heap: performance.memory.usedJSHeapSize / 1e6, geo: info.memory.geometries, tex: info.memory.textures, prog: info.programs.length };
  }, [secs, each]);
  console.log(`${name.padEnd(6)} ${r.fps.toFixed(0)} fps  p50 ${r.p50.toFixed(1)} p95 ${r.p95.toFixed(1)} p99 ${r.p99.toFixed(1)} max ${r.max.toFixed(0)} ms, ${r.over50} frames over 50 ms | game ${r.game.toFixed(1)} render ${r.render.toFixed(1)} ms | ${r.calls.toFixed(0)} draws ${r.tris.toFixed(0)}k tris ratio ${r.ratio.toFixed(2)} crowd ${(r.crowd ?? 1).toFixed(2)} | heap ${r.heap.toFixed(0)} MB geo ${r.geo} tex ${r.tex} prog ${r.prog}`);
  if (has('profile')) {
    const { profile: p } = await cdp.send('Profiler.stop'), self = new Map(), dt = p.timeDeltas, by = new Map(p.nodes.map((x) => [x.id, x]));
    let total = 0; p.samples.forEach((id, i) => { const x = by.get(id).callFrame, k = `${x.functionName || '(anon)'} ${x.url.split('/').pop().slice(0, 24)}:${x.lineNumber + 1}:${x.columnNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i]); total += dt[i]; });
    if (has('total')) { const par = new Map(), tot = new Map(); for (const n of p.nodes) for (const k of n.children ?? []) par.set(k, n.id); p.samples.forEach((id, i) => { const seen = new Set(); for (let q = id; q; q = par.get(q)) { const c = by.get(q).callFrame, k = `${c.functionName || '(anon)'}:${c.lineNumber + 1}`; if (!seen.has(k)) seen.add(k), tot.set(k, (tot.get(k) ?? 0) + dt[i]); } }); for (const [k, v] of [...tot].sort((a, b) => b[1] - a[1]).slice(3, +opt('top', 28) + 3)) console.log(`   ${((v / total) * 100).toFixed(1).padStart(5)}%  ${k}`); return; }
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, +opt('top', 28))) console.log(`   ${((v / total) * 100).toFixed(1).padStart(5)}%  ${k}`);
  }
};
console.log(`yardstick ${(await yard()).toFixed(0)} ms`);
await page.waitForTimeout(+opt('settle', 20) * 1000);
const DRIVE = `const v = g.inCar; if (!v) return; const P = window.__path ??= [[-285, -300], [-285, 110], [36, 112], [36, 330], [-285, 334], [-285, 900]]; let i = window.__pi ??= 0; if (Math.hypot(P[i][0] - v.pos.x, P[i][1] - v.pos.z) < 14) i = window.__pi = (i + 1) % P.length; const [x, z] = P[i]; const a = Math.atan2(x - v.pos.x, z - v.pos.z), d = 24; v.vel.set(Math.sin(a) * d, Math.cos(a) * d); v.yaw = a; v.yawRate = 0; v.health = 1000; g.health = 100;`;
if (only.includes('stand')) await rec('stand', '0');
if (only.includes('drive')) await rec('drive', `(()=>{const g=saltwater.game;if(!g.inCar)g.enter(g.parked[0]);g.inCar.place(-285,-560,0);window.__pi=0;window.__path=undefined})()`, DRIVE);
if (only.includes('chase')) await rec('chase', `(()=>{const g=saltwater.game;if(!g.inCar)g.enter(g.parked[0]);g.inCar.place(-285,-560,0);window.__pi=0;g.police.level=4;g.police.lastKnown.copy(g.inCar.pos)})()`, DRIVE + 'g.police.level = 4; g.police.bustT = 0;');
if (only.includes('fight')) await rec('fight', `(()=>{const g=saltwater.game;if(g.inCar)g.exit();g.me.pos.set(40,0.15,172);window.__h=g.hurt;g.hurt=()=>{};g.police.level=4;g.police.lastKnown.copy(g.me.pos)})()`, 'g.police.level = 4; g.police.bustT = 0; g.arsenal.hot = 5;');
console.log(`yardstick ${(await yard()).toFixed(0)} ms, ${(bytes / 1e6).toFixed(1)} MB fetched in all` + (errs.length ? `\nERRORS ${[...new Set(errs)].slice(0, 5).join(' | ')}` : ''));
await browser.close();
