// Boostball online: can the guest see the ball? A host and a guest start a match from a lobby and
// both drive at it; every second the guest's ball is checked: drawn, a real position, on the guest's
// screen's scene, and where the host's ball is. Fails if the guest's ball is ever missing while the
// host's is in play.
//   node tools/boostballnet.mjs [--port 5190] [--secs 40] [--out dir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5190');
const secs = Number(opt('secs', 40));
const out = opt('out', '');
if (out) fs.mkdirSync(out, { recursive: true });
// (--base https://eplnewshub.com: the live site instead of the local server)
const base = `${opt('base', `http://localhost:${port}`)}/boost.html`;
// (--cb host|guest|both|none (or 1 = both): those browsers in Chromebook mode, the others not: mixed rooms)
const cb = opt('cb', 'none') === '1' ? 'both' : opt('cb', 'none');
const cbQ = (name) => (cb === 'both' || cb === name ? 'chromebook=1' : 'chromebook=0');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
// (--q a=b&c=d: added to both pages' addresses; --nortc guest|both: that browser has no WebRTC at all, like a
// managed Chromebook with it switched off, so online play has to go through the room server)
const extraQ = opt('q', '');
const noRtc = opt('nortc', 'none');
const links = [];
// (--cpu host|guest|both[:rate]: slow those browsers' processors down that many times (default 4), like a Chromebook)
const [cpuWho, cpuRate] = (opt('cpu', 'none') + ':4').split(':');
const prep = async (p, name) => {
  if (cpuWho === 'both' || cpuWho === name) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(cpuRate) });
  if (noRtc === 'both' || (noRtc === 'guest' && name === 'guest')) await p.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; });
  // (stuck: WebRTC is there but gets nowhere, like a network that lets nothing through: the direct try times out)
  if (noRtc === 'stuck' && name === 'guest') await p.addInitScript(() => { const R = window.RTCPeerConnection; window.RTCPeerConnection = function (c) { return new R({ ...(c || {}), iceServers: [], iceTransportPolicy: 'relay' }); }; window.RTCPeerConnection.prototype = R.prototype; });
  p.on('console', (m) => /^\[link\]/.test(m.text()) && links.push(`${name}: ${m.text()}`));
};
const withQ = (u) => (extraQ ? u + (u.includes('?') ? '&' : '?') + extraQ : u);
const errs = [];
const page = async (name) => {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  await prep(p, name);
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  return p;
};
const PA = await page('host'), PB = await page('guest');
// (the live site's game pages only run inside the front page's frame: open them the way a visitor's tab does)
const LIVE = !/^http:\/\/localhost/.test(base);
const open = async (p, url) => {
  if (!LIVE) {
    await p.goto(url);
    return p;
  }
  // (no ads in a test: they're Google's, and its tag throws now and then)
  await p.route(/googlesyndication|doubleclick|adtrafficquality|googleadservices/, (rt) => rt.abort());
  await p.goto(new URL(url).origin + '/');
  await p.evaluate((u) => {
    const f = document.createElement('iframe');
    f.id = 'hub-f';
    f.src = u;
    f.allow = 'autoplay; fullscreen; gamepad';
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999';
    document.body.append(f);
  }, url);
  const h = await (await p.waitForSelector('#hub-f')).contentFrame();
  return Object.assign(h, { keyboard: p.keyboard, screenshot: (o) => p.screenshot(o) });
};
let A = PA, B = PB;
A = await open(PA, withQ(base + '?' + cbQ('host')));
await A.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
await A.click('text=Play with friends');
await A.fill('#i-name2', 'Hosty');
await A.click('#b-name-ok');
await A.click('#b-host');
await A.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__boost.lobby.code);
B = await open(PB, withQ(base + '?' + cbQ('guest') + '&join=' + code));
await B.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
await B.fill('#i-name2', 'Guesty');
await B.click('#b-name-ok');
await B.waitForFunction(() => window.__boost?.lobby?.players?.length >= 2, null, { timeout: 40000 });
await A.click('#l-start');
await B.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0, null, { timeout: 20000 });
await B.waitForTimeout(4500);
const look = () => {
  const g = window.__boost, w = g.world, m = g.ball.mesh;
  const v = m.position.clone();
  return { tick: w.tick, snapTick: g.lastSnapTick, ping: Math.round(g.lobby?.players.find((p) => p.id === g.myId)?.ping ?? 0), fps: Math.round(g.__fps ?? 0), age: Math.round(performance.now() - g.lastSnapAt), cars: w.cars.map((c) => [Math.round(c.pos.x), Math.round(c.pos.y)].join(',')).join(' '), phase: w.phase, ball: [w.ball.pos.x, w.ball.pos.y, w.ball.pos.z].map((q) => Math.round(q)), vis: m.visible, inScene: !!m.parent, mesh: m.position.toArray().map((q) => +q.toFixed(1)), scale: +m.scale.x.toFixed(2), opacity: m.material.opacity ?? 1, finite: [v.x, v.y, v.z].every(Number.isFinite) };
};
const rows = [];
const t0 = Date.now();
let n = 0;
for (const P of [A, B]) await P.evaluate(() => { const g = window.__boost; let n = 0, t = performance.now(); const f = () => { n++; const now = performance.now(); if (now - t > 1000) { g.__fps = (n * 1000) / (now - t); n = 0; t = now; } requestAnimationFrame(f); }; f(); });
for (const k of ['KeyW']) { await A.keyboard.down(k); await B.keyboard.down(k); }
while ((Date.now() - t0) / 1000 < secs) {
  await A.waitForTimeout(1000);
  const [a, b] = await Promise.all([A.evaluate(look), B.evaluate(look)]);
  rows.push({ a, b, at: Date.now() });
  if (out && n++ % 8 === 2) await Promise.all([A.screenshot({ path: `${out}/boost-${n}-host.png` }), B.screenshot({ path: `${out}/boost-${n}-guest.png` })]);
}
let hidden = 0, nan = 0, apart = 0, play = 0;
{
  // (the match's clock against real time, on the host; how far behind the host the guest's view runs)
  const tps = ((rows.at(-1).a.tick - rows[0].a.tick) / ((rows.at(-1).at - rows[0].at) / 1000)).toFixed(0);
  const lags = rows.map(({ a, b }) => ((a.tick - b.snapTick) / 120) * 1000).sort((x, y) => x - y);
  const ages = rows.map(({ b }) => b.age).sort((x, y) => x - y);
  const fa = rows.map(({ a }) => a.fps), fb = rows.map(({ b }) => b.fps);
  console.log(`host ticks/s ${tps} (120 = real time) · guest behind host: median ${Math.round(lags[lags.length >> 1])} ms, worst ${Math.round(lags.at(-1))} ms · snapshot age worst ${ages.at(-1)} ms · fps host ${Math.min(...fa)}-${Math.max(...fa)} guest ${Math.min(...fb)}-${Math.max(...fb)}`);
}
for (const { a, b } of rows) {
  if (a.phase !== 'play') continue;
  play++;
  if (!b.vis || !b.inScene || b.scale <= 0 || b.opacity < 0.5) hidden++;
  if (!b.finite) nan++;
  if (Math.hypot(a.ball[0] - b.ball[0], a.ball[1] - b.ball[1], a.ball[2] - b.ball[2]) > 600) apart++;
}
const modes = await Promise.all([A, B].map((P) => P.evaluate(() => ({ lean: window.__boost.stage.lean, cars: window.__boost.world.cars.map((c) => Math.round(Math.hypot(c.pos.x, c.pos.y))) }))));
console.log(`Chromebook mode: host ${modes[0].lean}, guest ${modes[1].lean} · cars' distance from centre (host's view ${modes[0].cars.join('/')}, guest's ${modes[1].cars.join('/')})`);
if (modes[0].lean !== (cb === 'both' || cb === 'host') || modes[1].lean !== (cb === 'both' || cb === 'guest')) errs.push('a browser is not in the mode asked for');
console.log(`boostball: ${rows.length} looks (${play} in play)`);
console.log(`guest's ball: not drawn ${hidden}, not a number ${nan}, far from the host's ${apart}`);
for (const { a, b } of rows.filter((r, k) => k % 6 === 0).slice(0, 8)) console.log(`  host ${a.phase} ${a.ball.join(',')} | guest ${b.phase} ${b.ball.join(',')} vis ${b.vis} scale ${b.scale}`);
if (args.includes('--verbose')) for (const { a, b } of rows) console.log(`  fps ${a.fps}/${b.fps} lag ${Math.round(((a.tick - b.snapTick) / 120) * 1000)} ms snapAge ${b.age} | host cars ${a.cars} | guest cars ${b.cars}`);
if (errs.length) console.log('errors:', [...new Set(errs)].slice(0, 3).join(' | '));
const bad = hidden || nan || apart > 2 || play < 10 || errs.length;
console.log([...new Set(links)].join('\n') || '(no link lines)');
console.log(bad ? 'FAIL' : 'PASS');
await browser.close();
process.exit(bad ? 1 : 0);
