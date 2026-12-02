import Peer, { type DataConnection } from '../core/link.ts';

/**
 * Far Afield with friends, peer to peer over WebRTC (PeerJS's public broker only introduces the
 * browsers). The host's browser runs the room: who is in, the places, when a round starts and ends,
 * and everyone's guesses. One reliable JSON channel per guest. A room is a 4-letter code; the host's
 * peer id is PREFIX + code. The host plays too (its member id is 'host').
 */

const PREFIX = 'farafield-v1-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];
export const MAX_PLAYERS = 8;
export const COLORS = ['#e2553a', '#2f7de1', '#2b8a57', '#d6a20f', '#8a4bd6', '#e0478f', '#1aa3a3', '#7a5a3a'];

export interface Member { id: string; name: string; color: string }
/** mode: points (most points after the rounds) or royale (3 lives, the worst guess each round loses one);
 *  move: walk, still (no moving) or nmpz (no move, pan or zoom) */
export interface Settings { area: string; rounds: number; timer: number; mode?: 'points' | 'royale'; move?: 'walk' | 'still' | 'nmpz' }
export interface Pin { lat: number; lng: number }

export type Msg =
  | { t: 'hello'; name: string }
  | { t: 'welcome'; id: string; members: Member[]; settings: Settings; playing: boolean }
  | { t: 'members'; members: Member[]; settings: Settings; playing: boolean }
  /** a new game: the places (ids into locations.json) */
  | { t: 'game'; ids: (number | string)[]; settings: Settings; roster: Member[] }
  /** round `i` starts now; it ends at the latest `secs` seconds from now (0: no limit) */
  | { t: 'round'; i: number; secs: number }
  /** a guess (guest → host); the host tells everyone who has guessed, and when the rest must hurry */
  | { t: 'guess'; i: number; pin: Pin | null }
  | { t: 'guessed'; i: number; ids: string[]; hurry?: number }
  /** round `i` is over: every guess (by member id) */
  | { t: 'reveal'; i: number; pins: Record<string, Pin | null> }
  /** the game is over: show the podium */
  | { t: 'final' }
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
      console.warn('[farafield room] host', e.type, e.message);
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
    const fail = setTimeout(() => this.close('Could not reach that room. Check the code, or the host may have left.'), 15000);
    this.peer.on('open', (id) => {
      this.id = id;
      const c = (this.conn = this.peer.connect(PREFIX + code.toUpperCase(), { label: 'ctl', reliable: true, serialization: 'json' }));
      c.on('open', () => { clearTimeout(fail); c.send({ t: 'hello', name } satisfies Msg); this.onOpen(); });
      c.on('data', (d) => { const m = d as Msg; if (m.t === 'kick') this.close(m.why); else this.onMsg(m); });
      c.on('close', () => this.close('The host closed the room.'));
    });
    this.peer.on('error', (e: Error & { type?: string }) => {
      console.warn('[farafield room] guest', e.type, e.message);
      if (this.conn?.open) return;
      if (e.type === 'peer-unavailable') this.close(`No room with code ${code.toUpperCase()}.`);
      else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error') this.close('Network trouble reaching the room server.');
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
