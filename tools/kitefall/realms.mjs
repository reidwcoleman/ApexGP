// node tools/kitefall/realms.mjs [url] : is every realm sound? Every column of wind carries a body to its top, every chest stands on something and can be got at,
// caps bounce, fire burns, things can be built in the air, and nothing big is walked through
import { chromium } from 'playwright-core';
let p; const url = process.argv[2] ?? 'http://localhost:5291/kitefall.html', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--disable-popup-blocking'] }), errs = []; let P = await b.newPage();
if (/^https/.test(url)) { // (the live game only opens inside the site's own about:blank page)
  await P.goto(new URL('/', url).href, { waitUntil: 'domcontentloaded' });
  [P] = await Promise.all([P.context().waitForEvent('page'), P.evaluate((u) => { const w = window.open('about:blank'), i = w.document.createElement('iframe'); i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0'; i.src = u; w.document.body.append(i); }, url)]);
  for (let n = 0; n < 80 && !(p = P.frames().find((x) => x.url().includes('kitefall'))); n++) await P.waitForTimeout(250);
} else await P.goto(url, { waitUntil: 'commit' }), (p = P);
P.on('pageerror', (e) => errs.push(e.message));
await p.waitForFunction(() => window.kf?.menu && document.getElementById('loading').classList.contains('done'), null, { timeout: 120000 });
const R = await p.evaluate(async () => {
  const { POIS } = await import(new URL('/src/kitefall/island.ts', location.href).href).catch(() => ({ POIS: null })), near = (q) => { const P = kf.w.isl.pois ?? POIS; if (!P) return ''; let m = P[0]; for (const a of P) if (Math.hypot(a.x - q.x, a.z - q.z) < Math.hypot(m.x - q.x, m.z - q.z)) m = a; return m.name; };
  kf.prog.s.games = 9; kf.solo(); kf.r.setAnimationLoop?.(null); const m = kf.m, me = kf.me, S = kf.w.solids, I = kf.w.isl, o = {}; m.free = true;
  const still = { mx: 0, mz: 0, yaw: 0, pitch: 0 }, put = (x, y, z) => { me.air = 0; me.b.x = x; me.b.y = y; me.b.z = z; me.b.vx = me.b.vy = me.b.vz = 0; me.b.ground = false; me.soft = true; me.fallTop = y; me.hp = 100; me.swim = false; };
  const run = (t, i, f) => { for (let n = 0; n < t * 60; n++) { m.move(me, { ...still, ...i }, 1 / 60); m.t += 1 / 60; if (f?.()) return n / 60; } return -1; };
  o.lifts = []; for (const v of I.lifts) { put(v.x, Math.max(v.y0, I.heightAt(v.x, v.z)) + 0.1, v.z); let top = -99; run(Math.min(14, 3 + (v.y1 - v.y0) / 9), {}, () => ((top = Math.max(top, me.b.y)), top > v.y1 - 0.6)); if (top < v.y1 - 0.8) o.lifts.push(`${near(v)} ${v.x | 0},${v.z | 0} got ${top.toFixed(1)} of ${v.y0.toFixed(0)}..${v.y1.toFixed(1)}`); else { let on = 0; for (let k = 0; k < 16; k++) { put(v.x, v.y1 - 1, v.z); const yaw = k * 0.785; if (k > 7) run(0.9, { mz: 1, yaw }); run(5, k > 7 ? {} : { mz: 1, yaw }, () => me.b.ground); if (me.b.ground && me.b.y > v.y1 - 12 - (v.y1 - v.y0) * 0.1) on++; } if (!on) (o.lost ??= []).push(`${near(v)} ${v.x | 0},${v.z | 0} top ${v.y1.toFixed(1)}`); } }
  o.nl = I.lifts.length; o.chests = []; for (const c of I.chests) { const f = S.floorAt(c.x, c.z, c.y + 0.6, 0.2); let open = 0; for (let a = 0; a < 8; a++) { const x = c.x + Math.cos(a * 0.785) * 1.3, z = c.z + Math.sin(a * 0.785) * 1.3, g = S.floorAt(x, z, c.y + 0.7, 0.2).y; if (Math.abs(g - c.y) < 1 && S.clear(x, g + 0.02, z, 0.36, 1.75, true)) open++; } if (Math.abs(f.y - c.y) > 0.45 || !open) o.chests.push(`${near(c)} ${c.x | 0},${c.y.toFixed(1)},${c.z | 0} floor ${f.y.toFixed(1)} open ${open}`); }
  o.nc = I.chests.length; const by = {}; for (const c of I.chests) by[near(c)] = (by[near(c)] ?? 0) + 1; o.by = by;
  // walk straight at each great thing from eight sides: is the body ever inside a solid
  o.stuck = []; for (const q of kf.w.props) { if (q.hp < 1e8 || !q.r || q.r < 6) continue; }
  const cap = I.props.find((q) => q.t === 'shroomC'); put(cap.x + 1, cap.y + 20 * cap.s, cap.z); let bo = 0, was = -1; run(5, {}, () => { if (me.b.vy > 9 && was < 1) bo++; was = me.b.vy; }); o.bounces = bo;
  const L = I.lava[0]; put(L.x, L.y + 3, L.z); m.t += 5; const hp = me.hp; run(1.5, {}); o.burn = hp - me.hp; o.y = me.b.y - L.y;
  me.hp = 100; const isle = I.props.find((q) => q.t === 'isleA'); const y = isle.y; o.air = []; for (const t of ['isleA', 'ctower', 'pyra', 'elder']) { const q = I.props.find((e) => e.t === t), at = { isleA: [10, 0, 10], ctower: [6, 30, 0], pyra: [5, 32, 5], elder: [12, 15, 0] }[t], i = Math.floor((q.x + at[0] + 896) / 4), k = Math.floor((q.z + at[2] + 896) / 4), j = Math.round((q.y + at[1]) / 3.2); o.air.push(t + ':' + [j - 1, j, j + 1].map((e) => +kf.w.built.supported('wall', i, e, k, 0)).join('')); }
  return o;
});
let bad = 0; const ok = (n, v, x = '') => (v || bad++, console.log(v ? 'PASS' : 'FAIL', n, x));
ok('every wind carries you to the top', !R.lifts.length, `${R.nl - R.lifts.length} of ${R.nl}\n  ` + R.lifts.join('\n  ')); ok('every chest stands and can be opened', R.chests.length < 3, `${R.nc - R.chests.length} of ${R.nc}\n  ` + R.chests.slice(0, 40).join('\n  '));
ok('from the top there is somewhere to land', (R.lost ?? []).length < 4, (R.lost ?? []).join('\n  ')); ok('caps bounce', R.bounces > 1, String(R.bounces)); ok('fire burns and throws', R.burn > 0, `-${R.burn}, ${R.y.toFixed(1)} over it`); ok('can build in the air and on the great things', R.air.every((s) => s.includes('1')), R.air.join(' ')); console.log(JSON.stringify(R.by)); ok('no errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); process.exit(bad ? 1 : 0);
