// Game rooms: the meeting place for the games' online play when two browsers can't link up directly
// (school and office networks, managed Chromebooks: WebRTC blocked or no route through). Plain WebSockets
// on /room/, so it works wherever the site itself loads.
//
//   /room/?host=ID                     a host's line: the server tells it when someone wants in
//                                      ("\0conn <cid> <from> <label> <ser>"); one host per ID ("taken": 4009)
//   /room/?to=ID&from=G&label=L&ser=S  a guest's link to host ID: held (and anything sent kept) until the
//                                      host answers, then "\0open"; no such host: closed 4004
//   /room/?accept=CID                  the host's end of that link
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
    const host = q.get('host'), to = q.get('to'), accept = q.get('accept');
    if (host) {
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
