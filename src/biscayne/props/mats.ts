import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
// the node types are looser than the library's own typings know
const { Fn, attribute, cameraViewMatrix, cos, cross, dFdx, dFdy, dot, float, fract, If, int, interleavedGradientNoise, length, log2, max, min, mix, normalize, positionLocal, positionPrevious, positionWorld, pow, saturate, screenCoordinate, select, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4, varying, uniformArray, cameraPosition, normalView, abs, floor, atan, mod, sqrt, specularColor, specularColorBlended, specularF90 } = TSL as any;
import { nits } from '../gfx/surface';
/** The materials of everything that stands about. One material per family; what differs comes with the vertex and the instance.
 *  instance: iA = place xyz + size, iQ = turn (quaternion), iC = four numbers (plants: seed, lean m, lean heading, extra trunk m; hard things: own colour rgb, own number) */
type N = any;
/** counts frames, so that dithered edges are a new pattern each time and melt in the history */
export const frameNo = uniform(0);
/** the wind's clock now and one frame ago (own ones: the two must belong together exactly, or every leaf is smeared by the joined frames) */ export const clockNow = uniform(0) as any, clockWas = uniform(0) as any;
/** where the player's car is: leaves between it and the eye melt away */ export const carAt = uniform(new THREE.Vector3(0, -1e4, 0)) as any;
const iA = attribute('iA', 'vec4') as N, iQ = attribute('iQ', 'vec4') as N, iC = attribute('iC', 'vec4') as N, aN = attribute('aN', 'vec4') as N, aC = attribute('aC', 'vec4') as N, aW = attribute('aW', 'vec4') as N, aUv = attribute('uv', 'vec2') as N;
const turn = (v: N, q: N) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
export const dither = (): N => fract((interleavedGradientNoise(screenCoordinate.xy) as N).add(frameNo.mul(.61803)));
/** which distances a level is for: [in from, in to, out from, out to]; set per mesh in userData.fade */
const band = uniform(new THREE.Vector4(-1, 0, 1e6, 1e6 + 1)).onObjectUpdate(({ object }: any) => object.userData.fade) as N;
/** two neighbouring levels share the same noise the other way round: together they always cover the thing exactly */
const inBand = (centre: N): N => { const d = varying(length(centre.xz.sub(U.eye.xz))) as N, n = dither(); return smoothstep(band.x, band.y, d).greaterThan(n).and(smoothstep(band.z, band.w, d).lessThanEqual(n)); };

/** the engine lights every material; what it wants to know of leaves is the colour of the sun that comes through (thinNode, see ENGINE.md) */
type Leafy = THREE.MeshStandardNodeMaterial & { thinNode: N; sunAt?: N };
/** how much a surface mirrors, by itself: a crown hides most of the sheen of its leaves in its own depth, and with the full .04 every lit card turned grey-white */
const sheen = (m: THREE.MeshStandardNodeMaterial, f0: N) => { (m as any).setupSpecular = () => { const c = vec3(1).mul(f0); specularColor.assign(c); specularColorBlended.assign(c); specularF90.assign(float(f0).mul(9)); }; };
/** a level of a tree goes over into the next within this share of its distance, on either side */ export const TREE_SOFT = .055;

/** how wide one dot of the picture is a metre away (sys/props.ts) */ export const dotWide = uniform(.0019) as any;
/** palms: half the width of a leaflet of this level */ const halfWide = uniform(0).onObjectUpdate(({ object }: any) => object.userData.half ?? 0) as N;
/** a palm leaflet's corner (aW.x holds the way across it, see lib.ts) */ const isBlade = aC.w.lessThan(.002).and(aUv.y.lessThan(.031)).and(aW.x.greaterThan(.002)).and(aW.x.lessThan(.997)) as N;
/** where a plant's vertex is at a moment: grown, leaning, in the wind. `wide`: palm leaflets are drawn at least two and a half dots wide (one dot was not enough: at speed the bright sky between them still washed the crown out) */
const sway = (time: N, wide = false): N => {
  const tf = select(isBlade, 1, aW.x) as N, W = U.wind as N, ws = length(W).mul(.35).add(.35), wd = W.div(length(W).add(.01)), ph = iC.x.mul(6.283).add(iA.x.mul(.21)).add(iA.z.mul(.17)); let p: N = positionLocal.add(vec3(0, iC.w.mul(tf), 0)).mul(iA.w);
  if (wide) { const n = normalize(aN.xyz), a = aW.x.mul(255).sub(1).div(252).sub(.5).mul(6.28318), t1 = normalize(select(abs(n.y).greaterThan(.9), vec3(0, n.z, n.y.negate()), vec3(n.z.negate(), 0, n.x))), side = mod(aUv.y.mul(2048).sub(2), 20), s = step(13, side).sub(step(side, 5)), far = length(iA.xyz.add(vec3(0, positionLocal.y, 0)).sub(U.eye)), more = max(0, far.mul(dotWide).mul(1.25).sub(halfWide.mul(iA.w))); p = p.add(select(isBlade, t1.mul(cos(a)).add(cross(n, t1).mul(sin(a))).mul(s.mul(more)), vec3(0))); }
  p = turn(p, iQ);
  const curve = pow(tf, float(1.7)), gust = sin(time.mul(.41).add(iA.x.mul(.021)).sub(iA.z.mul(.027))).mul(.45).add(.75).mul(ws), a = aW.y.mul(iA.w), fp = aW.z.mul(6.283).add(ph);
  const slow = sin(time.mul(1.05).add(ph)).mul(.5).add(.7), bob = sin(time.mul(1.9).add(fp)), side = sin(time.mul(1.37).add(fp.mul(1.7))), shiver = sin(time.mul(6.2).add(fp.mul(5)).add(positionLocal.y.mul(9)).add(positionLocal.x.mul(7)));
  const push = curve.mul(iA.w).mul(.13).mul(gust).mul(slow).add(a.mul(.14).mul(gust).mul(side.mul(.45).add(.7)));
  return p.add(vec3(wd.x.mul(push).add(cos(iC.z).mul(iC.y).mul(curve)), bob.mul(a).mul(.10).mul(gust).add(shiver.mul(aW.w).mul(.009).mul(gust)), wd.y.mul(push).add(sin(iC.z).mul(iC.y).mul(curve))).add(vec3(wd.y.negate(), 0, wd.x).mul(shiver.mul(aW.w).mul(.008).mul(gust)))).add(iA.xyz);
};
// the wind's own motion is told to the history only for the nearest level; further off it is less than a dot a frame
const plantPlace = Fn((_: any, b: any) => { const p = sway(clockNow, true).toVar(); if (b.needsPreviousData()) { const q = vec3(p).toVar(); If(band.x.lessThan(40), () => { q.assign(sway(clockWas, true)); }); positionPrevious.assign(q); } return p; });
const turned = () => varying(turn(aN.xyz.mul(2).sub(0).mul(.5), iQ)) as N;

/** `solid`: nothing is cut out or faded, so the graphics card may skip what is hidden (much faster): for plants made of real blades, away from the edges of their level */
export function plantMaterial(leaf: THREE.Texture, leafN: THREE.Texture, bark: THREE.Texture, barkN: THREE.Texture, solid_ = false) {
  const m = new THREE.MeshStandardNodeMaterial() as Leafy; m.side = THREE.DoubleSide; const lay = varying(aC.w.mul(255)) as N, big8 = lay.sub(8).abs().lessThan(.5), isLeaf = lay.lessThan(1.5).or(big8), spray = lay.greaterThan(.5), uv = aUv as N, seed = varying(iC.x) as N, tint = aC.rgb.mul(aC.rgb);
  // which picture, and how fine: worked out once by hand, a little finer than the chip would (the joined frames smooth it), so only the picture that is needed is read
  const gx = dFdx(uv).toVar(), gy = dFdy(uv).toVar(), L = int(select(big8, 2, lay.add(.5).clamp(0, 1))), LB = int(select(lay.greaterThan(8.5), 6, lay.sub(1.5).clamp(0, 5))), g = gx.mul(2048), h = gy.mul(2048), lod = max(0, log2(max(dot(g, g), dot(h, h)).add(1e-6)).mul(.5).sub(.75)).toVar(), gb = gx.mul(vec2(512, 1024)), hb = gy.mul(vec2(512, 1024)), lodB = max(0, log2(min(dot(gb, gb), dot(hb, hb)).mul(.5).add(max(dot(gb, gb), dot(hb, hb)).mul(.5)).add(1e-6)).mul(.5).sub(.4));
  const t = (texture(leaf, uv) as N).depth(L).level(lod), bk = (texture(bark, uv) as N).depth(LB).level(lodB);
  // no two neighbours the same green: a slow drift from blue-green to sun-bleached
  const r1 = fract(seed.mul(7.13)), r2 = fract(seed.mul(3.71)), who = mix(vec3(.84, .92, .92), vec3(1.16, 1.06, .82), r1).mul(r2.mul(.36).add(.82)), bw = r2.mul(.4).add(.8);
  /* (the smaller levels of the picture hold black where it is clear: their colour is a share, like their alpha) */ const own = t.rgb.div(mix(1, t.a.max(.4).mul(1.35), lod.mul(.5).clamp(0, 1))); const alb = select(isLeaf, own.mul(tint).mul(who).mul(select(spray, 1.12, 1.2)), bk.rgb.mul(tint).mul(bw)), ao = varying(aN.w) as N;
  m.colorNode = vec4(alb.mul(ao.mul(.6).add(.4)), 1);
  const nt = (texture(leafN, uv) as N).depth(L).level(lod.sub(1).max(0)), nb = (texture(barkN, uv) as N).depth(LB).level(lodB.sub(1).max(0)), Ng = turned(), V = normalize(U.eye.sub(positionWorld)) as N;
  // leaves show their face to whoever looks; the picture's own bumps are laid on with the slope of its uv
  const nWorld = Fn(() => { const n = normalize(Ng).toVar(), flip = dot(n, V).lessThan(0); n.assign(select(isLeaf.and(flip), n.negate(), n)); const q1 = dFdx(positionWorld), q2 = dFdy(positionWorld), s1 = gx, s2 = gy, T = q1.mul(s2.y).sub(q2.mul(s1.y)), B = q2.mul(s1.x).sub(q1.mul(s2.x)), k = float(1).div(sqrt(max(dot(T, T), dot(B, B))).add(1e-9)), b = select(isLeaf, nt.xy, nb.xy).mul(2).sub(1).mul(vec2(1, -1)); const big = select(isLeaf, select(spray, lod.mul(-.22).add(1.1).max(.25), .7), float(1.25)); return normalize(n.add(T.mul(b.x).add(B.mul(b.y)).mul(k).mul(big))); })();
  m.normalNode = (cameraViewMatrix as N).mul(vec4(nWorld, 0)).xyz; sheen(m, select(isLeaf, select(spray, float(.014), float(.03)), float(.03))); m.roughnessNode = select(isLeaf, select(spray, .72, .52).add(r1.mul(.1)), nb.z.mul(.35).add(.6)).sub(U.wet.mul(.18)); m.metalnessNode = float(0); m.aoNode = select(isLeaf, ao.mul(.6).add(.5), ao.mul(.85).add(.15));
  m.thinNode = select(isLeaf, alb.mul(select(alb.g.greaterThan(alb.r.mul(.95)), select(spray, vec3(.92, 1.06, .40), vec3(1.7, 1.75, .75)), vec3(1.4, 1.1, 1.2))).mul(nt.z).mul(ao.mul(.7).add(.3)), vec3(0));
  // a spray of leaves seen from its thin edge gives its flatness away: its leaves go one by one (blots about as large as a leaf decide which first), never dot by dot
  const face = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))) as N, slant = abs(dot(face, V)) as N, blot = sin(uv.x.mul(190)).mul(sin(uv.y.mul(170).add(uv.x.mul(60)))).mul(.5).add(.5) as N, edge = select(spray.and(isLeaf), smoothstep(-.05, .05, slant.sub(blot.mul(.22).add(.16))), float(1));
  // the rim of a leaf is hard; half covered is where it ends at every level of the picture (measured: the covered share stays the same down to 32 dots), only a little of the frames' noise softens it
  const ns = fract(dither().add(.37)) as N, w = lod.mul(.03).add(.03).clamp(.03, .13), cover = select(isLeaf, smoothstep(float(.5).sub(w), float(.5).add(w), t.a.mul(lod.mul(.05).add(1)).mul(edge)), float(1)) as N;
  // leaves right before the eye, or between the eye and the car, are let go
  const rel = (positionWorld as N).sub(U.eye), ax = (carAt as N).sub(U.eye), al = saturate(dot(rel, ax).div(dot(ax, ax).add(.01))).min(.92), clear = min(smoothstep(.5, 1.9, length(rel)), select(dot(ax, ax).lessThan(400), smoothstep(.5, 1.25, length(rel.sub(ax.mul(al)))), 1));
  if (!solid_) { m.maskNode = inBand(iA).and(cover.greaterThan(ns.mul(.96).add(.02))).and(select(isLeaf, clear, 1).greaterThan(dither())); m.maskShadowNode = select(isLeaf, t.a, 1).greaterThan(.42); } m.positionNode = plantPlace(); m.castShadowPositionNode = Fn(() => sway(clockNow))();
  return m;
}

/** far away: a picture of the whole tree, taken from six sides, that turns with the eye. Drawn for every tree of the map at once; the near ones fold away */
export function farMaterial(col: THREE.Texture, nor: THREE.Texture, cells: number[][] /* column, row, half width, height, metres where the picture takes over, height of the trunk */) {
  const m = new THREE.MeshStandardNodeMaterial() as Leafy; m.side = THREE.DoubleSide; const c = attribute('position', 'vec3') as N, aP = uniformArray(cells.map((c) => new THREE.Vector4(c[0], c[1], c[2], c[3])), 'vec4').element(int(iQ.x.add(.5))) as N /* cell column, row of its first picture, half width, height; which tree it is rides in iQ.x */, N6 = 6;
  const trunk = uniformArray(cells.map((c) => c[5]), 'float').element(int(iQ.x.add(.5))) as N, yaw = atan(iQ.y, iQ.w).mul(2), build = (toward: N) => { const d = normalize(vec3(toward.x, 0, toward.z)), right = vec3(d.z, 0, d.x.negate()), y = c.y.mul(aP.w), tf = min(1, y.div(trunk)); /* stretched and leaning exactly as in `sway` */ return right.mul(c.x.mul(aP.z).mul(iA.w)).add(vec3(0, y.add(iC.w.mul(tf)).mul(iA.w), 0)).add(vec3(cos(iC.z), 0, sin(iC.z)).mul(iC.y).mul(pow(tf, float(1.7)))).add(iA.xyz).add(d.mul(.4)); };
  const eye = (U.eye as N).sub(iA.xyz), dist = length(eye.xz), starts = uniformArray(cells.map((c) => c[4]), 'float').element(int(iQ.x.add(.5))) as N, gone = step(starts.mul(1 - TREE_SOFT * 1.15), dist);
  m.positionNode = Fn((_: any, b: any) => { const p = mix(iA.xyz.sub(vec3(0, 60, 0)), build(eye), gone); if (b.needsPreviousData()) positionPrevious.assign(p); return p; })(); m.castShadowPositionNode = Fn(() => mix(iA.xyz.sub(vec3(0, 60, 0)), build(U.sunDir), gone.mul(step(dist, 460))))();
  const cell = (dir: N, k: N) => { const a = fract(atan(dir.x, dir.z).sub(yaw).div(6.28318)).mul(N6), i = mod(floor(a.add(k)), N6); return vec2(aP.x.add(i).add(c.x.mul(.5).add(.5)).div(12), aP.y.add(float(1).sub(c.y)).div(8)); };
  const n = dither(), u0 = varying(cell(eye, float(0))) as N, u1 = varying(cell(eye, float(1))) as N, fr = varying(fract(fract(atan(eye.x, eye.z).sub(yaw).div(6.28318)).mul(N6))) as N, uv = select(smoothstep(.40, .60, fr).greaterThan(fract(n.mul(7.3))), u1, u0), sx = dFdx(u0), sy = dFdy(u0), t = (texture(col, uv) as N).grad(sx, sy), q = (texture(nor, uv) as N).grad(sx, sy); // (the two sides are mixed dot by dot: the slope must come from one of them, or the mips go wild)
  const seed = varying(iC.x) as N, r1 = fract(seed.mul(7.13)), r2 = fract(seed.mul(3.71)), who = mix(vec3(.84, .92, .92), vec3(1.16, 1.06, .82), r1).mul(r2.mul(.36).add(.82)); m.colorNode = vec4(t.rgb.mul(who).mul(1.08), 1); m.aoNode = float(.68);
  const d = normalize(varying(vec3(eye.x, 0, eye.z))) as N, nx = q.x.mul(2).sub(1), ny = q.y.mul(2).sub(1), nz = sqrt(max(0, float(1).sub(nx.mul(nx)).sub(ny.mul(ny)))), wn = vec3(d.z, 0, d.x.negate()).mul(nx).add(vec3(0, ny, 0)).add(d.mul(nz)).add(vec3(0, .25, 0)); m.normalNode = (cameraViewMatrix as N).mul(vec4(normalize(wn), 0)).xyz; m.roughnessNode = float(.8); sheen(m, float(.012)); m.metalnessNode = float(0); m.thinNode = t.rgb.mul(who).mul(vec3(.66, .80, .29)).mul(q.z);
  /* the shadow falls from a picture that faces the sun, this one faces the eye: both stand on the same trunk, so one half lay in the other's shade, cut off by a ruler. Ask for the shade as if every dot stood on a plane that faces the sun too, just before its own tree */
  const S = (U.sunDir as N), Sh = length(S.xz).max(.2), here = build(eye) as N; m.sunAt = (positionWorld as N).add(S.mul(varying(iC.y.add(3).sub(dot(here.sub(iA.xyz).xz, S.xz.div(Sh))).div(Sh)))); m.maskNode = smoothstep(.36, .64, t.a).greaterThan(fract(n.add(.37)).mul(.96).add(.02)).and(smoothstep(varying(starts.mul(1 - TREE_SOFT)), varying(starts.mul(1 + TREE_SOFT)), varying(dist)).greaterThan(dither())); m.maskShadowNode = t.a.greaterThan(.4); return m;
}
/** the surface's normal with a picture's bumps laid on, using the slope of its uv over the screen */
const bumped = Fn(([n, uv, b]: any) => { const q1 = dFdx(positionWorld), q2 = dFdy(positionWorld), s1 = dFdx(uv), s2 = dFdy(uv), T = q1.mul(s2.y).sub(q2.mul(s1.y)), B = q2.mul(s1.x).sub(q1.mul(s2.x)), k = float(1).div(sqrt(max(dot(T, T), dot(B, B))).add(1e-9)); return normalize(n.add(T.mul(b.x).add(B.mul(b.y)).mul(k))); });

/** numbers of the glowing parts (hard.py G) */
const GLOW = { lamp: 1, red: 2, yellow: 3, green: 4, hand: 5, walk: 6, ad: 7, cabin: 8, navred: 9, navgreen: 10, anchor: 11, screen: 12, pool: 13, glass: 14, cloth: 15, tail: 16, bulb: 17, flag: 18 };
/** everything made by hand: metal, wood, plastic, cloth, signs, adverts, lamps, boats. iC = own colour (lamps: colour of the light; signs: x = second name) and the thing's own number (signals: 0 red 1 yellow 2 green; names and adverts: which) */
export function hardMaterial(tex: THREE.Texture, texN: THREE.Texture, signs: THREE.Texture, ads: THREE.Texture, names: THREE.Texture, solid_ = false) {
  const m = new THREE.MeshStandardNodeMaterial(); m.side = THREE.DoubleSide; const lay = varying(aC.w.mul(255)).add(.5).floor() as N, code = varying(aW.z.mul(255)).add(.5).floor() as N, uv = aUv as N, own = varying(iC) as N, is = (n: number) => code.sub(n).abs().lessThan(.5);
  const bob = uniform(0).onObjectUpdate(({ object }: any) => object.userData.bob ?? 0) as N;
  const where = (time: N): N => { let p: N = positionLocal.mul(iA.w); const c = aW.z.mul(255), W = U.wind as N, ws = length(W).mul(.12), ph = iA.x.add(iA.z.mul(1.7)), q = aW.w;
    // flags roll out from the pole; canvas only trembles
    const f = step(17.5, c).mul(step(c, 18.5)), wave = sin(q.mul(7.5).sub(time.mul(5.2)).add(ph)).mul(.17).add(sin(q.mul(13).sub(time.mul(8.3)).add(ph).add(p.y.mul(2))).mul(.05)).mul(q.sqrt()), cl = step(14.5, c).mul(step(c, 15.5)); p = p.add(vec3(f.mul(q.mul(q)).mul(-.12), f.mul(q.mul(q)).mul(-.32).add(cl.mul(sin(time.mul(2.3).add(ph).add(p.x.mul(1.4)))).mul(.012).mul(ws.add(.4))), f.mul(wave)));
    // boats at their moorings: slow heave, a little roll and nod
    const a = sin(time.mul(.71).add(ph)).mul(bob), b = sin(time.mul(.53).add(ph.mul(1.3))).mul(bob); p = p.add(vec3(p.y.mul(a).mul(-1), p.x.mul(a).add(p.z.mul(b).mul(.4)).add(sin(time.mul(.93).add(ph.mul(.7))).mul(bob).mul(2.2)), 0)); return turn(p, iQ).add(iA.xyz); };
  m.positionNode = Fn((_: any, b: any) => { if (b.needsPreviousData()) positionPrevious.assign(where(clockWas)); return where(clockNow); })(); m.castShadowPositionNode = Fn(() => where(clockNow))();
  const cell = (id: N): N => { const i = floor(id.add(.5)), st = vec2(mod(i, 12).add(uv.x).div(12), floor(i.div(12)).add(uv.y).mul(38 / 2048)), hw = vec2(i.sub(1000).add(uv.x).div(4), uv.y.mul(592).add(1456).div(2048)); return select(i.lessThan(999.5), st, hw); }, adCell = (id: N): N => { const i = floor(id.add(.5)); return select(i.lessThan(7.5), vec2(mod(i, 2).add(uv.x).div(2), floor(i.div(2)).add(uv.y).mul(300 / 2048)), vec2(i.sub(8).add(uv.x).mul(341 / 2048), uv.y.mul(512).add(1200).div(2048))); };
  const gx = dFdx(uv), gy = dFdy(uv), L = int(lay.clamp(0, 15)), t = (texture(tex, uv) as N).depth(L).grad(gx, gy), q = (texture(texN, uv) as N).depth(L).grad(gx, gy), isPic = lay.greaterThan(31.5), nm = cell(select(lay.greaterThan(34.5), own.x, own.w)), big = select(own.w.greaterThan(999.5).and(lay.lessThan(33.5)), vec2(.25, 592 / 2048), vec2(1 / 12, 38 / 2048)), ac = adCell(own.w), abig = select(own.w.lessThan(7.5), vec2(.5, 300 / 2048), vec2(341 / 2048, .25));
  const sg = (texture(signs, uv) as N).grad(gx, gy).rgb, na = (texture(names, nm) as N).grad(gx.mul(big), gy.mul(big)).rgb, ad = (texture(ads, ac) as N).grad(gx.mul(abig), gy.mul(abig)).rgb, pic = select(lay.lessThan(32.5), sg, select(lay.sub(34).abs().lessThan(.5), ad, na)), vc = aC.rgb.mul(aC.rgb), base = mix(vc, own.rgb, varying(aW.w).mul(step(code, 17.5)));
  const wear = float(1).sub(t.a).mul(2), ao = varying(aN.w) as N, big2 = (texture(tex, positionWorld.xz.add(positionWorld.y).mul(.21)) as N).depth(int(0)).r; // slow stains, larger than one tile
  const hard = mix(base.mul(t.rgb.div(.8)), vec3(.20, .13, .085), wear.mul(.75)).mul(mix(float(1), big2.mul(.55).add(.56), select(lay.sub(5).abs().lessThan(.5), .22, 1))); const alb = select(isPic, pic.mul(vc), hard); m.colorNode = vec4(alb.mul(ao.mul(.4).add(.6)), 1);
  (m as Leafy).thinNode = select(is(GLOW.cloth).or(is(GLOW.flag)), alb.mul(.5), vec3(0)); // sun through canvas
  const N0 = turned(), V = normalize(U.eye.sub(positionWorld)) as N, n = select(dot(N0, V).lessThan(-.02), N0.negate(), N0), nb = bumped(normalize(n), uv, select(isPic, vec2(0), q.xy.mul(2).sub(1).mul(vec2(1.1, -1.1)))); m.normalNode = (cameraViewMatrix as N).mul(vec4(nb, 0)).xyz;
  const up = saturate(nb.y), wet = (U.wet as N).mul(up.mul(.5).add(.5)); m.roughnessNode = aW.y.add(select(isPic, 0, q.z.sub(.5))).add(wear.mul(.3).mul(select(isPic, 0, 1))).sub(wet.mul(.25)).clamp(.04, 1); m.metalnessNode = aW.x.mul(select(isPic, 0, float(1).sub(wear.mul(.7)))); m.aoNode = ao.mul(.9).add(.1);
  // what shines, and when
  const nt = U.night as N, st = own.w, flash = step(.5, fract((U.time as N).mul(1.0))), E = (c: N, k: any): N => vec3(...(c as [number, number, number])).mul(k); let e: N = vec3(0);
  const put = (id: number, v: N) => { e = select(is(id), v, e); };
  put(GLOW.lamp, own.rgb.mul(nt.mul(own.w)).mul(nits(9000))); put(GLOW.red, E([1, .06, .02], step(st, .5)).mul(nits(9000))); put(GLOW.yellow, E([1, .48, .02], step(.5, st).mul(step(st, 1.5))).mul(nits(9000))); put(GLOW.green, E([.03, 1, .46], step(1.5, st).mul(step(st, 2.5))).mul(nits(6500)));
  put(GLOW.hand, E([1, .26, .04], sg.r.mul(select(st.lessThan(.5), 1, select(st.greaterThan(1.5), flash, 0)))).mul(nits(6000))); put(GLOW.walk, E([.88, .96, 1], sg.r.mul(select(st.sub(1).abs().lessThan(.5), 1, 0))).mul(nits(6000))); put(GLOW.ad, ad.mul(nits(nt.mul(-90).add(170)))); put(GLOW.cabin, E([1, .68, .38], nt).mul(nits(26))); put(GLOW.navred, E([1, .05, .03], nt).mul(nits(2500))); put(GLOW.navgreen, E([.05, 1, .3], nt).mul(nits(2200))); put(GLOW.anchor, E([1, .92, .8], nt).mul(nits(6000))); put(GLOW.screen, E([.5, .75, .3], 1).mul(nits(120))); put(GLOW.pool, E([.05, .55, .9], nt).mul(nits(700))); put(GLOW.bulb, vc.mul(nt).mul(nits(1600))); m.emissiveNode = e;
  const see = select(is(GLOW.glass), select(lay.sub(15).abs().lessThan(.5), step(.42, t.r), /* a wine glass: its bright rims and the sun's glint are there, the rest is clear air (a share of the dots showed as a chequered pattern) */ max(step(abs(dot(normalize(N0), V)), .42), step(.985, dot(V.negate().sub(normalize(N0).mul(dot(normalize(N0), V.negate()).mul(2))), U.sunDir)))), 1), dark = select(is(GLOW.hand), step(.5, st).mul(step(st, 1.5)).lessThan(.5), select(is(GLOW.walk), st.sub(1).abs().lessThan(.5), true)); // the unlit picture of a walk signal lies behind the lit one
  const rel = (positionWorld as N).sub(U.eye), ax = (carAt as N).sub(U.eye), al = saturate(dot(rel, ax).div(dot(ax, ax).add(.01))).min(.92), clear = min(smoothstep(.5, 1.7, length(rel)), select(dot(ax, ax).lessThan(400), smoothstep(.7, 1.3, length(rel.sub(ax.mul(al)))).mul(.85).add(.15), 1)); // canvas right before the eye, or between it and the car, melts away like leaves do
  if (!solid_) { m.maskNode = inBand(iA).and(see.greaterThan(.5)).and(dark).and(select(is(GLOW.cloth), clear, 1).greaterThan(dither())); m.maskShadowNode = select(is(GLOW.glass), false, true); } return m;
}
export { iA, iQ, iC, aN, aC, aW, aUv, turn, turned, inBand, band };
