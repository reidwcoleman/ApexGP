import { keepUp, relays } from '../core/link.ts';

/**
 * Who's on, and the open lobbies: one line to the room server (feeds/rooms.js, ?watch=boost) from every
 * open Boostball page. It counts the pages and keeps the list of lobbies their hosts made public; a host's
 * listing goes with its line, so a closed tab takes its lobby off the list. A private lobby is never sent.
 *
 * Only the first free room server is asked (the paid backup would be held open by every visitor): with it down
 * the count and the list just aren't shown.
 */
export interface OpenLobby {
  code: string;
  /** the host's car name */
  name: string;
  mode: string;
  map: string;
  /** people in it, and the seats a side times two */
  players: number;
  max: number;
  inMatch: boolean;
}

export class Lobbies {
  /** pages with Boostball open (-1: not known) */
  n = -1;
  list: OpenLobby[] = [];
  onChange: () => void = () => {};
  private ws: WebSocket | null = null;
  private mine: OpenLobby | null = null;
  private sent = '';
  private tries = 0;

  constructor(private readonly game = 'boost') {
    void this.open();
  }

  private async open(): Promise<void> {
    let base: string | undefined;
    try {
      base = (await relays()).home[0];
    } catch {
      /* no list */
    }
    if (!base) return this.later();
    const ws = (this.ws = new WebSocket(`${base}?watch=${this.game}`));
    keepUp(ws);
    ws.addEventListener('open', () => {
      this.tries = 0;
      this.sent = '';
      this.push();
    });
    ws.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || !e.data.startsWith('\0board ')) return;
      try {
        const b = JSON.parse(e.data.slice(7)) as { n?: number; lobbies?: OpenLobby[] };
        this.n = Number.isFinite(b.n) ? Number(b.n) : -1;
        this.list = Array.isArray(b.lobbies) ? b.lobbies : [];
        this.onChange();
      } catch {
        /* not ours */
      }
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.n = -1;
      this.list = [];
      this.onChange();
      this.later();
    });
  }

  private later(): void {
    setTimeout(() => void this.open(), Math.min(60000, 4000 * 2 ** this.tries++));
  }

  /** list this page's lobby (public), or take it off (null: private, or no lobby) */
  publish(l: OpenLobby | null): void {
    this.mine = l;
    this.push();
  }

  private push(): void {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const m = JSON.stringify(this.mine ? { t: 'pub', l: this.mine } : { t: 'unpub' });
    if (m === this.sent) return;
    this.sent = m;
    ws.send(m);
  }
}
