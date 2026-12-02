// Wobble Mania: the glitch sweep. Plays every round a show can deal (or the ones given) through to
// its end with the autopilot as you, run ahead without drawing, and checks every frame for the
// things that read as glitches: a bean or the camera at a position that isn't a number, a bean
// flung faster than anything in the game throws one (a physics blow-up), a bean below the world
// that wasn't put out, the round never ending, your bean stuck in one spot in a race, and any
// page or console error. One line per round; fails if any round has any of them.
//   node tools/wobbleglitch.mjs [--rounds a,b,c] [--port 5197] [--runs 1]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
const runs = Number(opt('runs', 1));
let browser;
const launch = async () => {
  for (let tries = 0; tries < 6; tries++) {
    try {
      const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
      await (await b.newPage()).close();
      return b;
    } catch {
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  throw new Error('the browser would not start');
};
browser = await launch();
let rounds = opt('rounds', '').split(',').filter(Boolean);
if (!rounds.length) {
  const p = await browser.newPage();
  await p.goto(`http://localhost:${port}/marbles.html?settle=100`);
  rounds = await p.evaluate(async () => (await import('/src/marbles/courses.ts')).POOL);
  await p.close();
}
let bad = 0;
const t0 = Date.now();
async function one(round) {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && !/^Failed to load|WebSocket|ERR_/.test(m.text()) && errs.push(m.text().slice(0, 200)));
  await page.goto(`http://localhost:${port}/marbles.html?round=${round}&auto=1&go=1&nohud=1&settle=100`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  const r = await page.evaluate(() => {
    const g = window.__marbles;
    g.paused = true;
    const c = g.course;
    const bad = { nan: 0, fast: 0, below: 0, cam: 0, stuck: 0, botStuck: 0 };
    // (every bean in a race: its progress along the course, and how long since it last went up)
    const prog = new Map();
    const where = [];
    const note = (k, s) => { bad[k]++; if (where.length < 6) where.push(s); };
    let t = 0, still = 0, maxStill = 0;
    const last = { x: NaN, z: NaN };
    for (; t < 300 && ['intro', 'countdown', 'play'].includes(g.state); t += 1 / 60) {
      g.ff(1 / 60);
      if (g.state !== 'play') continue;
      const cp = g.camera.position;
      if (!Number.isFinite(cp.x + cp.y + cp.z)) note('cam', `t${t.toFixed(1)} camera ${cp.x},${cp.y},${cp.z}`);
      for (const r of g.racers) {
        const m = r.m;
        if (!m.active || r.out) continue;
        const s = m.pos.x + m.pos.y + m.pos.z + m.vel.x + m.vel.y + m.vel.z;
        if (!Number.isFinite(s)) { note('nan', `t${t.toFixed(1)} ${r.c.name} pos/vel not a number`); continue; }
        // (a bean is never meant to go faster than 60 m/s, a long fall included (physics.ts V_MAX);
        // a kart has its own physics; past these it's a blow-up)
        const sp = m.vel.length();
        if (sp > (c.kart ? 90 : 61)) note('fast', `t${t.toFixed(1)} ${r.c.name} at ${sp.toFixed(0)} m/s`);
        if (!m.puppet && m.pos.y < c.killY - 60) note('below', `t${t.toFixed(1)} ${r.c.name} at y ${m.pos.y.toFixed(0)} and still in`);
      }
      // (any bean in a race, bots too: its progress along the course hasn't moved on in 30 s with the round going)
      if (c.path && !c.plate && !c.kart && !c.lava)
        for (const r of g.racers) {
          if (r.out || r.fin || r.fell) { prog.delete(r); continue; }
          const q = prog.get(r) ?? { s: r.s, t, flagged: false };
          if (r.s > q.s + 1) { q.s = r.s; q.t = t; q.flagged = false; }
          else if (t - q.t > 30 && !q.flagged) { q.flagged = true; note('botStuck', `t${t.toFixed(0)} ${r.c.player ? 'you' : r.c.name} no further than ${r.s.toFixed(0)} m for 30 s at ${[r.m.pos.x, r.m.pos.y, r.m.pos.z].map((v) => v.toFixed(1)).join(',')}`); }
          prog.set(r, q);
        }
      // (your bean in a race: never stood in one spot for 20 s with the round going)
      const p = g.player();
      if (p && !p.out && !p.fin && c.path && !c.plate && !c.kart) {
        const d = Math.hypot(p.m.pos.x - last.x, p.m.pos.z - last.z);
        if (!(d < 0.02)) { last.x = p.m.pos.x; last.z = p.m.pos.z; still = 0; } else still += 1 / 60;
        maxStill = Math.max(maxStill, still);
      }
    }
    if (maxStill > 20) note('stuck', `you stood still ${maxStill.toFixed(0)} s`);
    return { id: c.id, state: g.state, t: +t.toFixed(0), playT: +g.playT.toFixed(0), bad, where };
  });
  await page.close();
  const ended = !['intro', 'countdown', 'play'].includes(r.state);
  const n = Object.values(r.bad).reduce((a, b) => a + b, 0);
  const ok = ended && n === 0 && errs.length === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${String(round).padEnd(16)} ${r.state.padEnd(8)} ${String(r.playT).padStart(4)}s${ended ? '' : ' NEVER ENDED'}${n ? ' ' + JSON.stringify(r.bad) + ' ' + r.where.join(' | ') : ''}${errs.length ? ' ERRORS ' + [...new Set(errs)].slice(0, 3).join(' | ') : ''}`);
}
for (let k = 0; k < runs; k++)
  for (const round of rounds) {
    try {
      await one(round);
    } catch (e) {
      // (headless Chrome's GPU process sometimes goes: a fresh browser, and the round again)
      console.log(`     ${round}: ${String(e.message).slice(0, 80)} - retrying`);
      await browser.close().catch(() => undefined);
      browser = await launch();
      try {
        await one(round);
      } catch (e2) {
        bad++;
        console.log(`BAD  ${round} could not be run: ${String(e2.message).slice(0, 120)}`);
      }
    }
  }
await browser.close();
console.log(`${rounds.length * runs} rounds in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${bad ? `${bad} BAD` : 'ALL CLEAN'}`);
process.exit(bad ? 1 : 0);
