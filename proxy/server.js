// The relay behind public/web (the in-site browser). It speaks Wisp: one WebSocket from the page carries
// many TCP streams, and the page does its own TLS inside them, so this server only ever sees encrypted
// bytes going to a host and a port. It keeps no log of where anyone goes.
//
// Limits, because a public relay gets found and used by strangers:
//   - only pages on the allowed origins may connect (ALLOWED_ORIGINS, comma-separated)
//   - ports 80, 443 and 1024 and up only: it cannot be used to reach mail or SSH servers
//   - no private, loopback or link-local addresses: it cannot be used to reach into the host's network
//   - a cap on connections per visitor and in total
//   - a connection that has carried nothing for a few minutes is closed (the page reconnects when it next
//     needs one), so a tab left open overnight does not keep a billed-by-the-second host awake
import http from 'node:http';
import { server as wisp, logging } from '@mercuryworkshop/wisp-js/server';

const PORT = Number(process.env.PORT) || 5199;
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://eplnewshub.com,https://www.eplnewshub.com,https://reidwcoleman.github.io').split(',').map((s) => s.trim()).filter(Boolean);
const PER_IP = Number(process.env.MAX_PER_IP) || 8;
const TOTAL = Number(process.env.MAX_TOTAL) || 150;
const IDLE_MS = Number(process.env.IDLE_MS) || 3 * 60e3;
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

logging.set_level(logging.ERROR);   // (warnings name the hosts it refused: nothing about where anyone goes is logged)
Object.assign(wisp.options, {
  // web ports, and the high ports sites run their live feeds on (scores, chat); never the low ones where mail, SSH and the like live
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

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  const head = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (origin && (ORIGINS.includes(origin) || LOCAL.test(origin))) head['Access-Control-Allow-Origin'] = origin;
  res.writeHead(200, head);
  res.end(JSON.stringify({ ok: true, open: total }));
});

server.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin || '';
  if (!req.url || !req.url.startsWith('/wisp/')) return refuse(socket, 404, 'Not Found');
  if (!ORIGINS.includes(origin) && !LOCAL.test(origin)) return refuse(socket, 403, 'Forbidden');
  const who = visitor(req);
  const mine = open.get(who) || 0;
  if (mine >= PER_IP || total >= TOTAL) return refuse(socket, 429, 'Too Many Requests');
  open.set(who, mine + 1);
  total++;
  const seen = { socket, bytes: 0, at: Date.now() };
  live.add(seen);
  socket.once('close', () => {
    live.delete(seen);
    total--;
    const n = (open.get(who) || 1) - 1;
    if (n > 0) open.set(who, n);
    else open.delete(who);
  });
  wisp.routeRequest(req, socket, head);
});

// (HOST=127.0.0.1 when a tunnel on the same machine is the only way in: see home.mjs)
server.listen(PORT, process.env.HOST || undefined, () => console.log(`relay listening on ${process.env.HOST || '*'}:${PORT}, origins: ${ORIGINS.join(', ')}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
// (a stream that dies mid-write must not take every other visitor down with it)
process.on('uncaughtException', (e) => console.error('uncaught:', e && e.message));
process.on('unhandledRejection', (e) => console.error('unhandled:', e && e.message));
