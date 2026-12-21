// what a frame and a big hole cost: node tools/kickplate/cost.mjs
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5194/kickplate.html');
await p.waitForFunction(() => window.__kp, null, { timeout: 90000 });
console.log(JSON.stringify(await p.evaluate(async () => {
  const P = __kp.play, S = __kp.stage, out = {}; P.halt = true;
  document.querySelector('.menu').hidden = true;
  P.start({ name: 'T', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', skill: 0.5, size: 5 }, 5);
  for (let i = 0; i < 60 * 6; i++) P.frame(1 / 60);
  P.me.hp = 1e6; Object.assign(P.me.b, { x: 5, y: 0, z: 6 }); P.match.phase = 'live'; P.match.clock = 100;
  const gl = S.r.getContext(), px = new Uint8Array(4), gpu = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) { P.frame(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(1); };
  const wrap = (o, k, name) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a); const d = performance.now() - t; const e = (out.calls ??= {})[name] ??= { n: 0, ms: 0, worst: 0 }; e.n++; e.ms += d; e.worst = Math.max(e.worst, d); return r; }; };
  for (const t of [2, 1, 0]) { S.tier = t; S.quality(); gpu(5); out['tier' + t] = gpu(60); }
  S.tier = 2; S.quality();
  S.sun.castShadow = false; gpu(5); out.noShadow = gpu(40); S.sun.castShadow = true;
  for (const q of P.bodies.values()) q.p.root.visible = false; gpu(5); out.noPeople = gpu(40); for (const q of P.bodies.values()) q.p.root.visible = true;
  S.ao.enabled = false; gpu(5); out.noAO = gpu(40); S.ao.enabled = true;
  wrap(P.match.nav, 'mend', 'mend'); wrap(P.match.nav, 'path', 'path'); wrap(S.shell, 'update', 'shell'); wrap(P.match, 'update', 'match'); wrap(S, 'render', 'render'); wrap(P.fx, 'update', 'fx'); wrap(P.hud, 'update', 'hud');
  wrap(Object.getPrototypeOf([...P.bodies.values()][0]), 'update', 'bodies');
  const w = P.match.s.b.panels.all.filter((q) => q.kind === 'soft' && q.ax !== 1)[2];
  P.match.blow(w, (w.u0 + w.u1) / 2, w.v0 + 1.1, 0.95, 7); P.match.bang(w.point((w.u0 + w.u1) / 2, w.v0 + 1.1, 0), 0.7, 0, P.me, w);
  const each = []; for (let i = 0; i < 300; i++) { const t = performance.now(); P.frame(1 / 60); each.push(performance.now() - t); }
  out.frames = each.map((v, i) => [i, +v.toFixed(0)]).filter((e) => e[1] > 16).slice(0, 12);
  return out;
}), null, 1));
await b.close();
