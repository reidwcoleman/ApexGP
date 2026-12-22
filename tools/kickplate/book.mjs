// Kickplate as a cheap Chromebook has it. node tools/kickplate/book.mjs [load] [fight] [gpu] [--rate 6] [--map lodge] [--mode scrap] [--profile]  (all three, at the same time, if none is named)
//   load   what is fetched, how long until it can be played with a slow processor and school wifi, memory held
//   fight  the middle of a round for half a minute with the processor slowed: how even the frames are, and what the long ones were
//   gpu    each part of the picture drawn by a processor instead of a graphics card: a stand-in for a very weak one (compare runs, not machines)
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; };
const rate = Number(opt('rate', 6)), map = opt('map', 'tannery'), mode = opt('mode', 'siege'), prof = a.includes('--profile') && a.splice(a.indexOf('--profile'), 1), port = opt('port', '5194'), want = a.length ? a : ['load', 'fight', 'gpu'];
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const open = async (soft) => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [...(soft ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const p = await (await b.newContext({ viewport: { width: 1366, height: 632 }, userAgent: CROS })).newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 200)));
  return [b, p, await p.context().newCDPSession(p)];
};
const URL_ = `http://localhost:${port}/kickplate.html?map=${map}`;
const ready = (p) => p.waitForFunction(() => window.__kp, null, { timeout: 200000 });
const T = {
  async load() {
    const [b, p, c] = await open();
    await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: 2.5e6, uploadThroughput: 1e6 });
    await c.send('Emulation.setCPUThrottlingRate', { rate });
    let art = 0, code = 0; const big = [], of = new Map(); c.on('Network.responseReceived', (e) => of.set(e.requestId, e.response.url)); c.on('Network.loadingFinished', (e) => { const u = of.get(e.requestId) ?? ''; if (/\/(src|node_modules|@|\.vite)/.test(u) && !/\.(webp|bin|binz|glb)/.test(u)) code += e.encodedDataLength; else { art += e.encodedDataLength; big.push([e.encodedDataLength, u.split('/').pop().split('?')[0]]); } });
    const t = Date.now(); await p.goto(URL_); await ready(p); const s = (Date.now() - t) / 1000;
    const m = await p.evaluate(() => { const r = __kp.stage.r, seen = new Set(); let tex = 0, geo = 0; const add = (t) => { if (!t?.image || seen.has(t)) return; seen.add(t); const i = t.image; tex += (i.width ?? 0) * (i.height ?? 0) * (i.depth ?? 1) * 4 * (t.generateMipmaps ? 1.33 : 1); }; __kp.stage.scene.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); for (const k of Object.values(o.geometry.attributes)) geo += k.array?.byteLength ?? 0; geo += o.geometry.index?.array.byteLength ?? 0; } for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) add(v); for (const u of Object.values(m.uniforms ?? {})) if (u?.value?.isTexture) add(u.value); } }); return { tex: tex / 1e6, geo: geo / 1e6, heap: performance.memory?.usedJSHeapSize / 1e6, prog: r.info.programs.length, t: r.info.memory.textures }; });
    console.log(`load: ${s.toFixed(1)} s to the menu (processor ${rate}x slower, 20 Mbit; the code comes unbundled here), art ${(art / 1e6).toFixed(1)} MB; script memory ${m.heap.toFixed(0)} MB, shapes ${m.geo.toFixed(0)} MB, ${m.t} textures, ${m.prog} shaders\n  biggest: ${big.sort((x, y) => y[0] - x[0]).slice(0, 14).map(([n, u]) => `${u} ${(n / 1e3).toFixed(0)}k`).join(', ')}`);
    await b.close();
  },
  async fight() {
    const [b, p, c] = await open();
    await p.goto(URL_); await ready(p); await p.waitForTimeout(800);
    await p.evaluate((mode) => { localStorage.setItem('kickplate.picks', JSON.stringify({ name: 'T', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', inGad: 'stun', holdGad: 'barb', skill: 0.5, size: 5, mode })); }, mode);
    await c.send('Emulation.setCPUThrottlingRate', { rate });
    await p.evaluate(() => { const P = __kp.play, g = (window.gaps = []), f0 = P.frame.bind(P); let l = 0; window.evs = []; P.frame = (dt) => { const s = performance.now(); f0(dt); const n = performance.now(); g.push([l ? s - l : 0, n - s, P.match?.phase, evs.splice(0).join('+')]); l = s; }; const on = P.on.bind(P); P.on = (e) => { const s = performance.now(); on(e); const d = performance.now() - s; if (d > 3) evs.push(`${e.t}${e.what ? ':' + e.what : ''} ${d.toFixed(0)}`); }; });
    await p.click('#play'); await p.waitForTimeout(900);
    await p.evaluate(() => { const P = __kp.play; P.match.skip(); });
    await p.waitForTimeout(2500);
    // into the live part, stood where the fight is, turning about, firing at a wall, and not to be killed
    await p.evaluate(() => { const P = __kp.play, m = P.match; m.clock = 0.01; const c = m.safes[0] ?? { x: 5, y: 0, z: 6 }; setTimeout(() => { P.look(null); Object.assign(P.me.b, { x: c.x, y: c.y, z: c.z + 1.3, vx: 0, vy: 0, vz: 0 }); for (const a of m.actors) if (a !== P.me && m.attacks(a)) { const n = m.nav.nearest({ x: 10.5, y: 0, z: 11 + a.id * 0.5 }, 1); Object.assign(a.b, { x: n.x, y: n.y, z: n.z }); } let t = 0; setInterval(() => { t += 0.05; P.me.hp = 100; P.me.down = 0; P.me.yaw += 0.045; P.me.ammo[0].mag = 30; m.clock = Math.max(m.clock, 90); for (const a of m.actors) if (a.alive && !a.down && a.hp < 60) a.hp = 100; P.ctl.force('fire', t % 3 < 0.8); if (Math.floor(t / 6) !== Math.floor((t - 0.05) / 6)) { const w = m.s.b.panels.all.filter((q) => q.kind !== 'hard')[Math.floor(t) % 9]; m.blow(w, w.u0 + 1 + (t % 4), w.v0 + 1.1, 0.8, 7); m.bang(w.point(w.u0 + 1 + (t % 4), w.v0 + 1.1), 0.7, 0, P.me, w); } }, 50); }, 200); gaps.length = 0; });
    if (prof) { await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await p.waitForTimeout(6000); await c.send('Profiler.start'); }
    await p.waitForTimeout(prof ? 14000 : 25000);
    if (prof) {
      const { profile: r } = await c.send('Profiler.stop'), by = new Map(), all = new Map(), id = new Map(r.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of r.nodes) for (const k of n.children ?? []) up.set(k, n.id);
      const name = (n) => `${n.callFrame.functionName || '(nameless)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`; let sum = 0;
      r.samples.forEach((k, i) => { const d = r.timeDeltas[i], n = id.get(k); if (/idle|program/.test(n.callFrame.functionName)) return; sum += d; by.set(name(n), (by.get(name(n)) ?? 0) + d); const seen = new Set(); for (let q = k; q; q = up.get(q)) { const t = name(id.get(q)); if (!seen.has(t)) { seen.add(t); all.set(t, (all.get(t) ?? 0) + d); } } });
      const top = (m, k) => [...m].sort((x, y) => y[1] - x[1]).slice(0, k).map(([t, d]) => `${((d / sum) * 100).toFixed(1)}% ${t}`).join('\n    ');
      console.log(`  by itself:\n    ${top(by, 24)}\n  with what it calls:\n    ${top(all, 40)}`);
    }
    const g = (await p.evaluate(() => gaps)).filter((e) => e[2] === 'live').slice(10), q = (k, f) => { const v = g.map((e) => e[k]).sort((x, y) => x - y); return v[Math.floor(v.length * f)].toFixed(1); };
    console.log(`${mode} fight: processor ${rate}x slower, ${(1000 / (g.reduce((s, e) => s + e[0], 0) / g.length)).toFixed(0)} fps; frame to frame ${q(0, 0.5)} ms, 95% ${q(0, 0.95)}, 99% ${q(0, 0.99)}; work a frame ${q(1, 0.5)} ms, 99% ${q(1, 0.99)}; over 50 ms: ${g.filter((e) => e[0] > 50).length} of ${g.length}\n  the longest: ${[...g].sort((x, y) => y[1] - x[1]).slice(0, 9).map((e) => `${e[1].toFixed(0)}${e[3] ? ` (${e[3]})` : ''}`).join(', ')}`);
    await b.close();
  },
  async gpu() {
    const [b, p] = await open(true);
    await p.goto(URL_); await ready(p);
    const out = await p.evaluate(async () => {
      const P = __kp.play, S = __kp.stage; P.halt = true; document.querySelector('.menu').hidden = true;
      P.start({ name: 'T', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', inGad: 'stun', holdGad: 'barb', skill: 0.5, size: 5 }, 5); P.match.skip(); for (let i = 0; i < 50; i++) P.frame(1 / 60);
      const gl = S.r.getContext(), px = new Uint8Array(4), c = S.cam, res = {};
      const time = () => { S.ease = 1; S.resize(); const v = []; for (let i = 0; i < 5; i++) { const t = performance.now(); S.r.info.autoReset = false; S.r.info.reset(); S.r.setRenderTarget(null); S.r.render(S.scene, c); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); v.push(performance.now() - t); } return `${Math.min(...v).toFixed(0)} ms, ${S.r.info.render.calls} calls, ${(S.r.info.render.triangles / 1e3).toFixed(0)}k tri`; };
      const lodge = S.b.id === 'lodge';
      for (const [k, x, y, z, yaw] of [['street', 10.5, 1.6, -11, Math.PI], ['room', 5, 1.6, 7, 0.4], ['hall', 10.6, 1.6, 13.5, 0], ['upstairs', 15, 4.8, 5, -1], ['roofs', lodge ? 24 : 28, 1.6, 5, Math.PI / 2]]) { c.position.set(x, y, z); c.rotation.set(0, yaw, 0, 'YXZ'); c.fov = 76; c.updateProjectionMatrix(); c.updateMatrixWorld(); res[k] = time(); }
      const w = S.scene.children.filter((o) => o.visible).length; res.top = w; res.size = `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`; return res; });
    console.log('gpu (drawn by a processor):', Object.entries(out).map(([k, v]) => `${k} ${v}`).join('; '));
    await b.close();
  },
};
await Promise.all(want.map((k) => T[k]().catch((e) => console.log(k, 'stopped:', e.message.slice(0, 500)))));
process.exit(0);
