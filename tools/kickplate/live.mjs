// Kickplate as a player gets it: real clicks and keys, the clock running. Says how even the frames were.
//   node tools/kickplate/live.mjs OUT [secs] [query]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, secs = '70', query = ''] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', (e.stack ?? e.message).slice(0, 500)); });
p.on('console', (m) => m.type() === 'error' && (bad++, console.log('error', m.text().slice(0, 600), m.location().url)));
const t0 = Date.now();
await p.goto('http://localhost:5194/kickplate.html' + query);
await p.waitForFunction(() => window.__kp, null, { timeout: 90000 });
console.log('ready in', Date.now() - t0, 'ms');
await p.waitForTimeout(1600);
await p.screenshot({ path: `${out}/menu.png` });
await p.evaluate(() => { const g = (window.gaps = []); let l = performance.now(); const f = () => { const n = performance.now(); g.push([n - l, __kp.play.match?.phase]); l = n; requestAnimationFrame(f); }; f(); });
await p.evaluate(() => { const P = __kp.play; window.log = []; const w = (o, k, n) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a), d = performance.now() - t; if (d > 12) log.push(n + ' ' + d.toFixed(0)); return r; }; }; w(P, 'frame', 'frame'); w(P.stage, 'broke', 'broke'); w(P.stage, 'render', 'render'); w(P.stage.shell, 'update', 'shell'); w(P.nav.constructor.prototype, 'mend', 'mend'); w(P.nav.constructor.prototype, 'path', 'path'); w(P.hud, 'update', 'hud'); w(P, 'on', 'on'); });
await p.click('#play');
await p.waitForTimeout(600);
console.log('mouse taken:', await p.evaluate(() => document.pointerLockElement?.id));
await p.keyboard.press('Digit1'); await p.waitForTimeout(400); await p.keyboard.press('Enter');
const until = Date.now() + Number(secs) * 1000;
let n = 0;
const cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
while (Date.now() < until) {
  const st = await p.evaluate(() => ({ phase: __kp.play.match?.phase, alive: __kp.play.me.alive, x: __kp.play.me.b.x, z: __kp.play.me.b.z }));
  if (st.phase === 'live' && st.alive && !(await p.evaluate(() => __kp.play.me.down > 0))) {
    // no aimbot: walks to a door, looks about, shoots a bit
    await p.keyboard.down('KeyW'); await p.mouse.move(640 + Math.sin(n) * 60, 360); await p.waitForTimeout(700); await p.keyboard.up('KeyW');
    await p.mouse.down({ button: 'right' }); await p.waitForTimeout(250); await p.mouse.down(); await p.waitForTimeout(300); await p.mouse.up(); await p.mouse.up({ button: 'right' });
    if (n === 1) await p.screenshot({ path: `${out}/live.png` });
    n++;
  } else await p.waitForTimeout(500);
}
await p.screenshot({ path: `${out}/late.png` });
{ // what the slow frames were doing: self time inside gaps of 30 ms or more spent under frame()
  const { profile: q } = await cdp.send('Profiler.stop'), by = new Map(q.nodes.map((x) => [x.id, x])), up = new Map(); for (const x of q.nodes) for (const c of x.children ?? []) up.set(c, x.id);
  const chain = (id) => { const o = []; for (let c = id; c; c = up.get(c)) o.push(by.get(c).callFrame.functionName || '~'); return o; };
  let run = [], tot = {}, inF = 0; const flush = () => { if (inF > 30000) for (const [id, d] of run) { const c = chain(id), k = c.slice(0, 5).join(' < '); tot[k] = (tot[k] ?? 0) + d; } run = []; inF = 0; };
  q.samples.forEach((id, i) => { const d = q.timeDeltas[i + 1] ?? 0; if (chain(id).includes('loop')) { run.push([id, d]); inF += d; } else flush(); }); flush();
  console.log(Object.entries(tot).sort((a, c) => c[1] - a[1]).slice(0, 12).map(([k, v]) => `${(v / 1000).toFixed(0)} ms ${k}`).join('\n'));
}
const g = await p.evaluate(() => gaps.slice(5)), ms = g.map((e) => e[0]).sort((a, c) => a - c), at = (q) => ms[Math.floor(ms.length * q)].toFixed(1);
console.log(`${ms.length} frames: middle ${at(0.5)} ms, 95% ${at(0.95)}, 99% ${at(0.99)}, over 40 ms: ${g.filter((e) => e[0] > 40).map((e) => `${e[0].toFixed(0)} (${e[1]})`).slice(0, 20).join(' ') || 'none'}`);
console.log('slow:', (await p.evaluate(() => log)).slice(0, 40).join(', '));
console.log(bad, 'errors');
await b.close();
