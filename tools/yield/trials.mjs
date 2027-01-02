// the challenges driven by a simple driver, to set the medals by: node tools/yield/trials.mjs [id,id|all] [car,car] [rocket 0|1]
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import os from 'node:os'
import { Host } from '../../src/yield/sim/host.ts'; import { repairs } from '../../src/yield/bill.ts'; import { make } from '../../src/yield/place.ts'
const R = new URL('../../', import.meta.url).pathname, [, , which = 'all', cars = 'sedan,coupe', rocket = '0', one] = process.argv
if (!one) { const l = (which === 'all' ? ['throw', 'bowl', 'jump', 'stop', 'wreck', 'chase', 'rocks', 'loop'] : which.split(',')).flatMap(t => cars.split(',').map(c => [t, c])); const next = () => { const t = l.shift(); if (t) spawn(process.execPath, ['--no-warnings', new URL(import.meta.url).pathname, t[0], t[1], rocket, '1'], { stdio: 'inherit' }).on('exit', next) }; for (let k = 0; k < Math.max(2, os.cpus().length - 3); k++) next() } else {
  const defs = {}; for (const k of new Set([cars, 'sedan'])) defs[k] = JSON.parse(fs.readFileSync(`${R}assets-src/yield/${k}.json`)); const P = make(), H = new Host(defs, P); H.spawn(cars, 'you', 0, -60, 0); H.trial(which); const I = H.input, q = () => H.cars[H.me]; let t = 0, out = '', top = 0, fly = 0, x0 = 0, best = 0, lost = 0
  const pins = P.props.map((p, i) => p[0] === 'pin' ? i : -1).filter(i => i >= 0), T = { throw: 16, bowl: 15, jump: 20, stop: 40, wreck: 25, chase: 40, rocks: 40, loop: 13 }[which]
  for (; t < T; t += 1 / 60) {
    const { b, c, d } = q(), v = c.speed; top = Math.max(top, v * 3.6); I.throttle = 1; I.brake = 0; I.boost = +rocket
    { const f = b.frame(), x0_ = { throw: 38, bowl: -147, stop: 0, wreck: 0, loop: 1e9, jump: 480 }[which]; if (x0_ !== undefined && x0_ < 1e8) I.steer = Math.max(-1, Math.min(1, ((b.com[0] - x0_) * .06 * (which === 'jump' ? -1 : 1) + (which === 'jump' ? -1 : 1) * f.f[0] * 1.6))) / (1 + v * .04) }
    if (which === 'stop') { const gap = 173.8 - 2.4 - b.com[2]; if (gap < v * v / (2 * 7.2) + 4 && top > 120) { I.throttle = 0; I.brake = 1 } if (top > 120 && v < .2) { out = 'gap ' + gap.toFixed(1); break } }
    if (which === 'rocks') { I.throttle = v < 3 ? 1 : 0; if (b.com[0] < -368) { out = 'across in ' + t.toFixed(1); break } }
    if (which === 'chase') { I.steer = Math.sin(t * .5) * .5; if (!c.on || !c.driveOk || b.wheels.filter(w => w.off).length > 1) { out = 'out at ' + t.toFixed(1); break } if (Math.abs(v) < .6) { lost += 1 / 60; if (lost > 4) { out = 'stuck at ' + t.toFixed(1); break } } else lost = 0 }
    if (which === 'jump') { const con = b.wheels.some(w => w.con); if (!con && b.com[1] > H.w.g.at(b.com[0], b.com[2]) + 1.2) { if (!fly) { fly = t; x0 = b.com[2] } } else if (fly) { if (t - fly > .5) best = Math.max(best, Math.abs(b.com[2] - x0)); fly = 0 } }
    H.advance(1 / 60)
  }
  const { b, c, d } = q(), s = H.sheet(); if (which === 'throw') out = `thrown ${d.out} ${(d.b.com[2] - 22).toFixed(1)} m, off line ${(d.b.com[0] - 38).toFixed(1)}, head ${d.peak.toFixed(0)} g, still ${d.b.maxV.toFixed(1)}`; if (which === 'bowl') out = 'pins down ' + pins.filter(i => { const p = H.props[i].p; return p[20 * 3 + 1] - p[1] < 2.6 }).length; if (which === 'jump') out = 'flew ' + best.toFixed(0)
  console.log(which.padEnd(6), cars.padEnd(7), out || 'ran out of time', '| bill', repairs(s), 'top', top.toFixed(0), 'at', b.com.map(v => v.toFixed(0)).join('/'), 'joints', s.joints.length, 'folded', b.hurt.reduce((x, y) => x + Math.min(.6, y), 0).toFixed(1), 'nan', b.p.some(Number.isNaN) || d.b.p.some(Number.isNaN), 'ms/frame', H.ms.toFixed(1))
}
