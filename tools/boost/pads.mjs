// Nothing passes through a boost pad: a car drawn across a small and a big one from every side, at every speed, on its
// wheels, its roof and its nose, and the ball rolled over them: how deep any of it ever goes in. And pictures.
//   node tools/boost/pads.mjs <dev server port> <folder> [chromebook 0|1] [map]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port, out = '.', cb = '0', map = 'park'] = process.argv.slice(2), tag = cb === '1' ? 'cb' : 'full';
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1120, height: 630 } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { const x = m.text(); if (/Shader Error|ERROR:/i.test(x)) console.log(x.slice(0, 600)); });
await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&map=${map}&time=day&weather=clear&seed=1&chromebook=${cb}`); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await p.addStyleTag({ content: '#ui{visibility:hidden!important}' });
const r = await p.evaluate(async () => {
  const P = await import('/src/boost/render/padshape.ts'), g = window.__boost, v = g.views[0], G = v.group, Q = G.quaternion.constructor, V3 = G.position.constructor;
  const S = [[0, -4240, 'small'], [3072, -4096, 'big']], res = {}, pts = [];
  // points all over the car's own body, from its model (its wheels apart), and each tyre's circle
  // (the raised wing and the like are in there too; the soft ground effects under it aren't)
  const inv = new G.matrixWorld.constructor().copy(G.matrixWorld).invert(), t = new V3();
  G.updateMatrixWorld(true); inv.copy(G.matrixWorld).invert();
  const wheels = new Set(); for (const w of v.wheels) w.pivot.traverse((o) => wheels.add(o));
  G.traverse((o) => { if (!o.isMesh || wheels.has(o) || o.material.isShaderMaterial || o.material.transparent || /wheels/.test(o.material.customProgramCacheKey?.() ?? '')) return; const a = o.geometry.attributes.position, n = Math.max(1, Math.floor(a.count / 250)); for (let i = 0; i < a.count; i += n) { t.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (t.z < 60) pts.push(t.clone()); } });
  // (a tall wing is under the pitch itself when the car's on its roof, its hitbox being lower: that much isn't the pad's doing)
  let pad = null; const worst = () => { let wheel = 0, body = 0; for (const w of v.wheels) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, q = t.copy(w.pivot.position); q.x += Math.cos(a) * w.r; q.z += Math.sin(a) * w.r; q.applyQuaternion(G.quaternion).add(G.position); const h = P.padHeight(q.x, q.y, pad); if (h > 0) wheel = Math.max(wheel, h - Math.max(q.z, 0)); } for (const a of pts) { t.copy(a).applyQuaternion(G.quaternion).add(G.position); const h = P.padHeight(t.x, t.y, pad); if (h > 0) body = Math.max(body, h - t.z - Math.max(0, v.rode.up - t.z)); } return [wheel, body]; };
  const qz = (a) => new Q().setFromAxisAngle(new V3(0, 0, 1), a), qx = (a) => new Q().setFromAxisAngle(new V3(1, 0, 0), a), qy = (a) => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
  const rest = -v.wheels.reduce((m, w) => Math.min(m, w.z0 - 1.5 - w.r), 0);
  for (const [px, py, name] of S) for (const [how, tilt, z] of [['wheels', qx(0), rest], ['roof', qx(Math.PI), 42], ['nose', qy(0.5), 42], ['side', qx(Math.PI / 2), 46]]) {
    pad = P.nearPad(px, py, 0); let W = 0, B = 0, lift = 0, jump = 0;
    for (const sp of how === 'wheels' ? [60, 500, 1400, 2300] : [400]) for (let h = 0; h < 5; h++) for (const miss of [-90, -45, 0, 45, 90]) {
      const yaw = (h / 5) * Math.PI * 2 + 0.1, c = Math.cos(yaw), s = Math.sin(yaw), q = qz(yaw).multiply(tilt), dt = sp < 100 ? 1 / 12 : 1 / 60; let last = null;
      for (let d = -330; d < 330; d += sp * dt) { G.position.set(px + c * d - s * miss, py + s * d + c * miss, z); G.quaternion.copy(q); for (const w of v.wheels) { w.z = w.z0 - 1.5; } v.replayed(dt); const [a, e] = worst(); W = Math.max(W, a); B = Math.max(B, e); lift = Math.max(lift, G.position.z - z); if (last !== null) jump = Math.max(jump, Math.abs(G.position.z - z - last)); last = G.position.z - z; }
    }
    res[name + ' ' + how] = { ...(how === 'wheels' ? { wheel: +W.toFixed(2) } : {}), body: +B.toFixed(2), lift: +lift.toFixed(1), 'most in a frame': +jump.toFixed(1) };
  }
  for (const [px, py, name] of S) { let m = 0, up = 0; for (let x = -260; x <= 260; x += 13) for (let y = -260; y <= 260; y += 13) { const u = P.ballOver(px + x, py + y, 93.15, 91.25); up = Math.max(up, u); for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const a = i * 7, e = j * 7, d = a * a + e * e; if (d > 8000) continue; m = Math.max(m, P.padHeight(px + x + a, py + y + e) - (93.15 + u - Math.sqrt(91.25 ** 2 - d))); } } res[name + ' ball'] = { in: +m.toFixed(2), lift: +up.toFixed(1) }; }
  const T0 = performance.now(); for (let i = 0; i < 3000; i++) { G.position.set(3072 + (i % 200) - 100, -4096, rest); v.overPads(1 / 60); } res.cost = { us: +((performance.now() - T0) / 3).toFixed(0), points: v.skin.length };
  return res;
});
let ok = true; for (const [k, v] of Object.entries(r)) { const bad = Math.max(v.wheel ?? 0, v.body ?? 0, v.in ?? 0) > 2; ok &&= !bad; console.log(bad ? 'BAD' : 'ok ', k, JSON.stringify(v)); }
console.log(ok ? 'PASS: nothing goes more than 2 cm into a pad' : 'FAIL');
// pictures: each pad by itself, a car up on it, the ball across it, and one just taken
const shot = async (n, cam, set) => { await p.evaluate(({ cam, set }) => { const g = window.__boost, c = g.world.cars[0]; if (set.car) { c.pos.set(...set.car); c.vel.set(0, 0, 0); } if (set.ball) g.world.placeBall(...set.ball); g.debugCam(...cam); }, { cam, set }); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/pad-${tag}-${n}.jpg`, type: 'jpeg', quality: 92 }); };
await shot('small', [[190, -4560, 130], [0, -4240, 15], 50], { car: [1500, -2000, 17], ball: [0, 0, 93.15] });
await shot('big', [[3330, -4620, 210], [3072, -4096, 60], 52], {});
await shot('ball', [[260, -4560, 120], [0, -4240, 60], 55], { ball: [60, -4240, 93.15] });
await shot('carsmall', [[250, -4480, 70], [0, -4240, 20], 50], { car: [0, -4230, 17], ball: [0, 0, 93.15] });
await shot('carbig', [[3400, -4440, 110], [3072, -4096, 30], 50], { car: [3130, -4096, 17] });
await p.evaluate(() => { const g = window.__boost; g.debugCam([3330, -4700, 260], [3072, -4096, 120], 60); }); await p.screenshot({ path: `${out}/pad-${tag}-gone.jpg`, type: 'jpeg', quality: 92 });
await b.close(); process.exit(ok ? 0 : 1);
