// Boostball's open lobbies and live count: three browsers on one room server. A hosts a lobby (private at
// first: it must not be listed), C watches the online screen; A switches to Public, C must see it listed
// with A's code and join it from the list; the count in the top corner must say how many are on.
//   node tools/boostopen.mjs [--port 5191] [--relay ws://localhost:5399/room/] [--out dir]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const port = opt('port', '5191');
const relay = opt('relay', 'ws://localhost:5399/room/');
const out = opt('out', '');
if (out) fs.mkdirSync(out, { recursive: true });
const base = `http://localhost:${port}/boost.html?chromebook=0&relay=${encodeURIComponent(relay)}`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
const errs = [];
const page = async (name) => {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message}`));
  await p.goto(base);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
  return p;
};
const named = async (p, name) => {
  await p.click('text=Play with friends');
  await p.fill('#i-name2', name);
  await p.click('#b-name-ok');
};
const results = [];
const check = (what, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok ' : 'BAD'} ${what}${extra ? ' · ' + extra : ''}`);
};
const A = await page('host');
const C = await page('looker');
await named(A, 'Hosty');
await A.click('#b-host');
await A.waitForFunction(() => window.__boost?.lobby?.code, null, { timeout: 30000 });
const code = await A.evaluate(() => window.__boost.lobby.code);
await named(C, 'Looky');
await C.waitForTimeout(2500);
const listed = () => C.evaluate(() => [...document.querySelectorAll('#open-list [data-code]')].map((b) => b.dataset.code));
check('a private lobby is not listed', !(await listed()).includes(code), `list: [${(await listed()).join(',')}]`);
if (out) await C.screenshot({ path: `${out}/1-online-empty.png` });
await A.click('#l-pub');
await C.waitForFunction((c) => [...document.querySelectorAll('#open-list [data-code]')].some((b) => b.dataset.code === c), code, { timeout: 8000, polling: 200 }).catch(() => {});
check('switched to Public, it is listed', (await listed()).includes(code), await C.evaluate(() => document.querySelector('#open-list')?.innerText.replace(/\s+/g, ' ')));
const n = await C.evaluate(() => document.querySelector('#tb-live')?.hidden ? 'hidden' : document.querySelector('#tb-live-n')?.textContent);
check('live count shows the 2 open pages', n === '2 players', String(n));
if (out) {
  await C.screenshot({ path: `${out}/2-online-listed.png` });
  await A.screenshot({ path: `${out}/3-lobby-public.png` });
}
// a third page: the count goes up
const D = await page('third');
await C.waitForFunction(() => document.querySelector('#tb-live-n')?.textContent === '3 players', null, { timeout: 8000, polling: 200 }).catch(() => {});
check('a third page counted', (await C.evaluate(() => document.querySelector('#tb-live-n')?.textContent)) === '3 players');
if (out) await D.screenshot({ path: `${out}/4-menu-count.png` });
// join from the list
await C.click(`#open-list [data-code="${code}"]`);
await A.waitForFunction(() => window.__boost.lobby.players.length >= 2, null, { timeout: 30000 }).catch(() => {});
check('joined from the list', (await A.evaluate(() => window.__boost.lobby.players.map((p) => p.name).join(','))).includes('Looky'));
await C.waitForTimeout(2000);
// back to private: off the list
await A.click('#l-pub');
await D.click('#b-friends').catch(() => {});
if (await D.isVisible('#i-name2')) {
  await D.fill('#i-name2', 'Third');
  await D.click('#b-name-ok');
}
await D.waitForTimeout(2500);
const dl = await D.evaluate(() => [...document.querySelectorAll('#open-list [data-code]')].map((b) => b.dataset.code));
check('back to Private, off the list', !dl.includes(code), `list: [${dl.join(',')}]`);
// public again, then the host closes the tab: gone from the list
await A.click('#l-pub');
await D.waitForFunction((c) => [...document.querySelectorAll('#open-list [data-code]')].some((b) => b.dataset.code === c), code, { timeout: 8000, polling: 200 }).catch(() => {});
await A.close();
await D.waitForTimeout(3000);
const gone = await D.evaluate(() => [...document.querySelectorAll('#open-list [data-code]')].map((b) => b.dataset.code));
check("the host's tab closed, off the list", !gone.includes(code), `list: [${gone.join(',')}]`);
if (errs.length) console.log('errors:', [...new Set(errs)].slice(0, 4).join(' | '));
const bad = results.some((r) => !r) || errs.length;
console.log(bad ? 'FAIL' : 'PASS');
await browser.close();
process.exit(bad ? 1 : 0);
