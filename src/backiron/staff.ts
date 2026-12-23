import type { Motion } from '../hardcount/motion.ts';
import { Rng, clamp } from '../hardcount/m.ts';
import { HALF_L, HALF_W } from './ball.ts';
import { wear } from './crew.ts';
import { Man } from './man.ts';
import type { Match } from './match.ts';
import { squad, type Player } from './teams.ts';
/**
 * Everybody else on the hardwood: three referees who work the floor the way real crews do (one under the ring, one level with the free throw line on
 * the far side, one trailing on the near side), a coach walking his line on each side, and two on each bench beside the substitutes. They only watch: nothing here touches the game.
 */
export const FIRST_ROW = 20;
export class Staff {
  men: Man[] = []; wears: number[] = []; team: number[] = []; ages: number[] = []; seat: (number | null)[] = []; private r = new Rng(5); private side = 1; private hold = 0; private made: unknown = null;
  constructor(mo: Motion, m: Match) {
    const base = squad(m.clubs[0])[0], mk = (id: number, name: string, h: number, kg: number, skin: number): Player => ({ ...base, name, num: 20 + id, band: false, sleeve: false, shoe: 0.5, b: { ...base.b, h, m: kg, spd: 6.2, acc: 4.6, skin } });
    const add = (name: string, h: number, kg: number, team: number, w: number, age: number, x: number, z: number, yaw: number, seat: number | null) => { const i = this.men.length, a = new Man(FIRST_ROW + i, mk(i, name + m.clubs[0].id + m.clubs[1].id, h, kg, this.r.next()), 0, mo); a.put(x, z, yaw); this.men.push(a); this.wears.push(w); this.team.push(team); this.ages.push(age); this.seat.push(seat); };
    for (let i = 0; i < 3; i++) add('referee ' + i, 1.83 + 0.03 * i, 84, 2, wear(5, 4, 3, 0), 38 + i * 6, (i - 1) * 5, i === 1 ? HALF_W + 0.4 : -HALF_W - 0.4, 0, null);
    for (const s of [-1, 1]) { const suit = wear(5, 5, 0, 0); add('coach ' + s, 1.88, 90, 3, suit, 52 + s * 4, s * 4.6, HALF_W + 0.75, Math.PI, null); for (const k of [0, 1]) add(`assistant ${s} ${k}`, 1.84, 86, 3, suit, 36 + k * 9, s * SEATS[k], SEAT_Z, Math.PI, k); }
  }
  step(m: Match, dt: number) {
    if (dt <= 0) return; const b = m.ball.p, d = m.dir(m.poss), over = b[0] * d > -1 ? 1 : 0; this.hold -= dt; if (this.hold <= 0 && Math.abs(b[2]) > 2.5) { this.side = b[2] > 0 ? 1 : -1; this.hold = 4; }
    const up = m.shot && m.shot !== this.made && m.shot.three ? m.shot : null; if (up) { this.made = up; this.men[2].lay('sky', 0.8); }
    this.men.forEach((a, i) => {
      a.wx = a.wz = 0; a.effort = 0.8; a.crouch = 0.97; a.crouchW = 0.6; a.look = [b[0], b[1], b[2]]; a.hipTo = 0; a.leanTo = -1; a.wide = 0.22;
      if (this.seat[i] !== null) { this.sit(a, i); a.animate(dt); return; }
      if (i < 3) { // lead, slot, trail: each end has its man, so when the ball turns round the trail runs ahead to be the lead, along his own sideline
        const role = i === 1 ? 1 : (i === 0) === d > 0 ? 0 : 2, bx = clamp(b[0], -HALF_L, HALF_L), T = [[d * (over ? HALF_L + 0.75 : clamp(Math.abs(bx) + 5, 0, HALF_L)), over ? this.side * 3.3 : 4], [over ? d * 8.6 : bx + d * 2, HALF_W + 0.45], [over ? clamp(d * 3.4, -9, 9) : bx - d * 3, -HALF_W - 0.45]][role]; if (role === 0 && Math.abs(a.x) < HALF_L - 0.6 && a.z < -HALF_W + 1) T[1] = -HALF_W - 0.45; if (role === 2 && Math.abs(a.x) > HALF_L - 0.6 && a.z > -HALF_W) T[0] = a.x; const dx = T[0] - a.x, dz = T[1] - a.z, l = Math.hypot(dx, dz);
        if (l > (a.speed > 0.4 ? 0.25 : 1.1)) { const v = Math.min(l > 5 ? 5.6 : l > 2 ? 3.2 : 1.5, Math.sqrt(6 * l)); a.wx = (dx / l) * v; a.wz = (dz / l) * v; } a.face = a.speed > 1.8 ? null : a.toward(b[0], b[2]);
      } else { const s = Math.sign(a.x || 1), x = s * (4.4 + 1.6 * Math.sin(m.t * 0.13 + i)), dx = x - a.x; if (Math.abs(dx) > (a.speed > 0.2 ? 0.15 : 0.9)) a.wx = Math.sign(dx) * 1.1; a.face = a.speed > 0.7 ? null : a.toward(b[0], b[2]); if (!a.over && a.speed < 0.3 && this.r.chance(dt * 0.25)) a.lay(this.r.chance(0.6) ? 'hips' : 'clap', 0.8); }
      a.move(dt); a.animate(dt);
    });
  }
  /** on a chair: leaning in or sitting back, never quite still */
  sit(a: Man, k: number) { a.face = a.yaw = Math.PI; a.vx = a.vz = 0; if (!a.an.clip || a.an.clipEnd) a.move_((k * 7 + a.id) % 3 === 0 ? 'sit2' : 'sit', 0.8 + ((a.id * 13) % 5) * 0.06, 0, a.an.clip ? 0 : (a.id * 37) % 100); }
}
/** where the chairs are along the bench, m from the middle */
export const SEATS = [5.06, 5.72, 7.04, 7.7, 8.36, 9.02, 9.68];
/** where hips go: the seats run from 9.70 to 10.25, their backs stand at 10.2 */
export const SEAT_Z = 9.98;
