// Flatline on the real site, opened as players open it (inside its front page): node tools/flatline/live.mjs OUT
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const out = process.argv[2] ?? 'shots/flatline'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio'] }), p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message.slice(0, 200)); }); p.on('response', (r) => { if (r.status() >= 400 && /flatline|kickplate|rocketbox|assets/.test(r.url())) { bad++; console.log(r.status(), r.url()); } });
await p.goto('https://eplnewshub.com/', { waitUntil: 'domcontentloaded' }); const t = Date.now(); await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<iframe id="hub-f" src="https://eplnewshub.com/flatline.html" allow="fullscreen; pointer-lock; autoplay; gamepad" style="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:99999"></iframe>'); });
let f = null; for (let k = 0; k < 90 && !(f = p.frames().find((q) => q.url().includes('flatline'))); k++) await p.waitForTimeout(100);
await f.waitForFunction(() => window.__fl, null, { timeout: 40000 }); console.log('loaded in', Date.now() - t, 'ms'); await p.screenshot({ path: `${out}/live0.png` });
await f.click('[data-do=play]'); await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.mouse.down(); await p.waitForTimeout(100); await p.mouse.up(); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/live1.png` });
const r = await f.evaluate(() => { const P = __fl.play; return { state: P.state, z: +P.sim.p.z.toFixed(1), fired: P.sim.fired, heart: Math.round(P.sim.p.heart) }; }); console.log(JSON.stringify(r), bad, 'errors'); await b.close(); process.exit(bad || r.state !== 'play' || r.z > 10 || !r.fired ? 1 : 0);
