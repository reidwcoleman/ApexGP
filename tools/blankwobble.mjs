// Wobble Mania online the way it's really reached, on the live site: two Chromebooks (their user agent),
// each in the about:blank tab that pressing 3 on the Sports Hub front page opens. The host picks Wobble
// Mania there and opens a party; the friend opens the invite link, presses 3, and is taken into the party.
// The show starts; mid-round the friend's lines are cut and it must get back in as the same bean.
//   node tools/blankwobble.mjs [--site https://eplnewshub.com] [--nortc guest|stuck|none] [--secs 20]
// --nortc guest: the friend's browser has no WebRTC at all (a locked-down school Chromebook)
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const site = arg('site', 'https://eplnewshub.com').replace(/\/$/, '');
const noRtc = arg('nortc', 'guest');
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
const H = await chromebook('host');
const h = await pressThree(H, site + '/?t=' + Date.now());
log(`host: the tab is ${h.blank}`);
const pick = await h.frame(/play\.html/);
await pick.waitForSelector('#picker:not([hidden])', { timeout: 30000 });
await pick.click('button[aria-label="Play Wobble Mania"]');
const A = await h.frame(/marbles\.html/);
await A.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
log(`host: Wobble Mania loaded in the tab (a Chromebook: ${await A.evaluate(() => navigator.userAgent.includes('CrOS'))})`);
await A.evaluate(() => window.__marbles.hostParty());
await A.waitForFunction(() => window.__marbles.host?.code && window.__marbles.host.peer.open, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__marbles.host.code);
const enc = Buffer.from(`marbles.html?join=${code}`).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const invite = `${site}/?go=${enc}`;
log(`host: party ${code}, invite ${invite}`);
const G = await chromebook('friend');
const g = await pressThree(G, invite);
log(`friend: the tab is ${g.blank}`);
const B = await g.frame(/marbles\.html/);
await B.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await A.waitForFunction(() => window.__marbles.members.length === 2, null, { timeout: 60000 });
log('friend: in the party');
await A.evaluate(() => [...document.querySelectorAll('button')].find((b) => /start/i.test(b.textContent))?.click());
await Promise.all([A, B].map((f) => f.waitForFunction(() => window.__marbles.state === 'play', null, { timeout: 120000 })));
const look = () => {
  const m = window.__marbles;
  const me = m.racers.find((r) => r.local && r.c.player);
  return { state: m.state, key: m.showNo * 100 + m.roundIdx, me: me?.c.id, pos: Object.fromEntries(m.racers.filter((r) => !r.out).map((r) => [r.c.id, [r.m.pos.x, r.m.pos.z]])) };
};
const a0 = await A.evaluate(look), b0 = await B.evaluate(look);
log(`both playing round ${a0.key} (same: ${a0.key === b0.key}); the friend is bean ${b0.me}`);
let fails = [];
if (a0.key !== b0.key) fails.push('not the same round');
const gaps = async () => {
  const [a, b] = await Promise.all([A.evaluate(look), B.evaluate(look)]);
  let gap = 0;
  for (const id in a.pos) if (b.pos[id]) gap = Math.max(gap, Math.hypot(a.pos[id][0] - b.pos[id][0], a.pos[id][1] - b.pos[id][1]));
  return gap;
};
for (let i = 0; i < 4; i++) {
  await B.waitForTimeout(2000);
  log(`  worst bean gap ${(await gaps()).toFixed(1)} m`);
}
await B.evaluate(() => { const g = window.__marbles.guest; g.ctl.close(); g.gm.close(); });
log('friend: lines cut');
try {
  // (the friend's side notices at once: it's lost, then back with a fresh line)
  await B.waitForFunction(() => window.__marbles.guest?.lost > 0, null, { timeout: 10000 });
  await B.waitForFunction(() => window.__marbles.guest?.lost === 0 && window.__marbles.guest.ctl?.open, null, { timeout: 45000 });
  await A.waitForFunction(() => window.__marbles.host.here([...window.__marbles.host.guests.keys()][0]), null, { timeout: 20000 });
  const b1 = await B.evaluate(look);
  log(`friend: back in, bean ${b1.me}, ${b1.state}`);
  if (b1.me !== b0.me) fails.push('came back as another bean');
} catch {
  fails.push("the friend didn't get back in");
}
await B.waitForTimeout(3000);
const gap = await gaps();
log(`  worst bean gap after ${gap.toFixed(1)} m`);
if (gap > 6) fails.push(`beans ${gap.toFixed(1)} m apart`);
console.log([...new Set(lines)].join('\n') || '(no link lines)');
if (errs.length) fails.push('errors: ' + [...new Set(errs)].slice(0, 4).join(' | '));
if (!lines.some((l) => l.startsWith('friend: [link] ctl open'))) fails.push('no friend link');
console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'PASS');
await browser.close();
process.exit(fails.length ? 1 : 0);
