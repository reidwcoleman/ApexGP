import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { bend, dustAt, face2, hash3, rainDrops } from './mats';
import { detailTile } from './detail';
import { splinters } from './damage';
import type { Paint, PaintKind } from './api';
import { W } from '../gfx/core';
import { ENV_WGSL, lightNodes } from '../gfx/light';
const { Fn, If, color, float, vec2, vec3, vec4, normalize, mix, smoothstep, abs, max, pow, dot, fract, floor, length, fwidth, select, texture, positionViewDirection, frontFacing, step, saturate, uniform, sin, min, clamp, cameraPosition, positionWorld } = TSL as any; // (its types do not follow the shader code)
/** Car paint in layers: pigment (drifts to another colour at the edges) with metal flakes that each lean their own way, under clear lacquer that is never perfectly flat; road dust, rain and scratches on top */
/** the light around, as one colour: how bright an even white thing would look here */
const AROUND = W('fn carsAround(t: texture_2d<f32>, s: sampler) -> vec3f { return envIrr(t, s, vec3f(0.0, 1.0, 0.0), 0.0) * 0.55 / PI; }', [ENV_WGSL]), around = () => AROUND({ t: lightNodes.atlas, s: lightNodes.atlasS });
export const PAINTKIND: Record<PaintKind, [number, number, number, number]> = { // [metal, roughness of the pigment, clear coat, its roughness]
  solid: [0, .5, 1, .01], metallic: [.86, .36, 1, .01], pearl: [.42, .4, 1, .01], matt: [.45, .46, .4, .42], chrome: [1, .1, 1, .02] };
export interface PaintU { base: any; edge: any; /** metal, rough, coat, coat rough */ kind: any; flake: any }
export function paintUniforms(p: Paint): PaintU & { set(p: Paint): void } { const u = { base: uniform(new THREE.Color()), edge: uniform(new THREE.Color()), kind: uniform(new THREE.Vector4()), flake: uniform(0), set(p: Paint) { u.base.value.setHex(p.base); u.edge.value.setHex(p.edge ?? p.base); u.kind.value.set(...PAINTKIND[p.kind]); u.flake.value = p.flake ?? 0; } }; u.set(p); return u; }
export interface PaintIn { P: any; N: any; ao: any; toView: (n: any) => any; dirt: any; u: PaintU; /** 0..1 bare metal and scuffs from crashes at this place */ scar?: any; /** 0..1 on the back of a fold */ crease?: any; /** second colour (roof) mask 0..1 */ alt?: any; altColor?: any; cheap?: boolean; /** how to tell the inside of the sheet; default: which way the triangle faces */ back?: any; /** picture on the sides: rgba over the paint */ livery?: any }
export function paint(s: PaintIn) {
  const N = normalize(s.N), P = s.P, back = s.back ?? frontFacing.not(), near = saturate(float(1.5).sub(fwidth(P.x.add(P.y).add(P.z)).mul(1100)));
  const Nv = s.toView(N), nv = saturate(abs(dot(Nv, positionViewDirection))); const d = dustAt(P, N, s.dirt);
  const col = vec3(0).toVar('pCol'), ro = float(.4).toVar('pRo'), me = float(0).toVar('pMe'), nr = vec3(0).toVar('pN'), cn = vec3(0).toVar('pCn'), cc = float(1).toVar('pCc'), cr = float(.03).toVar('pCr'), ao = float(1).toVar('pAo');
  const main = Fn(() => {
    const rim = pow(nv.oneMinus(), 2.2); col.assign(mix(s.u.base, s.u.edge, rim.mul(.85))); if (s.alt !== undefined) col.assign(mix(col, s.altColor, s.alt)); if (s.livery) col.assign(mix(col, s.livery.rgb, s.livery.a)); ro.assign(s.u.kind.y); me.assign(s.u.kind.x); nr.assign(N); cn.assign(N); cc.assign(s.u.kind.z); cr.assign(s.u.kind.w); ao.assign(saturate(s.ao.mul(1.12).add(.05)));
    if (!s.cheap) {
      // flakes: thin plates of a third of a millimetre, each tipped at random: close by they wink one by one, further off only the shine widens
      // (each size of flake goes away before it is smaller than a dot of the picture: otherwise the grid of cells shows as scales)
      const fw = max(fwidth(P.x), max(fwidth(P.y), fwidth(P.z))), w1 = saturate(float(1.5).sub(fw.mul(2600 / 1.1))), w2 = saturate(float(1.5).sub(fw.mul(1000 / 1.1))), h = hash3(floor(P.mul(2600))).sub(.5), h2 = hash3(floor(P.yzx.mul(1000)).add(17)).sub(.5); nr.assign(normalize(N.add(h.mul(.62).mul(w1)).add(h2.mul(.34).mul(w2)))); nr.assign(normalize(mix(N, nr, s.u.flake))); ro.assign(mix(ro, ro.sub(.1), w1.mul(s.u.flake))); col.mulAssign(h.x.mul(w1).add(h2.x.mul(w2).mul(.6)).mul(s.u.flake).mul(.7).add(1));
      // orange peel: the lacquer waves by a few hundredths of a degree over a centimetre
      const g = texture(detailTile(), face2(P, N).mul(2.1)), g2 = texture(detailTile(), face2(P, N).mul(2.1).add(vec2(.004, 0))), g3 = texture(detailTile(), face2(P, N).mul(2.1).add(vec2(0, .004))); cn.assign(bend(N, vec2(g2.b.sub(g.b), g3.b.sub(g.b)).mul(near).mul(.045)));
      If(U.wet.greaterThan(.02), () => { const up = N.y.max(0), w = rainDrops(face2(P, N), up.oneMinus(), U.wet.mul(.8)); cn.assign(bend(cn, w.xy.mul(near.mul(.8).add(.1)))); ro.assign(mix(ro, .25, U.wet.mul(.5))); });
    }
    if (s.scar !== undefined) { // what a blow leaves on the paint: long scratches the way things slid along, chips with hard edges down to the grey primer and on to bare steel, first of all along the backs of the folds; rubbed-in black from whatever it was
      const k = s.scar, q = face2(P, N), side = N.y.abs().lessThan(.7), w = select(side, q, q.yx), T = (x: any) => texture(detailTile(), x), n1 = T(q.mul(3.3)).b, n2 = T(q.mul(12.7).add(.37)).b, st = T(vec2(w.x.mul(.5), w.y.mul(4.7))).b, st2 = T(vec2(w.x.mul(.027).add(.6), w.y.mul(1.9))).a, c = n1.mul(.42).add(n2.mul(.26)).add(st.mul(.32)).add(k.mul(.36)).add((s.crease ?? float(0)).mul(.30)), e = clamp(fwidth(c), .008, .2);
      const bare = smoothstep(e.negate(), e, c.sub(.93)), steel = smoothstep(e.negate(), e, c.sub(1.02)), fine = smoothstep(.80, .95, st2).mul(smoothstep(.05, .4, k)).mul(.55).mul(near.mul(.7).add(.3)), rub = smoothstep(.45, .75, st.mul(.6).add(n1.mul(.4))).mul(k).mul(k).mul(.55);
      col.assign(mix(col, vec3(.02), rub)); cc.mulAssign(rub.mul(.8).oneMinus()); col.assign(mix(col, vec3(.46, .45, .43), fine)); ro.assign(mix(ro, .55, fine)); col.assign(mix(col, vec3(.36, .355, .34), bare)); me.assign(mix(me, 0, bare)); ro.assign(mix(ro, .7, bare)); col.assign(mix(col, mix(vec3(.38, .38, .39), vec3(.60, .60, .61), st2), steel)); me.assign(mix(me, 1, steel)); ro.assign(mix(ro, mix(float(.48), float(.28), st2), steel)); cc.mulAssign(max(bare, fine).oneMinus()); cr.assign(mix(cr, .12, k.mul(.5))); }
    col.assign(mix(col, vec3(.2, .17, .135), d)); ro.assign(mix(ro, .85, d)); me.mulAssign(d.oneMinus()); cc.mulAssign(d.mul(.85).oneMinus()); cr.assign(mix(cr, .3, d));
    // from behind, sheet metal is the dark lining of the cabin
    If(back, () => { col.assign(vec3(.014, .014, .015)); ro.assign(.95); me.assign(0); cc.assign(0); nr.assign(N.negate()); cn.assign(N.negate()); }); // (and it faces the other way: the sun does not reach it)
    return vec4(col, 1);
  })();
  return { color: main, rough: ro, metal: me, normal: s.toView(nr), coat: cc, coatRough: cr, coatNormal: s.toView(cn), ao };
}
export interface GlassIn { P: any; N: any; id: any; toView: (n: any) => any; dirt: any; /** 0..1 how dark the windows are */ tint: any; /** 0..1 rain left by the wipers */ water?: any; crack?: any; glow?: any; cheap?: boolean; /** 1 = this lamp is smashed */ broken?: any }
/** thin glass drawn as light added over what is behind: rgb is only what it mirrors, alpha what it swallows. Needs blending ONE, ONE_MINUS_SRC_ALPHA (see glassBlend) */
export function glass(s: GlassIn, ids: { clear: number; redglass: number; amber: number }) {
  const N = normalize(s.N), P = s.P, near = saturate(float(1.5).sub(fwidth(P.x.add(P.y).add(P.z)).mul(1100))), nr = vec3(0).toVar('gN'), al = float(0).toVar('gA'), ro = float(.02).toVar('gR'), col = vec3(0).toVar('gC');
  const main = Fn(() => {
    const lampGlass = s.id.equal(ids.clear), red = s.id.equal(ids.redglass), amb = s.id.equal(ids.amber), nv = abs(dot(s.toView(N), positionViewDirection)); nr.assign(N); const thick = pow(nv.oneMinus(), 3).mul(.35);
    al.assign(select(lampGlass, float(.05).add(thick), select(red, float(.78), select(amb, float(.7), select(N.z.greaterThan(.3).and(N.y.greaterThan(.25)), s.tint.mul(.42).add(.1), s.tint).add(thick))))); col.assign(select(red, vec3(.22, .004, .004), select(amb, vec3(.5, .13, .01), vec3(0))));
    const d = dustAt(P, N, s.dirt).mul(.6); col.assign(mix(col, vec3(.2, .17, .135), d)); al.assign(max(al, d.mul(.8))); ro.assign(mix(ro, .5, d));
    if (!s.cheap) If(U.wet.greaterThan(.02), () => { const w = rainDrops(face2(P, N), N.y.max(0).oneMinus(), U.wet.mul(.95).mul(s.water ?? 1)); nr.assign(bend(N, w.xy.mul(near))); al.addAssign(w.z.mul(.10)); });
    if (s.crack !== undefined) { const k = s.crack; col.assign(mix(col, vec3(.55, .58, .6), k)); al.assign(max(al, k.mul(.75))); ro.assign(mix(ro, .3, k)); nr.assign(normalize(nr.add(hash3(floor(P.mul(60))).sub(.5).mul(k.mul(.5))))); }
    if (s.broken) If(s.broken.greaterThan(.5).and(lampGlass.or(red).or(amb)), () => { const b = splinters(face2(P, N)); al.assign(mix(max(al, b.y.mul(.45)), float(0), b.x)); col.assign(mix(col, vec3(.45, .48, .5), b.y.mul(.6))); nr.assign(bend(N, b.zw.mul(.45))); }); // most of it lies on the road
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
    if (s.crack !== undefined) { const c = s.crack; out.rgb.addAssign(sky.mul(c).mul(.5)); out.a.addAssign(c.mul(.7)); } return out; })();
  return main;
}
