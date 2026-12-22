import { GUNS, PRIMARIES, type GunId, type Look } from './data.ts';
import type { MapId } from './maps.ts';
import type { ModeId } from './data.ts';
import type { Actor, Ev, Match, State } from './match.ts';
import { Guest_, Host, type Down, type Req } from './net.ts';
/** A match with friends in it. The host's browser runs it; everyone else moves themselves, sees the others a tenth of a second late, and is told the rest. */
const RATE = 1 / 20, LATE = 0.1, W = 13, HEAD = 9, STATES: State[] = ['egg', 'chick', 'out'];
const F = { aim: 1, roll: 2, ground: 4, reload: 8, side: 16, stick: 32, safe: 64 };
const flags = (a: Actor) => (a.aim ? F.aim : 0) | (a.roll > 0 ? F.roll : 0) | (a.ground ? F.ground : 0) | (a.reload > 0 ? F.reload : 0) | (a.slot ? F.side : 0) | (a.stick > 0 ? F.stick : 0) | (a.safe > 0 ? F.safe : 0);
const slim = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 1000) / 1000 : x)));
export interface Table { match: Match; me: Actor; say(t: string): void }

export class HostSide {
  readonly net: Host; private readonly at = new Map<string, { a: Actor; look: Look; name: string; gun: GunId; tokens: number }>(); private phase!: Ev; private t = 0; open = false; onPeople: () => void = () => {}; private readonly g: Table;
  constructor(g: Table, code?: string) {
    this.g = g; this.net = new Host(code);
    this.net.onReq = (f, m) => this.req(f, m); this.net.onState = (f, s) => this.state(f, s);
    this.net.onLeave = (id) => { const w = this.at.get(id); if (!w) return; this.at.delete(id); g.say(`${w.name} left`); g.match.unseat(w.a); this.onPeople(); };
  }
  people() { return this.g.match.actors.filter((a) => !a.bot).length; }
  on(e: Ev) { if (e.t === 'phase') this.phase = e; this.net.all({ t: 'ev', e: slim(e) }); }
  /** the next match has begun: everyone who is here sits down in it */
  again() { for (const [id, w] of this.at) { const a = this.g.match.seat(w.name, w.look, w.gun); if (!a) { this.net.kick(id, 'That match is full.'); this.at.delete(id); continue; } w.a = a; } for (const id of this.at.keys()) this.welcome(id); this.onPeople(); }
  private welcome(id: string) {
    const M = this.g.match, w = this.at.get(id)!;
    this.net.send(id, slim({ t: 'welcome', you: w.a.id, map: M.g.map.id, mode: M.mode, phase: { t: 'phase', phase: M.phase, time: M.clock, won: M.won, map: M.g.map.id, mode: M.mode, n: M.n }, people: M.actors.map((a) => ({ id: a.id, name: a.name, bot: a.bot, team: a.team, look: a.look, gun: a.gun, state: a.state, hp: a.hp, x: a.x, y: a.y, z: a.z, k: [a.kills, a.deaths, a.score, a.streak] as [number, number, number, number] })), items: M.items.map((i) => i.back), nests: M.nests, team: M.team } satisfies Down));
  }
  private req(from: string, m: Req) {
    const M = this.g.match;
    if (m.t === 'hello') {
      if (this.at.has(from)) return;
      const name = String(m.name || 'Guest').slice(0, 14), gun: GunId = PRIMARIES.includes(m.gun) ? m.gun : 'spudder', a = M.seat(name, m.look, gun);
      if (!a) return this.net.kick(from, 'That match is full.');
      this.at.set(from, { a, look: a.look, name, gun, tokens: 6 }); this.welcome(from); this.g.say(`${name} is in`); this.onPeople(); return;
    }
    const w = this.at.get(from), a = w?.a;
    if (!w || !a) return;
    if (m.t === 'gun') { if (PRIMARIES.includes(m.gun)) w.gun = a.next = m.gun; }
    else if (m.t === 'fire') {
      const g = GUNS[m.g];
      if (a.state !== 'egg' || M.phase !== 'live' || !g || (m.g !== a.gun && m.g !== 'snapper') || w.tokens < 1 || !Array.isArray(m.d) || m.d.length > g.pellets || Math.hypot(m.o.x - a.x, m.o.y - a.y - 0.86, m.o.z - a.z) > 3) return;
      w.tokens -= Math.min(1, (60 / g.rpm) * 3); a.safe = 0; a.slot = m.g === 'snapper' ? 1 : 0;
      M.fired(a, m.o, m.d.filter((d) => Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 0.02), Math.max(M.time - 0.55, Math.min(M.time, m.at)), m.g);
    } else if (m.t === 'chilli') { a.yaw = m.yaw; a.pitch = m.pitch; M.chilli(a); } else if (m.t === 'spoon') { a.yaw = m.yaw; M.spoon(a); }
  }
  private state(from: string, s: Float32Array) {
    const a = this.at.get(from)?.a;
    // (from before they were cracked, or before they came back: old news)
    if (!a || a.state === 'out' || s.length < 11 || s[0] !== a.id || STATES[s[10]] !== a.state || !s.every(Number.isFinite)) return;
    a.aim = !!(s[1] & F.aim); a.roll = s[1] & F.roll ? 0.2 : 0; a.ground = !!(s[1] & F.ground); a.reload = s[1] & F.reload ? 0.3 : 0; a.slot = s[1] & F.side ? 1 : 0;
    if (a.t > 6.7 && a.state === 'chick' && Math.hypot(s[2] - a.x, s[4] - a.z) > 6) return;
    a.x = s[2]; a.y = s[3]; a.z = s[4]; a.vx = s[5]; a.vy = s[6]; a.vz = s[7]; a.yaw = s[8]; a.pitch = s[9];
  }
  tick(dt: number) {
    for (const w of this.at.values()) w.tokens = Math.min(6, w.tokens + dt * 3.6);
    if ((this.t -= dt) > 0) return;
    this.t = Math.max(0, this.t + RATE);
    const M = this.g.match, b = new Float32Array(HEAD + M.actors.length * W), G = M.goose;
    b.set([M.time, M.clock, M.n, G.x, G.y, G.z, G.yaw, G.mood, M.holder]);
    M.actors.forEach((a, i) => b.set([flags(a), a.x, a.y, a.z, a.vx, a.vy, a.vz, a.yaw, a.pitch, a.hp, STATES.indexOf(a.state), a.t, a.chillies], HEAD + i * W));
    this.net.states(b);
  }
  close() { this.net.close(); }
}
/** what the host says has happened is made so in a guest's copy */
export function absorb(m: Match, e: Ev, me: Actor | null) {
  const a = 'id' in e ? m.actors[e.id] : undefined;
  if (e.t === 'spawn' && a) { a.gun = e.gun; m.put(a, e.p, e.yaw); }
  else if (e.t === 'hurt' && a) { a.hp = e.hp; a.hurtAt = m.time; a.by = e.by; }
  else if (e.t === 'crack' && a) { a.hp = 0; a.state = e.chick ? 'chick' : 'out'; a.t = e.chick ? 7 : 2.4; a.roll = a.reload = 0; a.aim = false; }
  else if (e.t === 'caught' && a) { a.state = 'out'; a.t = 2.2; }
  else if (e.t === 'home' && a) { a.state = 'egg'; a.hp = 100; a.safe = 1; m.nests[e.n] = 9; a.slot = 0; a.ammo[0][0] = GUNS[a.gun].mag; a.ammo[0][1] = Math.max(a.ammo[0][1], GUNS[a.gun].mag); }
  else if (e.t === 'pick' && a) { m.items[e.n].back = e.back; if (a === me) { if (m.items[e.n].what === 'tin') { const g = GUNS[a.gun]; a.ammo[0][1] = Math.min(g.spare, a.ammo[0][1] + g.mag * 2); } else a.hp = Math.min(100, a.hp + 50); } }
  else if (e.t === 'throw') m.flying.push({ n: e.n, id: e.id, what: e.what, ...e.p, vx: e.v.x, vy: e.v.y, vz: e.v.z, t: 0 });
  else if (e.t === 'boom') { m.flying = m.flying.filter((f) => f.n !== e.n); if (e.what === 'jam') m.jam.push({ p: e.p, t: 6 }); }
  else if (e.t === 'shove' && a === me && a) { a.vx += e.v.x; a.vy = Math.max(a.vy, 0) + e.v.y; a.vz += e.v.z; a.ground = false; a.air = 0; a.hopped = 0.3; }
  else if (e.t === 'score') { m.team = e.team; e.who.forEach((k, i) => { const q = m.actors[i]; if (q) [q.kills, q.deaths, q.score, q.streak] = k; }); }
  else if (e.t === 'phase') { m.phase = e.phase; m.clock = e.time; m.won = e.won; }
  else if (e.t === 'who' && a) { a.name = e.name; a.bot = e.bot; a.team = e.team; a.look = e.look; }
}
export class GuestSide {
  readonly net: Guest_; private readonly g: Table; private snaps: Float32Array[] = []; private off = -1e9; private t = 0; onWelcome: (m: Extract<Down, { t: 'welcome' }>) => void = () => {}; onEvent: (e: Ev) => void = () => {}; seen = 0;
  constructor(g: Table, readonly code: string, name: string, look: Look, gun: GunId) {
    this.g = g; this.net = new Guest_(code, { t: 'hello', name, look, gun });
    this.net.onDown = (m) => { if (m.t === 'welcome') { this.snaps = []; this.onWelcome(m); } else if (m.t === 'ev') this.onEvent(m.e); };
    this.net.onState = (s) => { const L = this.snaps[this.snaps.length - 1]; if (L && s[2] === L[2] && s[0] <= L[0]) return; if (L && s[2] !== L[2]) { this.snaps = []; this.off = -1e9; } this.snaps.push(s); if (this.snaps.length > 12) this.snaps.shift(); const d = s[0] - performance.now() / 1000; this.off = d > this.off || this.off < -1e8 ? d : this.off + (d - this.off) * 0.01; };
  }
  readonly send = (m: Req) => this.net.send(slim(m));
  tick(dt: number) {
    const M = this.g.match, me = this.g.me, S = this.snaps, now = performance.now() / 1000 + this.off - LATE;
    if (S.length && S[S.length - 1][2] === M.n && S[S.length - 1].length === HEAD + M.actors.length * W) {
      let k = S.length - 1;
      while (k > 0 && S[k - 1][0] >= now) k--;
      const b = S[k], a = S[Math.max(0, k - 1)], f = b === a ? 1 : Math.max(0, Math.min(1.5, (now - a[0]) / (b[0] - a[0] || 1))), L = S[S.length - 1], turn = (i: number) => a[i] + Math.atan2(Math.sin(b[i] - a[i]), Math.cos(b[i] - a[i])) * Math.min(1, f);
      this.seen = Math.min(L[0], a[0] + (b[0] - a[0]) * f); M.time = this.seen + LATE;
      if (Math.abs(M.clock - L[1]) > 0.4) M.clock = L[1];
      const G = M.goose; G.x = a[3] + (b[3] - a[3]) * f; G.y = a[4] + (b[4] - a[4]) * f; G.z = a[5] + (b[5] - a[5]) * f; G.yaw = turn(6); G.mood = b[7]; M.holder = b[8];
      for (const q of M.actors) {
        const i = HEAD + q.id * W, mix = (n: number) => a[i + n] + (b[i + n] - a[i + n]) * f;
        if (q === me) { if (L[i + 10] === STATES.indexOf(me.state)) { q.hp = L[i + 9]; q.t = L[i + 11]; q.chillies = L[i + 12]; } if (L[i] & F.stick) q.stick = Math.max(q.stick, 0.12); q.safe = L[i] & F.safe ? 0.2 : 0; continue; }
        if (q.state === 'out') continue;
        const far = Math.hypot(b[i + 1] - a[i + 1], b[i + 3] - a[i + 3]) > 2.5, at = (n: number) => (far ? b[i + n] : mix(n)), fl = b[i];
        q.aim = !!(fl & F.aim); q.roll = fl & F.roll ? 0.2 : 0; q.ground = !!(fl & F.ground); q.reload = fl & F.reload ? 0.3 : 0; q.slot = fl & F.side ? 1 : 0; q.safe = fl & F.safe ? 0.2 : 0;
        q.x = at(1); q.y = at(2); q.z = at(3); q.vx = b[i + 4]; q.vy = b[i + 5]; q.vz = b[i + 6]; q.yaw = turn(i + 7); q.pitch = mix(8); q.hp = L[i + 9];
      }
    }
    for (const j of M.jam) j.t -= dt; M.jam = M.jam.filter((j) => j.t > 0);
    M.items.forEach((i) => { if (i.back > 0) i.back -= dt; }); M.nests = M.nests.map((n) => Math.max(0, n - dt)); M.clock -= dt;
    if ((this.t -= dt) <= 0 && me.state !== 'out') { this.t = Math.max(0, this.t + RATE * 0.75); this.net.state(new Float32Array([me.id, flags(me), me.x, me.y, me.z, me.vx, me.vy, me.vz, me.yaw, me.pitch, STATES.indexOf(me.state)])); }
  }
  close() { this.net.onClose = () => {}; this.net.close(); }
}
export type { MapId, ModeId };
