// The effects a moment at a time, laid out on sheets to look at: every goal explosion at a real goal, every boost
// (boosts: from the side; chase: from behind the car).
//   node tools/boost/fxshots.mjs <port> <folder> booms|boosts|chase [chromebook 0|1] [map] [which, e.g. 0,3,9] [time] [team]
// Each explosion is let go once and stepped by hand (so the frames are the same every time).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { ANGLE, CHROME } from '../chrome.mjs';

const [port = 5233, out = '.', what = 'booms', cb = 0, map = 'tokyo', which, time = 'night', team = 0] = process.argv.slice(2);
const list = which ? which.split(',').map(Number) : Array.from({ length: 16 }, (_, i) => i);
const AT = what === 'booms' ? [0.1, 0.4, 0.75, 1.3, 2.0] : [0.7];
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const errs = new Set();
const pages = await Promise.all([0, 1].map(async () => {
  const p = await b.newPage({ viewport: { width: 480, height: 300 } });
  p.on('console', (m) => (m.type() === 'error' && !/403|Failed to load/.test(m.text()) ? errs.add(m.text().slice(0, 900)) : 0));
  p.on('pageerror', (e) => errs.add(e.message));
  await p.goto(`http://localhost:${port}/boost.html?auto=1&size=1&skill=0&min=9&weather=clear&seed=1&chromebook=${cb}&map=${map}&time=${time}`);
  await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.addStyleTag({ content: '#ui,body>div:not(:has(#gl)){opacity:0!important}' });
  return p;
}));
const shots = [];
await Promise.all(pages.map(async (p, w) => {
  for (const i of list.filter((_, k) => k % 2 === w)) {
    if (what === 'booms') {
      await p.evaluate(([i, team]) => {
        const g = window.__boost, fx = g.fx, V = g.world.ball.pos.constructor;
        g.world.step = () => {};
        fx._u ??= fx.update.bind(fx);
        fx.update = () => {};
        for (let k = 0; k < 200; k++) fx._u(0.05);
        g.dbgCam = { fov: 60, pos: new V(900, 1500, 420), look: new V(0, 5120, 760) };
        fx.goal(0, 5150, 260, team, i);
      }, [i, +team]);
    } else
      await p.evaluate(([i, team, what]) => {
        const g = window.__boost, V = g.world.ball.pos.constructor, c = g.world.cars[0], v = g.views[0];
        g.world.step = () => {};
        c.team = team;
        v.loadout.trail = i;
        const h = { t: 0 };
        g._fly = h;
        const Q = v.group.quaternion.constructor;
        clearInterval(g._i);
        g._trail ??= g.trail.bind(g);
        g._ur ??= g.updateRibbons.bind(g);
        let last = performance.now();
        // (a car flown past, boosting, whatever the match is doing)
        g.updateRibbons = () => {
          const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000); last = n;
          h.t += dt;
          const x = -900 + ((h.t * 1500) % 1800);
          if (x < h.x) for (const r of g.ribbons.values()) for (const q of r.r) q.pts.length = 0;
          h.x = x;
          v.group.visible = true;
          v.group.position.set(x, 1000, 200);
          v.group.quaternion.set(0, 0, 0, 1);
          v.boostVis = 1;
          g._trail(0, new V(x, 1000, 200), v.group.quaternion, new V(1500, 0, 0));
          if (what === 'chase') g.dbgCam = { fov: 62, pos: new V(x - 330, 960, 330), look: new V(x + 60, 1000, 215) };
          g._ur();
        };
        g.dbgCam = { fov: 42, pos: new V(-60, -60, 330), look: new V(-60, 1000, 210) };
        void Q;
      }, [i, +team, what]);
    let was = 0;
    for (const t of AT) {
      if (what === 'booms') {
        await p.evaluate((n) => { const fx = window.__boost.fx; for (let k = 0; k < n; k++) fx._u(1 / 60); }, Math.round((t - was) * 60));
        await p.waitForTimeout(90);
      } else await p.waitForFunction(() => window.__boost._fly.x > 250 && window.__boost._fly.t > 1.3, null, { polling: 'raf', timeout: 20000 });
      was = t;
      const f = `${out}/_${what}${i}-${t}.png`;
      await p.screenshot({ path: f });
      shots.push([i, t, f]);
    }
  }
}));
await b.close();
shots.sort((a, c) => a[0] - c[0] || a[1] - c[1]);
const cols = what === 'booms' ? AT.length : 4;
const n = shots.length, rows = Math.ceil(n / cols);
const lay = shots.map((_, k) => `${(k % cols) * 480}_${Math.floor(k / cols) * 300}`).join('|');
const file = `${out}/${what}-${cb}-${map}.jpg`;
execFileSync('ffmpeg', ['-v', 'error', '-y', ...shots.flatMap((s) => ['-i', s[2]]), '-filter_complex', n > 1 ? `xstack=inputs=${n}:layout=${lay}:fill=black,scale='min(1900,iw)':-1` : 'null', '-q:v', '3', file]);
console.log(errs.size ? [...errs].join('\n') : 'no errors', `${file} ${rows} rows`);
