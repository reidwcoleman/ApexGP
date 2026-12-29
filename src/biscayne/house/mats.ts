import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { nits } from '../gfx/surface';
import { ROOM } from '../gfx/light';
import { AX, AZ, YAW } from './layout';
const { Fn, abs, attribute, dot, float, floor, fract, int, length, max, min, mix, mx_noise_float, normalGeometry, normalMap, normalWorld, normalize, positionGeometry, positionView, positionViewDirection, normalView, positionWorld, pow, select, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4, varying, cos, fwidth } = TSL as any;
type N = any;
/** One picture array for the whole house (see tools/biscayne/blender/house/pics.py), one program for all that is wood, tin, cloth and furniture outside, one for the room.
 *  Corners carry a colour factor and a layer (aC), roughness, metal, wear, sort (aM), baked light (aL, aK: see housebake.py; stored as square roots) */
export const S = { /** 1 = new paint, new roof */ paint: uniform(0), roof: uniform(0), /** lux of the lamps: ceiling, bed, television (with its colour) */ bulb: uniform(0), lamp: uniform(0), tv: uniform(new THREE.Vector3()), /** by day and in rain (sys/house.ts): the window light's gain, what is added in the corners, its contrast about the room's mean; and what the ground throws up under the porch roof */ up: uniform(1), want: uniform(0), toe: uniform(0), snap: uniform(1), mid: uniform(.004), under: uniform(new THREE.Vector3()), /** share of the four baked suns, now */ sun: uniform(new THREE.Vector4()), /** the room's light by day is lifted: an eye in a room opens further than our film does */ lift: uniform(2.2), /** by how much the bake was made larger to fit into bytes */ gain: uniform(new THREE.Vector2(6, 3)), clock: uniform(0), was: uniform(0), /** 1 = the blanket is thrown to the foot of the bed */ off: uniform(0), /** 1 = somebody lies under the blanket */ sleep: uniform(0) };
const SORT = { cloth: 1, paint: 6, tarp: 7, rust: 9, curtain: 10, plaid: 11 };
const WOODMEAN = vec3(.122, .098, .077);
/** the mean of the siding's picture, the new pink of the paint upgrade (pink over it), the older sea green that shows at the edges of the flakes, silvered cypress over the wood scan */
const TINMEAN = vec3(.188, .159, .093), SIDEMEAN = .50, FRESH = vec3(.565, .345, .300).div(SIDEMEAN), OLDGREEN = vec3(.262, .372, .322), CYPRESS = vec3(2.05, 2.25, 2.35);
/** the flood: the surge left a line of silt at this height of the world, the same all over the Keys; under it everything is a little greyer */
const SURGE = 2.20;
export interface Pics { a: THREE.DataArrayTexture; n: THREE.DataArrayTexture; tiles: number }
/** light in the room, from what was baked: irradiance */
const roomLight = (): N => { const a = attribute('aL', 'vec4'), b = attribute('aK', 'vec4'), l = varying(a.mul(a)), k = varying(b.mul(b)), sun = l.y.mul(S.sun.x).add(l.z.mul(S.sun.y)).add(l.w.mul(S.sun.z)).add(k.x.mul(S.sun.w)); const open = l.x.div(S.gain.x), filled = open.add(S.toe.mul(open.div(S.toe.max(1e-6)).negate().exp())), gain = S.want.div(vec3(ROOM.sky).y.max(1e-6)).clamp(1, S.up);
  return vec3(ROOM.sky).mul(pow(filled.div(S.mid).max(1e-5), S.snap).mul(S.mid)).mul(S.lift).mul(gain).add(vec3(U.sunColor).mul(vec3(1, .88, .70)).mul(sun.mul(Math.PI).div(S.gain.y)).mul(S.lift.mul(.8))).add(vec3(1, .70, .40).mul(k.y.mul(S.bulb).mul(U.unit))).add(vec3(1, .62, .30).mul(k.z.mul(S.lamp).mul(U.unit))).add(vec3(S.tv).mul(k.w).mul(U.unit)); };
export function houseMaterial(P: Pics, room: boolean) {
  const m = new THREE.MeshStandardNodeMaterial(), c = attribute('aC', 'vec4'), q = attribute('aM', 'vec4'), lay = int(c.w.mul(255).add(.5)), tint = varying(c.xyz.mul(c.xyz).mul(4)), par = varying(q.xyz), sort = int(q.w.mul(255).add(.5)), is = (n: number) => sort.equal(n), T = uv(), a = texture(P.a, T).depth(lay), nr = texture(P.n, T).depth(lay), P0 = positionGeometry, h = a.a.sub(.376).div(.624).clamp(0, 1);
  const isPaint = is(SORT.paint), isRust = is(SORT.rust), siding = lay.equal(1), big = mx_noise_float(vec3(P0.x.mul(1.1), P0.y.mul(2.3), P0.z.mul(1.1)));
  const bare = texture(P.a, vec2(select(siding, T.y.mul(.71), T.x), select(siding, T.x.mul(1.39), T.y))).depth(int(0));
  /* how much of its paint a dot has lost: what its corners say (butt joints, sills, the low boards), and on whatever the flood stood over; the colour adds the nail lines of the siding (every 41 cm, near a board's lower edge, about half of the nails). The slope of the flakes' edges (below) is taken without the nails: with them it left pale round discs on the wall */
  const wear = (room ? par.z : par.z.add(select(siding, float(0), smoothstep(SURGE + .02, SURGE - .02, (positionWorld as N).y).mul(.16)))) as N;
  const nailed = (room ? wear : (() => { const p = positionGeometry, along = select(abs(normalGeometry.z).greaterThan(.5), p.x, p.z), rf = p.y.sub(2.75 - .34).div(.137), at = floor(along.div(.406)), r = fract(sin(at.mul(12.9898).add(floor(rf).add(31).mul(78.233))).mul(4375.85)), nail = smoothstep(.06, .0, length(vec2(along.sub(at.add(.5).mul(.406)).mul(.34), fract(rf).sub(.22).mul(.137 * 1.3)))).mul(smoothstep(.45, .7, r));
    return wear.add(select(siding, nail.mul(.24), float(0))); })()) as N;
  const parts = shade(P, room, { a, nr, h, tint, par, siding, isPaint, isRust, is, bare, big, T, lay, wear: nailed });
  m.colorNode = parts.col; m.roughnessNode = parts.ro; m.metalnessNode = parts.me;
  /* a flake has thickness: where the paint ends its edge stands up and catches the light (from the slope of the mask) */
  const flat = select(isPaint, mix(float(.9), float(.35), S.paint), float(1)), w = wear.mul(S.paint.mul(.93).oneMinus()), clean = select(siding, smoothstep(.09, .02, w).mul(.045), float(0)), kAt = (o: N) => smoothstep(w.sub(.03), w.add(.03), texture(P.a, T.add(o)).depth(lay).a.sub(.376).div(.624).add(clean)), k0 = smoothstep(w.sub(.03), w.add(.03), h.add(clean)), edge = select(isPaint.and(siding), vec2(kAt(vec2(.0022, 0)).sub(k0), kAt(vec2(0, .0036)).sub(k0)), vec2(0, 0));
  const xy = nr.xy.mul(2).sub(1).mul(vec2(1, -1)).mul(flat).add(edge.mul(.35).mul(vec2(-1, -1))).clamp(-.9, .9); m.normalNode = normalMap(vec3(xy.mul(.5).add(.5), sqrt(max(float(1).sub(dot(xy, xy)), .04)).mul(.5).add(.5)));
  /* the blanket lies over whoever lies in the bed: a low hill along both legs, up to the ribs (his legs lay on top of it before) */
  if (room) { const y0 = 2.75, dx = P0.x.add(2.38), z = P0.z, along = smoothstep(1.95, 2.12, z).mul(smoothstep(3.62, 3.40, z)), feet = smoothstep(2.42, 2.22, z), knee = smoothstep(.16, .0, abs(z.sub(2.62))), mid = (TSL as N).exp(dx.div(.055).pow2().negate()), H = float(.80).add(feet.mul(.035)).add(knee.mul(.03)).sub(mid.mul(.028).mul(smoothstep(3.0, 2.8, z))), top = mix(float(.56), H, smoothstep(.46, .16, abs(dx))).add(y0), rise = max(top.sub(P0.y), 0).mul(along).mul(S.sleep).mul(select(varying(q.w).mul(255).add(.5).floor().equal(SORT.plaid), 1, 0));
    /* and off him, down to the foot of the bed in folds, when he gets up; there it stays */ const cloth = select(varying(q.w).mul(255).add(.5).floor().equal(SORT.plaid), 1, 0).mul(smoothstep(1.25, 1.1, abs(dx))).mul(smoothstep(4.2, 4.0, z)).mul(smoothstep(1.2, 1.4, z)).mul(S.off) as N, far = max(z.sub(2.02), 0) as N, slid = far.mul(.74).mul(cloth), folds = smoothstep(.0, .3, far).mul(cloth).mul((TSL as N).sin(far.mul(17).add((TSL as N).sin(dx.mul(5)).mul(1.1))).mul(.032).add(.06)).mul(smoothstep(y0 + .40, y0 + .54, P0.y));
    m.positionNode = P0.add(vec3(0, rise.add(folds), slid.negate())); const lifted = varying(rise.add(folds)) as N, fv = normalize((TSL as N).cross((TSL as N).dFdx((TSL as N).positionView), (TSL as N).dFdy((TSL as N).positionView))) as N; m.normalNode = normalize(mix(m.normalNode as N, fv.mul((TSL as N).sign(dot(fv, positionViewDirection))), smoothstep(.0, .05, lifted).mul(.75))); }
  if (room) (m as N).roomNode = roomLight(); else { const l = attribute('aL', 'vec4'); m.aoNode = varying(l.x.mul(l.x));
    /* what faces down high above the lot (the porch's ceiling, the eaves) is lit by the sunny ground and the water, which the bake (a white sky alone) does not know: it read as a black lid */
    const down = smoothstep(.3, .75, (normalWorld as N).y.negate()).mul(smoothstep(4.2, 4.5, positionGeometry.y)); m.emissiveNode = parts.col.mul(vec3(S.under)).mul(down.mul(varying(l.x).add(.3))); }
  m.name = room ? 'house.room' : 'house'; return m;
}
/** colour, roughness, metal of a dot, each on its own (the graph shares what they have in common) */
function shade(P: Pics, room: boolean, g: N) {
  const { a, nr, h, tint, par, siding, isPaint, isRust, is, bare, big, T, wear: lost } = g, lum = dot(a.rgb, vec3(.3, .6, .1)), wear = par.z, v = Fn(() => {
    const col = a.rgb.mul(tint).toVar(), ro = nr.b.mul(par.x).toVar();
    TSL.If(isPaint, () => { const w = lost.mul(S.paint.mul(.93).oneMinus()), hp = h.add(select(siding, smoothstep(.09, .02, w).mul(.045), float(0))) /* (where a siding board has hardly lost any, it has lost none: without this every board kept the same faint dashes) */, k = smoothstep(w.sub(.03), w.add(.03), hp), rim = smoothstep(w.add(.035), w.add(.085), hp), edge = smoothstep(w.add(.008), w.add(.03), hp) /* (on the siding the older paint shows only in a thin rim: a broad one read as a second flake round every flake) */;
      TSL.If(siding, () => { const p = positionGeometry, old = edge.oneMinus().mul(smoothstep(-.25, .25, mx_noise_float(p.mul(1.9)))).mul(S.paint.oneMinus()), chalk = mix(vec3(dot(a.rgb, vec3(.3, .6, .1))), vec3(SIDEMEAN), .42), body = mix(chalk.mul(mix(tint, FRESH, S.paint.mul(.85))), a.rgb.mul(OLDGREEN.div(SIDEMEAN)), old); col.assign(mix(bare.rgb.mul(CYPRESS).mul(1.12), body, k)); ro.assign(mix(float(.93), float(.84), k));
        /* nails into the studs every 41 cm, each near the lower edge of its board; one in three weeps rust down the wall */
        const along = select(abs(normalGeometry.z).greaterThan(.5), p.x, p.z), rf = p.y.sub(2.75 - .34).div(.137), row = floor(rf), f = fract(rf), col_ = floor(along.div(.406)), fade = smoothstep(34, 14, length(positionView)).mul(S.paint.oneMinus());
        const hash = (x: N, y: N) => fract(sin(x.mul(12.9898).add(y.mul(78.233))).mul(4375.85)), run = (rr: N, below: N) => { const r = hash(col_, rr), r2 = hash(rr, col_.add(17)), ds = along.sub(col_.add(.5).mul(.406)).sub(r2.sub(.5).mul(.03)), len = r2.mul(r2).mul(.10).add(.028), t = below.div(len), across = smoothstep(t.mul(.0045).add(.0042), t.mul(.002).add(.0008), abs(ds.add(below.mul(r.sub(.5)).mul(.12)))); return vec2(across.mul(smoothstep(1, .15, t)).mul(smoothstep(-.001, .004, below)).mul(smoothstep(.50, .72, r)), smoothstep(.0052, .0034, length(vec2(ds, below)))); };
        const n0 = run(row, float(.22).sub(f).mul(.137)), n1 = run(row.add(1), float(1.22).sub(f).mul(.137)), streak = max(n0.x, n1.x).mul(fade), head = n0.y.mul(fade); col.assign(mix(col, col.mul(vec3(.58, .33, .20)).add(vec3(.035, .012, .004)), streak.mul(.9))); col.assign(mix(col, vec3(.07, .035, .02), head)); })
        .Else(() => { col.assign(mix(bare.rgb.mul(CYPRESS).mul(.9), tint.mul(WOODMEAN).mul(bare.g.mul(1.6).add(.84)).mul(mix(float(.82), float(1), rim)), k)); ro.assign(mix(float(.92), float(.64), k)); }); })
      .ElseIf(isRust, () => { const sheet = par.y.greaterThan(.3), p = positionGeometry, run = mx_noise_float(vec3(p.x.mul(13), p.y.mul(1.7), p.z.mul(13))), spot = mx_noise_float(p.mul(29)), keep = S.roof.mul(select(sheet, .9, 0)).oneMinus();
        /* sheets rot in broad patches with soft rims; painted iron where the salt stands: specks that bleed downward, ringed with orange stain */
        const r = texture(P.a, T.mul(vec2(.9, .085)).add(.31)).depth(int(4)), ws = wear.add(big.mul(.10)).mul(keep), hs = r.a.sub(.376).div(.624).mul(.6).add(h.mul(.4)).add(spot.mul(.12)), ks = smoothstep(ws.sub(.22), ws.add(.20), hs);
        const m_ = mx_noise_float(p.mul(vec3(8, 3.5, 8))).mul(.55).add(run.mul(.32)).add(spot.mul(.34)).add(h.sub(.5).mul(.22)), at = float(.52).sub(wear.mul(keep).mul(.70)), kp = smoothstep(at.sub(.04), at.add(.13), m_).oneMinus(), halo = smoothstep(at.sub(.22), at.add(.04), m_).mul(.55);
        const rust = mix(vec3(.085, .042, .025), vec3(.22, .112, .058), lum.mul(1.2).add(big.mul(.3)).add(spot.mul(.5)).clamp(0, 1)), zinc = mix(tint.mul(TINMEAN).mul(lum.mul(.8).add(.72)), a.rgb.mul(tint), .12).toVar(), paint = tint.mul(TINMEAN).mul(lum.mul(1.9).add(.68)).toVar();
        paint.assign(mix(paint, paint.mul(vec3(.80, .60, .44)), halo)); paint.mulAssign(run.mul(.16).add(1));
        const k = select(sheet, ks, kp); col.assign(mix(rust, select(sheet, zinc.mul(run.mul(.10).add(1)), paint), k)); ro.assign(mix(float(.93), select(sheet, ro.mul(.8).max(.34), float(.74)), k)); })
      .ElseIf(is(SORT.plaid), () => { const u = T.mul(.45 / .23), band = (x: N, o: number, w: number) => smoothstep(w, w * .55, abs(fract(x.add(o)).sub(.5))); const l = band(u.x, 0, .16).mul(.40).add(band(u.y, 0, .16).mul(.40)), t = band(u.x, .5, .045).add(band(u.y, .5, .045)); col.mulAssign(mix(float(1), float(.42), l)); col.assign(mix(col, vec3(.42, .13, .05).mul(lum.add(.35)), t.mul(.42).min(.7))); })
      .ElseIf(is(SORT.tarp), () => { const f = smoothstep(.15, .8, big.mul(.5).add(.5).add(h.sub(.5).mul(.3))).mul(wear); col.assign(mix(col, vec3(dot(col, vec3(.3, .5, .2))).mul(1.35).add(.02), f.mul(.6))); ro.assign(.55); });
    if (!room) { const l = attribute('aL', 'vec4'), open = varying(l.x.mul(l.x)), up = (normalWorld as N).y.clamp(0, 1).mul(.7).add(.3), w = (U.wet as N).mul(smoothstep(.45, .8, open)).mul(up);
      /* the surge's line: a thin brown-grey silt line, soft above, hard below, broken; under it all a little dirtier (the dock and the boats are always in the water: not them) */
      const pw = positionWorld as N, lz = pw.x.sub(AX).mul(Math.sin(YAW)).add(pw.z.sub(AZ).mul(Math.cos(YAW))), lot = smoothstep(-12.5, -12, lz), d = pw.y.sub(SURGE).sub(mx_noise_float(vec3(pw.x.div(1.5), pw.z.div(1.5), .5)).mul(.03)), below = smoothstep(.012, -.012, d).mul(lot), line = smoothstep(-.017, -.011, d).mul(smoothstep(.028, .0, d)).mul(smoothstep(-.35, .15, mx_noise_float(pw.mul(8.5)))).mul(lot);
      col.mulAssign(mix(vec3(1), vec3(.875, .855, .825), below)); col.assign(mix(col, vec3(.105, .085, .062), line.mul(.55)));
      col.mulAssign(mix(float(1), select(par.y.greaterThan(.3), .8, .55), w)); ro.assign(mix(ro, ro.mul(.45).max(.16), w)); }
    return vec4(col, ro); })().toVar(); return { col: v.rgb, ro: v.a, me: select(isRust, par.y.mul(smoothstep(.3, .6, h)), par.y) };
}
/** cloth the light comes through: laundry in the wind, curtains (which hardly stir) */
export function clothMaterial(P: Pics, room: boolean) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }), c = attribute('aC', 'vec4'), lay = int(c.w.mul(255).add(.5)), tint = varying(c.xyz.mul(c.xyz).mul(4)), a = texture(P.a, uv()).depth(lay), col = a.rgb.mul(tint); m.colorNode = col; m.roughnessNode = float(.95); (m as N).thinNode = col.mul(room ? .34 : .45);
  if (!room) { const p = positionGeometry, move = (t: N) => { const d = max(float(2.16).sub(p.y).sub(p.z.add(7.6).abs().mul(.05)), 0), f = (U.wind as N).length().mul(.012).add(U.gust.mul(.06)).min(.22), w = sin(t.mul(2.1).add(p.x.mul(2.3))).mul(.6).add(sin(t.mul(3.7).add(p.x.mul(5.1)).add(p.y.mul(3)))).mul(.35).add(.35); return p.add(vec3(.44, 0, -.90).mul(w.mul(d).mul(f))); }; m.positionNode = move(S.clock); (m as N).positionPrevious = move(S.was); const l = attribute('aL', 'vec4'); m.aoNode = varying(l.x.mul(l.x)); } else (m as N).roomNode = roomLight();
  m.name = room ? 'house.curtain' : 'house.cloth'; return m;
}
/** old slats of glass: a little green, dust, the sky in them */
export function glassMaterial() { const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), f = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 4), d = mx_noise_float((positionWorld as N).mul(5)).mul(.05); m.colorNode = vec3(.30, .36, .33); m.roughnessNode = float(.06); m.opacityNode = float(.20).add(d).add(f.mul(.6)).clamp(0, 1); m.name = 'house.glass'; return m; }
/** the fly screen of the front door: wires 6 mm apart, a quarter of the sheet at most, one hole torn low by the latch. It never grows denser seen along it (that made a grey pane of it over the bay) */
export function meshMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), p = positionGeometry as N, P = .006, wire = (t: N) => { const d = abs(fract(t.div(P)).sub(.5)).mul(P), aa = fwidth(t).mul(.7).add(.0001); return smoothstep(aa.add(.0004), float(.0004).sub(aa).max(0), d); };
  const hole = length(p.xy.sub(vec2(-.66, .22)).mul(vec2(.55, 1))).add(mx_noise_float(p.mul(30)).mul(.02)), near = max(wire(p.x), wire(p.y)).mul(.25), veil = smoothstep(P * .25, P * .7, fwidth(p.x).max(fwidth(p.y)));
  m.colorNode = vec3(.075, .078, .072); m.roughnessNode = float(.8); m.opacityNode = mix(near, float(.13), veil).mul(mx_noise_float(p.mul(4)).mul(.3).add(1)).min(.25).mul(smoothstep(.085, .095, hole)); m.name = 'house.mesh'; return m;
}
/** a lit bulb or shade: how many candela per square metre */
export function glowMaterial(col: [number, number, number], n: number, on: N) { const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = vec3(.75, .72, .65); m.roughnessNode = float(.3); m.emissiveNode = vec3(...col).mul(nits(n)).mul(on); m.name = 'house.glow'; return m; }
/** the picture tube: lines, a dark rim, a bright one's glow on dusty glass */
export function tubeMaterial(pic: THREE.Texture, on: N) { const m = new THREE.MeshPhysicalNodeMaterial(), q = uv(), r = q.sub(.5), b = q.add(r.mul(dot(r, r)).mul(.10)), t = texture(pic, b).rgb, line = sin(b.y.mul(240 * Math.PI)).mul(.10).add(.90), rim = smoothstep(.5, .44, max(abs(r.x), abs(r.y))), roll = sin(b.y.mul(3).sub(U.time.mul(1.7))).mul(.05).add(1); m.colorNode = vec3(.018, .021, .02); m.roughnessNode = float(.12); m.emissiveNode = t.mul(line).mul(rim).mul(roll).mul(nits(mix(float(900), float(130), U.night))).mul(on).add(vec3(.5, .6, .7).mul(nits(1.2)).mul(on)); m.name = 'house.tube'; return m; }
/** flat things lying on the lot (wheel tracks, paths, oil, sand in corners): their edges come apart with the grain of what they are; corners say how much of them there is (aM wear) */
export function decalMaterial(P: Pics) {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }), c = attribute('aC', 'vec4'), q = attribute('aM', 'vec4'), lay = int(c.w.mul(255).add(.5)), tint = varying(c.xyz.mul(c.xyz).mul(4)), a = texture(P.a, uv()).depth(lay), h = a.a.sub(.376).div(.624).clamp(0, 1), cov = varying(q.z), l = attribute('aL', 'vec4'), pw = positionWorld as N;
  const wet = (U.wet as N).mul(smoothstep(.45, .8, varying(l.x.mul(l.x)))), n = mx_noise_float(pw.mul(3.1)).mul(.5).add(mx_noise_float(pw.mul(.9)).mul(.5));
  m.colorNode = a.rgb.mul(tint).mul(mix(float(1), float(.55), wet)); m.roughnessNode = mix(float(.96), varying(q.x).mul(.9), varying(q.x).lessThan(.5)).mul(mix(float(1), float(.45), wet)); m.aoNode = varying(l.x.mul(l.x));
  /* metal 1 = not a stain: the shade a pile throws from the bulb under the floor, clean edged, there by night only */ m.opacityNode = select(varying(q.y).greaterThan(.5), cov.mul(smoothstep(.55, 1, U.night as N)), smoothstep(.28, .72, cov.add(h.sub(.5).mul(.55)).add(n.mul(.45))).mul(smoothstep(.02, .25, cov)));
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8; m.name = 'house.decal'; return m;
}
/** chain link drawn on a sheet (uv in metres): wires at 45 degrees, 5 cm apart; far off it is only a veil */
export function chainMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), q = uv(), P = .07, wire = (t: N) => { const d = abs(fract(t.div(P)).sub(.5)).mul(P), aa = fwidth(t).mul(.7).add(.0004); return smoothstep(aa.add(.0018), float(.0018).sub(aa).max(0), d); };
  const near = max(wire(q.x.add(q.y)), wire(q.x.sub(q.y))), far = smoothstep(7, 22, length(positionView)), rust = smoothstep(-.1, .5, mx_noise_float((positionWorld as N).mul(1.3)).add(mx_noise_float((positionWorld as N).mul(9)).mul(.3)));
  m.colorNode = mix(vec3(.23, .235, .23), vec3(.17, .09, .045), rust); m.roughnessNode = float(.55); m.metalnessNode = mix(float(.6), float(.1), rust); m.opacityNode = mix(near, float(.12), far); m.name = 'house.chain'; return m;
}
void Fn; void min; void cos; void pow;
