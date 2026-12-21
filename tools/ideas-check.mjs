// node tools/ideas-check.mjs [url] [shots dir]: the games page's list of players' ideas, in an about:blank tab, sending included (nothing is really sent)
import { chromium } from 'playwright-core';
const url = (process.argv[2] ?? 'http://localhost:5293/play.html') + '?pick', dir = process.argv[3];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-popup-blocking'] });
let bad = 0;
const ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x));
for (const [name, w, h] of [['wide', 1366, 768], ['phone', 390, 844]]) {
  const c = await b.newContext({ viewport: { width: w, height: h } }), q = await c.newPage();
  const sent = [];
  await c.route('**/documents:commit**', (r) => (sent.push(r.request().postDataJSON()), r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })));
  // a list with names and replies (the maker's and a player's), so those are seen whatever the real one holds today
  await c.route('**/ideas.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ideas: [
    { id: '20261217-101', t: 'Add ice hockey to Boostball', g: 'Boostball', d: '2026-12-17', n: 'Sam', r: [{ t: 'On the list for January.', d: '2026-12-17', m: 1 }, { t: 'Yes please, with fights', d: '2026-12-17', n: 'Jo' }] },
    { id: '20261217-102', t: 'More cars in Saltwater', g: 'Saltwater', d: '2026-12-16' },
  ] }) }));
  await q.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  await q.evaluate(() => { localStorage.setItem('hub.suggest.seen', '1'); localStorage.setItem('hub.new.kitefall', '1'); localStorage.setItem('hub.ideas.mine', ''); localStorage.setItem('hub.ideas.reps', ''); localStorage.setItem('hub.ideas.name', ''); });
  const [p] = await Promise.all([c.waitForEvent('page'), q.evaluate((u) => { const n = open('about:blank'), i = n.document.createElement('iframe'); i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; n.document.body.append(i); }, url)]);
  await p.setViewportSize({ width: w, height: h });
  let f; for (let n = 0; n < 60 && !(f = p.frames().find((x) => x.url().includes('play.html'))); n++) await p.waitForTimeout(250);
  p.on('pageerror', (e) => ok('no errors', false, e.message));
  const li = f.locator('#gh-ideas li');
  await li.first().waitFor({ timeout: 15000 });
  const n0 = await li.count();
  ok(name + ': ideas show in the about:blank tab', n0 > 0, n0);
  await f.locator('#gh-ideas').scrollIntoViewIfNeeded(); await p.waitForTimeout(900);
  await f.evaluate(() => document.querySelector('#gh-ideas').scrollIntoView({ block: 'center' })); await p.waitForTimeout(700);
  if (dir) await p.screenshot({ path: `${dir}/ideas-${name}.png` });
  ok(name + ': nothing runs off the side', await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#gh-ideas *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1)));
  await f.locator('#gh-ideas .gh-add').click();
  if (dir) await (await p.waitForTimeout(400), p.screenshot({ path: `${dir}/ideas-${name}-form.png` }));
  await f.locator('#gh-text').click();
  await p.keyboard.type('zt <b>a test</b> idea');
  const big = (l) => l.evaluate((e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(), b = e.closest('dialog, li').getBoundingClientRect(); return e.checkVisibility() && /bad language/i.test(e.textContent) && s.textTransform === 'uppercase' && parseFloat(s.fontSize) >= 18 && r.right <= b.right && e.scrollWidth <= e.clientWidth; });
  ok(name + ': the bad language warning is there in big letters while typing', await big(f.locator('#gh-clean')));
  if (dir) await (await p.waitForTimeout(400), p.screenshot({ path: `${dir}/ideas-${name}-typing.png` }));
  await f.locator('#gh-name').fill('zt Tester');
  await f.locator('#gh-box .ask .send').click();
  await f.locator('#gh-box .done .send').click();
  const body = sent.at(-1)?.writes?.[0]?.update?.fields ?? {};
  ok(name + ': the name goes with the idea', body.name?.stringValue === 'zt Tester', JSON.stringify(body.name));
  ok(name + ': names and replies show', await f.evaluate(() => { const t = document.querySelector('#gh-ideas').textContent; return t.includes('Sam') && t.includes('The maker of these games') && t.includes('On the list for January.') && t.includes('Jo'); }));
  ok(name + ': the maker\'s reply stands out', (await f.locator('#gh-ideas .reps li.maker').count()) === 1);
  const card = f.locator('#gh-ideas > ul > li').filter({ hasText: 'More cars in Saltwater' });
  await card.locator('.rb').click();
  await card.locator('form.rf textarea').fill('zt <i>a reply</i>');
  ok(name + ': and while typing a reply', await big(card.locator('.gh-clean')));
  await card.locator('form.rf input').fill('zt Replier');
  if (dir) await (await f.evaluate(() => document.querySelector('form.rf').scrollIntoView({ block: 'center' })), p.waitForTimeout(400), p.screenshot({ path: `${dir}/ideas-${name}-replying.png` }));
  await card.locator('form.rf .go').click();
  await p.waitForTimeout(500);
  const rb = sent.at(-1)?.writes?.[0]?.update?.fields ?? {};
  ok(name + ': a reply is sent with what it answers', rb.re?.stringValue === '20261217-102' && rb.via?.stringValue === 'reply' && rb.name?.stringValue === 'zt Replier', JSON.stringify(rb));
  ok(name + ': and shows at once under it, as plain text', (await card.locator('.reps li.wait p').textContent()) === 'zt <i>a reply</i>');
  if (dir) await (await f.evaluate(() => document.querySelector('#gh-ideas').scrollIntoView({ block: 'start' })), p.waitForTimeout(400), p.screenshot({ path: `${dir}/ideas-${name}-replies.png` }));
  ok(name + ': my own shows at once, as plain text', (await li.first().locator('p').textContent()) === 'zt <b>a test</b> idea' && /being checked/.test(await li.first().textContent()), await li.count());
  await f.evaluate(() => document.querySelector('#gh-ideas').scrollIntoView({ block: 'center' })); await p.waitForTimeout(700);
  if (dir) await p.screenshot({ path: `${dir}/ideas-${name}-mine.png` });
  await f.locator('#gh-q').fill('kite');
  ok(name + ': out of the way while searching', !(await f.locator('#gh-ideas').isVisible()));
  await f.locator('#gh-q').fill('');
  ok(name + ': and back', await f.locator('#gh-ideas').isVisible());
  await f.evaluate(() => scrollTo(0, 0)); await f.locator('#gh-idea').click(); await f.locator('#gh-box .peek').click(); await p.waitForTimeout(1300);
  ok(name + ': the light bulb leads to them', await f.evaluate(() => { const r = document.querySelector('#gh-ideas-h').getBoundingClientRect(); return r.top >= 60 && r.top < innerHeight * 0.6; }), await f.evaluate(() => Math.round(document.querySelector('#gh-ideas-h').getBoundingClientRect().top)));
  await c.close();
}
await b.close();
process.exit(bad ? 1 : 0);
