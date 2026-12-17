import RealPeer, { type DataConnection as RealConn } from 'peerjs';

/**
 * Online play's connections, for every game. In the PeerJS shape the games were written against (a Peer
 * with 'open', 'connection' and 'error'; connections with 'open', 'data' and 'close'), with two ways
 * through:
 *
 *  - direct, browser to browser over WebRTC (PeerJS's public broker introduces them): the quickest, and
 *    what home networks get;
 *  - through the room server (feeds/rooms.js, the same server as Sports Hub Live, on /room/): plain
 *    WebSockets over HTTPS, for networks that won't let two browsers link up (schools, offices, managed
 *    Chromebooks where WebRTC is switched off or has no way out). Every message goes up to the server and
 *    back down.
 *
 * A host is on both at once. A guest tries direct first, and moves to the room server if that hasn't
 * opened within a few seconds (or can't start at all). Either way the game sees the same connection.
 * `?link=relay` skips the direct way (for tests).
 */

type Fn = (...a: any[]) => void;
const STICKY = new Set(['open', 'close']);

class Emitter {
  private ls = new Map<string, Fn[]>();
  private fired = new Map<string, unknown[]>();
  on(ev: string, fn: Fn): this {
    (this.ls.get(ev) ?? this.ls.set(ev, []).get(ev)!).push(fn);
    // (an 'open' or 'close' that happened before anyone listened still reaches a late listener)
    const was = this.fired.get(ev);
    if (was) queueMicrotask(() => fn(...was));
    return this;
  }
  off(ev: string, fn?: Fn): this {
    if (!fn) this.ls.delete(ev);
    else this.ls.set(ev, (this.ls.get(ev) ?? []).filter((f) => f !== fn));
    return this;
  }
  protected emit(ev: string, ...a: unknown[]) {
    if (STICKY.has(ev)) this.fired.set(ev, a);
    for (const f of [...(this.ls.get(ev) ?? [])]) {
      try {
        f(...a);
      } catch (e) {
        console.error(e);
      }
    }
  }
}

export interface ConnectOptions {
  label?: string;
  reliable?: boolean;
  serialization?: string;
}

export interface DataConnection {
  readonly peer: string;
  readonly label: string;
  readonly open: boolean;
  readonly reliable: boolean;
  readonly serialization: string;
  /** the direct link's own connection (none through the room server) */
  readonly peerConnection: RTCPeerConnection | undefined;
  /** 'direct' or 'relay' (while it's being worked out: 'direct') */
  readonly via: 'direct' | 'relay';
  on(ev: 'open' | 'close', fn: () => void): this;
  on(ev: 'data', fn: (d: unknown) => void): this;
  on(ev: 'error', fn: (e: Error) => void): this;
  send(d: unknown): void;
  close(): void;
}

// ------------------------------------------------------------------ where the room server is

const LIST = 'https://gist.githubusercontent.com/reidwcoleman/de99510cf8503c12d8bbb44466f3d2ee/raw/feeds.json';
const BACKUP = 'wss://sports-hub-feeds-376931210745.us-central1.run.app/room/';
const q = new URLSearchParams(location.search);
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
/** (tests: ?relay=ws://localhost:5399/room/, on a local page only) */
const FORCED = LOCAL && q.get('relay') ? [q.get('relay')!] : null;
export const RELAY_ONLY = q.get('link') === 'relay';

const timed = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const answers = async (room: string) => {
  const r = await timed(fetch(room.replace(/^ws/, 'http').replace(/room\/$/, ''), { cache: 'no-store' }), 5000);
  return r.ok && (await r.json()).ok === true;
};
interface Relays {
  /** the home addresses that answer now */
  home: string[];
  /** the paid backup, when it answers (and is under its monthly cap) */
  backup: string | null;
}
let found: { at: number; p: Promise<Relays> } | null = null;
/** the room servers that answer, looked up at most once a minute */
export function relays(): Promise<Relays> {
  if (FORCED) return Promise.resolve({ home: FORCED, backup: null });
  if (found && Date.now() - found.at < 60e3) return found.p;
  // (the backup asked at the same time as the list, not after it: on a slow school network the two in a
  // row could take longer than a guest waits)
  const back = answers(BACKUP).catch(() => false);
  const p = (async () => {
    let home: string[] = [];
    try {
      const d = (await (await timed(fetch(LIST + '?v=' + Math.floor(Date.now() / 20000), { cache: 'no-store' }), 6000)).json()) as { feeds?: unknown };
      const list = (Array.isArray(d.feeds) ? d.feeds : []).filter((u): u is string => typeof u === 'string' && /^wss:\/\/[a-z0-9.-]+\/feed\/$/.test(u)).map((u) => u.replace(/feed\/$/, 'room/'));
      const ok = await Promise.all(list.map((u) => answers(u).catch(() => false)));
      home = list.filter((_, i) => ok[i]);
    } catch {
      /* the list can't be read from here */
    }
    const backup = (await back) ? BACKUP : null;
    return { home, backup };
  })();
  const me = (found = { at: Date.now(), p });
  // (nothing answered: a moment's trouble, most likely. Not kept, so the next try asks again)
  void p.then((r) => {
    if (!r.home.length && !r.backup && found === me) found = null;
  });
  return p;
}

// ------------------------------------------------------------------ a connection

class Link extends Emitter implements DataConnection {
  open = false;
  via: 'direct' | 'relay' = 'direct';
  private real: RealConn | null = null;
  private ws: WebSocket | null = null;
  private done = false;
  /** quiet: replaced by a newer connection, or a direct try that was given up on */
  retired = false;
  /** a guest's first direct try, still being tried: its failing is the cue for the room server, not the end */
  trying = false;
  private warned = false;
  readonly reliable: boolean;
  readonly serialization: string;

  constructor(
    readonly peer: string,
    readonly label: string,
    o: ConnectOptions,
  ) {
    super();
    this.reliable = o.reliable ?? true;
    this.serialization = o.serialization ?? 'binary';
  }

  get peerConnection() {
    return (this.real?.peerConnection as RTCPeerConnection | undefined) ?? undefined;
  }

  useReal(c: RealConn) {
    this.real = c;
    this.via = 'direct';
    c.on('open', () => {
      if (this.retired || this.done) return;
      this.open = true;
      console.info(`[link] ${this.label} open, direct`);
      this.emit('open');
    });
    c.on('data', (d) => !this.retired && this.emit('data', d));
    c.on('close', () => !(this.trying && !this.open) && this.ended());
    c.on('error', (e) => !this.retired && !(this.trying && !this.open) && this.emit('error', e));
  }

  /** a room-server line; `ready`: already through to the other end (the host's side) */
  useWs(ws: WebSocket, ready: boolean) {
    this.ws = ws;
    this.via = 'relay';
    ws.binaryType = 'arraybuffer';
    const up = () => {
      if (this.open || this.retired || this.done) return;
      this.open = true;
      console.info(`[link] ${this.label} open, through the room server`);
      this.emit('open');
    };
    if (ready) {
      if (ws.readyState === WebSocket.OPEN) up();
      else ws.addEventListener('open', up);
    }
    ws.addEventListener('message', (e) => {
      if (this.retired) return;
      const d = e.data;
      if (typeof d === 'string') {
        if (d.charCodeAt(0) === 0) {
          if (d === '\0open') up();
          return;
        }
        if (this.serialization === 'json') {
          try {
            this.emit('data', JSON.parse(d));
          } catch {
            /* not ours */
          }
        } else this.emit('data', d);
      } else this.emit('data', d);
    });
    ws.addEventListener('close', () => this.ended());
    ws.addEventListener('error', () => !this.retired && this.emit('error', new Error('relay')));
  }

  /** stop using the direct try without telling anyone */
  dropReal() {
    const c = this.real;
    this.real = null;
    if (c) {
      c.removeAllListeners();
      try {
        c.close();
      } catch {
        /* never opened */
      }
    }
  }

  private ended() {
    if (this.done) return;
    this.done = true;
    this.open = false;
    if (!this.retired) this.emit('close');
  }

  send(d: unknown) {
    if (!this.open) return;
    if (this.real) {
      // (a big party: one friend's link backing up must neither hold up nor break the sends to the rest. An
      // unreliable line drops the oldest news when its queue is long; a send the browser refuses, a line
      // closing, is let go: its close tells the game)
      const dc = (this.real as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
      if (!this.reliable && dc && dc.bufferedAmount > 256 * 1024) return;
      try {
        this.real.send(d);
      } catch (e) {
        if (!this.warned) console.warn('[link] send', (e as Error).message);
        this.warned = true;
      }
      return;
    }
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // (an unreliable line behaves like one: on a slow link the oldest news isn't worth queueing; a
    // game's states are ~1 KB, so 32 KB is about a second of them)
    if (!this.reliable && ws.bufferedAmount > 32 * 1024) return;
    try {
      if (this.serialization === 'json') ws.send(JSON.stringify(d));
      else ws.send(d as ArrayBuffer | string | Blob);
    } catch (e) {
      if (!this.warned) console.warn('[link] send', (e as Error).message);
      this.warned = true;
    }
  }

  close() {
    this.real?.close();
    this.ws?.close();
    this.ended();
  }

  retire() {
    this.retired = true;
    this.close();
  }
}

// ------------------------------------------------------------------ a peer

export interface PeerOptions {
  config?: RTCConfiguration;
  debug?: number;
}

type PeerError = Error & { type: string };
const err = (type: string, msg: string): PeerError => Object.assign(new Error(msg), { type });
const rid = () => 'p' + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');

/** how long a guest gives the direct way before using the room server */
const DIRECT_MS = 5000;

export default class Peer extends Emitter {
  readonly id: string;
  private real: RealPeer | null = null;
  private realOpen = false;
  private realFailed = false;
  private hosting: boolean;
  private opened = false;
  private dead = false;
  private lines: WebSocket[] = [];
  private links = new Set<Link>();
  private active = new Map<string, Link>();
  /** per host: how this guest reaches it */
  private routes = new Map<string, 'direct' | 'relay' | Promise<'direct' | 'relay'>>();
  private relayFor = new Map<string, string>();
  private probes = new Set<(why: string, peer?: string) => void>();
  private relayFailed = false;

  constructor(id: string, opts?: PeerOptions);
  constructor(opts?: PeerOptions);
  constructor(a?: string | PeerOptions, b?: PeerOptions) {
    super();
    this.hosting = typeof a === 'string';
    this.id = typeof a === 'string' ? a : rid();
    const opts = (typeof a === 'string' ? b : a) ?? {};
    const rtc = typeof RTCPeerConnection !== 'undefined' && !RELAY_ONLY;
    if (rtc) {
      try {
        this.real = new RealPeer(this.id, { config: opts.config, debug: opts.debug ?? 1 });
        this.real.on('open', () => {
          this.realOpen = true;
          this.opened1();
        });
        this.real.on('error', (e: Error & { type?: string }) => this.realError(e));
        this.real.on('disconnected', () => setTimeout(() => this.real && !this.real.destroyed && !this.dead && this.real.reconnect(), 1000));
        this.real.on('connection', (c) => this.incoming(c));
      } catch {
        this.realFailed = true;
      }
    } else this.realFailed = true;
    if (this.hosting) this.listen();
    // (a guest needs no line of its own to start: it's open once the broker has it, or a moment later anyway)
    else setTimeout(() => this.opened1(), this.realFailed ? 0 : 2500);
  }

  get destroyed() {
    return this.dead;
  }

  /** whether it's reachable yet (by the broker or the room server) */
  get open() {
    return this.opened && !this.dead;
  }

  on(ev: 'open', fn: (id: string) => void): this;
  on(ev: 'connection', fn: (c: DataConnection) => void): this;
  on(ev: 'error', fn: (e: Error & { type?: string }) => void): this;
  on(ev: string, fn: Fn): this;
  on(ev: string, fn: Fn): this {
    return super.on(ev, fn);
  }

  private opened1() {
    if (this.opened || this.dead) return;
    this.opened = true;
    this.emit('open', this.id);
  }

  private realError(e: Error & { type?: string }) {
    const t = e.type ?? 'error';
    console.warn('[link] direct', t, e.message);
    if (this.hosting) {
      // (the code is someone else's on the broker: a new code, whatever the room server says)
      if (t === 'unavailable-id') return this.emit('error', err(t, e.message));
      if (!this.realOpen) this.realFailed = true;
      if (this.relayFailed && !this.opened) this.emit('error', err(t, e.message));
      return;
    }
    if (!this.realOpen) this.realFailed = true;
    // (a guest's direct try that the broker says can't happen: straight on to the room server)
    for (const p of [...this.probes]) p(t, e.message);
  }

  // ---------------------------------------------------------------- the host's side

  private async listen() {
    const r = await relays();
    if (this.dead) return;
    // (the paid backup only while no home address answers: a host on it holds it open the whole time)
    const list = r.home.length ? r.home : r.backup ? [r.backup] : [];
    if (!list.length) {
      this.relayFailed = true;
      console.warn('[link] no room server answers');
      if (this.realFailed && !this.opened) this.emit('error', err('network', 'no way to host'));
      // (asked again in a while: a host the room server missed once can't be reached from a school's
      // network at all, so keep looking while the room is open)
      else setTimeout(() => this.listen(), 20000);
      return;
    }
    let failed = 0;
    for (const base of list) this.line(base, () => ++failed === list.length);
  }

  private line(base: string, allFailed: () => boolean, tries = 0) {
    if (this.dead) return;
    const ws = new WebSocket(`${base}?host=${encodeURIComponent(this.id)}`);
    let ready = false;
    this.lines.push(ws);
    ws.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || e.data.charCodeAt(0) !== 0) return;
      const [op, cid, from, label, ser] = e.data.slice(1).split(' ');
      if (op === 'ready') {
        ready = true;
        tries = 0;
        this.opened1();
      } else if (op === 'conn' && cid && from && label) this.accept(base, cid, from, label, ser || 'json');
    });
    ws.addEventListener('close', (e) => {
      this.lines = this.lines.filter((x) => x !== ws);
      if (this.dead) return;
      if (!ready && tries >= 2 && e.code !== 4009) {
        if (allFailed()) {
          this.relayFailed = true;
          if (this.realFailed && !this.opened) this.emit('error', err('network', 'no way to host'));
          else setTimeout(() => this.listen(), 30000);
        }
        return;
      }
      // (dropped, or our own old line not yet cleared away: back on in a moment)
      setTimeout(() => this.line(base, allFailed, tries + 1), e.code === 4009 ? 3000 : Math.min(15000, 1500 * (tries + 1)));
    });
  }

  private accept(base: string, cid: string, from: string, label: string, ser: string) {
    // (the games' binary lines are their unreliable ones: the states, many a second)
    const link = new Link(from, label, { serialization: ser, reliable: ser === 'json' });
    link.useWs(new WebSocket(`${base}?accept=${encodeURIComponent(cid)}`), true);
    this.hand(link);
  }

  private incoming(c: RealConn) {
    const link = new Link(c.peer, c.label, { serialization: c.serialization, reliable: c.reliable });
    link.useReal(c);
    // (the game hears of a direct link once it works: a guest that gave up on it comes in by the room server
    // instead, and a half-made direct link closing must not count as that guest leaving)
    c.on('open', () => this.hand(link));
  }

  private hand(link: Link) {
    if (this.dead) return link.close();
    const key = link.peer + '|' + link.label;
    const old = this.active.get(key);
    if (old && old !== link) old.retire();
    this.active.set(key, link);
    this.links.add(link);
    link.on('close', () => {
      this.links.delete(link);
      if (this.active.get(key) === link) this.active.delete(key);
    });
    this.emit('connection', link);
  }

  // ---------------------------------------------------------------- the guest's side

  connect(to: string, o: ConnectOptions = {}): DataConnection {
    const link = new Link(to, o.label ?? 'x', o);
    this.links.add(link);
    link.on('close', () => this.links.delete(link));
    const go = (r: 'direct' | 'relay') => (r === 'direct' && this.real ? link.useReal(this.real.connect(to, o as never)) : this.viaRelay(link, to));
    const st = this.routes.get(to);
    if (st === 'direct' || st === 'relay') go(st);
    else if (st) st.then(go);
    else if (!this.real || this.realFailed || !this.realOpen) {
      this.routes.set(to, 'relay');
      go('relay');
    } else {
      // the first link to this host finds the way: direct if it opens soon, else the room server
      const p = new Promise<'direct' | 'relay'>((res) => {
        const c = this.real!.connect(to, o as never);
        link.trying = true;
        link.useReal(c);
        let settled = false;
        const settle = (r: 'direct' | 'relay', why = '') => {
          if (settled) return;
          settled = true;
          link.trying = false;
          clearTimeout(t);
          this.probes.delete(probe);
          if (r === 'relay') {
            console.warn('[link] direct didn\'t open' + (why ? ` (${why})` : '') + ': using the room server');
            link.dropReal();
          }
          res(r);
        };
        const probe = (why: string, msg?: string) => {
          // ('peer-unavailable' names the peer it couldn't find)
          if (why !== 'peer-unavailable' || !msg || msg.includes(to)) settle('relay', why);
        };
        this.probes.add(probe);
        const t = setTimeout(() => settle('relay', 'slow'), DIRECT_MS);
        c.on('open', () => settle('direct'));
        c.on('error', () => settle('relay', 'error'));
        c.on('close', () => settle('relay', 'closed'));
      });
      this.routes.set(to, p);
      p.then((r) => {
        this.routes.set(to, r);
        if (r === 'relay') this.viaRelay(link, to);
      });
    }
    return link;
  }

  private async viaRelay(link: Link, to: string) {
    const r = await relays();
    if (this.dead) return;
    const known = this.relayFor.get(to);
    const list = known ? [known] : [...r.home, ...(r.backup ? [r.backup] : [])];
    let missing = false;
    for (const base of list) {
      const out = await new Promise<'open' | 'missing' | 'down'>((res) => {
        const ws = new WebSocket(`${base}?to=${encodeURIComponent(to)}&from=${encodeURIComponent(this.id)}&label=${encodeURIComponent(link.label)}&ser=${encodeURIComponent(link.serialization)}`);
        ws.binaryType = 'arraybuffer';
        const fail = (e: CloseEvent | Event) => {
          ws.removeEventListener('message', ok);
          res('code' in e && (e.code === 4004 || e.code === 4000) ? 'missing' : 'down');
        };
        const ok = (e: MessageEvent) => {
          if (e.data !== '\0open') return;
          ws.removeEventListener('message', ok);
          ws.removeEventListener('close', fail);
          link.useWs(ws, true);
          res('open');
        };
        ws.addEventListener('message', ok);
        ws.addEventListener('close', fail);
      });
      if (this.dead) return;
      if (out === 'open') {
        this.relayFor.set(to, base);
        return;
      }
      if (out === 'missing') missing = true;
    }
    if (this.dead) return;
    // no way through at all
    this.emit('error', missing ? err('peer-unavailable', `Could not connect to peer ${to}`) : err('network', 'no room server answers'));
  }

  /** forget how this guest reached a host (the next link finds the way afresh: direct, or the room server) */
  forget(to: string) {
    this.routes.delete(to);
    this.relayFor.delete(to);
  }

  reconnect() {
    /* (the direct side reconnects itself; the room server's lines too) */
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    for (const l of [...this.links]) l.close();
    for (const ws of this.lines) ws.close();
    this.lines = [];
    this.real?.destroy();
  }
}
