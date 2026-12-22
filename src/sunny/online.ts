import { GUNS, PRIMARIES, SAYINGS, cleanRules, type GunId, type Look } from './data.ts';
import type { MapId } from './maps.ts';
import type { ModeId } from './data.ts';
import { EYE, REST, type Actor, type Ev, type Match, type State } from './match.ts';
import { Guest_, Host, type Down, type Req } from './net.ts';
/** A match with friends in it. The host's browser runs it; everyone else moves themselves, sees the others a tenth of a second late, and is told the rest. */
const RATE = 1 / 20, LATE = 0.1, W = 13, HEAD = 10, STATES: State[] = ['egg', 'out'];
const F = { aim: 1, ground: 4, reload: 8, side: 16, stick: 32, safe: 64, climb: 128, hands: 256 };
const flags = (a: Actor) => (a.aim ? F.aim : 0) | (a.ground ? F.ground : 0) | (a.reload > 0 ? F.reload : 0) | (a.slot ? F.side : 0) | (a.stick > 0 ? F.stick : 0) | (a.safe > 0 ? F.safe : 0) | (a.climb ? F.climb : 0) | (a.hands > 0 ? F.hands : 0);
const slim = <T>(v: T): T => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 1000) / 1000 : x)));
export interface Table { match: Match; me: Actor; say(t: string): void }

export class HostSide {
  readonly net: Host; private readonly at = new Map<string, { a: Actor; look: Look; name: string; gun: GunId; tokens: number; said: number }>(); private t = 0; open = false; onPeople: () => void = () => {}; private readonly g: Table;
  constructor(g: Table, code?: string) {
    this.g = g; this.net = new Host(code);
    this.net.onReq = (f, m) => this.req(f, m); this.net.onState = (f, s) => this.state(f, s);
    this.net.onLeave = (id) => { const w = this.at.get(id); if (!w) return; this.at.delete(id); g.say(`${w.name} left`); g.match.unseat(w.a); this.onPeople(); };
  }
  people() { return this.g.match.actors.filter((a) => !a.bot).length; }
  on(e: Ev) { this.net.all({ t: 'ev', e: slim(e) }); }
  private welcome(id: string) {
    const M = this.g.match, w = this.at.get(id)!;
    this.net.send(id, slim({ t: 'welcome', you: w.a.id, map: M.g.map.id, mode: M.mode, n: M.n, people: M.actors.map((a) => ({ id: a.id, name: a.name, bot: a.bot, team: a.team, look: a.look, gun: a.gun, state: a.state, hp: a.hp, x: a.x, y: a.y, z: a.z, k: [a.kills, a.deaths, a.score, a.streak] as [number, number, number, number] })), items: M.items.map((i) => i.back), team: M.team, rules: M.rules } satisfies Down));
  }
  private req(from: string, m: Req) {
    const M = this.g.match;
    if (m.t === 'hello') {
      if (this.at.has(from)) return;
      const name = String(m.name || 'Guest').slice(0, 14), gun: GunId = PRIMARIES.includes(m.gun) ? m.gun : 'spudder', a = M.seat(name, m.look, gun);
      if (!a) return this.net.kick(from, 'That match is full.');
      this.at.set(from, { a, look: a.look, name, gun, tokens: 6, said: 0 }); this.welcome(from); this.g.say(`${name} is in`); this.onPeople(); return;
    }
    const w = this.at.get(from), a = w?.a;
    if (!w || !a) return;
    if (m.t === 'gun') { if (PRIMARIES.includes(m.gun)) w.gun = a.next = m.gun; }
    else if (m.t === 'up') a.go = true;
    else if (m.t === 'side') { M.cross(a); } else if (m.t === 'say') { const n = Math.floor(Number(m.n)); if (n >= 0 && n < SAYINGS.length && M.time - w.said > 1.2) { w.said = M.time; M.say(a, n); } }
    else if (m.t === 'fire') {
      const g = GUNS[m.g];
      if (a.state !== 'egg' || !g || (m.g !== a.gun && m.g !== 'snapper') || w.tokens < 0.4 || !Array.isArray(m.d) || m.d.length > g.pellets || Math.hypot(m.o.x - a.x, m.o.y - a.y - EYE, m.o.z - a.z) > 3) return;
      w.tokens -= Math.min(1, (60 / g.rpm / (g.burst ?? 1)) * (a.hands > 0 ? 2.1 : 3)); a.safe = 0; a.slot = m.g === 'snapper' ? 1 : 0;
      M.fired(a, m.o, m.d.filter((d) => Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 0.02), Math.max(M.time - 0.55, Math.min(M.time, m.at)), m.g);
    } else if (m.t === 'chilli') { a.yaw = m.yaw; a.pitch = m.pitch; M.chilli(a, undefined, Number(m.hard) || 0); } else if (m.t === 'spoon') { a.yaw = m.yaw; M.spoon(a); }
  }
  private state(from: string, s: Float32Array) {
    const a = this.at.get(from)?.a;
    // (from before they were cracked, or before they came back: old news)
    if (!a || a.state === 'out' || s.length < 11 || s[0] !== a.id || STATES[s[10]] !== a.state || !s.every(Number.isFinite)) return;
    a.aim = !!(s[1] & F.aim); a.ground = !!(s[1] & F.ground); a.reload = s[1] & F.reload ? 0.3 : 0; a.slot = s[1] & F.side ? 1 : 0; a.climb = !!(s[1] & F.climb);
    a.x = s[2]; a.y = s[3]; a.z = s[4]; a.vx = s[5]; a.vy = s[6]; a.vz = s[7]; a.yaw = s[8]; a.pitch = s[9];
  }
  tick(dt: number) {
    for (const w of this.at.values()) w.tokens = Math.min(6, w.tokens + dt * 3.6);
    if ((this.t -= dt) > 0) return;
    this.t = Math.max(0, this.t + RATE);
    const M = this.g.match, b = new Float32Array(HEAD + M.actors.length * W), P = M.pan, N = M.nest;
    b.set([M.time, P.by, M.n, P.x, P.y, P.z, N.n, N.f, N.team, N.on]);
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
  else if (e.t === 'crack' && a) { a.hp = 0; a.state = 'out'; a.t = REST; a.reload = a.queue = 0; a.aim = a.climb = a.go = false; a.hands = 0; a.mash = false; }
  else if (e.t === 'perk' && a) m.perk(a, e.what);
  else if (e.t === 'rules') m.rules = cleanRules(e.r);
  else if (e.t === 'pan') m.pan.by = e.got ? e.id : -1;
  else if (e.t === 'pick' && a) { m.items[e.n].back = e.back; if (a === me) { if (m.items[e.n].what === 'tin') { const g = GUNS[a.gun]; a.ammo[0][1] = Math.min(g.spare, a.ammo[0][1] + g.mag * 2); } else a.chillies++; } }
  else if (e.t === 'throw') m.flying.push({ n: e.n, id: e.id, what: e.what, ...e.p, vx: e.v.x, vy: e.v.y, vz: e.v.z, t: 0 });
  else if (e.t === 'boom') { m.flying = m.flying.filter((f) => f.n !== e.n); if (e.what === 'jam') m.jam.push({ p: e.p, t: 6 }); }
  else if (e.t === 'shove' && a === me && a) { a.vx += e.v.x; a.vy = Math.max(a.vy, 0) + e.v.y; a.vz += e.v.z; a.ground = false; a.air = 0; a.hopped = 0.3; }
  else if (e.t === 'score') { m.team = e.team; e.who.forEach((k, i) => { const q = m.actors[i]; if (q) [q.kills, q.deaths, q.score, q.streak] = k; }); }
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
      const P = M.pan, N = M.nest, c = M.actors[P.by = L[1]]; if (c) Object.assign(P, { x: c.x, y: c.y, z: c.z }); else Object.assign(P, { x: L[3], y: L[4], z: L[5] }); N.n = L[6]; N.f = L[7]; N.team = L[8]; N.on = L[9];
      for (const q of M.actors) {
        const i = HEAD + q.id * W, mix = (n: number) => a[i + n] + (b[i + n] - a[i + n]) * f;
        if (q === me) { if (L[i + 10] === STATES.indexOf(me.state)) { q.hp = L[i + 9]; q.t = L[i + 11]; q.chillies = L[i + 12]; } if (L[i] & F.stick) q.stick = Math.max(q.stick, 0.12); q.safe = L[i] & F.safe ? 0.2 : 0; continue; }
        if (q.state === 'out') continue;
        const far = Math.hypot(b[i + 1] - a[i + 1], b[i + 3] - a[i + 3]) > 2.5, at = (n: number) => (far ? b[i + n] : mix(n)), fl = b[i];
        q.aim = !!(fl & F.aim); q.ground = !!(fl & F.ground); q.reload = fl & F.reload ? 0.3 : 0; q.slot = fl & F.side ? 1 : 0; q.safe = fl & F.safe ? 0.2 : 0; q.climb = !!(fl & F.climb); q.hands = fl & F.hands ? 0.2 : 0;
        q.x = at(1); q.y = at(2); q.z = at(3); q.vx = b[i + 4]; q.vy = b[i + 5]; q.vz = b[i + 6]; q.yaw = turn(i + 7); q.pitch = mix(8); q.hp = L[i + 9];
      }
    }
    for (const j of M.jam) j.t -= dt; M.jam = M.jam.filter((j) => j.t > 0);
    M.items.forEach((i) => { if (i.back > 0) i.back -= dt; });
    if ((this.t -= dt) <= 0 && me.state !== 'out') { this.t = Math.max(0, this.t + RATE * 0.75); this.net.state(new Float32Array([me.id, flags(me), me.x, me.y, me.z, me.vx, me.vy, me.vz, me.yaw, me.pitch, STATES.indexOf(me.state)])); }
  }
  close() { this.net.onClose = () => {}; this.net.close(); }
}
export type { MapId, ModeId };
