/** the most grip each car's driver can use and still lap cleanly. node tools/trailbrake/calib.mjs car */
import { load } from './laps.mjs'; import { spec } from '../../src/trailbrake/specs.ts'; import { Car } from '../../src/trailbrake/car.ts'; import { racingLine, Driver, AI } from '../../src/trailbrake/ai.ts'
const T = load(), L = racingLine(T), id = process.argv[2], s = spec(id)
for (let f = 1.06; f > .6; f -= .03) { AI[id] = f; const c = new Car(s, T), d = new Driver(c, L, 1, 1); c.place(T.n - 60, 0, 25); c.track(0); c.prog = -60; let off = 0, t = 0; const out = []; while (t < 250 && out.length < 3) { d.drive(1 / 60, []); for (let i = 0; i < 7; i++) c.step(1 / 420); t += 1 / 60; if (c.track(1 / 60) && c.last) out.push(c.last); off += c.off > 0 ? 1 / 60 : 0; if (off > .5) break } if (off <= .5 && out.length === 3) { console.log(`${id}: ${f.toFixed(2)},`, out.map((x) => x.toFixed(2)).join(' '), 'off', off.toFixed(2)); process.exit() } }
console.log(id, 'none')
