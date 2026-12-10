// Saltwater props for Kiln. Every scene builds the full object and (where the game has one) its far version.

/** Orthonormal frame around a direction. */
function swFrame(t, refAxis) {
  const l = Math.hypot(...t) || 1, T = t.map((v) => v / l);
  // a fixed reference axis keeps neighbouring rings from twisting (pass one that is never parallel to the path)
  const ref = refAxis ?? (Math.abs(T[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
  let B = [T[1] * ref[2] - T[2] * ref[1], T[2] * ref[0] - T[0] * ref[2], T[0] * ref[1] - T[1] * ref[0]];
  const bl = Math.hypot(...B); B = B.map((v) => v / bl);
  const N = [B[1] * T[2] - B[2] * T[1], B[2] * T[0] - B[0] * T[2], B[0] * T[1] - B[1] * T[0]];
  return { T, N, B };
}

/** A tapering trunk along path(t) (t 0..1 -> [x,y,z]), radius(t), as a closed skinned surface. */
function swTrunk(path, radius, { rings = 24, sides = 10, ringy = 0 } = {}) {
  const rows = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, p = path(t), q = path(Math.min(1, t + 0.01)), p0 = path(Math.max(0, t - 0.01));
    const { N, B } = swFrame([q[0] - p0[0], q[1] - p0[1], q[2] - p0[2]]);
    // ring scars: a slight bulge every leaf base (ringy = depth)
    const r = radius(t) * (1 + (ringy ? ringy * Math.max(0, Math.sin(i * Math.PI * 0.5)) : 0));
    const row = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      row.push([p[0] + N[0] * c + B[0] * s, p[1] + N[1] * c + B[1] * s, p[2] + N[2] * c + B[2] * s]);
    }
    rows.push(row);
  }
  return surface(rows, { closed: true, caps: true, crease: 70 });
}

/**
 * A pinnate frond (coconut / royal palm): an arching midrib with leaflets on both sides, V-folded and drooping.
 * o: { at, az (deg), el (deg up at the base), len, droop (rad bend over the length), leaflet, pairs, width, fold, dry }
 */
function swFrond(o) {
  const n = o.pairs ?? 18, L = o.len ?? 4, az = ((o.az ?? 0) * Math.PI) / 180, el0 = ((o.el ?? 30) * Math.PI) / 180;
  const h = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)];
  const pts = [o.at.slice()], tan = [];
  const seg = n + 2;
  for (let k = 1; k <= seg; k++) {
    const s = k / seg, th = el0 - (o.droop ?? 1.6) * Math.pow(s, 1.5);
    const prev = pts[k - 1], d = L / seg;
    pts.push([prev[0] + h[0] * Math.cos(th) * d, prev[1] + Math.sin(th) * d, prev[2] + h[2] * Math.cos(th) * d]);
    tan.push([h[0] * Math.cos(th), Math.sin(th), h[2] * Math.cos(th)]);
  }
  tan.push(tan[tan.length - 1]);
  const pos = [], idx = [];
  const add = (q) => (pos.push(q), pos.length - 1);
  // midrib: a flat strip (wider at the base)
  let pl = null, pr = null;
  for (let k = 0; k < pts.length; k++) {
    const w = (o.rib ?? 0.05) * (1 - (k / pts.length) * 0.8);
    const l = add(pts[k].map((v, i) => v + side[i] * w)), r = add(pts[k].map((v, i) => v - side[i] * w));
    if (pl !== null) idx.push(pl, l, pr, pr, l, r);
    pl = l; pr = r;
  }
  // leaflets: both sides, V-folded down, swept forward along the rib, longest in the middle
  const fold = o.fold ?? 0.55, ll = o.leaflet ?? 0.85, wid = o.width ?? 0.06;
  for (let k = 2; k < pts.length - 1; k++) {
    const s = k / pts.length, len = ll * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.05)), 0.55) * (0.85 + 0.3 * Math.sin(k * 2.3));
    if (len < 0.08) continue;
    const t = tan[k];
    for (const sd of [1, -1]) {
      // direction: out to the side, swept forward, folded down (more droop toward the tip of the leaflet)
      const d1 = [side[0] * sd * 0.75 + t[0] * 0.55, -fold * 0.5 + t[1] * 0.55, side[2] * sd * 0.75 + t[2] * 0.55];
      const dl = Math.hypot(...d1); const D = d1.map((v) => v / dl);
      const base = pts[k];
      const mid = base.map((v, i) => v + D[i] * len * 0.55 + (i === 1 ? -len * 0.12 * (o.dry ? 2 : 1) : 0));
      const tip = base.map((v, i) => v + D[i] * len + (i === 1 ? -len * 0.38 * (o.dry ? 2.2 : 1) : 0));
      const wv = t.map((v) => v * wid), wm = wv.map((v) => v * 0.8);
      const a0 = add(base.map((v, i) => v - wv[i] * 0.5)), a1 = add(base.map((v, i) => v + wv[i] * 0.5));
      const b0 = add(mid.map((v, i) => v - wm[i] * 0.5)), b1 = add(mid.map((v, i) => v + wm[i] * 0.5));
      const c = add(tip);
      idx.push(a0, b0, a1, a1, b0, b1, b0, c, b1);
    }
  }
  return polys(pos, idx, { crease: 75, side: 'double' });
}

/** A palm-ish fan (sabal): petiole + a costapalmate fan of narrow segments. */
function swFan(o) {
  const az = ((o.az ?? 0) * Math.PI) / 180, el = ((o.el ?? 20) * Math.PI) / 180, L = o.len ?? 1.6, R = o.radius ?? 0.9, n = o.segs ?? 16;
  const h = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)];
  const tipP = [o.at[0] + h[0] * Math.cos(el) * L, o.at[1] + Math.sin(el) * L, o.at[2] + h[2] * Math.cos(el) * L];
  const pos = [], idx = [];
  const add = (q) => (pos.push(q), pos.length - 1);
  // petiole strip
  const p0 = add(o.at.map((v, i) => v + side[i] * 0.03)), p1 = add(o.at.map((v, i) => v - side[i] * 0.03));
  const p2 = add(tipP.map((v, i) => v + side[i] * 0.02)), p3 = add(tipP.map((v, i) => v - side[i] * 0.02));
  idx.push(p0, p2, p1, p1, p2, p3);
  // the blade faces outward from the stalk like an open hand: segments radiate in the plane across the stalk,
  // pleated, the outer ones drooping
  const pd = [h[0] * Math.cos(el), Math.sin(el), h[2] * Math.cos(el)];          // stalk direction
  const upP = [-h[0] * Math.sin(el), Math.cos(el), -h[2] * Math.sin(el)];        // across the stalk, upward
  // a solid palm for the inner 45%, then free fingers (the split segments) with gaps between them
  const c = add(tipP);
  const ray = (a, r, pleat) => {
    const dir = [0, 1, 2].map((i) => pd[i] * 0.45 + side[i] * Math.sin(a) + upP[i] * Math.cos(a) * 0.8);
    const dl = Math.hypot(...dir), droop = Math.pow(Math.abs(a) / 1.9, 2) * r * 0.45 + r * r * 0.12;
    return tipP.map((v, i) => v + (dir[i] / dl) * r + (i === 1 ? pleat - droop : 0));
  };
  let prevIn = null;
  for (let k = 0; k <= n; k++) {
    const a = -1.9 + (3.8 * k) / n, pleat = k % 2 ? 0.04 : -0.02;
    const inner = add(ray(a, R * 0.45, pleat));
    if (prevIn !== null) idx.push(c, prevIn, inner);
    if (k < n) {
      // the finger between this ray and the next, narrower toward its tip
      const a2 = a + 3.8 / n, am = (a + a2) / 2;
      const i2 = add(ray(a2, R * 0.45, (k + 1) % 2 ? 0.04 : -0.02));
      const l = add(ray(am - 0.06, R * 0.8, pleat)), r = add(ray(am + 0.06, R * 0.8, pleat)), tip = add(ray(am, R, pleat - 0.05));
      idx.push(inner, l, i2, i2, l, r, l, tip, r);
    }
    prevIn = inner;
  }
  return polys(pos, idx, { crease: 80, side: 'double' });
}

const SW_LEAVES = ['leaf', 'leaf2', 'leaf3'];
/**
 * A palm: kind 'coco' (curved ringed trunk, drooping fronds, coconuts), 'royal' (smooth bottle trunk, crownshaft),
 * 'sabal' (rough booted trunk, fan leaves). lod: the far version (fewer, coarser fronds).
 */
function swPalm(name, o) {
  const H = o.height, lean = o.lean ?? [0, 0], lod = !!o.lod;
  const path = (t) => [lean[0] * Math.pow(t, o.curve ?? 1.8), H * t, lean[1] * Math.pow(t, o.curve ?? 1.8)];
  const parts = [];
  const r0 = o.r0 ?? 0.2, r1 = o.r1 ?? 0.14;
  const radius = (t) => {
    let r = swLerp(r0, r1, t) + (o.flare ?? 0.12) * Math.exp(-t * 14);
    if (o.bottle) r *= 1 + o.bottle * Math.exp(-Math.pow((t - 0.35) / 0.25, 2));
    return r;
  };
  const crownT = o.kind === 'royal' ? 0.86 : 0.97;
  const trunk = swTrunk((t) => path(t * crownT), (t) => radius(t * crownT), { rings: lod ? 6 : 22, sides: lod ? 6 : 10, ringy: o.kind === 'coco' && !lod ? 0.05 : 0 });
  parts.push(trunk.mat(...sw(o.kind === 'sabal' ? 'bark2' : 'bark', o.barkColor)));
  const top = path(1);
  if (o.kind === 'royal') {
    // the smooth green crownshaft
    const cs = swTrunk((t) => path(crownT + t * (1 - crownT)), (t) => radius(crownT) * (1.05 - 0.25 * t), { rings: lod ? 2 : 6, sides: lod ? 6 : 10 });
    parts.push(cs.mat(...sw('leafcore', '#6f8f4a')));
  }
  if (o.kind === 'sabal' && !lod) {
    // old leaf bases ("boots") criss-crossing the upper trunk
    for (let i = 0; i < 18; i++) {
      const t = 0.45 + (i / 18) * 0.5, p = path(t), a = i * 2.4;
      parts.push(box([0.05, 0.22, 0.09], { r: 0 }).rot(35, (a * 180) / Math.PI, 0).at(p[0] + Math.cos(a) * radius(t) * 0.92, p[1], p[2] + Math.sin(a) * radius(t) * 0.92).mat(...sw('bark2', '#7a6a56')));
    }
  }
  const nF = lod ? Math.round((o.fronds ?? 14) * 0.42) : o.fronds ?? 14;
  const fronds = [];
  for (let i = 0; i < nF; i++) {
    const az = i * 137.5 + (o.twist ?? 0);
    const ring = i / nF;                                     // young fronds up, old ones droop
    const el = swLerp(o.elUp ?? 62, o.elDown ?? -5, ring) + Math.sin(i * 1.7) * 6;
    const len = (o.frondLen ?? 4.2) * (0.85 + 0.2 * Math.sin(i * 0.9));
    const at = [top[0], top[1] - ring * 0.25, top[2]];
    const key = SW_LEAVES[i % 3];
    if (o.kind === 'sabal') fronds.push(swFan({ at, az, el, len: len * 0.42, radius: len * 0.36, segs: lod ? 7 : 16 }).mat(...sw(key)));
    else fronds.push(swFrond({ at, az, el, len, droop: o.droop ?? 1.7, leaflet: o.leaflet ?? 0.9, pairs: lod ? 5 : o.pairs ?? 18, width: lod ? 0.26 : 0.11, fold: o.fold ?? 0.6 }).mat(...sw(key)));
  }
  // a few dead fronds hanging under the crown
  if (!lod && o.dead !== 0) for (let i = 0; i < (o.dead ?? 3); i++) {
    const az = i * 120 + 40, at = [top[0], top[1] - 0.35, top[2]];
    fronds.push((o.kind === 'sabal' ? swFan({ at, az, el: -70, len: 0.6, radius: 0.7, segs: 8 }) : swFrond({ at, az, el: -60, len: (o.frondLen ?? 4) * 0.7, droop: 0.5, leaflet: 0.55, pairs: 10, width: 0.05, fold: 0.9, dry: true })).mat(...sw('leafdry')));
  }
  parts.push(...fronds);
  if (o.kind === 'coco' && !lod) {
    for (let i = 0; i < 6; i++) { const a = i * 1.1; parts.push(sphere(0.13, { seg: 8 }).at(top[0] + Math.cos(a) * 0.24, top[1] - 0.32 - (i % 2) * 0.1, top[2] + Math.sin(a) * 0.24).mat(...sw(i % 3 ? 'bark2' : 'leaf2', i % 3 ? '#6b4f2a' : '#5c7a2a'))); }
  }
  return group(...parts).name(name);
}

// ---- laying several props out in one scene: each is modelled at the origin, shown at x, shifted back on export ----
const SW_PLACED = {};
function swPlace(part, name, x, z = 0, meta = {}) { part.name(name).at(x, null, z); SW_PLACED[name] = { shift: [x, 0, z], ...meta }; return part; }
function swPropsScene(extra = {}) { scene({ meta: { kit: 'props', objects: { ...SW_PLACED, ...extra } } }); }
/** a small lumpy leaf clump (shrubs, seagrape crowns): a noisy low sphere */
function swClump(r, seed, key = 'leaf', color) {
  return sphere(r, { seg: 10 }).noise(r * 0.18, { scale: r * 1.1, seed }).scale(1, 0.8, 1).mat(...sw(key, color));
}
/** Leaf cards scattered over a clump's surface: small double-sided leaves facing out at random tilts. */
function swLeaves(c, r, n, size, seed, key = 'leaf', o = {}) {
  const rnd = rand(seed), pos = [], idx = [];
  for (let i = 0; i < n; i++) {
    let x = rnd() * 2 - 1, y = rnd() * (o.down ? 2 : 1.3) - (o.down ? 1 : 0.3), z = rnd() * 2 - 1;
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const d = r * (o.inner ?? 0.98) + r * rnd() * 0.28, p = [c[0] + x * d, c[1] + y * d * (o.flat ?? 0.8), c[2] + z * d];
    // leaf frame: lies roughly across the outward normal, tilted
    const a = rnd() * Math.PI * 2, t = [Math.cos(a), (rnd() - 0.5) * 0.8, Math.sin(a)];
    const tl = Math.hypot(...t); const T = t.map((v) => (v / tl) * size);
    const b = [y * T[2] - z * T[1], z * T[0] - x * T[2], x * T[1] - y * T[0]];
    const bl = Math.hypot(...b) || 1; const B = b.map((v) => (v / bl) * size * (o.round ? 0.8 : 0.32));
    const k = pos.length;
    pos.push([p[0] - T[0] * 0.5, p[1] - T[1] * 0.5, p[2] - T[2] * 0.5], [p[0] + B[0], p[1] + B[1], p[2] + B[2]], [p[0] + T[0] * 0.5, p[1] + T[1] * 0.5 - size * 0.08, p[2] + T[2] * 0.5], [p[0] - B[0], p[1] - B[1], p[2] - B[2]]);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return polys(pos, idx, { crease: 89, side: 'double' }).mat(...sw(key));
}

/**
 * A planing hull along x (bow +x, transom at -L/2): flared topsides above the waterline (y = 0), a deep-V bottom
 * below it, a raked stem, a flat transom, a deck inset at the sheer. Returns { parts, sheer(s) -> [x, y, w] }.
 */
function swHull(L, B, o = {}) {
  const n = o.stations ?? 18, fb = o.freeboard ?? 1.0, draft = o.draft ?? 0.55;
  const st = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, x = -L / 2 + s * L;
    const w = Math.max(0.015, (B / 2) * (s < 0.45 ? 0.9 + 0.1 * Math.sin((s / 0.45) * Math.PI / 2) : Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.45) / 0.55, 2.2)))));
    const sheer = fb * (0.85 + 0.35 * Math.pow(s, 2.5));
    const keel = -draft * (s < 0.7 ? 1 : 1 - Math.pow((s - 0.7) / 0.3, 1.6) * 1.15);   // forefoot sweeps up into the stem
    st.push({ x, w, sheer, keel: Math.min(keel, sheer - 0.05) });
  }
  const top = [], bot = [];
  for (const { x, w, sheer, keel } of st) {
    const wl = Math.max(keel + 0.01, 0), ww = w * 0.9;
    top.push([[x, sheer, w], [x, (sheer + wl) / 2, w * 0.98], [x, wl, ww], [x, wl, -ww], [x, (sheer + wl) / 2, -w * 0.98], [x, sheer, -w]]);
    const ch = keel + (wl - keel) * 0.45;
    bot.push([[x, wl, ww], [x, ch, ww * 0.82], [x, keel, 0], [x, ch, -ww * 0.82], [x, wl, -ww]]);
  }
  // topsides: only the two side strips (skip the waterline cross-row)
  const side = (rows, a, b) => rows.map((r) => r.slice(a, b));
  const flip = o.flip ?? false;
  const parts = [
    surface(side(top, 0, 3), { crease: 60, side: 'front', flip: !flip }).mat(...sw(o.hull ?? 'hull')),
    surface(side(top, 3, 6), { crease: 60, side: 'front', flip: !flip }).mat(...sw(o.hull ?? 'hull')),
    surface(bot, { crease: 40, side: 'front', flip: !flip }).mat(...sw(o.bottom ?? 'antifoul')),
  ];
  // transom: a flat panel closing the stern
  const t = top[0], b0 = bot[0];
  const tp = [t[0], t[1], t[2], b0[1], b0[2], b0[3], t[3], t[4], t[5]];
  parts.push(polys(tp, [0, 1, 8, 1, 7, 8, 1, 2, 7, 2, 6, 7, 2, 3, 6, 3, 5, 6, 3, 4, 5], { crease: 20, side: 'double' }).mat(...sw(o.hull ?? 'hull')));
  // deck: a fan over the sheer outline, a little below it (bulwark), plus a rub rail along the sheer
  const dk = (o.deckDrop ?? 0.12), dpos = [], didx = [];
  for (const { x, w, sheer } of st) dpos.push([x, sheer - dk, w * 0.94], [x, sheer - dk, -w * 0.94]);
  for (let i = 0; i < st.length - 1; i++) { const a = i * 2; didx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  parts.push(polys(dpos, didx, { crease: 30, side: 'double' }).mat(...sw(o.deck ?? 'teak', o.deckColor)));
  parts.push(swRod(st.map((q) => [q.x, q.sheer, q.w + 0.02]), 0.035, { rseg: 4 }).mat(...sw(o.rail ?? 'chrome')));
  parts.push(swRod(st.map((q) => [q.x, q.sheer, -q.w - 0.02]), 0.035, { rseg: 4 }).mat(...sw(o.rail ?? 'chrome')));
  return { parts, at: (s) => st[Math.round(s * n)] };
}

/** A cheap rod for game props: a few segments per span (straight spans need one), no end domes. */
function swRod(points, r, o = {}) {
  const spans = points.length - 1;
  return tube(points, r, { rseg: o.rseg ?? 6, seg: o.seg ?? (spans === 1 ? 1 : spans * (o.per ?? 4)), caps: false, ...o });
}
