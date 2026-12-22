// Is everybody you could shoot (or be shot by) drawn? People are stood at 30 to 420 m with nothing between, looked at from the hip and through the long
// gun's glass, in a crowd. Then somebody shoots at you from each side: does the marker point at them?  node tools/kitefall/seen.mjs [url base]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:5291/kitefall.html', out = process.env.SHOTS, b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, x); };
for (const q of ['', '?lean']) {
  const p = await b.newPage({ viewport: { width: 1200, height: 675 } }), m = q ? 'lighter mode' : 'regular'; let errs = 0;
  p.on('pageerror', (e) => (errs++, console.log('ERR', e.message)));
  await p.goto(base + q, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done') && kf.cast.ready.length >= 24, null, { timeout: 120000 });
  const r = await p.evaluate(() => {
    kf.hour = 0; kf.prog.s.games = 9; kf.hold = true; kf.solo(); for (let i = 0; i < 480; i++) kf.m.update(1 / 60);
    const m = kf.m, a = kf.me, S = kf.w.solids; a.air = 0; m.free = true; kf.strain = () => {}; kf.w.thrift = m.thrift = kf.lean ? 3 : 2; m.think = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0 }); m.update = () => {};
    const F = m.actors.filter((o) => o !== a && !o.npc).slice(0, 50); for (const o of m.actors) if (o !== a && !F.includes(o)) o.alive = false;
    // (as the ferry ride does: a body for everybody)
    for (const o of F) if (!kf.av.has(o.id)) kf.body(o);
    a.slots[0] = { id: 'longsight', tier: 4, mag: 1, n: 1 };
    window.drawn = (o) => { const v = kf.av.get(o.id); if (v?.root.visible) return true; for (const s of kf.crowds?.used ?? []) for (let i = 0; i < s.count; i++) if (Math.hypot(s.data[i * 20 + 12] - o.b.x, s.data[i * 20 + 14] - o.b.z) < 0.6) return true; return false; };
    const res = { hip: [0, 0], glass: [0, 0], missed: [], far: 0 };
    for (const [x, z] of [[300, 300], [40, 60], [-400, -200], [0, 520]]) {
      a.b.x = x; a.b.z = z; a.b.y = S.floorAt(x, z, 300).y; a.b.vx = a.b.vy = a.b.vz = 0; a.b.ground = true; const eye = a.b.y + 1.6, set = [];
      F.forEach((o, i) => { o.air = 0; o.ride = null; o.alive = false; for (let t = 0; t < 40; t++) { const an = Math.random() * 6.28, d = 30 + Math.random() * 390, X = x + Math.sin(an) * d, Z = z + Math.cos(an) * d; if (Math.abs(X) > 860 || Math.abs(Z) > 860) continue; const Y = S.floorAt(X, Z, 300).y, dx = X - x, dy = Y + 1.2 - eye, dz = Z - z, l = Math.hypot(dx, dy, dz); if (S.ray(x, eye, z, dx / l, dy / l, dz / l, l - 0.6)) continue; Object.assign(o.b, { x: X, y: Y, z: Z, vx: i % 3 ? 0 : 5, vy: 0, vz: 0, ground: true }); o.alive = true; o.hp = 100; o.at = m.t; set.push([o, l, Math.atan2(dx, dz), Math.asin(dy / l)]); break; } });
      for (const [k, cur] of [['hip', 0], ['glass', 1]]) {
        a.cur = cur; cur ? kf.virtual.add('Aim') : kf.virtual.clear();
        for (let i = 0; i < 40; i++) kf.frame(1 / 60);
        for (const [o, l, yaw, pitch] of set) { kf.look(yaw, pitch); for (let i = 0; i < 3; i++) { a.b.x = x; a.b.z = z; kf.look(yaw, pitch); kf.frame(1 / 60); } res[k][0]++; if (drawn(o)) res[k][1]++, (res.far = Math.max(res.far, l)); else res.missed.push(`${k} ${l.toFixed(0)} m`); }
        if (cur) window.last = set.filter((s) => s[1] > 150).sort((c, d) => c[1] - d[1])[0] ?? set[0];
      }
    }
    kf.look(last[2], last[3]); for (let i = 0; i < 30; i++) { kf.look(last[2], last[3]); kf.frame(1 / 60); }
    return { ...res, at: last[1] };
  });
  ok(`${m}: everybody in the open is drawn, from the hip`, r.hip[0] > 60 && r.hip[0] === r.hip[1], `${r.hip[1]} of ${r.hip[0]}, the furthest ${r.far.toFixed(0)} m ${r.missed.slice(0, 5)}`);
  ok(`${m}: and through the glass`, r.glass[0] > 60 && r.glass[0] === r.glass[1], `${r.glass[1]} of ${r.glass[0]}`);
  if (out) await p.screenshot({ path: `${out}/seen${q ? '-lean' : ''}.png` }), console.log(`   (pictured at ${r.at.toFixed(0)} m)`);
  // the marker: shot at from the four sides, by the match's own hand, facing each way
  const k = await p.evaluate(() => {
    kf.virtual.clear(); const m = kf.m, a = kf.me, f = m.actors.find((o) => o !== a && !o.npc), res = []; a.cur = 0; f.alive = true; f.mine = true;
    const point = () => { const d = kf.hud.dirs.find((o) => o.by === f.id); return d ? [+/rotate\((-?[\d.]+)rad/.exec(d.e.style.transform)[1], d.k] : null; };
    for (const [n, dx, dz] of [['ahead', 0, 30], ['right', -30, 0], ['behind', 0, -30], ['left', 30, 0]]) for (const kind of ['sh', 'hp', 'near']) {
      kf.hud.dirs.splice(0).forEach((o) => o.e.remove()); f.b.x = a.b.x + dx; f.b.z = a.b.z + dz; a.hp = 100; a.sh = kind === 'sh' ? 100 : 0; kf.look(0, 0);
      if (kind === 'near') m.apply({ t: 'shot', by: f.id, w: 'kestrel', x: f.b.x, y: a.eye, z: f.b.z, e: [a.b.x - dx + 1.5, a.eye, a.b.z - dz + 1.5, 0] }); else m.apply({ t: 'hurt', id: a.id, d: 20, by: f.id, w: 'kestrel' });
      kf.look(0, 0); kf.frame(1 / 60); const g = point(), want = { ahead: 0, right: 1.571, behind: 3.142, left: -1.571 }[n];
      const off = g ? Math.abs(Math.atan2(Math.sin(g[0] - want), Math.cos(g[0] - want))) : 9;
      // and it stays on them as you turn
      kf.look(0.8, 0); kf.frame(1 / 60); const h = point(), off2 = h ? Math.abs(Math.atan2(Math.sin(h[0] - want - 0.8), Math.cos(h[0] - want - 0.8))) : 9;
      if (off > 0.12 || off2 > 0.12 || g[1] !== kind) res.push(`${n} ${kind}: ${JSON.stringify(g)} ${off.toFixed(2)} ${off2.toFixed(2)}`);
    }
    for (let i = 0; i < 200; i++) kf.frame(1 / 60);
    return { res, left: kf.hud.dirs.length };
  });
  ok(`${m}: the marker points at whoever shot, red, blue or only an outline, and keeps to them as you turn`, !k.res.length, k.res.slice(0, 4).join(' | '));
  ok(`${m}: and goes away`, k.left === 0);
  ok(`${m}: no errors`, !errs);
  await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
