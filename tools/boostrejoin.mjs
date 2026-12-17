// Boostball online: does a guest get back into the match after their line drops? A host and a guest
// (Chromebook mode by default) start a match, then the guest's connection is broken four ways in turn:
//   close  - the connection closes (school wifi blinking, the room server restarting)
//   quiet  - it goes silent without closing (a stalled network: nothing in or out for 7 s)
//   reload - the guest's page reloads (a Chromebook's tab thrown out and brought back)
//   hostdrop - the host's end of the line drops instead
//   bye    - the host closes their tab (the guest must hear at once, not wait to reconnect)
// After each of the first three: the guest is back in the same match, driving their own car (not a bot).
//   node tools/boostrejoin.mjs [--port 5191] [--cb both|host|guest|none] [--nortc none|guest] [--cpu both:4]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const port = opt('port', '5191');
// (--base https://eplnewshub.com: the live site, its game page in the front page's frame; no reload case there)
const base = `${opt('base', `http://localhost:${port}`)}/boost.html`;
const LIVE = !/^http:\/\/localhost/.test(base);
const cb = opt('cb', 'both');
const cbQ = (name) => (cb === 'both' || cb === name ? 'chromebook=1' : 'chromebook=0');
const noRtc = opt('nortc', 'none');
const [cpuWho, cpuRate] = (opt('cpu', 'none') + ':4').split(':');
const only = opt('only', LIVE ? 'close,quiet,hostdrop,bye' : 'close,quiet,hostdrop,reload,bye').split(',');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const lines = [];
const errs = [];
const page = async (name) => {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  if (noRtc === 'both' || (noRtc === 'guest' && name === 'guest')) await p.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; });
  if (cpuWho === 'both' || cpuWho === name) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: Number(cpuRate) });
  const T0 = Date.now();
  p.on('console', (m) => /^\[(link|net)\]/.test(m.text()) && lines.push(`${name}: ${process.env.TIMES ? ((Date.now() - T0) / 1000).toFixed(1) + ' ' : ''}${m.text()}`));
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  return p;
};
const open = async (p, url) => {
  if (!LIVE) {
    await p.goto(url);
    return p;
  }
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
  return Object.assign(h, { keyboard: p.keyboard, bringToFront: () => p.bringToFront(), goto: (u) => p.goto(u) });
};
const PA = await page('host');
const PB = await page('guest');
const A = await open(PA, `${base}?${cbQ('host')}`);
await A.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
await A.click('text=Play with friends');
await A.fill('#i-name2', 'Hosty');
await A.click('#b-name-ok');
await A.click('#b-host');
await A.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__boost.lobby.code);
const join = async () => {
  await B.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
  // (a car already named goes straight in)
  if (await B.isVisible('#i-name2')) {
    await B.fill('#i-name2', 'Guesty');
    await B.click('#b-name-ok');
  }
};
const B = await open(PB, `${base}?${cbQ('guest')}&join=${code}`);
await join();
await B.waitForFunction(() => window.__boost?.lobby?.players?.length >= 2, null, { timeout: 40000 });
// (a long match, so it's still on through every drop)
await A.evaluate(() => (window.__boost.lobby.minutes = 20));
await A.click('#l-start');
await B.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0, null, { timeout: 20000 });
await B.waitForTimeout(4500);
const guestId = () => B.evaluate(() => window.__boost.myId);

/** is the guest driving its own car? its id owns the car on the host, and holding W on the guest moves it there */
async function driving(label) {
  const me = await B.evaluate(() => window.__boost.me);
  const id = await guestId();
  const owner = await A.evaluate((i) => window.__boost.owners[i], me);
  const at = () => A.evaluate((i) => { const c = window.__boost.world.cars[i]; return [c.pos.x, c.pos.y]; }, me);
  await B.bringToFront();
  const p0 = await at();
  await B.keyboard.down('KeyW');
  await B.keyboard.down('KeyA');
  await B.waitForTimeout(1800);
  await B.keyboard.up('KeyA');
  await B.keyboard.up('KeyW');
  const p1 = await at();
  const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const hud = await B.evaluate(() => document.querySelector('#ui')?.innerText.match(/RECONNECTING…|CONNECTION LOST…|PING \d+ ms/)?.[0] ?? '');
  const ok = me >= 0 && owner === id && moved > 300;
  console.log(`${label}: guest car ${me}, owned on the host by ${owner === id ? 'the guest' : owner}, moved ${Math.round(moved)} uu on the host's screen, guest HUD "${hud}" -> ${ok ? 'ok' : 'BAD'}`);
  return ok;
}
async function back(label, t0, was) {
  try {
    await B.waitForFunction((was) => window.__boost.guest && !window.__boost.guest.reconnecting && window.__boost.guest.id !== was && window.__boost.myId === window.__boost.guest.id && window.__boost.mode === 'guest' && window.__boost.me >= 0 && performance.now() - window.__boost.lastSnapAt < 200, was, { timeout: 60000, polling: 100 });
  } catch {
    console.log(`${label}: never came back (${await B.evaluate(() => JSON.stringify({ mode: window.__boost.mode, me: window.__boost.me, rec: window.__boost.guest?.reconnecting, has: !!window.__boost.guest }))})`);
    return false;
  }
  // (the host has the guest's car owned by its new connection once its welcome went out)
  // (polled from here: a background tab's own waiting is slowed right down)
  const id = await guestId();
  for (let k = 0; k < 100 && !(await A.evaluate((id) => window.__boost.owners.includes(id), id)); k++) await new Promise((r) => setTimeout(r, 100));
  console.log(`${label}: back in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return true;
}
const results = [];
results.push(await driving('before'));
if (only.includes('close')) {
  const was = await guestId();
  const t0 = Date.now();
  await B.evaluate(() => window.__boost.guest.ctl.close());
  results.push((await back('close', t0, was)) && (await driving('close')));
}
if (only.includes('quiet')) {
  const was = await guestId();
  const t0 = Date.now();
  // (nothing in or out: snapshots and pings ignored, inputs not sent, for 7 s)
  await B.evaluate(() => {
    const G = window.__boost.guest;
    const P = Object.getPrototypeOf(G);
    const send = P.send, inputs = P.inputs, snap = G.onSnap;
    let mute = true;
    G.send = function (m) { if (!mute) send.call(this, m); };
    G.inputs = function (b) { if (!mute) inputs.call(this, b); };
    G.onSnap = (s) => !mute && snap(s);
    // (pongs too: the ctl's own send)
    const c = G.ctl, cs = c.send.bind(c);
    c.send = (m) => !mute && cs(m);
    setTimeout(() => (mute = false), 7000);
  });
  await B.waitForFunction(() => window.__boost.guest?.reconnecting, null, { timeout: 9000, polling: 50 }).then(() => console.log(`quiet: noticed after ${((Date.now() - t0) / 1000).toFixed(1)} s`), () => console.log('quiet: never noticed'));
  results.push((await back('quiet', t0, was)) && (await B.waitForTimeout(Math.max(0, 7300 - (Date.now() - t0))), await driving('quiet')));
}
if (only.includes('hostdrop')) {
  const was = await guestId();
  // (the host's side of the line drops instead: its wifi blinking)
  const t0 = Date.now();
  await A.evaluate(() => [...window.__boost.host.guests.values()].forEach((g) => g.ctl?.close()));
  results.push((await back('hostdrop', t0, was)) && (await driving('hostdrop')));
}
if (only.includes('reload')) {
  const was = await guestId();
  const t0 = Date.now();
  await B.reload();
  await join();
  results.push((await back('reload', t0, was)) && (await driving('reload')));
}
if (only.includes('bye')) {
  const t0 = Date.now();
  await A.goto('about:blank');
  let msg = '';
  try {
    await B.waitForFunction(() => /host left/i.test(document.querySelector('#ui')?.innerText ?? ''), null, { timeout: 8000, polling: 100 });
    msg = `told in ${((Date.now() - t0) / 1000).toFixed(1)} s`;
  } catch {
    msg = 'NOT told within 8 s';
  }
  console.log(`bye: guest ${msg}`);
  results.push(msg.startsWith('told'));
}
console.log([...new Set(lines)].join('\n'));
if (errs.length) console.log('errors:', [...new Set(errs)].slice(0, 4).join(' | '));
const bad = results.some((r) => !r) || errs.length;
console.log(bad ? 'FAIL' : 'PASS');
await browser.close();
process.exit(bad ? 1 : 0);
