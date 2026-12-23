// Whole matches with nobody watching: are the maps sound, and do the bots play? node tools/sunny/rounds.mjs [map|all] [mode|all] [seconds]
import fs from 'node:fs';
import { ground, Match } from '../../src/sunny/match.ts';
import { MAP_IDS, MAPS } from '../../src/sunny/maps.ts';
import { cleanLook, MODES } from '../../src/sunny/data.ts';
const [m = 'all', o = 'all', secs = '150', level = 'medium'] = process.argv.slice(2), kit = JSON.parse(fs.readFileSync('public/sunny/kit.json'));
let bad = 0;
for (const id of m === 'all' ? MAP_IDS : [m]) {
  const t0 = performance.now(), g = ground(id, kit), N = g.nav, main = N.spots.filter((s) => s.main).length, M = MAPS[id];
  console.log(`\n${id}: ${N.spots.length} footholds, ${main} all joined up (${Math.round((100 * main) / N.spots.length)}%), worked out in ${Math.round(performance.now() - t0)} ms`);
  const check = (what, p) => { const s = N.near(p, true), d = s ? Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) : 99; if (d > 1.7) { bad++; console.log(`  BAD ${what} at ${p.x}, ${p.y}, ${p.z}: nearest reachable foothold ${s ? `${s.x}, ${s.y.toFixed(2)}, ${s.z}` : 'none'}`); } };
  M.nests.forEach((p, i) => check(`nest ${i}`, p)); M.tins.forEach((p, i) => check(`tin ${i}`, p)); M.hots.forEach((p, i) => check(`chilli ${i}`, p)); check('pan', M.pan);
  M.ladders.forEach((l, i) => { check(`ladder ${i}, foot`, { x: l.x, y: l.y0, z: l.z }); check(`ladder ${i}, top`, { x: l.x + l.dx * 1.6, y: l.y1, z: l.z + l.dz * 1.6 }); });
  { const l = N.spots.filter((s) => s.main && M.inside(s.x + 0.2, s.y, s.z + 0.2) && M.inside(s.x - 0.2, s.y, s.z - 0.2)); if (l.length) { bad++; console.log(`  BAD ${l.length} footholds inside something solid, such as ${l[0].x}, ${l[0].y}, ${l[0].z}`); } }
  // up every ladder by walking at it: at the pace of a climb, not in a jump
  { const q = new Match(g, 'ffa', 'soft'), a = q.add('climber', false); M.ladders.forEach((l, i) => { q.put(a, { x: l.x, y: l.y0 + 0.05, z: l.z }, Math.atan2(-l.dx, -l.dz)); let t = 0, leap = 0; while (!(a.y > l.y1 - 0.05 && (a.x - l.x) * l.dx + (a.z - l.z) * l.dz > 1) && t < 5) { const y = a.y; q.move(a, { mx: 0, mz: -1, jump: false, aim: false }, 1 / 60); leap = Math.max(leap, a.y - y); t += 1 / 60; } if (t >= 5 || leap > 0.3) { bad++; console.log(`  BAD ladder ${i} at ${l.x}, ${l.z}: ${t >= 5 ? 'one does not get up it' : `thrown up ${leap.toFixed(2)} at once`}`); } }); }
  { let up = 0, all = 0; for (const s of N.spots) if (s.main) { all++; if (s.y > 1.5) up++; } console.log(`  ${Math.round((100 * up) / all)}% of it is above the ground, the highest at ${Math.max(...N.spots.filter((s) => s.main).map((s) => s.y)).toFixed(1)}`); }
  for (const mode of o === 'all' ? Object.keys(MODES) : [o]) {
    let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
    const q = new Match(g, mode, level, rnd), n = {}, how = {}; let nan = 0, over = 0, still = 0, ticks = 0; q.fill(MODES[mode].size, () => cleanLook({}));
    let round = 0, climbs = 0; const was = new Map(); q.emit = (e) => { n[e.t] = (n[e.t] ?? 0) + 1; if (e.t === 'crack') how[e.how] = (how[e.how] ?? 0) + 1; if (e.t === 'round') round++; }; q.start();
    const seen = new Set(), t = performance.now(); let T = 0, worst = 0;
    while (T < +secs) { const a = performance.now(); q.tick(1 / 60, null); worst = Math.max(worst, performance.now() - a); T += 1 / 60; ticks++; for (const a of q.actors) { if (!Number.isFinite(a.x + a.y + a.z + a.vx)) nan++; if (a.climb && !was.get(a)) climbs++; was.set(a, a.climb); if (a.state === 'egg') { seen.add(`${Math.round(a.x / 3)},${Math.round(a.y / 3)},${Math.round(a.z / 3)}`); if (Math.abs(a.x) > M.w / 2 - 0.4 || Math.abs(a.z) > M.d / 2 - 0.4) over++; if (!a.climb && Math.hypot(a.vx, a.vz) < 0.4) still++; } } }
    if (nan) bad++; if (over) { bad++; console.log(`  BAD somebody was past the edge of the map for ${over} ticks`); }
    console.log(`  ${mode.padEnd(6)} ${T.toFixed(0)} s: ${n.crack ?? 0} cracked (${Object.entries(how).map((h) => h.join(' ')).join(', ')}); ${climbs} climbs; ${n.perk ?? 0} streaks of five; ${n.nest ?? 0} nests, ${n.pan ?? 0} pan, ${round} rounds; score ${q.teams ? q.team.join('-') : [...q.actors].sort((a, b) => b.kills - a.kills).slice(0, 3).map((a) => a.kills).join('/')}; ${seen.size} parts used; still ${Math.round((100 * still) / (ticks * q.actors.length))}%; ${((performance.now() - t) / ticks).toFixed(2)} ms a tick, worst ${worst.toFixed(0)}${nan ? ' NaN!' : ''}`);
  }
}
console.log(bad ? `\n${bad} problems` : '\nall sound'); process.exit(bad ? 1 : 0);
