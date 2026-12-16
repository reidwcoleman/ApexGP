// Online play the way it's really reached, on the live site: two Chromebooks (their user agent), each in
// the about:blank tab that pressing 3 on the Sports Hub front page opens. The host picks Boostball there
// and opens a room; the friend opens the invite link, presses 3, and is taken straight into the room.
// Checks the friend gets in, how (direct or the room server), and that the ball is in the same place on
// both screens.
//   node tools/blanknet.mjs [--site https://eplnewshub.com] [--nortc guest|stuck|none] [--secs 20] [--out dir]
// --nortc guest: the friend's browser has no WebRTC at all (a locked-down school Chromebook)
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const site = arg('site', 'https://eplnewshub.com').replace(/\/$/, '');
const noRtc = arg('nortc', 'guest');
const secs = Number(arg('secs', 20));
const out = arg('out', '');
if (out) fs.mkdirSync(out, { recursive: true });
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 16093.68.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

// (not marked as automated: the games picker skips itself for test tools, and this is the real way in)
// (headless Chrome now and then fails to start: a few tries)
let browser;
for (let tries = 0; !browser && tries < 4; tries++) {
  try {
    browser = await chromium.launch({ executablePath: CHROME, headless: true, timeout: 60000, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-blink-features=AutomationControlled'] });
  } catch {
    await new Promise((r) => setTimeout(r, 4000));
  }
}
if (!browser) { console.log('FAIL: the browser would not start'); process.exit(1); }
const lines = [], errs = [];
const chromebook = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, userAgent: CROS });
  // (no ads in a test)
  await ctx.route(/googlesyndication|doubleclick|adtrafficquality|googleadservices/, (r) => r.abort());
  if (name === 'friend' && noRtc === 'guest') await ctx.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; });
  if (name === 'friend' && noRtc === 'stuck') await ctx.addInitScript(() => { const R = window.RTCPeerConnection; if (!R) return; window.RTCPeerConnection = function (c) { return new R({ ...(c || {}), iceServers: [], iceTransportPolicy: 'relay' }); }; window.RTCPeerConnection.prototype = R.prototype; });
  ctx.on('console', (m) => /^\[link\]/.test(m.text()) && lines.push(`${name}: ${m.text()}`));
  ctx.on('weberror', (e) => errs.push(`${name}: ${e.error().message.slice(0, 120)}`));
  return ctx;
};
/** the opening ad (src/news/opening.ts): wait out its five seconds */
const pastAd = (page) => page.click('#hub-opening .go.ready', { timeout: 30000 });
/** the front page, then 3: the about:blank tab, and the game's frame inside it */
const pressThree = async (ctx, url) => {
  const front = await ctx.newPage();
  await front.goto(url);
  await front.waitForSelector('#main .zone, #main .empty', { timeout: 30000 }).catch(() => {});
  await pastAd(front);
  const [tab] = await Promise.all([ctx.waitForEvent('page'), front.keyboard.press('3')]);
  await tab.waitForLoadState();
  await pastAd(tab);
  const frame = async (re) => {
    for (let i = 0; i < 120; i++) {
      const f = tab.frames().find((x) => re.test(x.url()));
      if (f) return f;
      await tab.waitForTimeout(500);
    }
    throw new Error('no frame ' + re);
  };
  return { tab, frame, blank: tab.url() };
};

const t0 = Date.now();
const log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s ${s}`);

// the host
const H = await chromebook('host');
const h = await pressThree(H, site + '/?t=' + Date.now());
log(`host: the tab is ${h.blank}`);
const pick = await h.frame(/play\.html/);
await pick.waitForSelector('#picker:not([hidden])', { timeout: 30000 });
await pick.click('button[aria-label="Play Boostball"]');
const A = await h.frame(/boost\.html/);
await A.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
log(`host: Boostball loaded in the tab (a Chromebook: ${await A.evaluate(() => navigator.userAgent.includes('CrOS'))})`);
await A.click('text=Play with friends');
await A.fill('#i-name2', 'Hosty');
await A.click('#b-name-ok');
await A.click('#b-host');
await A.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__boost.lobby.code);
// the invite link, as the game makes it (the front page with the room in it)
const enc = Buffer.from(`boost.html?join=${code}`).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const invite = `${site}/?go=${enc}`;
log(`host: room ${code}, invite ${invite}`);

// the friend
const G = await chromebook('friend');
const g = await pressThree(G, invite);
log(`friend: the tab is ${g.blank}`);
const B = await g.frame(/boost\.html/);
await B.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await B.fill('#i-name2', 'Friendy');
await B.click('#b-name-ok');
await B.waitForFunction(() => window.__boost?.lobby?.players?.length >= 2, null, { timeout: 40000 });
log('friend: in the room');
await A.click('#l-start');
await B.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0, null, { timeout: 20000 });
log('both: in the match');
await B.waitForTimeout(4000);
const look = () => {
  const w = window.__boost.world;
  return { phase: w.phase, ball: [w.ball.pos.x, w.ball.pos.y, w.ball.pos.z], v: Math.hypot(w.ball.vel.x, w.ball.vel.y, w.ball.vel.z), ping: window.__boost.net?.rtt ?? window.__boost.lobby?.ping ?? null };
};
let n = 0, far = 0, play = 0;
for (const k of ['KeyW']) { await h.tab.keyboard.down(k); await g.tab.keyboard.down(k); }
const end = Date.now() + secs * 1000;
while (Date.now() < end) {
  const [a, b] = await Promise.all([A.evaluate(look), B.evaluate(look)]);
  n++;
  if (a.phase === 'play' && b.phase === 'play') {
    play++;
    const gap = Math.hypot(a.ball[0] - b.ball[0], a.ball[1] - b.ball[1]);
    // (the friend sees the ball a moment behind: allow for how far it travels in a quarter second)
    if (gap > 300 + a.v * 0.25) far++;
    console.log(`   gap ${gap.toFixed(0)} cm, ball ${a.v.toFixed(0)} cm/s`);
  }
  if (out && n % 6 === 3) {
    await h.tab.screenshot({ path: `${out}/host-${n}.png` });
    await g.tab.screenshot({ path: `${out}/friend-${n}.png` });
  }
  await B.waitForTimeout(1000);
}
console.log([...new Set(lines)].join('\n') || '(no link lines)');
if (errs.length) console.log('errors: ' + [...new Set(errs)].slice(0, 4).join(' | '));
log(`ball: ${play} looks in play, ${far} far apart`);
const ok = play >= 5 && far === 0 && !errs.length && lines.some((l) => l.startsWith('friend: [link] ctl open'));
console.log(ok ? 'PASS' : 'FAIL');
await browser.close();
process.exit(ok ? 0 : 1);
