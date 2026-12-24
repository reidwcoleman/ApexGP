// node tools/kitefall/weapons.mjs [url] [--table]: fires every weapon at a still target at set distances, plain and Fabled, and checks what comes out:
// better rarities are really better, the shotgun does its job up close whatever your feet are doing, each kind of gun has its range
import { chromium } from 'playwright-core';
const url = process.argv.find((a) => /^http/.test(a)) ?? 'http://localhost:5291/kitefall.html', table = process.argv.includes('--table');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-popup-blocking'] }); let P = await b.newPage({ viewport: { width: 1000, height: 600 } }), p = P;
let bad = 0; const errs = [], ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x));
// (on the live site the first page is the site's own front page: what it says is noted, and only the game's page is held to account)
const home = [], hear = (pg, to) => pg.on('pageerror', (e) => to.push(e.message + ' | ' + String(e.stack ?? '').split('\n').slice(0, 5).join(' | ')));
hear(P, /^https/.test(url) ? home : errs);
if (/^https/.test(url)) {
  await P.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  [P] = await Promise.all([P.context().waitForEvent('page'), P.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.allow = 'fullscreen; pointer-lock; clipboard-write'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
  hear(P, errs);
  for (let n = 0; n < 80 && !(p = P.frames().find((x) => x.url().includes('kitefall'))); n++) await P.waitForTimeout(250);
} else await P.goto(url);
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
const R = await p.evaluate(async () => {
  const { WEAPONS, TIERS, ITEMS, statsOf } = kf.arms;
  kf.hour = 0; kf.prog.s.games = 9; kf.solo(); kf.hold = kf.noDraw = true; kf.m.free = true; kf.m.think = (a) => ({ mx: 0, mz: 0, yaw: a.yaw, pitch: 0 });
  const m = kf.m, a = kf.me, I = kf.w.isl, v = m.byId.get(100); let c = null;
  // a long, level, empty lane
  for (let n = 0; n < 400000 && !c; n++) { const x = (Math.random() - 0.5) * 900, z = (Math.random() - 0.5) * 900, h = I.heightAt(x, z); let ok = h > 5; for (let d = -4; d <= 124 && ok; d += 4) if (Math.abs(I.heightAt(x, z + d) - h) > 0.5 || !I.cellFree(x, z + d, 1) || I.waterAt(x, z + d) > -90) ok = false; if (ok) c = [x, h, z]; }
  if (!c) return { err: 'no lane' };
  for (const q of kf.w.props) if (!q.dead && Math.abs(q.x - c[0]) < 14 && q.z > c[2] - 12 && q.z < c[2] + 134) m.apply({ t: 'hitW', id: q.id, d: 1e7, by: 1 });
  for (const o of m.actors) if (o !== a && o !== v) (o.b.y = -80), (o.air = 0);
  a.air = v.air = 0;
  const shots = (id, tier, dist, opt = {}) => {
    const W = WEAPONS[id], n = opt.n ?? (W.pellets > 1 ? 24 : 40); let tot = 0, hits = 0, heads = 0;
    a.slots[0] = { id, tier, mag: 99, n: 1 }; a.cur = 1; a.held = id; a.aim = !!opt.aim; a.crouch = false; a.bloom = 0;
    a.reload = 0; Object.assign(a.b, { x: c[0], y: c[1], z: c[2], vx: opt.run ? 6.3 : 0, vy: 0, vz: 0, ground: !opt.air }); a.yaw = 0; a.pitch = 0; a.eye = c[1] + 1.58;
    Object.assign(v.b, { x: c[0], y: I.heightAt(c[0], c[2] + dist), z: c[2] + dist, vx: 0, vy: 0, vz: 0, ground: true }); v.crouch = false; v.down = 0; v.alive = true;
    const ty = v.b.y + (opt.head ? 1.72 : 1.05), dy = ty - a.eye, l = Math.hypot(dist, dy), dir = [0, dy / l, dist / l], on = m.on; let got = 0, hd = false;
    m.on = (e) => { if (e.t === 'vital' && e.id === v.id && e.d > 0) (got += e.d), (hd ||= e.head); on.call(m, e); };
    for (let k = 0; k < n; k++) { v.hp = 1e6; v.sh = 0; a.hp = 1e6; a.slots[0] = { id, tier, mag: 99, n: 1 }; a.cur = 1; got = 0; hd = false; a.bloom = opt.spray ? Math.min(6, k) : 0; try { m.shoot(a, 0, [c[0], a.eye, c[2]], dir); } catch (e) { throw new Error(`${id} t${tier} d${dist} k${k} cur ${a.cur} slot ${JSON.stringify(a.slots[0])} :: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); } if (W.speed) for (let t = 0; t < 200 && m.shells.length; t++) m.update(1 / 120); tot += got; if (got) hits++; if (hd) heads++; }
    m.on = on; m.shells.length = 0;
    return { avg: tot / n, hit: hits / n, head: heads / n };
  };
  const out = { guns: {}, tiers: TIERS.map((t) => t.name), items: Object.fromEntries(Object.values(ITEMS).map((q) => [q.id, [q.name, q.use, q.stack, q.hp ?? 0, q.hpMax ?? 0, q.sh ?? 0, q.shMax ?? 0]])) };
  for (const W of Object.values(WEAPONS)) {
    const lo = W.tiers[0], hi = W.tiers[1], st = (t) => statsOf(W.id, t);
    out.guns[W.id] = { name: W.name, kind: W.kind, lo, hi, a: st(lo), z: st(hi), at: Object.fromEntries([3, 6, 10, 15, 25, 50, 100].map((d) => [d, [shots(W.id, lo, d, { aim: d >= 25 }).avg, shots(W.id, hi, d, { aim: d >= 25 }).avg]])), head: shots(W.id, lo, 10, { head: true, aim: true }).avg };
  }
  const S = 'broadside';
  out.pump = { still3: shots(S, 0, 3), still6: shots(S, 0, 6), run6: shots(S, 0, 6, { run: true }), air6: shots(S, 0, 6, { air: true, run: true }), still10: shots(S, 0, 10), ads10: shots(S, 0, 10, { aim: true }), still15: shots(S, 0, 15), still25: shots(S, 0, 25), head4: shots(S, 0, 4, { head: true }), top3: shots(S, 4, 3), topHead: shots(S, 4, 4, { head: true }) };
  return out;
});
if (R.err) { console.log('FAIL', R.err); process.exit(1); }
const f = (v) => v.toFixed(0);
if (table) {
  for (const [id, g] of Object.entries(R.guns)) console.log(`${g.name.padEnd(18)} ${g.kind.padEnd(8)} ${R.tiers[g.lo]}→${R.tiers[g.hi]}  dmg ${f(g.a.dmg)}→${f(g.z.dmg)}  reload ${g.a.reload.toFixed(2)}→${g.z.reload.toFixed(2)}  | hit for at ` + Object.entries(g.at).map(([d, v]) => `${d}m ${f(v[0])}/${f(v[1])}`).join('  ') + `  | head ${f(g.head)}`);
  console.log('pump', Object.entries(R.pump).map(([k, v]) => `${k} ${f(v.avg)}`).join('  '));
  console.log(Object.values(R.items).map((q) => q.join(' ')).join(' | '));
}
const P2 = R.pump;
ok('shotgun, 3 m: most of a plain health bar in one', P2.still3.avg >= 80, f(P2.still3.avg));
ok('shotgun, 6 m: still a heavy hit', P2.still6.avg >= 80, f(P2.still6.avg));
const SW = R.guns.sweeper, FL = R.items.flagon;
ok('a second, quicker shotgun for those who miss', SW && SW.a.dmg < R.guns.broadside.a.dmg && SW.a.rate > R.guns.broadside.a.rate && SW.at[3][0] > 55, SW ? `${f(SW.at[3][0])} a shot, ${SW.a.rate} a second` : 'missing');
ok('healing: a wrap, a broth, a dram, a tonic and a flagon, each worth what it costs in time', R.items.wraps[3] === 15 && R.items.broth[3] === 100 && R.items.dram[5] === 25 && R.items.tonic[5] === 50 && FL && FL[3] === 100 && FL[5] === 100 && FL[1] > R.items.broth[1], JSON.stringify(FL));
ok('shotgun: running or jumping costs it almost nothing', P2.run6.avg >= P2.still6.avg * 0.9 && P2.air6.avg >= P2.still6.avg * 0.9, `still ${f(P2.still6.avg)}, running ${f(P2.run6.avg)}, in the air ${f(P2.air6.avg)}`);
ok('shotgun, 10 m: aiming tightens it', P2.ads10.avg > P2.still10.avg && P2.still10.avg >= 35, `${f(P2.still10.avg)} from the hip, ${f(P2.ads10.avg)} aimed`);
ok('shotgun fades with distance and is no rifle', P2.still15.avg < P2.still10.avg && P2.still25.avg < 25, `15 m ${f(P2.still15.avg)}, 25 m ${f(P2.still25.avg)}`);
ok('shotgun to the head up close is worth it', P2.head4.avg >= P2.still3.avg * 1.3, f(P2.head4.avg));
let worse = [];
for (const [id, g] of Object.entries(R.guns)) { if (g.hi === g.lo) continue; const n = g.hi - g.lo; if (!(g.z.dmg >= g.a.dmg * (1 + 0.04 * n)) || !(g.z.reload <= g.a.reload * (1 - 0.03 * n))) worse.push(`${g.name}: ${f(g.a.dmg)}→${f(g.z.dmg)}, reload ${g.a.reload.toFixed(2)}→${g.z.reload.toFixed(2)}`); const d = g.kind === 'shotgun' ? 3 : id === 'longsight' ? 100 : id === 'gannet' ? 50 : 10; if (!(g.at[d][1] >= g.at[d][0] * (1 + 0.04 * n))) worse.push(`${g.name} at ${d} m: ${f(g.at[d][0])} → ${f(g.at[d][1])}`); }
ok('every weapon: the best rarity hits harder and reloads faster than the worst', !worse.length, worse.join('; '));
const G = R.guns;
ok('rifles keep their punch at 50 m; the repeater and the shotgun do not', G.kestrel.at[50][0] > G.kestrel.at[10][0] * 0.75 && G.petrel.at[50][0] < G.petrel.at[10][0] * 0.8 && G.broadside.at[50][0] < 5, `rifle ${f(G.kestrel.at[10][0])}→${f(G.kestrel.at[50][0])}, repeater ${f(G.petrel.at[10][0])}→${f(G.petrel.at[50][0])}`);
ok('the long gun: one to the head ends it, one to the body does not', G.longsight.head >= 200 && G.longsight.at[100][0] >= 95 && G.longsight.at[100][0] < 200, `body ${f(G.longsight.at[100][0])}, head ${f(G.longsight.head)}`);
if (home.length) console.log("  (the site's front page, not the game, said: " + home.slice(0, 2).join(' ; ').slice(0, 160) + ')');
// the button held down: every gun with more than one round in it goes on firing at an even beat till it's empty, reloads by itself, and goes on
{
  const r = await p.evaluate(async () => {
    const { WEAPONS } = await import('/src/kitefall/arms.ts'), a = kf.me, m = kf.m, out = [], ap = m.apply.bind(m); let shots = [];
    m.apply = (e) => { if ((e.t === 'shot' || e.t === 'shell') && e.by === a.id) shots.push(m.t); return ap(e); };
    a.alive = true; a.air = 0;
    for (const W of Object.values(WEAPONS)) {
      if (W.mag < 2) continue;
      a.hp = 100; a.reload = 0; a.cool = 0; a.slots[0] = { id: W.id, tier: W.tiers[0], mag: W.mag, n: 1 }; a.cur = 1; a.ammo[W.ammo] = 400; kf.virtual.clear(); for (let i = 0; i < 40; i++) kf.frame(1 / 60);
      shots = []; kf.virtual.add('Fire'); let n = 0; while (shots.length < W.mag + 2 && n++ < 60 * 40) { a.hp = 100; kf.look(kf.yaw, 0.5); kf.frame(1 / 60); } kf.virtual.clear();
      const g = shots.slice(1, W.mag).map((t, i) => t - shots[i]), even = Math.max(...g) - Math.min(...g), beat = g.reduce((x, y) => x + y, 0) / g.length;
      if (shots.length < W.mag + 2 || even > 0.06 || Math.abs(beat - 1 / W.rate) > 0.03 + 0.15 / W.rate) out.push(`${W.id}: ${shots.length} shots, beat ${beat.toFixed(3)} wanted ${(1 / W.rate).toFixed(3)}, uneven by ${even.toFixed(3)}`);
    }
    m.apply = ap; return out;
  });
  ok('held down, every gun fires evenly till it is empty, reloads, and goes on', !r.length, r.join(' | '));
}
ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); process.exit(bad ? 1 : 0);
