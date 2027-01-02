// The ship from chosen spots, with no game running: node tools/lastbird/look.mjs OUT name:x,y,z,yaw,pitch[,fov] ... [--query '&tier=0'] [--do 'js first; S is the stage'] [--size 1280x720] [--t 20]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; };
const q = opt('query', ''), port = opt('port', '5207'), js = opt('do', ''), T = +opt('t', 20), [w, h] = opt('size', '1280x720').split('x').map(Number), out = a.shift(); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio'] }), p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message.slice(0, 400)); }); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { if (m.type() === 'error') bad++; if (bad < 4) console.log(m.type(), m.text().slice(0, 1600)); } });
const t0 = Date.now(); await p.goto(`http://localhost:${port}/lastbird.html?view=1${q}`); await p.waitForFunction(() => window.__lb || /Couldn/.test(document.getElementById('lstep')?.textContent ?? ''), null, { timeout: 45000 }).catch(() => console.log('never loaded'));
if (!(await p.evaluate(() => !!window.__lb))) { console.log(await p.evaluate(() => document.getElementById('lstep').textContent)); await b.close(); process.exit(1); }
console.log('loaded in', Date.now() - t0, 'ms'); await p.evaluate((T) => { document.getElementById('loading').style.display = 'none'; __lb.stage.t = T; }, T); if (js) await p.evaluate(`(async () => { const S = __lb.stage; ${js} })()`);
for (const s of a) { const [name, v] = s.split(':'), n = v.split(',').map(Number);
  const i = await p.evaluate(([x, y, z, yaw, pitch = 0, fov = 62]) => new Promise((r) => { const S = __lb.stage, c = S.cam; c.position.set(x, y, z); c.rotation.set(pitch, yaw, 0, 'YXZ'); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); let n = 0; const f = () => { S.update(0); S.render(true); ++n < 6 ? requestAnimationFrame(f) : r({ calls: S.r.info.render.calls, tris: S.r.info.render.triangles }); }; f(); }), n);
  await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 }); }
console.log(bad, 'errors'); await b.close(); process.exit(bad ? 1 : 0);
