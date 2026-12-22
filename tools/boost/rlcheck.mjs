// Our physics against the real game: recorded matches (tools/boost/rldump.mjs) replayed through the very wasm
// the game loads. Every second a fresh start from the recorded state, then the recorded buttons for
// one second; how far each car and the ball end up from where they really went.
//   node --experimental-transform-types --no-warnings tools/boost/rlcheck.mjs <folder of .f32> [seconds] [path to a sim folder]
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [, , dir, secs = '1', simDir] = process.argv;
const { loadRocketSim, RSArena, CS, BS, K } = await import(simDir ? pathToFileURL(simDir + '/rocketsim.ts') : new URL('../../src/boost/sim/rocketsim.ts', import.meta.url));
await loadRocketSim();
const OLD = CS < 90, N = Math.round(120 * +secs), PRE = { daizen: 2, veai: 5 };
const all = { car: [], ball: [], air: [], ground: [], wall: [], hit: [], bump: [] };
for (const f of readdirSync(dir).filter((q) => /_\d+s.*\.f32$/.test(q))) {
  const id = f.split('_')[0], nc = { daizen: 4, nexto: 2 }[id] ?? 6, W = 29 + nc * 65, b = readFileSync(`${dir}/${f}`), M = new Float32Array(b.buffer, b.byteOffset, b.length / 4), T = M.length / W;
  const rs = new RSArena(), ids = [], st = new Float64Array(CS), bs = new Float64Array(BS), own = { car: [], ball: [] };
  for (let c = 0; c < nc; c++) ids.push(rs.addCar({ daizen: [0, 1, 1, 0] }[id]?.[c] ?? c % 2, PRE[id] ?? 0));
  const ok = (t) => { const r = t * W; if (!(M[r] & 1)) return false; for (let c = 0; c < nc; c++) if (!M[r + 29 + c * 65 + 25]) return false; return true; };
  // (rows where play stops, a kickoff or a respawn moves things: not physics)
  const cont = (t) => { if (M[t * W + 1] !== M[(t - 1) * W + 1] + 1) return false; for (let c = -1; c < nc; c++) { const q = c < 0 ? 4 : 29 + c * 65, a = (t - 1) * W + q, z = t * W + q; if (Math.hypot(M[z] - M[a], M[z + 1] - M[a + 1], M[z + 2] - M[a + 2]) > 60) return false; if (c < 0 && M[z + 1] ** 2 > 5215 ** 2) return false; } return true; };
  for (let t0 = 200; t0 + N < T; t0 += N) {
    let good = ok(t0) && ok(t0 - 1); for (let t = t0 - 1; good && t <= t0 + N; t++) good = ok(t) && cont(t); if (!good) continue;
    // (the countdown holds every car still whatever is pressed)
    let held = false; for (let t = t0; t <= t0 + N && !held; t += 4) { held = true; for (let c = 0; c < nc && held; c++) { const q = t * W + 29 + c * 65; held = Math.hypot(M[q + 12], M[q + 13], M[q + 14]) < 1; } } if (held) continue;
    rs.freshContacts?.(); rs.tick = t0;
    const r = t0 * W;
    for (let c = 0; c < nc; c++) { const q = r + 29 + c * 65, p = q - W; rs.getCar(ids[c], st); st.fill(0, 18); for (let i = 0; i < 3; i++) { st[i] = M[q + i]; st[3 + i] = M[q + 12 + i]; st[6 + i] = M[q + 15 + i]; st[9 + i] = M[q + 3 + i * 3]; st[12 + i] = M[q + 4 + i * 3]; st[15 + i] = M[q + 5 + i * 3]; }
      const gr = M[q + 26]; st[K.onGround] = gr; for (let w = 0; w < 4; w++) { st[K.wheels + w] = M[q + 45 + w * 5]; if (!OLD) for (let i = 0; i < 3; i++) st[K.wheelNormals + w * 3 + i] = M[q + 46 + w * 5 + i]; }
      st[K.isJumping] = M[q + 27]; st[K.isFlipping] = M[q + 28]; st[K.jumpTime] = M[q + 29]; st[K.flipTime] = M[q + 30]; st[K.hasJumped] = M[q + 31]; const dj = M[q + 32];
      // (which of the two it used, and the flip's direction, from the ticks before)
      let fl = 0, air = 0, sj = 0; for (let t = t0; t > t0 - 190 && t > 1; t--) { const z = t * W + 29 + c * 65; if (M[z + 26]) break; air++; if (!M[z + 27]) sj++; if (M[z + 28]) fl = 1; }
      st[K.hasFlipped] = dj && fl ? 1 : 0; st[K.hasDoubleJumped] = dj && !fl ? 1 : 0; st[K.airTime] = air / 120; st[K.airTimeSinceJump] = M[q + 31] ? sj / 120 : 0; if (M[q + 28]) { st.midflip = 1; }
      st[K.boost] = M[q + 34] * 100; st[K.handbrake] = M[q + 35]; st[K.hitTick] = -1; st[K.extraTick] = M[q + 36] ? t0 - 1 : -1; if (OLD) st[K.hitTick] = st[K.extraTick];
      for (let i = 0; i < 8; i++) st[K.lastControls + i] = M[q + 37 + i]; const sp = Math.hypot(M[q + 12], M[q + 13], M[q + 14]); st[K.isSupersonic] = sp >= 2200 ? 1 : 0;
      if (!OLD) { st[K.otherCar] = -1; st[K.stickyPrev] = gr; st[K.worldWheels] = [0, 1, 2, 3].reduce((n, w) => n + M[q + 45 + w * 5], 0); st[K.jumpCachedGround] = gr; st[K.jumpBlocked] = M[q + 31]; st[K.jumpElapsed] = st[K.jumpInactive] = M[q + 31] ? st[K.jumpTime] : 0; st[K.flipClock] = st[K.hasFlipped]; }
      rs.setCar(ids[c], st); }
    rs.getBall(bs); for (let i = 0; i < 3; i++) { bs[i] = M[r + 4 + i]; bs[3 + i] = M[r + 16 + i]; bs[6 + i] = M[r + 19 + i]; bs[9 + i] = M[r + 7 + i * 3]; bs[12 + i] = M[r + 8 + i * 3]; bs[15 + i] = M[r + 9 + i * 3]; } if (!OLD) { bs[21] = 0; bs[22] = 0; } rs.setBall(bs);
    const flags = Array.from({ length: nc + 1 }, () => ({ air: 1, ground: 1, wall: 0, hit: 0, bump: 0 })); let mid = Array(nc).fill(0).map((_, c) => M[r + 29 + c * 65 + 28]);
    for (let k = 1; k <= N; k++) { const z = (t0 + k) * W;
      for (let c = 0; c < nc; c++) { const q = z + 29 + c * 65; rs.controls(ids[c], M[q + 37], M[q + 38], M[q + 39], M[q + 40], M[q + 41], M[q + 42] > 0, M[q + 43] > 0, M[q + 44] > 0); const F = flags[c]; if (M[q + 26]) F.air = 0; else F.ground = 0; if (M[q + 2] > 60 && M[q + 26]) F.wall = 1; if (M[q + 36]) { F.hit = 1; flags[nc].hit = 1; } for (let d = 0; d < nc; d++) if (d !== c) { const p = z + 29 + d * 65; if (Math.hypot(M[q] - M[p], M[q + 1] - M[p + 1], M[q + 2] - M[p + 2]) < 190) F.bump = 1; }
        // (pads: what the recording says the car had)
        if (rs.setBoost) rs.setBoost(ids[c], M[q - W + 34] * 100); else { rs.getCar(ids[c], st); if (Math.abs(st[K.boost] - M[q - W + 34] * 100) > 5) { st[K.boost] = M[q - W + 34] * 100; rs.setCar(ids[c], st); } } }
      rs.step(1); }
    const z = (t0 + N) * W;
    for (let c = 0; c < nc; c++) { if (mid[c]) continue; const q = z + 29 + c * 65; rs.getCar(ids[c], st); const e = Math.hypot(st[0] - M[q], st[1] - M[q + 1], st[2] - M[q + 2]), F = flags[c]; own.car.push(e); all.car.push(e); if (F.bump) all.bump.push(e); else if (F.hit) all.hit.push(e); else if (F.wall) all.wall.push(e); else if (F.air) all.air.push(e); else if (F.ground) all.ground.push(e); }
    rs.getBall(bs); const e = Math.hypot(bs[0] - M[z + 4], bs[1] - M[z + 5], bs[2] - M[z + 6]); own.ball.push(e); if (!flags[nc].hit) all.ball.push(e);
  }
  console.log(f.padEnd(28), 'cars', own.car.length, 'balls', own.ball.length);
}
const q = (a, f) => { a.sort((x, y) => x - y); return (a[Math.floor(f * (a.length - 1))] ?? NaN).toFixed(2); };
console.log(`off after ${secs} s, in units`.padEnd(30), 'n'.padStart(6), 'half under'.padStart(11), '75%'.padStart(9), '90%'.padStart(9), ' within 1 unit');
for (const [k, n] of [['ground', 'cars driving'], ['air', 'cars in the air'], ['wall', 'cars on ramps and walls'], ['hit', 'cars hitting the ball'], ['bump', 'cars by other cars'], ['car', 'all cars'], ['ball', 'the ball, untouched']]) console.log(n.padEnd(30), String(all[k].length).padStart(6), q(all[k], .5).padStart(11), q(all[k], .75).padStart(9), q(all[k], .9).padStart(9), `${((100 * all[k].filter((e) => e < 1).length) / all[k].length).toFixed(1)}%`.padStart(9));
