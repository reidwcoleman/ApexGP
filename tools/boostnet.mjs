// Two headless browsers: one hosts a Boostball lobby, the other joins with the code; start a
// match, drive the guest, check snapshots flow and the guest's car moves on both screens.
//   node tools/boostnet.mjs [port=5241 | https://eplnewshub.com] [cloud]     cloud: the guest has no WebRTC, and only the room server on
//                                                Cloudflare is there (this Mac asleep, the backup capped)
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const port = process.argv[2] ?? '5241';
const base = `${port.startsWith("http") ? port : "http://localhost:" + port}/boost.html`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
let A = await ctxA.newPage();
let B = await ctxB.newPage();
/** the game opened in a page: straight on this Mac; on the live site in the front page's frame, as a player has it */
async function open(p, url) {
  if (url.startsWith('http://localhost')) return await p.goto(url), p;
  await p.route(/googlesyndication|doubleclick|adtrafficquality|googleadservices/, (rt) => rt.abort());
  await p.goto(new URL('/', url).href);
  await p.evaluate((u) => {
    const f = document.createElement('iframe');
    f.id = 'hub-f';
    f.src = u;
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999';
    document.body.append(f);
  }, url);
  const f = await (await p.waitForSelector('#hub-f')).contentFrame();
  f.keyboard = p.keyboard;
  return f;
}
if (process.argv[3] === 'cloud') {
  const only = (rtc) => {
    if (!rtc) { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; }
    const gone = /gist\.githubusercontent|trycloudflare\.com|\.lhr\.life|\.run\.app/, f = window.fetch, W = window.WebSocket;
    window.fetch = (u, o) => (gone.test(String(u)) ? Promise.reject(new TypeError('gone')) : f(u, o));
    window.WebSocket = class extends W { constructor(u, p) { if (gone.test(String(u))) throw new Error('gone'); super(u, p); } };
  };
  await A.addInitScript(only, true);
  await B.addInitScript(only, false);
}
for (const [n, p] of [['host', A], ['guest', B]]) {
  p.on('console', (m) => /^\[link\].*open/.test(m.text()) && console.log(`[${n}] ${m.text()}`));
  p.on('console', (m) => (m.type() === 'error' || m.text().includes('PeerJS')) && console.log(`[${n}] ${m.type()} ${m.text().slice(0, 200)}`));
  p.on('pageerror', (e) => console.log(`[${n}] pageerror ${e.message}`));
}
A = await open(A, base);
await A.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
await A.click('text=Play with friends');
// (online play asks for a car name first)
await A.fill('#i-name2', 'Hosty');
await A.click('#b-name-ok');
await A.click('#b-host');
await A.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__boost.lobby.code);
console.log('lobby code', code);
B = await open(B, `${base}?join=${code}`);
await B.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
await B.fill('#i-name2', 'Guesty');
await B.click('#b-name-ok');
await B.waitForFunction(() => window.__boost?.lobby?.players?.length >= 2, null, { timeout: 30000 });
console.log('guest in lobby:', await B.evaluate(() => window.__boost.lobby.players.map((p) => `${p.name}/${p.team}`).join(', ')));
await B.click('.team.o h3 button');
await A.waitForTimeout(800);
console.log('host sees:', await A.evaluate(() => window.__boost.lobby.players.map((p) => `${p.name}/${p.team}`).join(', ')));
async function round(n) {
  await A.click('#l-start');
  await B.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0, null, { timeout: 15000 });
  await B.waitForFunction(() => window.__boost.world.phase === 'countdown', null, { timeout: 15000 }); // (the look round the arena, then the countdown)
  await B.waitForFunction(() => window.__boost.world.phase === 'play', null, { timeout: 20000 });
  await B.waitForTimeout(300);
  const me = await B.evaluate(() => window.__boost.me);
  const hostMe = await A.evaluate(() => window.__boost.me);
  const at = (p, i) => p.evaluate((i) => { const c = window.__boost.world.cars[i]; return { x: c.pos.x, y: c.pos.y }; }, i);
  const g0 = await at(A, me);
  const h0 = await at(A, hostMe);
  await B.keyboard.down('KeyW');
  await A.keyboard.down('KeyW');
  await B.waitForTimeout(1500);
  await B.keyboard.up('KeyW');
  await A.keyboard.up('KeyW');
  await B.waitForTimeout(300);
  const gB = await at(B, me);
  const gA = await at(A, me);
  const h1 = await at(A, hostMe);
  const mv = (a, b) => Math.hypot(a.x - b.x, a.y - b.y).toFixed(0);
  console.log(`round ${n}: guest car moved ${mv(gA, g0)} uu on the host's screen, host car moved ${mv(h1, h0)} uu; host/guest disagree by ${mv(gA, gB)} uu`);
}
await round(1);
// end the match on the host, back to the lobby, play again
await A.evaluate(() => { const w = window.__boost.world; w.phase = 'end'; w.events.push({ t: 'end' }); });
await A.waitForSelector('#e-again', { timeout: 16000 }); // (after the winners' show)
await A.click('#e-again');
await A.waitForTimeout(800);
await round(2);
await (A.page?.() ?? A).screenshot({ path: 'shots/boost/net_host.png' });
await (B.page?.() ?? B).screenshot({ path: 'shots/boost/net_guest.png' });
// the same sky over both of them: the plan the host rolled, and how far through it each is
{
  const sky = (p) => p.evaluate(() => { const g = window.__boost; return { plan: JSON.stringify(g.plan), key: g.lookKey, on: g.day.on, p: g.dayP }; });
  const [a, b] = [await sky(A), await sky(B)];
  console.log(a.plan === b.plan && a.key === b.key && Math.abs(a.p - b.p) < 0.01 ? 'same sky' : 'DIFFERENT SKIES', a.plan, a.p.toFixed(3), b.p.toFixed(3), a.on, b.on);
}
await browser.close();
