// The course ridden without a picture: node tools/venice/ride.mjs [skill] [from] [--air] [--trace a b]
import fs from 'node:fs';
import { Track } from '../../src/discesa/track.ts'; import { Bike } from '../../src/discesa/sim.ts'; import { Bot } from '../../src/discesa/bot.ts';
const a = process.argv.slice(2), num = a.filter((x) => /^[\d.]+$/.test(x)).map(Number), skill = num[0] ?? 1, from = num[1] ?? 1.5, tr = a.includes('--trace') ? num.slice(-2) : null;
const T = new Track(JSON.parse(fs.readFileSync(new URL('../../public/venice/course.json', import.meta.url)))), b = new Bike(T), bot = new Bot(T, skill), dt = 1 / 240; b.place(from, from > 2 ? 7 : 0);
let t = 0, crashes = 0, hits = 0, lip = null, next = 0, maxg = 0, split = []; const wall = Date.now(); let stuck = 0;
while (b.s < T.c.finish && t < 260) {
  b.clock = t; b.step(dt, bot.drive(b)); t += dt; maxg = Math.max(maxg, b.g);
  if (tr && b.s > tr[0] && b.s < tr[1] && Math.round(t * 240) % 12 === 0) console.log(`s ${b.s.toFixed(1)} d ${b.d.toFixed(2)} y ${b.y.toFixed(2)} v ${b.v.toFixed(1)} vy ${b.vy.toFixed(1)} pitch ${(b.pitch * 57.3).toFixed(0)} cf ${b.f.c.toFixed(3)} cr ${b.r.c.toFixed(3)} leg ${(b.ry - b.y).toFixed(2)} lean ${(b.lean * 57).toFixed(0)} steer ${b.steer.toFixed(2)} vl ${b.slip.toFixed(1)} air ${b.air.toFixed(2)}`);
  for (const e of b.ev) { if (e.t === 'air') lip = { s: b.s, v: b.v, t }; if (e.t === 'land' && lip) { if (a.includes('--air')) console.log(`  air s ${lip.s.toFixed(1)} -> ${b.s.toFixed(1)}  ${(t - lip.t + .12).toFixed(2)}s at ${lip.v.toFixed(1)} m/s, lands ${e.v.toFixed(1)}`); lip = null; } if (e.t === 'crash') { crashes++; console.log(`  CRASH ${e.why} at s ${b.s.toFixed(1)} d ${b.d.toFixed(1)} v ${e.v.toFixed(1)}`); } if (e.t === 'hit') { hits++; if (a.includes('--air')) console.log(`  touch s ${b.s.toFixed(1)} d ${b.d.toFixed(2)} ${e.v.toFixed(1)}`); } } b.ev.length = 0;
  if (b.down) { t += 2; b.place(b.s + 4 > T.c.finish ? 1000 : b.s + (crashes > 1 && Math.abs(stuck - b.s) < 6 ? 9 : 2.5), 6); stuck = b.s; if (crashes > 40) break; }
  if (b.v < .3 && t > 4) { stuck++; if (stuck > 900) { console.log('  STUCK', b.s.toFixed(1), b.d.toFixed(2)); b.place(b.s + 5, 6); stuck = 0; } }
  if (next < T.c.check.length && b.s > T.c.check[next]) { split.push(`${T.c.check[next]}:${t.toFixed(1)}`); next++; }
}
console.log(`time ${t.toFixed(2)}  crashes ${crashes}  touches ${hits}  peak g ${maxg.toFixed(1)}  ${(Date.now() - wall)} ms\n${split.join('  ')}`);
