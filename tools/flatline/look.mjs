// Flatline from chosen spots: node tools/flatline/look.mjs OUT name:x,y,z,yaw,pitch[,fov] ... [--query '&tier=0'] [--do 'js first; P is the game, S its stage'] [--size 1280x720] [--ui]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; }, flag = (k) => { const i = a.indexOf('--' + k); return i >= 0 && !!a.splice(i, 1); };
const q = opt('query', ''), port = opt('port', '5207'), js = opt('do', ''), [w, h] = opt('size', '1280x720').split('x').map(Number), ui = flag('ui'), out = a.shift();
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message.slice(0, 400)); });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { if (m.type() === 'error') bad++; if (bad < 6) console.log(m.type(), m.text().slice(0, 1500)); } });
const t0 = Date.now(); await p.goto(`http://localhost:${port}/flatline.html?${q}`);
await p.waitForFunction(() => window.__fl || /Couldn/.test(document.getElementById('lstep')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => console.log('never loaded'));
if (!(await p.evaluate(() => !!window.__fl))) { console.log(await p.evaluate(() => document.getElementById('lstep').textContent)); await b.close(); process.exit(1); }
console.log('loaded in', Date.now() - t0, 'ms');
if (js) { await p.evaluate(`(async () => { const P = __fl.play, S = __fl.stage; ${js} })()`); }
await p.waitForTimeout(Number(process.env.WAIT ?? 700));
if (!a.length) await p.screenshot({ path: `${out}/shot.png` });
else { await p.evaluate((ui) => { __fl.play.halt = true; __fl.play.hands.show(false); if (!ui) document.querySelector('#ui').style.display = 'none'; }, ui);
  for (const s of a) { const [name, v] = s.split(':'), [x, y, z, yaw, pitch = 0, fov = 68] = v.split(',').map(Number);
    await p.evaluate(([x, y, z, yaw, pitch, fov]) => new Promise((r) => { const S = __fl.stage, c = S.cam; c.position.set(x, y, z); c.rotation.set(pitch, yaw, 0, 'YXZ'); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); let n = 0; const f = () => { S.render(); ++n < 40 ? requestAnimationFrame(f) : r(); }; f(); }), [x, y, z, yaw, pitch, fov]);
    await p.screenshot({ path: `${out}/${name}.png` }); } }
const i = await p.evaluate(() => { const r = __fl.stage.r; r.info.autoReset = false; r.info.reset(); __fl.stage.render(); const o = { calls: r.info.render.calls, tris: r.info.render.triangles }; r.info.autoReset = true; return o; });
console.log(`${i.calls} calls, ${i.tris} triangles, ${bad} errors`); await b.close(); process.exit(bad ? 1 : 0);
