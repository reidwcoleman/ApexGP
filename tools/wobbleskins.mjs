// Wobble Mania: skins. Opens the skins screen on the real page and uses it like a person: every
// tab, a ready-made outfit, a colour, a pattern, a hat, SHUFFLE, DONE (and ESC). Checks your bean
// in the menu wears each pick, the pick is still yours after a reload, your bean wears it in a
// round, the arrows still step through the ready-made ones, and a broken saved skin can't break
// the page. Also: no touch buttons over the menu or the skins screen on a phone.
//   node tools/wobbleskins.mjs [--port 5197] [--out dir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
const out = opt('out', '');
if (out) fs.mkdirSync(out, { recursive: true });
const base = `http://localhost:${port}/marbles.html`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [], fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push(e.message));
const ready = async () => { await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 }); await page.waitForSelector('.mm-skinbar.placed', { timeout: 60000 }); await page.waitForTimeout(500); };
// (a fresh start: no skin saved)
await page.addInitScript(() => { if (!sessionStorage.getItem('mm.t')) { sessionStorage.setItem('mm.t', '1'); localStorage.setItem('mm.skin', ''); localStorage.setItem('mm.outfit', '0'); } });
await page.goto(`${base}?settle=100`);
await ready();
const worn = () => page.evaluate(() => { const g = window.__marbles; return { skin: g.skin, rig: g.preview?.rig.outfit, label: document.querySelector('.mm-dname b')?.textContent }; });
// the skin bar is where it should be: on the screen, under the bean
const bar = await page.evaluate(() => { const r = document.querySelector('.mm-skinbar').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: getComputedStyle(document.querySelector('.mm-skinbar')).opacity }; });
check(bar.x > 0 && bar.y > 0 && bar.x + bar.w <= 1280 && bar.y + bar.h <= 800 && bar.vis === '1', `the skin picker is on the screen (${JSON.stringify(bar)})`);
// arrows
await page.click('[data-a=next]');
const a1 = await worn();
check(a1.rig?.name === a1.skin.name && a1.label === a1.skin.name && a1.skin.name !== 'Strawberry', `› puts the next outfit on your bean (${a1.skin.name})`);
await page.click('[data-a=prev]');
const a2 = await worn();
check(a2.skin.name === 'Strawberry', `‹ goes back (${a2.skin.name})`);
// the locker
await page.click('[data-a=skins]');
await page.waitForSelector('.mm-locker:not(.mm-hide) .tile');
await page.waitForFunction(() => document.querySelectorAll('.mm-locker .tile img.in').length >= 12, null, { timeout: 20000 }).catch(() => undefined);
const pics = await page.evaluate(() => [document.querySelectorAll('.mm-locker .tile').length, document.querySelectorAll('.mm-locker .tile img.in').length]);
check(pics[0] >= 44 && pics[1] >= 12, `the outfits are drawn as beans (${pics[1]} of ${pics[0]} pictures in)`);
if (out) await page.screenshot({ path: `${out}/locker-outfits.png` });
const hidden = await page.evaluate(() => getComputedStyle(document.querySelector('.mm-home')).visibility);
check(hidden === 'hidden', 'the menu steps aside for the skins screen');
await page.click('.mm-locker .tile[data-k=p26]');
const b1 = await worn();
check(b1.skin.name === 'Dino' && b1.rig?.hat === 'dino', `a ready-made outfit goes on (${b1.skin.name}, ${b1.rig?.hat})`);
await page.click('.mm-locker nav [data-t=colours]');
await page.click('.mm-locker .dots[data-f=a] .dot[data-c="16777215"]');
const b2 = await worn();
check(b2.skin.a === 0xffffff && b2.rig?.a === 0xffffff && b2.skin.name === 'My Bean', `a body colour goes on and it's your own skin now (${b2.skin.name})`);
await page.click('.mm-locker nav [data-t=pattern]');
await page.click('.mm-locker .tile[data-k=tstars]');
const b3 = await worn();
check(b3.skin.pat === 'stars' && b3.rig?.pat === 'stars', 'a pattern goes on');
await page.click('.mm-locker nav [data-t=hat]');
await page.waitForTimeout(300);
await page.click('.mm-locker .tile[data-k=hpirate]');
const b4 = await worn();
check(b4.skin.hat === 'pirate' && b4.rig?.hat === 'pirate' && b4.skin.pat === 'stars' && b4.skin.a === 0xffffff, 'a hat goes on, the rest stays');
if (out) await page.screenshot({ path: `${out}/locker-hat.png` });
await page.click('.mm-locker nav [data-t=colours]');
const hatDots = await page.$$('.mm-locker .dots[data-f=h1] .dot');
check(hatDots.length > 10, 'with a hat on, there are hat colours');
await page.click('.mm-locker .dots[data-f=h1] .dot:nth-child(4)');
const b5 = await worn();
check(b5.rig?.h1 === b5.skin.h1 && b5.skin.h1 !== b4.skin.h1, 'a hat colour goes on');
if (out) await page.screenshot({ path: `${out}/locker-colours.png` });
await page.click('[data-a=done]');
await page.waitForTimeout(300);
const closed = await page.evaluate(() => [document.querySelector('.mm-locker').classList.contains('mm-hide'), getComputedStyle(document.querySelector('.mm-home')).visibility, window.__marbles.lockerOn]);
check(closed[0] && closed[1] === 'visible' && !closed[2], 'DONE closes it and the menu is back');
// ESC closes it too, and SHUFFLE makes something new
await page.click('[data-a=skins]');
await page.waitForSelector('.mm-locker:not(.mm-hide)');
await page.click('[data-a=shuffle]');
const sh = await worn();
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const esc = await page.evaluate(() => document.querySelector('.mm-locker').classList.contains('mm-hide') && window.__marbles.state === 'menu' && !window.__marbles.paused);
check(esc, 'ESC closes the skins screen (and nothing else happens)');
check(sh.rig && JSON.stringify(sh.rig) === JSON.stringify(sh.skin), 'SHUFFLE puts a new skin on');
// remembered
const keep = sh.skin;
await page.reload();
await ready();
const after = await worn();
check(JSON.stringify(after.skin) === JSON.stringify(keep) && after.rig?.pat === keep.pat && after.rig?.hat === keep.hat, 'your skin is still yours after a reload');
// in a round
await page.click('[data-a=play]');
await page.waitForFunction(() => ['countdown', 'play', 'intro'].includes(window.__marbles.state) && window.__marbles.racers.some((r) => r.c.player), null, { timeout: 60000 });
const inRound = await page.evaluate(() => window.__marbles.racers.find((r) => r.c.player).rig.outfit);
check(inRound.pat === keep.pat && inRound.hat === keep.hat && inRound.a === keep.a, 'your bean wears it in the show');
// a broken saved skin
await page.evaluate(() => localStorage.setItem('mm.skin', '{"a":"red","pat":"lava","hat":12}'));
await page.goto(`${base}?settle=100`);
await ready();
const broken = await worn();
check(!!broken.rig && typeof broken.skin.a === 'number', `a broken saved skin is ignored (wearing ${broken.skin.name})`);
await page.evaluate(() => localStorage.setItem('mm.skin', '{"a":255,"b":99999999,"pat":"lava","hat":"crown","name":"' + 'x'.repeat(80) + '"}'));
await page.goto(`${base}?settle=100`);
await ready();
const fixed = await worn();
check(fixed.skin.a === 255 && fixed.skin.pat === 'solid' && fixed.skin.hat === 'none' && fixed.skin.name.length <= 20 && fixed.skin.b === 0xffffff, 'a half-broken one is fixed up');
await ctx.close();
// a phone: no touch buttons over the menu or the skins screen
const ph = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const pp = await ph.newPage();
pp.on('pageerror', (e) => errs.push('phone: ' + e.message));
await pp.goto(`${base}?settle=100`);
await pp.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await pp.waitForTimeout(800);
const touchMenu = await pp.evaluate(() => { const t = document.querySelector('.mm-touch'); return !!t && t.classList.contains('mm-hide'); });
check(touchMenu, 'phone: no touch buttons over the menu');
await pp.tap('[data-a=skins]');
await pp.waitForSelector('.mm-locker:not(.mm-hide)');
const lk = await pp.evaluate(() => { const r = document.querySelector('.mm-locker .panel').getBoundingClientRect(); const f = document.querySelector('.mm-locker footer [data-a=done]').getBoundingClientRect(); return { r: [r.left, r.top, r.right, r.bottom].map(Math.round), done: Math.round(f.bottom), touch: document.querySelector('.mm-touch').classList.contains('mm-hide') }; });
check(lk.r[0] >= 0 && lk.r[3] <= 390 && lk.done <= 390 && lk.touch, `phone: the skins screen fits and DONE is on screen (${JSON.stringify(lk)})`);
if (out) await pp.screenshot({ path: `${out}/locker-phone.png` });
await pp.tap('[data-a=done]');
await pp.tap('[data-a=play]');
await pp.waitForFunction(() => window.__marbles.state === 'play', null, { timeout: 90000 });
await pp.waitForTimeout(500);
const touchPlay = await pp.evaluate(() => !document.querySelector('.mm-touch').classList.contains('mm-hide'));
check(touchPlay, 'phone: the touch buttons are there in play');
await ph.close();
await browser.close();
check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
console.log(fails.length ? `${fails.length} FAILED` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
