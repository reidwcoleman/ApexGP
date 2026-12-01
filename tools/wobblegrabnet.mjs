// Wobble Mania online: the grab between two screens. A host and a guest in two browsers play
// Meltdown; the test drives both people's beans itself (the bots are told not to grab). The
// host's bean grabs the guest's. Checks, on the guest's screen (where the guest's bean is run):
// it's held, it can't run off, it's dragged when the host's bean walks away, mashing jump breaks
// it free (and the host's bean lets go), and a DIVE from the host throws it.
//   node tools/wobblegrabnet.mjs [--port 5197]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
const base = `http://localhost:${port}/marbles.html`;
let browser;
for (let tries = 0; tries < 6 && !browser; tries++) {
  try {
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    await (await browser.newPage()).close();
  } catch {
    await browser?.close().catch(() => undefined);
    browser = undefined;
    await new Promise((r) => setTimeout(r, 4000));
  }
}
if (!browser) { console.log('FAIL: the browser would not start'); process.exit(1); }
const errs = [], fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const page = async (name) => {
  const p = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  return p;
};
const H = await page('host'), G = await page('guest');
await H.goto(`${base}?lineup=meltdown&auto=1&settle=100`);
await H.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await H.evaluate(() => window.__marbles.hostParty());
await H.waitForFunction(() => window.__marbles.host?.code && window.__marbles.host.peer.open, null, { timeout: 30000 });
const code = await H.evaluate(() => window.__marbles.host.code);
await G.goto(`${base}?join=${code}&auto=1&settle=100`);
await G.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await H.waitForFunction(() => window.__marbles.members.length === 2, null, { timeout: 40000 });
await H.waitForTimeout(1500);
await Promise.all([H, G].map((p) => p.evaluate(() => (window.__marbles.autopilot = true))));
await H.evaluate(() => [...document.querySelectorAll('button')].find((b) => /start/i.test(b.textContent))?.click());
await H.waitForFunction(() => window.__marbles.state === 'play' && window.__marbles.playT > 2, null, { timeout: 120000 });
await G.waitForFunction(() => window.__marbles.state === 'play', null, { timeout: 60000 });
const ids = await H.evaluate(() => { const g = window.__marbles; return g.roster.filter((x) => x.human).map((x) => ({ id: x.id, me: !!x.player })); });
const hostId = ids.find((x) => x.me).id, guestId = ids.find((x) => !x.me).id;
// both people's beans: driven by the test; the bots: no grabbing, and kept off the middle
const setup = (mine) => {
  const g = window.__marbles;
  window.__me = g.racers.find((r) => r.c.id === mine);
  window.__me.bot = null;
  window.__me.m.input.set(0, 0, 0);
  window.__me.m.grab = false;
  if (!window.__held) {
    window.__held = setInterval(() => { for (const r of g.racers) if (r.bot) { r.bot.grabWait = 1e9; r.m.grab = false; } }, 50);
  }
};
await H.evaluate(setup, hostId);
await G.evaluate(setup, guestId);
const other = (id) => window.__marbles.racers.find((r) => r.c.id === id).m;
// put both in the middle, the guest's bean in front of the host's
const place = async () => {
  const c = await H.evaluate(() => { clearInterval(window.__grabT); const g = window.__marbles, m = window.__me.m; m.grab = false;
    const P0 = g.course.plate.center; window.__pc = P0; P = g.course.plate.center; m.pos.set(P.x, m.pos.y, P.z); m.vel.set(0, 0, 0); m.yaw = Math.PI / 2; m.mode = 0; m.tumbleT = 0; m.grabCD = 0; m.release(); for (const r of g.racers) if (r.bot && Math.hypot(r.m.pos.x - P.x, r.m.pos.z - P.z) < 5) r.m.pos.set(P.x + 8, r.m.pos.y, P.z + 8 * (Math.random() - 0.5)); return [P.x, m.pos.y, P.z]; });
  await G.evaluate((c) => { const m = window.__me.m; m.unheld(); m.freeT = 0; m.mode = 0; m.tumbleT = 0; m.pos.set(c[0] + 1.3, c[1], c[2]); m.vel.set(0, 0, 0); m.input.set(0, 0, 0); }, c);
  await H.waitForTimeout(500);
  await H.evaluate(() => { window.__grabT = setInterval(() => (window.__me.m.grab = true), 16); });
};
await place();
await H.waitForTimeout(800);
const s1 = await Promise.all([H.evaluate((id) => !!window.__me.m.holding && window.__me.m.holding === window.__marbles.racers.find((r) => r.c.id === id).m, guestId), G.evaluate((id) => { const m = window.__me.m; return { held: m.heldT > 0, by: m.heldBy?.id === id }; }, hostId)]);
check(s1[0], 'host: its bean holds the guest\'s');
check(s1[1].held && s1[1].by, `guest: its bean is held, by the host's (${JSON.stringify(s1[1])})`);
// the guest runs off: it stays on the leash
await G.evaluate(() => { const g = window.__marbles; const ap = g.applyShove.bind(g); window.__got = []; g.applyShove = (r, k, v, by) => { window.__got.push([+(performance.now() / 1000).toFixed(2), k]); return ap(r, k, v, by); }; });
const hw0 = await H.evaluate(() => [window.__marbles.course.b.world.time, performance.now() / 1000]);
const run = await G.evaluate(async (id) => {
  const m = window.__me.m, h = window.__marbles.racers.find((r) => r.c.id === id).m;
  let far = 0;
  const x0 = m.pos.x;
  for (let i = 0; i < 30; i++) { m.input.set(1, 0, 0); await new Promise((r) => setTimeout(r, 50)); far = Math.max(far, Math.hypot(m.pos.x - h.pos.x, m.pos.z - h.pos.z)); }
  m.input.set(0, 0, 0);
  return { far: +far.toFixed(2), got: +(m.pos.x - x0).toFixed(2), held: m.heldT > 0 };
}, hostId);
const hw1 = await H.evaluate(() => [window.__marbles.course.b.world.time, performance.now() / 1000]);
console.log('host ticked', (hw1[0] - hw0[0]).toFixed(2), 'in', (hw1[1] - hw0[1]).toFixed(2), 'got', JSON.stringify(await G.evaluate(() => { const a = window.__got.map((x) => x[0]); return { n: a.length, gaps: a.slice(1).map((t, i) => +(t - a[i]).toFixed(2)).filter((g) => g > 0.2) }; })));
check(run.held && run.far < 1.8 && run.got < 1.5, `guest: can't run off while held (furthest ${run.far} m, got ${run.got} m)`);
// the host walks away: the guest's bean comes too
// (a hold lasts 4 s: the test's waits run past that, so the host's clock on it is started again)
await H.evaluate(() => (window.__me.m.holdT = 4));
const g0 = await G.evaluate(() => window.__me.m.pos.x);
await H.evaluate(async () => { const m = window.__me.m; for (let i = 0; i < 24; i++) { m.input.set(-1, 0, 0); await new Promise((r) => setTimeout(r, 50)); } m.input.set(0, 0, 0); });
await G.waitForTimeout(300);
const drag = await G.evaluate((x0) => ({ moved: +(x0 - window.__me.m.pos.x).toFixed(2), held: window.__me.m.heldT > 0 }), g0);
const hostStill = await H.evaluate(() => !!window.__me.m.holding);
check(drag.moved > 1.5 && drag.held && hostStill, `guest: dragged along by the host's bean (${drag.moved} m, still held: guest ${drag.held}, host ${hostStill})`);
// the guest mashes jump: free, and the host's bean lets go
await H.evaluate(() => (window.__me.m.holdT = 4));
const freeAt = await G.evaluate(async () => { const m = window.__me.m; const t0 = performance.now(); if (m.heldT <= 0) return -2; for (let i = 0; i < 40; i++) { m.jump = true; await new Promise((r) => setTimeout(r, 90)); if (m.heldT <= 0) return (performance.now() - t0) / 1000; } return -1; });
check(freeAt > 0.35 && freeAt < 2.5, `guest: mashing breaks free (${freeAt.toFixed ? freeAt.toFixed(2) : freeAt} s)`);
await H.waitForTimeout(1200);
const let_go = await H.evaluate(() => !window.__me.m.holding);
check(let_go, 'host: its bean has let go');
// a throw
await H.waitForTimeout(800);
await place();
await H.waitForTimeout(700);
const before = await G.evaluate(() => ({ held: window.__me.m.heldT > 0, p: window.__me.m.pos.toArray() }));
if (!before.held) console.log('host holds', await H.evaluate(() => { const g = window.__marbles, o = window.__me.m.holding; return o ? g.racers.find((r) => r.m === o)?.c.name : null; }));
await H.evaluate(() => (window.__me.m.dash = true));
const fly = await G.evaluate(async (p0) => { const m = window.__me.m; let down = false, d = 0; for (let i = 0; i < 25; i++) { await new Promise((r) => setTimeout(r, 40)); down ||= m.mode === 2; d = Math.max(d, Math.hypot(m.pos.x - p0[0], m.pos.z - p0[2])); } return { down, d: +d.toFixed(2) }; }, before.p);
check(before.held && fly.down && fly.d > 3, `guest: thrown by the host's DIVE (held first: ${before.held}, flew ${fly.d} m, knocked over: ${fly.down})`);
await H.evaluate(() => clearInterval(window.__grabT));
await browser.close();
if (errs.length) console.log('page errors:', errs.slice(0, 5));
check(!errs.length, 'no page errors');
console.log(fails.length ? `${fails.length} FAILED` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
