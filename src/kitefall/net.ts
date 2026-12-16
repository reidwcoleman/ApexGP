import Peer, { type DataConnection } from '../core/link.ts';
import type { Act, Actor, Zone } from './match.ts';
import { angDiff } from './shared.ts';
import { ITEMS, WEAPONS } from './arms.ts';
import { prefs, type Game } from './game.ts';

/**
 * A crew of friends on one island. The host's browser runs the match (bots, loot, the squall, who was
 * hit); everyone moves themselves and says where they are. One reliable line per guest: what happened,
 * in order, and a dozen times a second where everybody is.
 */
const PREFIX = 'kitefall-v1-', ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MAX = 8;
const HELD = ['axe', ...Object.keys(WEAPONS), ...Object.keys(ITEMS)];
interface Mate { id: number; name: string; skin: string }
type Msg =
  | { t: 'hi'; name: string; skin: string }
  | { t: 'crew'; crew: Mate[]; you: number; busy: boolean }
  | { t: 'go'; seed: number; crew: Mate[]; n: number }
  | { t: 'act'; a: Act }
  | { t: 'now'; a: number[][]; z?: Zone; f?: number; l?: number }
  | { t: 'me'; a: number[] }
  | { t: 'over' }
  | { t: 'full' };
const r2 = (v: number) => Math.round(v * 100) / 100;
const pack = (a: Actor): number[] => [
  a.id, r2(a.b.x), r2(a.b.y), r2(a.b.z), r2(a.b.vx), r2(a.b.vy), r2(a.b.vz), r2(a.yaw), r2(a.pitch),
  (a.b.ground ? 1 : 0) | (a.crouch ? 2 : 0) | (a.slide > 0 ? 4 : 0) | (a.aim ? 8 : 0) | (a.build ? 16 : 0) | (a.swim ? 32 : 0) | (a.air << 6),
  Math.max(0, HELD.indexOf(a.held)), a.slot?.tier ?? 0, r2(a.reload), r2(a.swing), r2(a.use), a.emote ? ['wave', 'dance', 'cheer3', 'clap'].indexOf(a.emote) + 1 : 0,
];

export class Net {
  host: boolean;
  code: string;
  status = '';
  crew: Mate[] = [];
  private g: Game;
  private peer: Peer | null = null;
  private lines = new Map<DataConnection, Mate>();
  private up: DataConnection | null = null;
  private you = 1;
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
    this.crew = [{ id: 1, name: prefs.name || 'Skipper', skin: prefs.skin }];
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
      c.on('open', () => this.send(c, { t: 'hi', name: prefs.name || 'Sailor', skin: prefs.skin }));
      c.on('data', (d) => this.fromHost(d as Msg));
      c.on('close', () => this.gone());
    });
    p.on('error', () => fail('No crew answers to that code'));
    setTimeout(() => fail('No answer yet. Check the code with your friend'), 15000);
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
      Object.assign(this.crew[0], { name: prefs.name || 'Skipper', skin: prefs.skin });
      this.roll();
    } else if (this.up) this.send(this.up, { t: 'hi', name: prefs.name || 'Sailor', skin: prefs.skin });
  }
  private roll() {
    for (const [c, m] of this.lines) this.send(c, { t: 'crew', crew: this.crew, you: m.id, busy: !!this.g.m });
    this.redraw();
  }

  // ------------------------------------------------------------------------------- hosting
  private fromGuest(c: DataConnection, m: Msg) {
    const g = this.g, who = this.lines.get(c);
    if (m.t === 'hi') {
      const name = String(m.name).slice(0, 14) || 'Sailor', skin = g.cast.ids.includes(m.skin) ? m.skin : 'reed';
      if (who) Object.assign(who, { name, skin });
      else {
        if (this.crew.length >= MAX) return this.send(c, { t: 'full' });
        const q: Mate = { id: this.nextId++, name, skin };
        this.lines.set(c, q);
        this.crew.push(q);
        g.snd.play('bell');
      }
      return this.roll();
    }
    if (!who || !g.m) return;
    const a = g.m.byId.get(who.id);
    if (!a) return;
    if (m.t === 'me' && a.alive) this.place(a, m.a);
    else if (m.t === 'act') {
      const q = m.a as Act & { by?: number; id?: number };
      // (they speak only for themselves)
      if ('by' in q && q.by !== a.id && q.t !== 'hurt') return;
      if (q.t === 'heal' && q.id !== a.id) return;
      if (['place', 'edit', 'hitP', 'hitW', 'hurt', 'chest', 'take', 'drop', 'shot', 'shell', 'heal'].includes(q.t)) g.m.apply(q);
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
    const seed = Math.floor(Math.random() * 1e9), crew = this.crew.map((q) => ({ ...q }));
    this.all({ t: 'go', seed, crew, n: prefs.crew });
    this.clock = 0;
    this.g.begin(seed, crew, 1, true);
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
      this.status = '';
      if (m.busy && g.state === 'menu') this.status = 'They are ashore already. You sail with the next ferry';
      this.redraw();
    } else if (m.t === 'full') {
      this.status = 'That crew is full';
      this.redraw();
    } else if (m.t === 'go') {
      prefs.crew = m.n;
      g.begin(m.seed, m.crew, this.you, false);
      g.m!.ask = (a) => this.up && this.send(this.up, { t: 'act', a });
    } else if (!g.m) return;
    else if (m.t === 'act') g.m.hear(m.a);
    else if (m.t === 'over') g.m.over = true;
    else if (m.t === 'now') {
      for (const q of m.a) {
        const a = g.m.byId.get(q[0]);
        if (a && !a.mine && a.alive) this.place(a, q);
      }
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

  /** where somebody else says they are */
  private place(a: Actor, q: number[]) {
    const far = !a.net || Math.hypot(q[1] - a.b.x, q[3] - a.b.z) > 8 || Math.abs(q[2] - a.b.y) > 10;
    a.net = { x: q[1], y: q[2], z: q[3], yaw: q[7], pitch: q[8] };
    if (far) (a.b.x = q[1]), (a.b.y = q[2]), (a.b.z = q[3]);
    a.b.vx = q[4];
    a.b.vy = q[5];
    a.b.vz = q[6];
    const f = q[9], air = f >> 6;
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
    a.emote = ['', 'wave', 'dance', 'cheer3', 'clap'][q[15]] ?? '';
  }
  update(dt: number) {
    const m = this.g.m;
    if (!m) return;
    for (const a of m.actors) {
      const n = a.net;
      if (!n || a.mine || !a.alive) continue;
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
      if (this.up && me?.alive) this.send(this.up, { t: 'me', a: pack(me) });
      return;
    }
    const packed = new Map<number, number[]>();
    for (const [c, who] of this.lines) {
      const me = m.byId.get(who.id), list: number[][] = [];
      for (const a of m.actors) {
        if (!a.alive || a.id === who.id || (a.air === 3 && this.beat % 6)) continue;
        // those a long way from them are told of less often
        const d = me ? Math.hypot(a.b.x - me.b.x, a.b.z - me.b.z) : 0, every = d > 240 ? 8 : d > 110 ? 3 : 1;
        if ((this.beat + a.id) % every) continue;
        list.push(packed.get(a.id) ?? packed.set(a.id, pack(a)).get(a.id)!);
      }
      this.send(c, { t: 'now', a: list, ...(this.beat % 4 === 0 ? { z: { ...m.zone }, f: r2(m.ferry.t) } : {}) });
    }
  }
  close() {
    this.done = true;
    this.peer?.destroy();
    this.peer = null;
    this.lines.clear();
  }
}
