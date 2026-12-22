// Which guns do the bots do well with? Kills a minute for each, every gun carried by as many. node tools/sunny/guns.mjs [seconds] [level]
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { ground, Match } from '../../src/sunny/match.ts';
import { cleanLook, PRIMARIES } from '../../src/sunny/data.ts';
const [secs = '100', level = 'medium', one] = process.argv.slice(2);
if (!one) {
  const all = await Promise.all(['castle', 'roofs', 'frost', 'moon'].map((m) => new Promise((r) => { let t = ''; const c = spawn(process.execPath, [process.argv[1], secs, level, m]); c.stdout.on('data', (d) => (t += d)); c.stderr.pipe(process.stderr); c.on('exit', () => r(JSON.parse(t))); })));
  for (const g of [...PRIMARIES, 'jam', 'chilli', 'snapper', 'spoon']) { const k = all.map((a) => a.k[g] ?? 0), d = all.map((a) => a.d[g] ?? 0), s = (l) => l.reduce((x, y) => x + y, 0); console.log(g.padEnd(9), k.map((n) => String(n).padStart(4)).join(''), '  cracked with it', String(s(k)).padStart(4), PRIMARIES.includes(g) ? `; carrying it: cracked ${s(all.map((a) => a.c[g]))}, was cracked ${s(d)}` : ''); }
  process.exit(0);
}
const g = ground(one, JSON.parse(fs.readFileSync('public/sunny/kit.json'))), k = {}, d = {}, c = Object.fromEntries(PRIMARIES.map((p) => [p, 0]));
const m = new Match(g, 'ffa', level); m.fill(14, () => cleanLook({})); m.actors.forEach((a, i) => (a.gun = a.next = PRIMARIES[i % 7])); m.emit = (e) => { if (e.t !== 'crack') return; k[e.how] = (k[e.how] ?? 0) + 1; const v = m.actors[e.id].gun; d[v] = (d[v] ?? 0) + 1; if (e.by >= 0) c[m.actors[e.by].gun]++; }; m.start();
for (let t = 0; t < +secs; t += 1 / 60) m.tick(1 / 60, null);
console.log(JSON.stringify({ k, d, c }));
