// Kickplate's other two games with a friend in them: two browsers each. node tools/kickplate/online2.mjs OUT [scrap] [hold]
import http from 'node:http';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
import { handleRoom } from '../../feeds/rooms.js';
const [out, ...which] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { r.setHeader('access-control-allow-origin', '*'); r.setHeader('content-type', 'application/json'); r.end('{"ok":true}'); });
srv.on('upgrade', (q, s, h) => handleRoom(q, s, h, () => {}));
await new Promise((r) => srv.listen(5396, r));
const url = 'http://localhost:5194/kickplate.html?chromebook=1&relay=ws://localhost:5396/room/';
let fails = 0;
const until = async (p, f, x, ms = 15000) => { try { await p.waitForFunction(f, x ?? null, { timeout: ms }); return true; } catch { return false; } };
async function pair(mode) {
  const ok = (c, t) => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', mode + ':', t); }, b = [];
  const page = async (name) => {
    const w = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--disable-features=WebRtcHideLocalIpsWithMdns', '--mute-audio'] });
    b.push(w);
    const p = await (await w.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    p.on('pageerror', (e) => { fails++; console.log(mode, name, 'pageerror', (e.stack ?? e.message).slice(0, 400)); });
    await p.addInitScript((m) => localStorage.setItem('kickplate.picks', JSON.stringify({ mode: m, size: 4 })), name === 'host' ? mode : 'siege');
    await p.goto(url); await p.waitForFunction(() => window.__kp, null, { timeout: 80000 }); await p.waitForTimeout(500);
    return p;
  };
  const [A, B] = await Promise.all([page('host'), page('guest')]);
  await A.click('#open'); await until(A, () => document.querySelector('.room')?.textContent.startsWith('Room')); await A.waitForTimeout(1500);
  await A.evaluate(() => __kp.play.match.skip()); await until(A, (m) => __kp.play.match.phase === (m === 'hold' ? 'prep' : 'live'), mode);
  if (mode === 'hold') await A.evaluate(() => { const m = __kp.play.match; m.skip(); });
  await until(A, () => __kp.play.match.phase === 'live');
  // nobody is hurt but by this test, and there is one power-up lying about
  await A.evaluate(() => { const m = __kp.play.match; m.minds.clear(); if (m.mode === 'scrap') m.pickT = 999; const n = m.nav.nodes.find((q) => q.y < 0.1 && !q.low); m.picks.push({ n: 500, kind: 'rage', p: { x: n.x, y: n.y, z: n.z } }); m.emit({ t: 'boost', n: 500, kind: 'rage', p: { x: n.x, y: n.y, z: n.z }, id: -1 }); });
  await B.fill('#code', await A.evaluate(() => __kp.play.host.net.code)); await B.press('#code', 'Enter');
  ok(await until(B, (m) => __kp.play.guest && __kp.play.match?.mode === m, mode, 25000), 'the friend is in, in the same game as the host');
  await B.evaluate(() => __kp.play.pause(false));
  const id = await B.evaluate(() => __kp.play.me.id);
  ok(await until(B, () => __kp.play.match.picks.some((q) => q.n === 500)), 'and sees the power-up that was there already');
  await B.evaluate(() => { const P = __kp.play, q = P.match.picks.find((e) => e.n === 500); Object.assign(P.me.b, { ...q.p, vx: 0, vy: 0, vz: 0 }); });
  ok(await until(B, () => __kp.play.me.rage > 5) && await A.evaluate((i) => __kp.play.match.actors[i].rage > 5, id), 'walks into it, and has it on both machines');
  await B.waitForTimeout(300); await B.screenshot({ path: `${out}/${mode}_1.png` });
  if (mode === 'scrap') {
    const s0 = await B.evaluate(() => [...__kp.play.match.score]);
    await A.evaluate((i) => { const m = __kp.play.match, a = m.actors[i]; m.hurt(a, m.actors.find((q) => q.team !== a.team && q.alive), 900, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); }, id);
    ok(await until(B, () => !__kp.play.me.alive), 'shot, they are out');
    await B.waitForTimeout(500); await B.screenshot({ path: `${out}/${mode}_2.png` });
    ok(await until(B, () => __kp.play.me.alive && __kp.play.dead === 0, null, 8000), 'and straight back in');
    ok(await until(B, (s) => __kp.play.match.score[0] + __kp.play.match.score[1] > s[0] + s[1], s0), 'the score is the same for both');
    const [ha, gb] = [await A.evaluate((i) => __kp.play.match.actors[i].b.x, id), await B.evaluate(() => __kp.play.me.b.x)];
    await B.waitForTimeout(500);
    ok(Math.abs(ha - gb) < 0.5, `they are where the host put them (${Math.abs(ha - gb).toFixed(2)} m)`);
    await A.evaluate((i) => { const m = __kp.play.match; for (const a of m.actors) if (a.team !== m.actors[i].team) a.deaths = 30; m.count(); }, id);
    ok(await until(B, () => __kp.play.match.phase === 'over' && !document.querySelector('.menu').hidden), 'and it ends for both');
  } else {
    ok(await B.evaluate(() => __kp.play.me.team === 0 && !document.querySelector('.menu #swap')), 'on the side that holds');
    await A.evaluate(() => { const m = __kp.play.match; for (const a of m.actors) if (a.team === 1) a.alive = false; m.left = 1; const a = m.actors.find((q) => q.team === 1); m.spawn(a); m.hurt(a, __kp.play.me, 9000, 'chest', { x: 1, y: 0, z: 0 }, 'carbine'); });
    ok(await until(B, () => __kp.play.match.phase === 'after'), 'the last of them stopped, the wave is over for both');
    ok(await until(B, () => __kp.play.match.wave === 2 && __kp.play.match.phase === 'prep' && __kp.play.me.alive && /Wave 2/.test(document.querySelector('.score').textContent)), 'and the second is on its way');
    await A.evaluate(() => { const m = __kp.play.match; m.wave = 3; m.phase = 'live'; m.minds.clear(); const a = m.actors.find((q) => q.team === 1); a.boss = true; a.who = 'holt'; m.spawn(a); });
    ok(await until(B, () => __kp.play.match.actors.some((a) => a.boss && a.alive && a.hp > 300)), 'a giant is a giant on both');
    await B.waitForTimeout(400); await B.screenshot({ path: `${out}/${mode}_2.png` });
  }
  await Promise.all(b.map((w) => w.close()));
}
await Promise.all((which.length ? which : ['scrap', 'hold']).map((m) => pair(m).catch((e) => { fails++; console.log(m, 'stopped:', e.message.slice(0, 400)); })));
console.log(`${fails} failed`);
process.exit(fails ? 1 : 0);
