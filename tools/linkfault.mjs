// Online play's connections (src/core/link.ts) with things broken on purpose: does a guest still get in?
// A host opens a Far Afield room with the game's own net classes, a guest joins and messages go both ways,
// once per case:
//   plain      - nothing broken (the direct way)
//   nortc      - the guest has no WebRTC (a locked-down Chromebook): the room server
//   nobroker   - neither can reach PeerJS's broker: both on the room server
//   nolist     - a guest with no WebRTC can't read the room-server list on GitHub: the addresses kept from last time
//   hostblink  - the host's line to the room server drops just as a guest with no WebRTC joins: tried again
//   both       - nolist + hostblink at once
//   macoff     - only the room server on Cloudflare is there (this Mac asleep, the backup capped), no WebRTC
//   moved      - (not run unless named; restarts the live room server on this Mac, ~1 min without one) the host's
//                room is open when the room server comes back at new addresses; then a guest with no WebRTC
//                joins: the host must have found the new address on its own
//   node tools/linkfault.mjs [--port 5191] [--only a,b] [--runs 1]
import { chromium } from 'playwright-core';
import { CHROME } from './chrome.mjs';
import { execSync } from 'node:child_process';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const port = arg('port', '5191');
const only = arg('only', 'plain,nortc,nobroker,nolist,hostblink,both,macoff').split(',');
const runs = Number(arg('runs', 1));
const url = `http://localhost:${port}/404.html?t=1`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

const NO_RTC = () => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; };
const NO_BROKER = () => {
  const W = window.WebSocket;
  window.WebSocket = function (u, p) {
    if (/peerjs\.com/.test(String(u))) throw new Error('blocked');
    return new W(u, p);
  };
  window.WebSocket.prototype = W.prototype;
  Object.assign(window.WebSocket, { OPEN: 1, CLOSED: 3, CONNECTING: 0, CLOSING: 2 });
};
const NO_LIST = () => {
  const f = window.fetch;
  window.fetch = (u, o) => (/gist\.githubusercontent/.test(String(u)) ? Promise.reject(new TypeError('blocked')) : f(u, o));
};

// (every room server but Cloudflare's: gone)
const NO_HOME = () => {
  const gone = /gist\.githubusercontent|trycloudflare\.com|\.lhr\.life|\.run\.app/;
  const f = window.fetch, W = window.WebSocket;
  window.fetch = (u, o) => (gone.test(String(u)) ? Promise.reject(new TypeError('gone')) : f(u, o));
  window.WebSocket = function (u, p) {
    if (gone.test(String(u))) throw new Error('gone');
    return new W(u, p);
  };
  window.WebSocket.prototype = W.prototype;
  Object.assign(window.WebSocket, { OPEN: 1, CLOSED: 3, CONNECTING: 0, CLOSING: 2 });
};

async function one(name) {
  const T0 = Date.now();
  const ctx = { host: await browser.newContext(), guest: await browser.newContext() };
  const lines = [];
  const page = async (who, inits) => {
    const p = await ctx[who].newPage();
    for (const f of inits) await p.addInitScript(f);
    p.on('console', (m) => (process.env.ALL || /^\[link\]/.test(m.text())) && lines.push(`${who} ${((Date.now() - T0) / 1000).toFixed(1)}: ${m.text().slice(0, 160)}`));
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    return p;
  };
  const guestInits = [];
  const hostInits = [];
  if (['nortc', 'nolist', 'hostblink', 'both', 'moved', 'macoff'].includes(name)) guestInits.push(NO_RTC);
  if (name === 'macoff') guestInits.push(NO_HOME), hostInits.push(NO_HOME);
  if (name === 'nobroker') guestInits.push(NO_BROKER), hostInits.push(NO_BROKER);
  const A = await page('host', hostInits);
  let B = await page('guest', guestInits);
  if (name === 'nolist' || name === 'both') {
    // (this computer has been online before: the addresses that worked then are kept; now the list is out of reach)
    await B.evaluate(async () => {
      const m = await import('/src/core/link.ts');
      await m.relays();
    });
    await B.close();
    B = await page('guest', [...guestInits, NO_LIST]);
  }
  const code = await A.evaluate(async () => {
    const m = await import('/src/farafield/net.ts');
    const h = (window.__h = new m.RoomHost());
    h.onMsg = (from, msg) => h.send(from, { t: 'echo', back: msg });
    await new Promise((r, no) => { h.onOpen = r; h.onError = no; setTimeout(() => no('host never opened'), 30000); });
    // (the host's room-server line up too, before anyone joins)
    for (let k = 0; k < 100 && !(h.peer.lines ?? []).some((w) => w.readyState === 1); k++) await new Promise((r) => setTimeout(r, 100));
    return h.code;
  });
  if (name === 'hostblink' || name === 'both') await A.evaluate(() => window.__h.peer.lines.forEach((w) => w.close()));
  if (name === 'moved') {
    const old = await A.evaluate(() => [...window.__h.peer.bases].join(' '));
    execSync(`launchctl kickstart -k gui/${process.getuid()}/com.sportshub.feeds`);
    // (until the new addresses are published and the host has a line through one of them)
    const t = Date.now();
    let now = '';
    while (Date.now() - t < 240000) {
      await new Promise((r) => setTimeout(r, 5000));
      now = await A.evaluate(() => [...window.__h.peer.bases].filter((b) => window.__h.peer.readyLines.size).join(' '));
      if (now && now.split(' ').some((b) => !old.includes(b))) break;
    }
    console.log(`    moved: host was on ${old}; after the restart (${((Date.now() - t) / 1000).toFixed(0)} s) on ${now || 'nothing'}`);
  }
  const t0 = Date.now();
  const result = await B.evaluate(async (code) => {
    const m = await import('/src/farafield/net.ts');
    const g = new m.RoomGuest(code, 'Guesty');
    return await new Promise((r) => {
      g.onClose = (why) => r('closed: ' + why);
      g.onMsg = (msg) => msg.t === 'echo' && r('echo ok');
      g.onOpen = () => setTimeout(() => g.send({ t: 'ping-test', n: 7 }), 300);
      setTimeout(() => r('timed out'), 45000);
    });
  }, code);
  const via = [...new Set(lines.filter((l) => /open/.test(l) && l.startsWith('guest')))].join(' | ');
  await ctx.host.close();
  await ctx.guest.close();
  return { ok: result === 'echo ok', text: `${result} after ${((Date.now() - t0) / 1000).toFixed(1)} s · ${via || '(no link line)'}`, lines };
}

let bad = 0;
for (const name of only)
  for (let k = 0; k < runs; k++) {
    const r = await one(name);
    if (!r.ok) bad++;
    console.log(`${r.ok ? 'ok ' : 'BAD'} ${name.padEnd(9)} ${r.text}`);
    if (!r.ok || process.env.ALL) console.log('    ' + r.lines.slice(-30).join('\n    '));
  }
console.log(bad ? 'FAIL' : 'PASS');
await browser.close();
process.exit(bad ? 1 : 0);
