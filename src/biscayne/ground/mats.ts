import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { KIND } from '../ctx';
import { ripples } from '../gfx/surface';
import { SURF, tools, type Kit } from './kit';
import { seaDist, swash } from './sea';
import { WALL } from './types';
/** The five looks of the ground: `road` (asphalt, bridge decks, car parks), `hard` (pavements, kerbs, walls, pavers, planks), `soft` (grass, sand, soil, pools), `paint` (markings) and `decal` (covers, patches, cracks); `far` for the simple mesh miles away.
 *  Everything is worked out from the place in the world, so tiles meet without seams. Colours are linear, tones checked against photographs of Miami. */
type N = any; const { Fn, If, attribute, abs, cameraViewMatrix, clamp, cross, dot, exp, float, floor, fract, fwidth, length, mat3, max, min, mix, normalize, positionWorld, pow, select, sin, smoothstep, step, texture, uniformArray, varying, vec2, vec3, vec4, interleavedGradientNoise, screenCoordinate, textureLoad, ivec2, int, positionLocal, Discard } = TSL as any;
const C = (r: number, g: number, b: number) => vec3(r, g, b);
const toView = (v: N): N => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz), lum = (c: N): N => dot(c, vec3(.2126, .7152, .0722));
const nk = () => attribute('nk', 'vec4'), kindOf = (): N => varying(nk().w.mul(127)).add(.5).floor();
/** mean tone of every KIND (what is left of a surface from far away) */
export const TONE: [number, number, number][] = [[.118, .114, .106], [.33, .315, .285], [.40, .365, .335], [.42, .405, .37], [.075, .098, .028], [.52, .47, .385], [.098, .095, .09], [.36, .28, .23], [.20, .195, .18], [.20, .165, .115], [.06, .30, .36], [.45, .405, .33], [.24, .205, .165], [.40, .37, .325], [.085, .10, .035], [.4, .4, .4], [.42, .405, .37]];
/** what the aerial photograph shows on average where each KIND lies (linear), so that it can be used as a change of tone */
const PHOTO: [number, number, number][] = [[.42, .42, .40], [.42, .42, .40], [.42, .41, .39], [.45, .44, .42], [.20, .24, .13], [.74, .70, .62], [.42, .42, .41], [.45, .43, .40], [.48, .48, .47], [.40, .39, .35], [.2, .5, .55], [.55, .62, .58], [.3, .32, .3], [.45, .44, .40], [.22, .25, .15], [.45, .44, .42], [.45, .44, .42]];
export const kindTone = (() => { let a: N, b: N; return { tone: (k: N): N => (a ??= uniformArray(TONE.map((c) => new THREE.Vector3(...c)), 'vec3')).element(int(k)), photo: (k: N): N => (b ??= uniformArray(PHOTO.map((c) => new THREE.Vector3(...c)), 'vec3')).element(int(k)) }; })();
/** the ground as it looks from afar: half the tone of its kind changed by the photograph, half the photograph itself. Every surface turns into this with distance, and the simple mesh is nothing else, so the change is not seen */
const afar = (T: ReturnType<typeof tools>, k: N, bias = 0): N => { const a = T.photo(bias).toVar(), q = a.div(kindTone.photo(k)), l = lum(q); return mix(kindTone.tone(k).mul(mix(vec3(l), q, .75).clamp(.45, 1.55)), a.mul(a).mul(.62), .5); };
const FAR0 = 110, FAR1 = 540;

interface Look { c: N; r: N; /** the surface, bumps and all, and the plain plane it lies on (world) */ n: N; flat: N; T: ReturnType<typeof tools>; /** 0 glazed .. 1 thirsty: how much it darkens when wet */ porosity: number | N; /** how readily water stands on it */ puddle?: number | N; /** height of the bumps 0..1 */ h?: N; /** 0..1 water that lies there anyway */ pool?: N; /** 0..1 blades: water runs down between them, wet grass is dark and never a mirror */ blades?: N }
/** works the surface out once (inside one function, so that branches are allowed), puts rain on it and hands colour, roughness and normal to the material.
 *  The rain is that of gfx/surface.ts wetSurface(), written again here because that one asks the material for its normal, which is only being made */
function finish(m: THREE.MeshStandardNodeMaterial, body: () => Look) {
  const all = Fn(() => { const o = body(), { P, noise } = o.T, cc = vec3(o.c).toVar(), rr = float(o.r).toVar(), nn = vec3(o.n).toVar(), por = float(o.porosity).toVar(), pu = float(o.puddle ?? 0).toVar(), hh = float(o.h ?? .5).toVar(), up = smoothstep(.9, .985, o.flat.y).toVar();
    If(U.wet.greaterThan(.004), () => {
      const w = U.wet.mul(mix(float(.55), float(1), o.flat.y.clamp(0, 1))).toVar(), a = noise(38, .17), b = noise(9.7, .53), level = a.r.mul(.62).add(b.g.mul(.28)).add(noise(2.1).b.mul(.1)), lim = mix(float(.94), float(.42), U.wet.mul(pu).clamp(0, 1)), pool = smoothstep(lim, lim.add(.11), level).mul(smoothstep(.02, .25, U.wet)).mul(up).mul(step(.01, pu)).add(smoothstep(.45, .85, hh.oneMinus()).mul(U.wet).mul(up).mul(.3)).clamp(0, 1).toVar();
      const wetc = cc.mul(mix(float(1), mix(float(.82), float(.40), por), w)), l = lum(wetc), c1 = mix(vec3(l), wetc, w.mul(por).mul(.18).add(1)).toVar(); cc.assign(mix(c1, c1.mul(.7), pool).max(0)); if (o.blades) pool.mulAssign(float(o.blades).oneMinus()); const film = mix(rr, rr.mul(o.blades ? mix(float(.40), float(.88), o.blades) : .40).max(.14).add(noise(.37).r.sub(.5).mul(.10)), w); rr.assign(mix(film, float(.025), pool));
      const rip = ripples(P).mul(pool.mul(.5).add(.035)).mul(up).mul(smoothstep(.02, .2, U.rain)); nn.assign(normalize(mix(nn, o.flat, w.mul(up).mul(por).mul(o.blades ? float(o.blades).oneMinus().mul(.62) : .62)))); nn.assign(normalize(mix(nn, vec3(0, 1, 0), pool.mul(.96)).add(vec3(rip.x, 0, rip.y).mul(.35)))); });
    if (o.pool) nn.assign(normalize(mix(nn, vec3(0, 1, 0), o.pool))); return mat3(cc, toView(nn), vec3(rr, 0, 0)); })().toVar() as N;
  m.colorNode = vec4(all.element(0), 1); m.normalNode = normalize(all.element(1)); m.roughnessNode = clamp(all.element(2).x, .03, 1);
}
const beachSide = (P: N): N => smoothstep(1650, 1750, P.x); // Miami Beach, as against the mainland and the islands

/** fallen leaves, twigs, sometimes a scrap of paper: `much` 0..1 = how thickly they lie. rgb = colour, a = cover. One look a dot: a second layer cost more than it showed */
const leaves = (T: ReturnType<typeof tools>, much: N): N => { const o = vec4(0).toVar(); If(T.eye.lessThan(19).and(much.greaterThan(.004)), () => { const s = .155; { const q = T.rot(T.P, float(.6)).div(s) as N, h = T.h2(floor(q)) as N, h2 = fract(h.mul(71.7)) as N, h3 = fract(h.mul(517.3)) as N, an = h2.mul(6.283) as N, v = T.rot(fract(q).sub(vec2(h2, h3).mul(.44).add(.28)), an) as N, scrap = step(.965, h3) as N;
  /* a leaf is pointed at both ends and has a rib; paper has corners */ const len = mix(float(.17), float(.27), h3) as N, leaf = v.y.abs().add(v.x.mul(v.x).div(len).mul(.42)).sub(len.mul(mix(float(.30), float(.42), h2))) as N, sq = max(v.x.abs().sub(.19), v.y.abs().sub(.13)) as N, w = float(.03).add(T.eye.mul(.0045 * .19 / s)) as N, a = smoothstep(w, w.negate(), select(scrap.greaterThan(.5), sq, max(leaf, v.x.abs().sub(len)))).mul(step(h, much.mul(select(scrap.greaterThan(.5), .6, 1.35)))) as N;
  const c = mix(mix(vec3(.20, .115, .045), vec3(.30, .21, .085), h2), mix(vec3(.085, .062, .038), vec3(.13, .16, .045), step(.55, fract(h.mul(31.1)))), step(.52, h3)) as N, cc = mix(c.mul(smoothstep(.0, .035, v.y.abs()).mul(.3).add(.7)), vec3(.56, .55, .51), scrap) as N; o.assign(vec4(cc, a)); } o.a.mulAssign(smoothstep(19, 11, T.eye)); }); return o; };
export function roadMat(k: Kit) {
  const m = new THREE.MeshStandardNodeMaterial(); finish(m, () => { const T = tools(k), { P, eye, here } = T, K = kindOf(), rd = varying(attribute('road', 'vec2')) as N, Ng = normalize(varying(nk().xyz)) as N, bridge = K.equal(KIND.bridge) as N, lot = K.equal(KIND.parking) as N;
  const A = T.mapA(), B = T.mapB(), n1 = T.noise(171), n2 = T.noise(37, .3), n3 = T.noise(7.3, .7), d = select(bridge, 3, mix(float(3), A.r, here)).toVar() as N, onMap = here.mul(select(bridge, 0, 1)) as N, brake = B.g.mul(onMap).toVar() as N;
  const l = select(bridge, fract(rd.x.div(3.6)).sub(.5).abs().mul(3.6), mix(float(1.4), A.g, here)).toVar() as N, along = rd.y as N;
  const a = T.surf(SURF.asphalt, undefined, undefined, undefined, n2.a) as N, near = smoothstep(55, 6, eye).toVar() as N;
  // age of the street: bleached almost to concrete in the sun, darker where it was laid anew
  const age = clamp(n1.r.mul(.75).add(n2.r.mul(.35)).add(beachSide(P).mul(.16)), 0, 1) as N, fresh = smoothstep(.70, .74, n1.g.add(n2.g.sub(.5).mul(.06))).mul(select(lot, .4, .8)) as N, tone = mix(float(.095), float(.185), age).mul(mix(float(1), float(.52), fresh)).mul(select(lot, .82, 1)).toVar() as N;
  // laid in strips a lane wide, each on another day, and cut open again for pipes: long patches with a rim of tar, darker while they are young
  const lane_ = floor(rd.x.div(3.45).add(.5)).toVar() as N, strip = T.h2(vec2(lane_, floor(along.div(83).add(T.h2(vec2(lane_, 3)))))).toVar() as N, own = onMap.mul(select(lot, 0, 1)).toVar() as N; tone.mulAssign(mix(float(1), strip.mul(.26).add(.86), own));
  const cutQ = vec2(along.div(19), lane_) as N, ch = T.h2(floor(cutQ).add(vec2(.5, 9))).toVar() as N, ch2 = fract(ch.mul(91.3)) as N, ch3 = fract(ch.mul(613.7)) as N, cx = fract(cutQ.x).sub(.5).mul(19).sub(ch2.sub(.5).mul(5)) as N, cy = rd.x.sub(lane_.mul(3.45)).sub(ch3.sub(.5).mul(1.5)) as N, cd = max(cx.abs().sub(mix(float(.6), float(6), ch3.mul(ch2))), cy.abs().sub(mix(float(.35), float(1.05), ch2))).add(n3.a.sub(.5).mul(.07)).toVar() as N, cw = fwidth(cd).max(.006) as N;
  const has = step(.72, ch).mul(own).mul(smoothstep(.5, .1, B.a)).toVar() as N, cut = smoothstep(cw, cw.negate(), cd).mul(has).toVar() as N, cutRim = smoothstep(cw.add(.034), .018, cd.abs()).mul(has).mul(smoothstep(80, 45, eye)).toVar() as N; tone.mulAssign(mix(float(1), select(fract(ch.mul(37.9)).lessThan(.78), mix(float(.50), float(.80), fract(ch.mul(371.9))), 1.17), cut));
  const rough = a.c.mul(mix(float(1), n3.r.mul(.22).add(.89), .9)) as N, c = mix(rough, pow(rough, vec3(1.25)), fresh).mul(tone).mul(mix(vec3(1.0, .985, .945), vec3(.96, .985, 1.02), fresh)).toVar() as N, r = mix(float(.90), a.r.mul(.25).add(.66), .8).toVar() as N;
  // bridge decks: grey concrete with grooves across and joints
  const deck = K.equal(KIND.bridge).toVar() as N, gro = sin(along.mul(180)).mul(near).mul(.06) as N; c.assign(mix(c, a.c.mul(.35).add(.65).mul(mix(float(.19), float(.27), n2.r)).mul(vec3(1, .985, .94)).mul(gro.add(1)), select(deck, .85, 0)));
  // where the wheels run the stones are polished and darkened with rubber; oil drips down the middle
  const streak = T.noise(23, .11) as N, /* where many turning lanes cross, no single track is left: only an even, darker polish */ cross_ = smoothstep(.15, .7, B.a).mul(onMap).toVar() as N, tr = mix(exp(l.sub(.84).div(.27).pow2().negate()), .34, cross_.mul(.88)).mul(n3.g.mul(.5).add(.6)).toVar() as N, oil = mix(exp(l.div(.36).pow2().negate()), .10, cross_.mul(.9)).mul(smoothstep(.30, .8, streak.r.mul(.6).add(n3.b.mul(.4)))).mul(brake.mul(.55).add(.62)).toVar() as N, drops = smoothstep(.71, .76, T.noise(1.9, .4).g).mul(mix(exp(l.div(.5).pow2().negate()), .2, cross_)).mul(brake.mul(.5).add(.2)).mul(near) as N;
  c.mulAssign(float(1).sub(tr.mul(brake.mul(.26).add(B.a.mul(onMap).mul(.18)).add(streak.g.mul(.18)).add(.13))).sub(oil.mul(.5)).sub(drops.mul(.5)).max(.2)); r.subAssign(tr.mul(.17).add(oil.mul(.18)).add(drops.mul(.2)));
  // cracks of an old street: along the seams between the lanes, and nets of fine ones where it has aged most; tar was poured into some
  const jag = T.noise(2.9, .37) as N, old = smoothstep(.42, .72, n1.r.mul(.55).add(n2.b.mul(.5))).mul(fresh.oneMinus()).mul(onMap).toVar() as N, seamD = l.sub(1.62).add(jag.r.sub(.5).mul(.22)) as N, seamC = T.line(seamD, .014).mul(smoothstep(.42, .55, streak.b)).mul(cross_.oneMinus()) as N, tarC = smoothstep(.055, .04, seamD.add(.02).abs()).mul(smoothstep(.60, .64, streak.b)).mul(smoothstep(90, 50, eye)).mul(cross_.oneMinus()) as N;
  const net = max(T.line(jag.g.sub(.5).add(n3.a.sub(.5).mul(.35)), .008), T.line(jag.b.sub(.52).add(n3.g.sub(.5).mul(.3)), .007)).mul(smoothstep(.52, .70, n3.b.mul(.45).add(n2.g.mul(.6)))) as N;
  const crack = max(seamC, net).mul(old).toVar() as N; c.mulAssign(crack.mul(-.62).add(1)); c.assign(mix(c, vec3(.018).add(a.c.mul(.006)), tarC.mul(old.mul(.6).add(.4)).mul(onMap).mul(.85))); r.assign(mix(r, .5, tarC.mul(onMap).mul(.7)));
  c.assign(mix(c, vec3(.022, .021, .02), cutRim.mul(.6))); r.assign(mix(r, .55, cutRim.mul(.6)));
  // stains, pale dust, darker damp-looking areas
  c.mulAssign(mix(float(.86), float(1.1), n2.b)); c.mulAssign(mix(float(1), float(.8), smoothstep(.72, .86, n3.a).mul(smoothstep(.4, .7, n1.a))));
  // concrete gutter along the kerb, joints every three metres, dirt and sand gathered in it
  const pan = smoothstep(.472, .462, d).mul(step(-.02, d)).mul(onMap).toVar() as N, cc = T.surf(SURF.concrete) as N, jt = T.line(fract(along.div(3.05)).sub(.5).mul(3.05), .012) as N, seam = smoothstep(.013, .003, d.sub(.468).abs()).mul(onMap).mul(near) as N;
  const gutter = cc.c.mul(mix(float(.24), float(.36), n2.g)).mul(vec3(1, .965, .89)).mul(jt.mul(-.6).add(1)) as N; c.assign(mix(c, gutter, pan)); c.mulAssign(seam.mul(-.5).add(1)); r.assign(mix(r, .86, pan));
  const drift = smoothstep(.38, .9, n3.b.mul(.6).add(n2.a.mul(.55))) as N, dirt = smoothstep(.55, .02, d.add(n3.r.sub(.5).mul(.3))).mul(step(-.05, d)).mul(onMap).mul(drift.mul(.75).add(.22)) as N; c.assign(mix(c, mix(vec3(.10, .078, .052), vec3(.34, .29, .215), beachSide(P).mul(smoothstep(2500, 3000, P.x))).mul(cc.c), dirt.mul(.72)));
  // soil washed onto drives and alleys from the grass beside them
  const so = B.r.sub(.5).mul(6.4) as N, wash = smoothstep(.8, 0, so.add(n3.a.sub(.5).mul(1.2))).mul(onMap).mul(select(bridge, 0, 1)) as N; c.assign(mix(c, vec3(.13, .105, .07).mul(cc.c), wash.mul(.5)));
  // leaves: thick in the gutter where the last rain left them, few on the lanes, where the wheels blow them away
  const lf = leaves(T, smoothstep(.62, .12, d).mul(smoothstep(.35, .7, n3.b.mul(.6).add(n2.a.mul(.5)))).mul(.42).add(smoothstep(1.9, .5, d).mul(.035)).mul(onMap).add(select(lot, .018, .004))) as N; c.assign(mix(c, lf.rgb, lf.a)); r.assign(mix(r, .8, lf.a));
  // joints of the decks
  const ej = T.line(fract(along.div(26)).sub(.5).mul(26), .05) as N; c.assign(mix(c, vec3(.025), ej.mul(select(deck, .9, 0))));
  const flat = tr.mul(.45).add(oil.mul(.3)) as N, bump = mix(a.n.mul(float(1).sub(flat)), cc.n.mul(.5), pan) as N, fadeN = smoothstep(70, 12, eye).mul(.8).add(.2) as N; const n = normalize(Ng.add(vec3(bump.x, 0, bump.y).mul(fadeN)));
  c.assign(mix(c, afar(T, K, 1), smoothstep(FAR0, FAR1, eye)));
  return { T, flat: Ng, c, r, n, porosity: .8, puddle: mix(float(.62), float(1.25), smoothstep(1.3, .2, d).mul(onMap)).mul(tr.mul(.25).add(1)), h: a.h.mul(near) }; }); m.name = 'ground road'; return m;
}

export function hardMat(k: Kit) {
  const m = new THREE.MeshStandardNodeMaterial(); finish(m, () => { const T = tools(k), { P, W, eye, here } = T, K = kindOf(), Ng = normalize(varying(nk().xyz)) as N, up = step(.7, Ng.y).toVar() as N, level = step(.7, Ng.y.abs()) as N;
  const A = T.mapA(), B = T.mapB(), ang = T.turn().toVar() as N, n1 = T.noise(149, .2), n2 = T.noise(31, .6), n3 = T.noise(6.1, .1), d = mix(float(-9), A.r, here).toVar() as N, near = smoothstep(50, 6, eye).toVar() as N;
  // upright faces are papered along the wall and down it
  const t = normalize(vec3(Ng.z, 0, Ng.x.negate()).add(vec3(0, 0, 1e-5))) as N, wu = dot(W, t) as N, uv = mix(vec2(wu, W.y.negate()), P, level).toVar() as N, dx = TSL.dFdx(uv).toVar() as N, dy = TSL.dFdy(uv).toVar() as N;
  const bend = (v: N): N => normalize(Ng.add(mix(t.mul(v.x).add(vec3(0, -1, 0).mul(v.y)), vec3(v.x, 0, v.y), level)));
  const beach = beachSide(P).toVar() as N, a = T.surf(SURF.concrete, uv, dx, dy, n2.a) as N; a.c.assign(mix(vec3(lum(a.c)), a.c, .4)); const bump = a.n.toVar() as N, c = vec3(.4).toVar() as N, r = a.r.mul(.2).add(.72).toVar() as N;
  // squares: parallel to the kerb where there is one, else to the street
  const q = P.sub(floor(P.div(256)).mul(256).add(128)) as N, ro = T.rot(q, ang).toVar() as N, ga = normalize(vec2(T.mapA(vec2(.6, 0)).r.sub(A.r), T.mapA(vec2(0, .6)).r.sub(A.r)).add(1e-5)) as N, ax = T.rot(ga, ang) as N, xAcross = ax.x.abs().greaterThan(ax.y.abs()) as N, byKerb = smoothstep(-5.6, -5.2, d) as N;
  const across = select(xAcross, ro.x, ro.y) as N, alongC = select(xAcross, ro.y, ro.x).toVar() as N, off = mix(across, d.negate().sub(.17), step(.5, byKerb)).toVar() as N, isWalk = K.equal(KIND.sidewalk).or(K.equal(KIND.path)) as N, size = select(isWalk, 1.52, 3.05) as N;
  const cell = vec2(floor(off.div(size)), floor(alongC.div(size))) as N, h = T.h2(cell.add(floor(P.div(256)).mul(7))) as N, jx = T.line(fract(off.div(size).add(.5)).sub(.5).mul(size), .011) as N, jz = T.line(fract(alongC.div(size).add(.5)).sub(.5).mul(size), .011) as N, joint = max(jx, jz).mul(up).mul(here).toVar() as N;
  // concrete: Miami Beach pours its pavements pink, the mainland plain grey; every slab has aged its own way
  const pinkZone = beach.mul(smoothstep(.36, .46, n1.r.add(smoothstep(2500, 2750, P.x).mul(.5)))).toVar() as N, slab = mix(vec3(.385, .37, .335), vec3(.385, .285, .262), select(K.equal(KIND.sidewalk), pinkZone.mul(mix(float(.75), float(1), h)), 0)) as N; const plain = mix(vec3(.30, .29, .262), vec3(.37, .355, .32), n1.g) as N;
  c.assign(select(isWalk, slab, plain).mul(mix(float(.80), float(1.10), h).mul(up).add(up.oneMinus())).mul(a.c));
  // here and there a slab was poured anew: paler, not pink, or a darker one from another lorry
  const h9 = T.h2(cell.mul(1.37).add(41)) as N, anew = step(.965, h9).mul(up).mul(here).mul(select(isWalk, 1, 0)) as N; c.assign(mix(c, a.c.mul(mix(vec3(.30, .285, .255), vec3(.47, .455, .41), step(.985, h9))), anew.mul(.62))); c.assign(select(K.equal(KIND.path), c.mul(vec3(1.02, .97, .87)), c));
  // grime: dark runs, tree and foot dirt, old gum
  const g1 = smoothstep(.35, 1, n3.r.mul(.55).add(n2.g.mul(.55))) as N; c.mulAssign(g1.mul(-.2).add(1)); c.mulAssign(mix(float(.94), float(1.05), n3.b));
  const gq = P.div(.31) as N, gc = floor(gq) as N, gh = T.h2(gc) as N, go = vec2(fract(gh.mul(57.3)), fract(gh.mul(91.7))).mul(.6).add(.2) as N, gum = smoothstep(.055, .04, length(fract(gq).sub(go)).sub(fract(gh.mul(13.1)).mul(.02))).mul(step(.82, fract(gh.mul(7.77)))).mul(select(isWalk, 1, 0)).mul(up).mul(smoothstep(26, 8, eye)) as N; c.mulAssign(gum.mul(-.6).add(1));
  // black algae where it stays damp, what was spilt, dirt that gathers along the joints
  const damp_ = smoothstep(.50, .86, n2.b.mul(.5).add(n3.a.mul(.38)).add(n1.b.mul(.22))).mul(up).toVar() as N; c.mulAssign(mix(vec3(1), vec3(.60, .60, .575), damp_.mul(.85).mul(a.h.mul(.5).add(.6)).clamp(0, 1)));
  const sq = P.div(2.3) as N, sh1 = T.h2(floor(sq).add(3)) as N, so1 = fract(sq).sub(vec2(fract(sh1.mul(37.1)), fract(sh1.mul(83.3))).mul(.5).add(.25)) as N, spill = smoothstep(.02, -.05, length(so1.mul(vec2(1, fract(sh1.mul(7.1)).add(.8)))).sub(fract(sh1.mul(17.9)).mul(.13).add(.05)).add(n3.g.sub(.5).mul(.16))).mul(step(.62, sh1)).mul(select(isWalk, 1, 0)).mul(up).mul(smoothstep(60, 30, eye)) as N; c.mulAssign(spill.mul(mix(float(-.16), float(-.42), fract(sh1.mul(29.3)))).add(1)); r.subAssign(spill.mul(.08));
  const jd = min(fract(off.div(size).add(.5)).sub(.5).abs(), fract(alongC.div(size).add(.5)).sub(.5).abs()).mul(size) as N; c.mulAssign(smoothstep(.16, .0, jd.add(n3.r.sub(.5).mul(.1))).mul(up).mul(here).mul(near).mul(select(isWalk, -.17, -.08)).add(1));
  c.mulAssign(joint.mul(-.55).add(1));
  // broken lines of hair cracks across some slabs
  const ck = T.line(T.noise(3.7, .35).b.sub(.5).add(T.noise(1.3).r.sub(.5).mul(.12)), .0035) as N; c.mulAssign(ck.mul(step(.72, h)).mul(near).mul(up).mul(-.5).add(1));
  // pavers
  If(K.equal(KIND.paver), () => { const u = T.rot(q, ang), gx = T.rot(T.gx, ang), gy = T.rot(T.gy, ang), red = beach.oneMinus().mul(step(.45, n1.a)), b = T.surf(SURF.brick, u, gx, gy), p = T.surf(SURF.pavers, u, gx, gy), tone = mix(vec3(.43, .36, .30), vec3(.46, .42, .36), n2.r); c.assign(mix(p.c.mul(tone), b.c.mul(vec3(.30, .12, .085)), red).mul(g1.mul(-.3).add(1))); r.assign(mix(p.r, b.r, red).mul(.4).add(.5)); bump.assign(T.unrot(mix(p.n, b.n, red), ang)); joint.assign(0); });
  // the Lincoln Road mall: black and white bands of terrazzo, turned at every block of paving, as laid in 1960
  If(P.y.add(1498).abs().lessThan(16).and(P.x.greaterThan(1897)).and(P.x.lessThan(2811)).and(up.greaterThan(.5)).and(K.equal(KIND.concrete).or(K.equal(KIND.path)).or(K.equal(KIND.paver))), () => { const u = vec2(P.x, P.y.add(1498)) as N, bl = floor(u.div(vec2(18.3, 8))) as N, along = step(.62, T.h2(bl)) as N, v = mix(u.x, u.y, along).div(2.13) as N, fv = fract(v) as N, aa = fwidth(v).max(1e-4).toVar() as N, band = smoothstep(aa.negate(), aa, fv.sub(.5).abs().sub(.25)).toVar() as N; band.assign(mix(band, .5, smoothstep(.3, .9, aa))); c.assign(mix(vec3(.045, .045, .047), vec3(.50, .485, .45), band).mul(a.c.mul(.4).add(.6)).mul(g1.mul(-.25).add(1))); r.assign(r.mul(.75)); joint.assign(0); });
  If(K.equal(KIND.wood), () => { const u = T.rot(q, ang), p = T.surf(SURF.planks, u, T.rot(T.gx, ang), T.rot(T.gy, ang)); c.assign(p.c.mul(mix(vec3(.23, .19, .15), vec3(.32, .30, .27), n2.r))); r.assign(p.r.mul(.4).add(.5)); bump.assign(T.unrot(p.n, ang)); joint.assign(0); });
  // kerbs, and the concrete of bridges and walls
  If(K.equal(KIND.curb).or(K.equal(WALL)), () => { const kerb = select(K.equal(WALL), 0, 1).mul( smoothstep(-.5, -.35, d)).mul(step(d, .06)).mul(here).toVar() as N, s = T.surf(SURF.stained, uv, dx, dy, n2.b), runs = T.noise(17, .3) as N;
    const streaks = (texture(k.noise) as N).sample(vec2(wu.div(5), W.y.div(41))).r as N, wall = s.c.mul(.25).add(a.c.mul(.75)).mul(mix(vec3(.33, .32, .295), vec3(.41, .395, .36), n1.b)).mul(smoothstep(.45, .85, streaks).mul(up.oneMinus()).mul(-.45).add(1)).mul(runs.r.mul(.2).add(.9)) as N;
    const kj = T.line(fract(alongC.div(3.05)).sub(.5).mul(3.05), .012) as N, seg = floor(alongC.div(9.15)) as N, sh = T.h2(vec2(seg, floor(P.x.add(P.y).div(97)))) as N, corner = smoothstep(.5, .62, B.g) as N, yel = max(step(.93, sh), corner.mul(step(.35, sh))).mul(kerb) as N, red = step(sh, .05).mul(kerb).mul(beach.oneMinus()) as N;
    const worn = smoothstep(.50, .62, a.h.mul(.55).add(n3.g.mul(.5)).add(up.mul(smoothstep(-.06, .0, d)).mul(.22))).toVar() as N, kc = a.c.mul(mix(vec3(.36, .345, .31), vec3(.43, .415, .375), n2.b)).toVar() as N; kc.assign(mix(kc, mix(vec3(.60, .38, .035), vec3(.42, .055, .04), red.sub(yel).max(0)).mul(a.c.mul(.35).add(.65)).mul(n3.r.mul(.35).add(.75)), max(yel, red).mul(worn.oneMinus())));
    const scuff = smoothstep(.62, .95, (texture(k.noise) as N).sample(vec2(wu.div(2.3), W.y.mul(1.7))).b).mul(up.oneMinus()) as N; kc.mulAssign(scuff.mul(-.45).add(1)); kc.mulAssign(smoothstep(-.08, .07, d).mul(up.oneMinus()).mul(-.22).add(1)); kc.mulAssign(kj.mul(-.5).add(1)); c.assign(mix(wall, kc, kerb)); bump.assign(mix(s.n.mul(.7), a.n, kerb)); joint.assign(0); });
  // leaves blow against the kerb and lie about under trees
  const lf = leaves(T, up.mul(here).mul(smoothstep(-1.5, -.15, d).mul(smoothstep(.45, .8, n3.b.mul(.6).add(n2.a.mul(.5)))).mul(.12).add(smoothstep(.55, .85, n2.r.mul(.6).add(n3.g.mul(.4))).mul(.085)).add(.006))) as N; c.assign(mix(c, lf.rgb, lf.a)); r.assign(mix(r, .8, lf.a));
  // dark wet foot of the quays, green slime just above the water
  const tide = smoothstep(.62, .3, W.y.add(n3.r.sub(.5).mul(.22))) as N; c.mulAssign(mix(vec3(1), vec3(.34, .36, .28), tide)); r.assign(mix(r, .35, tide.mul(.7)));
  bump.assign(bump.mul(smoothstep(60, 10, eye).mul(.8).add(.2)).add(0)); c.assign(mix(c, afar(T, K, 1), smoothstep(FAR0, FAR1, eye).mul(up))); const n = bend(bump);
  return { T, flat: Ng, c, r, n, porosity: .62, puddle: select(K.equal(KIND.curb).or(K.equal(WALL)), 0, .42), h: a.h.mul(near).mul(.7) }; }); m.name = 'ground hard'; return m;
}

export function softMat(k: Kit) {
  const m = new THREE.MeshStandardNodeMaterial(); finish(m, () => { const T = tools(k), { P, W, eye, here } = T, K = kindOf(), Ng = normalize(varying(nk().xyz)) as N, B = T.mapB(), n1 = T.noise(131, .5), n2 = T.noise(29, .2), n3 = T.noise(5.3, .8), near = smoothstep(60, 8, eye).toVar() as N;
  const c = vec3(0).toVar() as N, r = float(.9).toVar() as N, b2 = vec2(0).toVar() as N, h = float(.5).toVar() as N, film = float(0).toVar() as N, isSand = K.equal(KIND.sand).or(K.equal(KIND.wetsand)).toVar() as N, so = mix(float(-3), B.r.sub(.5).mul(6.4), here).negate().toVar() as N; // metres from the nearest hard edge
  If(isSand, () => {
    const s = seaDist(P).negate().toVar() as N, a = T.surf(SURF.trodden, undefined, undefined, undefined, n2.a) as N, rp = T.surf(SURF.ripples, undefined, undefined, undefined, n2.g) as N, beach = step(2500, P.x) as N, inland = select(beach.greaterThan(.5), s, 60).toVar() as N;
    const damp = smoothstep(13, 6.5, inland.add(n2.r.sub(.5).mul(4.5)).add(n3.r.sub(.5).mul(1.1))).toVar() as N, blown = smoothstep(.55, .72, n1.r.mul(.6).add(n2.b.mul(.5))).mul(damp.oneMinus()) as N;
    // lanes that the lifeguards' trucks and the sand cleaners leave, parallel to the sea
    const way = T.noise(1100, .2).g.sub(.5).mul(34).add(n1.g.sub(.5).mul(1.6)).toVar() as N, lane = (at: number, w: number): N => { const v = inland.sub(at).add(way) as N; return smoothstep(w + .22, w + .12, v.abs()).mul(smoothstep(w - .22, w - .12, v.abs())); }, tyre = max(lane(47, .82), max(lane(52.5, .82), lane(29, .82))).mul(beach).mul(smoothstep(.25, .45, n2.r)).toVar() as N, tread = sin(P.y.mul(44).add(inland.mul(9))).mul(.5).add(.5) as N, comb = sin(inland.mul(25)).mul(smoothstep(.62, .7, n1.a)).mul(smoothstep(14, 24, inland)).mul(damp.oneMinus()) as N;
    // feet: the scan once more, turned and 1.7 times as large, takes turns with the first, and there is a lot of traffic in some places and hardly any in others
    const cs = .7986, sn = .6018, tu = (v: N): N => vec2(v.x.mul(cs).add(v.y.mul(sn)), v.y.mul(cs).sub(v.x.mul(sn))).div(1.73) as N, a2 = T.surf(SURF.trodden, tu(P), tu(T.gx), tu(T.gy)) as N, pick = smoothstep(.38, .62, n3.g.mul(.7).add(n2.a.mul(.3))) as N, busy = smoothstep(.30, .78, n1.b.mul(.5).add(n2.r.mul(.35)).add(n3.b.mul(.2))).toVar() as N;
    a.c.assign(mix(a.c, a2.c, pick)); a.n.assign(mix(a.n, vec2(a2.n.x.mul(cs).sub(a2.n.y.mul(sn)), a2.n.x.mul(sn).add(a2.n.y.mul(cs))), pick)); const ah = mix(a.h, a2.h, pick) as N, soft = busy.mul(.72).add(.28).toVar() as N; a.c.assign(mix(vec3(1), a.c, soft.mul(.8))); a.n.mulAssign(soft);
    // the soft hollows between: slopes of a slow noise, half a metre to three metres wide
    const hx = T.noise(8.3, .15), hy = (texture(k.noise) as N).sample(P.div(8.3).add(vec2(.15, .15 + .011))).grad(T.gx.div(8.3), T.gy.div(8.3)) as N, hz = (texture(k.noise) as N).sample(P.div(8.3).add(vec2(.15 + .011, .15))).grad(T.gx.div(8.3), T.gy.div(8.3)) as N, hol = vec2(hz.r.sub(hx.r), hy.r.sub(hx.r)).mul(-1.15).add(vec2(hz.g.sub(hx.g), hy.g.sub(hx.g)).mul(-.6)) as N;
    const nn = mix(a.n, rp.n.mul(.8), blown).mul(damp.mul(-.82).add(1)).mul(tyre.mul(-.6).add(1)) as N; b2.assign(nn.mul(.95).add(hol.mul(damp.mul(-.7).add(1)))); b2.x.addAssign(comb.mul(.16).mul(near)); b2.y.addAssign(tyre.mul(tread.sub(.5)).mul(.5).mul(near));
    const hh = mix(mix(float(.55), ah, soft), rp.h, blown) as N; h.assign(hh); c.assign(mix(vec3(.47, .425, .345), vec3(.575, .53, .445), n2.b.mul(.5).add(hh.mul(.5))).mul(mix(a.c, rp.c, blown).mul(.75).add(.25)).mul(tyre.mul(tread.mul(.12).add(.06)).negate().add(1)));
    // shells and dark crumbs, then the line of weed the last tide left
    const cq = P.div(.23) as N, cc0 = floor(cq) as N, ch = T.h2(cc0) as N, crumb = smoothstep(.10, .05, length(fract(cq).sub(vec2(fract(ch.mul(31.7)), fract(ch.mul(77.1))).mul(.6).add(.2)).mul(vec2(1, mix(float(.6), float(1.8), fract(ch.mul(5.3))))))).mul(step(.80, fract(ch.mul(17.9)))).mul(smoothstep(16, 5, eye)) as N; c.assign(mix(c, mix(vec3(.66, .60, .53), vec3(.14, .10, .07), step(.55, fract(ch.mul(3.3)))), crumb.mul(.7)));
    const wl = inland.sub(8.4).sub(n2.r.sub(.5).mul(4)).sub(n3.g.sub(.5).mul(.7)) as N, weed = smoothstep(.85, .1, wl.abs()).mul(smoothstep(.42, .62, T.noise(1.7, .6).b.mul(.6).add(n3.a.mul(.5)))).mul(beach) as N; c.assign(mix(c, vec3(.085, .052, .022).mul(T.noise(.6).r.add(.4)), weed.mul(.85))); b2.addAssign(T.noise(.45).rg.sub(.5).mul(weed).mul(1.4).mul(near));
    // sand that the sea reaches
    const sw = swash(inland, P.y, U.time).toVar() as N, on = smoothstep(16, 14, inland).mul(beach) as N, soaked = max(damp.mul(.55), sw.z.mul(on)).toVar() as N; c.mulAssign(mix(vec3(1), vec3(.44, .415, .37), soaked)); r.assign(mix(float(.95), mix(float(.60), float(.16), max(sw.z.mul(on), smoothstep(7.5, 2, inland.add(n3.r.sub(.5).mul(1.5))).mul(.7).mul(beach))), max(soaked, damp.mul(beach)))); b2.mulAssign(sw.z.mul(on).mul(-.8).add(1));
    const lace = (texture(k.noise) as N).sample(vec2(P.x.div(1.9).add(n3.r.mul(.2)), P.y.div(2.4))).g as N, fo = smoothstep(lace.oneMinus().mul(.9).add(.05), lace.oneMinus().mul(.9).add(.22), sw.y.mul(1.35)).mul(on) as N; film.assign(smoothstep(.004, .03, sw.x).mul(on)); c.assign(mix(c, vec3(.80, .81, .80), fo.mul(.85))); r.assign(mix(mix(r, .06, film), .6, fo)); film.mulAssign(fo.oneMinus());
    b2.addAssign(T.noise(2.7, .1).rg.sub(.5).mul(film).mul(.10));
  }).ElseIf(K.equal(KIND.water), () => { const w = T.noise(3.1).rg.add((texture(k.noise) as N).sample(P.div(1.7).add(vec2(U.time.mul(.05), U.time.mul(-.04)))).ba).sub(1) as N; c.assign(mix(vec3(.05, .34, .40), vec3(.09, .46, .50), n3.r)); r.assign(.05); b2.assign(w.mul(.09)); film.assign(0); }).Else(() => {
    const g = T.surf(SURF.grass, undefined, undefined, undefined, n2.a) as N, w = T.surf(SURF.withered, undefined, undefined, undefined, n2.g) as N, dirt = K.equal(KIND.dirt) as N, lush = n1.r.mul(.5).add(n2.r.mul(.5)) as N;
    const green = mix(vec3(.105, .118, .036), vec3(.056, .092, .021), lush).mul(mix(vec3(lum(g.c)), g.c, .55)) as N, dry = w.c.mul(mix(vec3(.24, .195, .115), vec3(.185, .15, .098), n2.b)) as N;
    // bare along edges and where people cut corners; clippings and leaves lie on the rest
    const bare = max(smoothstep(.5, .05, so.add(n3.r.sub(.5).mul(.6))).mul(here).mul(.75), smoothstep(.62, .98, n2.b.mul(.45).add(n3.b.mul(.3)).add(n1.b.mul(.3))).mul(.8)) as N, k0 = clamp(select(dirt, 1, bare).add(g.h.oneMinus().sub(.5).mul(.35).mul(bare)), 0, 1).toVar() as N;
    // the dunes behind the beach: sand between the tufts
    const dune = step(2500, P.x).mul(step(P.y, 1300)).mul(smoothstep(196, 178, seaDist(P).negate())).mul(select(dirt, 0, 1)).toVar() as N, tuft = smoothstep(.40, .62, n3.r.mul(.40).add(n2.b.mul(.35)).add(T.noise(1.6, .2).g.mul(.3)).add(g.h.sub(.5).mul(.25))) as N, ph = T.photo(0).toVar() as N, grown = smoothstep(-.035, .03, ph.g.sub(ph.r).add(n3.b.sub(.5).mul(.05))) as N, sandy = dune.mul(tuft.mul(grown).oneMinus()).toVar() as N; /* (the photograph knows where the dune is grown over) */
    c.assign(mix(mix(green, dry, k0), mix(vec3(.47, .425, .345), vec3(.575, .53, .445), n2.b.mul(.5).add(.27)).mul(w.c.mul(.25).add(.75)), sandy)); c.assign(mix(c, c.mul(vec3(1.35, 1.12, 1.0)), dune.mul(sandy.oneMinus()).mul(.7))); c.mulAssign(mix(mix(float(.82), float(1.16), n3.g), 1, sandy)); r.assign(mix(float(.86), .95, k0)); b2.assign(mix(g.n.mul(1.1), w.n, k0)); h.assign(mix(g.h, w.h, k0));
    // weeds in darker clumps, straw-coloured spots, what the mower left, leaves
    const cl = T.noise(2.4, .55) as N, ol = sandy.oneMinus().toVar() as N; c.mulAssign(mix(vec3(1), mix(vec3(.62, .74, .60), vec3(1.42, 1.26, .92), smoothstep(.30, .72, cl.r.mul(.62).add(n3.b.mul(.38)))), ol.mul(.75))); c.assign(mix(c, vec3(.20, .165, .075).mul(g.c), smoothstep(.66, .88, cl.g.mul(.6).add(n2.a.mul(.45))).mul(ol).mul(.55)));
    const lf = leaves(T, ol.mul(smoothstep(.45, .8, n2.r.mul(.55).add(cl.b.mul(.45))).mul(.16).add(.02))) as N; c.assign(mix(c, lf.rgb, lf.a.mul(.85)));
  });
  b2.mulAssign(smoothstep(90, 14, eye).mul(.75).add(.25)); c.assign(mix(c, afar(T, K, 1), smoothstep(FAR0, FAR1, eye))); const n = normalize(Ng.add(vec3(b2.x, 0, b2.y)));
  void W; return { T, flat: Ng, c, r, n, porosity: select(isSand, .75, .4), puddle: select(isSand, 0, .25), pool: film.mul(.75), blades: select(K.equal(KIND.grass).or(K.equal(KIND.median)), 1, 0) }; }); m.name = 'ground soft'; return m;
}

/** thermoplastic markings: thick, chipped where wheels run, the stones showing through */
export function paintMat(k: Kit) {
  const m = new THREE.MeshStandardNodeMaterial(); finish(m, () => { const T = tools(k), { P, eye, here } = T, K = kindOf(), A = T.mapA(), B = T.mapB(), a = T.surf(SURF.asphalt, undefined, undefined, undefined, T.noise(37, .3).a) as N, n1 = T.noise(97, .4), n3 = T.noise(4.3, .2), n4 = T.noise(1.1, .5);
  const l = mix(float(2), A.g, here) as N, tr = exp(l.sub(.84).div(.36).pow2().negate()).mul(here) as N, brick = K.equal(3) as N, green = K.equal(2) as N;
  const base = select(K.equal(1), C(.62, .37, .035), select(green, C(.088, .185, .115), select(brick, C(.27, .10, .075), select(K.equal(4), C(.05, .11, .42), C(.70, .69, .655))))) as N;
  const n5 = T.noise(.47, .3), worn = mix(float(.07), float(.47), n1.r).add(tr.mul(n4.b.mul(.22).add(n3.r.mul(.14)).add(.05))).add(n3.g.sub(.5).mul(.26)).add(n4.r.sub(.5).mul(.24)).add(n5.b.sub(.5).mul(.34)).mul(select(green, .72, 1)).toVar() as N, gone = smoothstep(.36, .92, worn.add(a.h.sub(.5).mul(.62))).toVar() as N;
  // bricks of the crossings
  const ang = T.turn() as N, q = T.rot(P.sub(floor(P.div(256)).mul(256).add(128)), ang) as N, b = T.surf(SURF.brick, q, T.rot(T.gx, ang), T.rot(T.gy, ang)) as N;
  const c = mix(base.mul(a.c.mul(.22).add(.78)), base.mul(b.c), select(brick, .8, 0)).toVar() as N; c.mulAssign(mix(float(1), float(.62), smoothstep(.3, .9, n3.b.mul(.5).add(tr.mul(.45)).add(n4.g.mul(.2))))); c.mulAssign(mix(vec3(1), vec3(.93, .9, .82), n3.r)); c.mulAssign(tr.mul(select(green, .28, .12)).negate().add(1)); c.assign(mix(c, vec3(.13, .125, .115), smoothstep(.45, .95, n3.a.mul(.6).add(n4.b.mul(.4))).mul(.3)));
  const see = gone.mul(smoothstep(140, 60, eye)).mul(select(brick, .25, select(green, .8, 1))) as N; /* worn thin, not torn: a share of the dots goes, which the joined frames make into a film the road shows through. (Cut at one height of the noise the holes were black and hard, and the short dashes of the bicycle lane looked like broken figures) */ Discard(see.greaterThan(interleavedGradientNoise(screenCoordinate.xy.add(fract(U.time.mul(7.3)).mul(64))).mul(.82).add(.14))); c.assign(mix(c, vec3(.11, .107, .10), gone.mul(smoothstep(60, 140, eye)).mul(.45)));
  const n = normalize(vec3(0, 1, 0).add(vec3(a.n.x, 0, a.n.y).mul(.35).mul(smoothstep(60, 10, eye)))) as N; void B; return { T, flat: vec3(0, 1, 0), c, r: float(.58).add(n3.b.mul(.2)), n, porosity: .35, puddle: .5, h: a.h.mul(.6) }; }); m.polygonOffset = true; m.polygonOffsetFactor = -.08; m.polygonOffsetUnits = -1; m.name = "ground paint"; return m;
}

/** covers, grates, patches, cracks */
export function decalMat(k: Kit) {
  const m = new THREE.MeshStandardNodeMaterial(); finish(m, () => { const T = tools(k), { P, eye } = T, uv = varying(attribute('uv', 'vec2')) as N, K = varying(nk().w.mul(127)).add(.5).floor() as N, I = varying(attribute('info', 'vec4')) as N, Ng = normalize(varying(nk().xyz)) as N, dx = TSL.dFdx(uv).toVar(), dy = TSL.dFdy(uv).toVar(), li = int(K) as N;
  const seed = I.x as N, ca = I.y.mul(2).sub(1) as N, sa = I.z.mul(2).sub(1) as N, u2 = select(seed.greaterThan(.5).and(K.greaterThan(6.5)), vec2(uv.x.oneMinus(), uv.y), uv) as N, D = (texture(k.dC) as N).sample(u2).depth(li).grad(dx, dy).rgb.toVar() as N, E = (texture(k.dN) as N).sample(u2).depth(li).grad(dx, dy).toVar() as N;
  const patch = K.equal(5) as N, n2 = T.noise(5.7, .6) as N, c = D.toVar() as N, bump = E.xy.mul(2).sub(1).toVar() as N, r = E.z.toVar() as N;
  If(patch, () => { const a = T.surf(SURF.tar), age = fract(seed.mul(17.3)), rim = mix(lum(D).div(.05).clamp(.3, 1.2), 1, smoothstep(.35, .7, n2.b.mul(.55).add(T.noise(1.3, .7).g.mul(.45))).mul(.8)) as N; c.assign(a.c.mul(mix(vec3(.066, .065, .063), vec3(.112, .109, .102), age)).mul(rim).mul(n2.r.mul(.3).add(.85))); bump.assign(a.n.mul(.9)); r.assign(a.r.mul(.2).add(.72)); }).Else(() => { c.mulAssign(n2.g.mul(.4).add(.8)); });
  /* a patch is cut by hand and its tar was poured from a can: no ruler's corners */ const q = uv.sub(.5).abs().mul(2) as N, ragged = select(patch, smoothstep(1.0, .955, pow(pow(q.x, 9).add(pow(q.y, 9)), 1 / 9).add(T.noise(.9, .2).r.sub(.5).mul(.075)).add(n2.a.sub(.5).mul(.035))), 1) as N; const round = K.lessThan(4.5) as N, thin = K.equal(7).or(K.equal(8)).or(K.equal(9)).or(K.equal(11)) as N, show = E.w.mul(ragged).mul(smoothstep(150, 90, eye)).mul(select(thin, mix(float(.75), float(1), seed), 1)) as N; void round;
  Discard(show.lessThan(interleavedGradientNoise(screenCoordinate.xy.add(fract(U.time.mul(5.1)).mul(64))).mul(.7).add(.15)));
  const b3 = vec3(bump.x.mul(ca).add(bump.y.mul(sa)), 0, bump.y.mul(ca).sub(bump.x.mul(sa))) as N, n = normalize(Ng.add(b3.mul(smoothstep(60, 12, eye)))) as N; void P; return { T, flat: Ng, c, r, n, porosity: .6, puddle: .5, h: float(.6) }; }); m.metalnessNode = select(kindOf().lessThan(2.5), float(.35), 0); m.polygonOffset = true; m.polygonOffsetFactor = -.08; m.polygonOffsetUnits = -1; m.name = "ground decals"; return m;
}

/** the simple mesh of the whole city: tone of the kind, tinted by the photograph. Corners of tiles that stand in full (state = 1) fall to a point */
export function farMat(k: Kit, state: THREE.DataTexture | null) {
  const m = new THREE.MeshStandardNodeMaterial(), info = attribute('info', 'vec4') as N, K = varying(info.x.mul(255)).add(.5).floor() as N; if (state) { const s = textureLoad(state, ivec2(info.yz.mul(255).add(.5))) as N; m.positionNode = select(s.r.greaterThan(.5), vec3(0, -900, 0), positionLocal); }
  if (!state) { m.colorNode = varying(kindTone.tone(info.x.mul(255).add(.5))); m.roughness = .9; m.name = 'ground mirror'; return m; }
  m.colorNode = Fn(() => { const T = tools(k); return afar(T, K).mul(U.wet.mul(-.42).add(1)); })(); m.roughnessNode = mix(float(.9), select(K.equal(KIND.grass).or(K.equal(KIND.median)), .82, .35), U.wet); m.name = 'ground far'; return m;
}

/** rubber on the road and furrows in the sand. `info`: strength, half width coordinate, age, sand */
export function skidMat(k: Kit) {
  const m = new THREE.MeshStandardNodeMaterial(), s = varying(attribute('skid', 'vec4')) as N, T = tools(k), edge = smoothstep(1, .72, s.y.abs()) as N, a = T.surf(SURF.asphalt) as N, sand = step(.5, s.w) as N, rib = sin(s.y.mul(15)).mul(.12).add(.88) as N, tread = sin(s.z.mul(70)).mul(sin(s.y.mul(9))).mul(.5).add(.5) as N;
  m.transparent = true; m.depthWrite = false; m.colorNode = mix(vec3(.012), vec3(.20, .172, .13), sand); m.roughnessNode = mix(float(.55), .95, sand); m.opacityNode = clamp(s.x.mul(edge).mul(mix(rib.mul(a.h.mul(.7).add(.55)), tread.mul(.5).add(.35), sand)), 0, .92); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.name = 'skid marks'; return m;
}
void abs; void cross; void positionWorld; void min;
