// Boostball: joining a match already on, and never being put out of one.
//  1. A hosts, B joins, the match starts (bots: --bots full fills seats, none plays without).
//  2. C joins mid-match: C must be in the match at once, driving a car (a bot's seat with bots on, a new
//     car without), and B must see C's car.
//  3. B's line goes down for 60 s (every try to reconnect fails): B must stay in the match the whole time
//     (reconnecting), then get back in and drive their own car again.
//   node tools/boostmidjoin.mjs [--port 5191] [--bots full|none] [--cb both|none] [--outage 60]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const port = opt('port', '5191');
const bots = opt('bots', 'full');
const cb = opt('cb', 'both') === 'both' ? 'chromebook=1' : 'chromebook=0';
const outage = Number(opt('outage', 60));
// (--base https://eplnewshub.com: the live site, its game page in the front page's frame)
const base = `${opt('base', `http://localhost:${port}`)}/boost.html?${cb}`;
const LIVE = !/^http:\/\/localhost/.test(base);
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
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999';
    document.body.append(f);
  }, url);
  const h = await (await p.waitForSelector('#hub-f')).contentFrame();
  return Object.assign(h, { keyboard: p.keyboard, bringToFront: () => p.bringToFront(), screenshot: (o) => p.screenshot(o) });
};
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const lines = [];
const page = async (name) => {
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  p.on('console', (m) => /^\[net\]/.test(m.text()) && lines.push(`${name}: ${m.text()}`));
  return p;
};
const results = [];
const check = (what, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok ' : 'BAD'} ${what}${extra ? ' · ' + extra : ''}`);
};
const A = await open(await page('host'), base);
await A.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
await A.click('text=Play with friends');
await A.fill('#i-name2', 'Hosty');
await A.click('#b-name-ok');
await A.click('#b-host');
await A.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__boost.lobby.code);
const join = async (name) => {
  const P = await open(await page(name), `${base}&join=${code}`);
  const t = Date.now();
  await P.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
  console.log(`  (${name}'s page loaded in ${((Date.now() - t) / 1000).toFixed(1)} s)`);
  if (await P.isVisible('#i-name2')) {
    await P.fill('#i-name2', name);
    await P.click('#b-name-ok');
  }
  return P;
};
const B = await join('Bee');
await B.waitForFunction(() => window.__boost?.lobby?.players?.length >= 2, null, { timeout: 40000 });
await A.evaluate((b) => {
  const g = window.__boost;
  g.lobby.minutes = 20;
  g.lobby.bots = b;
  g.lobby.size = 2;
}, bots);
await A.click('#l-start');
await B.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0, null, { timeout: 20000 });
await B.waitForTimeout(4500);
const carsBefore = await A.evaluate(() => window.__boost.world.cars.length);

/** is P driving its own car: holding W on P moves its car on the host's screen */
async function drives(P) {
  const me = await P.evaluate(() => window.__boost.me);
  const id = await P.evaluate(() => window.__boost.myId);
  const owner = await A.evaluate((i) => window.__boost.owners[i], me);
  const at = () => A.evaluate((i) => { const c = window.__boost.world.cars[i]; return c ? [c.pos.x, c.pos.y] : [0, 0]; }, me);
  await P.bringToFront();
  const p0 = await at();
  await P.keyboard.down('KeyW');
  await P.waitForTimeout(1800);
  await P.keyboard.up('KeyW');
  const p1 = await at();
  return { me, mine: owner === id, moved: Math.round(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])) };
}

// ---- 2: C joins mid-match
const t0 = Date.now();
const C = await join('Cee');
const tj = Date.now();
let inMatch = true;
await C.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0 && performance.now() - window.__boost.lastSnapAt < 300, null, { timeout: 30000, polling: 100 }).catch(() => (inMatch = false));
check('C joined straight into the match on', inMatch, `${((Date.now() - tj) / 1000).toFixed(1)} s after its page was ready`);
if (inMatch) {
  await C.waitForTimeout(1000);
  const d = await drives(C);
  check("C drives its own car", d.mine && d.moved > 300, `car ${d.me}, moved ${d.moved} uu on the host's screen`);
  if (opt('out', '')) {
    await B.screenshot({ path: `${opt('out', '')}/b-sees-c.png` });
    await C.screenshot({ path: `${opt('out', '')}/c-joined.png` });
  }
  const carsAfter = await A.evaluate(() => window.__boost.world.cars.length);
  check(bots === 'full' ? "C took a bot's seat (no extra car)" : 'C got a new car', bots === 'full' ? carsAfter === carsBefore : carsAfter === carsBefore + 1, `cars ${carsBefore} -> ${carsAfter}`);
  const seen = await B.evaluate((i) => ({ n: window.__boost.world.cars.length, name: window.__boost.world.players[i]?.name }), d.me);
  check("B's match has C's car", seen.name === 'Cee' && seen.n === carsAfter, `B sees ${seen.n} cars, car ${d.me} is ${seen.name}`);
  const sc = await A.evaluate(() => window.__boost.world.score.join('-'));
  const cs = await C.evaluate(() => ({ score: window.__boost.world.score.join('-'), clock: Math.round(window.__boost.world.clock) }));
  const ac = await A.evaluate(() => Math.round(window.__boost.world.clock));
  check("C's score and clock are the match's", cs.score === sc && Math.abs(cs.clock - ac) <= 2, `host ${sc} ${ac}s · C ${cs.score} ${cs.clock}s`);
}

// ---- 3: B's line down for a long time: never put out
if (outage > 0) {
  const t1 = Date.now();
  await B.evaluate(() => {
    const g = window.__boost.guest;
    const P = Object.getPrototypeOf(g.peer);
    const real = P.connect;
    window.__realConnect = real;
    // (every new connection goes nowhere: the network's down)
    P.connect = function () {
      return { open: false, via: 'direct', on() { return this; }, send() {}, close() {} };
    };
    g.ctl.close();
  });
  let out = '';
  for (let s = 0; s < outage; s += 5) {
    await B.waitForTimeout(5000);
    const st = await B.evaluate(() => ({ mode: window.__boost.mode, rec: window.__boost.guest?.reconnecting, has: !!window.__boost.guest }));
    if (st.mode !== 'guest' || !st.has) {
      out = `put out after ${((Date.now() - t1) / 1000).toFixed(0)} s (${JSON.stringify(st)})`;
      break;
    }
  }
  check(`B stayed in the match through a ${outage} s outage`, !out, out || 'still in, reconnecting');
  const hud = await B.evaluate(() => document.querySelector('#ui')?.innerText.match(/RECONNECTING…|Still reconnecting[^.]*/g)?.join(' | ') ?? '');
  check('B is told it is reconnecting', /RECONNECTING/.test(hud), hud);
  await B.evaluate(() => (Object.getPrototypeOf(window.__boost.guest.peer).connect = window.__realConnect));
  const t2 = Date.now();
  let back = true;
  await B.waitForFunction(() => window.__boost.guest && !window.__boost.guest.reconnecting && window.__boost.myId === window.__boost.guest.id && window.__boost.mode === 'guest' && window.__boost.me >= 0 && performance.now() - window.__boost.lastSnapAt < 300, null, { timeout: 30000, polling: 100 }).catch((e) => {
    back = false;
    console.log('  (B not back: ' + String(e.message).split('\n')[0] + ')');
  });
  check('B back once the network is', back, `${((Date.now() - t2) / 1000).toFixed(1)} s after`);
  if (back) {
    const d = await drives(B);
    check('B drives its own car again', d.mine && d.moved > 300, `car ${d.me}, moved ${d.moved} uu`);
  }
}
console.log([...new Set(lines)].slice(0, 12).join('\n'));
if (errs.length) console.log('errors:', [...new Set(errs)].slice(0, 4).join(' | '));
const bad = results.some((r) => !r) || errs.length;
console.log(bad ? 'FAIL' : 'PASS');
await browser.close();
process.exit(bad ? 1 : 0);
