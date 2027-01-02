// node day.mjs <out> <cb> <map> <plan> <view> p p p ...   pictures of one plan at several moments
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '/Users/reidcoleman/ApexGP-boost/tools/chrome.mjs';
const [out, cb, map, plan, view, ...ps] = process.argv.slice(2);
const V = { pitch: [[-3000, -4200, 900], [900, 3000, 500], 62], car: null, far: [[-7300, 5900, 4300], [700, -900, 300], 62], up: [[0, -4600, 500], [1500, 4000, 1900], 80] };
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.type(), m.text().slice(0, 400)));
p.on('pageerror', (e) => console.log('pageerror', e.message, e.stack?.slice(0, 300)));
await p.goto(`http://localhost:5195/boost.html?free=1&settle=0&seed=1&chromebook=${cb}&gfx=high&map=${map}&time=dynamic&weather=dynamic&plan=${plan}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await p.waitForFunction(() => window.__boost.day.on, null, { timeout: 7000 }).catch(() => console.log('NOT ON'));
await p.addStyleTag({ content: '#ui{visibility:hidden}' });
if (V[view]) await p.evaluate((c) => window.__boost.debugCam(...c), V[view]);
for (const q of ps) {
  await p.evaluate((q) => { const g = window.__boost; g.dayAt = +q; g.capT = 9; }, q);
  await p.waitForTimeout(900);
  await p.evaluate(() => (window.__boost.capT = 9)); await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/${process.env.TAG ?? 'day'}-${cb}-${map}-${q}.jpg`, type: 'jpeg', quality: 88 });
}
console.log(cb, map, await p.evaluate(() => JSON.stringify({ n: window.__boost.stage.renderer.info.programs.length, day: window.__boost.stage.look.day, sc: window.__boost.stage.scale })));
await b.close();
