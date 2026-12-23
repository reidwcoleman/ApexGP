// The chase camera against the real game's, measured from recordings with the settings on screen
// (FOV 110, distance 270, height 100, angle -4). node tools/boost/camera.mjs [base url, http://localhost:PORT]
import { chromium } from 'playwright-core';
import { ANGLE, CHROME } from '../chrome.mjs';
const base = process.argv[2] ?? 'http://localhost:5190';
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
await p.goto(`${base}/boost.html?free=1&settle=0&map=park&seed=1&chromebook=1`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const rows = await p.evaluate(() => {
  const g = window.__boost, V3 = g.cam.pos.constructor, Cam = g.cam.constructor, dt = 1 / 120, out = [];
  g.paused = true;
  const P = { ...g.ui.profile, fov: 110, dist: 270, height: 100, angle: -4, stiff: 0, swivel: 5, trans: 1 };
  const setup = (o) => g.applyProfile({ ...P, ...o });
  const tgt = (y = -4608) => ({ pos: new V3(0, y, 17), f: new V3(0, 1, 0), u: new V3(0, 0, 1), vel: new V3(), onGround: true, sonic: false, ball: new V3(0, 0, 93) });
  const make = (t, ball = false) => { const c = new Cam(); c.ballCam = ball; c.snap(t); return c; };
  // a point's place on a 1920 x 1080 screen, from the middle
  const px = (c, x, y, z) => {
    const d = new V3().subVectors(c.look, c.pos).norm(), u = c.camUp, r = [d.y * u.z - d.z * u.y, d.z * u.x - d.x * u.z, d.x * u.y - d.y * u.x];
    const q = [x - c.pos.x, y - c.pos.y, z - c.pos.z], w = q[0] * d.x + q[1] * d.y + q[2] * d.z, f = 960 / Math.tan((c.fov * Math.PI) / 360);
    return [(f * (q[0] * r[0] + q[1] * r[1] + q[2] * r[2])) / w, (f * (q[0] * u.x + q[1] * u.y + q[2] * u.z)) / w];
  };
  const check = (n, got, real, tol) => out.push([n, +got.toFixed(2), real, tol, Math.abs(got - real) <= tol]);
  // parked on the kickoff spot: the two big pads across the middle of the field
  let t = tgt(); setup({}); let c = make(t);
  check('parked: pad, px from the middle', px(c, 3584, 0, 73)[0], 495, 8);
  // flat out in a straight line; the tail lights' gap on screen (182 px parked)
  const gap = (c, t) => px(c, 34, t.pos.y - 55, 30)[0];
  for (const [stiff, cruise] of [[0, 101], [1, 151]]) {
    setup({ stiff }); t = tgt(); c = make(t); const g0 = gap(c, t); let v = 0, s = 0; const at = {};
    for (; s < 3; s += dt) {
      v = Math.min(2300, v + (v < 1410 ? 991.7 + 1600 - v * 1.02 : 991.7) * dt); t.vel.y = v; t.pos.y += v * dt; t.sonic = v >= 2200; c.update(t, dt);
      if (!at.a && v > 1550) at.a = c.fov; if (!at.b && v > 2080) { at.b = c.fov; at.g = (gap(c, t) / g0) * 182; }
      if (t.sonic) at.n = (at.n ?? 0) + dt; if (at.n > 0.13 && !at.c) at.c = c.fov;
    }
    if (stiff) { check('field of view at 1550', at.a, 113, 0.6); check('field of view at 2080', at.b, 114.2, 0.6); check('field of view 0.13 s into supersonic', at.c, 119.8, 0.6); }
    check(`stiffness ${stiff}: tail lights at 2080, px`, at.g, stiff ? 168 : 121, 5);
    check(`stiffness ${stiff}: tail lights at top speed, px`, (gap(c, t) / g0) * 182, cruise, 4);
    check(`stiffness ${stiff}: distance at top speed`, t.pos.y - c.pos.y, stiff ? 269 : 375, 6);
    const v0 = v; let e = 0; for (; v > 0; e += dt) { v = Math.max(0, v - 3500 * dt); t.vel.y = v; t.pos.y += v * dt; t.sonic = v > 2100; c.update(t, dt); }
    if (!stiff) { check('stiffness 0: tail lights as it stops, px', (gap(c, t) / g0) * 182, 148, 9); for (let k = 0; k < 0.32; k += dt) c.update(t, dt); check('  and 0.32 s later', (gap(c, t) / g0) * 182, 171, 5); }
  }
  // turning in car cam at 2 rad/s: how far the view trails the car
  for (const [stiff, deg, tol] of [[0, 25, 5], [0.5, 6, 3], [1, 1.5, 2]]) {
    setup({ stiff }); t = tgt(0); c = make(t); let a = 0;
    for (let s = 0; s < 2; s += dt) { a += 2 * dt; t.f = new V3(Math.sin(a), Math.cos(a), 0); t.vel = new V3(Math.sin(a) * 1500, Math.cos(a) * 1500, 0); t.pos.addScaled(t.vel, dt); c.update(t, dt); }
    check(`stiffness ${stiff}: view behind the car in a 2 rad/s turn, degrees`, (Math.acos(Math.min(1, c.heading.dot(t.f))) * 180) / Math.PI, deg, tol);
  }
  // ball cam, circling the ball at 2 rad/s: the ball sits 105 px off the middle
  setup({ stiff: 0.5 }); t = tgt(-1150); c = make(t, true); let a = 0;
  for (let s = 0; s < 2; s += dt) { a += 2 * dt; t.pos.set(Math.sin(a) * 1150, -Math.cos(a) * 1150, 17); t.f = new V3(Math.cos(a), Math.sin(a), 0); t.vel = new V3(Math.cos(a) * 2300, Math.sin(a) * 2300, 0); t.sonic = true; c.update(t, dt); }
  check('ball cam: ball off the middle while circling, px', Math.abs(px(c, 0, 0, 93)[0]), 105, 15);
  // the switch, car cam to a ball 100 degrees round
  for (const [trans, real, tol] of [[1, 90, 6], [2, 100, 1]]) {
    setup({ trans }); t = tgt(0); t.ball.set(Math.sin(1.745) * 1500, Math.cos(1.745) * 1500, 93); c = make(t); c.ballCam = true; const h0 = new V3().copy(c.heading);
    const deg = () => (Math.acos(Math.max(-1, Math.min(1, c.heading.dot(h0)))) * 180) / Math.PI;
    for (let s = 0; s < (trans === 2 ? dt / 2 : 0.33); s += dt) c.update(t, dt);
    check(`transition ${trans}: degrees round after ${trans === 2 ? 'one frame' : '0.33 s'}`, deg(), real, tol);
  }
  // the stick held over: half way there in 0.27 s at swivel speed 1
  for (const [swivel, real] of [[1, 0.27], [10, 0.05]]) {
    setup({ swivel }); t = tgt(0); c = make(t); c.orbit = { x: -0.55, y: 0 }; const h0 = new V3().copy(c.heading); let s = 0;
    for (; s < 2 && Math.acos(Math.min(1, c.heading.dot(h0))) < 0.55 * Math.PI * 0.5; s += dt) c.update(t, dt);
    check(`swivel ${swivel}: half way round, seconds`, s, real, 0.03);
  }
  return out;
});
for (const [n, got, real, tol, ok] of rows) console.log(ok ? 'PASS' : 'FAIL', n.padEnd(62), String(got).padStart(8), ' real', real, '±', tol);
console.log(rows.every((r) => r[4]) ? 'ALL PASS' : `${rows.filter((r) => !r[4]).length} FAILED`);
await b.close();
