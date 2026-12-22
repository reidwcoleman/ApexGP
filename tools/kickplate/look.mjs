// Kickplate from chosen spots: node tools/kickplate/look.mjs OUT name:x,y,z,yaw,pitch ... [--port 5194] [--map lodge] [--query '&chromebook=1'] [--do 'js run first, S is the stage'] [--size 1280x720]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; };
const map = opt('map', 'tannery'), q = opt('query', ''), port = opt('port', '5194'), js = opt('do', ''), [w, h] = opt('size', '1280x720').split('x').map(Number), out = a.shift();
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('pageerror', e.message.slice(0, 300)); });
p.on('console', (m) => m.type() === 'error' && (bad++, console.log('error', m.text().slice(0, 900))));
await p.goto(`http://localhost:${port}/kickplate.html?map=${map}${q}`);
await p.waitForFunction(() => window.__kp, null, { timeout: 90000 });
await p.evaluate(() => { __kp.play.halt = true; document.querySelector('#ui').style.display = 'none'; __kp.play.hands.show(false); });
if (js) { await p.evaluate(`(() => { const S = __kp.stage; ${js} })()`); await p.waitForTimeout(Number(process.env.WAIT ?? 1500)); }
for (const s of a) {
  const [name, v] = s.split(':'), [x, y, z, yaw, pitch = 0] = v.split(',').map(Number);
  await p.evaluate(([x, y, z, yaw, pitch]) => { const c = __kp.stage.cam; c.position.set(x, y, z); c.rotation.set(pitch, yaw, 0, 'YXZ'); if (__kp.play.halt) { c.fov = 76; c.updateProjectionMatrix(); const f = () => { __kp.stage.render(); requestAnimationFrame(f); }; if (!window.on) { window.on = 1; f(); } } }, [x, y, z, yaw, pitch]);
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `${out}/${name}.png` });
}
const f = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const go = () => (++n < 90 ? requestAnimationFrame(go) : r(90000 / (performance.now() - t))); go(); }));
const i = await p.evaluate(() => { const r = __kp.stage.r; r.info.autoReset = false; r.info.reset(); __kp.stage.render(); const o = { calls: r.info.render.calls, tris: r.info.render.triangles }; r.info.autoReset = true; return o; });
console.log(`${f.toFixed(0)} fps, ${i.calls} calls, ${i.tris} triangles, ${bad} errors`);
await b.close();
