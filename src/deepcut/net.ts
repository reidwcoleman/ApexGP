import Peer, { type DataConnection } from '../core/link.ts';

/**
 * Deep Cut parties, between computers. The host's browser runs the party (who is in, the prompts, the
 * clock, everyone's answers, the scores); guests join with a 4-letter code. The connection is the shared
 * one every online game here uses (src/core/link.ts): straight browser to browser when the network allows,
 * through the room server when it doesn't (schools, managed Chromebooks). The host's member id is 'host'.
 */

const PREFIX = 'deepcut-v1-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
export const MAX_PLAYERS = 8;
export const COLORS = ['#ff6b4a', '#2ec4d6', '#ffb02e', '#a45cf2', '#4cb963', '#ff4f9e', '#3d8bf2', '#8a6243'];

export interface Member { id: string; name: string; color: string }
export interface Settings { rounds: number; secs: number }
/** what one player gave in a round: the answer's rank in the prompt's list, or null (no answer) */
export interface Given { rank: number | null; typed: string }

export type Msg =
  | { t: 'hello'; name: string }
  | { t: 'welcome'; id: string; members: Member[]; settings: Settings; playing: boolean }
  | { t: 'members'; members: Member[]; settings: Settings; playing: boolean }
  /** round `i` of `n`: the prompt (by id) and how long everyone has */
  | { t: 'round'; i: number; n: number; prompt: string; secs: number; roster: Member[] }
  /** an answer (guest → host) */
  | { t: 'answer'; i: number; given: Given }
  /** who has answered so far (host → all) */
  | { t: 'answered'; i: number; ids: string[] }
  /** the round is over: everyone's answers and the running scores */
  | { t: 'reveal'; i: number; given: Record<string, Given>; got: Record<string, number>; scores: Record<string, number> }
  | { t: 'final'; scores: Record<string, number> }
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
