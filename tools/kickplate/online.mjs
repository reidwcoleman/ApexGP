// Kickplate with a friend: two browsers, one match. node tools/kickplate/online.mjs OUT [relay]
//   relay: both go through a room server of our own on this machine (as Chromebooks on strict networks do)
import http from 'node:http';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
import { handleRoom } from '../../feeds/rooms.js';
const [out, mode = ''] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { r.setHeader('access-control-allow-origin', '*'); r.setHeader('content-type', 'application/json'); r.end('{"ok":true}'); });
srv.on('upgrade', (q, s, h) => handleRoom(q, s, h, () => {}));
await new Promise((r) => srv.listen(5398, r));
const url = `http://localhost:5194/kickplate.html?chromebook=1&relay=ws://localhost:5398/room/${mode === 'relay' ? '&link=relay' : ''}`;
let bad = 0, fails = 0;
const ok = (c, t) => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', t); };
const page = async (name) => {
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  p.on('pageerror', (e) => { bad++; console.log(name, 'pageerror', (e.stack ?? e.message).slice(0, 400)); });
  p.on('console', (m) => m.type() === 'error' && (bad++, console.log(name, 'error', m.text().slice(0, 300))));
  p.shut = () => b.close();
  return p;
};
const until = async (p, f, ms = 30000) => { try { await p.waitForFunction(f, null, { timeout: ms }); return true; } catch { return false; } };
const go = async (p, u) => { await p.goto(u); await p.waitForFunction(() => window.__kp, null, { timeout: 120000 }); await p.waitForTimeout(700); };
const A = await page('host'), B = await page('guest');
// the host is in the lodge, the friend's page has the auction house up: joining takes them there
await Promise.all([go(A, url + '&map=lodge'), go(B, url + '&map=tannery')]);
await A.click('#open');
await until(A, () => __kp.play.host?.net.peer.open || document.querySelector('.room')?.textContent.startsWith('Room'));
await A.waitForTimeout(2500);
const code = await A.evaluate(() => __kp.play.host.net.code);
// half way through a round, with a hole in a wall and a door boarded before the friend is there
await A.evaluate(() => { const P = __kp.play, m = P.match; m.clock = 0.01; });
await until(A, () => __kp.play.match.phase === 'prep');
await A.evaluate(() => { const m = __kp.play.match; window.held = true; window.hold = () => { if (!window.held) return; for (const q of m.actors) if (q.alive) q.hp = 100; m.clock = Math.max(m.clock, 60); }; m.clock = 0.01; });
await until(A, () => __kp.play.match.phase === 'live');
await A.evaluate(() => { const P = __kp.play, m = P.match; m.minds.clear(); setInterval(hold, 100); const w = m.s.b.panels.all.find((q) => q.kind === 'soft' && q.ax === 0 && q.v0 < 0.1); m.blow(w, w.u0 + 1.5, 1.1, 0.8, 7); const o = m.s.boards[2]; o.up = 127; o.hp = Array(7).fill(1); m.emit({ t: 'boards', i: 2, up: 127, by: 1 }); });
const t = Date.now();
await B.fill('#code', code); await B.press('#code', 'Enter');
ok(await until(B, () => !!__kp.play.guest && !!__kp.play.match), `the friend is in, in the middle of a round (${((Date.now() - t) / 1000).toFixed(1)} s, ${await B.evaluate(() => __kp.play.guest?.net.ctl?.via)})`);
const same = async () => { const f = () => __kp.play.match.s.b.panels.all.reduce((a, p) => { for (const g of [p.low, p.high, ...p.studs.map((s) => s.cells)]) for (let i = 0; i < g.length; i++) a = (Math.imul(a, 31) + g[i]) | 0; return a; }, 7) + ' ' + __kp.play.match.s.boards.map((w) => w.up).join(); return (await A.evaluate(f)) === (await B.evaluate(f)); };
ok(await B.evaluate(() => __kp.stage.b.id === 'lodge'), 'and in the building the match is in, not the one they had up');
ok(await same(), 'the hole and the boards from before they came are there, cell for cell');
const id = await B.evaluate(() => __kp.play.me.id);
ok(await A.evaluate((id) => !__kp.play.match.actors[id].bot && __kp.play.match.actors[id].team === __kp.play.me.team, id), 'they are on their friend\'s side, in a bot\'s place');
await B.evaluate(() => { __kp.play.pause(false); });
// walk
const p0 = await A.evaluate((id) => ({ ...__kp.play.match.actors[id].b }), id);
await B.evaluate(() => { const P = __kp.play; P.ctl.force('KeyW', true); }); await B.waitForTimeout(1500); await B.evaluate(() => __kp.play.ctl.force('KeyW', false)); await B.waitForTimeout(700);
const [ha, gb] = [await A.evaluate((id) => ({ ...__kp.play.match.actors[id].b }), id), await B.evaluate(() => ({ ...__kp.play.me.b }))];
ok(Math.hypot(ha.x - p0.x, ha.z - p0.z) > 1 && Math.hypot(ha.x - gb.x, ha.z - gb.z) < 0.15, `the host sees them walk (${Math.hypot(ha.x - p0.x, ha.z - p0.z).toFixed(1)} m, ${(100 * Math.hypot(ha.x - gb.x, ha.z - gb.z)).toFixed(0)} cm apart at rest)`);
// shoot somebody walking across
await A.evaluate((id) => { const m = __kp.play.match, me = m.actors[id], foe = (window.foe = m.actors.find((q) => q.team !== me.team)); window.hits = 0; me.guns[0] = 'carbine'; m.emit({ t: 'who', id, name: me.name, bot: false, who: me.who, guns: ['carbine', 'pistol'] }); const e = m.emit; m.emit = (q) => { if (q.t === 'hurt' && q.by === id) window.hits++; e(q); }; for (const q of m.actors) if (q !== foe && q !== me) Object.assign(q.b, { x: 30, z: 24 }); let k = 0; window.mv = setInterval(() => { k += 0.03; Object.assign(foe.b, { x: 10.5 + Math.sin(k) * 2.2, y: 0, z: -8, vx: Math.cos(k) * 2.2, vz: 0, h: 1.78 }); }, 30); return foe.id; }, id);
await B.evaluate(() => { const P = __kp.play; Object.assign(P.me.b, { x: 10.5, y: 0, z: -15, vx: 0, vz: 0 }); P.ctl.force('aim', true); P.me.held = 0; P.me.ammo[0] = { mag: 31, spare: 90 }; window.aimer = setInterval(() => { const m = P.match, f = m.actors.find((q) => q.team !== P.me.team && Math.abs(q.b.z + 8) < 0.5); if (!f) return; const e = m.eye(P.me); P.me.yaw = Math.atan2(-(f.b.x - e.x), -(f.b.z - e.z)) - P.me.kick.side; P.me.pitch = Math.atan2(f.b.y + 1.25 - e.y, Math.hypot(f.b.x - e.x, f.b.z - e.z)) - P.me.kick.up; }, 8); });
await B.waitForTimeout(900);
await B.screenshot({ path: `${out}/guest_aim.png` });
const mag0 = await B.evaluate(() => { __kp.play.ctl.force('fire', true); return __kp.play.me.ammo[0].mag; }); await B.waitForTimeout(1600); await B.evaluate(() => { __kp.play.ctl.clear(); clearInterval(aimer); }); await B.waitForTimeout(600);
const shots = mag0 - (await B.evaluate(() => __kp.play.me.ammo[0].mag)), hits = await A.evaluate(() => { clearInterval(mv); return hits; });
ok(shots > 6 && hits >= shots * 0.55, `aiming at a walking man, what they see is what they hit: ${hits} of ${shots}`);
// their tool: a charge on a wall, asked for and set by the host
const blown = await B.evaluate(async () => { const P = __kp.play, m = P.match; m.ask({ t: 'glass', id: m.s.b.openings.find((o) => o.window).id }); return P.me.who; });
await A.screenshot({ path: `${out}/host.png` });
ok(await until(A, () => [...__kp.stage.panes.values()].some((q) => !q.visible), 4000), 'a window they break is broken for the host');
await A.evaluate(() => { const m = __kp.play.match, w = m.s.b.panels.all.filter((q) => q.kind === 'soft' && q.ax === 2)[1]; for (let i = 0; i < 12; i++) m.blow(w, w.u0 + 0.5 + i * 0.13, w.v0 + 0.5 + (i % 5) * 0.3, 0.03 + (i % 4) * 0.15, 7); });
await B.waitForTimeout(900);
ok(await same(), 'and a dozen new holes come out the same on both');
// change sides, go, come back
await B.evaluate(() => __kp.play.guest.send({ t: 'swap' }));
ok(await until(B, `__kp.play.me.id !== ${id}`, 5000) && await A.evaluate((id) => __kp.play.match.actors[id].bot, id), 'they can change sides');
await B.evaluate(() => __kp.play.home());
ok(await until(A, () => __kp.play.match.actors.filter((q) => !q.bot).length === 1, 60000), 'gone, and a bot has their place');
await B.fill('#code', code); await B.press('#code', 'Enter');
ok(await until(B, () => !!__kp.play.guest && !!__kp.play.match), 'and back again');
// rounds go on for both
await A.evaluate(() => { const m = __kp.play.match; window.held = false; m.win(0, 'Test'); m.clock = 0.2; });
ok(await until(B, () => __kp.play.match.round === 2 && ['ready', 'prep'].includes(__kp.play.match.phase), 9000) && await same(), 'a new round, the building whole again, for both');
await B.waitForTimeout(500); await B.screenshot({ path: `${out}/guest_card.png` });
// public: seen in the list
await A.evaluate(() => { __kp.play.host.open = true; __kp.play.list(); });
await B.evaluate(() => __kp.play.home());
ok(await until(B, (c) => !!document.querySelector('[data-join]'), 9000), 'made public, it is in the list of open rooms');
await B.screenshot({ path: `${out}/menu.png` });
await A.evaluate(() => __kp.play.pause(true)); await A.screenshot({ path: `${out}/pause.png` });
await B.click('[data-join]'); await until(B, () => !!__kp.play.guest);
await A.shut();
ok(await until(B, () => !document.querySelector('.menu').hidden, 60000), 'the host has gone: told so, and back at the menu or looking for it');
console.log(`${fails} failed, ${bad} errors`);
await B.shut();
process.exit(fails ? 1 : 0);
