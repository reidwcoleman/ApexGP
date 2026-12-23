// Game rooms on Cloudflare: the same meeting place as ../rooms.js (same addresses, same messages), up all
// the time, with nothing of it on anyone's own computer. Read ../rooms.js for what each line is.
//
//   /                      {"ok":true}: the games ask before using it
//   /room/?host=ID         a host's line          /room/?to=ID&from=G&label=L&ser=S   a guest's link
//   /room/?accept=CID      the host's end of it   /room/?watch=GAME                   a game's menu
//
// Each host ID has a small object of its own near whoever opened the room, holding that room's lines; each
// game's menu list has one too. They sleep while nothing is sent (the lines stay up), so an open room that
// nobody needs the server for costs nothing. A link's CID starts with its host's ID: that finds the object.
//
// The free plan: 100,000 requests a day, 20 messages in counting as one (none for those going out). Past
// that it answers errors until midnight UTC and the games go to the next server on their list.
import { DurableObject } from 'cloudflare:workers';

const ORIGINS = new Set(['https://eplnewshub.com', 'https://www.eplnewshub.com', 'https://reidwcoleman.github.io']);
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const ID = /^[A-Za-z0-9_-]{3,80}$/;
const LABEL = /^[A-Za-z0-9_-]{1,16}$/;
const CID = /^([A-Za-z0-9_-]{3,80})\.[a-z0-9]{6,24}$/;
const GAME = /^[a-z]{2,16}$/;
const CODE = /^[A-Z0-9]{4}$/;
const WAIT_MS = 12e3;
const QUEUE = 256;
const MAX = 1 << 20;

const allowed = (o) => ORIGINS.has(o) || LOCAL.test(o);
/** a WebSocket opened only to say why not (a page can't read an error page's status) */
const no = (code, why) => {
  const [a, b] = Object.values(new WebSocketPair());
  b.accept();
  b.close(code, why);
  return new Response(null, { status: 101, webSocket: a });
};

// (whether rooms can be opened, not only whether this answers: with the day's allowance spent they can't, and
// the games should hear so and go to the next server. Asked at most twice a minute.)
let asked = 0, was = true;
async function up(env) {
  if (Date.now() - asked < 30e3) return was;
  asked = Date.now();
  try {
    was = (await env.ROOMS.get(env.ROOMS.idFromName('up')).fetch('https://rooms/')).ok;
  } catch { was = false; }
  return was;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') ?? '';
    if (url.pathname === '/') return Response.json({ ok: await up(env) }, { headers: { 'Cache-Control': 'no-store', Vary: 'Origin', ...(allowed(origin) ? { 'Access-Control-Allow-Origin': origin } : {}) } });
    if (url.pathname !== '/room/') return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!allowed(origin)) return new Response('Forbidden', { status: 403 });
    const q = url.searchParams;
    const host = q.get('host'), to = q.get('to'), cid = q.get('accept'), game = q.get('watch');
    let name;
    if (game) {
      if (!GAME.test(game)) return no(4000, 'bad game');
      name = 'watch:' + game;
    } else if (host) {
      if (!ID.test(host)) return no(4000, 'bad id');
      name = 'room:' + host;
    } else if (to) {
      if (!ID.test(to) || !ID.test(q.get('from') ?? '') || !LABEL.test(q.get('label') || 'x') || !LABEL.test(q.get('ser') || 'json')) return no(4000, 'bad link');
      name = 'room:' + to;
    } else if (cid) {
      const m = CID.exec(cid);
      if (!m) return no(4004, 'gone');
      name = 'room:' + m[1];
    } else return no(4000, 'what');
    return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch(req);
  },
};

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
function listing(l) {
  if (!l || typeof l !== 'object' || !CODE.test(String(l.code))) return null;
  return { code: String(l.code), name: clean(l.name, 16) || 'Player', mode: clean(l.mode, 12), map: clean(l.map, 16), players: int(l.players, 1, 8), max: int(l.max, 1, 8), inMatch: !!l.inMatch };
}
const shut = (ws, code, why) => { try { ws.close(code, why); } catch { /* gone already */ } };
const say = (ws, d) => { try { ws.send(d); return true; } catch { return false; } };

export class Rooms extends DurableObject {
  /** a guest not answered yet: what it has sent meanwhile (cid -> messages) */
  queues = new Map();
  /** each line's other end, once found */
  other = new Map();
  /** a menu line's allowance of listings */
  budget = new Map();
  boardDue = false;

  constructor(ctx, env) {
    super(ctx, env);
    // (the games' keep-alive, answered without waking anything)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('\0ping', '\0pong'));
  }

  // (each line's tag says what it is: 'host', 'watch', 'g:CID' a guest's, 'h:CID' the host's end of it)
  line(tag, data) {
    const [mine, theirs] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(theirs, [tag]);
    theirs.serializeAttachment({ tag, ...data });
    return [theirs, new Response(null, { status: 101, webSocket: mine })];
  }
  live(tag) {
    return this.ctx.getWebSockets(tag).filter((w) => w.readyState === 1);
  }

  async fetch(req) {
    const q = new URL(req.url).searchParams;
    if (!q.size) return new Response('up');
    if (q.get('watch')) {
      const [ws, res] = this.line('watch', { pub: null });
      say(ws, this.boardMsg());
      this.soon();
      return res;
    }
    if (q.get('host')) {
      // (a host whose wifi dropped leaves its old line behind, looking alive: one that used to ping and has
      // stopped is that, and gives way. A page in the background may ping only once a minute.)
      for (const old of this.live('host')) {
        const at = this.ctx.getWebSocketAutoResponseTimestamp(old);
        if (!at || Date.now() - at.getTime() < 80e3) return no(4009, 'taken');
        shut(old, 1000, 'replaced');
      }
      const [ws, res] = this.line('host', {});
      say(ws, '\0ready');
      return res;
    }
    if (q.get('to')) {
      const h = this.live('host')[0];
      if (!h) return no(4004, 'no host');
      const cid = `${q.get('to')}.${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const [ws, res] = this.line('g:' + cid, { on: false });
      this.queues.set(cid, []);
      setTimeout(() => {
        if (!this.queues.delete(cid)) return;
        shut(ws, 4004, 'no answer');
      }, WAIT_MS);
      say(h, `\0conn ${cid} ${q.get('from')} ${q.get('label') || 'x'} ${q.get('ser') || 'json'}`);
      return res;
    }
    const cid = q.get('accept');
    const g = this.live('g:' + cid)[0];
    if (!g || g.deserializeAttachment().on) return no(4004, 'gone');
    const [ws, res] = this.line('h:' + cid, {});
    g.serializeAttachment({ ...g.deserializeAttachment(), on: true });
    for (const d of this.queues.get(cid) ?? []) say(ws, d);
    this.queues.delete(cid);
    say(g, '\0open');
    return res;
  }

  otherEnd(ws) {
    let o = this.other.get(ws);
    if (o === undefined) {
      const { tag } = ws.deserializeAttachment();
      o = this.ctx.getWebSockets((tag[0] === 'g' ? 'h' : 'g') + tag.slice(1))[0] ?? null;
      if (o) this.other.set(ws, o);
    }
    return o;
  }

  webSocketMessage(ws, d) {
    if ((typeof d === 'string' ? d.length : d.byteLength) > MAX) return shut(ws, 1009, 'too big');
    const o = this.other.get(ws);
    if (o) return void say(o, d);
    const { tag } = ws.deserializeAttachment();
    if (tag === 'host') return;
    if (tag === 'watch') return this.menu(ws, d);
    const wait = tag[0] === 'g' ? this.queues.get(tag.slice(2)) : null;
    if (wait) {
      if (wait.length < QUEUE) wait.push(d);
      return;
    }
    const e = this.otherEnd(ws);
    if (e) say(e, d);
  }

  webSocketClose(ws, code) {
    this.gone(ws);
    shut(ws, code === 1005 || code === 1006 ? 1000 : code, 'closed');
  }
  webSocketError(ws) {
    this.gone(ws);
  }
  gone(ws) {
    const { tag } = ws.deserializeAttachment() ?? { tag: 'host' };
    if (tag === 'watch') {
      this.budget.delete(ws);
      return this.soon();
    }
    if (tag === 'host') return;
    const o = this.otherEnd(ws);
    this.other.delete(ws);
    if (tag[0] === 'g') this.queues.delete(tag.slice(2));
    if (o) {
      this.other.delete(o);
      shut(o, 1000, 'closed');
    }
  }

  // ---- who's on, and the open lobbies (?watch=GAME) ----
  menu(ws, d) {
    if (typeof d !== 'string' || d.length > 1024) return;
    // (20 listings to spend, two more every 5 s)
    const b = this.budget.get(ws) ?? { n: 20, at: Date.now() };
    b.n = Math.min(20, b.n + ((Date.now() - b.at) / 5000) * 2);
    b.at = Date.now();
    this.budget.set(ws, b);
    if (--b.n < 0) return;
    let m;
    try { m = JSON.parse(d); } catch { return; }
    if (m?.t !== 'pub' && m?.t !== 'unpub') return;
    ws.serializeAttachment({ tag: 'watch', pub: m.t === 'pub' ? listing(m.l) : null });
    this.soon();
  }
  boardMsg(set = this.live('watch')) {
    const lobbies = [];
    for (const w of set) {
      const p = w.deserializeAttachment()?.pub;
      if (p && lobbies.length < 60) lobbies.push(p);
    }
    lobbies.sort((a, b) => Number(a.inMatch) - Number(b.inMatch) || b.players - a.players);
    return '\0board ' + JSON.stringify({ n: set.length, lobbies });
  }
  soon() {
    if (this.boardDue) return;
    this.boardDue = true;
    setTimeout(() => {
      this.boardDue = false;
      const set = this.live('watch'), msg = this.boardMsg(set);
      for (const w of set) say(w, msg);
    }, 1200);
  }
}
