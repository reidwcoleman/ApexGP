// Deep Cut online party, end to end: two browsers on the real page. The host opens a party, the guest
// joins with the code, the host starts, both answer two rounds (one matching answer each round), and both
// must see the reveal and the scores. Screenshots go to --out.
//   node tools/deepcutparty.mjs [--base http://localhost:5190] [--out dir] [--nortc guest]
import { chromium } from 'playwright-core';
import { CHROME } from './chrome.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:5190');
const out = arg('out', '/tmp');
const noRtc = arg('nortc', 'none');
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];
const open = async (name, w, h) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(() => localStorage.setItem('deepcut.v1', JSON.stringify({ intro: true })));
  if (name === 'guest' && noRtc === 'guest') await ctx.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; delete window.RTCDataChannel; });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text().slice(0, 200)}`); });
  return p;
};
const A = await open('host', 1280, 860), B = await open('guest', 420, 860);
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
const answer = async (p, k) => p.evaluate((k) => {
  const t = document.querySelector('.prompt').textContent;
  const pr = window.__deepcut.PROMPTS.find((x) => x.text === t);
  document.querySelector('.say input').value = pr.answers[Math.min(k, pr.answers.length - 1)].name;
  document.querySelector('.say').requestSubmit();
}, k);

await A.goto(`${base}/deepcut.html`);
await A.click('[data-go=party]');
await A.fill('.nm', 'Reid');
await A.click('.host');
await A.waitForSelector('.codebox b', { timeout: 30000 });
const code = (await A.textContent('.codebox b')).trim();
console.log('code', code);
await shot(A, '1-host-lobby');

await B.goto(`${base}/deepcut.html?join=${code}`);
await B.fill('.nm', 'Sam');
await B.click('.joinf button');
await B.waitForSelector('.lobby', { timeout: 30000 });
await A.waitForFunction(() => document.querySelectorAll('.members li').length === 2, null, { timeout: 15000 });
await shot(A, '2-host-two'); await shot(B, '2-guest-lobby');
await A.selectOption('.rounds', '5');
await A.click('.start');

for (let r = 0; r < 2; r++) {
  await Promise.all([A.waitForSelector('.ask.in .say input', { timeout: 15000 }), B.waitForSelector('.ask.in .say input', { timeout: 15000 })]);
  const pa = await A.textContent('.prompt'), pb = await B.textContent('.prompt');
  console.log(`round ${r + 1}:`, pa, pa === pb ? '(same on both)' : `MISMATCH guest has ${pb}`);
  if (r === 0) await shot(B, '3-guest-ask');
  await answer(A, r === 0 ? 30 : 0);
  await A.waitForTimeout(400);
  if (r === 0) await shot(A, '4-host-locked');
  await answer(B, r === 0 ? 2 : 0);
  await Promise.all([A.waitForSelector('.reveal.in', { timeout: 15000 }), B.waitForSelector('.reveal.in', { timeout: 15000 })]);
  await A.waitForTimeout(2500);
  const ta = await A.textContent('.ptable'), tb = await B.textContent('.ptable');
  console.log('  host table:', ta.replace(/\s+/g, ' ').trim());
  console.log('  guest sees same table:', ta === tb, '| guest waiting:', !!(await B.$('.waiting')));
  await shot(A, `5-host-reveal-${r + 1}`); await shot(B, `5-guest-reveal-${r + 1}`);
  await A.click('.reveal .next');
}
console.log('scores host:', (await A.textContent('.scoreline')).replace(/\s+/g, ' '), '| guest:', (await B.textContent('.scoreline')).replace(/\s+/g, ' '));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
