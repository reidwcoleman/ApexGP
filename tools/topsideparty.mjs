// Topside online race, end to end: two browsers on the real page. The host opens a room (short course,
// one bot), the guest joins with the code, the host starts; both climbers run on autopilot (?pilot=1).
// Checks that each side sees the other climbing (positions arrive), and that both get the same results.
//   node tools/topsideparty.mjs [--base http://localhost:5195] [--out dir] [--nortc guest]
import { chromium } from 'playwright-core';
import { CHROME } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:5195');
const out = arg('out', '/tmp');
const noRtc = arg('nortc', 'none');
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const open = async (name, w, h) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript((n) => localStorage.setItem('topside.v1', JSON.stringify({ name: n, length: 'short' })), name === 'host' ? 'Hosty' : 'Guesty');
  if (name === 'guest' && noRtc === 'guest') await ctx.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text().slice(0, 200)}`); });
  return p;
};
const A = await open('host', 1280, 800), B = await open('guest', 900, 800);
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });

await A.goto(`${base}/topside.html?pilot=1`);
await A.click('.online');
await A.click('.host');
await A.waitForSelector('.codebox b', { timeout: 30000 });
const code = (await A.textContent('.codebox b')).trim();
console.log('code', code);
await A.selectOption('.bots', '1');

await B.goto(`${base}/topside.html?pilot=1&join=${code}`);
await B.click('.joinf button');
await B.waitForSelector('.lobby', { timeout: 30000 });
await A.waitForFunction(() => document.querySelectorAll('.members li').length === 2, null, { timeout: 15000 });
await shot(A, 'ts-1-host-lobby'); await shot(B, 'ts-1-guest-lobby');
await A.click('.start');
await Promise.all([A.waitForFunction(() => window.__topside.race?.simT > 6, null, { timeout: 20000 }), B.waitForFunction(() => window.__topside.race?.simT > 6, null, { timeout: 20000 })]);
const seen = async (p) => p.evaluate(() => {
  const R = window.__topside.race;
  return { via: window.__topside.party?.guest ? 'guest' : 'host', who: R.who.map((k) => `${k.name}${k.me ? '*' : ''}:${Math.round(-k.b.y / 20)}m`).join(' '), t: R.simT.toFixed(1) };
});
const a = await seen(A), b = await seen(B);
console.log('host sees ', a.who, '@', a.t);
console.log('guest sees', b.who, '@', b.t);
await shot(A, 'ts-2-host-race'); await shot(B, 'ts-2-guest-race');
await Promise.all([A.waitForSelector('.results:not([hidden]) .board', { timeout: 120000 }), B.waitForSelector('.results:not([hidden]) .board', { timeout: 120000 })]);
await A.waitForTimeout(800);
const board = (p) => p.$$eval('.board li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
const ra = await board(A), rb = await board(B);
console.log('host results ', ra);
console.log('guest results', rb);
await shot(A, 'ts-3-host-results'); await shot(B, 'ts-3-guest-results');
const ok = a.who.split(' ').length === 3 && b.who.split(' ').length === 3 && ra.split('|')[0].replace('(you)', '').includes(rb.split('|')[0].replace('(you)', '').trim().split(' ')[1]);
console.log(errors.length ? errors.join('\n') : 'no page errors');
console.log(ok ? 'PASS' : 'CHECK');
await browser.close();
