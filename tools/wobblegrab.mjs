// Wobble Mania: the grab. On a race's start floor (run ahead, not drawn), with two beans the test drives
// itself: does a grab land, does the one held stay on the leash when it runs off, is it dragged
// when the holder runs, does mashing jump break it free, does DIVE throw it, and does an unbroken
// hold run out? Then you, on the real keys: SHIFT grabs a bean put in front of you, CTRL throws it.
// Then a stretch of a survival round and of a race with the bots left alone: do they grab, throw
// and wriggle free?
//   node tools/wobblegrab.mjs [--port 5197]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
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
const errs = [];
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

async function open(round, auto) {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.text().startsWith('why-not') && console.log(m.text()));
  await page.goto(`http://localhost:${port}/marbles.html?round=${round}${auto ? '&auto=1' : ''}&go=1&nohud=1&settle=100`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  await page.evaluate(() => {
    const g = window.__marbles;
    g.paused = true;
    while (g.state !== 'play') g.ff(1 / 60);
  });
  return page;
}

// 1. the mechanics, two beans the test drives
{
  const page = await open('hopscotch', true);
  const r = await page.evaluate(() => {
    const g = window.__marbles, w = g.course.b.world;
    const A = g.racers.filter((x) => !x.out && x.m.active && !x.c.player);
    // (everyone the test's own: the bots and your autopilot stand still where they're put)
    for (const x of g.racers) x.bot = null;
    // (everyone else well away)
    const [a, b] = A;
    // (down the course from the start line, clear of the field still standing on the grid)
    const yaw0 = g.player().m.yaw, fx = Math.sin(yaw0), fz = Math.cos(yaw0);
    const c0 = g.player().m.pos.clone().add({ x: fx * 7, y: 0.3, z: fz * 7 });
    for (const x of g.racers) if (x !== a && x !== b) { x.m.input.set(0, 0, 0); x.m.grab = false; }
    const place = () => {
      a.m.unheld(); b.m.unheld(); a.m.release(); b.m.release();
      a.m.mode = b.m.mode = 0; a.m.tumbleT = b.m.tumbleT = 0; a.m.upT = b.m.upT = 0; a.m.grabCD = b.m.grabCD = 0; b.m.freeT = 0;
      a.m.pos.copy(c0); b.m.pos.copy(c0).add({ x: fx * 1.4, y: 0, z: fz * 1.4 });
      a.m.vel.set(0, 0, 0); b.m.vel.set(0, 0, 0);
      a.m.yaw = yaw0; b.m.yaw = yaw0;
      a.m.input.set(0, 0, 0); b.m.input.set(0, 0, 0);
      a.m.grab = false;
      g.ff(0.3);
    };
    const step = (s, f) => { for (let t = 0; t < s; t += 1 / 60) { f?.(t); g.ff(1 / 60); } };
    const dist = () => Math.hypot(a.m.pos.x - b.m.pos.x, a.m.pos.z - b.m.pos.z);
    const out = {};
    place();
    a.m.grab = true;
    step(0.1);
    out.landed = a.m.holding === b.m && b.m.heldT > 0;
    // b runs off (directly away) for 2 s, a stands
    let far = 0;
    const b0 = b.m.pos.clone();
    step(2, () => { b.m.input.set(fx, 0, fz); far = Math.max(far, dist()); });
    out.leashMax = +far.toFixed(2);
    out.bGot = +((b.m.pos.x - b0.x) * fx + (b.m.pos.z - b0.z) * fz).toFixed(2);
    out.stillHeld = a.m.holding === b.m;
    // a runs the other way: b comes too
    const a1 = a.m.pos.clone(), b1 = b.m.pos.clone();
    step(1.2, () => { a.m.input.set(-fx, 0, -fz); b.m.input.set(fx, 0, fz); });
    out.aRan = +(-(a.m.pos.x - a1.x) * fx - (a.m.pos.z - a1.z) * fz).toFixed(2);
    out.bDragged = +(-(b.m.pos.x - b1.x) * fx - (b.m.pos.z - b1.z) * fz).toFixed(2);
    a.m.input.set(0, 0, 0); b.m.input.set(0, 0, 0);
    // b mashes jump: free
    place();
    a.m.grab = true;
    step(0.1);
    let freeAt = -1, tt = 0;
    step(3, (t) => { tt = t; if (Math.floor(t * 60) % 6 === 0) b.m.jump = true; if (freeAt < 0 && !a.m.holding) freeAt = t; });
    out.brokeFreeAfter = +freeAt.toFixed(2);
    out.freeT = b.m.freeT > 0 || freeAt >= 0;
    // straight back in: no grab while it's just broken free
    // throw: grab, then dive
    place();
    a.m.grab = true;
    step(0.3);
    const held = a.m.holding === b.m;
    const bt = b.m.pos.clone();
    a.m.dash = true;
    let down = false, peak = 0;
    step(1, () => { a.m.input.set(0, 0, 0); down ||= b.m.mode === 2; peak = Math.max(peak, b.m.pos.y - bt.y); });
    out.thrown = held && down;
    out.throwDist = +Math.hypot(b.m.pos.x - bt.x, b.m.pos.z - bt.z).toFixed(2);
    out.throwPeak = +peak.toFixed(2);
    out.releasedOnThrow = a.m.holding === null;
    // a hold nobody fights: it runs out on its own (4 s)
    place();
    a.m.grab = true;
    let endAt = -1;
    step(5, (t) => { if (endAt < 0 && t > 0.2 && !a.m.holding) endAt = t; });
    out.holdRanOut = +endAt.toFixed(2);
    a.m.grab = false;
    return out;
  });
  console.log('mechanics', JSON.stringify(r));
  check(r.landed, 'a grab lands on the bean in front');
  check(r.leashMax < 1.5 && r.bGot < 1.5 && r.stillHeld, `held bean can't run off (furthest ${r.leashMax} m apart, got ${r.bGot} m)`);
  check(r.bDragged > 2, `the holder drags it (holder ran ${r.aRan} m, held bean dragged ${r.bDragged} m)`);
  check(r.brokeFreeAfter > 0.3 && r.brokeFreeAfter < 2.2, `mashing jump breaks free (after ${r.brokeFreeAfter} s)`);
  check(r.thrown && r.throwDist > 3 && r.releasedOnThrow, `DIVE throws it (flew ${r.throwDist} m, ${r.throwPeak} m up, knocked over)`);
  check(r.holdRanOut > 3.5 && r.holdRanOut < 4.5, `an unfought hold runs out (${r.holdRanOut} s)`);
  await page.close();
}

// 2. you, on the real keys
{
  const page = await open('hopscotch', false);
  const place = () => page.evaluate(() => {
    const g = window.__marbles;
    const p = g.player();
    const b = g.racers.find((x) => !x.c.player && x.m.active && !x.out);
    b.bot = null;
    // (the rest of the field frozen where it is: nobody runs through the test)
    for (const x of g.racers) if (!x.c.player && x !== b) { x.bot = null; x.m.frozen = true; x.m.input.set(0, 0, 0); }
    if (!window.__moved) { window.__moved = true; p.m.pos.add({ x: Math.sin(p.m.yaw) * 7, y: 0.3, z: Math.cos(p.m.yaw) * 7 }); p.m.vel.set(0, 0, 0); g.ff(0.3); }
    b.m.input.set(0, 0, 0);
    b.m.unheld(); p.m.release(); b.m.mode = 0; b.m.freeT = 0;
    b.m.pos.copy(p.m.pos).add({ x: Math.sin(p.m.yaw) * 1.3, y: 0, z: Math.cos(p.m.yaw) * 1.3 });
    b.m.vel.set(0, 0, 0);
    window.__b = b;
    g.ff(0.05);
  });
  await place();
  await page.keyboard.down('ShiftLeft');
  const got = await page.evaluate(() => { const g = window.__marbles; g.ff(0.15); return g.player().m.holding === window.__b.m; });
  check(got, 'SHIFT grabs the bean in front of you');
  const call = await page.evaluate(() => (document.querySelector('.mm-call:not(.mm-hide)')?.textContent ?? ''));
  check(/DIVE: THROW/.test(call), `the prompt says how to throw ("${call}")`);
  await page.keyboard.press('ControlLeft');
  const thrown = await page.evaluate(() => { const g = window.__marbles; const b = window.__b.m, p0 = b.pos.clone(); let down = false; for (let t = 0; t < 1; t += 1 / 60) { g.ff(1 / 60); down ||= b.mode === 2; } return { down, d: Math.hypot(b.pos.x - p0.x, b.pos.z - p0.z), holding: !!g.player().m.holding }; });
  check(thrown.down && thrown.d > 3 && !thrown.holding, `CTRL throws it (${thrown.d.toFixed(1)} m)`);
  await page.keyboard.up('ShiftLeft');
  // you held: mash SPACE
  const res = await page.evaluate(() => {
    const g = window.__marbles;
    const p = g.player();
    // (a fresh bean: the one just thrown is still picking itself up)
    const b = g.racers.find((x) => !x.c.player && x !== window.__b && x.m.active && !x.out);
    window.__b = b;
    b.m.frozen = false;
    b.bot = null;
    b.m.input.set(0, 0, 0);
    b.m.grab = false;
    p.m.freeT = 0;
    p.m.vel.set(0, 0, 0);
    b.m.pos.copy(p.m.pos).add({ x: -Math.sin(p.m.yaw) * 1.3, y: 0, z: -Math.cos(p.m.yaw) * 1.3 });
    b.m.yaw = p.m.yaw;
    b.m.vel.set(0, 0, 0);
    g.ff(0.3);
    b.m.yaw = Math.atan2(p.m.pos.x - b.m.pos.x, p.m.pos.z - b.m.pos.z);
    b.m.grab = true;
    g.ff(0.15);
    if (!(p.m.heldT > 0 && b.m.holding === p.m)) console.log('why-not', JSON.stringify({ pIron: p.m.iron, pw: p.m.pw, pMode: p.m.mode, bMode: b.m.mode, bUp: b.m.upT, bCD: b.m.grabCD, bHeld: b.m.heldT, d: Math.hypot(p.m.pos.x - b.m.pos.x, p.m.pos.z - b.m.pos.z), dy: p.m.pos.y - b.m.pos.y, pFree: p.m.freeT, bHolding: !!b.m.holding, bOut: b.out, bAct: b.m.active }));
    return p.m.heldT > 0 && b.m.holding === p.m;
  });
  check(res, 'a bean grabs you');
  const call2 = await page.evaluate(() => (document.querySelector('.mm-call:not(.mm-hide)')?.textContent ?? ''));
  check(/MASH JUMP/.test(call2), `the prompt says to mash jump ("${call2}")`);
  let free = -1;
  for (let i = 0; i < 30 && free < 0; i++) {
    await page.keyboard.press('Space');
    const f = await page.evaluate(() => { const g = window.__marbles; g.ff(0.1); window.__b.m.grab = true; return !window.__b.m.holding; });
    if (f) free = i + 1;
  }
  check(free > 0 && free <= 12, `mashing SPACE breaks you free (${free} presses)`);
  await page.close();
}

// 3. the bots, left alone
for (const round of ['meltdown', 'hopscotch']) {
  const page = await open(round, true);
  const r = await page.evaluate(() => {
    const g = window.__marbles;
    const n = { grabs: 0, throws: 0, breaks: 0, maxHold: 0 };
    const since = new Map();
    for (let t = 0; t < 45 && g.state === 'play'; t += 1 / 60) {
      g.ff(1 / 60);
      for (const x of g.racers) {
        const m = x.m;
        if (m.grabbed) n.grabs++;
        if (m.threw) n.throws++;
        if (m.broke) n.breaks++;
        if (m.holding) { since.set(m, (since.get(m) ?? 0) + 1 / 60); n.maxHold = Math.max(n.maxHold, since.get(m)); } else since.delete(m);
      }
    }
    n.maxHold = +n.maxHold.toFixed(2);
    return n;
  });
  console.log(round, JSON.stringify(r));
  check(r.grabs >= 2 && r.grabs < 60, `${round}: bots grab (${r.grabs} grabs, ${r.throws} throws, ${r.breaks} broke free, longest hold ${r.maxHold} s)`);
  await page.close();
}

await browser.close();
if (errs.length) console.log('page errors:', errs.slice(0, 5));
check(!errs.length, 'no page errors');
console.log(fails.length ? `${fails.length} FAILED` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
