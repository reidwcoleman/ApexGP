import { person } from './arms.ts';
import { F1, roomAt } from './building.ts';
import { dist, Match, TIME, type Actor } from './match.ts';
import type { Node } from './nav.ts';
import type { V3 } from './panels.ts';

/**
 * A computer player. It knows only what it has seen, heard or been told. It looks where trouble would come from, takes a
 * moment to notice someone and another to bring the gun round, misses the way people miss, and between fights does its
 * share of the plan: boards, steel, wire and corners for those holding; a look round with a rover, a way in, the rooms on the
 * way cleared and the drill set and guarded for those breaking in. Either will stop for a friend who is down.
 */
export class Mind {
  readonly a: Actor;
  private readonly m: Match;
  /** what it knows of someone on the other side: where, and when that was true */
  private known: { p: V3; t: number; id: number } | null = null;
  private target: Actor | null = null;
  private seenT = 0;
  private react = 0;
  private lostT = 0;
  private path: Node[] = [];
  private pi = 0;
  private goal: Node | null = null;
  private thinkT = 0;
  private lookT = 0;
  private look: { yaw: number; pitch: number } = { yaw: 0, pitch: 0 };
  private spin = { yaw: 0, pitch: 0 };
  private off = { yaw: 0, pitch: 0 };
  private burst = 0;
  private restT = 0;
  private stuck = 0;
  private was: V3 = { x: 0, y: 0, z: 0 };
  private post: Node | null = null;
  private strafe = 1;
  private strafeT = 0;
  private chores: { kind: 'board' | 'steel' | 'tool' | 'gad'; at: Node; yaw: number; pitch: number }[] = [];
  private planned = false;
  private waitT = 0;
  /** a wall of the rooms to put a charge on: where to stand for it, and which way to face */
  private cut: { at: Node; yaw: number; pitch: number; floor: boolean } | null = null;
  private cutTried = false;
  private clearT = 0;
  /** rooms to look into on the way, before the ones that matter */
  private sweep: Node[] = [];
  private sweptT = 0;
  private ropeT = 0;
  private climb: [Node, Node] | null = null;
  private hide: { n: Node; t: number } | null = null;
  private vermT = 0;
  private spot: V3 = { x: 0, y: 0, z: 0 };
  private spotT = 0;
  private nudge = 0;
  private tossT = 0;
  /** the way its rover is going */
  private trail: Node[] = [];
  private trailI = 0;
  private trailT = 0;
  /** 0 careful, 1 bold */
  private readonly nerve: number;

  constructor(m: Match, a: Actor) {
    this.m = m;
    this.a = a;
    this.nerve = m.rnd();
  }

  reset() {
    this.known = this.target = this.goal = this.post = this.climb = this.hunt = null;
    this.path = [];
    this.pi = 0;
    this.chores = [];
    this.planned = this.cutTried = false;
    this.cut = null;
    this.clearT = this.ropeT = this.vermT = this.trailI = this.trailT = this.sweptT = 0;
    this.sweep = [];
    this.trail = [];
    this.hide = null;
    this.tossT = 4 + this.m.rnd() * 14;
    this.thinkT = this.lookT = this.restT = this.stuck = this.seenT = this.holdT = 0;
    this.look = { yaw: this.a.yaw, pitch: 0 };
    this.waitT = this.m.mode === 'siege' ? this.m.rnd() * 10 : 0;
  }
  get busy() { return !!this.target || this.path.length > 1; }

  told(p: V3) { if (!this.target) this.known = { p: { ...p }, t: this.m.time, id: -1 }; }
  hear(p: V3, f: number) {
    if (this.target) return;
    const e = f * 2.4;
    this.known = { p: { x: p.x + (this.m.rnd() - 0.5) * e, y: p.y, z: p.z + (this.m.rnd() - 0.5) * e }, t: this.m.time, id: -1 };
  }
  hit(by: Actor) {
    this.known = { p: { ...by.b }, t: this.m.time, id: by.id };
    this.off.yaw += (this.m.rnd() - 0.5) * 0.12;
    this.off.pitch += (this.m.rnd() - 0.5) * 0.08;
  }

  update(dt: number) {
    const { a, m } = this;
    this.see(dt);
    let wx = 0, wz = 0;
    a.run = a.crouch = false;
    a.lean = 0;
    if (a.down > 0) { // on the floor: a hand on it, and hope
      a.aim = false;
      a.pitch *= Math.exp(-dt * 4);
      m.work(a, m.uses(a), dt);
      m.walk(a, 0, 0, dt);
      return;
    }
    if (m.phase === 'prep' && m.attacks(a)) this.scout(dt);
    else a.away = false;
    if (!m.active(a)) this.idle();
    else if (this.target) [wx, wz] = this.fight(dt);
    else {
      a.aim = false;
      const g = m.gun(a), am = a.ammo[a.held];
      if (am.mag < g.mag * 0.5 && a.reload <= 0) m.reload(a);
      [wx, wz] = this.plan(dt);
    }
    this.turn(dt);
    if (a.job) wx = wz = 0;
    if (a.rope) { this.stuck = 0; if (this.target) { m.swing(a, 0, 0, dt); if ((this.ropeT += dt) > 15) { m.letGo(a); this.ropeT = 0; this.path = []; } } return; }
    m.walk(a, wx, wz, dt);
    // about the same spot for a good while with things to do: whatever it was waiting for is not coming
    if (m.phase === 'live' && (m.attacks(a) || m.mode === 'scrap') && m.drill.on < 0 && !a.job && !this.target) {
      if (dist(this.spot, a.b) > 1.5) { this.spot = { x: a.b.x, y: a.b.y, z: a.b.z }; this.spotT = 0; }
      else if ((this.spotT += dt) > (spent0(m) < 60 ? 22 : 13)) { this.spotT = 0; this.cut = null; this.cutTried = true; this.sweep = []; this.holdT = 99; this.path = []; this.goal = null; this.hide = this.post = null; this.nudge = m.time + 1; }
      if (m.time < this.nudge) { wx = Math.sin(a.id + m.time); wz = Math.cos(a.id * 2 + m.time); m.walk(a, wx, wz, dt); return; }
    }
    // meant to move and has not: go another way
    if (Math.hypot(wx, wz) > 0.1) {
      this.stuck += dt;
      if (dist(this.was, a.b) > 0.4) { this.was = { x: a.b.x, y: a.b.y, z: a.b.z }; this.stuck = 0; }
      if (this.stuck > 1.6) { this.path = []; this.goal = null; this.stuck = 0; this.thinkT = 0; a.b.x += (m.rnd() - 0.5) * 0.02; }
    } else this.stuck = 0;
  }

  // ------------------------------------------------------------------ eyes
  private see(dt: number) {
    const { a, m } = this;
    if (m.phase !== 'live' || a.blind > 0.25) { this.target = null; return; }
    const e = m.eye(a);
    let best: Actor | null = null, bd = 1e9;
    for (const f of m.actors) {
      if (!m.up(f) || f.team === a.team) continue;
      const d = dist(f.b, a.b);
      if (d > 45 || d > bd) continue;
      // (from indoors, somebody well off in the street is a shape behind a window, and the other way round)
      if (d > 9 && f !== this.target && !roomAt(m.s.b.rooms, a.b.x, a.b.y, a.b.z) !== !roomAt(m.s.b.rooms, f.b.x, f.b.y, f.b.z) && m.time % 6 > 0.5) continue;
      const off = Math.abs(wrap(Math.atan2(-(f.b.x - a.b.x), -(f.b.z - a.b.z)) - a.yaw));
      if (off > (f === this.target ? 1.6 : 0.95) && d > 1.6) continue;
      const head = m.eye(f), chest = { x: f.b.x, y: f.b.y + f.b.h * 0.65, z: f.b.z };
      if ((!m.s.sees(e, head) && !m.s.sees(e, chest)) || m.smoked(e, chest)) continue;
      bd = d;
      best = f;
    }
    if (best) {
      if (best !== this.target) {
        // a moment to notice, longer far off and at the edge of the eye, shorter if it was expecting them
        const off = Math.abs(wrap(Math.atan2(-(best.b.x - a.b.x), -(best.b.z - a.b.z)) - a.yaw));
        const ready = this.known && m.time - this.known.t < 4 && dist(this.known.p, best.b) < 4 ? 0.55 : 1;
        this.seenT += dt;
        if (this.seenT < (0.16 + bd * 0.011 + off * 0.22) * ready * (1.5 - m.skill)) return;
        this.target = best;
        this.react = (0.34 + m.rnd() * 0.4) * (1.7 - m.skill) * ready;
        const miss = 0.3 * (1.5 - m.skill);
        this.off = { yaw: (m.rnd() - 0.5) * miss * 2, pitch: (m.rnd() - 0.5) * miss };
        for (const q of m.minds.values()) if (q !== this && q.a.team === a.team && q.a.alive && dist(q.a.b, a.b) < 16) q.told(best.b);
        if (m.rnd() < 0.3) m.emit({ t: 'say', id: a.id, text: contact(m, best.b) });
      }
      this.known = { p: { ...best.b }, t: m.time, id: best.id };
      this.lostT = 0;
    } else {
      this.seenT = Math.max(0, this.seenT - dt);
      if (this.target && ((this.lostT += dt) > 0.9 || !m.up(this.target))) this.target = null;
    }
  }

  // ------------------------------------------------------------------ a fight
  private fight(dt: number): [number, number] {
    const { a, m } = this, f = this.target!, g = m.gun(a), d = dist(f.b, a.b), e = m.eye(a);
    a.job = null;
    // the chest, or the head when it is sure of itself
    const h = f.b.h * (this.nerve * m.skill > 0.6 && d < 12 ? 0.9 : 0.66), lead = 0.09;
    const p = this.lostT > 0 ? this.known!.p : f.b, tx = p.x + (this.lostT > 0 ? 0 : f.b.vx * lead), tz = p.z + (this.lostT > 0 ? 0 : f.b.vz * lead);
    this.look.yaw = Math.atan2(-(tx - e.x), -(tz - e.z)) + this.off.yaw - a.kick.side * 0.8;
    this.look.pitch = Math.atan2(p.y + h - e.y, Math.hypot(tx - e.x, tz - e.z)) + this.off.pitch - a.kick.up * 0.75;
    // the error it starts with is worked off, quicker the better it is; and a little drift never goes
    const k = Math.exp(-dt * (0.7 + m.skill * 1.5)), shake = (1.7 - m.skill) * (1 + Math.min(1.5, Math.hypot(a.b.vx, a.b.vz, f.b.vx, f.b.vz) * 0.35));
    this.off.yaw = this.off.yaw * k + (m.rnd() - 0.5) * 0.03 * shake;
    this.off.pitch = this.off.pitch * k + (m.rnd() - 0.5) * 0.02 * shake;
    a.aim = d > 4 && a.reload <= 0;
    const am = a.ammo[a.held];
    if (!am.mag) {
      if (a.held === 0 && d < 9 && a.ammo[1].mag) { a.held = 1; a.cool = 0.35; a.reload = 0; }
      else m.reload(a);
    }
    this.react -= dt;
    this.restT -= dt;
    const wrong = Math.abs(wrap(this.look.yaw - a.yaw)) + Math.abs(this.look.pitch - a.pitch);
    // (through a wall it saw them go behind, a few rounds after them)
    const go = this.lostT === 0 || (this.lostT > 0.12 && m.rnd() < 0.5);
    if (this.react <= 0 && this.restT <= 0 && go && wrong < 0.03 + 0.35 / Math.max(1, d) && m.fire(a)) {
      if (++this.burst > (g.auto ? (d < 7 ? 9 : 3 + m.rnd() * 3) : 1)) {
        this.burst = 0;
        this.restT = g.auto ? 0.2 + d * 0.016 + m.rnd() * 0.22 : m.rnd() * 0.15 * (1.5 - m.skill);
      }
    }
    if (a.rope) return [0, 0];
    // hurt, or with nothing in the gun: behind something, if there is something
    if ((a.hp < 48 || a.reload > 0.6) && d > 3 && this.nerve < 0.85) {
      if (!this.hide || m.time - this.hide.t > 2.5) this.hide = { n: this.cover(f) ?? m.nav.nearest(a.b)!, t: m.time };
      if (this.hide.n && !this.near(this.hide.n, 0.35)) {
        const l = { ...this.look }, w = this.go(this.hide.n, true);
        a.run = false;
        this.look = l;
        if (w[0] || w[1]) return w;
      } else { a.crouch = true; if (a.reload <= 0 && am.mag < g.mag * 0.6 && this.lostT > 0) m.reload(a); return [0, 0]; }
    }
    // the feet: side to side, back while loading, down on one knee now and then
    if ((this.strafeT -= dt) < 0) { this.strafe = m.rnd() < 0.5 ? -1 : 1; this.strafeT = 0.35 + m.rnd() * 0.8; if (m.rnd() < 0.3) this.strafe = 0; }
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw), back = a.reload > 0 ? 1 : d > 12 ? -0.3 : 0;
    a.crouch = this.strafe === 0 && d > 6;
    const shy = a.hp < 45 && this.nerve < 0.7 ? 1 : back;
    let wx = c * this.strafe + s * shy, wz = -s * this.strafe + c * shy;
    if (!m.s.fits(a.b.x + wx * 0.35, a.b.y, a.b.z + wz * 0.35, a.b.h)) { wx = -wx; wz = -wz; }
    return [wx * 0.8, wz * 0.8];
  }

  /** a spot close by that they cannot see into */
  private cover(f: Actor): Node | null {
    const { a, m } = this, e = m.eye(f);
    let best: Node | null = null, bs = 6;
    for (const n of m.nav.nodes) {
      const d = Math.hypot(n.x - a.b.x, n.z - a.b.z);
      if (d > 5 || Math.abs(n.y - a.b.y) > 0.5 || n.low || m.blocked(n)) continue;
      const s = d + Math.max(0, 3 - Math.hypot(n.x - f.b.x, n.z - f.b.z)) * 2;
      if (s < bs && !m.s.sees(e, { x: n.x, y: n.y + 1, z: n.z })) { bs = s; best = n; }
    }
    return best;
  }

  // ------------------------------------------------------------------ the rover
  /** before they go in: some of them drive theirs through the place, a room at a time */
  private scout(dt: number) {
    const { a, m } = this, v = a.rover;
    if (!v || a.id % 5 > 2) return;
    if (!v.on) { if (v.left > 1 && m.clock < TIME.prep - 0.4 - this.nerve * 2) m.launch(a); a.away = v.on; return; }
    a.away = true;
    let n = this.trail[this.trailI];
    while (n && Math.hypot(n.x - v.b.x, n.z - v.b.z) < 0.2) { n = this.trail[++this.trailI]; this.trailT = 0; }
    if (!n || (this.trailT += dt) > 1.5) {
      this.trailT = this.trailI = 0;
      // (parked once it has them in sight: it goes on watching)
      if (m.found && m.inSite(v.b) && this.trail.length) { this.trail = []; m.roll(a, 0, 0, dt); this.trailT = -99; return; }
      const from = m.nav.nearest(v.b, 1), R = m.s.b.rooms, q = m.rnd() < 0.3 ? R.find((r) => r.name === m.site.rooms[a.id % m.site.rooms.length])! : R[Math.floor(m.rnd() * R.length)], to = m.nav.nearest({ x: (q.x0 + q.x1) / 2, y: q.floor * F1, z: (q.z0 + q.z1) / 2 }, 0.5);
      this.trail = from && to ? m.nav.path(from, to, (p, e) => { const how = p.next.find((k) => k.to === e.i)?.how; return how === 'climb' || how === 'rope' || m.blocked(e) ? 500 : 0; }) : [];
      if (this.trail.length > 90) this.trail = [];
      return m.roll(a, 0, 0, dt);
    }
    const want = Math.atan2(-(n.x - v.b.x), -(n.z - v.b.z)), d = wrap(want - v.yaw);
    v.yaw = wrap(v.yaw + Math.max(-6 * dt, Math.min(6 * dt, d)));
    m.roll(a, Math.abs(d) < 0.7 ? 0.85 : 0.1, 0, dt);
  }
  /** a rover of theirs about the place: a few rounds for it */
  private vermin(dt: number): boolean {
    const { a, m } = this, e = m.eye(a);
    for (const f of m.actors) {
      const v = f.rover;
      if (!v?.on || f.team === a.team || dist(v.b, a.b) > 8) continue;
      const p = { x: v.b.x, y: v.b.y + 0.1, z: v.b.z }, off = Math.abs(wrap(Math.atan2(-(p.x - a.b.x), -(p.z - a.b.z)) - a.yaw));
      if ((off > 1.1 && !this.vermT) || !m.s.sees(e, { x: p.x, y: p.y + 0.1, z: p.z })) continue;
      if ((this.vermT += dt) < 1.1 - m.skill * 0.5) return false;
      this.look = { yaw: Math.atan2(-(p.x - e.x), -(p.z - e.z)) + Math.sin(m.time * 7) * 0.02, pitch: Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z)) + Math.sin(m.time * 5.3) * 0.015 };
      a.aim = true;
      if (Math.abs(wrap(this.look.yaw - a.yaw)) < 0.03 && Math.abs(this.look.pitch - a.pitch) < 0.03 && Math.sin(m.time * 3) > -0.2) m.fire(a);
      return true;
    }
    this.vermT = 0;
    return false;
  }

  /** a friend on the floor near enough to be worth it, and nobody shooting: go and get them up */
  private help(dt: number): [number, number] | null {
    const { a, m } = this;
    if (this.known && m.time - this.known.t < 2.2 && dist(this.known.p, a.b) < 5) return null;
    let f: Actor | null = null, bd = 20;
    for (const q of m.actors) {
      if (q === a || q.team !== a.team || !q.alive || q.down <= 0) continue;
      const d = dist(q.b, a.b);
      // (whoever is nearest goes, and only them)
      if (d < bd && !m.actors.some((o) => o !== a && o.bot && o.team === a.team && m.up(o) && !o.rope && dist(o.b, q.b) < d - 0.01)) { bd = d; f = q; }
    }
    if (!f) return null;
    if (bd < 1.35) { this.face({ x: f.b.x, y: f.b.y - 1, z: f.b.z }); a.crouch = true; const j = m.uses(a); if (j?.what === 'raise' + f.id) { m.work(a, j, dt); return [0, 0]; } }
    const n = m.nav.nearest(f.b, 1);
    return n && !this.near(n, 0.3) ? this.go(n, true) : [Math.sign(f.b.x - a.b.x) * 0.6, Math.sign(f.b.z - a.b.z) * 0.6];
  }
  /** something thrown at where somebody was heard, or at the safe before going in there */
  private toss(dt: number, p: V3 | null, what: 'gad' | 'tool'): boolean {
    const { a, m } = this;
    if (!p) return false;
    const e = m.eye(a), d = Math.hypot(p.x - e.x, p.z - e.z);
    if (d < 3.6 || d > 13 || Math.abs(p.y - a.b.y) > 1.5) return false;
    this.look = { yaw: Math.atan2(-(p.x - e.x), -(p.z - e.z)), pitch: 0.5 * Math.asin(Math.min(1, ((d - 1.6) * 11) / 150)) - 0.14 };
    // (not into a wall in front of its own face)
    const h = m.s.ray(e, Match.dir(this.look.yaw, this.look.pitch + 0.1), 3);
    if (h) return false;
    if (Math.abs(wrap(this.look.yaw - a.yaw)) < 0.08 && Math.abs(this.look.pitch - a.pitch) < 0.08 && m.work(a, what === 'gad' ? m.gadUse(a) : m.toolUse(a), dt)) this.tossT = m.time + 7 + m.rnd() * 9;
    return true;
  }

  // ------------------------------------------------------------------ the plan
  private plan(dt: number): [number, number] {
    const { a, m } = this;
    // once on a rope, up it: there is no thinking again half way
    if (a.rope) { if (this.climb) return this.rappel(...this.climb); m.letGo(a); }
    const c = m.attacks(a) || m.phase === 'live' ? this.help(dt) : null;
    if (c) return c;
    // a puck of its own with somebody standing by it
    const puck = a.gad === 'puck' && m.things.find((t) => t.what === 'puck' && t.id === a.id && !t.v);
    if (puck && m.actors.some((f) => f.team !== a.team && m.up(f) && dist(f.b, puck.p) < 2.2)) m.gadUse(a)?.go();
    if (m.time > this.tossT && this.known && m.time - this.known.t < 3 && a.gads > 0 && ['frag', 'frag2', 'puck'].includes(a.gad) && !(puck) && this.toss(dt, this.known.p, 'gad')) return [0, 0];
    // (in a wave most of them come for whoever is inside; once it has gone on a while, all of them do)
    if (m.mode === 'scrap' || (m.mode === 'hold' && m.drill.on < 0 && !/^(set|raise)/.test(a.job?.what ?? '') && (m.attacks(a) ? a.id % 3 > 0 || m.waveT > 55 || m.left < 4 : m.phase === 'live' && m.waveT > 40 && m.left < 4 && (a.id % 2 > 0 || m.waveT > 75)))) return this.brawl(dt);
    return m.attacks(a) ? this.breakIn(dt) : this.holdOn(dt);
  }

  private hunt: { n: Node; t: number } | null = null;
  /** no plan at all: after whoever was last seen or heard, or a power-up, or somewhere else */
  private brawl(dt: number): [number, number] {
    const { a, m } = this, k = this.known && m.time - this.known.t < 7 ? this.known : null;
    if (k && dist(k.p, a.b) > 2.2) {
      // (whoever it is moves about: go where they were for a moment before thinking again, or two of them only ever dither)
      if (!this.hunt || m.time > this.hunt.t || this.near(this.hunt.n, 0.7)) { const n = m.nav.nearest(k.p, 1.6); this.hunt = n && { n, t: m.time + 2.6 }; }
      if (this.hunt) return this.go(this.hunt.n, dist(k.p, a.b) > 9);
    }
    if (k) this.known = null;
    if (!this.post || this.near(this.post, 0.7) || (this.sweptT += dt) > 14) {
      this.sweptT = 0;
      const q = m.picks.filter((e) => dist(e.p, a.b) < 14).sort((p, e) => dist(p.p, a.b) - dist(e.p, a.b))[0], foes = m.actors.filter((f) => f.team !== a.team && f.alive), f = foes[Math.floor(m.rnd() * foes.length)];
      // (drawn towards where the others are, not told where)
      this.post = q && m.rnd() < 0.6 ? m.nav.nearest(q.p, 1) : f && m.rnd() < 0.65 ? m.nav.nearest({ x: f.b.x + (m.rnd() - 0.5) * 8, y: f.b.y, z: f.b.z + (m.rnd() - 0.5) * 8 }, 1.6) : m.nav.nodes[Math.floor(m.rnd() * m.nav.nodes.length)];
      if (this.post?.low || (this.post && m.blocked(this.post))) this.post = null;
    }
    return this.post ? this.go(this.post, true) : [0, 0];
  }

  private holdOn(dt: number): [number, number] {
    const { a, m } = this;
    if (m.phase === 'prep') {
      // (one after another, not all in the same moment)
      if (!this.planned) { if (m.clock > TIME.prep - 0.12 * (1 + (a.id % 5))) return [0, 0]; this.share(); return [0, 0]; }
      const c = this.chores[0];
      if (c) {
        if (!this.near(c.at, 0.45)) return this.go(c.at, true);
        this.look = { yaw: c.yaw, pitch: c.pitch };
        if (Math.abs(wrap(a.yaw - c.yaw)) > 0.12) return [0, 0];
        a.pitch += (c.pitch - a.pitch) * Math.min(1, dt * 8);
        const j = c.kind === 'board' || c.kind === 'steel' ? m.uses(a) : c.kind === 'gad' ? m.gadUse(a) : m.toolUse(a);
        if (!j || ((c.kind === 'board' || c.kind === 'steel') && !j.what.startsWith(c.kind)) || m.work(a, j, dt)) this.chores.shift();
        return [0, 0];
      }
    }
    if (this.vermin(dt)) return [0, 0];
    // the drill is running: nothing else matters
    if (m.drill.on >= 0) {
      const c = m.safes[m.drill.on], d = Math.hypot(c.x - a.b.x, c.z - a.b.z), hot = this.known && m.time - this.known.t < 1.2 && dist(this.known.p, a.b) < 7 && m.clock > 11;
      const on = m.actors.find((q) => q !== a && q.team === a.team && q.job?.what.startsWith('smash'));
      if (d < 1.3 && Math.abs(c.y - a.b.y) < 0.6 && !on && !hot) { this.face({ x: c.x, y: c.y - 0.8, z: c.z }); a.crouch = true; m.work(a, m.uses(a), dt); return [0, 0]; }
      if (on && d < 5) { if (this.known && m.time - this.known.t < 4) this.face(this.known.p); else this.watch(dt); return [0, 0]; }
      // (not one at a time: at the edge of the rooms until there are two of them, or it will not wait)
      if (m.clock > 24 && !m.inSite(a.b) && d < 9 && m.actors.some((q) => q !== a && q.team === a.team && m.up(q) && dist(q.b, a.b) > 5 && dist(q.b, a.b) < 25)) { a.crouch = this.nerve < 0.5; if (this.known && m.time - this.known.t < 4) this.face(this.known.p); else this.watch(dt); return [0, 0]; }
      return this.go(this.beside(c), true);
    }
    if (person(a.who).tool === 'patch' && m.toolUse(a) && !(this.known && m.time - this.known.t < 5)) { m.work(a, m.toolUse(a), dt); return [0, 0]; }
    // heard or been told of someone near: the bold go and see, the rest watch that way
    const k = this.known && m.time - this.known.t < 6 ? this.known : null;
    if (k && this.nerve > 0.72 && dist(k.p, a.b) < 11 && m.phase === 'live' && m.spent() > 20) return this.go(m.nav.nearest(k.p, 1.2), false);
    this.post ??= this.pickPost();
    if (this.post && !this.near(this.post, 0.4)) return this.go(this.post, m.phase === 'prep');
    a.crouch = this.nerve < 0.55;
    if (k) this.face(k.p);
    else this.watch(dt);
    return [0, 0];
  }

  /** who does what before they come: the ways into the rooms shared out */
  private share() {
    const { a, m } = this;
    this.planned = true;
    const mates = m.actors.filter((q) => q.bot && q.team === a.team), i = mates.indexOf(a), n = mates.length;
    const rooms = m.s.b.rooms.filter((r) => m.site.rooms.includes(r.name));
    const ways = m.s.boards.filter((w) => {
      const o = w.o, u = (o.u0 + o.u1) / 2;
      return rooms.filter((r) => Math.abs(r.floor * 3.2 - o.v0) < 1.2 && (o.ax === 0 ? (Math.abs(o.c - r.x0) < 0.2 || Math.abs(o.c - r.x1) < 0.2) && u > r.z0 && u < r.z1 : (Math.abs(o.c - r.z0) < 0.2 || Math.abs(o.c - r.z1) < 0.2) && u > r.x0 && u < r.x1)).length === 1;
    });
    const stand = (ax: 0 | 2, c: number, u: number, y: number): [Node, number] | null => {
      for (const s of [1, -1]) {
        const p = ax === 0 ? { x: c + s * 0.8, y, z: u } : { x: u, y, z: c + s * 0.8 }, q = m.nav.nearest(p, 0.5);
        if (q && m.inSite(q) && Math.hypot(q.x - p.x, q.z - p.z) < 0.6) return [q, Math.atan2(-(ax === 0 ? c - q.x : u - q.x), -(ax === 0 ? u - q.z : c - q.z))];
      }
      return null;
    };
    ways.forEach((w, k) => {
      // (one door is left open: they have to get out too)
      if (k % n !== i || (k === ways.length - 1 && ways.length > 3)) return;
      const o = w.o, s = stand(o.ax, o.c, (o.u0 + o.u1) / 2, o.window ? o.v0 - 0.9 : o.v0);
      const trap = !o.window && k % 2 && ['snag', 'trap'].includes(person(a.who).tool);
      if (s) this.chores.push({ kind: trap ? 'tool' : 'board', at: s[0], yaw: s[1], pitch: 0 });
      // (wire just inside a door that is not boarded, or will not stay so)
      if (s && a.gad === 'barb' && !o.window && a.gads > this.chores.filter((c) => c.kind === 'gad').length) { const n = m.nav.nearest({ x: s[0].x + Math.sin(s[1]) * 0.9, y: s[0].y, z: s[0].z + Math.cos(s[1]) * 0.9 }, 0.5); if (n) this.chores.push({ kind: 'gad', at: n, yaw: s[1], pitch: 0 }); }
    });
    if (person(a.who).tool === 'jam' || person(a.who).tool === 'cover') for (const c of m.safes) {
      const n = m.nav.nearest({ x: c.x + (m.rnd() - 0.5) * 2.4, y: c.y, z: c.z + (m.rnd() - 0.5) * 2.4 }, 0.5);
      if (n && !m.blocked(n)) this.chores.push({ kind: 'tool', at: n, yaw: Math.floor(m.rnd() * 4) * 1.571, pitch: 0 });
    }
    if (a.steel) {
      const spots: typeof this.chores = [];
      // round the rooms' inside walls, the stretches nearest a safe first, and no two sheets in one place
      for (const w of m.s.b.panels.all) {
        if (w.kind !== 'soft' || Math.abs(w.v0 - m.safes[0].y) > 0.3) continue;
        for (let u = w.u0 + 0.8; u < w.u1 - 0.6; u += 1.3) {
          if (!w.clear(u - 0.5, u + 0.5, w.v0 + 0.3, w.v0 + 1.7)) { const s = stand(w.ax as 0 | 2, w.c, u, w.v0); if (s && m.inSite(s[0]) && !m.blocked(s[0])) spots.push({ kind: 'steel', at: s[0], yaw: s[1], pitch: -0.1 }); }
        }
      }
      const far = (n: Node) => Math.min(...m.safes.map((c) => dist(c, n)));
      spots.sort((p, q) => far(p.at) - far(q.at));
      for (let k = 0; k < a.steel && spots.length; k++) { const c = spots[(i + k * n) % spots.length]; if (!this.chores.includes(c)) this.chores.push(c); }
    }
  }

  /** somewhere in the rooms that sees a way in from the side, not from in front of it; or, for a bold one, out on the way */
  private pickPost(): Node | null {
    const { a, m } = this;
    const roam = this.nerve > 0.8, mates = [...m.minds.values()].filter((q) => q !== this && q.a.team === a.team && q.post);
    const pool = m.nav.nodes.filter((n) => !n.low && (roam ? !!roomAt(m.s.b.rooms, n.x, n.y, n.z) && !m.inSite(n) && Math.abs(n.y - m.safes[0].y) < 0.4 : m.inSite(n)) && !m.blocked(n));
    let best: Node | null = null, bs = -1e9;
    for (let k = 0; k < 34 && pool.length; k++) {
      const n = pool[Math.floor(m.rnd() * pool.length)], e = { x: n.x, y: n.y + 1.35, z: n.z };
      let s = m.rnd() * 1.5;
      for (const c of m.safes) if (m.s.sees(e, { x: c.x, y: c.y + 1, z: c.z })) s += 1.5;
      for (const w of m.s.boards) {
        const o = w.o, p = { x: o.ax === 0 ? o.c : (o.u0 + o.u1) / 2, y: o.v0 + 1.2, z: o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c }, d = Math.hypot(p.x - n.x, p.z - n.z);
        if (Math.abs(o.v0 - n.y) > 1.2 || d > 10) continue;
        const slant = Math.abs(o.ax === 0 ? p.z - n.z : p.x - n.x) / Math.max(0.5, d);
        s += d < 1.4 ? -2 : slant > 0.45 && slant < 0.95 ? 0.6 : 0;
      }
      for (const [x, z] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) if (!m.s.fits(n.x + x, n.y, n.z + z, 0.9)) s += 0.35;
      for (const q of mates) if (Math.hypot(q.post!.x - n.x, q.post!.z - n.z) < 2.4 && Math.abs(q.post!.y - n.y) < 1) s -= 2.5;
      if (s > bs) { bs = s; best = n; }
    }
    return best;
  }

  private breakIn(dt: number): [number, number] {
    const { a, m } = this;
    const mates = m.actors.filter((q) => q !== a && q.team === a.team && m.up(q)), left = m.actors.filter((q) => q.team !== a.team && m.up(q)).length, spent = m.spent();
    const quiet = (secs: number, r: number) => !(this.known && m.time - this.known.t < secs && dist(this.known.p, a.b) < r);
    if ((this.waitT -= dt) > 0) { this.watch(dt); return [0, 0]; }
    // it is running: in the rooms round it, looking at the ways in
    if (m.drill.on >= 0) {
      const c = m.safes[m.drill.on];
      if (this.known && m.time - this.known.t < 5) this.face(this.known.p);
      if (!m.inSite(a.b) && dist(c, a.b) > 5) return this.go(this.beside(c), true);
      this.post ??= this.pickPost();
      if (this.post && !this.near(this.post, 0.4)) return this.go(this.post, false);
      a.crouch = this.nerve < 0.6;
      if (!(this.known && m.time - this.known.t < 5)) this.watch(dt);
      return [0, 0];
    }
    // which safe: the one they settled on, though one of them keeps the other room busy
    const main = m.safes[m.focus], close0 = m.safes.find((q) => dist(q, a.b) < 4.5 && m.inSite(a.b)), c = close0 ?? (a.id % 5 === 4 && mates.length > 2 && spent < 90 ? m.safes[1 - m.focus] : main);
    const by = Math.hypot(c.x - a.b.x, c.z - a.b.z), there = by < 1.25 && Math.abs(c.y - a.b.y) < 0.6, setting = mates.find((q) => q.job?.what.startsWith('set'));
    // the drill, once nobody is shooting at them; with a friend covering, even then
    if (there && !setting && (quiet(0.5, 5) || a.job)) {
      this.face({ x: c.x, y: c.y - 0.8, z: c.z });
      const j = m.uses(a);
      if (j?.what.startsWith('set')) { m.work(a, j, dt); a.crouch = true; return [0, 0]; }
    }
    if (setting && dist(setting.b, a.b) < 7) {
      const k = this.known && m.time - this.known.t < 4 ? this.known : null;
      if (k) this.face(k.p); else this.watch(dt);
      a.crouch = this.nerve < 0.5;
      return dist(setting.b, a.b) > 4 ? this.go(m.nav.nearest(setting.b, 1), false) : [0, 0];
    }
    const k = this.known && m.time - this.known.t < 4 ? this.known : null, close = dist(c, a.b) < 4;
    // after somebody they have heard: only the bold, and not when the case is right there
    if (k && !close && dist(k.p, a.b) < 7 && this.nerve > 0.45) {
      if (dist(k.p, a.b) > 2) return this.go(m.nav.nearest(k.p, 1.4), false);
      this.known = null;
    }
    const inside = !!roomAt(m.s.b.rooms, a.b.x, a.b.y, a.b.z);
    // a charge of theirs is about to go: back from it, then in through the smoke of it
    const lit = m.things.find((t) => (['charge', 'pop', 'lance'].includes(t.what) || (t.what === 'frag' && t.t > 0.4)) && dist(t.p, a.b) < 3.2);
    if (lit) {
      this.clearT = m.time + 0.5;
      this.face(lit.p);
      const l = Math.hypot(a.b.x - lit.p.x, a.b.z - lit.p.z) || 1;
      return [(a.b.x - lit.p.x) / l, (a.b.z - lit.p.z) / l];
    }
    if (m.time < this.clearT) return [0, 0];
    // the first of it is spent getting round the place, not running into it
    const early = inside && !m.inSite(a.b) && by < 11 && left > 1 && spent < 30 + this.nerve * 26;
    // a couple of rooms looked into on the way, and not all at once
    if (!this.planned) { this.planned = true; this.sweep = this.pickSweep(); }
    const room = this.sweep[0], driller = (spent > 34 && !mates.some((q) => q.bot && !q.rope && dist(q.b, main) < dist(a.b, main) - 0.01)) || !!close0;
    if (driller && quiet(1.2, 5)) return this.go(this.beside(c), !inside);
    if (room && spent < 80 && !m.inSite(a.b)) {
      if (this.near(room, 0.6) || this.sweptT > 24) { if ((this.sweptT += dt) > 2.5) { this.sweep.shift(); this.sweptT = 0; } this.watch(dt); return [0, 0]; }
      return this.go(room, !inside);
    }
    if ((person(a.who).tool === 'cutter' || person(a.who).tool === 'lance') && a.tool > 0 && inside) {
      if (!this.cutTried) { this.cutTried = true; this.cut = this.pickCut(); }
      const q = this.cut;
      if (q) {
        if (!this.near(q.at, 0.45)) return this.go(q.at, false);
        this.look = { yaw: q.yaw, pitch: q.pitch };
        if (Math.abs(wrap(a.yaw - q.yaw)) < 0.1 && Math.abs(a.pitch - q.pitch) < 0.1) { const j = m.toolUse(a); if (!j || m.work(a, j, dt)) this.cut = null; }
        return [0, 0];
      }
    }
    // not in alone: at the edge of the rooms, wait a little for whoever is coming, or for the charge
    if (a.gad === 'stun' && a.gads > 0 && m.time > this.tossT && inside && !m.inSite(a.b) && by < 10 && this.toss(dt, c, 'gad')) return [0, 0];
    if (early && !room) { this.watch(dt); a.crouch = this.nerve < 0.5; return [0, 0]; }
    if (inside && !m.inSite(a.b) && m.clock > 55 && left > 1 && dist(c, a.b) < 10 && this.nerve < 0.92) {
      const near = mates.filter((q) => dist(q.b, a.b) < 7.5).length;
      if (near < Math.min(2, mates.length) && (this.holdT += dt) < 22) { this.watch(dt); a.crouch = this.nerve < 0.4; return [0, 0]; }
    }
    // smoke over the last of the way
    if (person(a.who).tool === 'gas' && a.tool > 0 && inside && by < 9 && m.s.sees(m.eye(a), { x: c.x, y: c.y + 1, z: c.z }) && !m.things.some((t) => t.what === 'gas') && this.toss(dt, c, 'tool')) return [0, 0];
    if (person(a.who).tool === 'eye' && a.tool > 0 && inside && !m.inSite(a.b) && dist(c, a.b) < 9 && m.rnd() < dt * 0.8) { const j = m.toolUse(a); if (j) j.go(); }
    return this.go(this.beside(c), !inside);
  }

  private holdT = 0;
  private by: { c: V3; n: Node | null; t: number } | null = null;
  /** a square next to a safe, on this side of it if it can be */
  private beside(c: V3): Node | null {
    const { a, m } = this;
    // (thought about again now and then, not every moment)
    if (this.by && this.by.c === c && m.time < this.by.t) return this.by.n;
    let best: Node | null = null, bs = 1e9;
    for (const n of m.nav.nodes) {
      const d = Math.hypot(n.x - c.x, n.z - c.z);
      if (d > 1.2 || Math.abs(n.y - c.y) > 0.4 || n.low || m.blocked(n)) continue;
      const s = Math.hypot(n.x - a.b.x, n.z - a.b.z) * 0.2 + ((a.id * 7 + n.i * 3) % 5) * 0.1;
      if (s < bs) { bs = s; best = n; }
    }
    best ??= m.nav.nearest(c, 0.6);
    this.by = { c, n: best, t: m.time + 1.2 };
    return best;
  }
  private pickSweep(): Node[] {
    const { a, m } = this, f = m.safes[0].y > 2 ? 1 : 0, out: Node[] = [];
    // (one of their own floor's rooms, mostly; now and then the other floor, to come through the ceiling or up through it)
    const pool = m.s.b.rooms.filter((r) => !m.site.rooms.includes(r.name) && (r.floor === f || m.rnd() < 0.3)).map((r) => ({ r, k: m.rnd() })).sort((p, q) => p.k - q.k);
    for (const { r } of pool.slice(0, this.nerve > 0.8 ? 1 : 2)) { const n = m.nav.nearest({ x: (r.x0 + r.x1) / 2 + (m.rnd() - 0.5) * 2, y: r.floor * F1, z: (r.z0 + r.z1) / 2 + (m.rnd() - 0.5) * 2 }, 0.5); if (n && !n.low) out.push(n); }
    return out.sort((p, q) => dist(p, a.b) - dist(q, a.b));
  }
  /** an inside wall of the rooms, or the floor over them, with somewhere to stand on this side of it */
  private pickCut() {
    const { a, m } = this;
    let best: typeof this.cut = null, bs = 1e9;
    const b = m.s.b, stands = m.nav.nodes.filter((n) => !n.low && n.x > 0 && n.x < b.W && n.z > 0 && n.z < b.D && !!roomAt(b.rooms, n.x, n.y, n.z) && !m.inSite(n));
    for (const w of b.panels.all) {
      if (w.kind === 'hard') continue;
      for (const n of stands) {
        if (w.ax !== 1 && Math.abs((w.ax === 0 ? n.x : n.z) - w.c) > 1) continue;
        if (w.ax === 1) {
          if (Math.abs(w.c + w.t / 2 - n.y) > 0.1 || n.x < w.u0 || n.x > w.u1 || !m.inSite({ x: n.x, y: n.y - 3.2, z: n.z })) continue;
          const s = dist(n, a.b) + 5 + m.rnd() * 6;
          if (s < bs) { bs = s; best = { at: n, yaw: a.yaw, pitch: -1.05, floor: true }; }
          continue;
        }
        const q = w.local(n);
        if (Math.abs(q.w) < 0.4 || Math.abs(q.w) > 1 || q.v < w.v0 - 0.1 || q.v > w.v0 + 0.1 || q.u < w.u0 + 1 || q.u > w.u1 - 1) continue;
        const far = w.point(q.u, w.v0 + 0.1, -Math.sign(q.w) * 0.9);
        if (!m.inSite(far) || !m.s.fits(far.x, far.y, far.z, 1.2) || w.clear(q.u - 0.4, q.u + 0.4, w.v0 + 0.5, w.v0 + 1.5)) continue;
        const s = dist(n, a.b) + m.rnd() * 6;
        if (s < bs) { bs = s; const p = w.point(q.u, 0, 0); best = { at: n, yaw: Math.atan2(-(p.x - n.x), -(p.z - n.z)), pitch: 0, floor: false }; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ getting there
  private near(n: Node, r: number) { return Math.hypot(n.x - this.a.b.x, n.z - this.a.b.z) < r && Math.abs(n.y - this.a.b.y) < 0.6; }

  /** boards across a step: slower than round them, but not by much for someone with the means */
  private toll(p: Node, q: Node) {
    if (this.m.blocked(q)) return 400;
    // (a rope: only for those breaking in, and one of them in two has a head for it)
    if (q.y - p.y > 2) return this.m.attacks(this.a) && this.m.phase === 'live' ? (this.a.id % 2 ? 0 : 14) : 900;
    const w = this.across(p, q);
    if (!w) return 0;
    return this.m.attacks(this.a) ? (person(this.a.who).tool === 'ram' ? 2 : 5) : 30;
  }
  private across(p: V3, q: V3) {
    for (const w of this.m.s.boards) {
      if (!w.up) continue;
      const o = w.o, a = (o.ax === 0 ? p.x : p.z) - o.c, b = (o.ax === 0 ? q.x : q.z) - o.c, u = o.ax === 0 ? (p.z + q.z) / 2 : (p.x + q.x) / 2;
      if (a * b <= 0 && Math.abs(a - b) > 0.01 && u > o.u0 - 0.1 && u < o.u1 + 0.1 && Math.abs(o.v0 - p.y) < 1.2) return w;
    }
    return null;
  }

  private go(to: Node | null, hurry: boolean): [number, number] {
    const { a, m } = this;
    if (!to) return [0, 0];
    if (to !== this.goal && (!this.goal || dist(to, this.goal) > 1 || !this.path.length) || (!this.path.length && (this.thinkT -= 1 / 60) < 0)) {
      this.goal = to;
      this.thinkT = 0.5;
      const from = m.nav.nearest(a.b, 1.2);
      // (each their own way: a street full of people does not go through one door)
      const taste = a.id * 7919;
      // boards never stop the walking map: it is laid with none up, and each pair of boards costs something to cross
      this.path = from ? m.nav.path(from, to, (p, q) => this.toll(p, q) + (((p.i * 31 + taste) % 13) / 13) * 0.35) : [];
      this.pi = 1;
    }
    let n = this.path[this.pi];
    while (n && Math.hypot(n.x - a.b.x, n.z - a.b.z) < 0.26) n = this.path[++this.pi];
    if (!n) { this.path = []; return [0, 0]; }
    // not where the way there goes any more: fell, or was pushed
    if (!a.rope && Math.hypot(n.x - a.b.x, n.z - a.b.z) > 3.2) { this.path = []; return [0, 0]; }
    const prev = this.path[this.pi - 1] ?? n, w = this.across(a.b, n) ?? this.across(prev, n);
    if (w) return this.force(w);
    const e = prev.next.find((q) => q.to === n!.i);
    if (e?.how === 'rope') { this.climb = [prev, n]; return this.rappel(prev, n); }
    if (e?.how === 'climb') {
      const v = m.s.vault(a.b, Math.sign(Math.round(n.x - prev.x)), Math.sign(Math.round(n.z - prev.z)));
      if (v) { Object.assign(a.b, { x: v.x, y: v.y, z: v.z, vx: 0, vz: 0 }); a.crouch = true; a.stagger = 0.5; m.noise(a.b, 16, a.id); this.glass(v); this.pi++; return [0, 0]; }
    }
    a.crouch = n.low || e?.cost === 0.9;
    const dx = n.x - a.b.x, dz = n.z - a.b.z, far = this.path[Math.min(this.path.length - 1, this.pi + 5)];
    a.run = hurry && this.path.length - this.pi > 3 && !(this.known && m.time - this.known.t < 3);
    const k = this.known && m.time - this.known.t < 3 && !a.run ? this.known.p : null;
    if (k && dist(k, a.b) < 12) this.face(k);
    else { this.look.yaw = Math.atan2(-(far.x - a.b.x), -(far.z - a.b.z)); this.look.pitch = Math.max(-0.5, Math.min(0.5, Math.atan2(far.y - a.b.y, 2.5))); }
    // walking up on somewhere people may be: the gun up
    a.aim = !a.run && !!k;
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }

  private glass(p: V3) { const w = this.m.s.boards.find((q) => q.o.window && Math.hypot((q.o.ax === 0 ? q.o.c : (q.o.u0 + q.o.u1) / 2) - p.x, (q.o.ax === 0 ? (q.o.u0 + q.o.u1) / 2 : q.o.c) - p.z) < 1.5 && Math.abs(q.o.v0 - 0.9 - p.y) < 0.8); if (w) this.m.emit({ t: 'glass', id: w.o.id }); }
  /** up the outside on a rope, and in at the window */
  private rappel(from: Node, to: Node): [number, number] {
    const { a, m } = this, dt = 1 / 60;
    a.aim = false;
    if (!a.rope) {
      const d = Math.hypot(from.x - a.b.x, from.z - a.b.z);
      if (d > 0.35) return [(from.x - a.b.x) / d, (from.z - a.b.z) / d];
      this.look = { yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), pitch: 0.3 };
      if (Math.abs(wrap(this.look.yaw - a.yaw)) > 0.2) return [0, 0];
      const j = m.uses(a);
      if (j?.what === 'rope') m.work(a, j, dt); else if (j) { m.hook(a); }
      if (!a.rope && (this.ropeT += dt) > 3) { this.ropeT = 0; this.path = []; this.goal = this.climb = a.job = null; }
      return [0, 0];
    }
    this.ropeT += dt;
    const r = a.rope, u = r.ax === 0 ? to.z - a.b.z : to.x - a.b.x, y = F1 + 0.25 - a.b.y;
    if (Math.abs(u) > 0.08 || Math.abs(y) > 0.08) { m.swing(a, Math.max(-1, Math.min(1, y * 6)), Math.max(-1, Math.min(1, u * 6)), dt); this.look = { yaw: Math.atan2(-(to.x - a.b.x), -(to.z - a.b.z)), pitch: 0.1 }; }
    const q = m.swingIn(a);
    if (this.ropeT > 16 || (!q && Math.abs(y) < 0.1 && Math.abs(u) < 0.1)) { m.letGo(a); this.ropeT = 0; this.path = []; return [0, 0]; }
    if (!q || Math.abs(y) > 0.3) return [0, 0];
    this.look = { yaw: Math.atan2(-(to.x - a.b.x), -(to.z - a.b.z)), pitch: 0 };
    if (q.w.up) {
      let k = 0;
      while (k < 7 && !(q.w.up >> k & 1)) k++;
      const o = q.w.o, e = m.eye(a);
      this.look.pitch = Math.atan2(o.v0 + ((k + 0.5) * (o.v1 - o.v0)) / 7 - e.y, 0.55);
      if (Math.abs(this.look.pitch - a.pitch) < 0.09) { if (m.gun(a).auto) m.fire(a); else m.knife(a); }
      return [0, 0];
    }
    if (q.v) { m.letGo(a); Object.assign(a.b, q.v, { vx: 0, vy: 0, vz: 0, h: 1.2, grounded: true }); a.stagger = 0.5; m.noise(a.b, 18, a.id); this.glass(q.v); this.ropeT = 0; this.climb = null; this.path = []; }
    return [0, 0];
  }

  /** through a boarded way: the ram, a charge, or enough rounds */
  private force(w: Match['s']['boards'][number]): [number, number] {
    const { a, m } = this, o = w.o, u = (o.u0 + o.u1) / 2, x = o.ax === 0 ? o.c : u, z = o.ax === 0 ? u : o.c, d = Math.hypot(x - a.b.x, z - a.b.z);
    const charge = m.things.find((t) => (t.what === 'charge' || t.what === 'pop') && dist(t.p, { x, y: o.v0 + 1, z }) < 1.2);
    if (charge) {
      // stand clear of it, to one side
      const s = Math.sign((o.ax === 0 ? a.b.x : a.b.z) - o.c) || 1, tx = o.ax === 0 ? o.c + s * 1.1 : u + 1.9, tz = o.ax === 0 ? u + 1.9 : o.c + s * 1.1;
      this.look.yaw = Math.atan2(-(x - a.b.x), -(z - a.b.z));
      const l = Math.hypot(tx - a.b.x, tz - a.b.z);
      return l > 0.3 ? [(tx - a.b.x) / l, (tz - a.b.z) / l] : [0, 0];
    }
    this.look = { yaw: Math.atan2(-(x - a.b.x), -(z - a.b.z)), pitch: 0 };
    if (!m.attacks(a)) { if (d < 1.1) { m.work(a, m.uses(a), 1 / 60); return [0, 0]; } return [(x - a.b.x) / d, (z - a.b.z) / d]; }
    const t = person(a.who).tool;
    if ((t === 'ram' || (t === 'cutter' && a.tool > 1)) && a.tool > 0) {
      if (d > 1.15) return [(x - a.b.x) / d, (z - a.b.z) / d];
      if (Math.abs(wrap(this.look.yaw - a.yaw)) < 0.15) m.work(a, m.toolUse(a), 1 / 60);
      return [0, 0];
    }
    if (a.gad === 'pop' && a.gads > 0) {
      if (d > 1.15) return [(x - a.b.x) / d, (z - a.b.z) / d];
      if (Math.abs(wrap(this.look.yaw - a.yaw)) < 0.15) m.work(a, m.gadUse(a), 1 / 60);
      return [0, 0];
    }
    if (d > 1.7) return [(x - a.b.x) / d, (z - a.b.z) / d];
    // shoot the planks out from the bottom, all but the top one
    let k = 0;
    while (k < 7 && !(w.up >> k & 1)) k++;
    const y = o.v0 + ((k + 0.5) * (o.v1 - o.v0)) / 7, e = m.eye(a);
    this.look.pitch = Math.atan2(y - e.y, d);
    if (Math.abs(wrap(this.look.yaw - a.yaw)) < 0.05 && Math.abs(this.look.pitch - a.pitch) < 0.04) m.fire(a);
    return [0, 0];
  }

  // ------------------------------------------------------------------ the head
  private face(p: V3) {
    const e = this.m.eye(this.a);
    this.look.yaw = Math.atan2(-(p.x - e.x), -(p.z - e.z));
    this.look.pitch = Math.max(-0.7, Math.min(0.7, Math.atan2(p.y + 1.2 - e.y, Math.hypot(p.x - e.x, p.z - e.z))));
  }
  /** nothing doing: one way in after another */
  private watch(dt: number) {
    const { a, m } = this;
    if ((this.lookT -= dt) > 0) return;
    this.lookT = 1.6 + m.rnd() * 3;
    const e = m.eye(a), ways = m.s.boards.map((w) => ({ x: w.o.ax === 0 ? w.o.c : (w.o.u0 + w.o.u1) / 2, y: w.o.v0, z: w.o.ax === 0 ? (w.o.u0 + w.o.u1) / 2 : w.o.c })).filter((p) => Math.abs(p.y - a.b.y) < 1.2 && dist(p, a.b) < 11 && m.s.sees(e, { x: p.x + (e.x - p.x) * 0.12, y: p.y + 1.2, z: p.z + (e.z - p.z) * 0.12 }));
    if (ways.length) this.face(ways[Math.floor(m.rnd() * ways.length)]);
    else this.look = { yaw: a.yaw + (m.rnd() - 0.5) * 2, pitch: 0 };
  }
  private idle() { this.look.pitch = 0; }

  /** the gun comes round like something with weight: quick across, slowing on to it */
  private turn(dt: number) {
    const { a, m } = this, w = this.target ? 13 + m.skill * 7 : 8;
    for (const k of ['yaw', 'pitch'] as const) {
      const d = k === 'yaw' ? wrap(this.look.yaw - a.yaw) : this.look.pitch - a.pitch;
      this.spin[k] += (d * w * w - 2 * w * 0.92 * this.spin[k]) * dt;
      this.spin[k] = Math.max(-9, Math.min(9, this.spin[k]));
      a[k] += this.spin[k] * dt;
    }
    a.yaw = wrap(a.yaw);
    a.pitch = Math.max(-1.4, Math.min(1.4, a.pitch));
  }
}

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function contact(m: Match, p: V3) {
  const r = roomAt(m.s.b.rooms, p.x, p.y, p.z);
  return r ? `${r.label}, one!` : 'Outside, one!';
}
const spent0 = (m: Match) => m.spent();
