// Kickplate, bots only and no picture, as fast as it goes: who wins, how, how long it takes, what they do.
//   node tools/kickplate/rounds.mjs [rounds] [skill] [seed] [tannery|lodge]   both buildings if none is named (V=1: a line a round)
// The rounds are shared out between several processes, so that a hundred take well under a minute.
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const args = process.argv.slice(2), part = args.includes('--part'), named = args.find((a) => a === 'lodge' || a === 'tannery');
const [rounds = 40, skill = 0.5, seed = 1] = args.filter((a) => /^[\d.]+$/.test(a)).map(Number);
if (part) await one(named, rounds, skill, seed);
else {
  const n = Math.max(2, Math.min(6, os.cpus().length - 3)), jobs = (named ? [named] : ['tannery', 'lodge']).flatMap((p) => Array.from({ length: named ? n : n / 2 | 0 || 1 }, (_, i, k = named ? n : n / 2 | 0 || 1) => [p, Math.floor(rounds / k) + (i < rounds % k ? 1 : 0), seed * 100 + i])).filter((j) => j[1]);
  const got = await Promise.all(jobs.map(([p, r, s]) => new Promise((ok, no) => {
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url), String(r), String(skill), String(s), p, '--part'], { stdio: ['ignore', 'pipe', 'inherit'] });
    let o = '';
    c.stdout.on('data', (d) => (o += d));
    c.on('close', (e) => { const l = o.trim().split('\n'), j = l.pop(); if (l.length) console.log(l.join('\n')); if (e) no(new Error(`${p} ${s} stopped`)); else ok(JSON.parse(j)); });
  })));
  for (const p of new Set(jobs.map((j) => j[0]))) {
    const R = got.filter((_, i) => jobs[i][0] === p).flatMap((g) => g.rounds), G = got.filter((_, i) => jobs[i][0] === p), N = R.length, mid = (k) => { const v = R.map((r) => r[k]).filter((x) => x !== null).sort((a, b) => a - b); return v.length ? `${v[v.length >> 1].toFixed(0)}s (${v[v.length / 10 | 0].toFixed(0)}-${v[v.length * 9 / 10 | 0].toFixed(0)})` : '-'; };
    const count = (f) => Object.entries(R.reduce((o, r) => ((o[f(r)] = (o[f(r)] ?? 0) + 1), o), {})).map(([k, v]) => `${k} ${v}`).join(', ');
    console.log(`\n${p}: breaking in won ${R.filter((r) => r.in).length} of ${N}.  ${count((r) => r.why)}`);
    console.log(`  live ${mid('live')}   first down ${mid('down')}   first death ${mid('die')}   drill set ${mid('set')} in ${R.filter((r) => r.set !== null).length}`);
    console.log(`  by site: ${[...new Set(R.map((r) => r.site))].map((k) => `${k} ${R.filter((r) => r.site === k && r.in).length}/${R.filter((r) => r.site === k).length}`).join(', ')}`);
    console.log(`  a round: ${Object.keys(G[0].c).map((k) => `${k} ${(G.reduce((s, g) => s + g.c[k], 0) / N).toFixed(1)}`).join('  ')}`);
    console.log(`  found in prep ${R.filter((r) => r.found).length}  stuck ${G.reduce((s, g) => s + g.stalls, 0)}  ${(G.reduce((s, g) => s + g.spent, 0) / G.reduce((s, g) => s + g.ticks, 0)).toFixed(2)} ms a tick`);
  }
}

async function one(plan, rounds, skill, seed) {
  const [{ build }, { Space }, { Match }, { Nav }] = await Promise.all(['building', 'space', 'match', 'nav'].map((f) => import(`../../src/kickplate/${f}.ts`)));
  void Nav;
  const c = { shot: 0, hurt: 0, down: 0, up: 0, die: 0, big: 0, boards: 0, sheet: 0, frag: 0, stun: 0, blind: 0, gas: 0, puck: 0, barb: 0, trap: 0, snag: 0, jam: 0, cover: 0, lance: 0, charge: 0, pop: 0, rope: 0, rover: 0, crushed: 0, rattle: 0 }, out = [];
  let spent = 0, ticks = 0, stalls = 0;
  for (let k = 0; k < rounds; k++) {
    let end = null, live = 0;
    const line = { live: 0, down: null, die: null, set: null, found: false };
    const m = new Match(new Space(build(plan)), (e) => {
      if (e.t === 'phase' && e.won !== undefined) end = e;
      if (e.t === 'blow') { if (e.big) c.big++; }
      else if (e.t === 'drill') { if (e.on >= 0) line.set ??= live; }
      else if (e.t === 'found') line.found = m.phase === 'prep';
      else if (e.t === 'rover') { if (e.on) c.rover++; else c.crushed++; }
      else if (e.t === 'thing') { if (e.what in c) c[e.what]++; }
      else if (e.t in c) c[e.t]++;
      if (e.t === 'down') line.down ??= live;
      if (e.t === 'die') { line.die ??= live; line.down ??= live; }
    }, { skill, seed: seed * 1000 + k });
    m.fill(5);
    m.start();
    m.skip();
    const still = new Map(), t = performance.now(), on = new Set();
    for (let i = 0; i < 60 * 330 && !end; i++) {
      m.update(1 / 60);
      ticks++;
      if (m.phase !== 'live') continue;
      live += 1 / 60;
      for (const a of m.actors) if (a.rope && !on.has(a.id)) { on.add(a.id); c.rope++; }
      if (i % 60 === 0) for (const a of m.actors) {
        // somebody breaking in, with nothing to wait for, who has not moved two metres in half a minute has a problem
        const w = still.get(a.id);
        if (!m.up(a) || a.job || !m.attacks(a) || live < 60 || m.drill.on >= 0 || !w || Math.hypot(w.x - a.b.x, w.z - a.b.z) > 2) still.set(a.id, { x: a.b.x, z: a.b.z, t: live });
        else if (live - w.t > 32 && !w.told) { w.told = true; stalls++; if (process.env.V) console.log(`   stuck: ${a.name} (${a.who}) at ${a.b.x.toFixed(1)}, ${a.b.y.toFixed(1)}, ${a.b.z.toFixed(1)}${a.rope ? ' on a rope' : ''} ${['goal', 'post'].map((k) => { const n = m.minds.get(a.id)[k]; return k + ' ' + (n ? [n.x, n.y, n.z].join(' ') : '-'); }).join(', ')} path ${m.minds.get(a.id).path.length} job ${a.job?.what ?? '-'} target ${m.minds.get(a.id).target?.name ?? '-'}`); }
      }
    }
    spent += performance.now() - t;
    Object.assign(line, { live, in: end?.won === m.atk, why: end?.why ?? 'no end', site: m.site.name });
    out.push(line);
    if (process.env.V) console.log(`${plan} ${m.site.name.padEnd(26)} ${line.in ? 'IN  ' : 'HOLD'} ${line.why.padEnd(24)} ${live.toFixed(0)}s  first down ${line.down?.toFixed(0) ?? '-'}  drill ${line.set?.toFixed(0) ?? '-'}`);
  }
  console.log(JSON.stringify({ rounds: out, c, spent, ticks, stalls }));
}
