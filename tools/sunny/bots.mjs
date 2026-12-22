// Are the bots fair, and do they play like people? Stand-ins for players, from hopeless to very good, each have a match against them.
// node tools/sunny/bots.mjs [level] [seconds]   (level: auto, soft, medium, hard)
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { ground, Match } from '../../src/sunny/match.ts';
import { Brain } from '../../src/sunny/brain.ts';
import { cleanLook, MODES } from '../../src/sunny/data.ts';
const [level = 'auto', secs = '420', real] = process.argv.slice(2);
if (real === undefined) {
  const out = await Promise.all([0.02, 0.25, 0.5, 0.75, 0.95].map((s) => new Promise((r) => { let t = ''; const p = spawn(process.execPath, [process.argv[1], level, secs, String(s)]); p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (t += d)); p.on('exit', () => r(t)); })));
  console.log(out.join('').trim()); process.exit(0);
}
const kit = JSON.parse(fs.readFileSync('public/sunny/kit.json')), sum = { k: 0, d: 0, sk: 0, n: 0, fast: 0, streak: 0 }, bot = { shot: 0, hit: 0, still: 0, air: 0, all: 0, turn: [], ttk: [], life: [] };
for (const id of ['castle', 'frost', 'alley']) {
  const g = ground(id, kit), m = new Match(g, 'ffa', level), me = m.add('Stand-in', false, 0, cleanLook({}), 'spudder'); m.fill(MODES.ffa.size, () => cleanLook({}));
  const b = new Brain(m, me, +real); b.arm = () => { me.next = 'spudder'; }; const first = new Map(), born = new Map(), yaw = new Map(); let T = 0;
  m.emit = (e) => {
    if (e.t === 'crack' && T > secs / 3) { if (e.by === me.id) { sum.k++; sum.streak = Math.max(sum.streak, me.streak); } if (e.id === me.id) sum.d++; }
    if (e.t === 'crack') { if (first.has(e.id)) bot.ttk.push(T - first.get(e.id)); first.delete(e.id); bot.life.push(T - (born.get(e.id) ?? T)); } if (e.t === 'spawn') born.set(e.id, T);
    if (e.t === 'hurt' && !first.has(e.id)) first.set(e.id, T); if (e.t === 'shot' && e.id !== me.id && e.ends.length) { bot.shot++; if (e.on.some((q) => q >= 0)) bot.hit++; }
  };
  m.start(); me.go = true;
  while (T < +secs) { if (me.state === 'egg') m.move(me, b.think(1 / 60), 1 / 60); else me.go = true; m.handle(me, 1 / 60); m.tick(1 / 60, me); T += 1 / 60; for (const a of m.actors) if (a.bot && a.state === 'egg') { bot.all++; if (Math.hypot(a.vx, a.vz) < 0.5 && !a.climb) bot.still++; if (!a.ground && !a.climb) bot.air++; const w = yaw.get(a.id); if (w !== undefined) { const d = Math.abs(Math.atan2(Math.sin(a.yaw - w), Math.cos(a.yaw - w))) * 60; if (a.foe >= 0) bot.turn.push(d); } yaw.set(a.id, a.yaw); } }
  sum.sk += me.skill; sum.n++;
}
const mid = (l, p = 0.5) => l.sort((a, b) => a - b)[Math.floor(l.length * p)] ?? 0, pc = (a, b) => `${Math.round((100 * a) / Math.max(1, b))}%`;
console.log(`player ${(+real).toFixed(2)} vs ${level}: ${sum.k} cracked, ${sum.d} times cracked, ratio ${(sum.k / Math.max(1, sum.d)).toFixed(2)}, best streak ${sum.streak}; the bots took them for ${(sum.sk / sum.n).toFixed(2)} | bots: ${pc(bot.hit, bot.shot)} of shots hit, first hit to cracked ${mid(bot.ttk).toFixed(1)} s, a life ${mid(bot.life).toFixed(0)} s, still ${pc(bot.still, bot.all)}, in the air ${pc(bot.air, bot.all)}, turning ${mid(bot.turn).toFixed(1)} rad/s in a fight (fastest tenth ${mid(bot.turn, 0.9).toFixed(1)})`);
