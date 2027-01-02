// The real game, put where it is wanted and photographed: node tools/lastbird/shots.mjs OUT [name ...] [--query '&tier=0'] [--size 1280x720]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { CHROME, ANGLE } from '../chrome.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a.splice(i, 2)[1]; }, q = opt('query', ''), port = opt('port', '5207'), [w, h] = opt('size', '1280x720').split('x').map(Number), out = a.shift(); fs.mkdirSync(out, { recursive: true });
// G: the game; each: what to do before the picture. go(n): start at part n; at(x,y,z,yaw,pitch); foe(kind,x,y,z); arm(gun,optic); run(secs)
const S = {
  menu: 'G.home(); await run(0.4)',
  hipar: 'go(3); arm("ar","holo"); at(0,1.6,-34,Math.PI); foe("rifle",1,1.6,-24); foe("rusher",-2,1.6,-27); await run(0.3)',
  dot: 'go(3); arm("ar","dot"); at(0,1.6,-34,Math.PI); foe("rifle",1,1.6,-24); foe("rifle",-2,1.6,-27); await run(0.7,{aim:true})',
  holo: 'go(3); arm("smg","holo"); at(0,1.6,-34,Math.PI); foe("rifle",1,1.6,-24); foe("rifle",-2,1.6,-27); await run(0.7,{aim:true})',
  prism: 'go(3); arm("ar","prism"); at(0,1.6,-34,Math.PI); foe("rifle",1,1.6,-24); foe("rifle",-2,1.6,-20); await run(0.7,{aim:true})',
  scope: 'go(5); arm("sniper","scope"); await run(0.9,{aim:true})',
  fire: 'go(3); arm("ak","dot"); at(0,1.6,-34,Math.PI); foe("rifle",0.4,1.6,-25); await run(0.5); await run(0.14,{fire:true})',
  reload: 'go(3); arm("ar","dot"); at(0,1.6,-34,Math.PI); G.sim.gun.mag=3; await run(0.5); await run(0.02,{reload:true}); await run(0.75)',
  sprint: 'go(3); arm("ar","dot"); at(0,1.6,-34,Math.PI); await run(0.7,{z:-1,sprint:true})',
  cell: 'go(0); await run(3.4)', hold: 'go(1); await run(1.2)', foredeck: 'go(2); await run(1)', house: 'go(6); await run(1)', bridge: 'go(7); await run(1)', run: 'go(8); await run(7)', pad: 'go(9); await run(3)', boom: 'go(3); arm("ar","dot"); at(0,1.6,-34,Math.PI); await run(0.4); G.fx.blast({x:1,y:0.3,z:-26},1); await run(0.1)',
  hero: 'go(9); await run(0.3); G.sim.ev.push({e:"won"}); await run(6.0); document.getElementById("ui").style.display="none"; await run(0.05)',
  a1: 'go(3); await run(0.6)', a2: 'go(5); await run(0.6)', a3: 'go(6); await run(0.6)', a4: 'go(6); at(4.4,0,14,Math.PI,0); await run(0.6)', a5: 'go(6); at(4.4,3,24,0.1,0); await run(0.6)', a6: 'go(8); at(6.2,6,38,2.6,0); await run(0.6)', a7: 'go(8); at(0,6,47,Math.PI,0); await run(0.6)', a8: 'go(4); await run(0.6)', a9: 'go(5); at(0.6,7.65,-4.9,Math.PI,-0.12); await run(0.6)', a10: 'go(1); at(0,-12,-52,0.3,0.15); await run(0.6)', a11: 'go(1); at(0,-6,-67.8,Math.PI,-0.2); await run(0.6)', a12: 'go(6); at(-5,0,23,0,0); await run(0.6)',
  crew: 'go(3); G.sim.mission.hold=true; arm("ar","dot"); at(0,1.6,-34,Math.PI); foe("rifle",-1.1,1.6,-31); foe("heavy",0,1.6,-30.6); foe("breacher",1.2,1.6,-31); G.sim.foes.forEach((f)=>{f.hp=1e5;f.cool=99}); await run(0.25)',
  crew2: 'go(3); arm("ar","dot"); at(0,1.6,-34,Math.PI); foe("rusher",-1.1,1.6,-31); foe("captain",0,1.6,-30.6); foe("sniper",1.2,1.6,-31); await run(0.25)',
  perch: 'go(5); arm("sniper","scope"); at(0.6,7.65,-4.9,Math.PI,0.05); foe("sniper",-8,9,13); await run(0.9,{aim:true})',
  wall: 'go(3); at(-4.2,1.6,-28,Math.PI/2,0); await run(0.3)', floor: 'go(3); at(0,1.6,-31,Math.PI,-0.7); await run(0.3)', inside: 'go(6); at(3,0,19.9,0,0); await run(0.6)', inside2: 'go(6); at(0,3,24,0,0); await run(0.6)', wheel: 'go(7); at(8,9,15.3,1.2,0); await run(0.6)', bow: 'go(2); at(0,2.6,-88,Math.PI,0); await run(0.6)', side: 'go(3); at(-12.5,0,-20,Math.PI,0); await run(0.6)',
  leave: 'go(9); await run(0.5); G.sim.ev.push({e:"won"}); await run(6.2)',
};
const names = a.length ? a : Object.keys(S), lanes = Math.min(2, names.length); let bad = 0; const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => { bad++; console.log('pageerror', (e.stack ?? e.message).slice(0, 700)); }); p.on('console', (m) => { if (m.type() === 'error') { bad++; if (bad < 5) console.log('error', m.text().slice(0, 1600)); } });
  const t0 = Date.now(); await p.goto(`http://localhost:${port}/lastbird.html?x=1${q}`); await p.waitForFunction(() => window.__lb || /Couldn/.test(document.getElementById('lstep')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => console.log('never loaded')); if (!(await p.evaluate(() => !!window.__lb))) { console.log(await p.evaluate(() => document.getElementById('lstep').textContent)); bad++; return; } if (!lane) console.log('loaded in', Date.now() - t0, 'ms');
  await p.addStyleTag({ content: '#loading{display:none!important}' }); await p.evaluate(() => { const G = (window.G = __lb.play); G.halt = true; G.lock = () => {}; const inp = G.input.bind(G); let over = {}; G.input = (dt) => Object.assign(inp(dt), over); window.run = async (s, o = {}) => { over = o; for (let t = 0; t < s; t += 1 / 60) { G.frame(1 / 60); if (G.state === 'pause') G.resume(); await new Promise((r) => setTimeout(r)); } over = {}; }; window.go = (n) => { G.begin(n); G.wake = 0; }; window.at = (x, y, z, yaw, pitch = 0) => { Object.assign(G.sim.p, { x, y, z, vx: 0, vz: 0, hp: 100 }); G.yaw = yaw; G.pitch = pitch; G.sim.foes.length = 0; }; window.arm = (g, o) => { G.sim.p.guns = [{ id: g, optic: o, mag: 30, spare: 90 }]; G.sim.p.slot = 0; }; window.foe = (k, x, y, z) => { G.sim.foe(k, x, y, z, Math.atan2(-(G.sim.p.x - x), -(G.sim.p.z - z)), 'fight'); }; });
  for (let i = lane; i < names.length; i += lanes) { const n = names[i]; try { const r = await p.evaluate(`(async () => { ${S[n]}; const r = __lb.stage.r.info.render; return [r.calls, r.triangles, G.state, G.sim.foes.length]; })()`); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 86 }); console.log(n, r.join(' ')); } catch (e) { bad++; console.log(n, 'failed', e.message.slice(0, 500)); } }
}));
console.log(bad, 'errors'); await b.close(); process.exit(bad ? 1 : 0);
