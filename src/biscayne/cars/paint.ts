import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { FILM, bend, dustAt, face2, hash3, rainDrops } from './mats';
import { detailTile } from './detail';
import { splinters } from './damage';
import type { Paint, PaintKind } from './api';
import { W } from '../gfx/core';
import { ENV_WGSL, lightNodes } from '../gfx/light';
const { Fn, If, color, float, vec2, vec3, vec4, normalize, mix, smoothstep, abs, max, pow, dot, fract, floor, length, fwidth, select, texture, positionViewDirection, frontFacing, step, saturate, uniform, sin, min, clamp, cameraPosition, cameraViewMatrix, positionWorld } = TSL as any; // (its types do not follow the shader code)
/** Car paint in layers: pigment (drifts to another colour at the edges) with metal flakes that each lean their own way, under clear lacquer that is never perfectly flat; road dust, rain and scratches on top */
/** the light around, as one colour: how bright an even white thing would look here */
const AROUND = W('fn carsAround(t: texture_2d<f32>, s: sampler) -> vec3f { return envIrr(t, s, vec3f(0.0, 1.0, 0.0), 0.0) * 0.55 / PI; }', [ENV_WGSL]), around = () => AROUND({ t: lightNodes.atlas, s: lightNodes.atlasS });
export const PAINTKIND: Record<PaintKind, [number, number, number, number]> = { // [metal, roughness of the pigment, clear coat, its roughness]
  solid: [0, .5, 1, .01], metallic: [.86, .36, 1, .01], pearl: [.42, .4, 1, .01], matt: [.45, .46, .4, .42], chrome: [1, .1, 1, .02] };
export interface PaintU { base: any; edge: any; /** metal, rough, coat, coat rough */ kind: any; flake: any }
export function paintUniforms(p: Paint): PaintU & { set(p: Paint): void } { const u = { base: uniform(new THREE.Color()), edge: uniform(new THREE.Color()), kind: uniform(new THREE.Vector4()), flake: uniform(0), set(p: Paint) { u.base.value.setHex(p.base); u.edge.value.setHex(p.edge ?? p.base); u.kind.value.set(...PAINTKIND[p.kind]); u.flake.value = p.flake ?? 0; } }; u.set(p); return u; }
export interface PaintIn { P: any; N: any; ao: any; toView: (n: any) => any; dirt: any; u: PaintU; /** 0..1 bare metal and scuffs from crashes at this place */ scar?: any; /** 0..1 on the back of a fold */ crease?: any; /** the other car's colour and how much of it stayed here */ rubbed?: { color: any; k: any }; /** second colour (roof) mask 0..1 */ alt?: any; altColor?: any; cheap?: boolean; /** how to tell the inside of the sheet; default: which way the triangle faces */ back?: any; /** picture on the sides: rgba over the paint */ livery?: any; /** age: may change everything that lies under scratches and dust (patina.ts) */ wear?: (v: { col: any; ro: any; me: any; nr: any; cn: any; cc: any; cr: any; ao: any; N: any; near: any }) => void }
export function paint(s: PaintIn) {
  const N = normalize(s.N), P = s.P, back = s.back ?? frontFacing.not(), near = saturate(float(1.5).sub(fwidth(P.x.add(P.y).add(P.z)).mul(1100)));
  const Nv = s.toView(N), nv = saturate(abs(dot(Nv, positionViewDirection))); const d = dustAt(P, N, s.dirt);
  const col = vec3(0).toVar('pCol'), ro = float(.4).toVar('pRo'), me = float(0).toVar('pMe'), nr = vec3(0).toVar('pN'), cn = vec3(0).toVar('pCn'), cc = float(1).toVar('pCc'), cr = float(.03).toVar('pCr'), ao = float(1).toVar('pAo');
  const main = Fn(() => {
    const rim = pow(nv.oneMinus(), 2.2); col.assign(mix(s.u.base, s.u.edge, rim.mul(.7))); if (s.alt !== undefined) col.assign(mix(col, s.altColor, s.alt)); if (s.livery) col.assign(mix(col, s.livery.rgb, s.livery.a)); ro.assign(s.u.kind.y); me.assign(s.u.kind.x); nr.assign(N); cn.assign(N); cc.assign(s.u.kind.z); cr.assign(s.u.kind.w); ao.assign(saturate(s.ao.mul(1.12).add(.05))); // (a panel gap is a slot two fingers deep: nothing mirrors in it and it is black, whatever way its rounded edge looks)
    const slot = smoothstep(.03, .26, s.ao); col.mulAssign(slot.mul(.85).add(.15)); cc.mulAssign(slot);
    if (!s.cheap) {
      // flakes: thin plates, each tipped at random. The cells they sit in grow with the size of a dot on the paint (two sizes, faded into each other), and the more flakes share a dot the less they differ: sparkle close by, a silky grain at some metres, only a wide shine beyond.
      // A few lie so that the sun strikes one of them alone: those are polished and flash. In the shade there is nothing small and bright to flash with, so there it vanishes by itself
      const fw = max(fwidth(P.x), max(fwidth(P.y), fwidth(P.z))), L = max(fw.mul(1.5).div(.0007), 1).log2().toVar(), l0 = floor(L), s0 = l0.exp2().mul(.0007).reciprocal(), /* (their grid lies askew: along the car's own axes it showed as a weave) */ Q = vec3(dot(P, vec3(.36, .48, -.8)), dot(P, vec3(-.8, .6, 0)), dot(P, vec3(.48, .64, .6))).toVar(), h = mix(hash3(floor(Q.mul(s0))), hash3(floor(Q.mul(s0.mul(.5))).add(17)), fract(L)).sub(.5).toVar(), lit = smoothstep(.02, .45, dot(Nv, normalize(cameraViewMatrix.mul(vec4(U.sunDir, 0)).xyz))), k = s.u.flake.mul(mix(float(.15), float(0), saturate(L.div(3.2)))).mul(lit.mul(.92).add(.08)).toVar();
      nr.assign(normalize(N.add(h.mul(k)))); col.mulAssign(h.x.mul(1.2).add(smoothstep(.36, .46, h.z).mul(2.2)).mul(k).add(1)); ro.assign(ro.sub(k.mul(.3)));
      // orange peel: the lacquer waves by a few hundredths of a degree over a centimetre
      const g = texture(detailTile(), face2(P, N).mul(2.1)), g2 = texture(detailTile(), face2(P, N).mul(2.1).add(vec2(.004, 0))), g3 = texture(detailTile(), face2(P, N).mul(2.1).add(vec2(0, .004))); cn.assign(bend(N, vec2(g2.b.sub(g.b), g3.b.sub(g.b)).mul(near).mul(.045)));
      If(U.wet.greaterThan(.02), () => { const up = N.y.max(0), w = rainDrops(face2(P, N), up.oneMinus(), U.wet.mul(.8)); cn.assign(bend(cn, w.xy.mul(near.mul(.8).add(.1)))); ro.assign(mix(ro, .25, U.wet.mul(.5))); });
    }
    s.wear?.({ col, ro, me, nr, cn, cc, cr, ao, N, near });
    if (s.scar !== undefined) { // what a blow leaves on the paint: long scratches the way things slid along, chips with hard edges down to the grey primer and on to bare steel, first of all along the backs of the folds; rubbed-in black from whatever it was
      const k = s.scar, q = face2(P, N), side = N.y.abs().lessThan(.7), w = select(side, q, q.yx), T = (x: any) => texture(detailTile(), x), n1 = T(q.mul(3.3)).b, n2 = T(q.mul(12.7).add(.37)).b, st = T(vec2(w.x.mul(.5), w.y.mul(4.7))).b, st2 = T(vec2(w.x.mul(.027).add(.6), w.y.mul(1.9))).a, c = n1.mul(.32).add(n2.mul(.30)).add(st.mul(.38)).add(k.mul(.31)).add((s.crease ?? float(0)).mul(.30)), e = clamp(fwidth(c), .008, .2);
      const bare = smoothstep(e.negate(), e, c.sub(.93)), steel = smoothstep(e.negate(), e, c.sub(1.02)), fine = smoothstep(.80, .95, st2).mul(smoothstep(.05, .4, k)).mul(.55).mul(near.mul(.7).add(.3)), rub = smoothstep(.45, .75, st.mul(.6).add(n1.mul(.4))).mul(k).mul(k).mul(.55);
      col.assign(mix(col, vec3(.02), rub)); cc.mulAssign(rub.mul(.8).oneMinus()); col.assign(mix(col, vec3(.46, .45, .43), fine)); ro.assign(mix(ro, .55, fine)); if (s.rubbed) { /* the other car's colour: only a dusting along thin lines, dull and darker than on his own door, between more lines of grey primer (in broad patches at full strength it glowed like a stroke of a brush) */ const lines = T(vec2(w.x.mul(.09).add(n1.mul(.035)), w.y.mul(8.3).add(n1.mul(.16)).add(w.x.mul(.21)))).a, lines2 = T(vec2(w.x.mul(.13).add(.41), w.y.mul(13.7).add(n2.mul(.10)).sub(w.x.mul(.17)))).a, much = smoothstep(.14, .62, s.rubbed.k), t = smoothstep(.70, .94, lines.add(much.mul(.16)).add(n1.sub(.5).mul(.35))).mul(much).mul(near.mul(.45).add(.55)).toVar(), g2 = smoothstep(.76, .96, lines2.add(much.mul(.12)).add(n2.sub(.5).mul(.3))).mul(much), dull = mix(s.rubbed.color, vec3(dot(s.rubbed.color, vec3(.3, .59, .11))), .5).mul(.62).add(.035); col.assign(mix(col, dull, t.mul(.42))); col.assign(mix(col, vec3(.27, .268, .26), g2.mul(.55))); ro.assign(mix(ro, .6, g2)); cc.mulAssign(g2.mul(.8).oneMinus()); me.mulAssign(t.oneMinus()); cc.mulAssign(t.mul(.7).oneMinus()); ro.assign(mix(ro, .55, t)); } col.assign(mix(col, vec3(.20, .198, .19), bare)); me.assign(mix(me, 0, bare)); ro.assign(mix(ro, .7, bare)); col.assign(mix(col, mix(vec3(.38, .38, .39), vec3(.60, .60, .61), st2), steel)); me.assign(mix(me, 1, steel)); ro.assign(mix(ro, mix(float(.48), float(.28), st2), steel)); cc.mulAssign(max(bare, fine).oneMinus()); cr.assign(mix(cr, .12, k.mul(.5))); }
    col.assign(mix(col, FILM, d)); ro.assign(mix(ro, .85, d)); me.mulAssign(d.oneMinus()); cc.mulAssign(d.mul(.85).oneMinus()); cr.assign(mix(cr, .3, d));
    // from behind, sheet metal is the dark lining of the cabin
    If(back, () => { col.assign(vec3(.014, .014, .015)); ro.assign(.95); me.assign(0); cc.assign(0); nr.assign(N.negate()); cn.assign(N.negate()); }); // (and it faces the other way: the sun does not reach it)
    return vec4(col, 1);
  })();
  return { color: main, rough: ro, metal: me, normal: s.toView(nr), coat: cc, coatRough: cr, coatNormal: s.toView(cn), ao };
}
export interface GlassIn { P: any; N: any; id: any; toView: (n: any) => any; dirt: any; /** 0..1 how dark the windows are */ tint: any; /** 0..1 rain left by the wipers */ water?: any; crack?: any; glow?: any; cheap?: boolean; /** 1 = this lamp is smashed */ broken?: any; /** windscreen: heights of its lower and upper edge (m): black enamel along the edges, a darker band at the top */ screen?: [number, number] }
/** thin glass drawn as light added over what is behind: rgb is only what it mirrors, alpha what it swallows. Needs blending ONE, ONE_MINUS_SRC_ALPHA (see glassBlend) */
export function glass(s: GlassIn, ids: { clear: number; redglass: number; amber: number; window?: number }) {
  const N = normalize(s.N), P = s.P, near = saturate(float(1.5).sub(fwidth(P.x.add(P.y).add(P.z)).mul(1100))), nr = vec3(0).toVar('gN'), al = float(0).toVar('gA'), ro = float(.02).toVar('gR'), col = vec3(0).toVar('gC');
  const main = Fn(() => {
    const lampGlass = s.id.equal(ids.clear), red = s.id.equal(ids.redglass), amb = s.id.equal(ids.amber), nv = abs(dot(s.toView(N), positionViewDirection)); nr.assign(N); const thick = pow(nv.oneMinus(), 3).mul(.35);
    al.assign(select(lampGlass, float(.05).add(thick), select(red, float(.86), select(amb, float(.90), select(N.z.greaterThan(.3).and(N.y.greaterThan(.25)), s.tint.mul(.42).add(.1), s.tint).add(thick))))); col.assign(select(red, vec3(.22, .004, .004), select(amb, vec3(.62, .17, .008), vec3(0))));
    if (s.screen) { const [y0, y1] = s.screen, front = s.id.equal(ids.window ?? -1).and(N.z.greaterThan(.3)).and(N.y.greaterThan(.25)).and(P.z.greaterThan(-.35)), e = smoothstep(y0 + .040, y0 + .008, P.y).max(smoothstep(y1 - .022, y1 - .006, P.y)), c = fract(P.xy.mul(vec2(210, 330))).sub(.5), dots = smoothstep(.06, -.06, length(c).sub(e.mul(.95))), fine = saturate(float(1.4).sub(fwidth(P.x).mul(420))), band = smoothstep(y1 - .13, y1 - .02, P.y).mul(.42); If(front, () => { al.assign(max(al, max(mix(e, dots, fine).mul(.96), band))); }); }
    const d = dustAt(P, N, s.dirt).mul(.6); col.assign(mix(col, FILM, d)); al.assign(max(al, d.mul(.8))); ro.assign(mix(ro, .5, d));
    if (!s.cheap) If(U.wet.greaterThan(.02), () => { const w = rainDrops(face2(P, N), N.y.max(0).oneMinus(), U.wet.mul(.95).mul(s.water ?? 1)); nr.assign(bend(N, w.xy.mul(near))); al.addAssign(w.z.mul(.10)); });
    if (s.crack !== undefined) { const k = s.crack.x; col.assign(mix(col, vec3(.62, .67, .67), k)); al.assign(max(al, k.mul(.92))); ro.assign(mix(ro, .22, k)); nr.assign(normalize(nr.add(s.crack.yzw))); }
    if (s.broken) If(s.broken.greaterThan(.5).and(lampGlass.or(red).or(amb)), () => { const b = splinters(face2(P, N)); al.assign(mix(max(al, b.y.mul(.13).add(lampGlass.select(.06, 0))), float(0), b.x)); col.assign(mix(col, vec3(.34, .37, .39), max(b.y.mul(.5), lampGlass.select(.12, 0)))); ro.assign(mix(ro, .16, b.y)); nr.assign(bend(N, b.zw.mul(.5))); }); // most of it lies on the road
    return vec4(col, 1);
  })();
  return { color: main, alpha: al, rough: ro, normal: s.toView(nr) };
}
export const glassBlend = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false } as const;

/** the same glass from the driver's seat: nearly nothing, but for the dashboard's faint image in it, a veil of dust when the sun stands in front, and rain: beads that show the street upside down */
export function glassInside(s: { P: any; N: any; dash: any; water: any; crack?: any; toView: (n: any) => any }) {
  const P = s.P, N = normalize(s.N) as any, out = vec4(0).toVar('wOut') as any, V = (normalize as any)((positionWorld as any).sub(cameraPosition)); const main = Fn(() => {
    const nv = abs(dot(s.toView(N), positionViewDirection)), f = pow(nv.oneMinus(), 4).mul(.9).add(.05), pane = smoothstep(.2, .4, N.z), sky = (around() as any).toVar(), g = texture(detailTile(), vec2(P.x.mul(1.3), P.y.mul(2.1)));
    // the dashboard's top, mirrored: brighter toward the lower edge, broken by its seams
    const low = smoothstep(1.12, .8, P.y), seam = smoothstep(.012, .004, abs(fract(P.x.mul(1.9).add(.5)).sub(.5))).mul(.5); out.rgb.addAssign(sky.mul(s.dash).mul(f).mul(low.mul(.8).add(.2)).mul(seam.oneMinus()).mul(pane).mul(.8));
    const sun = max(dot(V, U.sunDir), 0), veil = pow(sun, 14).mul(.007).add(pow(sun, 90).mul(.035)).mul(g.b.mul(.5).add(.75)).mul(pane); out.rgb.addAssign(U.sunColor.mul(veil)); out.a.addAssign(veil.mul(.6));
    If(U.wet.greaterThan(.02), () => { const amt = saturate(max(U.rain, U.wet.mul(.45)).mul(1.15)).mul(s.water), w = rainDrops(select(abs(N.x).greaterThan(.62), vec2(P.z, P.y.mul(1.2)), vec2(P.x, P.y.mul(1.9))), float(.35), amt.mul(.8)), k = w.z.mul(smoothstep(.0, .2, amt)), up = w.y.mul(1.1).add(.5).clamp(0, 1), dim = sky.mul(mix(float(1.1), float(.12), up)); out.rgb.addAssign(dim.mul(k).mul(.5)); out.a.addAssign(k.mul(.5)); const film = amt.mul(.05); out.rgb.addAssign(sky.mul(film).mul(.5)); out.a.addAssign(film); });
    if (s.crack !== undefined) { const c = s.crack.x; out.rgb.addAssign(sky.mul(c).mul(.5)); out.a.addAssign(c.mul(.7)); } return out; })();
  return main;
}
