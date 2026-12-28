import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { nits } from '../gfx/surface';
import { ROOM } from '../gfx/light';
const { Fn, abs, attribute, cameraViewMatrix, dot, float, fract, int, max, min, mix, mx_noise_float, normalMap, normalWorld, normalize, positionGeometry, positionViewDirection, normalView, positionWorld, pow, select, sin, smoothstep, sqrt, texture, uniform, uv, vec2, vec3, vec4, varying, cos } = TSL as any;
type N = any;
/** One picture array for the whole house (see tools/biscayne/blender/house/pics.py), one program for all that is wood, tin, cloth and furniture outside, one for the room.
 *  Corners carry a colour factor and a layer (aC), roughness, metal, wear, sort (aM), baked light (aL, aK: see housebake.py; stored as square roots) */
export const S = { /** 1 = new paint, new roof */ paint: uniform(0), roof: uniform(0), /** lux of the lamps: ceiling, bed, television (with its colour) */ bulb: uniform(0), lamp: uniform(0), tv: uniform(new THREE.Vector3()), /** share of the four baked suns, now */ sun: uniform(new THREE.Vector4()), /** the room's light by day is lifted: an eye in a room opens further than our film does */ lift: uniform(2.2), /** by how much the bake was made larger to fit into bytes */ gain: uniform(new THREE.Vector2(6, 3)), clock: uniform(0), was: uniform(0), /** 1 = somebody lies under the blanket */ sleep: uniform(0) };
const SORT = { cloth: 1, paint: 6, tarp: 7, rust: 9, curtain: 10, plaid: 11 };
const WOODMEAN = vec3(.122, .098, .077);
export interface Pics { a: THREE.DataArrayTexture; n: THREE.DataArrayTexture; tiles: number }
/** light in the room, from what was baked: irradiance */
const roomLight = (): N => { const a = attribute('aL', 'vec4'), b = attribute('aK', 'vec4'), l = varying(a.mul(a)), k = varying(b.mul(b)), sun = l.y.mul(S.sun.x).add(l.z.mul(S.sun.y)).add(l.w.mul(S.sun.z)).add(k.x.mul(S.sun.w)); return vec3(ROOM.sky).mul(l.x.div(S.gain.x)).mul(S.lift).add(vec3(U.sunColor).mul(vec3(1, .88, .70)).mul(sun.mul(Math.PI).div(S.gain.y)).mul(S.lift.mul(.8))).add(vec3(1, .70, .40).mul(k.y.mul(S.bulb).mul(U.unit))).add(vec3(1, .62, .30).mul(k.z.mul(S.lamp).mul(U.unit))).add(vec3(S.tv).mul(k.w).mul(U.unit)); };
export function houseMaterial(P: Pics, room: boolean) {
  const m = new THREE.MeshStandardNodeMaterial(), c = attribute('aC', 'vec4'), q = attribute('aM', 'vec4'), lay = int(c.w.mul(255).add(.5)), tint = varying(c.xyz.mul(c.xyz).mul(4)), par = varying(q.xyz), sort = int(q.w.mul(255).add(.5)), is = (n: number) => sort.equal(n), T = uv(), a = texture(P.a, T).depth(lay), nr = texture(P.n, T).depth(lay), P0 = positionGeometry, h = a.a.sub(.376).div(.624).clamp(0, 1);
  const isPaint = is(SORT.paint), isRust = is(SORT.rust), siding = lay.equal(1), big = mx_noise_float(vec3(P0.x.mul(1.1), P0.y.mul(2.3), P0.z.mul(1.1)));
  const bare = texture(P.a, vec2(select(siding, T.y.mul(.78), T.x), select(siding, T.x.mul(.9), T.y))).depth(int(0));
  const parts = shade(P, room, { a, nr, h, tint, par, siding, isPaint, isRust, is, bare, big, T });
  m.colorNode = parts.col; m.roughnessNode = parts.ro; m.metalnessNode = parts.me;
  const xy = nr.xy.mul(2).sub(1).mul(vec2(1, -1)), flat = select(isPaint, mix(float(.9), float(.35), S.paint), float(1)); m.normalNode = normalMap(vec3(xy.mul(flat).mul(.5).add(.5), sqrt(max(float(1).sub(dot(xy, xy)), .04)).mul(.5).add(.5)));
  /* the blanket lies over whoever lies in the bed: a low hill along both legs, up to the ribs (his legs lay on top of it before) */
  if (room) { const y0 = 2.75, dx = P0.x.add(2.38), z = P0.z, along = smoothstep(1.95, 2.12, z).mul(smoothstep(3.62, 3.40, z)), feet = smoothstep(2.42, 2.22, z), knee = smoothstep(.16, .0, abs(z.sub(2.62))), mid = (TSL as N).exp(dx.div(.055).pow2().negate()), H = float(.80).add(feet.mul(.035)).add(knee.mul(.03)).sub(mid.mul(.028).mul(smoothstep(3.0, 2.8, z))), top = mix(float(.56), H, smoothstep(.46, .16, abs(dx))).add(y0), rise = max(top.sub(P0.y), 0).mul(along).mul(S.sleep).mul(select(varying(q.w).mul(255).add(.5).floor().equal(SORT.plaid), 1, 0));
    m.positionNode = P0.add(vec3(0, rise, 0)); const lifted = varying(rise) as N, fv = normalize((TSL as N).cross((TSL as N).dFdx((TSL as N).positionView), (TSL as N).dFdy((TSL as N).positionView))) as N; m.normalNode = normalize(mix(m.normalNode as N, fv.mul((TSL as N).sign(dot(fv, positionViewDirection))), smoothstep(.0, .05, lifted).mul(.75))); }
  if (room) (m as N).roomNode = roomLight(); else { const l = attribute('aL', 'vec4'); m.aoNode = varying(l.x.mul(l.x)); }
  m.name = room ? 'house.room' : 'house'; return m;
}
/** colour, roughness, metal of a dot, each on its own (the graph shares what they have in common) */
function shade(P: Pics, room: boolean, g: N) {
  const { a, nr, h, tint, par, siding, isPaint, isRust, is, bare, big, T } = g, lum = dot(a.rgb, vec3(.3, .6, .1)), wear = par.z, v = Fn(() => {
    const col = a.rgb.mul(tint).toVar(), ro = nr.b.mul(par.x).toVar();
    TSL.If(isPaint, () => { const w = wear.add(big.mul(.22)).mul(S.paint.mul(.93).oneMinus()), hh = select(siding, h.mul(.75).add(bare.a.sub(.376).mul(.4)), h), k = smoothstep(w.sub(.05), w.add(.05), hh), rim = smoothstep(w.add(.05), w.add(.16), hh), body = select(siding, mix(a.rgb.mul(tint), tint.mul(vec3(.20, .245, .245)), S.paint.mul(.8)), tint.mul(WOODMEAN).mul(bare.g.mul(1.6).add(.84))); col.assign(mix(bare.rgb.mul(vec3(1.12, 1.08, 1.03)), body.mul(mix(float(.80), float(1), rim)), k)); ro.assign(mix(float(.92), float(.62), k)); })
      .ElseIf(isRust, () => { const sheet = par.y.greaterThan(.3), r = texture(P.a, select(sheet, T.mul(vec2(.9, .085)).add(.31), T.mul(1.9).add(.2))).depth(int(4)), w = wear.add(big.mul(.16)).mul(S.roof.mul(select(sheet, .9, 0)).oneMinus()), hh = r.a.sub(.376).div(.624).mul(.6).add(h.mul(.4)), k = select(sheet, smoothstep(w.sub(.26), w.add(.24), hh), smoothstep(w.mul(.42).sub(.05), w.mul(.42).add(.05), hh)), rust = mix(vec3(.115, .042, .017), vec3(.30, .125, .048), lum.mul(1.7).add(big.mul(.35)).clamp(0, 1)); col.assign(mix(rust, mix(vec3(.38, .37, .35).mul(tint).mul(lum.mul(.5).add(.55)), a.rgb.mul(tint), .35), k)); ro.assign(mix(float(.93), ro.mul(.8).max(.38), k)); })
      .ElseIf(is(SORT.plaid), () => { const u = T.mul(.45 / .23), band = (x: N, o: number, w: number) => smoothstep(w, w * .55, abs(fract(x.add(o)).sub(.5))); const l = band(u.x, 0, .16).mul(.40).add(band(u.y, 0, .16).mul(.40)), t = band(u.x, .5, .045).add(band(u.y, .5, .045)); col.mulAssign(mix(float(1), float(.42), l)); col.assign(mix(col, vec3(.42, .13, .05).mul(lum.add(.35)), t.mul(.42).min(.7))); })
      .ElseIf(is(SORT.tarp), () => { const f = smoothstep(.15, .8, big.mul(.5).add(.5).add(h.sub(.5).mul(.3))).mul(wear); col.assign(mix(col, vec3(dot(col, vec3(.3, .5, .2))).mul(1.7).add(.03), f.mul(.6))); ro.assign(.52); });
    if (!room) { const l = attribute('aL', 'vec4'), open = varying(l.x.mul(l.x)), up = (normalWorld as N).y.clamp(0, 1).mul(.7).add(.3), w = (U.wet as N).mul(smoothstep(.45, .8, open)).mul(up); col.mulAssign(mix(float(1), select(par.y.greaterThan(.3), .8, .55), w)); ro.assign(mix(ro, ro.mul(.45).max(.16), w)); }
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
export function meshMaterial() { const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), f = abs(dot(normalView, positionViewDirection)), hole = (TSL as N).length((positionGeometry as N).xy.sub(vec2(-.31, 1.42)).mul(vec2(1, .42))).add(mx_noise_float((positionGeometry as N).mul(30)).mul(.02)); m.colorNode = vec3(.05, .052, .05); m.roughnessNode = float(.8); m.opacityNode = mix(float(.62), float(.20), f).mul(smoothstep(.045, .055, hole)); m.name = 'house.mesh'; return m; }
/** a lit bulb or shade: how many candela per square metre */
export function glowMaterial(col: [number, number, number], n: number, on: N) { const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = vec3(.75, .72, .65); m.roughnessNode = float(.3); m.emissiveNode = vec3(...col).mul(nits(n)).mul(on); m.name = 'house.glow'; return m; }
/** the picture tube: lines, a dark rim, a bright one's glow on dusty glass */
export function tubeMaterial(pic: THREE.Texture, on: N) { const m = new THREE.MeshPhysicalNodeMaterial(), q = uv(), r = q.sub(.5), b = q.add(r.mul(dot(r, r)).mul(.10)), t = texture(pic, b).rgb, line = sin(b.y.mul(240 * Math.PI)).mul(.10).add(.90), rim = smoothstep(.5, .44, max(abs(r.x), abs(r.y))), roll = sin(b.y.mul(3).sub(U.time.mul(1.7))).mul(.05).add(1); m.colorNode = vec3(.018, .021, .02); m.roughnessNode = float(.12); m.emissiveNode = t.mul(line).mul(rim).mul(roll).mul(nits(mix(float(900), float(130), U.night))).mul(on).add(vec3(.5, .6, .7).mul(nits(1.2)).mul(on)); m.name = 'house.tube'; return m; }
void Fn; void cameraViewMatrix; void min; void cos;
