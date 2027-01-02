// node tools/kitefall/code.mjs [url]: one browser starts a crew, the other types its code in by hand and joins
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5291/kitefall.html', framed = /^https/.test(url);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-popup-blocking'] });
const open = async () => {
  const c = await b.newContext({ viewport: { width: 1366, height: 768 } });
  let p = await c.newPage(), f = p;
  if (framed) {
    // (the live site only runs its games inside an about:blank tab)
    await p.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
    [p] = await Promise.all([c.waitForEvent('page'), p.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.allow = 'fullscreen; pointer-lock; clipboard-write'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
    for (let n = 0; n < 80 && !(f = p.frames().find((x) => x.url().includes('kitefall'))); n++) await p.waitForTimeout(250);
  } else await p.goto(url);
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await f.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
  await f.getByText('Play with friends', { exact: true }).first().click();
  return [p, f];
};
const [, h] = await open();
await h.getByText('Create a squad', { exact: true }).click();
await h.waitForFunction(() => kf.net?.crew.length === 1, null, { timeout: 30000 });
const code = await h.evaluate(() => kf.net.code), [p, g] = await open(), box = g.locator('.panel input.big');
await box.click();
await p.keyboard.type(code.toLowerCase(), { delay: 90 });
const typed = await box.inputValue();
await p.keyboard.press('Enter');
const ok = await h.waitForFunction(() => kf.net.crew.length === 2, null, { timeout: 30000 }).then(() => true, () => false);
console.log(typed.toUpperCase() === code ? 'PASS' : 'FAIL', 'typed', typed, 'for', code);
console.log(ok ? 'PASS' : 'FAIL', 'joined by typing the code; crew of', await g.evaluate(() => kf.net?.crew.length));
await b.close();
process.exit(ok ? 0 : 1);
