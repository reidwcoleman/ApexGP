import { person } from './arms.ts';
import { roomAt } from './building.ts';
import { dist, Match, type Actor } from './match.ts';
import type { Node } from './nav.ts';
import type { V3 } from './panels.ts';

/**
 * A computer player. It knows only what it has seen, heard or been told. It looks where trouble would come from, takes a
 * moment to notice someone and another to bring the gun round, misses the way people miss, and between fights does its
 * share of the plan: boards and corners for those holding, a way in, a case and a way out for those breaking in.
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
  private chores: { kind: 'board' | 'sheet' | 'snag'; at: Node; yaw: number; pitch: number }[] = [];
  private planned = false;
  private waitT = 0;
  /** a wall of the rooms to put a charge on: where to stand for it, and which way to face */
  private cut: { at: Node; yaw: number; pitch: number; floor: boolean } | null = null;
  private cutTried = false;
  private clearT = 0;
  /** 0 careful, 1 bold */
  private readonly nerve: number;

  constructor(m: Match, a: Actor) {
    this.m = m;
    this.a = a;
    this.nerve = m.rnd();
  }

  reset() {
    this.known = this.target = this.goal = this.post = null;
    this.path = [];
    this.pi = 0;
    this.chores = [];
    this.planned = this.cutTried = false;
    this.cut = null;
    this.clearT = 0;
    this.thinkT = this.lookT = this.restT = this.stuck = this.seenT = this.holdT = 0;
    this.look = { yaw: this.a.yaw, pitch: 0 };
    this.waitT = this.m.rnd() * 9;
  }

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
    m.walk(a, wx, wz, dt);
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
    if (m.phase !== 'live') { this.target = null; return; }
    const e = m.eye(a);
    let best: Actor | null = null, bd = 1e9;
    for (const f of m.actors) {
      if (!f.alive || f.team === a.team) continue;
      const d = dist(f.b, a.b);
      if (d > 45 || d > bd) continue;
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
        if (this.seenT < (0.1 + bd * 0.007 + off * 0.16) * ready * (1.5 - m.skill)) return;
        this.target = best;
        this.react = (0.26 + m.rnd() * 0.3) * (1.7 - m.skill) * ready;
        const miss = 0.24 * (1.5 - m.skill);
        this.off = { yaw: (m.rnd() - 0.5) * miss * 2, pitch: (m.rnd() - 0.5) * miss };
        for (const q of m.minds.values()) if (q !== this && q.a.team === a.team && q.a.alive && dist(q.a.b, a.b) < 16) q.told(best.b);
        if (m.rnd() < 0.3) m.emit({ t: 'say', id: a.id, text: contact(m, best.b) });
      }
      this.known = { p: { ...best.b }, t: m.time, id: best.id };
      this.lostT = 0;
    } else {
      this.seenT = Math.max(0, this.seenT - dt);
      if (this.target && ((this.lostT += dt) > 0.9 || !this.target.alive)) this.target = null;
    }
  }

  // ------------------------------------------------------------------ a fight
  private fight(dt: number): [number, number] {
    const { a, m } = this, f = this.target!, g = m.gun(a), d = dist(f.b, a.b), e = m.eye(a);
    if (a.has >= 0) m.drop(a);
    a.job = null;
    // the chest, or the head when it is sure of itself
    const h = f.b.h * (this.nerve * m.skill > 0.45 && d < 16 ? 0.9 : 0.68), lead = 0.09;
    const p = this.lostT > 0 ? this.known!.p : f.b, tx = p.x + (this.lostT > 0 ? 0 : f.b.vx * lead), tz = p.z + (this.lostT > 0 ? 0 : f.b.vz * lead);
    this.look.yaw = Math.atan2(-(tx - e.x), -(tz - e.z)) + this.off.yaw - a.kick.side * 0.8;
    this.look.pitch = Math.atan2(p.y + h - e.y, Math.hypot(tx - e.x, tz - e.z)) + this.off.pitch - a.kick.up * 0.75;
    // the error it starts with is worked off, quicker the better it is; and a little drift never goes
    const k = Math.exp(-dt * (0.9 + m.skill * 1.8)), shake = (1.45 - m.skill) * (1 + Math.min(1.5, Math.hypot(a.b.vx, a.b.vz, f.b.vx, f.b.vz) * 0.35));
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
        this.restT = g.auto ? 0.12 + d * 0.012 + m.rnd() * 0.12 : m.rnd() * 0.15 * (1.5 - m.skill);
      }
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

  // ------------------------------------------------------------------ the plan
  private plan(dt: number): [number, number] {
    const { a, m } = this;
    if (m.attacks(a)) return this.breakIn(dt);
    return this.holdOn(dt);
  }

  private holdOn(dt: number): [number, number] {
    const { a, m } = this;
    if (m.phase === 'prep') {
      if (!this.planned) this.share();
      const c = this.chores[0];
      if (c) {
        if (!this.near(c.at, 0.45)) return this.go(c.at, true);
        this.look = { yaw: c.yaw, pitch: c.pitch };
        if (Math.abs(wrap(a.yaw - c.yaw)) > 0.12) return [0, 0];
        const j = c.kind === 'board' ? m.uses(a) : m.toolUse(a);
        if (!j || (c.kind === 'board' && !j.what.startsWith('board')) || m.work(a, j, dt)) this.chores.shift();
        return [0, 0];
      }
    }
    // a case on the move: everyone after it
    const gone = m.cases.find((c) => c.by >= 0);
    if (gone) {
      const o = m.minds.get(gone.by)?.goal;
      // half of them after it, half to the door it is making for
      if (o && a.id % 2 && dist(o, a.b) > 1.5 && dist(o, a.b) < dist(o, gone) + 6) return this.go(o, true);
      if (dist(gone, a.b) < 2) { this.face(gone); return [0, 0]; }
      return this.go(m.nav.nearest(gone, 2), true);
    }
    if (person(a.who).tool === 'patch' && m.toolUse(a) && !(this.known && m.time - this.known.t < 5)) { m.work(a, m.toolUse(a), dt); return [0, 0]; }
    // heard or been told of someone near: the bold go and see, the rest watch that way
    const k = this.known && m.time - this.known.t < 6 ? this.known : null;
    if (k && this.nerve > 0.72 && dist(k.p, a.b) < 11 && m.phase === 'live') return this.go(m.nav.nearest(k.p, 1.2), false);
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
      if (s) this.chores.push({ kind: person(a.who).tool === 'snag' && !o.window && k % 2 ? 'snag' : 'board', at: s[0], yaw: s[1], pitch: 0 });
    });
    if (person(a.who).tool === 'sheet') {
      const walls = m.s.b.panels.all.filter((p) => p.kind === 'soft');
      for (const c of m.cases) for (const w of walls.filter((p) => Math.abs(p.v0 - c.y) < 0.3)) {
        const q = w.local(c);
        if (Math.abs(q.w) > 5 || q.u < w.u0 || q.u > w.u1) continue;
        const u = Math.round(q.u * 2) / 2, s = stand(w.ax as 0 | 2, w.c, u, w.v0);
        if (s && this.chores.length < 5) this.chores.push({ kind: 'sheet', at: s[0], yaw: s[1], pitch: -0.1 });
      }
    }
  }

  /** somewhere in the rooms that sees a way in from the side, not from in front of it; or, for a bold one, out on the way */
  private pickPost(): Node | null {
    const { a, m } = this;
    const roam = this.nerve > 0.8, mates = [...m.minds.values()].filter((q) => q !== this && q.a.team === a.team && q.post);
    const pool = m.nav.nodes.filter((n) => !n.low && (roam ? !!roomAt(m.s.b.rooms, n.x, n.y, n.z) && !m.inSite(n) && Math.abs(n.y - m.cases[0].y) < 0.4 : m.inSite(n)));
    let best: Node | null = null, bs = -1e9;
    for (let k = 0; k < 34 && pool.length; k++) {
      const n = pool[Math.floor(m.rnd() * pool.length)], e = { x: n.x, y: n.y + 1.35, z: n.z };
      let s = m.rnd() * 1.5;
      for (const c of m.cases) if (m.s.sees(e, { x: c.x, y: c.y + 0.6, z: c.z })) s += 1.5;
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
    if (a.has >= 0) {
      // out by the shortest way there is
      const goal = this.goal && this.path.length && this.goal.x + this.goal.z ? this.goal : this.wayOut();
      return this.go(goal, true);
    }
    const mates = m.actors.filter((q) => q !== a && q.team === a.team && q.alive), left = m.actors.filter((q) => q.team !== a.team && q.alive).length;
    // which case: the one they settled on, but one of them (more, with the numbers) keeps the other rooms busy
    const free = m.cases.filter((q) => q.by < 0 && !q.out), other = m.cases[1 - m.focus], main = m.cases[m.focus];
    const c = !free.length ? main : a.id % 5 === 4 && free.includes(other) && mates.length > 1 ? other : free.includes(main) ? main : free[0];
    const quiet = (secs: number, r: number) => !(this.known && m.time - this.known.t < secs && dist(this.known.p, a.b) < r);
    const near = free.find((q) => Math.hypot(q.x - a.b.x, q.z - a.b.z) < 1.1 && Math.abs(q.y - a.b.y) < 0.6);
    // hands on it whenever nobody is actually shooting at them; with a friend covering, even then
    if (near && (quiet(0.6, 6) || (a.job && mates.some((q) => dist(q.b, a.b) < 5)))) {
      const j = m.uses(a);
      if (j?.what.startsWith('lift')) { if (m.work(a, j, dt)) this.goal = null; a.crouch = true; return [0, 0]; }
    }
    if ((this.waitT -= dt) > 0) { this.watch(dt); return [0, 0]; }
    // someone else has it: one ahead of them on the way out, the rest about them
    const moving = m.cases.find((q) => q.by >= 0 && q.by !== a.id);
    if (moving) {
      const o = m.actors[moving.by], out = m.minds.get(o.id)?.goal, first = mates.concat(a).filter((q) => q !== o).sort((p, q) => p.id - q.id)[0] === a;
      if (first && out && dist(out, a.b) > 2) return this.go(out, true);
      if (dist(o.b, a.b) > 3) return this.go(m.nav.nearest(o.b, 1), true);
      this.watch(dt);
      return [0, 0];
    }
    // a friend has their hands on a case: stand off a little and look the other way
    const lifting = mates.find((q) => q.job?.what.startsWith('lift'));
    if (lifting && dist(lifting.b, a.b) < 7) {
      const k = this.known && m.time - this.known.t < 4 ? this.known : null;
      if (k) this.face(k.p); else this.watch(dt);
      a.crouch = this.nerve < 0.5;
      return dist(lifting.b, a.b) > 4 ? this.go(m.nav.nearest(lifting.b, 1), false) : [0, 0];
    }
    const k = this.known && m.time - this.known.t < 4 ? this.known : null, close = dist(c, a.b) < 4;
    // after somebody they have heard: only the bold, and not when the case is right there
    if (k && !close && dist(k.p, a.b) < 6 && this.nerve > 0.55) {
      if (dist(k.p, a.b) > 2) return this.go(m.nav.nearest(k.p, 1.4), false);
      this.known = null;
    }
    const inside = !!roomAt(m.s.b.rooms, a.b.x, a.b.y, a.b.z);
    // a charge of theirs is about to go: back from it, then in through the smoke of it
    const lit = m.things.find((t) => t.what === 'charge' && dist(t.p, a.b) < 3.2);
    if (lit) {
      this.clearT = m.time + 0.5;
      this.face(lit.p);
      const l = Math.hypot(a.b.x - lit.p.x, a.b.z - lit.p.z) || 1;
      return [(a.b.x - lit.p.x) / l, (a.b.z - lit.p.z) / l];
    }
    if (m.time < this.clearT) return [0, 0];
    if (person(a.who).tool === 'cutter' && a.tool > 0 && inside) {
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
    if (inside && !m.inSite(a.b) && m.clock > 45 && left > 1 && dist(c, a.b) < 9 && this.nerve < 0.85) {
      const by = mates.filter((q) => dist(q.b, a.b) < 6.5).length;
      if (by < Math.min(2, mates.length) && (this.holdT += dt) < 12) { this.watch(dt); a.crouch = this.nerve < 0.4; return [0, 0]; }
    }
    // smoke over the last of the way
    if (person(a.who).tool === 'gas' && a.tool > 0 && inside && dist(c, a.b) < 7 && m.s.sees(m.eye(a), { x: c.x, y: c.y + 0.8, z: c.z }) && !m.things.some((t) => t.what === 'gas')) {
      this.face({ x: c.x, y: c.y - 1, z: c.z });
      if (Math.abs(wrap(this.look.yaw - a.yaw)) < 0.12) m.work(a, m.toolUse(a), dt);
      return [0, 0];
    }
    if (person(a.who).tool === 'eye' && a.tool > 0 && inside && !m.inSite(a.b) && dist(c, a.b) < 8 && m.rnd() < dt * 0.8) { const j = m.toolUse(a); if (j) j.go(); }
    return this.go(m.nav.nearest(c, 0.6), !inside && m.clock > 0);
  }

  private holdT = 0;
  /** an inside wall of the rooms, or the floor over them, with somewhere to stand on this side of it */
  private pickCut() {
    const { a, m } = this;
    let best: typeof this.cut = null, bs = 1e9;
    for (const w of m.s.b.panels.all) {
      if (w.kind === 'hard') continue;
      for (const n of m.nav.nodes) {
        if (n.low || m.inSite(n) || !roomAt(m.s.b.rooms, n.x, n.y, n.z)) continue;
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

  private wayOut(): Node | null {
    const { a, m } = this;
    let best: Node | null = null, bc = 1e9;
    const from = m.nav.nearest(a.b);
    if (!from) return null;
    for (const [x, z] of m.s.b.outs) {
      const n = m.nav.nearest({ x, y: 0, z });
      if (!n) continue;
      const p = m.nav.path(from, n, (p, q) => this.toll(p, q));
      if (p.length && p.length < bc) { bc = p.length; best = n; }
    }
    return best;
  }

  // ------------------------------------------------------------------ getting there
  private near(n: Node, r: number) { return Math.hypot(n.x - this.a.b.x, n.z - this.a.b.z) < r && Math.abs(n.y - this.a.b.y) < 0.6; }

  /** boards across a step: slower than round them, but not by much for someone with the means */
  private toll(p: Node, q: Node) {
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
    if (Math.hypot(n.x - a.b.x, n.z - a.b.z) > 2.2) { this.path = []; return [0, 0]; }
    const prev = this.path[this.pi - 1] ?? n, w = this.across(a.b, n) ?? this.across(prev, n);
    if (w) return this.force(w);
    const e = prev.next.find((q) => q.to === n!.i);
    if (e?.how === 'climb') {
      const v = m.s.vault(a.b, Math.sign(Math.round(n.x - prev.x)), Math.sign(Math.round(n.z - prev.z)));
      if (v) { Object.assign(a.b, { x: v.x, y: v.y, z: v.z, vx: 0, vz: 0 }); a.crouch = true; a.stagger = 0.5; m.noise(a.b, 16, a.id); this.pi++; return [0, 0]; }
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

  /** through a boarded way: the ram, a charge, or enough rounds */
  private force(w: Match['s']['boards'][number]): [number, number] {
    const { a, m } = this, o = w.o, u = (o.u0 + o.u1) / 2, x = o.ax === 0 ? o.c : u, z = o.ax === 0 ? u : o.c, d = Math.hypot(x - a.b.x, z - a.b.z);
    const charge = m.things.find((t) => t.what === 'charge' && dist(t.p, { x, y: o.v0 + 1, z }) < 1.2);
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
