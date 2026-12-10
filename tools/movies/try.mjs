// Drives the Movies page: plays, resumes, falls back to the spare copy, says so when nothing loads, finds other films.
//   node tools/movies/try.mjs [base=http://127.0.0.1:5193]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://127.0.0.1:5193';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const p = await ctx.newPage();
let bad = 0;
const ok = (c, what) => { console.log(c ? 'ok  ' : 'FAIL', what); if (!c) bad++; };
p.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
const at = () => p.evaluate(() => { const v = document.querySelector('#player video'); return v ? { t: v.currentTime, src: v.src, w: v.videoWidth, paused: v.paused } : null; });
const until = async (f, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const a = await at(); if (a && f(a)) return a; await p.waitForTimeout(200); } return null; };
await p.goto(base + '/movies.html');
await p.waitForSelector('.card');
ok((await p.locator('.card').count()) > 100, 'over a hundred films on the shelves');
await p.click('.card[href="#general-1926"]');
ok(await until((a) => a.t > 1 && a.w > 0), 'a film plays in the page');
await p.evaluate(() => (document.querySelector('#player video').currentTime = 1500));
await until((a) => a.t > 1501);
await p.keyboard.press('Escape');
ok((await p.locator('#player').isHidden()) && !p.url().includes('#general'), 'Escape goes back');
ok((await p.locator('h2', { hasText: 'Carry on watching' }).count()) === 1, 'it is under Carry on watching');
await p.reload();
await p.click('.hero .play');
ok(await until((a) => a.t > 1490 && a.w > 0), 'it carries on from where it stopped');
await p.goBack().catch(() => undefined);
// the first copy is dead: the spare one plays
const films = (await (await fetch(base + '/movies/films.json')).json()).films;
const f = films.find((x) => x.id === 'detour-1945');
await p.route('**/' + f.copies[0].src.split('/')[0] + '/**', (r) => r.abort());
await p.goto(base + '/movies.html#detour-1945');
const spare = await until((a) => a.t > 0.5 && a.w > 0);
ok(spare && spare.src.includes(f.copies[1].src.split('/')[0]), 'a dead copy gives way to the spare');
// archive.org blocked: it says so, and offers to try again
await p.route('**/archive.org/**', (r) => r.abort());
await p.goto('about:blank');
await p.goto(base + '/movies.html#charade-1963');
await p.waitForSelector('.say button', { timeout: 20000 }).catch(() => undefined);
ok(/won’t load/.test(await p.locator('.say').innerText()), 'a blocked network is explained');
await p.unroute('**/archive.org/**');
await p.click('.say button');
ok(await until((a) => a.t > 0.5 && a.w > 0), 'Try again works');
await p.click('#player .back');
for (const [q, want] of [['inception', 'Inception'], ['spider-man no way home', 'Spider-Man: No Way Home'], ['shrek', 'Shrek']]) {
  await p.fill('#q', q);
  await p.waitForSelector('.list article', { timeout: 10000 }).catch(() => undefined);
  await p.waitForTimeout(900);
  const names = await p.locator('.list h3').allInnerTexts();
  ok(names.slice(0, 3).includes(want), `finds ${want}: ${names.join(', ')}`);
}
await p.fill('#q', 'zzqqxx');
await p.waitForSelector('.list .none');
ok(true, 'nothing found still offers a lookup');
await b.close();
process.exit(bad ? 1 : 0);
