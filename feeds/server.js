// Sports Hub's live feed server, behind public/live. One WebSocket from the page carries the page's
// connections out to the sites it reads; the page encrypts its own traffic, so this server only ever sees
// encrypted bytes going to a host and a port. It keeps no log of what anyone reads.
//
// Limits:
//   - only pages on the allowed origins may connect (ALLOWED_ORIGINS, comma-separated)
//   - ports 80, 443 and 1024 and up only: no mail or SSH servers
//   - no private, loopback or link-local addresses: nothing inside the host's own network
//   - a cap on connections per visitor and in total
//   - a connection that has carried nothing for a few minutes is closed (the page reconnects when it next
//     needs one)
//   - with CAP_GB set (the paid cloud copy): a monthly cap on the data it carries. Past it, it says it is
//     not answering, closes what is open and refuses new connections until the next month. The month's
//     total is kept in a Cloud Storage object (USAGE_BUCKET), so a restart or a new instance carries on
//     counting where the last one stopped.
import http from 'node:http';
import { server as feed, logging } from '@mercuryworkshop/wisp-js/server';
import { handleRoom } from './rooms.js';

const PORT = Number(process.env.PORT) || 5199;
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://eplnewshub.com,https://www.eplnewshub.com,https://reidwcoleman.github.io').split(',').map((s) => s.trim()).filter(Boolean);
const PER_IP = Number(process.env.MAX_PER_IP) || 8;
const TOTAL = Number(process.env.MAX_TOTAL) || 150;
const IDLE_MS = Number(process.env.IDLE_MS) || 3 * 60e3;
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const CAP = Number(process.env.CAP_GB) > 0 ? Number(process.env.CAP_GB) * 1e9 : Infinity;
const BUCKET = process.env.USAGE_BUCKET || '';
// (the games' rooms: a school's players all share one address, and each player holds two or three lines)
const ROOM_PER_IP = Number(process.env.ROOM_PER_IP) || 96;
const ROOM_TOTAL = Number(process.env.ROOM_TOTAL) || 600;

logging.set_level(logging.ERROR);   // (warnings name the hosts it refused: nothing about what anyone reads is logged)
Object.assign(feed.options, {
  // web ports, and the high ports sites run their live feeds on (scores, chat); never the low ones
  port_whitelist: [80, 443, [1024, 65535]],
  allow_private_ips: false,
  allow_loopback_ips: false,
  allow_udp_streams: false,
  stream_limit_per_host: 64,
  stream_limit_total: 256,
  dns_result_order: 'ipv4first',
});

const open = new Map();
const live = new Set();
let total = 0;
const roomOpen = new Map();
let roomTotal = 0;

// ---- the monthly data cap (CAP_GB): every byte each connection carries, both ways ----
const month = () => new Date().toISOString().slice(0, 7);
const usage = { month: month(), bytes: 0 };
let usageSaved = -1, usageReady = !BUCKET;
const capped = () => usage.bytes >= CAP;
/** an access token from the Cloud Run metadata server (only there) */
const token = async () => {
  const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
  return (await r.json()).access_token;
};
const OBJ = `https://storage.googleapis.com/storage/v1/b/${BUCKET}/o/usage.json`;
const loadUsage = async () => {
  if (!BUCKET) return;
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(OBJ + '?alt=media', { headers: { Authorization: 'Bearer ' + (await token()) } });
      if (r.status === 404) break;
      if (!r.ok) throw new Error('usage read ' + r.status);
      const u = await r.json();
      if (u.month === usage.month) usage.bytes = Math.max(usage.bytes, Number(u.bytes) || 0);
      break;
    } catch (e) {
      console.error(e.message);
      await new Promise((res) => setTimeout(res, 2000));
    }
  }
  usageReady = true;
  console.log(`usage ${usage.month}: ${(usage.bytes / 1e9).toFixed(3)} GB of ${CAP / 1e9} GB`);
};
const saveUsage = async () => {
  if (!BUCKET || !usageReady || usage.bytes === usageSaved) return;
  const at = usage.bytes;
  try {
    const r = await fetch(`https://storage.googleapis.com/upload/storage/v1/b/${BUCKET}/o?uploadType=media&name=usage.json`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ month: usage.month, bytes: at, at: new Date().toISOString() }),
    });
    if (r.ok) usageSaved = at;
    else console.error('usage write', r.status);
  } catch (e) {
    console.error(e.message);
  }
};
const count = () => {
  if (usage.month !== month()) { usage.month = month(); usage.bytes = 0; }
  for (const c of live) {
    const bytes = c.socket.bytesRead + c.socket.bytesWritten;
    usage.bytes += bytes - c.counted;
    c.counted = bytes;
  }
  if (capped()) for (const c of live) c.socket.destroy();
};
if (CAP !== Infinity) {
  loadUsage();
  setInterval(count, 1000).unref();
  setInterval(saveUsage, 30e3).unref();
}

setInterval(() => {
  const now = Date.now();
  for (const c of live) {
    const bytes = c.socket.bytesRead + c.socket.bytesWritten;
    if (bytes !== c.bytes) { c.bytes = bytes; c.at = now; }
    else if (now - c.at > IDLE_MS) c.socket.destroy();
  }
}, Math.min(30e3, IDLE_MS / 2)).unref();

const visitor = (req) => {
  const fwd = req.headers['x-forwarded-for'];
  return (typeof fwd === 'string' && fwd.split(',')[0].trim()) || req.socket.remoteAddress || '?';
};
const refuse = (socket, code, text) => {
  socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
};

// Solder, the Arduino page on the games list, compiles sketches on the home computer
// (~/Solder, port 5310). /arduino/api/... is passed on to it. The cloud copy has no compiler.
const SOLDER = process.env.SOLDER_URL ?? (process.env.K_SERVICE ? '' : 'http://127.0.0.1:5310');
function toSolder(req, res) {
  const origin = req.headers.origin || '';
  const allowed = ORIGINS.includes(origin) || LOCAL.test(origin);
  const head = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (allowed) Object.assign(head, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '600' });
  const fail = (code, error) => { res.writeHead(code, { ...head, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error })); };
  if (!allowed) return fail(403, 'Forbidden');
  if (req.method === 'OPTIONS') { res.writeHead(204, head); return res.end(); }
  if (!SOLDER || !req.url.startsWith('/arduino/api/') || !['GET', 'POST'].includes(req.method)) return fail(404, 'Not found');
  const up = http.request(SOLDER + req.url.slice('/arduino'.length), {
    method: req.method,
    headers: { 'content-type': 'application/json', 'x-solder-remote': '1' },
    timeout: 5 * 60e3,
  }, (r) => {
    res.writeHead(r.statusCode || 502, { ...head, 'Content-Type': r.headers['content-type'] || 'application/json' });
    r.pipe(res);
  });
  up.on('timeout', () => up.destroy(new Error('timeout')));
  up.on('error', () => { if (!res.headersSent) fail(503, 'The compiler is offline right now.'); else res.end(); });
  req.pipe(up);
}

const server = http.createServer((req, res) => {
  if (req.url && req.url.startsWith('/arduino/')) return toSolder(req, res);
  const origin = req.headers.origin;
  const head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (origin && (ORIGINS.includes(origin) || LOCAL.test(origin))) head['Access-Control-Allow-Origin'] = origin;
  res.writeHead(200, head);
  // (over its monthly cap, or before it knows this month's total: not answering, so pages use another address)
  res.end(JSON.stringify({ ok: usageReady && !capped(), open: total, ...(CAP !== Infinity ? { used: +(usage.bytes / 1e9).toFixed(3), cap: CAP / 1e9 } : {}) }));
});

server.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin || '';
  const isRoom = !!req.url && req.url.startsWith('/room/');
  if (!req.url || (!isRoom && !req.url.startsWith('/feed/'))) return refuse(socket, 404, 'Not Found');
  if (!ORIGINS.includes(origin) && !LOCAL.test(origin)) return refuse(socket, 403, 'Forbidden');
  if (!usageReady || capped()) return refuse(socket, 503, 'Service Unavailable');
  const who = visitor(req);
  if (isRoom) {
    const n = roomOpen.get(who) || 0;
    if (n >= ROOM_PER_IP || roomTotal >= ROOM_TOTAL) return refuse(socket, 429, 'Too Many Requests');
    return handleRoom(req, socket, head, (ws, raw) => {
      roomOpen.set(who, (roomOpen.get(who) || 0) + 1);
      roomTotal++;
      const seen = { socket: raw, bytes: 0, counted: 0, at: Date.now() };
      live.add(seen);
      ws.once('close', () => {
        if (CAP !== Infinity) { usage.bytes += raw.bytesRead + raw.bytesWritten - seen.counted; seen.counted = raw.bytesRead + raw.bytesWritten; }
        live.delete(seen);
        roomTotal--;
        const k = (roomOpen.get(who) || 1) - 1;
        if (k > 0) roomOpen.set(who, k);
        else roomOpen.delete(who);
      });
    });
  }
  const mine = open.get(who) || 0;
  if (mine >= PER_IP || total >= TOTAL) return refuse(socket, 429, 'Too Many Requests');
  open.set(who, mine + 1);
  total++;
  const seen = { socket, bytes: 0, counted: 0, at: Date.now() };
  live.add(seen);
  socket.once('close', () => {
    if (CAP !== Infinity) { usage.bytes += socket.bytesRead + socket.bytesWritten - seen.counted; seen.counted = socket.bytesRead + socket.bytesWritten; }
    live.delete(seen);
    total--;
    const n = (open.get(who) || 1) - 1;
    if (n > 0) open.set(who, n);
    else open.delete(who);
  });
  feed.routeRequest(req, socket, head);
});

// (HOST=127.0.0.1 when a tunnel on the same machine is the only way in: see home.mjs)
server.listen(PORT, process.env.HOST || undefined, () => console.log(`feeds listening on ${process.env.HOST || '*'}:${PORT}, origins: ${ORIGINS.join(', ')}`));
// (the month's total is written once more on the way out: Cloud Run sends SIGTERM before it stops an instance)
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => { if (CAP !== Infinity) { count(); await saveUsage(); } server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
// (a stream that dies mid-write must not take every other visitor down with it)
process.on('uncaughtException', (e) => console.error('uncaught:', e && e.message));
process.on('unhandledRejection', (e) => console.error('unhandled:', e && e.message));
