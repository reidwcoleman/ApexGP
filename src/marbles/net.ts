import Peer, { type DataConnection } from '../core/link.ts';
import type { Outfit } from './bean.ts';

/**
 * Party play, peer to peer over WebRTC (PeerJS's public broker only introduces the browsers). The
 * host's browser runs the show: the bots, the clock the obstacles turn to, who finished where, who
 * is out. Everyone runs their own bean themselves (no lag on your own jumps) and sends where it is;
 * the host sends everyone everything. Two channels per guest: 'ctl' (reliable JSON: the lobby and
 * the show) and 'gm' (unreliable binary: bean states, 30 a second each way).
 *
 * A room is a 4-letter code; the host's peer id is PREFIX + code.
 */

// (v2: the bean states went compact; a v1 page and a v2 page can't read each other, so they don't meet)
const PREFIX = 'wobblemania-v2-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];
/** the most humans in a show (the rest of the 24 are bots) */
export const MAX_PLAYERS = 12;

export interface Member {
  /** 'host' or the guest's peer id */
  id: string;
  name: string;
  outfit: Outfit;
}

export interface NetContestant {
  id: number;
  name: string;
  outfit: Outfit;
  skill: number;
  style: string;
  owner: string;
  human: boolean;
}

export type CtlMsg =
  /** `back`: the peer id this browser had in the party before (a reconnect, or the tab reloaded) */
  | { t: 'hello'; name: string; outfit: Outfit; back?: string; have?: number }
  | { t: 'welcome'; id: string; members: Member[]; inShow: boolean }
  | { t: 'members'; members: Member[]; inShow: boolean }
  | { t: 'show'; roster: NetContestant[] }
  /** load round `idx`; `order`: the contestants' ids in grid order; `time`: the host's clock */
  | { t: 'round'; idx: number; order: number[]; slots: number; out: number[]; key: number; lineup?: string[]; late?: 1 }
  /** a guest has the round built */
  | { t: 'loaded' }
  /** the countdown: GO at host time `go` */
  | { t: 'count'; go: number }
  /** a finish (guest → host: mine crossed; host → all: its place) */
  | { t: 'fin'; id: number; place?: number }
  /** out of a survival round (guest → host: mine fell; host → all: it's out) */
  | { t: 'out'; id: number }
  /** the round is over: who goes through */
  | { t: 'end'; through: number[]; fins: [number, number][] }
  | { t: 'results' }
  | { t: 'champion' }
  /** a bean did something to someone else's (sent to the host, which passes it on to the owner) */
  | { t: 'shove'; id: number; kind: 'knock' | 'grab' | 'throw' | 'drop'; v: [number, number, number]; by?: number }
  | { t: 'lobby' }
  /** the team round: the host's floor (one digit a tile), and a paint bomb set off */
  | { t: 'tiles'; c: string }
  | { t: 'crumble'; k: number[]; at: number[] }
  | { t: 'splat'; k: number; id: number }
  /** Crown Keeper: who has it (-1: loose), where it lies, everyone's time */
  | { t: 'keep'; h: number; x: number; z: number; s: [number, number][]; how?: 'took' | 'stole'; k?: number; home?: boolean }
  /** Bean Cup: where the balls are, and the goals; a goal going in */
  | { t: 'cup'; s: number[]; a: number; b: number }
  | { t: 'goal'; team: number; by: number; own: boolean; ball: number; a: number; b: number; pts?: number }
  /** Bean Bowl: the announcer (the down and distance, how a play came out) */
  | { t: 'say'; a: string; b: string; big: boolean }
  /** Bean Bowl: my bean (it has the ball) throws it at a spot (guest → host) */
  | { t: 'pass'; id: number; x: number; z: number }
  /** Gate Crashers: a ball's gone through gate `g`, bean `id`'s, knocked in by `by`; it has `left` lives now (0: out) */
  | { t: 'gate'; g: number; id: number; by: number; left: number }
  /** a ghost (someone out of the show, flying on): where it is, and a BOO (its owner → the host → all) */
  | { t: 'ghost'; id: number; p: [number, number, number, number]; boo?: 1 }
  /** stars for a revive (guest → host: mine's coming back; host → all: this bean is back next round) */
  | { t: 'revive'; id: number }
  | { t: 'revived'; id: number }
  | { t: 'ping'; ts: number; ht: number; rtt: number }
  | { t: 'pong'; ts: number }
  | { t: 'kick'; why: string };

export const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');

// ---------------------------------------------------------------- bean states
/** floats per bean: id, pos, vel, yaw, flags, quat, progress */
export const STRIDE = 14;
/** flags: mode (2 bits), grounded, holding, held, fell, and this packet's events */
export const F = { GROUND: 4, HOLD: 8, HELD: 16, FELL: 32, HOP: 64, DIVE: 128, KNOCK: 256, GRAB: 512 } as const;
/** and above them, two bits for the power-up it has on (0 none; powers.ts) */
export const F_POWER = 10;
/** and one more: it's cheering (the G key) */
export const F_CHEER = 4096;

/**
 * The bean states on the wire. The game builds them as floats (STRIDE a bean, after a 4-float header);
 * they travel compact, 38 bytes a bean instead of 56: positions and progress stay full floats, the
 * velocity goes as centimetres a second and the orientation as 1/32767ths in 16 bits each, the id and
 * the flags as integers. With a dozen friends the host was sending ~40 KB a second to each of them.
 */
const HEAD = 12, ROW = 38;
export function packStates(f: Float32Array): ArrayBuffer {
  const n = Math.min(f[3], Math.floor((f.length - 4) / STRIDE));
  const out = new ArrayBuffer(HEAD + n * ROW);
  const v = new DataView(out);
  v.setUint8(0, f[0]);
  v.setUint8(1, n);
  v.setFloat32(4, f[1], true);
  v.setFloat32(8, f[2], true);
  const q16 = (x: number, k: number) => Math.max(-32767, Math.min(32767, Math.round(x * k)));
  for (let i = 0; i < n; i++) {
    const a = 4 + i * STRIDE, o = HEAD + i * ROW;
    v.setUint8(o, f[a]);
    v.setUint8(o + 1, 0);
    v.setUint16(o + 2, f[a + 8] & 0xffff, true);
    v.setFloat32(o + 4, f[a + 1], true);
    v.setFloat32(o + 8, f[a + 2], true);
    v.setFloat32(o + 12, f[a + 3], true);
    v.setInt16(o + 16, q16(f[a + 4], 100), true);
    v.setInt16(o + 18, q16(f[a + 5], 100), true);
    v.setInt16(o + 20, q16(f[a + 6], 100), true);
    v.setFloat32(o + 22, f[a + 7], true);
    v.setInt16(o + 26, q16(f[a + 9], 32767), true);
    v.setInt16(o + 28, q16(f[a + 10], 32767), true);
    v.setInt16(o + 30, q16(f[a + 11], 32767), true);
    v.setInt16(o + 32, q16(f[a + 12], 32767), true);
    v.setFloat32(o + 34, f[a + 13], true);
  }
  return out;
}
/** back to the floats the game reads (null: not a states packet) */
export function unpackStates(b: ArrayBuffer): Float32Array | null {
  if (b.byteLength < HEAD) return null;
  const v = new DataView(b);
  const n = Math.min(v.getUint8(1), Math.floor((b.byteLength - HEAD) / ROW));
  const f = new Float32Array(4 + n * STRIDE);
  f[0] = v.getUint8(0);
  f[1] = v.getFloat32(4, true);
  f[2] = v.getFloat32(8, true);
  f[3] = n;
  for (let i = 0; i < n; i++) {
    const a = 4 + i * STRIDE, o = HEAD + i * ROW;
    f[a] = v.getUint8(o);
    f[a + 8] = v.getUint16(o + 2, true);
    f[a + 1] = v.getFloat32(o + 4, true);
    f[a + 2] = v.getFloat32(o + 8, true);
    f[a + 3] = v.getFloat32(o + 12, true);
    f[a + 4] = v.getInt16(o + 16, true) / 100;
    f[a + 5] = v.getInt16(o + 18, true) / 100;
    f[a + 6] = v.getInt16(o + 20, true) / 100;
    f[a + 7] = v.getFloat32(o + 22, true);
    f[a + 9] = v.getInt16(o + 26, true) / 32767;
    f[a + 10] = v.getInt16(o + 28, true) / 32767;
    f[a + 11] = v.getInt16(o + 30, true) / 32767;
    f[a + 12] = v.getInt16(o + 32, true) / 32767;
    f[a + 13] = v.getFloat32(o + 34, true);
  }
  return f;
}

function toBuf(d: unknown): ArrayBuffer | null {
  if (d instanceof ArrayBuffer) return d;
  if (ArrayBuffer.isView(d)) return d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer;
  return null;
}

// ---------------------------------------------------------------- host
interface Guest {
  id: string;
  ctl: DataConnection | null;
  gm: DataConnection | null;
  ping: number;
  /** when the host last heard from it (performance.now() ms) */
  heard: number;
  /** when its line went quiet or closed (0: it's here) */
  lost: number;
}

/** how long a guest may be silent before it counts as gone quiet, and how long it then has to come back */
const QUIET_MS = 6000;
const GRACE_MS = 60000;

export class PartyHost {
  readonly peer: Peer;
  readonly guests = new Map<string, Guest>();
  onCtl: (from: string, m: CtlMsg) => void = () => {};
  onState: (from: string, s: Float32Array) => void = () => {};
  onJoin: (id: string) => void = () => {};
  onLeave: (id: string) => void = () => {};
  /** a guest's line went quiet (true) or it's back (false): its bean waits for it */
  onLost: (id: string, lost: boolean) => void = () => {};
  onOpen: () => void = () => {};
  onError: (e: string) => void = () => {};
  /** the host's clock (the show's world time), for the pings */
  clock: () => number = () => 0;
  private timer: number;
  private opened = false;

  constructor(readonly code = makeCode()) {
    this.peer = new Peer(PREFIX + code, { config: { iceServers: ICE }, debug: 1 });
    this.peer.on('open', () => {
      this.opened = true;
      this.onOpen();
    });
    this.peer.on('error', (e: Error & { type?: string }) => {
      console.warn('[party] host', e.type, e.message);
      // (once the party is open, losing the broker or one guest's link doesn't end it)
      if (e.type === 'unavailable-id') this.onError('taken');
      else if (!this.opened) this.onError(e.type ?? e.message);
    });
    this.peer.on('connection', (c) => this.accept(c));
    this.peer.on('disconnected', () => setTimeout(() => !this.peer.destroyed && this.peer.reconnect(), 1000));
    this.timer = window.setInterval(() => this.ping(), 1000);
  }

  private guest(id: string): Guest {
    let g = this.guests.get(id);
    if (!g) this.guests.set(id, (g = { id, ctl: null, gm: null, ping: 0, heard: performance.now(), lost: 0 }));
    return g;
  }

  private accept(c: DataConnection) {
    const g = this.guest(c.peer);
    if (c.label === 'gm') {
      g.gm = c;
      c.on('data', (d) => {
        const b = toBuf(d);
        const f = b ? unpackStates(b) : null;
        if (f) this.onState(c.peer, f);
      });
      return;
    }
    g.ctl = c;
    c.on('open', () => {
      g.heard = performance.now();
      if (g.lost) {
        g.lost = 0;
        this.onLost(g.id, false);
      }
      this.onJoin(c.peer);
    });
    c.on('data', (d) => {
      const m = d as CtlMsg;
      g.heard = performance.now();
      if (m.t === 'pong') g.ping = performance.now() - m.ts;
      else this.onCtl(c.peer, m);
    });
    // (a line closing isn't the guest leaving: a Chromebook's wifi blinks, a tab sleeps. It has a while to come back)
    c.on('close', () => g.ctl === c && this.quiet(g));
    c.on('error', () => g.ctl === c && this.quiet(g));
  }

  private quiet(g: Guest) {
    if (g.lost || !this.guests.has(g.id)) return;
    g.lost = performance.now();
    console.warn('[party] guest went quiet', g.id);
    this.onLost(g.id, true);
  }

  /** gone for good */
  private drop(id: string) {
    const g = this.guests.get(id);
    if (!g) return;
    this.guests.delete(id);
    g.ctl?.close();
    g.gm?.close();
    this.onLeave(id);
  }

  /** whether `old` may be taken over by a reloaded tab: it's gone quiet (a live one is someone else's) */
  vacant(old: string) {
    const g = this.guests.get(old);
    return !g || !!g.lost || !g.ctl?.open;
  }

  /** the browser that was `old` is back as `id` (its tab reloaded): its old line is let go quietly */
  rename(old: string, id: string) {
    const g = this.guests.get(old);
    if (!g || old === id) return;
    this.guests.delete(old);
    g.ctl?.close();
    g.gm?.close();
  }

  kick(id: string, why: string) {
    this.send(id, { t: 'kick', why });
    setTimeout(() => this.drop(id), 300);
  }

  private ping() {
    const now = performance.now();
    for (const g of [...this.guests.values()]) {
      if (!g.lost && now - g.heard > QUIET_MS) this.quiet(g);
      if (g.lost && now - g.lost > GRACE_MS) {
        this.drop(g.id);
        continue;
      }
      if (g.ctl?.open) g.ctl.send({ t: 'ping', ts: now, ht: this.clock(), rtt: g.ping / 1000 } satisfies CtlMsg);
    }
  }

  /** whether a guest's line is up */
  here(id: string) {
    const g = this.guests.get(id);
    return !!g && !g.lost && !!g.ctl?.open;
  }

  send(id: string, m: CtlMsg) {
    const g = this.guests.get(id);
    if (g?.ctl?.open) g.ctl.send(m);
  }

  broadcast(m: CtlMsg) {
    for (const g of this.guests.values()) if (g.ctl?.open) g.ctl.send(m);
  }

  /** every bean's state to every guest */
  states(buf: Float32Array) {
    const out = packStates(buf);
    for (const g of this.guests.values()) if (g.gm?.open) g.gm.send(out);
  }

  close() {
    clearInterval(this.timer);
    this.peer.destroy();
  }
}

// ---------------------------------------------------------------- guest
/** the peer id this tab had in a party (so a reload comes back as the same bean) */
const backKey = (code: string) => 'wobble-back-' + code.toUpperCase();

export class PartyGuest {
  readonly peer: Peer;
  private ctl: DataConnection | null = null;
  private gm: DataConnection | null = null;
  id = '';
  onCtl: (m: CtlMsg) => void = () => {};
  onState: (s: Float32Array) => void = () => {};
  onOpen: () => void = () => {};
  onClose: (why: string) => void = () => {};
  /** the round this browser has built (its key; -1: none), told to the host on getting back in */
  have: () => number = () => -1;
  /** the line to the host went quiet (true; it's being got back) or it's back (false) */
  onLost: (lost: boolean) => void = () => {};
  /** the host's clock minus ours (performance.now() seconds), smoothed; and the round trip */
  offset = NaN;
  rtt = 0.1;
  private closed = false;
  private welcomed = false;
  private heard = 0;
  private lost = 0;
  private tries = 0;
  private timer = 0;
  private readonly host: string;

  constructor(
    readonly code: string,
    private readonly hello: { name: string; outfit: Outfit },
  ) {
    this.host = PREFIX + code.toUpperCase();
    this.peer = new Peer({ config: { iceServers: ICE }, debug: 1 });
    // (a guest on a slow Chromebook or a locked-down network can take a while: the direct try, then the room server)
    setTimeout(() => !this.welcomed && this.close('Could not reach that party. Check the code, or the host may have left.'), 30000);
    this.peer.on('open', (id) => {
      this.id = id;
      this.lines();
      this.timer = window.setInterval(() => this.watch(), 1000);
    });
    this.peer.on('error', (e: Error & { type?: string }) => {
      console.warn('[party] guest', e.type, e.message);
      // (once in, the broker going away doesn't matter: the link to the host is direct; and while getting
      // back in, the watch decides when to give up)
      if (this.welcomed || this.ctl?.open) return;
      if (e.type === 'peer-unavailable') this.close(`No party with code ${code.toUpperCase()}.`);
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') this.close('Network trouble reaching the party server.');
    });
  }

  /** (re)opens the two lines to the host */
  private lines() {
    const old = [this.ctl, this.gm];
    this.ctl = this.gm = null;
    for (const c of old) c?.close();
    const ctl = (this.ctl = this.peer.connect(this.host, { label: 'ctl', reliable: true, serialization: 'json' }));
    const gm = (this.gm = this.peer.connect(this.host, { label: 'gm', reliable: false, serialization: 'raw' }));
    ctl.on('open', () => {
      if (this.ctl !== ctl) return;
      this.heard = performance.now();
      let back: string | undefined;
      try {
        back = sessionStorage.getItem(backKey(this.code)) ?? undefined;
        sessionStorage.setItem(backKey(this.code), this.id);
      } catch {
        /* no storage */
      }
      // (a reconnect keeps the peer id, so the host knows it; a reloaded tab says who it was)
      ctl.send({ t: 'hello', ...this.hello, ...(back && back !== this.id ? { back } : {}), have: this.have() } satisfies CtlMsg);
      if (this.lost) {
        this.lost = 0;
        this.tries = 0;
        console.info('[party] back in');
        this.onLost(false);
      } else this.onOpen();
    });
    ctl.on('data', (d) => {
      if (this.ctl !== ctl) return;
      this.heard = performance.now();
      const m = d as CtlMsg;
      if (m.t === 'ping') {
        ctl.send({ t: 'pong', ts: m.ts } satisfies CtlMsg);
        if (m.rtt > 0) this.rtt = Math.min(1, m.rtt);
        // (the host's clock as of the ping, plus half the last round trip)
        const est = m.ht + this.rtt / 2 - performance.now() / 1000;
        this.offset = Number.isNaN(this.offset) || Math.abs(est - this.offset) > 0.5 ? est : this.offset + (est - this.offset) * 0.2;
      } else if (m.t === 'kick') this.close(m.why);
      else {
        if (m.t === 'welcome') this.welcomed = true;
        this.onCtl(m);
      }
    });
    ctl.on('close', () => this.ctl === ctl && this.quiet());
    gm.on('data', (d) => {
      if (this.gm !== gm) return;
      const b = toBuf(d);
      const f = b ? unpackStates(b) : null;
      if (f) this.onState(f);
    });
  }

  private quiet() {
    if (this.closed) return;
    if (!this.welcomed) return this.close('The host left the party.');
    if (this.lost) return;
    this.lost = performance.now();
    this.tries = 0;
    console.warn('[party] lost the host: getting back in');
    this.onLost(true);
  }

  /** every second: a quiet line counts as lost, and a lost one is tried again every few seconds */
  private watch() {
    if (this.closed) return;
    const now = performance.now();
    if (this.welcomed && !this.lost && now - this.heard > QUIET_MS) this.quiet();
    if (!this.lost) return;
    if (now - this.lost > GRACE_MS - 2000) return this.close('Lost the connection to the party.');
    if (now - this.lost > 1500 + this.tries * 4000) {
      this.tries++;
      // (the way that worked may be the way that broke: found afresh)
      this.peer.forget(this.host);
      this.lines();
    }
  }

  /** the host's clock now (NaN until the first ping) */
  hostTime() {
    return performance.now() / 1000 + this.offset;
  }

  send(m: CtlMsg) {
    if (this.ctl?.open) this.ctl.send(m);
  }

  state(buf: Float32Array) {
    if (this.gm?.open) this.gm.send(packStates(buf));
  }

  /** whether it ever got into the party (a join that never did may be tried again) */
  get joined() {
    return this.welcomed;
  }

  close(why = '') {
    if (this.closed) return;
    this.closed = true;
    if (why) console.warn('[party] guest closed:', why);
    clearInterval(this.timer);
    this.peer.destroy();
    this.onClose(why);
  }
}
