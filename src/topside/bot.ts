// Topside: computer climbers. A bot follows the course's route (one platform per row, bottom to top):
// it runs to a take-off spot under or beside the next route platform, jumps, and steers onto it. Skill
// sets how quickly it reacts and how far off its aim is, so weaker bots miss, fall and climb back.
import { type Course, type Plat, platX, platVx, blinkState, laserOn } from './course.ts';
import { type Body, type Pad, Crumbles, solidAt, HALF } from './body.ts';

export const BOT_NAMES = ['Pip', 'Scoot', 'Moxie', 'Bramble', 'Tilly', 'Rocket', 'Juniper', 'Nacho', 'Wren', 'Ziggy', 'Mabel', 'Gizmo'];

export class Bot {
  private k = 0;
  private pad: Pad = { left: false, right: false, jump: false };
  private next = 0;
  private aimOff = 0;
  private holdJump = 0;
  private since = 0;
  private lastK = -1;
  private index: Map<number, number>;

  private c: Course;
  readonly skill: number;
  private r: () => number;

  constructor(c: Course, skill: number, r: () => number) {
    this.c = c; this.skill = skill; this.r = r;
    this.index = new Map(c.path.map((p, i) => [p.id, i]));
  }

  /** route position: the route platform at or just below the feet */
  private locate(b: Body) {
    const on = b.ground ?? b.last;
    if (on) {
      const i = this.index.get(on.id);
      if (i !== undefined) { this.k = i; return; }
    }
    const P = this.c.path;
    let k = 0;
    for (let i = 0; i < P.length; i++) if (P[i].y >= b.y - 2) k = i; else break;
    this.k = k;
  }

  update(b: Body, t: number, cr: Crumbles, dt: number): Pad {
    const P = this.c.path;
    if (b.ground || (b.last?.kind === 'bounce' && b.vy < 0)) this.locate(b);
    if (this.k !== this.lastK) { this.lastK = this.k; this.since = 0; this.aimOff = (this.r() - 0.5) * (1 - this.skill) * 1.1; }
    this.since += dt;
    const T: Plat | undefined = P[this.k + 1];
    if (!T) return (this.pad = { left: false, right: false, jump: false });

    // think in steps (slower bots react later)
    this.next -= dt;
    if (this.holdJump > 0) this.holdJump -= dt;
    if (this.next > 0) { this.pad.jump = this.holdJump > 0; return this.pad; }
    this.next = 0.02 + (1 - this.skill) * 0.12 * this.r();

    const tx = platX(T, t) + platVx(T, t) * 0.25;
    const half = T.w / 2;
    let aim = T.floor ? b.x : tx + half + this.aimOff * half;
    if (!T.floor) aim = Math.max(tx + 14, Math.min(tx + T.w - 14, aim));
    const dx = aim - b.x;
    const pad: Pad = { left: false, right: false, jump: this.holdJump > 0 };

    if (b.ground) {
      // wait for a blinking platform to come back, or a laser in the way to switch off
      let wait = T.kind === 'blink' && !blinkState(T, t + 0.45).solid;
      let zap = false;
      for (const l of this.c.lasers) {
        if (l.y > b.y || l.y < T.y - Math.max(20, 176 - (b.y - T.y))) continue;
        if (Math.max(b.x, aim) + HALF < l.x || Math.min(b.x, aim) - HALF > l.x + l.w) continue;
        for (let u = 0; u <= 0.7; u += 0.1) if (laserOn(l, t + u).on) zap = true;
      }
      if (T.kind === 'crumble' && !solidAt(T, t + 0.4, cr)) wait = true;
      // standing on something about to vanish, or waited long enough: go anyway
      if ((b.ground.kind === 'blink' && blinkState(b.ground, t).warn > 0) || b.ground.kind === 'crumble') wait = false;
      if (this.since > 4.5) wait = false;
      if (zap) wait = true;
      const g = b.ground;
      const gx = platX(g, t);
      const reach = T.floor ? 9999 : half + 40 + this.skill * 30;
      if (Math.abs(dx) > reach) {
        // jump off the end of this platform rather than walking off it (or stop there while waiting)
        const edge = dx > 0 ? gx + g.w - b.x : b.x - gx;
        const atEdge = !g.floor && edge < 22 + Math.abs(b.vx) * 0.04;
        if (!(atEdge && wait)) { if (dx > 0) pad.right = true; else pad.left = true; }
        if (atEdge && !wait) { pad.jump = true; this.holdJump = 0.32; }
      } else if (!wait) {
        if (Math.abs(dx) > 18) { if (dx > 0) pad.right = true; else pad.left = true; }
        pad.jump = true;
        this.holdJump = 0.34;
      } else if (Math.abs(dx) > half + 70) {
        if (dx > 0) pad.right = true; else pad.left = true;
      }
      // stuck for a while: try something different
      if (this.since > 7 && this.r() < 0.05) { pad.jump = true; this.holdJump = 0.3; this.aimOff = (this.r() - 0.5) * 0.6; }
    } else {
      // in the air: steer toward the aim point, braking if we'd overshoot
      const lead = b.x + b.vx * 0.18;
      const d = aim - lead;
      if (Math.abs(d) > 10) { if (d > 0) pad.right = true; else pad.left = true; }
    }
    this.pad = pad;
    return pad;
  }
}
