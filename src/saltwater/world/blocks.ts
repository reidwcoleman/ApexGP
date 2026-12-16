import { overRoad, type CityMap, type PropPlacement, type Rect } from './map';
import type { Places } from './venues';
import type { Spot } from './crowd';
import { pickCar } from '../entities/cars';

/**
 * The middle of the blocks. Every block was a ring of buildings round an empty lawn: what is really in there is the
 * parking behind the shops, a basketball court, a shared pool, a vegetable garden, a small park with a path through it.
 * Each block's biggest open rectangle is found and given one of them, by what kind of neighbourhood it is.
 */

type Use = NonNullable<Rect['use']>;
const USES: Record<string, Use[]> = {
  downtown: ['parking', 'parking', 'garden', 'parking'],
  calle: ['parking', 'court', 'yard', 'garden', 'park', 'parking', 'yard'],
  island: ['pool', 'parking', 'court', 'pool', 'park'],
  deco: ['pool', 'parking', 'pool'],
  suburb: ['park', 'pool', 'court', 'garden', 'park', 'pitch'],
  grove: ['park', 'pool', 'court', 'yard', 'garden', 'parking', 'pitch'],
  estate: ['pool', 'park', 'pool', 'pitch'],
  key: ['pool', 'parking', 'park'],
};
const PAINTS = [0xe9e7e2, 0xe9e7e2, 0x8a8f96, 0x1b1c1f, 0x6b1f22, 0x1d2a3a, 0xc7b89a, 0x2f5d4a, 0x9aa3ad];

export function layBlocks(m: CityMap, P: Places, rng: (seed: number) => () => number, occ: { x0: number; z0: number; x1: number; z1: number }[], lite: boolean) {
  const r = rng(20261218), S = 2;
  const put = (type: string, x: number, z: number, rot = 0, o: Partial<PropPlacement> = {}) => void m.props.push({ type, x, z, rot, ...o });
  const spot = (x: number, z: number, h: number, clip: Spot['clip'], o: Partial<Spot> = {}) => void P.spots.push({ x, z, y: 0.02, h, clip, ...o } as Spot);
  const toward = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const last = new Map<string, Use>();

  const lay = (x0: number, z0: number, x1: number, z1: number, zone: string) => {
    let w = x1 - x0, d = z1 - z0;
    const list = USES[zone];
    let use = pick(list);
    for (let k = 0; k < 4 && use === last.get(zone); k++) use = pick(list);
    if (use === 'court' && Math.min(w, d) < 17) use = 'garden';
    if (use === 'pitch' && (Math.min(w, d) < 24 || Math.max(w, d) < 34)) use = 'park';
    last.set(zone, use);
    // no bigger than the thing needs to be, in the middle of the room there is
    const size: Record<Use, [number, number]> = { parking: [46, 34], court: [17, 30], pool: [26, 20], garden: [26, 22], park: [60, 60], yard: [30, 26], pitch: [26, 42] };
    const long = use !== 'park' && d >= w, [a, b] = size[use], mw = long ? Math.min(a, b) : Math.max(a, b), md = long ? Math.max(a, b) : Math.min(a, b);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    w = Math.min(w, mw), d = Math.min(d, md);
    (x0 = cx - w / 2), (x1 = cx + w / 2), (z0 = cz - d / 2), (z1 = cz + d / 2);
    for (let i = m.props.length - 1; i >= 0; i--) { const p = m.props[i]; if (p.x > x0 - 0.5 && p.x < x1 + 0.5 && p.z > z0 - 0.5 && p.z < z1 + 0.5 && !/signal|streetlight|ramp/.test(p.type)) m.props.splice(i, 1); }
    m.rects.push({ x0, z0, x1, z1, kind: use === 'park' ? 'green' : 'lot', use });
    /** along x if the thing is longer that way */
    const A = w > d, at = (u: number, v: number): [number, number] => (A ? [cx + u, cz + v] : [cx + v, cz + u]), L = Math.max(w, d), W = Math.min(w, d), turn = A ? Math.PI / 2 : 0;
    if (use === 'parking') {
      // two rows, nose to the edge, the way through between them
      for (const s of [-1, 1]) for (let u = -L / 2 + 2; u < L / 2 - 2; u += 2.8) {
        if (r() > 0.4) continue;
        const [x, z] = at(u + 1.4, s * (W / 2 - 2.9));
        const ty = pickCar(zone, r(), true);
        if (/bus|truck|tow|limo|medic|police|semi/.test(ty)) continue;
        m.parked.push({ type: ty, x, z, rot: (A ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2)) + (r() < 0.3 ? Math.PI : 0) + (r() - 0.5) * 0.06, paint: pick(PAINTS) });
      }
      const [bx, bz] = at(-L / 2 + 1.4, 0);
      put('dumpster', bx, bz, turn);
      if (r() < 0.7) put('bags', bx + 1.6, bz + 1.4, r() * 6);
      for (const q of [-1, 1]) { const [x, z] = at((q * L) / 4, 0); put('streetlight', x, z, turn); }
    } else if (use === 'court') {
      for (const s of [-1, 1]) { const [x, z] = at(s * (L / 2 - 1.4), 0); put('hoop', x, z, A ? -s * Math.PI / 2 : s > 0 ? Math.PI : 0); }
      const [gx, gz] = at(L / 2 - 4.5, 0);
      for (let i = 0; i < 7; i++) { const [x, z] = at(L / 2 - 3 - r() * 8, (r() - 0.5) * (W - 4)); spot(x, z, toward(x, z, gx, gz), pick(['cheer3', 'idle', 'cheer3', 'talk']), { who: i < 5 ? 'man' : undefined, hours: [9, 22] }); }
      for (let i = 0; i < 2; i++) { const [x, z] = at(-L / 4 + (i * L) / 3, W / 2 + 0.6); put('bench', x, z, A ? Math.PI : -Math.PI / 2); }
      fence('fence_link', x0 - 1.1, z0 - 1.1, x1 + 1.1, z1 + 1.1);
    } else if (use === 'pitch') {
      for (let i = 0; i < 9; i++) { const [x, z] = at((r() - 0.5) * (L - 6), (r() - 0.5) * (W - 5)); spot(x, z, r() * 6.28, pick(['idle', 'cheer3', 'jog', 'talk']), { hours: [9, 20] }); }
      fence('fence_link', x0 - 1.1, z0 - 1.1, x1 + 1.1, z1 + 1.1);
    } else if (use === 'pool') {
      for (const s of [-1, 1]) for (let u = -L / 2 + 2.4; u < L / 2 - 2; u += 2.5) {
        const [x, z] = at(u, s * (W / 2 - 1.5)), rot = A ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2;
        if (r() < 0.75) { put('lounger', x, z, rot); if (r() < 0.45) spot(x, z, rot, 'idle', { lie: true, y: 0.32, hours: [9, 18] }); }
        if (r() < 0.3) put(r() < 0.5 ? 'umbrella_a' : 'umbrella_b', ...at(u + 1.25, s * (W / 2 - 1.5)));
      }
      for (const u of [-1, 1]) for (const v of [-1, 1]) put(r() < 0.5 ? 'palm_coco2' : 'banana', ...at(u * (L / 2 - 0.8), v * (W / 2 + 0.9)), r() * 6.28, { scale: 0.8 + r() * 0.3 });
      for (let i = 0; i < 4; i++) { const [x, z] = at((r() - 0.5) * (L - 6), (r() < 0.5 ? -1 : 1) * (W / 2 - 3)); spot(x, z, toward(x, z, cx, cz), pick(['talk', 'idle', 'listen']), { hours: [9, 20] }); }
      fence(zone === 'estate' ? 'hedgerow' : 'fence_picket', x0 - 1.9, z0 - 1.9, x1 + 1.9, z1 + 1.9);
    } else if (use === 'garden') {
      // beds in rows, somebody at work in one of them
      for (let u = -L / 2 + 2.4; u < L / 2 - 2; u += 3.2) for (const s of [-1, 1]) {
        const [x, z] = at(u, s * W * 0.25);
        for (let k = -1; k <= 1; k += 0.4) put(pick(['dieffen', 'monstera', 'shrub', 'dieffen', 'shrub', 'banana']), ...((A ? [x, z + k * W * 0.13] : [x + k * W * 0.13, z]) as [number, number]), r() * 6.28, { scale: 0.34 + r() * 0.24 });
      }
      for (let i = 0; i < 3; i++) { const [x, z] = at(-L / 2 + 4 + 3.2 * Math.floor(r() * 5), (r() - 0.5) * W * 0.6); spot(x, z, r() * 6.28, pick(['crouch', 'work', 'talk']), { hours: [7, 18] }); }
      put('bench', ...at(L / 2 - 1.2, 0), A ? -Math.PI / 2 : Math.PI);
      fence('fence_picket', x0 - 0.6, z0 - 0.6, x1 + 0.6, z1 + 0.6);
    } else if (use === 'yard') {
      // the yard behind the shops: a truck with its hatch up, long tables, bulbs over them
      const [tx, tz] = at(-L / 2 + 3, 0), van = pick(['pizzatruck', 'icetruck', 'lumpia', 'fruitstall']);
      put(van, tx, tz, A ? Math.PI / 2 : 0);
      for (let i = 0; i < 4; i++) { const [x, z] = at(-L / 2 + 6 + i * 0.95, 0.6 + (r() - 0.5) * 0.5); spot(x, z, toward(x, z, tx, tz), i ? pick(['talk', 'idle', 'listen']) : 'idle', { hours: [10, 24] }); }
      for (let u = -L / 2 + 11; u < L / 2 - 2; u += 5) for (const s of [-1, 1]) {
        const [x, z] = at(u, s * W * 0.27);
        put('picnic', x, z, turn);
        const c = Math.cos(turn), n = Math.sin(turn);
        for (const [lx, lz] of [[-1.45, 0.5], [-0.8, -0.5], [0.8, 0.5], [1.45, -0.5]]) if (r() < 0.55) { const px = x + lx * c + lz * n, pz = z - lx * n + lz * c; spot(px, pz, toward(px, pz, x, z), 'sit', { hours: [10, 24] }); }
      }
      for (const v of [-0.4, 0, 0.4]) { const [ax, az] = at(-L / 2 + 7, v * W), [bx, bz] = at(L / 2 - 0.6, v * W); P.bulbs.push({ x0: ax, z0: az, x1: bx, z1: bz, h: 4.2 }); }
      if (r() < 0.5) P.music.push({ x: cx, z: cz, r: 26, hours: [12, 24], kind: 'latin' });
    } else {
      // the pocket park: shade, a path each way (city.ts draws them), somewhere to sit and something to climb on
      const R = Math.min(w, d) / 2;
      for (let i = 0, n = Math.round((w * d) / 130); i < n * 3 && n; i++) {
        const x = x0 + 2 + r() * (w - 4), z = z0 + 2 + r() * (d - 4);
        if (Math.abs(x - cx) < 3.2 || Math.abs(z - cz) < 3.2 || m.props.some((p) => Math.abs(p.x - x) < 5.5 && Math.abs(p.z - z) < 5.5)) continue;
        const k = r();
        put(lite ? (k < 0.5 ? 'seagrape' : 'palm_sabal') : k < 0.4 ? 'oak' : k < 0.58 ? 'flametree' : k < 0.75 ? 'seagrape' : k < 0.9 ? 'palm_sabal' : 'shrub', x, z, r() * 6.28, { scale: 0.75 + r() * 0.35 });
      }
      for (const s of [-1, 1]) { put('bench', cx + s * 2.7, cz + R * 0.5, s > 0 ? -Math.PI / 2 : Math.PI / 2); if (r() < 0.6) spot(cx + s * 2.7, cz + R * 0.5, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'sit', { y: 0.06, hours: [7, 21] }); }
      const px = cx + R * 0.55, pz = cz - R * 0.5;
      if (R > 11) {
        for (let i = m.props.length - 1; i >= 0; i--) if (Math.hypot(m.props[i].x - px, m.props[i].z - pz) < 5) m.props.splice(i, 1);
        put(r() < 0.6 ? 'playground' : 'fountain', px, pz, 0);
        for (let i = 0; i < 4; i++) { const a = r() * 6.28, x = px + Math.sin(a) * 4.6, z = pz + Math.cos(a) * 4.6; spot(x, z, toward(x, z, px, pz), pick(['talk', 'idle', 'listen', 'listen']), { hours: [8, 20] }); }
      }
      for (const s of [-1, 1]) spot(cx, cz + s * (d / 2 - 1), s > 0 ? Math.PI : 0, 'walk', { to: { x: cx, z: cz - s * (d / 2 - 1) }, pace: 1.2, hours: [7, 22] });
    }
  };
  const fence = (type: string, x0: number, z0: number, x1: number, z1: number) => {
    const step = type === 'hedgerow' ? 3 : 2.4;
    const ok = (x: number, z: number) => !occ.some((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) && !m.roads.some((rd) => overRoad(rd, x, z, rd.walk + 0.2));
    // (a way in, in the middle of two of the sides)
    for (const [z, gate] of [[z0, true], [z1, false]] as const) for (let x = x0 + step / 2; x < x1; x += step) if (!(gate && Math.abs(x - (x0 + x1) / 2) < 2) && ok(x, z)) put(type, x, z, 0);
    for (const [x, gate] of [[x0, false], [x1, true]] as const) for (let z = z0 + step / 2; z < z1; z += step) if (!(gate && Math.abs(z - (z0 + z1) / 2) < 2) && ok(x, z)) put(type, x, z, Math.PI / 2);
  };

  // ---- the blocks: what lies between the streets, and the biggest free rectangle in each
  const xs = [-640, -520, -400, -290, -180, -70, 40, 140, 410, 500, 600], zs: number[] = [];
  for (let z = -560; z <= 1456; z += 112) zs.push(z);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const X0 = xs[i], Z0 = zs[j], nx = Math.floor((xs[i + 1] - X0) / S), nz = Math.floor((zs[j + 1] - Z0) / S);
    const zone = m.zoneAt(X0 + nx, Z0 + nz);
    if (!USES[zone] || X0 === 140) continue;
    const full = new Uint8Array(nx * nz), mark = (x0: number, z0: number, x1: number, z1: number) => {
      for (let a = Math.max(0, Math.floor((x0 - X0) / S)); a <= Math.min(nx - 1, Math.floor((x1 - X0) / S)); a++) for (let b = Math.max(0, Math.floor((z0 - Z0) / S)); b <= Math.min(nz - 1, Math.floor((z1 - Z0) / S)); b++) full[a * nz + b] = 1;
    };
    const X1 = X0 + nx * S, Z1 = Z0 + nz * S;
    for (const o of occ) if (o.x1 > X0 && o.x0 < X1 && o.z1 > Z0 && o.z0 < Z1) mark(o.x0 - 2.2, o.z0 - 2.2, o.x1 + 2.2, o.z1 + 2.2);
    for (const q of m.rects) if (q.kind !== 'land' && q.x1 > X0 && q.x0 < X1 && q.z1 > Z0 && q.z0 < Z1) mark(q.x0 - 2, q.z0 - 2, q.x1 + 2, q.z1 + 2);
    for (const q of m.plazas) if (Math.abs(q.x - (X0 + X1) / 2) < 110 && Math.abs(q.z - (Z0 + Z1) / 2) < 110) mark(q.x - q.r, q.z - q.r, q.x + q.r, q.z + q.r);
    for (const p of m.props) if (p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1 && /table|patio|bistro|truck|stall|playground|fountain|crane|scaffold|ramp|stage|container|hoop|motelsign|tank|lumpia|picnic|grill|cart/.test(p.type)) mark(p.x - 4, p.z - 4, p.x + 4, p.z + 4);
    for (const s of P.spots) if (s.x > X0 && s.x < X1 && s.z > Z0 && s.z < Z1) mark(s.x - 1.5, s.z - 1.5, s.x + 1.5, s.z + 1.5);
    const rds = m.roads.filter((rd) => overRoad(rd, (X0 + X1) / 2, (Z0 + Z1) / 2, 100));
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) if (rds.some((rd) => overRoad(rd, X0 + (a + 0.5) * S, Z0 + (b + 0.5) * S, rd.walk + 3))) full[a * nz + b] = 1;
    for (let n = 0; n < 3; n++) {
      // the biggest rectangle of free squares (a histogram a row)
      const h = new Int16Array(nz);
      let best = 0, q = [0, 0, 0, 0];
      for (let a = 0; a < nx; a++) {
        for (let b = 0; b < nz; b++) h[b] = full[a * nz + b] ? 0 : h[b] + 1;
        for (let b = 0; b < nz; b++) for (let c = b, lo = 999; c < nz && h[c]; c++) {
          lo = Math.min(lo, h[c]);
          const wd = c - b + 1, area = Math.min(lo, 26) * Math.min(wd, 26);
          if (Math.min(lo, wd) * S >= 15 && area > best) (best = area), (q = [a - lo + 1, b, a + 1, c + 1]);
        }
      }
      if (!best) break;
      const [a0, b0, a1, b1] = q, x0 = X0 + a0 * S, z0 = Z0 + b0 * S, x1 = X0 + a1 * S, z1 = Z0 + b1 * S;
      lay(x0, z0, x1, z1, zone);
      mark(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
    }
  }
}
