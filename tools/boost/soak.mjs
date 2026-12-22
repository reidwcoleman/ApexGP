// Does anything get out of the arena, or stuck in it? Hard shots from everywhere at every wall, ramp and corner,
// and six cars driven at random, boosting into everything; and what a step costs.
//   node --experimental-transform-types --no-warnings tools/boost/soak.mjs [seed] [path to a sim folder]
const { loadRocketSim, RSArena, CS, BS } = await import(process.argv[3] ? `file://${process.argv[3]}/rocketsim.ts` : new URL('../../src/boost/sim/rocketsim.ts', import.meta.url).href);
await loadRocketSim();
let s = +(process.argv[2] ?? 1) * 7919; const R = (a = 0, b = 1) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return a + ((b - a) * s) / 0x7fffffff; };
// how far a point is outside the arena's box (field, corners, goals), with room for a little sinking in
const out = (x, y, z) => { x = Math.abs(x); y = Math.abs(y); const goal = x < 900 && z < 650; return Math.max(-z, z - 2048, x - 4096, goal ? y - 6000 : y - 5120, goal ? -1e9 : (x + y - 8064) / Math.SQRT2); };
const rs = new RSArena(), b = new Float64Array(BS), c = new Float64Array(CS);
let worstBall = -1e9, worstCar = -1e9, nan = 0, still = 0, goals = 0, lost = [];
for (let k = 0; k < 2500; k++) {
  rs.getBall(b); b.fill(0); b[9] = b[13] = b[17] = 1;
  b[0] = R(-3600, 3600); b[1] = R(-4400, 4400); b[2] = R(120, 1900); if (Math.abs(b[0]) + Math.abs(b[1]) > 7700) { b[0] /= 2; b[1] /= 2; }
  const a = R(0, 2 * Math.PI), e = R(-1, 1), v = R(2000, 6000), g = Math.sqrt(1 - e * e); b[3] = Math.cos(a) * g * v; b[4] = Math.sin(a) * g * v; b[5] = e * v; b[6] = R(-6, 6); b[7] = R(-6, 6); b[8] = R(-6, 6);
  const from = Array.from(b.slice(0, 6)); rs.setBall(b); let w = -1e9;
  for (let t = 0; t < 240; t++) { rs.step(1); rs.getBall(b); if (!(b[0] + b[1] + b[2] < 1e9)) { nan++; break; } w = Math.max(w, out(b[0], b[1], b[2])); }
  if (Math.abs(b[1]) > 5215) goals++; if (w > -40) lost.push(['ball', +w.toFixed(1), ...from.map(Math.round)]); worstBall = Math.max(worstBall, w);
}
const ids = []; for (let i = 0; i < 6; i++) ids.push(rs.addCar(i % 2, i)); const q = ids.map(() => [0, 0, 0, 0, 0, 0, 0, 0]), at = ids.map(() => null);
for (let i = 0; i < 6; i++) { rs.getCar(ids[i], c); c[0] = -2500 + i * 1000; c[1] = 0; c[2] = 17.01; rs.setCar(ids[i], c); }
const T = 120 * 420, t0 = performance.now();
for (let t = 0; t < T; t++) {
  for (let i = 0; i < 6; i++) { if (R() < 1 / 40) { q[i] = [R() < 0.85 ? 1 : -1, Math.round(R(-1, 1)), Math.round(R(-1, 1)), Math.round(R(-1, 1)), Math.round(R(-1, 1)), R() < 0.12, R() < 0.8, R() < 0.15]; } const p = q[i]; rs.controls(ids[i], ...p); }
  rs.step(1);
  if (t % 4 === 0) for (let i = 0; i < 6; i++) { rs.getCar(ids[i], c); if (!(c[0] + c[1] + c[2] < 1e9)) { nan++; continue; } const w = out(c[0], c[1], c[2]); if (w > worstCar) worstCar = w; if (w > 0) lost.push(['car', +w.toFixed(1), t, ...Array.from(c.slice(0, 3)).map(Math.round)]);
    if (t % 1200 === 0) { if (at[i] && Math.hypot(c[0] - at[i][0], c[1] - at[i][1], c[2] - at[i][2]) < 3) { still++; lost.push(['still', t, i, ...Array.from(c.slice(0, 3)).map(Math.round)]); } at[i] = Array.from(c.slice(0, 3)); } }
}
const ms = performance.now() - t0;
console.log(`2500 shots: the ball's middle came at best ${(-worstBall).toFixed(1)} inside the walls (its radius is 91), ${goals} ended in a goal`);
console.log(`6 cars, 7 minutes: a car's middle came at best ${(-worstCar).toFixed(1)} inside the walls; not moved in 10 s: ${still} times; lost numbers: ${nan}`);
console.log(`a step with 6 cars: ${((ms / T) * 1000).toFixed(1)} us`); for (const l of lost.slice(0, 12)) console.log('LOOK', JSON.stringify(l));
