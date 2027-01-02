import type { Ctx } from '../ctx';
import type { Folk } from './folk';
import { clamp, wrap } from './net';
/** THE PLAYER ON FOOT among the others (ctx.sys.player.foot): they walk round him, look up when he comes near, step aside when he runs at them, grumble or curse when he bumps into them, fall when he runs into them at full speed, answer when he stops before them, and keep away from somebody who has just knocked people over. */
export class FootWay {
  on = false; x = 1e9; y = 0; z = 0; yaw = 0; v = 0; vx = 0; vz = 0; private t = 0; private still = 0; private px = 0; private pz = 0; /** how rough he has been of late */ private rough = 0; count = { bumps: 0, falls: 0, greets: 0 };
  constructor(private c: Ctx, private F: any) {}
  update(dt: number) {
    this.t += dt; const f = this.c.sys.player?.foot; this.on = !!f?.on; this.rough = Math.max(0, this.rough - dt * .06); if (!this.on) { this.x = 1e9; return; } const k = Math.min(1, dt * 8); if (Math.hypot(f.x - this.x, f.z - this.z) < 3 && dt > .001) { this.vx += ((f.x - this.px) / dt - this.vx) * k; this.vz += ((f.z - this.pz) / dt - this.vz) * k; } else this.vx = this.vz = 0; this.px = f.x; this.pz = f.z; this.x = f.x; this.y = f.y; this.z = f.z; this.yaw = f.yaw ?? 0; this.v = Math.hypot(this.vx, this.vz); this.still = this.v < .25 ? this.still + dt : 0;
    for (const p of this.F.all as Folk[]) { if (Math.abs(p.x - this.x) > .8 || Math.abs(p.z - this.z) > .8 || Math.abs(p.y - this.y) > 1.2) continue; this.touch(p); }
  }
  /** shoulder against shoulder */
  private touch(p: Folk) {
    const V = p.v_; if (V.state !== 'up' || p.ride || p.board) return; const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz) || .01, R = .46; if (d > R) return; const sits = p.mode === 'spot' && p.spot && this.F.sits(p.spot), into = (this.vx * dx + this.vz * dz) / d; if (!sits) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); if (p.mode === 'spot') V.set(p.x, p.y, p.z, p.yaw); }
    if (into < .9 || this.t - p.met < 2.2) return; p.met = this.t; this.count.bumps++; const say = (why: string) => this.c.emit('shout', { x: p.x, y: p.y + 1.55, z: p.z, female: V.female, why });
    if (into > 4.4 && !sits && Math.random() < .62) { this.rough += .5; this.count.falls++; V.knock(this.vx * .42 + dx / d * .8, .5, this.vz * .42 + dz / d * .8); say('hit'); this.F.scare(p.x, p.z, this.rough > .9 ? 11 : 6, 'hit'); return; }
    this.rough += into > 2.6 ? .22 : .05; if (sits) { p.saw = 5; V.look(this.x, this.y + 1.6, this.z); say('angry'); return; } this.F.unlink(p); if (p.spot) { this.F.busySpots.delete(p.spot.seed); p.spot = null; } p.job?.drop?.(p); p.job = null; p.meet = null; /* pushed: a step or two with the blow, then he turns round */ p.mode = 'flee'; p.t = 0; p.heading = Math.atan2(dx * .6 + this.vx * .3, dz * .6 + this.vz * .3); p.yaw = wrap(p.yaw + clamp(wrap(p.heading - p.yaw), -.7, .7)); p.v = clamp(into * .7, .8, 2.4); p.gx = 1.4; p.gz = .35 + Math.random() * .2; p.calm = this.F.t + 6; p.lookAt = null; say(into > 2 || p.bold > .5 ? 'angry' : 'danger'); (p as any).turnTo = this.t + 5;
  }
  /** asked in every thought: true = he minds the man on foot now */
  think(p: Folk, dt: number): boolean {
    if (!this.on || p.d > 60) return false; const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz); if (d > 14 || Math.abs(this.y - p.y) > 2) return false; const V = p.v_, K = p as any, to = Math.atan2(dx, dz), sits = p.mode === 'spot' && !!p.spot && this.F.sits(p.spot);
    // he was pushed: now he faces him and says what he thinks of it
    if (K.turnTo > this.t && p.mode !== 'flee') { if (this.rough > 1.1 || p.bold < .25 || this.F.corpses?.length) { K.turnTo = 0; p.mode = 'flee'; p.t = 0; p.heading = this.F.outOf(p, to + Math.PI, p.yaw); p.gx = 2.6 + p.r() * 1.4; p.gz = 1.6 + p.r() * 2; return true; } K.turnTo = 0; p.mode = 'look'; p.t = 0; p.gx = 2.6 + p.r() * 2.4; p.lookAt = { x: this.x, y: this.y + 1.6, z: this.z }; V.play(p.r() < .6 ? 'angry' : 'shrug', .3, { layer: 'upper' }); return false; }
    if (p.mode === 'flee' || p.board || p.helper || p.meet || p.job) return false;
    // somebody who has just knocked others down: away from him
    if (this.rough > 1 && d < 7 && !sits && p.r() < dt * .9) { this.F.unlink(p); if (p.spot) { this.F.busySpots.delete(p.spot.seed); p.spot = null; V.play('idle', .3); } p.mode = 'flee'; p.t = 0; p.heading = this.F.outOf(p, to + Math.PI + (p.r() - .5) * .7, p.yaw); p.gx = 2.4 + p.r() * 2; p.gz = 1.5 + p.r() * 2; return true; }
    // he runs straight at them: a step aside in time
    if (this.v > 2.4 && !sits && d < this.v * 1.1 && this.t - p.met > 1.5) { const along = -(dx * this.vx + dz * this.vz) / this.v, off = (-dx * this.vz + dz * this.vx) / this.v; if (along > .3 && Math.abs(off) < .62) { const g = off > 0 ? 1 : -1; p.met = this.t; V.look(this.x, this.y + 1.6, this.z); if (p.mode === 'spot') { p.saw = 2.5; } if (p.r() < .85) { const h = Math.atan2(-this.vz * g, this.vx * g), way = this.F.roomTo(p, h, .9) > .5 ? h : h + Math.PI; if (p.spot) { p.mode = 'flee'; p.t = 0; p.heading = way; p.gx = 2.2; p.gz = .42; this.F.standUp(p); } else { p.mode = 'flee'; p.t = 0; p.heading = way; p.gx = 2.4; p.gz = .34 + p.r() * .15; p.calm = this.F.t + 4; } return true; } } }
    // he stops before somebody: they look at each other, a nod, a word
    if (d < 1.9 && this.still > .7 && this.t - p.met > 14 && Math.cos(this.yaw - to - Math.PI) > .7 && !p.jog && !p.ride) { p.met = this.t; this.count.greets++; V.look(this.x, this.y + 1.62, this.z); const x = p.r(); if (p.mode === 'walk' && !p.lead) { p.mode = 'look'; p.t = 0; p.gx = 2.5 + p.r() * 3; p.lookAt = { x: this.x, y: this.y + 1.62, z: this.z }; } else p.saw = 3 + p.r() * 3; if (!p.busyArms && !sits) V.play(x < .34 ? 'wave' : x < .62 ? 'talk' : x < .8 ? 'shrug' : 'point', .4, { layer: 'upper' }); V.talk(.8); setTimeout(() => V.talk(0), 1500 + p.r() * 1200); this.c.emit('talk', { x: p.x, y: p.y + 1.55, z: p.z, female: V.female, seed: p.seed }); return false; }
    // eyes meet in passing
    if (d < 5 && this.t - p.met > 6 && p.saw <= 0 && p.mode !== 'look' && p.r() < dt * (d < 2.5 ? .8 : .25)) { p.met = this.t - 3; p.saw = .8 + p.r() * 1.2; V.look(this.x, this.y + 1.62, this.z); }
    return false;
  }
}
