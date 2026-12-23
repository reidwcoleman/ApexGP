// The room server's rules, spoken to it directly: node feeds/cloud/test.mjs [wss://.../room/]   (~50 s: it
// lets one link sleep, to see that it still works afterwards)
import { createRequire } from 'node:module';
const WebSocket = createRequire(process.env.WS_FROM ?? new URL('../package.json', import.meta.url))('ws');
const BASE = process.argv[2] ?? 'wss://sports-hub-rooms.reidwcoleman.workers.dev/room/';
const id = 'test-v1-' + Math.random().toString(36).slice(2, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (name, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'OK  ' : 'FAIL', name, more); };
function line(query, origin = 'https://eplnewshub.com') {
  const ws = new WebSocket(BASE + '?' + query, { origin });
  const l = { ws, got: [], code: null, http: null, opened: false };
  ws.on('open', () => (l.opened = true));
  ws.on('message', (d, bin) => l.got.push(bin ? d : String(d)));
  ws.on('close', (c) => (l.code = c));
  ws.on('unexpected-response', (_, r) => { l.http = r.statusCode; ws.terminate(); });
  ws.on('error', () => {});
  l.until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await sleep(10); } return false; };
  return l;
}
async function link(host, n = 0) {
  const g = line(`to=${id}&from=guest${n}&label=ctl&ser=json`);
  await g.until(() => g.opened);
  g.ws.send('first'); g.ws.send(Buffer.from([1, 2, 3]));
  const seen = host.got.length;
  await host.until(() => host.got.slice(0).some((m) => String(m).includes(`guest${n} `)));
  const c = host.got.find((m) => String(m).includes(`guest${n} `));
  const [op, cid, from, label, ser] = String(c).slice(1).split(' ');
  await sleep(150);
  const h = line('accept=' + encodeURIComponent(cid));
  await h.until(() => h.got.length >= 2);
  return { g, h, op, cid, from, label, ser, seen };
}

const other = line('host=' + id, 'https://example.com');
await other.until(() => other.http || other.opened);
ok('another site is refused', other.http === 403, `http ${other.http}`);

const none = line(`to=${id}&from=guest&label=ctl&ser=json`);
ok('no such room: 4004', await none.until(() => none.code === 4004), `code ${none.code}`);

const host = line('host=' + id);
ok('host is told ready', await host.until(() => host.got[0] === '\0ready'));
const twice = line('host=' + id);
ok('same code again: 4009', await twice.until(() => twice.code === 4009), `code ${twice.code}`);

const a = await link(host, 1);
ok('host hears of the guest', a.op === 'conn' && a.from === 'guest1' && a.label === 'ctl' && a.ser === 'json');
ok('what the guest sent early arrives, in order', a.h.got[0] === 'first' && Buffer.isBuffer(a.h.got[1]) && a.h.got[1].equals(Buffer.from([1, 2, 3])));
ok('guest is told open', await a.g.until(() => a.g.got.includes('\0open')));
const again = line('accept=' + encodeURIComponent(a.cid));
ok('a link is answered once only', await again.until(() => again.code === 4004), `code ${again.code}`);

// a match's traffic: 20 states a second host to guest, 30 inputs a second back
const times = [];
let states = 0, inOrder = true, last = -1;
a.g.ws.on('message', (d, bin) => { if (bin && d.length === 1000) { states++; const n = d.readUInt32LE(0); if (n <= last) inOrder = false; last = n; } else if (String(d).startsWith('t')) times.push(performance.now() - Number(String(d).slice(1))); });
a.h.ws.on('message', (d, bin) => { if (!bin && String(d).startsWith('t')) a.h.ws.send(String(d)); });
let n = 0;
const s1 = setInterval(() => { const b = Buffer.alloc(1000); b.writeUInt32LE(n++, 0); a.h.ws.send(b); }, 50);
const s2 = setInterval(() => a.g.ws.send('t' + performance.now()), 33);
await sleep(8000);
clearInterval(s1); clearInterval(s2);
await sleep(700);
times.sort((x, y) => x - y);
const at = (q) => times[Math.floor((times.length - 1) * q)]?.toFixed(0);
ok('every state arrives, in order', states === n && inOrder, `${states} of ${n}`);
ok('quick enough to play', times.length > 200 && +at(0.95) < 250, `there and back twice: half under ${at(0.5)} ms, 19 of 20 under ${at(0.95)}, worst ${at(1)}`);

const w1 = line('watch=testgame'), w2 = line('watch=testgame');
await w1.until(() => w1.got.length); await w2.until(() => w2.got.length);
w1.ws.send(JSON.stringify({ t: 'pub', l: { code: 'ABCD', name: '<b>x</b>', mode: 'soccar', map: 'park', players: 2, max: 6 } }));
const board = (w) => JSON.parse(w.got.at(-1).slice(7));
ok('a public lobby shows on the other menus', await w2.until(() => board(w2).lobbies[0]?.code === 'ABCD'), w2.got.at(-1).slice(1));
w1.ws.close();
ok('and goes when its page does', await w2.until(() => !board(w2).lobbies.length && board(w2).n === 1));
w2.ws.close();

a.g.ws.send('\0ping'); host.ws.send('\0ping');
ok('the keep-alive is answered', await a.g.until(() => a.g.got.includes('\0pong')) && await host.until(() => host.got.includes('\0pong')));
const slow = line(`to=${id}&from=guest9&label=ctl&ser=json`);
ok('a guest nobody answers is let go: 4004', await slow.until(() => slow.code !== null, 15000) && slow.code === 4004, `code ${slow.code}`);
await sleep(16000);
a.g.ws.send('awake?'); a.h.ws.send('yes');
ok('a link that slept still carries both ways', await a.h.until(() => a.h.got.includes('awake?')) && await a.g.until(() => a.g.got.includes('yes')));
const b = await link(host, 2);
ok('and its room still takes guests', b.op === 'conn');
a.g.ws.close();
ok('one end leaving closes the other', await a.h.until(() => a.h.code !== null), `code ${a.h.code}`);
ok('the other guest stays', b.h.code === null && b.g.code === null);
host.ws.close(); b.g.ws.close();
await sleep(500);
const back = line('host=' + id);
ok('the code is free again', await back.until(() => back.got[0] === '\0ready'));
back.ws.close();
console.log(bad ? `${bad} FAILED` : 'ALL OK');
setTimeout(() => process.exit(bad ? 1 : 0), 300);
