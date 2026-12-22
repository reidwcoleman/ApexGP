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
  M.nests.forEach((p, i) => check(`nest ${i}`, p)); M.tins.forEach((p, i) => check(`tin ${i}`, p)); M.plasters.forEach((p, i) => (id === 'brunch' && p.y > 4 ? 0 : check(`plaster ${i}`, p))); // (the ones on the toasters are a climb for people)
   M.spawns.forEach((l, k) => l.forEach((p, i) => check(`spawn ${k}/${i}`, p))); M.pads.forEach((p, i) => check(`pad ${i} lands`, p.to));
  for (const mode of o === 'all' ? Object.keys(MODES) : [o]) {
    let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
    const q = new Match(g, mode, level, rnd), n = {}, how = {}; let nan = 0, still = 0, ticks = 0; q.fill(MODES[mode].size, () => cleanLook({}));
    q.emit = (e) => { n[e.t] = (n[e.t] ?? 0) + 1; if (e.t === 'crack') how[e.how] = (how[e.how] ?? 0) + 1; }; q.start();
    const seen = new Set(), t = performance.now(); let T = 0, worst = 0;
    while (T < +secs && q.phase !== 'over') { const a = performance.now(); q.tick(1 / 60, null); worst = Math.max(worst, performance.now() - a); T += 1 / 60; ticks++; for (const a of q.actors) { if (!Number.isFinite(a.x + a.y + a.z + a.vx)) nan++; if (a.state === 'egg') { seen.add(`${Math.round(a.x / 3)},${Math.round(a.y / 4)},${Math.round(a.z / 3)}`); if (Math.hypot(a.vx, a.vz) < 0.4) still++; } } }
    if (nan) bad++;
    console.log(`  ${mode.padEnd(6)} ${T.toFixed(0)} s: ${n.crack ?? 0} cracked (${Object.entries(how).map((h) => h.join(' ')).join(', ')}); ${n.home ?? 0} chicks made a nest, ${n.caught ?? 0} did not; pads ${n.pad ?? 0}; score ${q.teams ? q.team.map(Math.floor).join('-') : q.best().slice(0, 3).map((a) => a.kills).join('/')}; ${seen.size} parts of the map used; standing still ${Math.round((100 * still) / (ticks * q.actors.length))}%; ${((performance.now() - t) / ticks).toFixed(2)} ms a tick, worst ${worst.toFixed(0)}${nan ? ' NaN!' : ''}`);
  }
}
console.log(bad ? `\n${bad} problems` : '\nall sound'); process.exit(bad ? 1 : 0);
