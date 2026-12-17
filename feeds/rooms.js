// Game rooms: the meeting place for the games' online play when two browsers can't link up directly
// (school and office networks, managed Chromebooks: WebRTC blocked or no route through). Plain WebSockets
// on /room/, so it works wherever the site itself loads.
//
//   /room/?host=ID                     a host's line: the server tells it when someone wants in
//                                      ("\0conn <cid> <from> <label> <ser>"); one host per ID ("taken": 4009)
//   /room/?to=ID&from=G&label=L&ser=S  a guest's link to host ID: held (and anything sent kept) until the
//                                      host answers, then "\0open"; no such host: closed 4004
//   /room/?accept=CID                  the host's end of that link
//   /room/?watch=GAME                  a game's menu: told how many have the game open and its public
//                                      lobbies ("\0board {n, lobbies}"), and may list its own lobby there
//                                      ({"t":"pub","l":{...}} / {"t":"unpub"}). A private lobby is never
//                                      sent; a listing goes when its line does.
//
// Once both ends are there, every message one sends the other gets as it was sent (text as text, binary
// as binary). Frames starting "\0" are the server's own. Nothing that passes through is read or logged.
import { WebSocketServer } from 'ws';

const ID = /^[A-Za-z0-9_-]{3,80}$/;
const LABEL = /^[A-Za-z0-9_-]{1,16}$/;
const WAIT_MS = 12e3;
const QUEUE = 256;

const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20, perMessageDeflate: false });
const hosts = new Map();   // id -> host line
const waiting = new Map(); // cid -> { ws, queue, timer }

const cidOf = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const shut = (ws, code, why) => { try { ws.close(code, why); } catch { ws.terminate(); } };

// (a line with nothing on it for minutes is still alive: pings keep tunnels and proxies from dropping it)
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.alive === false) { ws.terminate(); continue; }
    ws.alive = false;
    try { ws.ping(); } catch { /* closing */ }
  }
}, 25e3).unref();

// ---- who's on, and the open lobbies (?watch=GAME) ----
const GAME = /^[a-z]{2,16}$/;
const CODE = /^[A-Z0-9]{4}$/;
const watching = new Map(); // game -> Set of lines
const due = new Map();      // game -> timer for the next board
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
/** a listing as sent, cut down to what the list shows (anything else is dropped) */
function listing(l) {
  if (!l || typeof l !== 'object' || !CODE.test(String(l.code))) return null;
  return { code: String(l.code), name: clean(l.name, 16) || 'Player', mode: clean(l.mode, 12), map: clean(l.map, 16), players: int(l.players, 1, 8), max: int(l.max, 1, 8), inMatch: !!l.inMatch };
}
function boardMsg(set) {
  const lobbies = [];
  for (const ws of set) if (ws.pub && lobbies.length < 60) lobbies.push(ws.pub);
  lobbies.sort((a, b) => Number(a.inMatch) - Number(b.inMatch) || b.players - a.players);
  return '\0board ' + JSON.stringify({ n: set.size, lobbies });
}
function board(game) {
  const set = watching.get(game);
  if (!set) return;
  const msg = boardMsg(set);
  for (const ws of set) if (ws.readyState === 1 && ws.bufferedAmount < 64e3) ws.send(msg);
}
/** the board sent out soon (changes a moment apart go out as one) */
function soon(game) {
  if (due.has(game)) return;
  due.set(game, setTimeout(() => { due.delete(game); board(game); }, 1200));
}
function watch(ws, game) {
  let set = watching.get(game);
  if (!set) watching.set(game, (set = new Set()));
  set.add(ws);
  ws.pub = null;
  let budget = 20;
  const refill = setInterval(() => (budget = Math.min(20, budget + 2)), 5000);
  ws.on('message', (data, binary) => {
    if (binary || data.length > 1024 || --budget < 0) return;
    let m;
    try { m = JSON.parse(String(data)); } catch { return; }
    if (m?.t === 'pub') ws.pub = listing(m.l);
    else if (m?.t === 'unpub') ws.pub = null;
    else return;
    soon(game);
  });
  ws.once('close', () => {
    clearInterval(refill);
    set.delete(ws);
    if (!set.size) watching.delete(game);
    else soon(game);
  });
  // (the newcomer gets the board at once, everyone else with the next one)
  ws.send(boardMsg(set));
  soon(game);
}

const pipe = (a, b) => {
  const fwd = (to) => (data, binary) => { if (to.readyState === 1) to.send(data, { binary }); };
  a.on('message', fwd(b));
  b.on('message', fwd(a));
  const end = () => { shut(a, 1000, 'closed'); shut(b, 1000, 'closed'); };
  a.once('close', end);
  b.once('close', end);
};

/** whether this upgrade is a room's; if so it has been taken care of */
export function handleRoom(req, socket, head, onSocket) {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/room/')) return false;
  const q = url.searchParams;
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.alive = true;
    ws.on('pong', () => (ws.alive = true));
    ws.on('error', () => {});
    onSocket(ws, socket);
    const host = q.get('host'), to = q.get('to'), accept = q.get('accept'), game = q.get('watch');
    if (game) {
      if (!GAME.test(game)) return shut(ws, 4000, 'bad game');
      watch(ws, game);
    } else if (host) {
      if (!ID.test(host)) return shut(ws, 4000, 'bad id');
      const old = hosts.get(host);
      if (old && old.readyState === 1) return shut(ws, 4009, 'taken');
      hosts.set(host, ws);
      ws.send('\0ready');
      ws.on('message', () => {});
      ws.once('close', () => { if (hosts.get(host) === ws) hosts.delete(host); });
    } else if (to) {
      const from = q.get('from') || '', label = q.get('label') || 'x', ser = q.get('ser') || 'json';
      if (!ID.test(to) || !ID.test(from) || !LABEL.test(label) || !LABEL.test(ser)) return shut(ws, 4000, 'bad link');
      const h = hosts.get(to);
      if (!h || h.readyState !== 1) return shut(ws, 4004, 'no host');
      const cid = cidOf();
      const w = { ws, queue: [], timer: setTimeout(() => { waiting.delete(cid); shut(ws, 4004, 'no answer'); }, WAIT_MS) };
      waiting.set(cid, w);
      ws.on('message', (data, binary) => { if (w.queue.length < QUEUE) w.queue.push([data, binary]); });
      ws.once('close', () => { clearTimeout(w.timer); waiting.delete(cid); });
      h.send(`\0conn ${cid} ${from} ${label} ${ser}`);
    } else if (accept) {
      const w = waiting.get(accept);
      if (!w || w.ws.readyState !== 1) return shut(ws, 4004, 'gone');
      waiting.delete(accept);
      clearTimeout(w.timer);
      w.ws.removeAllListeners('message');
      for (const [data, binary] of w.queue) ws.send(data, { binary });
      pipe(w.ws, ws);
      w.ws.send('\0open');
    } else shut(ws, 4000, 'what');
  });
  return true;
}
