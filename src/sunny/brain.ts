import { CHILLI, LEVELS, type V3 } from './data.ts';
import type { Actor, Input, Match } from './match.ts';
import { DROP, HOP, PAD, type Spot } from './nav.ts';
/** What a bot sees, wants and does. It has eyes (nothing through walls), nerves (it reacts late) and a hand that shakes. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const LIKES: Record<string, number> = { spudder: 13, mill: 7, popper: 4.5, skewer: 24, corker: 17, jammer: 11, snapper: 9 };
export class Brain {
  private path: { s: Spot; how: number }[] = []; private goal: V3 | null = null; private plan = 0; private foe: Actor | null = null; private saw = 0; private last: V3 | null = null; private look = 0; private strafe = 1; private flip = 0; private err = { x: 0, y: 0 }; private drift = 0; private stuck = 0; private was = { x: 0, z: 0 }; private rest = 0; private tossed = 5; private hop = 0; private wander = 0; private readonly m: Match; private readonly a: Actor;
  constructor(m: Match, a: Actor) { this.m = m; this.a = a; this.look = m.rnd() * 0.3; this.plan = m.rnd() * 0.6; }
  private sees(q: Actor) {
    const a = this.a, m = this.m, e = m.eye(a), d = Math.hypot(q.x - a.x, q.z - a.z);
    if (d > 60) return false;
    const off = Math.abs(wrap(Math.atan2(-(q.x - a.x), -(q.z - a.z)) - a.yaw));
    if (off > 1.15 && d > 5 && this.foe !== q && !(a.by === q.id && m.time - a.hurtAt < 1.5)) return false;
    return m.g.solid.sees(e, { x: q.x, y: q.y + (q.state === 'chick' ? 0.3 : 0.85), z: q.z }) || (q.state === 'egg' && m.g.solid.sees(e, { x: q.x, y: q.y + 0.4, z: q.z }));
  }
  think(dt: number): Input {
    const { m, a } = this, L = LEVELS[m.level], i: Input = { mx: 0, mz: 0, jump: false, roll: false, aim: false };
    if ((this.look -= dt) <= 0) {
      this.look = 0.16 + m.rnd() * 0.1;
      let best: Actor | null = null, bs = 1e9;
      for (const q of m.actors) { if (!m.foes(a, q) || q.state === 'out' || q.safe > 0.2 || !this.sees(q)) continue; const s = Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z) + (q.state === 'chick' ? 9 : 0) - (q === this.foe ? 6 : 0) - (q.id === a.by && m.time - a.hurtAt < 2 ? 8 : 0); if (s < bs) { bs = s; best = q; } }
      if (best !== this.foe) { if (best) this.saw = -L.react * (0.7 + m.rnd() * 0.6); this.foe = best; }
      if (best) this.last = { x: best.x, y: best.y, z: best.z };
    }
    const f = this.foe && this.foe.state !== 'out' ? this.foe : null;
    if (a.state === 'chick') return this.flee(i, dt);
    if (f) this.saw += dt;
    const low = a.hp < 45, d = f ? Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) : 99, g = m.gun(a);
    if ((this.plan -= dt) <= 0 || (!this.path.length && !f)) this.choose(low, f, d);
    // the way there
    let dir = this.follow(i, dt);
    if (f) {
      const like = LIKES[g.id], near = d < like * 0.75, far = d > like * 1.5 || d > g.fade;
      if ((this.flip -= dt) <= 0) { this.flip = 0.45 + m.rnd() * 0.9; this.strafe = m.rnd() < 0.5 ? -1 : 1; if (m.rnd() < 0.22) this.hop = 0.1; }
      const tx = (f.x - a.x) / (d || 1), tz = (f.z - a.z) / (d || 1), goose = m.mode === 'goose' && Math.hypot(a.x - m.goose.x, a.z - m.goose.z) < 6;
      if (!far || goose || !dir) { const k = near ? -0.7 : 0.15; const w = { x: -tz * this.strafe + tx * k, z: tx * this.strafe + tz * k }; if (this.safe(w)) dir = w; else { this.strafe *= -1; const u = { x: -w.x, z: -w.z }; dir = this.safe(u) ? u : null; } }
    }
    if (dir) this.steer(i, dir);
    // the aim: it wanders about the mark, less the longer it is on it
    if ((this.drift -= dt) <= 0) { this.drift = 0.18 + m.rnd() * 0.22; const e = L.err * (f ? Math.max(0.55, 1.5 - Math.max(0, this.saw) * 0.5) * (1 + Math.hypot(f.vx, f.vz) * 0.05) : 1); this.err = { x: (m.rnd() + m.rnd() - 1) * e * 1.5, y: (m.rnd() + m.rnd() - 1) * e }; }
    let yaw = a.yaw, pitch = 0;
    if (f) {
      const lob = g.lob, lead = lob ? d / lob.v : 0, x = f.x + f.vx * lead - a.x, z = f.z + f.vz * lead - a.z, h = Math.hypot(x, z), y = f.y + (f.state === 'chick' ? 0.25 : lob ? 0.1 : 0.68) - m.eye(a).y;
      yaw = Math.atan2(-x, -z) + this.err.x; pitch = Math.atan2(y, h) + this.err.y;
      if (lob) pitch += (6.5 * lead * lead - lob.up * lead) / Math.max(1, h);
    } else if (dir) { yaw = Math.atan2(-dir.x, -dir.z) + Math.sin(m.time * 0.9 + a.id) * 0.35; const n = this.path[Math.min(2, this.path.length - 1)]; pitch = n ? Math.max(-0.5, Math.min(0.5, (n.s.y - a.y) * 0.12)) : 0; }
    else if (this.last) yaw = Math.atan2(-(this.last.x - a.x), -(this.last.z - a.z));
    const T = L.turn * (f ? 1 : 0.7), k = 1 - Math.exp(-dt * T);
    a.yaw += wrap(yaw - a.yaw) * k; a.pitch += (pitch - a.pitch) * k;
    a.aim = i.aim = !!f && d > (g.id === 'skewer' ? 5 : 9) && g.id !== 'popper';
    // the trigger
    if (f && this.saw > 0 && (this.rest -= dt) <= 0) {
      const off = Math.hypot(wrap(yaw - this.err.x - a.yaw), f ? pitch - this.err.y - a.pitch : 0), wide = Math.max(0.05, 0.62 / Math.max(1, d)) + L.err;
      if (off < wide && d < g.fade * 1.15 + (g.lob ? 24 : 0) && !(g.lob && d < 3.6)) {
        const s = m.pull(a);
        if (s) { m.fired(a, s.o, s.d); if (!g.auto) this.rest = (60 / g.rpm) * (0.15 + (1 - L.burst) * 1.4 * m.rnd()); else if (m.rnd() > 0.86 + L.burst * 0.1) this.rest = 0.18 + m.rnd() * (1 - L.burst) * 0.7; }
      }
      if (d < 1.9 && m.rnd() < dt * 4) m.spoon(a);
      if (g.lob && d < 4 && a.slot === 0) m.swap(a, 1);
    }
    if ((this.tossed -= dt) <= 0) { this.tossed = 1; if (a.chillies && this.last && m.rnd() < (f ? 0.12 : 0.3)) { const x = this.last.x - a.x, z = this.last.z - a.z, h = Math.hypot(x, z); if (h > 6 && h < 17 && Math.abs(this.last.y - a.y) < 3) { const l = 1 / h; m.chilli(a, { x: (x * l * h) / 17, y: 0.12 + h * 0.006, z: (z * l * h) / 17 }); this.tossed = 7; if (!f) this.last = null; } } }
    const am = a.ammo[a.slot];
    if (am[0] <= 0 || (!f && am[0] < g.mag * 0.6)) { if (!a.slot && am[0] <= 0 && (am[1] <= 0 || (f && d < 9 && a.ammo[1][0] > 0))) m.swap(a, 1); else m.load(a); }
    if (a.slot === 1 && !f && a.ammo[0][0] + a.ammo[0][1] > 0) m.swap(a, 0);
    if (low && f && a.spin <= 0 && m.rnd() < dt * 0.9 && dir && this.safe(dir, 6)) i.roll = true;
    if ((this.hop -= dt) > 0) i.jump = true;
    return i;
  }
  private flee(i: Input, dt: number): Input {
    const { m, a } = this;
    if ((this.plan -= dt) <= 0) {
      this.plan = 0.9;
      let b = null as V3 | null, bd = 1e9;
      m.g.map.nests.forEach((p, n) => { if (m.nests[n] > 1.5) return; const d = Math.hypot(p.x - a.x, (p.y - a.y) * 2.5, p.z - a.z); if (d < bd) { bd = d; b = p; } });
      if (b) this.go(b);
    }
    const d = this.follow(i, dt) ?? { x: Math.sin(m.time * 3), z: Math.cos(m.time * 3) };
    const yaw = Math.atan2(-d.x, -d.z);
    a.yaw += wrap(yaw - a.yaw) * (1 - Math.exp(-dt * 9)); a.pitch = 0;
    if (this.path.length || this.safe(d)) this.steer(i, d);
    return i;
  }
  private choose(low: boolean, f: Actor | null, d: number) {
    const { m, a } = this, pick = (w: string) => { let b: V3 | null = null, bd = 26; for (const q of m.items) if (q.what === w && q.back <= 0) { const k = Math.hypot(q.p.x - a.x, (q.p.y - a.y) * 2, q.p.z - a.z); if (k < bd) { bd = k; b = q.p; } } return b; };
    this.plan = 1.6 + m.rnd() * 1.4;
    const heal = low ? pick('plaster') : null, ammo = a.ammo[0][1] < 1 ? pick('tin') : null;
    if (heal) return this.go(heal);
    if (ammo) return this.go(ammo);
    if (m.mode === 'goose' && !(f && d < 9)) { const g = m.goose, r = 1.5 + m.rnd() * 3, t = m.rnd() * 6.283; return this.go({ x: g.x + Math.cos(t) * r, y: g.y, z: g.z + Math.sin(t) * r }); }
    if (f && !low) return this.go(f);
    if (this.last && m.rnd() < 0.8) { const l = this.last; this.last = null; return this.go(l); }
    if (this.path.length > 3 && (this.wander -= this.plan) > 0) return;
    this.wander = 9;
    // off to where the others are, or anywhere
    const l = m.actors.filter((q) => m.foes(a, q) && q.state === 'egg');
    if (l.length && m.rnd() < 0.62) { const q = l[Math.floor(m.rnd() * l.length)]; return this.go(m.g.nav.random(m.rnd, q, 9)); }
    this.go(m.g.nav.random(m.rnd));
  }
  private go(p: V3) { this.goal = p; this.path = this.m.g.nav.path(this.a, p) ?? []; this.path.shift(); }
  private follow(i: Input, dt: number): { x: number; z: number } | null {
    const a = this.a;
    if (!this.path.length) return null;
    let n = this.path[0];
    while (this.path.length && Math.hypot(n.s.x - a.x, n.s.z - a.z) < (n.how === HOP ? 0.4 : 0.55) && Math.abs(n.s.y - a.y) < 0.75) { this.path.shift(); n = this.path[0]; }
    if (!n) return null;
    // cut a corner when the footing allows
    const s = this.path[1];
    let to = n.s;
    if (s && n.how === 0 && s.how === 0 && Math.abs(s.s.y - a.y) < 0.4 && n.s.edge < 0.6 && s.s.edge < 0.6) to = s.s;
    const x = to.x - a.x, z = to.z - a.z, d = Math.hypot(x, z) || 1;
    if (n.how === HOP && a.ground && n.s.y - a.y > 0.45 && d < 1.7) i.jump = true;
    if (n.how === PAD && !a.ground && a.vy > 0) this.path[0] = { s: n.s, how: DROP };
    if (n.how === PAD) { const p = this.m.g.map.pads.reduce((b, q) => (Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(b.x - a.x, b.z - a.z) ? q : b)); if (a.ground) { const px = p.x - a.x, pz = p.z - a.z, l = Math.hypot(px, pz) || 1; if (a.y < p.y - 0.4) i.jump = true; return { x: px / l, z: pz / l }; } if (a.air > 0.9) return null; }
    if ((this.stuck += dt) > 0.7) { if (Math.hypot(a.x - this.was.x, a.z - this.was.z) < 0.5) { i.jump = true; if (this.m.rnd() < 0.5) { this.path = []; this.plan = 0; } } this.stuck = 0; this.was = { x: a.x, z: a.z }; }
    if (Math.hypot(n.s.x - a.x, n.s.z - a.z) > 4.5) { this.path = []; this.plan = 0; }
    return { x: x / d, z: z / d };
  }
  /** is there still something to stand on that way? */
  private safe(w: { x: number; z: number }, far = 1.6) { const a = this.a, l = Math.hypot(w.x, w.z) || 1; for (let r = 0.8; r <= far; r += 0.8) { const f = this.m.g.solid.floor(a.x + (w.x / l) * r, a.y, a.z + (w.z / l) * r, 0.9, 12); if (f < a.y - 4 || f < -0.5) return false; } return true; }
  private steer(i: Input, w: { x: number; z: number }) { const s = Math.sin(this.a.yaw), c = Math.cos(this.a.yaw); i.mx = w.x * c - w.z * s; i.mz = w.x * s + w.z * c; }
}
void CHILLI;
