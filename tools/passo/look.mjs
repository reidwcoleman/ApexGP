/**
 * Looks at Passo Nero in one headless Chrome that stays open between calls.
 *   node tools/passo/look.mjs open "s=1500&look=pioggia"      load the page (starts the browser the first time)
 *   node tools/passo/look.mjs shot out.jpg ["js to run first"] [ms to wait]
 *   node tools/passo/look.mjs js "expression"
 *   node tools/passo/look.mjs reload | quit
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const PORT = 9377, BASE = process.env.BASE ?? 'http://localhost:5377', [cmd, a, b, c] = process.argv.slice(2); const SIZE = (process.env.SIZE ?? '1280x800').split('x').map(Number);
const up = async () => { try { return (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok; } catch { return false; } };
if (!(await up())) { if (cmd === 'quit') process.exit(); spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/passo-chrome', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${SIZE}`, 'about:blank'], { detached: true, stdio: 'ignore' }).unref(); for (let i = 0; i < 50 && !(await up()); i++) await new Promise((r) => setTimeout(r, 150)); }
const br = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`), ctx = br.contexts()[0], pg = ctx.pages()[0] ?? await ctx.newPage(); const LOG = '/tmp/passo-chrome/log.txt';
if (cmd === 'quit') { const s = await br.newBrowserCDPSession(); await s.send('Browser.close').catch(() => {}); process.exit(); }
const errs = []; pg.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 1400)); }); pg.on('pageerror', (e) => errs.push('PAGE ' + (e.stack ?? e.message).slice(0, 600)));
if (cmd === 'open' || cmd === 'reload') { await pg.setViewportSize({ width: SIZE[0], height: SIZE[1] }); const t = Date.now(); if (cmd === 'open') await pg.goto(`${BASE}/passo.html?${a ?? ''}`); else await pg.reload(); try { await pg.waitForSelector('body[data-ready]', { timeout: 40000 }); console.log('ready', Date.now() - t, 'ms'); } catch { console.log('NOT READY'); } await pg.waitForTimeout(400); }
if (cmd === 'shot') { await pg.evaluate('window.__pn && (__pn.hold = false)'); if (b) console.log(await pg.evaluate(b)); await pg.waitForTimeout(Number(c ?? 700)); const s = await ctx.newCDPSession(pg); const r = await s.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(a, Buffer.from(r.data, 'base64')); console.log('->', a); await pg.evaluate('window.__pn && (__pn.hold = true)'); }
if (cmd === 'seq') { // seq sheet.jpg '[["js", ms], ...]': one sheet, two across
  const L = JSON.parse(b), out = [], s = await ctx.newCDPSession(pg); await pg.evaluate('window.__pn && (__pn.hold = false)'); for (const [js, ms] of L) { const v = await pg.evaluate(js); if (v !== undefined && v !== 1) console.log(JSON.stringify(v)); await pg.waitForTimeout(ms); const r = await s.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 }); out.push(r.data); } await pg.evaluate('window.__pn && (__pn.hold = true)');
  out.forEach((d, i) => fs.writeFileSync(`${a}.${i}.jpg`, Buffer.from(d, 'base64'))); const { execFileSync } = await import('node:child_process'); execFileSync('python3', ['-c', `import sys\nfrom PIL import Image\nn=int(sys.argv[2]);a=sys.argv[1]\nm=[Image.open(f'{a}.{i}.jpg') for i in range(n)]\nw,h=m[0].size;k=2 if n>1 else 1;s=Image.new('RGB',(w*k,h*((n+k-1)//k)))\nfor i,x in enumerate(m): s.paste(x,((i%k)*w,(i//k)*h))\ns.thumbnail((1800,2400));s.save(a,quality=88)`, a, String(L.length)]); console.log('->', a); }
if (cmd === 'js') console.log(await pg.evaluate(a));
if (errs.length) console.log([...new Set(errs)].join('\n').slice(0, 3500)); void LOG; process.exit();
