import { EMOTE_IDS } from './emotes.ts';
import Peer, { type DataConnection } from '../core/link.ts';
import type { Act, Actor, Zone } from './match.ts';
import { angDiff } from './shared.ts';
import { ITEMS, WEAPONS } from './arms.ts';
import { prefs, type Game, type Mate } from './game.ts';
import type { Skiff } from './ways.ts';

/**
 * A crew of friends on one island. The host's browser runs the match (bots, loot, the squall, who was
 * hit); everyone moves themselves and says where they are. One reliable line per guest: what happened,
 * in order, and a dozen times a second where everybody is.
 */
const PREFIX = 'kitefall-v15-', ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX = 8;
const HELD = ['axe', ...Object.keys(WEAPONS), ...Object.keys(ITEMS)];
export interface CrewOpts { together: boolean }
interface Bag { s: Actor['slots']; a: Actor['ammo']; m: Actor['mats']; g?: number }
type Msg =
  | { t: 'hi'; name: string; skin: string; kite: number; trail: number }
  | { t: 'crew'; crew: Mate[]; you: number; busy: boolean; o: CrewOpts }
  | { t: 'go'; seed: number; crew: Mate[]; n: number; size: number; join: { team: number; n: number }[]; bare?: boolean }
  | { t: 'greet'; id: number; n: number }
  | { t: 'act'; a: Act }
  | { t: 'now'; a: number[][]; z?: Zone; f?: number; l?: number; v?: number[][] }
  | { t: 'me'; a: number[]; v?: number[]; b?: Bag }
  | { t: 'over' }
  | { t: 'full' };
const r2 = (v: number) => Math.round(v * 100) / 100;
const pack = (a: Actor): number[] => [
  a.id, r2(a.b.x), r2(a.b.y), r2(a.b.z), r2(a.b.vx), r2(a.b.vy), r2(a.b.vz), r2(a.yaw), r2(a.pitch),
  (a.b.ground ? 1 : 0) | (a.crouch ? 2 : 0) | (a.slide > 0 ? 4 : 0) | (a.aim ? 8 : 0) | (a.build ? 16 : 0) | (a.swim ? 32 : 0) | (a.air << 6) | (a.rope ? 256 : 0) | (a.down ? 512 : 0),
  Math.max(0, HELD.indexOf(a.held)), a.slot?.tier ?? 0, r2(a.reload), r2(a.swing), r2(a.use), a.emote ? EMOTE_IDS.indexOf(a.emote) + 1 : 0, a.lifting, r2(a.lift),
];
const packV = (s: Skiff): number[] => [s.id, r2(s.b.x), r2(s.b.y), r2(s.b.z), r2(s.yaw), r2(s.pitch), r2(s.roll), r2(s.b.vx), r2(s.b.vy), r2(s.b.vz), s.boost ? 1 : 0, Math.round(s.hp)];

export class Net {
  host: boolean;
  code: string;
  status = '';
  crew: Mate[] = [];
  private g: Game;
  private peer: Peer | null = null;
  private lines = new Map<DataConnection, Mate>();
  private up: DataConnection | null = null;
  you = 1;
  opts: CrewOpts = { together: true };
  private nextId = 2;
  private clock = 0;
  private beat = 0;
  private done = false;
  private heldBy = new Map<number, { h: string; tier: number }>();

  constructor(g: Game, code: string) {
    this.g = g;
    this.host = !code;
    this.code = code || Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
    if (this.host) this.open();
    else this.call();
  }
  private open(tries = 0) {
    this.crew = [{ ...this.g.self(), id: 1, name: prefs.name || 'Skipper' }];
    this.opts = { together: prefs.together };
    const p = (this.peer = new Peer(PREFIX + this.code, {}));
    p.on('connection', (c: DataConnection) => {
      c.on('data', (d) => this.fromGuest(c, d as Msg));
      c.on('close', () => this.lost(c));
      c.on('error', () => this.lost(c));
    });
    p.on('error', (e: Error & { type?: string }) => {
      if (e.type === 'unavailable-id' && tries < 4) {
        p.destroy();
        this.code = Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
        this.open(tries + 1);
      }
    });
    this.redraw();
  }
  private call() {
    this.status = 'Hailing the crew';
    this.redraw();
    const p = (this.peer = new Peer(undefined as never, {}));
    const fail = (s: string) => {
      if (this.done || this.crew.length) return;
      this.status = s;
      this.redraw();
    };
    p.on('open', () => {
      const c = (this.up = p.connect(PREFIX + this.code, { reliable: true, serialization: 'json' }));
      c.on('open', () => this.send(c, this.hi()));
      c.on('data', (d) => this.fromHost(d as Msg));
      c.on('close', () => this.gone());
    });
    p.on('error', () => fail('No crew answers to that code'));
    setTimeout(() => fail('No answer yet. Check the code with your friend'), 40000);
  }
  private hi(): Msg {
    const { name, skin, kite, trail } = this.g.self();
    return { t: 'hi', name, skin, kite, trail };
  }
  private send(c: DataConnection, m: Msg) {
    if (c.open) c.send(m);
  }
  private all(m: Msg) {
    for (const c of this.lines.keys()) this.send(c, m);
  }
  private redraw() {
    if (this.g.state === 'menu') this.g.menu?.draw();
  }
  /** the crew list changed, or somebody changed coats */
  hello() {
    if (this.host) {
      Object.assign(this.crew[0], this.g.self(), { id: 1, name: prefs.name || 'Skipper' });
      this.opts = { together: prefs.together };
      this.roll();
    } else if (this.up) this.send(this.up, this.hi());
  }
  private roll() {
    for (const [c, m] of this.lines) this.send(c, { t: 'crew', crew: this.crew, you: m.id, busy: !!this.g.m, o: this.opts });
    this.redraw();
  }

  // ------------------------------------------------------------------------------- hosting
  private fromGuest(c: DataConnection, m: Msg) {
    const g = this.g, who = this.lines.get(c);
    if (m.t === 'hi') {
      const name = String(m.name).slice(0, 14) || 'Sailor', skin = typeof m.skin === 'string' && g.cast.ids.includes(m.skin.split('~')[0]) ? m.skin : 'reed', kite = Math.max(0, Math.floor(+m.kite || 0)) % 12, trail = Math.max(0, Math.floor(+m.trail || 0)) % 6;
      if (who) Object.assign(who, { name, skin, kite, trail });
      else {
        if (this.crew.length >= MAX) return this.send(c, { t: 'full' });
        const q: Mate = { id: this.nextId++, name, skin, kite, trail };
        this.lines.set(c, q);
        this.crew.push(q);
        g.snd.play('bell');
      }
      return this.roll();
    }
    if (who && m.t === 'greet') {
      g.greet(m.n, who.id);
      for (const [k, w] of this.lines) if (w !== who) this.send(k, { t: 'greet', id: who.id, n: m.n });
      return;
    }
    if (!who || !g.m) return;
    const a = g.m.byId.get(who.id);
    if (!a) return;
    if (m.t === 'me') {
      if (a.alive) this.place(a, m.a);
      if (m.b && a.alive) a.bag = { slots: m.b.s, ammo: m.b.a, mats: m.b.m, gold: m.b.g ?? 0 };
      if (m.v && a.ride === m.v[0] && a.seat === 0) this.berth(m.v);
    }
    else if (m.t === 'act') {
      const q = m.a as Act & { by?: number; id?: number };
      // (they speak only for themselves)
      if ('by' in q && q.by !== a.id && q.t !== 'hurt') return;
      if (['heal', 'hook', 'ride', 'alight', 'flare', 'wear', 'cast', 'land'].includes(q.t) && q.id !== a.id) return;
      if (['place', 'edit', 'mend', 'hitP', 'hitW', 'hurt', 'chest', 'take', 'drop', 'shot', 'shell', 'heal', 'up', 'recall', 'ping', 'hook', 'ride', 'alight', 'hitV', 'flare', 'buy', 'light', 'door', 'wear', 'cast', 'land'].includes(q.t)) g.m.apply(q);
    }
  }
  private lost(c: DataConnection) {
    const who = this.lines.get(c);
    if (!who) return;
    this.lines.delete(c);
    this.crew = this.crew.filter((q) => q !== who);
    const a = this.g.m?.byId.get(who.id);
    // somebody keeps sailing for them
    if (a?.alive) (a.bot = a.mine = true), (a.net = null), (a.ai = null);
    this.roll();
  }
  launch() {
    if (!this.host) return;
    const seed = Math.floor(Math.random() * 1e9), n = this.crew.length, one = prefs.together && n > 0;
    // friends on one crew, made up to a pair or a four; or everyone for themselves
    const size = one ? (n < 2 ? 2 : n === 2 ? 2 : 4) : 1, crew = this.crew.map((q) => ({ ...q, team: one ? 1 : 0 })), total = Math.max(this.g.crowd(), n), join = one && total > n ? [{ team: 1, n: Math.max(0, size - n) }] : [];
    this.all({ t: 'go', seed, crew, n: total, size, join, bare: prefs.bare });
    this.clock = 0;
    this.g.begin(seed, crew, 1, true, size, total, join, prefs.bare);
  }
  greet(n: number) {
    if (this.host) this.all({ t: 'greet', id: 1, n });
    else if (this.up) this.send(this.up, { t: 'greet', id: this.you, n });
  }
  /** everything that happens on the host's island, passed on */
  tell(a: Act) {
    if (!this.host || a.t === 'mats' || !this.lines.size) return;
    // (one message holds 16 KB: the island's opening loot goes over in slices)
    if (a.t === 'drop' && a.d.length > 70) for (let i = 0; i < a.d.length; i += 70) this.all({ t: 'act', a: { ...a, d: a.d.slice(i, i + 70).map((d) => ({ ...d, x: r2(d.x), y: r2(d.y), z: r2(d.z) })) } });
    else this.all({ t: 'act', a });
  }
  over() {
    if (this.host) this.all({ t: 'over' });
  }

  // ------------------------------------------------------------------------------- visiting
  private fromHost(m: Msg) {
    const g = this.g;
    if (m.t === 'crew') {
      this.crew = m.crew;
      this.you = m.you;
      this.opts = m.o ?? this.opts;
      this.status = '';
      if (m.busy && g.state === 'menu') this.status = 'They are ashore already. You sail with the next ferry';
      this.redraw();
    } else if (m.t === 'full') {
      this.status = 'That crew is full';
      this.redraw();
    } else if (m.t === 'go') {
      g.begin(m.seed, m.crew, this.you, false, m.size, m.n, m.join, m.bare);
      g.m!.ask = (a) => this.up && this.send(this.up, { t: 'act', a });
    } else if (m.t === 'greet') g.greet(m.n, m.id);
    else if (!g.m) return;
    else if (m.t === 'act') g.m.hear(m.a);
    else if (m.t === 'over') g.m.over = true;
    else if (m.t === 'now') {
      for (const q of m.a) {
        const a = g.m.byId.get(q[0]);
        if (a && !a.mine && a.alive) this.place(a, q);
      }
      for (const v of m.v ?? []) if (!(g.me!.ride === v[0] && g.me!.seat === 0)) this.berth(v);
      if (m.f !== undefined) g.m.ferry.t = Math.abs(g.m.ferry.t - m.f) > 0.4 ? m.f : g.m.ferry.t;
      if (m.z) {
        const z = g.m.zone, was = z.phase, c = z.closing;
        Object.assign(z, m.z);
        if (z.phase !== was) g.m.zoneNews?.('set');
        else if (z.closing && !c) g.m.zoneNews?.('close');
      }
    }
  }
  private gone() {
    if (this.done) return;
    this.status = 'The crew has broken up';
    this.crew = [];
    if (this.g.state !== 'menu') this.g.hud.say('Lost the host', 'Back to the quay');
    setTimeout(() => this.g.leave(), 2600);
  }

  /** where a skiff is, from whoever steers it */
  private berth(v: number[]) {
    const s = this.g.m?.skiffs.find((q) => q.id === v[0]);
    if (!s) return;
    if (!s.net || Math.hypot(v[1] - s.b.x, v[3] - s.b.z) > 9) Object.assign(s.b, { x: v[1], y: v[2], z: v[3] }), (s.yaw = v[4]);
    s.net = { x: v[1], y: v[2], z: v[3], yaw: v[4] };
    s.pitch = v[5];
    s.roll = v[6];
    Object.assign(s.b, { vx: v[7], vy: v[8], vz: v[9] });
    s.boost = !!v[10];
    if (!this.host) s.hp = v[11];
  }
  /** where somebody else says they are */
  private place(a: Actor, q: number[]) {
    const far = !a.net || Math.hypot(q[1] - a.b.x, q[3] - a.b.z) > 8 || Math.abs(q[2] - a.b.y) > 10;
    a.net = { x: q[1], y: q[2], z: q[3], yaw: q[7], pitch: q[8] };
    if (far) (a.b.x = q[1]), (a.b.y = q[2]), (a.b.z = q[3]);
    a.b.vx = q[4];
    a.b.vy = q[5];
    a.b.vz = q[6];
    const f = q[9], air = (f >> 6) & 3;
    a.roped = !!(f & 256);
    if (!this.host || !a.down) a.lifting = q[16] ?? 0;
    a.lift = q[17] ?? 0;
    a.b.ground = !!(f & 1);
    a.crouch = !!(f & 2);
    a.slide = f & 4 ? 0.5 : 0;
    a.aim = !!(f & 8);
    a.build = !!(f & 16);
    a.swim = !!(f & 32);
    if (a.air !== air) this.g.snd.play(air === 2 ? 'kite' : 'whoosh', [a.b.x, a.b.y, a.b.z]);
    a.air = air;
    const h = HELD[q[10]] ?? 'axe', w = this.heldBy.get(a.id);
    // (others' pockets aren't known here: just what is in their hands)
    if (!a.mine && (!w || w.h !== h || w.tier !== q[11]) && !(this.host && a.slot?.id === h)) {
      this.heldBy.set(a.id, { h, tier: q[11] });
      if (h === 'axe') a.cur = 0;
      else (a.cur = 1), (a.slots[0] = { id: h, tier: q[11], mag: 1, n: 1 });
    }
    a.reload = q[12];
    a.swing = q[13];
    a.use = q[14];
    a.emote = EMOTE_IDS[q[15] - 1] ?? '';
  }
  update(dt: number) {
    const m = this.g.m;
    if (!m) return;
    for (const s of m.skiffs) {
      const n = s.net, d = s.seats[0] === null ? null : m.byId.get(s.seats[0]);
      if (!n || (d?.mine ?? this.host)) continue;
      n.x += s.b.vx * dt;
      n.z += s.b.vz * dt;
      const k = 1 - Math.exp(-13 * dt);
      s.b.x += (n.x - s.b.x) * k;
      s.b.y += (n.y - s.b.y) * k;
      s.b.z += (n.z - s.b.z) * k;
      s.yaw += angDiff(n.yaw, s.yaw) * k;
    }
    for (const a of m.actors) {
      const n = a.net;
      if (!n || a.mine || !a.alive || a.ride) continue;
      // carried on along their way, and eased onto where they were last heard from
      n.x += a.b.vx * dt;
      n.z += a.b.vz * dt;
      if (!a.b.ground) n.y += a.b.vy * dt;
      const k = 1 - Math.exp(-14 * dt);
      a.b.x += (n.x - a.b.x) * k;
      a.b.y += (n.y - a.b.y) * k;
      a.b.z += (n.z - a.b.z) * k;
      a.yaw += angDiff(n.yaw, a.yaw) * k;
      a.pitch += (n.pitch - a.pitch) * k;
      if (a.air === 3) {
        const f = m.ferryAt();
        (a.b.x = n.x = f.x), (a.b.y = n.y = f.y - 3), (a.b.z = n.z = f.z);
      }
    }
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 1 / 13;
    this.beat++;
    if (!this.host) {
      const me = this.g.me;
      if (this.up && me?.alive) {
        const v = me.ride && me.seat === 0 ? m.aboard(me) : null;
        this.send(this.up, { t: 'me', a: pack(me), ...(v ? { v: packV(v) } : {}), ...(this.beat % 10 === 0 ? { b: { s: me.slots, a: me.ammo, m: me.mats, g: me.gold } } : {}) });
      }
      return;
    }
    const packed = new Map<number, number[]>(), boats = m.skiffs.filter((s) => s.seats[0] !== null || Math.abs(s.b.vx) + Math.abs(s.b.vz) > 0.3 || (this.beat + s.id) % 26 === 0).map(packV);
    for (const [c, who] of this.lines) {
      const me = m.byId.get(who.id), list: number[][] = [];
      for (const a of m.actors) {
        if (!a.alive || a.id === who.id || (a.air === 3 && this.beat % 6)) continue;
        // those a long way from them are told of less often
        const d = me ? Math.hypot(a.b.x - me.b.x, a.b.z - me.b.z) : 0, every = d > 240 ? 8 : d > 110 ? 3 : 1;
        if ((this.beat + a.id) % every) continue;
        list.push(packed.get(a.id) ?? packed.set(a.id, pack(a)).get(a.id)!);
      }
      this.send(c, { t: 'now', a: list, ...(this.beat % 4 === 0 ? { z: { ...m.zone }, f: r2(m.ferry.t) } : {}), ...(boats.length ? { v: boats } : {}) });
    }
  }
  close() {
    this.done = true;
    this.peer?.destroy();
    this.peer = null;
    this.lines.clear();
  }
}
