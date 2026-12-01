// Wobble Mania: can you always see the ball? Plays a ball game (run ahead, the camera worked out
// every frame as it would be drawn) and counts the frames the ball is off the screen or hidden
// behind the camera, for the camera left alone and for a person swinging it round with the mouse.
//   node tools/wobblesee.mjs [--round beancup] [--secs 60] [--port 5197] [--out dir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
const round = opt('round', 'beancup');
const secs = Number(opt('secs', 60));
const out = opt('out', '');
if (out) fs.mkdirSync(out, { recursive: true });
let browser;
for (let tries = 0; tries < 6 && !browser; tries++) {
  try {
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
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
for (const mode of ['auto', 'mouse']) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => /^(melog|jlog|offlog)/.test(m.text()) && console.log(m.text()));
  await page.goto(`http://localhost:${port}/marbles.html?round=${round}&auto=1&go=1&nohud=1&settle=100`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  const r = await page.evaluate(({ secs, mode }) => {
    const g = window.__marbles;
    g.paused = true;
    while (g.state !== 'play') g.ff(1 / 60);
    const cam = g.camera, v = cam.position.clone();
    let n = 0, off = 0, run = 0, worst = 0, edge = 0, meOff = 0;
    const turns = [], fwd = cam.position.clone(), lastF = cam.position.clone().set(0, 0, 0), me = cam.position.clone();
    const where = [];
    let swing = 0;
    for (let t = 0; t < secs && g.state === 'play'; t += 1 / 60) {
      if (mode === 'mouse') {
        // (a person looking round: a slow swing one way, then the other, now and then a flick)
        swing += 1 / 60;
        g.manualCam = true;
        g.yawOff += Math.sin(swing * 0.7) * 0.03 + (Math.floor(swing) % 7 === 0 ? 0.05 : 0);
      }
      g.ff(1 / 60);
      const f = g.focus();
      if (!f || f.fell) continue;
      const ball = g.cupP.ballNear(f.m.pos);
      if (!ball) continue;
      cam.updateMatrixWorld();
      v.copy(ball.pos).project(cam);
      const inside = v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
      let jumped = false;
      me.copy(f.m.pos).project(cam);
      if (!(me.z < 1 && Math.abs(me.x) <= 1 && Math.abs(me.y) <= 1)) { meOff++; if (meOff % 40 === 1) window.__meLog = [...(window.__meLog ?? []), { t: +t.toFixed(1), me: [+me.x.toFixed(2), +me.y.toFixed(2), +me.z.toFixed(3)], ball: [+v.x.toFixed(2), +v.y.toFixed(2)], camH: +(cam.position.y - f.m.pos.y).toFixed(1), camD: +Math.hypot(cam.position.x - f.m.pos.x, cam.position.z - f.m.pos.z).toFixed(1), ballD: +Math.hypot(ball.pos.x - f.m.pos.x, ball.pos.z - f.m.pos.z).toFixed(1), out: !!f.out, player: !!f.c.player, mode: f.m.mode }]; }
      cam.getWorldDirection(fwd);
      // (a cut, not a turn: the ball or the bean put back for a kick-off)
      jumped = window.__lastB && (window.__lastB.distanceTo(ball.pos) > 2.5 || window.__lastM.distanceTo(f.m.pos) > 2.5);
      window.__lastB = (window.__lastB ?? ball.pos.clone()).copy(ball.pos);
      window.__lastM = (window.__lastM ?? f.m.pos.clone()).copy(f.m.pos);
      // (and the few frames after it, while the camera cuts to the restart)
      if (lastF.lengthSq() > 0 && !jumped && (window.__sj ?? 99) > 10) { const a = (fwd.angleTo(lastF) * 180) / Math.PI; turns.push(a); if (a > 12) window.__jLog = [...(window.__jLog ?? []), { t: +t.toFixed(2), a: +a.toFixed(1), ballD: +Math.hypot(ball.pos.x - f.m.pos.x, ball.pos.z - f.m.pos.z).toFixed(1), by: +(ball.pos.y - g.course.cup.center.y).toFixed(1), bv: +ball.vel?.length?.().toFixed(1), miss: g.frameMiss, camH: +(cam.position.y - f.m.pos.y).toFixed(1), meMode: f.m.mode, sinceJump: window.__sj }].slice(-8); }
      window.__sj = jumped ? 0 : (window.__sj ?? 99) + 1;
      lastF.copy(fwd);
      n++;
      if (!inside && (window.__offLog ?? []).length < 12) window.__offLog = [...(window.__offLog ?? []), { t: +t.toFixed(2), v: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)], by: +(ball.pos.y - g.course.cup.center.y).toFixed(1), bd: +Math.hypot(ball.pos.x - f.m.pos.x, ball.pos.z - f.m.pos.z).toFixed(1), cam: cam.position.toArray().map((x) => +x.toFixed(1)), b: ball.pos.toArray().map((x) => +x.toFixed(1)), live: ball.live, jumped: !!jumped }];
      if (!inside) { off++; run++; worst = Math.max(worst, run); if (where.length < 6 && run === 1) where.push([+t.toFixed(1), +v.x.toFixed(2), +v.y.toFixed(2), v.z < 1 ? 'front' : 'behind']); }
      else { run = 0; if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) edge++; }
    }
    turns.sort((a, b) => a - b);
    const bad = off > 0 || meOff > n * (mode === 'auto' ? 0.02 : 0.06) * (mode === 'auto' && g.course.cup.cfg.rule === 'hoops' ? 2.5 : 1) || (turns[turns.length - 1] ?? 0) >= (mode === 'auto' ? 12 : 30);
    if (bad) {
      console.log('melog', JSON.stringify((window.__meLog ?? []).slice(0, 8)));
      console.log('offlog', JSON.stringify(window.__offLog ?? []));
      console.log('jlog', JSON.stringify(window.__jLog ?? []));
    }
    return { meOffPct: +((100 * meOff) / Math.max(1, n)).toFixed(1), turn99: +turns[Math.floor(turns.length * 0.99)].toFixed(2), turnMax: +turns[turns.length - 1].toFixed(1), frames: n, offPct: +((100 * off) / Math.max(1, n)).toFixed(1), worstSecs: +(worst / 60).toFixed(2), edgePct: +((100 * edge) / Math.max(1, n)).toFixed(1), firsts: where };
  }, { secs, mode });
  console.log(mode, JSON.stringify(r));
  check(r.frames > 600 && r.offPct === 0, `${round}, camera ${mode === 'auto' ? 'left alone' : 'swung with the mouse'}: the ball is on screen every frame (${r.offPct}% off, longest ${r.worstSecs} s; at the edge ${r.edgePct}%)`);
  // (swinging it round nonstop is harsher than anyone plays: there you may touch the edge now and
  // then, and the view whips after a hard shot right beside you)
  // (Bean Hoops: with the ball up at the far hoop and you backed against your own end wall, you
  // can drop off the bottom edge for a moment; the ball comes first)
  const meMax = mode === 'auto' ? (round === 'beanhoops' ? 5 : 2) : 6, turnMax = mode === 'auto' ? 12 : 30;
  check(r.meOffPct < meMax, `${round}, ${mode}: you're on screen too (${r.meOffPct}% off)`);
  check(r.turnMax < turnMax && r.turn99 < 5, `${round}, ${mode}: the view doesn't jump (99% of frames turn under ${r.turn99}°, the most ${r.turnMax}°)`);
  if (out) await page.screenshot({ path: `${out}/${round}-${mode}.png` });
  await page.close();
}
await browser.close();
check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
console.log(fails.length ? `${fails.length} FAILED` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
