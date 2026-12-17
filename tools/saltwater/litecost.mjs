// What a frame of the Chromebook version costs a weak graphics chip, by part: one still frame drawn in software
// (SwiftShader) at several sizes, then with one kind of thing left out at a time. Best of a few, so a busy Mac matters less.
//   node tools/saltwater/litecost.mjs [--port 5236] [--at x,z,yaw] [--time 15]
import { chromium } from 'playwright-core';
import { CHROME } from '../chrome.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; };
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
for (const at of opt('at', '590,-36,0;-180,-224,0').split(';')) {
  await p.goto(`http://localhost:${opt('port', 5236)}/saltwater.html?play&fresh&nohud&lite=1&scale=0.7&time=${opt('time', 15)}&at=${at}`);
  await p.waitForFunction(() => window.saltwater, null, { timeout: 180000 });
  await p.waitForTimeout(+opt('settle', 25) * 1000);
  console.log('at', at, await p.evaluate(() => {
    const S = window.saltwater, P = S.pipe, r = P.renderer, gl = r.getContext(), px = new Uint8Array(4); S.game.update = () => {}; S.city.update = () => {};
    const render = P.render.bind(P); P.render = () => {};
    const one = () => { const t = performance.now(); render(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const best = (n = 7) => { let m = 1e9; for (let i = 0; i < n; i++) m = Math.min(m, one()); return m; };
    const out = []; one(); one();
    for (const s of [0.1, 0.4, 0.7, 1]) { P.setScale(s); one(); out.push(`scale ${s}: ${best().toFixed(1)} ms`); }
    P.setScale(0.7); one(); const all = best(12); out.push(`whole frame ${all.toFixed(1)}`);
    const name = (o) => { let q = o, s = []; for (let i = 0; i < 4 && q && q !== S.scene; i++) { if (q.name) s.push(q.name.replace(/[\d.]+/g, '#')); q = q.parent; } return s.join('<') || (o.isInstancedMesh ? 'I:' : '') + (o.userData.kind ?? o.material?.name ?? '') + '?'; };
    const groups = { ground: /ground/, markings: /markings/, water: /water/, sky: /sky|dome/, crowd: /crowd/, life: /life/, person: /person/, palms: /palm/, buildings: /(deco|med|mimo|tower|condo|shops|gas|house|motel|ware|garage)_/, other: /\?$/ };
    const vis = []; S.scene.traverseVisible((o) => { if (o.isMesh) vis.push([o, name(o)]); });
    for (const [k, re] of Object.entries(groups)) { const L = vis.filter(([, n]) => re.test(n)).map(([o]) => o), m = L.map((o) => o.layers.mask); L.forEach((o) => (o.layers.mask = 0)); out.push(`  without ${k} (${L.length}): saves ${(all - best(8)).toFixed(1)} ms`); L.forEach((o, i) => (o.layers.mask = m[i])); }
    return '\n' + out.join('\n');
  }));
}
await b.close();
