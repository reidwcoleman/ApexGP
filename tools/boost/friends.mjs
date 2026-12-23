// Playing with a friend, start to finish, in one mix of modes: the host makes a lobby and picks an arena, the friend types
// the code in, they chat, play, both see each other's car and a goal, then play again somewhere else.
//   node tools/boost/friends.mjs <base url> <host: cb|full> <guest: cb|full> <direct|cloud> [first arena] [second arena]
// A cb player's page runs with the processor slowed 6 times. cloud: the friend has no direct line, and only the room server on
// Cloudflare is there. Exits 1 if anything failed.
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [base, hostM, guestM, way, map1 = 'miami', map2 = 'tokyo'] = process.argv.slice(2), LIVE = !base.includes('localhost');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const errs = [], res = [];
const check = (what, ok, extra = '') => { res.push(!!ok); console.log(`${ok ? 'ok ' : 'BAD'} ${what}${extra ? ' · ' + extra : ''}`); };
const only = (rtc) => {
  if (!rtc) { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; }
  const gone = /gist\.githubusercontent|trycloudflare\.com|\.lhr\.life|\.run\.app/, f = window.fetch, W = window.WebSocket;
  window.fetch = (u, o) => (gone.test(String(u)) ? Promise.reject(new TypeError('gone')) : f(u, o));
  window.WebSocket = class extends W { constructor(u, p) { if (gone.test(String(u))) throw new Error('gone'); super(u, p); } };
};
async function open(name, mode) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  p.on('console', (m) => { if (/^\[link\].*open/.test(m.text())) console.log(`    ${name} ${m.text()}`); });
  if (way === 'cloud') await p.addInitScript(only, name === 'host');
  const url = `${base}/boost.html?chromebook=${mode === 'cb' ? 1 : 0}`;
  let f = p;
  if (LIVE) {
    // (the front page, the game in its frame, as a player has it)
    await p.route(/googlesyndication|doubleclick|adtrafficquality|googleadservices/, (rt) => rt.abort());
    await p.goto(base + '/');
    await p.evaluate((u) => { const f = document.createElement('iframe'); f.id = 'hub-f'; f.src = u; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999'; document.body.append(f); }, url);
    f = await (await p.waitForSelector('#hub-f')).contentFrame();
  } else await p.goto(url);
  await f.waitForFunction(() => window.__ready === true, null, { timeout: 80000 });
  if (mode === 'cb') await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
  return { f, p, name };
}
const [H, G] = await Promise.all([open('host', hostM), open('guest', guestM)]);
const lean = (x) => x.f.evaluate(() => document.documentElement.classList.contains('lean'));
check('each in its own mode', (await lean(H)) === (hostM === 'cb') && (await lean(G)) === (guestM === 'cb'), `host ${hostM}, guest ${guestM}`);
await H.f.click('text=Play with friends');
await H.f.fill('#i-name2', 'Hosty');
await H.f.click('#b-name-ok');
await H.f.click('#b-host');
await H.f.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 40000 });
const code = await H.f.evaluate(() => window.__boost.lobby.code);
await H.f.click(`#l-map [data-v="${map1}"]`);
await H.f.evaluate(() => { window.__boost.lobby.bots = 'none'; });
// the friend types the code on the main menu
let t = Date.now();
await G.f.fill('#i-code-main', code);
await G.f.click('#b-join-main');
if (await G.f.isVisible('#i-name2')) { await G.f.fill('#i-name2', 'Guesty'); await G.f.click('#b-name-ok'); }
const inLobby = await G.f.waitForFunction(() => window.__boost?.lobby?.players?.length >= 2, null, { timeout: 40000 }).then(() => 1, () => 0);
check('friend in the lobby by its code', inLobby, `${((Date.now() - t) / 1000).toFixed(1)} s`);
if (!inLobby) { console.log(await G.f.evaluate(() => document.querySelector('#ui').innerText.slice(0, 400))); await browser.close(); process.exit(1); }
await G.f.click('.team.o h3 button');
await G.f.waitForFunction(() => window.__boost.lobby.players.some((p) => p.name === 'Guesty' && p.team === 1), null, { timeout: 15000 });
for (const [x, y, s] of [[H, G, 'hi from host'], [G, H, 'hi from guest']]) {
  await x.f.fill('#l-chat', s);
  await x.f.press('#l-chat', 'Enter');
  check(`${x.name}'s chat arrives`, await y.f.waitForFunction((s) => document.querySelector('#l-log').innerText.includes(s), s, { timeout: 8000 }).then(() => 1, () => 0));
}
const car = (x, i) => x.f.evaluate((i) => { const c = window.__boost.world.cars[i].pos; return [c.x, c.y, c.z]; }, i);
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
async function match(n, map) {
  await H.f.click('#l-start');
  const on = await G.f.waitForFunction(() => window.__boost.mode === 'guest' && window.__boost.me >= 0 && window.__boost.world.phase === 'play', null, { timeout: 40000 }).then(() => 1, () => 0);
  check(`match ${n} starts for both`, on);
  if (!on) return;
  await G.f.waitForTimeout(400);
  const look = (x) => x.f.evaluate(() => [window.__boost.stage.map.id, window.__boost.world.cars.length, window.__boost.lobby.rolled ?? window.__boost.lobby.weather].join(' '));
  const lh = await look(H), lg = await look(G);
  check('same arena, cars and weather', lh === lg && lh.startsWith(map), `${lh} | ${lg}`);
  const [gi, hi] = [await G.f.evaluate(() => window.__boost.me), await H.f.evaluate(() => window.__boost.me)];
  // frames drawn and the longest wait between word from the host, over the drive
  for (const x of [H, G]) await x.f.evaluate(() => { const s = (window.__fr = { n: 0, t0: performance.now(), gap: 0, stop: false }); const f = () => { if (s.stop) return; s.n++; if (window.__boost.mode === 'guest') s.gap = Math.max(s.gap, performance.now() - window.__boost.lastSnapAt); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const a0 = await car(H, gi), b0 = await car(G, hi);
  await Promise.all([H.p.keyboard.down('KeyW'), G.p.keyboard.down('KeyW')]);
  await G.f.waitForTimeout(1400);
  await Promise.all([H.p.keyboard.up('KeyW'), G.p.keyboard.up('KeyW')]);
  await G.f.waitForTimeout(1800);
  const [ga, gg, ha, hg] = await Promise.all([car(H, gi), car(G, gi), car(H, hi), car(G, hi)]);
  check("host sees the friend's car drive", far(ga, a0) > 300, `${far(ga, a0).toFixed(0)} uu`);
  check("friend sees the host's car drive", far(hg, b0) > 300, `${far(hg, b0).toFixed(0)} uu`);
  check('both screens agree', far(ga, gg) < 150 && far(ha, hg) < 150, `friend's car ${far(ga, gg).toFixed(0)}, host's car ${far(ha, hg).toFixed(0)} uu apart`);
  await H.f.evaluate(() => { const b = window.__boost.world.ball; b.pos.set?.(200, 4900, 300) ?? Object.assign(b.pos, { x: 200, y: 4900, z: 300 }); b.vel.set?.(0, 3000, 0) ?? Object.assign(b.vel, { x: 0, y: 3000, z: 0 }); });
  const goal = await G.f.waitForFunction(() => window.__boost.world.score[0] >= 1, null, { timeout: 12000 }).then(() => 1, () => 0);
  const ban = await G.f.waitForFunction(() => document.querySelector('#h-banner').classList.contains('on'), null, { timeout: 4000 }).then(() => 1, () => 0);
  check('a goal counts on both, and shows', goal && ban, `host ${await H.f.evaluate(() => window.__boost.world.score.join('-'))}, friend ${await G.f.evaluate(() => window.__boost.world.score.join('-'))}`);
  if (process.env.SHOTS) for (const x of [H, G]) await x.p.screenshot({ path: `${process.env.SHOTS}/${hostM}-${guestM}-${way}-${n}-${x.name}.jpg`, type: 'jpeg', quality: 80 });
  // through the goal, the replay and the next kickoff
  const again = await G.f.waitForFunction(() => window.__boost.world.phase === 'play', null, { timeout: 40000 }).then(() => 1, () => 0);
  check('the next kickoff comes for the friend', again);
  const fr = await Promise.all([H, G].map((x) => x.f.evaluate(() => { const s = window.__fr; s.stop = true; return [Math.round((s.n * 1000) / (performance.now() - s.t0)), Math.round(s.gap)]; })));
  const ping = await H.f.evaluate(() => Math.round([...window.__boost.host.guests.values()][0]?.ping ?? -1));
  check('smooth, and never cut off', fr[1][1] < 1500, `host ${fr[0][0]} fps, friend ${fr[1][0]} fps, longest silence ${fr[1][1]} ms, ping ${ping} ms`);
}
await match(1, map1);
await H.f.evaluate(() => { const w = window.__boost.world; w.phase = 'end'; w.events.push({ t: 'end' }); });
await H.f.waitForSelector('#e-again', { state: 'visible', timeout: 25000 });
await H.f.click('#e-again');
const back = await G.f.waitForFunction(() => window.__boost.mode !== 'guest' && window.__boost.lobby && !window.__boost.lobby.inMatch, null, { timeout: 15000 }).then(() => 1, () => 0);
check('both back in the lobby after', back);
await H.f.click(`#l-map [data-v="${map2}"]`);
await H.f.waitForTimeout(500);
await match(2, map2);
t = Date.now();
await G.p.context().close();
check('host told when the friend leaves', await H.f.waitForFunction(() => window.__boost.lobby.players.length === 1 || window.__boost.host.guests.size === 0 || window.__boost.away.size > 0, null, { timeout: 20000 }).then(() => 1, () => 0), `${((Date.now() - t) / 1000).toFixed(1)} s`);
if (errs.length) console.log('page errors:', [...new Set(errs)].slice(0, 4).join(' | '));
const bad = res.some((r) => !r) || errs.length > 0;
console.log(`${bad ? 'FAIL' : 'PASS'}  host ${hostM}, friend ${guestM}, ${way}`);
await browser.close();
process.exit(bad ? 1 : 0);
