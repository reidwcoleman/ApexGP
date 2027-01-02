// Every arena, time and weather switched to live in one page, watching for shader, GL and script errors:
//   node tools/boost/sweep.mjs [port] [chromebook 0|1]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port = '5233', cb = '0'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const bad = new Map();
const note = (t) => bad.set(t.slice(0, 260), (bad.get(t.slice(0, 260)) ?? 0) + 1);
p.on('pageerror', (e) => note('PAGE ' + e.message));
p.on('console', (m) => m.type() !== 'info' && (m.type() === 'error' || /GL_INVALID|THREE\.WebGL|shader/i.test(m.text())) && !/403|CORS|ERR_FAILED|Failed to load/.test(m.text()) && note(m.type() + ' ' + m.text()));
await p.goto(`http://localhost:${port}/boost.html?free=1&settle=0&chromebook=${cb}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const n = await p.evaluate(async () => {
  const g = window.__boost, raf = () => new Promise((q) => requestAnimationFrame(q));
  const seen = [], late = [];
  // (an arena's file may still be on its way: nothing's been looked at till it's up)
  const up = async (m) => { const t = performance.now(); while (g.stage.map.id !== m && performance.now() - t < 20000) await raf(); if (g.stage.map.id !== m) late.push(m); };
  for (const m of ['park', 'tokyo', 'miami', 'temple', 'coliseum', 'jungle', 'reef'])
    for (const w of m === 'reef' ? ['clear'] : m === 'jungle' ? ['clear', 'cloudy', 'fog', 'rain', 'storm'] : ['clear', 'cloudy', 'fog', 'rain', 'storm', 'snow', 'blizzard'])
      for (const t of m === 'park' && (w === 'clear' || w === 'rain') ? ['morning', 'day', 'sunset', 'night'] : ['day']) {
        g.setLook(m, t, w);
        await up(m);
        for (let i = 0; i < 3; i++) await raf();
        seen.push(g.lookNames);
      }
  // (old saved picks land on the park; back and forth again now everything's built)
  for (const m of ['harbor', 'jungle', 'tokyo', 'reef', 'apex', 'jungle']) { g.setLook(m, 'day', 'clear'); await up(m === 'harbor' || m === 'apex' ? 'park' : m); await raf(); seen.push(m + ' -> ' + g.stage.map.name); }
  if (late.length) seen.push('NEVER CAME UP: ' + late.join());
  return seen;
});
console.log(n.length, 'looks:', n.slice(-6).join(' | '));
console.log(bad.size ? 'PROBLEMS\n' + [...bad].map(([k, v]) => `x${v} ${k}`).join('\n') : 'no errors');
await b.close();
process.exit(bad.size ? 1 : 0);
