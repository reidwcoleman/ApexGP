// The live site, reached as a player does (the game's page in the front page's frame), in each arena:
//   node tools/boost/live.mjs [folder for the pictures] [base] [chromebook 0|1]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out = '.', base = 'https://eplnewshub.com', cb = '0'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(['park', 'tokyo', 'miami', 'temple', 'coliseum', 'jungle', 'reef'].map(async (map) => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('response', (r) => /\/boost\//.test(r.url()) && r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
  await p.route(/googlesyndication|doubleclick|adtrafficquality|googleadservices/, (rt) => rt.abort());
  await p.goto(base + '/');
  await p.evaluate((u) => {
    const f = document.createElement('iframe');
    f.id = 'hub-f';
    f.src = u;
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999';
    document.body.append(f);
  }, `${base}/boost.html?auto=1&map=${map}&weather=clear&time=day&chromebook=${cb}`);
  const f = await (await p.waitForSelector('#hub-f')).contentFrame();
  await f.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  await p.waitForTimeout(5000);
  const at = await f.evaluate(() => [window.__boost.stage.map.name, window.__boost.world.phase, Object.values(document.querySelectorAll('#seg-map [data-v]')).map((x) => x.dataset.v).join()]);
  await p.screenshot({ path: `${out}/live-${map}${cb === '1' ? '-cb' : ''}.png` });
  console.log(map, JSON.stringify(at), errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
}));
await b.close();
