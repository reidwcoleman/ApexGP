// Drives src/saltwater/physics/carsim.ts without the game and checks it handles like a car.   node tools/saltwater/carsim.test.mjs [-v]
import fs from 'node:fs';
import { stepDrive, newDrive } from '../../src/saltwater/physics/carsim.ts';
const src = fs.readFileSync(new URL('../../src/saltwater/entities/cars.ts', import.meta.url), 'utf8');
const SPECS = {};
for (const m of src.matchAll(/^ {2}(\w+): \{ name: ['"](.+?)['"], vmax: ([\d.]+), accel: ([\d.]+), grip: ([\d.]+), mass: (\d+)(?:, drifty: ([\d.]+))?/gm)) SPECS[m[1]] = { vmax: +m[3], accel: +m[4], grip: +m[5], mass: +m[6], drifty: m[7] ? +m[7] : 1 };
const H = 1 / 120, WB = 2.75;
const run = (sp, v0, T, inp, each) => { const s = newDrive(); s.vz = v0; let t = 0, x = 0, z = 0; const st = { steer: 0 }; while (t < T) { const i = { steer: 0, throttle: 0, brake: 0, handbrake: false, ...inp(t, s) }; st.steer += (i.steer - st.steer) * Math.min(1, H * (i.steer === 0 ? 6 : 3.2)); stepDrive(s, sp, WB, { ...i, steer: st.steer }, H); x += s.vx * H; z += s.vz * H; t += H; if (each?.(t, s, x, z) === false) break; } return { s, x, z, t }; };
let bad = 0;
const ok = (c, what) => { if (!c) { bad++; console.log('FAIL', what); } };
const D = (r) => ((r * 180) / Math.PI).toFixed(0);
for (const [n, sp] of Object.entries(SPECS)) {
  const to100 = run(sp, 0, 20, () => ({ throttle: 1 }), (t, s) => s.vz < 27.8).t;
  const vtop = run(sp, sp.vmax * 0.7, 60, () => ({ throttle: 1 })).s.vz;
  const stop = run(sp, 27.8, 9, () => ({ brake: 1 }), (t, s) => s.vz > 0.6).z;
  // full lock at 20 m/s with steady throttle: how hard it corners, and that it doesn't spin
  let lat = 0, mb = 0; run(sp, 20, 4, (t, s) => ({ steer: 1, throttle: Math.hypot(s.vx, s.vz) < 20 ? 0.6 : 0 }), (t, s) => { if (t > 1.5) lat = Math.max(lat, Math.abs(s.ay)); mb = Math.max(mb, Math.abs(s.beta)); });
  // yank the wheel at 40 m/s, then let go: it must come back straight
  let hb = 0; const yank = run(sp, Math.min(40, sp.vmax * 0.8), 5, (t) => ({ steer: t < 1.2 ? 1 : 0, throttle: 0.6 }), (t, s) => { hb = Math.max(hb, Math.abs(s.beta)); });
  // handbrake flick, then power and lock: it should hang the tail out and stay there
  let lo = 9, hi = 0, sum = 0, k = 0; const dr = run(sp, 22, 5, (t) => ({ steer: 1, throttle: t > 0.2 ? 1 : 0, handbrake: t > 0.15 && t < 0.75 }), (t, s) => { if (t > 1.5 && t < 4) { lo = Math.min(lo, s.beta); hi = Math.max(hi, s.beta); sum += Math.hypot(s.vx, s.vz); k++; } });
  // the same from a tap: Space and the steering key pressed together for half a second, at town and highway speeds
  for (const v0 of [15.5, 20, 30]) { let held = 0, most = 0; run(sp, v0, 3, (t) => ({ steer: 1, throttle: 1, handbrake: t < 0.5 }), (t, s) => { if (t > 0.8 && s.drifting) held += H; most = Math.max(most, Math.abs(s.beta)); }); ok(held > (v0 < 16 ? 0.7 : 1.6), `${n} tap drift from ${v0} m/s only held ${held.toFixed(1)} s`); ok(most < 1.25, `${n} tap drift from ${v0} spins ${most.toFixed(2)}`); }
  // ...and counter-steer brings it back
  const back = run(sp, 22, 5, (t) => ({ steer: t < 2 ? 1 : t < 2.8 ? -0.6 : 0, throttle: t > 0.2 && t < 2 ? 1 : 0.3, handbrake: t > 0.15 && t < 0.75 }));
  if (process.argv.includes('-v')) console.log(n.padEnd(9), `0-100 ${to100.toFixed(1)}s top ${(vtop * 3.6).toFixed(0)}/${(sp.vmax * 3.6).toFixed(0)} stop ${stop.toFixed(0)}m corner ${lat.toFixed(1)}/${(sp.grip * 1.5).toFixed(1)} b${D(mb)} | yank b${D(hb)} end r${yank.s.r.toFixed(2)} b${D(yank.s.beta)} | drift ${D(lo)}..${D(hi)} v${(sum / k).toFixed(0)} | back b${D(back.s.beta)} r${back.s.r.toFixed(2)}`);
  const slow = /^(wedge|cart|creme|boxtruck|flatbed|garbage|bus|schoolbus)$/.test(n); // (lorries, buses, the golf cart: they get there, not quickly)
  const to50 = run(sp, 0, 20, () => ({ throttle: 1 }), (t, s) => s.vz < 13.4).t;
  ok(n === 'cart' || (slow ? to50 < 8 : to100 < 8.5), n + ` is too slow off the line ${to50.toFixed(1)} ${to100.toFixed(1)}`); ok(vtop > sp.vmax * 0.72, n + ' top speed'); ok(stop < 60 && stop > 18, n + ' braking ' + stop);
  ok(lat > sp.grip * 1.5 * 0.7, n + ' cornering ' + lat); const wild = sp.drifty > 1.6; ok(wild || hb < 0.5, n + ' spins when yanked ' + hb); ok(wild || Math.abs(yank.s.r) < 0.12 && Math.abs(yank.s.beta) < 0.06, n + ' does not settle');
  ok(lo > 0.2 && hi < 1.15, n + ` drift ${lo} ${hi}`); ok(Math.abs(back.s.beta) < 0.1, n + ' does not recover');
  for (const q of Object.values(dr.s)) if (typeof q === 'number') ok(Number.isFinite(q), n + ' NaN');
}
// rollovers: thrown about every which way, a car must lose energy, stay above ground and come to rest
{
  const { tumbleStep, energy } = await import('../../src/saltwater/physics/tumble.ts');
  const THREE = await import('three');
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  let worst = 0, onWheels = 0;
  for (let n = 0; n < 60; n++) {
    const T = { com: new THREE.Vector3(0, 0.8 + Math.abs(rnd()) * 6, 0), v: new THREE.Vector3(rnd() * 18, rnd() * 8, rnd() * 18), w: new THREE.Vector3(rnd() * 8, rnd() * 4, rnd() * 8), q: new THREE.Quaternion(), rest: 0, right: 0 };
    const S = { w: 0.88, l: 2.2, down: 0.47, up: 0.9 };
    const e0 = energy(T, S); let t = 0, peak = e0, low = 9;
    while (t < 15 && T.rest < 0.4) { tumbleStep(T, S, 1 / 180, () => 0); t += 1 / 180; peak = Math.max(peak, energy(T, S)); low = Math.min(low, T.com.y); }
    worst = Math.max(worst, t); ok(peak < e0 * 1.03 + 0.5, `tumble ${n} gains energy ${e0.toFixed(1)} -> ${peak.toFixed(1)}`); ok(T.rest >= 0.4, `tumble ${n} never settles: v ${T.v.length().toFixed(2)} w ${T.w.length().toFixed(2)} y ${T.com.y.toFixed(2)}`); ok(low > 0.25, `tumble ${n} went under ${low}`);
    if (new THREE.Vector3(0, 1, 0).applyQuaternion(T.q).y > 0.8) onWheels++;
  }
  console.log(`60 rollovers: all at rest within ${worst.toFixed(1)} s, ${onWheels} back on their wheels`);
}
console.log(bad ? `${bad} failed` : `${Object.keys(SPECS).length} cars drive as they should`);
process.exit(bad ? 1 : 0);
