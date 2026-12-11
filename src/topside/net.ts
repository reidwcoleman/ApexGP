import Peer, { type DataConnection } from '../core/link.ts';
import type { Length } from './course.ts';

/**
 * Topside races between computers. The host's browser runs the room (who is in, the course seed, the
 * bots, the finish order); guests join with a 4-letter code. Each player moves their own climber and
 * sends where it is ~15 times a second; the host passes everyone's positions on. The connection is the
 * shared one every online game here uses (src/core/link.ts): browser to browser when the network allows,
 * through the room server when it doesn't (schools, managed Chromebooks). The host's member id is 'host'.
 */

const PREFIX = 'topside-v1-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
export const MAX_PLAYERS = 8;
export const COLORS = ['#ff5a5f', '#2ec4d6', '#ffb02e', '#a45cf2', '#4cb963', '#ff4f9e', '#3d8bf2', '#f2784b'];

export interface Member { id: string; name: string; color: string; bot?: boolean }
export interface Settings { length: Length; bots: number }
/** x, y, vx, vy, face, on the ground (0/1), stunned (0/1), finish time or -1 */
export type Pose = [number, number, number, number, number, number, number, number];

export type Msg =
  | { t: 'hello'; name: string }
  | { t: 'welcome'; id: string; members: Member[]; settings: Settings; playing: boolean }
  | { t: 'members'; members: Member[]; settings: Settings; playing: boolean }
  /** a race: the course, who's in it, and how long until GO (ms) */
  | { t: 'start'; seed: number; length: Length; roster: Member[]; go: number }
  /** my climber (guest → host) */
  | { t: 'me'; p: Pose }
  /** everyone's climbers (host → all) */
  | { t: 'poses'; p: Record<string, Pose> }
  /** I reached the top (guest → host), in seconds since GO */
  | { t: 'done'; time: number }
  /** the race is over: finish times (s) and best heights (m) */
  | { t: 'results'; times: Record<string, number>; heights: Record<string, number> }
  | { t: 'lobby' }
  | { t: 'kick'; why: string };

export const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');

export class RoomHost {
  readonly peer: Peer;
  readonly guests = new Map<string, DataConnection>();
  onMsg: (from: string, m: Msg) => void = () => {};
  onLeave: (id: string) => void = () => {};
  onOpen: () => void = () => {};
  onError: (e: string) => void = () => {};
  private opened = false;

  constructor(readonly code = makeCode()) {
    this.peer = new Peer(PREFIX + code, { config: { iceServers: ICE }, debug: 1 });
    this.peer.on('open', () => { this.opened = true; this.onOpen(); });
    this.peer.on('error', (e: Error & { type?: string }) => {
      console.warn('[party] host', e.type, e.message);
      if (e.type === 'unavailable-id') this.onError('taken');
      else if (!this.opened) this.onError(e.type ?? e.message);
    });
    this.peer.on('connection', (c) => {
      c.on('open', () => this.guests.set(c.peer, c));
      c.on('data', (d) => this.onMsg(c.peer, d as Msg));
      const drop = () => { if (this.guests.delete(c.peer)) this.onLeave(c.peer); };
      c.on('close', drop);
      c.on('error', drop);
    });
    this.peer.on('disconnected', () => setTimeout(() => !this.peer.destroyed && this.peer.reconnect(), 1000));
  }
  send(id: string, m: Msg) { const c = this.guests.get(id); if (c?.open) c.send(m); }
  broadcast(m: Msg) { for (const c of this.guests.values()) if (c.open) c.send(m); }
  kick(id: string, why: string) {
    this.send(id, { t: 'kick', why });
    setTimeout(() => { this.guests.get(id)?.close(); if (this.guests.delete(id)) this.onLeave(id); }, 300);
  }
  close() { this.peer.destroy(); }
}

export class RoomGuest {
  readonly peer: Peer;
  private conn: DataConnection | null = null;
  id = '';
  onMsg: (m: Msg) => void = () => {};
  onOpen: () => void = () => {};
  onClose: (why: string) => void = () => {};
  private closed = false;

  constructor(readonly code: string, name: string) {
    this.peer = new Peer({ config: { iceServers: ICE }, debug: 1 });
    const fail = setTimeout(() => this.close('Could not reach that party. Check the code, or the host may have left.'), 20000);
    this.peer.on('open', (id) => {
      this.id = id;
      const c = (this.conn = this.peer.connect(PREFIX + code.toUpperCase(), { label: 'ctl', reliable: true, serialization: 'json' }));
      c.on('open', () => { clearTimeout(fail); c.send({ t: 'hello', name } satisfies Msg); this.onOpen(); });
      c.on('data', (d) => { const m = d as Msg; if (m.t === 'kick') this.close(m.why); else this.onMsg(m); });
      c.on('close', () => this.close('The host ended the party.'));
    });
    this.peer.on('error', (e: Error & { type?: string }) => {
      console.warn('[party] guest', e.type, e.message);
      if (this.conn?.open) return;
      if (e.type === 'peer-unavailable') this.close(`No party with code ${code.toUpperCase()}.`);
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') this.close('Network trouble reaching the party.');
    });
  }
  send(m: Msg) { if (this.conn?.open) this.conn.send(m); }
  close(why = '') {
    if (this.closed) return;
    this.closed = true;
    this.peer.destroy();
    this.onClose(why);
  }
}
