// Flatline played with real keys and a real mouse: node tools/flatline/keys.mjs OUT [--query '&chromebook=1'] [--trackpad] [--url URL]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; }, tp = a.includes('--trackpad'), q = opt('query', ''), base = opt('url', 'http://localhost:5207/flatline.html'), out = a[0] ?? 'shots/flatline'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); let bad = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
p.on('pageerror', (e) => ok(false, 'pageerror ' + e.message.slice(0, 300))); p.on('console', (m) => m.type() === 'error' && ok(false, m.text().slice(0, 500)));
await p.goto(`${base}?${q}`); await p.waitForFunction(() => window.__fl, null, { timeout: 60000 });
const G = (f, x) => p.evaluate(f, x), wait = (ms) => p.waitForTimeout(ms), pl = () => G(() => { const { x, y, z, vx, vy, vz, held, heart, dashes, slide, kick, slow, nades, grounded } = __fl.play.sim.p; return { x, y, z, vx, vy, vz, held, heart, dashes, slide, kick, slow, nades, grounded, state: __fl.play.state, yaw: __fl.play.yaw, mag: __fl.play.sim.p.guns[held].mag, fired: __fl.play.sim.fired }; });
if (tp) { await p.click('[data-do=keys]'); await p.click('[data-v=trackpad]'); await p.screenshot({ path: `${out}/keys.png` }); await p.click('[data-do=back]'); }
await p.click('[data-do=play]'); await wait(400);
// (nobody comes while the keys are tried, and the heart holds)
await G(() => { __fl.play.sim.spawnT = 1e9; __fl.play.sim.easy = 0; });
let s = await pl(); ok(s.state === 'play', 'Play starts the game'); ok(await G(() => document.pointerLockElement === __fl.stage.r.domElement), 'the mouse is taken');
const jump = tp ? 'KeyE' : 'Space';
await p.keyboard.down('KeyW'); await wait(500); s = await pl(); ok(s.z < 9.6 && Math.hypot(s.vx, s.vz) > 7, `W runs (${Math.hypot(s.vx, s.vz).toFixed(1)} m/s)`);
await p.keyboard.press(jump); await wait(60); s = await pl(); ok(s.vy > 3, 'jump'); await wait(200); await p.keyboard.press(jump); await wait(50); s = await pl(); ok(s.vy > 4, 'and again in the air'); await wait(900);
await p.keyboard.press('ShiftLeft'); await wait(40); s = await pl(); ok(s.dashes < 2 || Math.hypot(s.vx, s.vz) > 15, `dash (${Math.hypot(s.vx, s.vz).toFixed(1)} m/s)`); await wait(300); await p.keyboard.up('KeyW');
await G(() => Object.assign(__fl.play.sim.p, { x: -8, z: 11, y: 0, vx: 0, vz: 0 })); await p.keyboard.down('KeyD'); await wait(450); await p.keyboard.down('KeyC'); await wait(70); s = await pl(); ok(s.slide > 0, `slide (${Math.hypot(s.vx, s.vz).toFixed(1)} m/s)`); await wait(200); await p.screenshot({ path: `${out}/slide.png` }); await p.keyboard.up('KeyC'); await p.keyboard.up('KeyD');
const y0 = (await pl()).yaw; await p.mouse.move(700, 360); await p.mouse.move(760, 360); await wait(80); s = await pl(); ok(Math.abs(s.yaw - y0) > 0.03, 'the mouse looks'); if (tp) { const y1 = s.yaw; await p.keyboard.down('ArrowLeft'); await wait(200); await p.keyboard.up('ArrowLeft'); ok((await pl()).yaw > y1 + 0.2, 'arrows look'); }
const f0 = s.fired; if (tp) { await p.keyboard.press('Space'); await wait(200); ok((await pl()).fired > f0, 'Space shoots'); } await p.mouse.down(); await wait(60); await p.mouse.up(); await wait(200); ok((await pl()).fired > f0, 'a click shoots');
await p.keyboard.press('KeyR'); await wait(80); ok(await G(() => __fl.play.sim.p.reload > 0), 'R reloads'); await wait(1300);
await p.keyboard.press('KeyG'); await wait(80); ok(await G(() => __fl.play.sim.nades.length === 1), 'G throws'); await wait(1500);
await p.keyboard.press('KeyF'); await wait(120); ok(await G(() => __fl.play.sim.p.kick > 0), 'F kicks'); await p.screenshot({ path: `${out}/kick.png` });
await p.keyboard.press('KeyQ'); await wait(200); ok(await G(() => __fl.play.sim.p.slow && __fl.play.sim.pace < 0.6), 'Q slows time'); await p.keyboard.press('KeyQ');
await G(() => (__fl.play.sim.p.guns.shotgun = { mag: 6, spare: 12 })); await p.keyboard.press('Digit3'); await wait(150); ok((await pl()).held === 'shotgun', '3 takes the shotgun'); await p.mouse.wheel(0, 100); await wait(150); ok((await pl()).held !== 'shotgun', 'the wheel changes guns');
await G(() => { const s = __fl.play.sim; Object.assign(s.p, { x: 0, z: 14.2, y: 0, vx: 0, vz: 0, heart: 50 }); __fl.play.yaw = Math.PI; }); await p.keyboard.down('KeyW'); await wait(420); await p.keyboard.up('KeyW'); await wait(200); s = await pl(); ok(s.y > 1.5, `the vent throws you up (${s.y.toFixed(1)} m)`); await p.screenshot({ path: `${out}/air.png` });
// the edge: over it, and put back
await G(() => Object.assign(__fl.play.sim.p, { x: 0, z: 26, y: 1, vx: 0, vz: 0, vy: 0 })); await wait(1500); s = await pl(); ok(s.y > -1 && s.heart < 50 && s.state === 'play', `off the edge costs beats and puts you back (${s.heart.toFixed(0)})`);
// the heart stops, and a kill starts it again
await G(() => { const s = __fl.play.sim; s.p.safe = 0; const f = s.add('suit', { x: s.p.x, y: s.p.y, z: s.p.z - 5 }); f.way = 'on'; f.wait = 99; s.p.heart = 1; s.hurt(20, f, true); __fl.play.hold_ = f; }); await wait(700); ok(await G(() => __fl.play.sim.p.arrest > 0), 'the heart stops'); await p.screenshot({ path: `${out}/stopped.png` });
await G(() => { const s = __fl.play.sim, f = s.foes.find((q) => q.alive); s.strike(f, 999, f, { x: 0, y: 0, z: -1 }, true, 'pistol', 1); }); await wait(200); s = await pl(); ok(s.heart > 20 && s.state === 'play', `a kill starts it again (${s.heart.toFixed(0)})`); await wait(200);
await p.keyboard.press('KeyP'); await wait(200); ok((await pl()).state === 'pause', 'P pauses'); await p.screenshot({ path: `${out}/pause.png` }); await p.click('[data-do=options]'); await wait(200); await p.screenshot({ path: `${out}/settings.png` }); await p.click('[data-do=back]'); await p.click('[data-do=resume]'); await wait(300); ok((await pl()).state === 'play', 'and goes on');
// a wave cleared: three to choose from
await G(() => { const s = __fl.play.sim; s.queue.length = 0; s.heliLeft.length = 0; for (const f of [...s.foes]) if (f.alive) s.strike(f, 9999, f, { x: 0, y: 0, z: 1 }, false, 'pistol', 1); }); await p.waitForFunction(() => __fl.play.sim.phase === 'pick', null, { timeout: 8000 }); await wait(500); await p.screenshot({ path: `${out}/pick.png` }); await p.keyboard.press('Digit2'); await wait(200); ok(await G(() => Object.keys(__fl.play.sim.perks).length === 1), '2 takes the second'); await p.waitForFunction(() => __fl.play.sim.wave === 1 && __fl.play.sim.phase === 'fight', null, { timeout: 9000 }); ok(true, 'the next wave begins');
await G(() => { const s = __fl.play.sim; s.p.restarts = 0; s.p.safe = 0; s.hurt(999, null, true); }); await wait(2600); ok((await pl()).state === 'over', 'dying ends it'); await p.screenshot({ path: `${out}/over.png` }); await p.click('[data-do=again]'); await wait(400); s = await pl(); ok(s.state === 'play' && s.heart > 95, 'and again');
console.log(bad ? `${bad} failed` : 'all good'); await b.close(); process.exit(bad ? 1 : 0);
