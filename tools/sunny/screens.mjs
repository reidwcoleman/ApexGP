// Every menu and card at a given size, to look at. node tools/sunny/screens.mjs OUT [WxH] [names,...]   (dev server on 5196)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const [out, size = '1280x720', only = ''] = process.argv.slice(2), [width, height] = size.split('x').map(Number), want = only.split(',').filter(Boolean); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] }), p = await (await b.newContext({ viewport: { width, height } })).newPage();
p.on('pageerror', (e) => console.log('pageerror', (e.stack ?? e.message).slice(0, 400))); p.on('console', (m) => m.type() === 'error' && console.log('error', m.text().slice(0, 200)));
await p.addInitScript(() => localStorage.setItem('sunny.v1', JSON.stringify({ name: 'Reid', map: 'cake', mode: 'teams', online: false, level: 'auto', skill: 0.3, coins: 640, look: { hat: 'hat_bobble', color: '#f3dcc0', pattern: 's_smile' } })));
await p.goto('http://localhost:5196/sunny.html?tier=1'); await p.waitForFunction(() => window.__sun, null, { timeout: 90000 }); await p.waitForTimeout(900);
const shot = async (n, f, a) => { if (want.length && !want.includes(n)) return; if (f) await p.evaluate(f, a); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 84 }); const cut = await p.evaluate(() => [...document.querySelectorAll('#ui .box, #ui .big, #ui nav > *, #ui .pals li, #ui .code')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1 || e.scrollWidth > e.clientWidth + 2); }).map((e) => `${e.className} ${e.textContent.slice(0, 24)}`)); if (cut.length) console.log(n, 'does not fit:', cut.slice(0, 4).join(' | ')); };
const pop = (k) => { __sun.ui.pop_ = k; __sun.ui.draw(); };
await shot('home', pop, ''); await shot('modes', pop, 'modes'); await shot('friends', pop, 'friends');
// a party with made-up friends in it
const pals = (host) => { const g = __sun, L = (hat, color, pattern) => ({ hat, color, pattern, boots: '#d8432f', skins: 'aaaaaaaa' }), l = [{ name: 'Reid', look: g.p.look, side: 0 }, { name: 'Ollie', look: L('hat_chef', '#b9dcd6', 'dots'), side: 1 }, { name: 'Priya', look: L('hat_crown', '#f2a3b1', 's_star'), side: 0 }, { name: 'Max the Yolk', look: L('', '#f7d774', 's_bolt'), side: 1 }, { name: 'June', look: L('hat_prop', '#c9b3e6', 'plain'), side: 0 }]; g.ui.pop_ = ''; g.ui.party = () => ({ code: 'K7QM', link: 'https://eplnewshub.com/#join', host, ready: true, p: { pals: l, me: host ? 0 : 1, map: 'cake', mode: g.p.mode, crew: 'few' } }); g.ui.draw(); };
await shot('party', pals, true); await shot('guest', pals, false); await p.evaluate(() => { __sun.ui.party = () => null; });
for (const t of ['shop', 'profile', 'settings']) await shot(t, (t) => { __sun.ui.tab = t; __sun.ui.draw(); }, t);
await p.evaluate(() => { __sun.ui.tab = 'home'; __sun.ui.draw(); __sun.play(); }); await p.waitForFunction(() => __sun.match && __sun.me.state === 'egg'); await p.waitForTimeout(700); await shot('play', () => { __sun.me.safe = 99; }); await shot('pause', () => __sun.pause(true)); await shot('rules', () => { __sun.ui.view = 'rules'; __sun.ui.show(); }); await shot('keys', () => { __sun.ui.view = 'keys'; __sun.ui.show(); });
await b.close();
