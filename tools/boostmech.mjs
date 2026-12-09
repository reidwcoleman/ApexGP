// The rocket-car mechanics, scripted in the headless sim: a pinch, a musty flick, a flip reset, a half
// flip, a wavedash, a speed flip vs a front flip, a ceiling reset, a demolition. Each line says what
// came out (RocketSim, the real game's physics, unmodified).
//   node --experimental-transform-types --no-warnings tools/boostmech.mjs
import { World, TICK } from '../src/boost/sim/world.ts';
import { noInput } from '../src/boost/sim/car.ts';
import { loadRocketSim } from '../src/boost/sim/rocketsim.ts';
await loadRocketSim();
const mk = (n = 1) => {
  const w = new World();
  for (let i = 0; i < n; i++) w.addCar({ name: 'c' + i, team: i % 2, bot: false, skill: 1, color: 0, owner: 'x' });
  w.start({ freeplay: true });
  w.phase = 'play';
  w.opts.unlimitedBoost = true;
  return w;
};
const I = (o = {}) => ({ ...noInput(), ...o });
const run = (w, n, f) => { for (let k = 0; k < n; k++) w.step(f(k)); };
const yaw = (c) => Math.atan2(c.rot.f.y, c.rot.f.x);
const out = [];

// PINCH: the ball against the side wall, a car at full speed driving it into the wall
{
  const w = mk(); const c = w.cars[0];
  w.placeBall(4096 - 93 - 2, 0, 93); w.ball.vel.set(0, 0, 0);
  c.place(4096 - 93 - 1700, 0, 0); c.vel.set(2200, 0, 0); w.pushCar(0); w.pushBall?.();
  let top = 0; run(w, 120, () => { top = Math.max(top, w.ball.vel.len()); return [I({ throttle: 1, boost: true })]; });
  out.push(`pinch: car ~2300 into the ball on the wall -> ball ${Math.round(top)} uu/s (faster than the car: ${top > 2400 ? 'yes' : 'NO'})`);
}
// MUSTY FLICK: the ball on the roof, jump, tilt back, backflip into it
{
  const w = mk(); const c = w.cars[0];
  c.place(0, 0, Math.PI / 2); w.pushCar(0);
  run(w, 60, () => [I()]);
  w.placeBall(c.pos.x, c.pos.y - 10, c.pos.z + 85 + 93); w.ball.vel.set(0, 0, 0);
  let top = 0, dir = 0;
  run(w, 150, (k) => {
    if (w.ball.vel.len() > top) { top = w.ball.vel.len(); dir = Math.atan2(w.ball.vel.y, w.ball.vel.x); }
    // jump, pitch the nose up (back), then a backflip dodge
    if (k < 8) return [I({ jump: true })];
    if (k < 22) return [I({ pitch: 1 })];
    if (k < 24) return [I({ pitch: 1, jump: true })];
    return [I({ pitch: 1 })];
  });
  out.push(`musty flick: ball launched at ${Math.round(top)} uu/s, ${Math.round((dir * 180) / Math.PI)}° (the car faced 90°) -> ${top > 1500 ? 'a real flick' : 'WEAK'}`);
}
// FLIP RESET: all four wheels onto the ball in the air give the flip back
{
  const w = mk(); const c = w.cars[0];
  w.placeBall(0, 0, 700); w.ball.vel.set(0, 0, 0);
  // the car under the ball, upside down, rising into it wheels first
  c.place(0, 0, 0); w.pushCar(0);
  const st = w.st; w.rs.getCar(w.rsId[0], st);
  st[2] = 700 - 93 - 40; st[3] = 0; st[4] = 0; st[5] = 500; // pos z, vel up
  st[15] = 0; st[16] = 0; st[17] = -1; st[12] = 0; st[13] = -1; st[14] = 0; // up = -z (wheels up), right flipped
  st[23] = 1; st[24] = 1; st[25] = 1; st[18] = 0; // jumped, double jumped, flipped: no flip left
  w.rs.setCar(w.rsId[0], st);
  w.ball.vel.set(0, 0, 0);
  let got = false; const evs = [];
  run(w, 60, () => { for (const e of w.events) if (e.t === 'reset') got = true; w.events = []; return [I()]; });
  w.rs.getCar(w.rsId[0], st);
  out.push(`flip reset: ${got ? 'the reset came (flip back on the ball)' : 'no reset event'}; flipped flag now ${st[25]}, double jumped ${st[24]}`);
}
// HALF FLIP: reversing, backflip, cancel, air roll round -> facing the other way, still quick
{
  const w = mk(); const c = w.cars[0];
  c.place(0, 0, 0); c.vel.set(-900, 0, 0); w.pushCar(0);
  const y0 = yaw(c);
  run(w, 150, (k) => {
    if (k < 6) return [I({ throttle: -1, jump: true })];
    if (k < 9) return [I({ throttle: -1 })];
    if (k < 11) return [I({ pitch: 1, jump: true })]; // backflip
    if (k < 30) return [I({ pitch: -1 })]; // cancel
    if (k < 60) return [I({ pitch: -1, roll: 1, throttle: 1 })]; // roll upright
    return [I({ throttle: 1 })];
  });
  const turned = Math.abs(((yaw(c) - y0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  out.push(`half flip: turned ${Math.round(180 - (turned * 180) / Math.PI)}°, now ${Math.round(c.vel.len())} uu/s ${c.vel.x > 0 ? 'the new way' : 'still backwards'}, on wheels ${c.onGround && c.rot.u.z > 0.9}`);
}
// WAVEDASH: a front dodge just before the wheels land -> a burst of speed
{
  const w = mk(); const c = w.cars[0];
  c.place(0, 0, 0); c.vel.set(1000, 0, 0); w.pushCar(0);
  let land = 0, v0 = 0;
  run(w, 140, (k) => {
    if (k < 8) return [I({ throttle: 1, jump: true })];
    if (!c.onGround && c.pos.z < 30 && c.vel.z < 0 && !land) { land = k; v0 = c.vel.len(); return [I({ throttle: 1, jump: true, pitch: -1 })]; }
    if (land && k < land + 3) return [I({ throttle: 1, jump: true, pitch: -1 })];
    return [I({ throttle: 0.0 })];
  });
  out.push(`wavedash: ${Math.round(v0)} -> ${Math.round(c.vel.len())} uu/s on landing (${c.vel.len() > v0 + 200 ? 'a burst' : 'NO burst'})`);
}
// SPEED FLIP vs FRONT FLIP from a kickoff-like start
for (const speed of [false, true]) {
  const w = mk(); const c = w.cars[0];
  c.place(0, 0, Math.PI / 2); w.pushCar(0);
  run(w, 150, (k) => {
    if (k < 40) return [I({ throttle: 1, boost: true })];
    if (k < 43) return [I({ throttle: 1, boost: true, jump: true })];
    if (k < 46) return [I({ throttle: 1, boost: true })];
    if (k < 48) return [I({ throttle: 1, boost: true, jump: true, pitch: -1, yaw: speed ? -0.6 : 0 })];
    if (speed && k < 75) return [I({ throttle: 1, boost: true, pitch: 1, roll: 1 })]; // cancel and level out
    return [I({ throttle: 1, boost: true })];
  });
  out.push(`${speed ? 'speed flip' : 'front flip'}: ${Math.round(c.vel.len())} uu/s, ${c.pos.y.toFixed(0)} uu down the pitch, wheels down ${c.rot.u.z > 0.8}`);
}
// CEILING: wheels on the ceiling give the flip back
{
  const w = mk(); const c = w.cars[0];
  c.place(0, 0, 0); w.pushCar(0);
  const st = w.st; w.rs.getCar(w.rsId[0], st);
  st[2] = 2044 - 40; st[5] = 300; st[15] = 0; st[16] = 0; st[17] = -1; st[13] = -1; st[12] = 0; st[14] = 0; st[23] = 1; st[24] = 1; st[25] = 1;
  w.rs.setCar(w.rsId[0], st);
  let touched = false;
  run(w, 40, () => { if (c.onGround) touched = true; return [I({ throttle: 0 })]; });
  w.rs.getCar(w.rsId[0], st);
  out.push(`ceiling: wheels on the ceiling ${touched ? 'counted as ground' : 'NOT ground'}; jump/flip back after: jumped ${st[23]}, flipped ${st[25]}`);
}
// DEMO: supersonic into another car
{
  const w = mk(2); const a = w.cars[0], b = w.cars[1];
  a.place(-1500, 0, 0); a.vel.set(2250, 0, 0); w.pushCar(0);
  b.place(0, 0, Math.PI / 2); w.pushCar(1);
  let demo = false; run(w, 120, () => { for (const e of w.events) if (e.t === 'demo') demo = true; w.events = []; return [I({ throttle: 1, boost: true }), I()]; });
  out.push(`demolition: ${demo ? 'yes' : 'NO'}`);
}
console.log(out.join('\n'));
