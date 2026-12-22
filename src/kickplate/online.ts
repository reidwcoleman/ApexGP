import { Guest_, Host, type Down, type Req, type Sheet } from './net.ts';
import type { Actor, Ev, Match } from './match.ts';

/**
 * A match with friends in it. The host's browser runs it; everyone else moves themselves, shows the others a tenth of a
 * second late, and asks for the rest. Whoever comes in sits down where a bot was, in the middle of a round if need be,
 * and a bot gets up in their place when they go.
 */
const RATE = 1 / 20, LATE = 0.1, W = 20;
const F = { alive: 1, crouch: 2, aim: 4, run: 8, held: 16, reload: 32, job: 64, rope: 128, away: 256 };
const HUNG = { ax: 0, c: 0, s: 1, u0: 0, u1: 0 } as const;
const flags = (a: Actor) => (a.alive ? F.alive : 0) | (a.crouch ? F.crouch : 0) | (a.aim ? F.aim : 0) | (a.run ? F.run : 0) | (a.held ? F.held : 0) | (a.reload > 0 ? F.reload : 0) | (a.job ? F.job : 0) | (a.rope ? F.rope : 0) | (a.away ? F.away : 0);
function pose(a: Actor, f: number) {
  a.crouch = !!(f & F.crouch); a.aim = !!(f & F.aim); a.run = !!(f & F.run); a.held = f & F.held ? 1 : 0;
  a.reload = f & F.reload ? 0.6 : 0;
  a.job = f & F.job ? { what: 'busy', t: 0 } : null;
  a.rope = f & F.rope ? (a.rope ?? { ...HUNG }) : null;
  a.away = !!(f & F.away);
}
/** three places after the point is a millimetre: enough, and half the size */
const slim = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 1000) / 1000 : x)));

/** what this one needs of the game */
export interface Table {
  match: Match;
  me: Actor;
  /** the player is somebody else now */
  own(id: number): void;
  say(text: string): void;
}

export class HostSide {
  readonly net: Host;
  private readonly at = new Map<string, { a: Actor; key: string }>();
  /** what has been done to the building this round, for whoever comes in half way through it */
  private past: Ev[] = [];
  private phase!: Ev;
  private t = 0;
  /** strangers may come in: they are put on the side with fewer people */
  open = false;
  onPeople: () => void = () => {};
  private readonly g: Table;

  constructor(g: Table, code?: string) {
    this.g = g;
    this.net = new Host(code);
    this.net.onReq = (from, m) => this.req(from, m);
    this.net.onState = (from, s) => this.state(from, s);
    this.net.onLeave = (id) => { const w = this.at.get(id); if (!w) return; this.at.delete(id); g.say(`${w.a.name} left. A bot has taken over`); g.match.unseat(w.a); this.onPeople(); };
  }
  people() { return this.g.match.actors.filter((a) => !a.bot).length; }

  /** everything that happens goes out as it happens */
  on(e: Ev) {
    if (e.t === 'phase') { this.phase = e; if (e.phase === 'ready') this.past = []; }
    else if (e.t === 'blow' || e.t === 'boards' || e.t === 'sheet' || e.t === 'glass') this.past.push(slim(e));
    this.net.all({ t: 'ev', e: slim(e) });
  }

  private req(from: string, m: Req) {
    const M = this.g.match;
    if (m.t === 'hello') {
      if (this.at.has(from)) return;
      const name = String(m.name || 'Guest').slice(0, 12), key = String(m.key ?? '');
      const n = (t: 0 | 1) => M.actors.filter((a) => !a.bot && a.team === t).length, mine = this.g.me.team, want = M.mode === 'hold' ? 0 : this.open ? (n(0) <= n(1) ? 0 : 1) : mine;
      const a = M.seat(name, want) ?? M.seat(name);
      if (!a) return this.net.kick(from, 'That match is full.');
      this.at.set(from, { a, key });
      this.welcome(from, a);
      this.g.say(`${name} is in`);
      this.onPeople();
      return;
    }
    const a = this.at.get(from)?.a;
    if (!a) return;
    if (m.t === 'fire') M.fired(a, m);
    else if (m.t === 'do') M.did(a, m);
    // (they had to fetch the other building first: how things stand now)
    else if (m.t === 'again') this.welcome(from, a);
    else if (m.t === 'launch') M.launch(a);
    else if (m.t === 'knife') { a.yaw = m.yaw; a.pitch = m.pitch; M.knife(a); }
    else if (m.t === 'mark') M.mark(a, m.p, String(m.text).slice(0, 24));
    else if (m.t === 'pick') M.pick(a, m.who, m.guns, m.gad);
    else if (m.t === 'fell') M.hurt(a, null, Math.min(200, Number(m.dmg) || 0), 'limb', { x: 0, y: -1, z: 0 }, 'fall');
    else if (m.t === 'glass') M.emit({ t: 'glass', id: m.id });
    else if (m.t === 'swap') { if (M.mode === 'hold') return; const w = this.at.get(from)!, to = M.seat(a.name, (1 - a.team) as 0 | 1); if (!to) return; M.unseat(a); w.a = to; this.net.send(from, { t: 'you', id: to.id }); }
  }
  /** all a newcomer needs to be in it: who is who, and everything that has happened to the building */
  private welcome(from: string, a: Actor) {
    const M = this.g.match;
    this.net.send(from, slim({
      t: 'welcome', plan: M.s.b.id, you: a.id, phase: this.phase, clock: M.clock, drill: M.drill, found: M.found, size: M.actors.length / 2, mode: M.mode, wave: M.wave, left: M.left, goal: M.goal, picks: M.picks,
      past: [...this.past, ...M.things.filter((t) => t.what !== 'cam').map((t) => ({ t: 'thing', what: t.what, n: t.n, p: t.p, q: t.q, v: t.v, u: t.u, id: t.id, panel: t.panel?.id }) as Ev)],
      people: M.actors.map((q): Sheet => ({ id: q.id, name: q.name, bot: q.bot, team: q.team, who: q.who, guns: q.guns, hp: q.hp, alive: q.alive, kills: q.kills, deaths: q.deaths, points: q.points, tool: q.tool, yaw: q.yaw, gad: q.gad, gads: q.gads, steel: q.steel, down: q.down, downs: q.downs, downBy: q.downBy, rover: q.rover, boss: q.boss, streak: q.streak, rage: q.rage, fleet: q.fleet, sight: q.sight, b: q.b })),
    } satisfies Down));
  }
  /** the host changes sides */
  swap() {
    const M = this.g.match, me = this.g.me;
    if (M.mode === 'hold') return;
    const to = M.seat(me.name, (1 - me.team) as 0 | 1);
    if (!to) return;
    M.unseat(me);
    this.g.own(to.id);
  }

  private state(from: string, s: Float32Array) {
    const a = this.at.get(from)?.a, M = this.g.match;
    // (from the round before, or from before they went down: old news)
    if (!a || !a.alive || s.length < 11 || s[0] !== M.round || s[10] !== a.id || !s.every(Number.isFinite)) return;
    pose(a, s[1]);
    a.yaw = s[5]; a.pitch = s[6]; a.lean = s[7];
    a.b.h = s[9];
    M.moved(a, s[2], s[3], s[4], a.b.vx, a.b.vz);
    a.b.vx = s[8] * Math.cos(s[11] ?? 0); a.b.vz = s[8] * Math.sin(s[11] ?? 0);
    // (their rover is where they say it is, for as long as there is one)
    const v = a.rover;
    if (v?.on && s[12] > 0 && s.length >= 17) { const [x, y, z] = [s[13], s[14], s[15]]; v.b.vx = (x - v.b.x) * 13; v.b.vz = (z - v.b.z) * 13; Object.assign(v.b, { x, y, z }); v.yaw = s[16]; }
  }

  tick(dt: number) {
    if ((this.t -= dt) > 0) return;
    this.t = Math.max(0, this.t + RATE);
    const M = this.g.match, b = new Float32Array(3 + M.actors.length * W);
    b[0] = M.time; b[1] = M.clock; b[2] = M.round;
    M.actors.forEach((a, i) => b.set([flags(a), a.b.x, a.b.y, a.b.z, a.b.vx, a.b.vz, a.b.h, a.yaw, a.pitch, a.lean, a.hp, a.tool, a.down, a.b.grounded ? 1 : 0, a.gads, a.steel, a.rover?.b.x ?? 0, a.rover?.b.y ?? 0, a.rover?.b.z ?? 0, a.rover?.yaw ?? 0], 3 + i * W));
    this.net.states(b);
  }
  close() { this.net.close(); }
}

export class GuestSide {
  readonly net: Guest_;
  /** the building is here now: ask again how things stand in it */
  again() { this.net.send({ t: 'again' }); }
  private readonly g: Table;
  private snaps: Float32Array[] = [];
  private off = -1e9;
  private t = 0;
  onWelcome: (m: Extract<Down, { t: 'welcome' }>) => void = () => {};
  onEvent: (e: Ev) => void = () => {};

  constructor(g: Table, readonly code: string, name: string, key: string) {
    this.g = g;
    this.net = new Guest_(code, { t: 'hello', name, key });
    this.net.onDown = (m) => {
      if (m.t === 'welcome') this.onWelcome(m);
      else if (m.t === 'ev') this.onEvent(m.e);
      else if (m.t === 'you') g.own(m.id);
    };
    this.net.onState = (s) => {
      if (this.snaps.length && s[0] <= this.snaps[this.snaps.length - 1][0]) return;
      this.snaps.push(s);
      if (this.snaps.length > 12) this.snaps.shift();
      // how far the host's clock is ahead of ours, by the quickest packet of late
      const d = s[0] - performance.now() / 1000;
      this.off = d > this.off || this.off < -1e8 ? d : this.off + (d - this.off) * 0.01;
    };
  }
  readonly send = (m: Req) => this.net.send(slim(m));

  tick(dt: number) {
    const M = this.g.match, me = this.g.me, S = this.snaps, now = performance.now() / 1000 + this.off - LATE;
    if (S.length) {
      let k = S.length - 1;
      while (k > 0 && S[k - 1][0] >= now) k--;
      const b = S[k], a = S[Math.max(0, k - 1)], f = b === a ? 1 : Math.max(0, Math.min(1.5, (now - a[0]) / (b[0] - a[0] || 1))), L = S[S.length - 1];
      M.seenAt = Math.min(L[0], a[0] + (b[0] - a[0]) * f);
      if (Math.abs(M.clock - L[1]) > 0.4) M.clock = L[1];
      if (L[2] === M.round) for (const q of M.actors) {
        const i = 3 + q.id * W, mix = (n: number) => a[i + n] + (b[i + n] - a[i + n]) * f;
        q.hp = L[i + 10]; q.tool = L[i + 11]; if (q.alive) q.down = L[i + 12]; q.gads = L[i + 14]; q.steel = L[i + 15];
        if (q !== me && q.rover?.on && i + W <= a.length) { const v = q.rover, x = mix(16), z = mix(18); v.b.vx = (b[i + 16] - a[i + 16]) * 20; v.b.vz = (b[i + 18] - a[i + 18]) * 20; Object.assign(v.b, { x, y: mix(17), z }); v.yaw = b[i + 19]; }
        if (q === me || !q.alive || a[2] !== M.round || i + W > a.length) continue;
        const far = Math.hypot(b[i + 1] - a[i + 1], b[i + 3] - a[i + 3]) > 1.5, at = (n: number) => (far ? b[i + n] : mix(n));
        pose(q, b[i]);
        Object.assign(q.b, { x: at(1), y: at(2), z: at(3), vx: mix(4), vz: mix(5), h: mix(6), grounded: b[i + 13] > 0.5 });
        const turn = Math.atan2(Math.sin(b[i + 7] - a[i + 7]), Math.cos(b[i + 7] - a[i + 7]));
        q.yaw = a[i + 7] + turn * Math.min(1, f); q.pitch = mix(8); q.lean = mix(9);
      }
    }
    if ((this.t -= dt) <= 0 && me.alive) {
      this.t = Math.max(0, this.t + RATE * 0.75);
      const b = me.b;
      this.net.state(new Float32Array([M.round, flags(me), b.x, b.y, b.z, me.yaw, me.pitch, me.lean, Math.hypot(b.vx, b.vz), b.h, me.id, Math.atan2(b.vz, b.vx), me.rover?.on ? 1 : 0, me.rover?.b.x ?? 0, me.rover?.b.y ?? 0, me.rover?.b.z ?? 0, me.rover?.yaw ?? 0]));
    }
  }
  close() { this.net.onClose = () => {}; this.net.close(); }
}
