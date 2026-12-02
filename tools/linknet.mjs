// Online play's connections (src/core/link.ts), game by game, without the games: two browsers, a host opens
// a room with the game's own net classes, a guest joins; checks the guest is let in and messages go both
// ways. For the games with no full online test of their own (Last Frame, Far Afield).
//   node tools/linknet.mjs [--port 5190] [--game lastframe|farafield|online] [--nortc none|guest|stuck] [--q relay=ws://localhost:5399/room/]
// --nortc guest: the guest's browser has no WebRTC at all (a locked-down Chromebook); stuck: it has, but
// gets nowhere (a network that lets nothing through). Either way it should get in through the room server.
import { chromium } from 'playwright-core';
import { CHROME } from './chrome.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const port = arg('port', '5190');
const game = arg('game', 'farafield');
const noRtc = arg('nortc', 'none');
const extra = arg('q', '');
// (a light page on the same server: the net classes are imported straight from the source)
const url = `http://localhost:${port}/404.html?t=1${extra ? '&' + extra : ''}`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const lines = [];
const page = async (name) => {
  const p = await (await browser.newContext()).newPage();
  if (name === 'guest' && noRtc === 'guest') await p.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; });
  if (name === 'guest' && noRtc === 'stuck') await p.addInitScript(() => { const R = window.RTCPeerConnection; window.RTCPeerConnection = function (c) { return new R({ ...(c || {}), iceServers: [], iceTransportPolicy: 'relay' }); }; window.RTCPeerConnection.prototype = R.prototype; });
  p.on('console', (m) => /^\[(link|net|online|party)\]/.test(m.text()) && lines.push(`${name}: ${m.text().slice(0, 160)}`));
  p.on('pageerror', (e) => lines.push(`${name} error: ${e.message}`));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  return p;
};
const A = await page('host'), B = await page('guest');

const t0 = Date.now();
let result;
if (game === 'farafield') {
  const code = await A.evaluate(async () => {
    const m = await import('/src/farafield/net.ts');
    const h = (window.__h = new m.RoomHost());
    window.__got = [];
    h.onMsg = (from, msg) => { window.__got.push(msg); h.send(from, { t: 'echo', back: msg }); };
    await new Promise((r, no) => { h.onOpen = r; h.onError = no; setTimeout(() => no('host never opened'), 20000); });
    return h.code;
  });
  result = await B.evaluate(async (code) => {
    const m = await import('/src/farafield/net.ts');
    const g = new m.RoomGuest(code, 'Guesty');
    return await new Promise((r) => {
      g.onClose = (why) => r('closed: ' + why);
      g.onMsg = (msg) => msg.t === 'echo' && r('echo ok');
      g.onOpen = () => setTimeout(() => g.send({ t: 'ping-test', n: 7 }), 300);
      setTimeout(() => r('timed out'), 25000);
    });
  }, code);
} else if (game === 'online') {
  const code = await A.evaluate(async () => {
    const m = await import('/src/online/net.ts');
    const h = (window.__h = new m.RaceHost());
    h.onCtl = (from, msg) => h.send(from, { t: 'echo', back: msg });
    await new Promise((r, no) => { h.onOpen = r; h.onError = no; setTimeout(() => no('host never opened'), 20000); });
    return h.code;
  });
  result = await B.evaluate(async (code) => {
    const m = await import('/src/online/net.ts');
    return await new Promise((r) => {
      const g = new m.RaceGuest(code, { name: 'Guesty', team: 0 });
      g.onClose = (why) => r('closed: ' + why);
      g.onCtl = (msg) => msg && msg.t === 'echo' && r('echo ok');
      setTimeout(() => r('timed out'), 25000);
    });
  }, code);
} else {
  const code = await A.evaluate(async () => {
    const m = await import('/src/lastframe/net.ts');
    const h = (window.__h = new m.Host());
    h.onReq = (from, msg) => h.send(from, { t: 'echo', back: msg });
    await new Promise((r, no) => { h.onOpen = r; h.onError = no; setTimeout(() => no('host never opened'), 20000); });
    return h.code;
  });
  result = await B.evaluate(async (code) => {
    const m = await import('/src/lastframe/net.ts');
    let g;
    return await new Promise((r) => {
      g = new m.Guest_(code, { t: 'hello', name: 'Guesty' });
      g.onClose = (why) => r('closed: ' + why);
      g.onDown = (msg) => msg && msg.t === 'echo' && r('echo ok');
      setTimeout(() => g.send({ t: 'ping-test', n: 7 }), 3000);
      const again = setInterval(() => g.send({ t: 'ping-test', n: 7 }), 1500);
      setTimeout(() => { clearInterval(again); r('timed out'); }, 25000);
    });
  }, code);
}
console.log(`${game}: guest ${result} after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log([...new Set(lines)].join('\n') || '(no link lines)');
console.log(result === 'echo ok' ? 'PASS' : 'FAIL');
await browser.close();
process.exit(result === 'echo ok' ? 0 : 1);
