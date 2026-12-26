import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { bend, dustAt, face2, hash3, rainDrops } from './mats';
import { detailTile } from './detail';
import type { Paint, PaintKind } from './api';
const { Fn, If, color, float, vec2, vec3, vec4, normalize, mix, smoothstep, abs, max, pow, dot, fract, floor, length, fwidth, select, texture, positionViewDirection, frontFacing, step, saturate, uniform, sin, min, clamp } = TSL as any; // (its types do not follow the shader code)
/** Car paint in layers: pigment (drifts to another colour at the edges) with metal flakes that each lean their own way, under clear lacquer that is never perfectly flat; road dust, rain and scratches on top */
export const PAINTKIND: Record<PaintKind, [number, number, number, number]> = { // [metal, roughness of the pigment, clear coat, its roughness]
  solid: [0, .5, 1, .025], metallic: [.86, .36, 1, .025], pearl: [.42, .4, 1, .025], matt: [.45, .46, .4, .42], chrome: [1, .1, 1, .02] };
export interface PaintU { base: any; edge: any; /** metal, rough, coat, coat rough */ kind: any; flake: any }
export function paintUniforms(p: Paint): PaintU & { set(p: Paint): void } { const u = { base: uniform(new THREE.Color()), edge: uniform(new THREE.Color()), kind: uniform(new THREE.Vector4()), flake: uniform(0), set(p: Paint) { u.base.value.setHex(p.base); u.edge.value.setHex(p.edge ?? p.base); u.kind.value.set(...PAINTKIND[p.kind]); u.flake.value = p.flake ?? 0; } }; u.set(p); return u; }
export interface PaintIn { P: any; N: any; ao: any; toView: (n: any) => any; dirt: any; u: PaintU; /** 0..1 bare metal and scuffs from crashes at this place */ scar?: any; /** second colour (roof) mask 0..1 */ alt?: any; altColor?: any; cheap?: boolean; /** how to tell the inside of the sheet; default: which way the triangle faces */ back?: any; /** picture on the sides: rgba over the paint */ livery?: any }
export function paint(s: PaintIn) {
  const N = normalize(s.N), P = s.P, back = s.back ?? frontFacing.not(), near = saturate(float(1.5).sub(fwidth(P.x.add(P.y).add(P.z)).mul(1100)));
  const Nv = s.toView(N), nv = saturate(abs(dot(Nv, positionViewDirection))); const d = dustAt(P, N, s.dirt);
  const col = vec3(0).toVar('pCol'), ro = float(.4).toVar('pRo'), me = float(0).toVar('pMe'), nr = vec3(0).toVar('pN'), cn = vec3(0).toVar('pCn'), cc = float(1).toVar('pCc'), cr = float(.03).toVar('pCr'), ao = float(1).toVar('pAo');
  const main = Fn(() => {
    const rim = pow(nv.oneMinus(), 2.2); col.assign(mix(s.u.base, s.u.edge, rim.mul(.85))); if (s.alt !== undefined) col.assign(mix(col, s.altColor, s.alt)); if (s.livery) col.assign(mix(col, s.livery.rgb, s.livery.a)); ro.assign(s.u.kind.y); me.assign(s.u.kind.x); nr.assign(N); cn.assign(N); cc.assign(s.u.kind.z); cr.assign(s.u.kind.w); ao.assign(s.ao);
    if (!s.cheap) {
      // flakes: thin plates of a third of a millimetre, each tipped at random: close by they wink one by one, further off only the shine widens
      const h = hash3(floor(P.mul(2600))).sub(.5), h2 = hash3(floor(P.mul(900)).add(17)).sub(.5); nr.assign(normalize(N.add(h.mul(.62).mul(near)).add(h2.mul(.2).mul(near.mul(.6).add(.4))).mul(1).sub(vec3(0)))); nr.assign(normalize(mix(N, nr, s.u.flake))); ro.assign(mix(ro, ro.sub(.1), near.mul(s.u.flake))); col.mulAssign(h.x.mul(near).mul(s.u.flake).mul(.7).add(1));
      // orange peel: the lacquer waves by a few hundredths of a degree over a centimetre
      const g = texture(detailTile(), face2(P, N).mul(2.1)), g2 = texture(detailTile(), face2(P, N).mul(2.1).add(vec2(.004, 0))), g3 = texture(detailTile(), face2(P, N).mul(2.1).add(vec2(0, .004))); cn.assign(bend(N, vec2(g2.b.sub(g.b), g3.b.sub(g.b)).mul(near).mul(.09)));
      If(U.wet.greaterThan(.02), () => { const up = N.y.max(0), w = rainDrops(face2(P, N), up.oneMinus(), U.wet.mul(.8)); cn.assign(bend(cn, w.xy.mul(near.mul(.8).add(.1)))); ro.assign(mix(ro, .25, U.wet.mul(.5))); });
    }
    if (s.scar !== undefined) { const k = s.scar, g = texture(detailTile(), vec2(P.z.add(P.x).mul(.31), P.y.mul(2.6))), g2 = texture(detailTile(), vec2(P.z.sub(P.x).mul(1.1).add(.3), P.y.mul(5.3))), line = smoothstep(.55, .66, g.b.mul(.6).add(g2.b.mul(.4)).add(k.mul(.22))).mul(smoothstep(.12, .5, k)).mul(.85); col.assign(mix(col, mix(vec3(.28, .28, .27), vec3(.045), smoothstep(.45, .6, g.a)), line)); me.assign(mix(me, .5, line)); ro.assign(mix(ro, .6, line)); cc.mulAssign(line.oneMinus()); cr.assign(mix(cr, .35, saturate(k.mul(.8)))); }
    col.assign(mix(col, vec3(.2, .17, .135), d)); ro.assign(mix(ro, .85, d)); me.mulAssign(d.oneMinus()); cc.mulAssign(d.mul(.85).oneMinus()); cr.assign(mix(cr, .3, d));
    // from behind, sheet metal is the dark lining of the cabin
    If(back, () => { col.assign(vec3(.014, .014, .015)); ro.assign(.95); me.assign(0); cc.assign(0); nr.assign(N); cn.assign(N); });
    return vec4(col, 1);
  })();
  return { color: main, rough: ro, metal: me, normal: s.toView(nr), coat: cc, coatRough: cr, coatNormal: s.toView(cn), ao };
}
export interface GlassIn { P: any; N: any; id: any; toView: (n: any) => any; dirt: any; /** 0..1 how dark the windows are */ tint: any; crack?: any; glow?: any; cheap?: boolean }
/** thin glass drawn as light added over what is behind: rgb is only what it mirrors, alpha what it swallows. Needs blending ONE, ONE_MINUS_SRC_ALPHA (see glassBlend) */
export function glass(s: GlassIn, ids: { clear: number; redglass: number; amber: number }) {
  const N = normalize(s.N), P = s.P, near = saturate(float(1.5).sub(fwidth(P.x.add(P.y).add(P.z)).mul(1100))), nr = vec3(0).toVar('gN'), al = float(0).toVar('gA'), ro = float(.02).toVar('gR'), col = vec3(0).toVar('gC');
  const main = Fn(() => {
    const lampGlass = s.id.equal(ids.clear), red = s.id.equal(ids.redglass), amb = s.id.equal(ids.amber), nv = abs(dot(s.toView(N), positionViewDirection)); nr.assign(N); const thick = pow(nv.oneMinus(), 3).mul(.35);
    al.assign(select(lampGlass, float(.05).add(thick), select(red, float(.78), select(amb, float(.7), select(N.z.greaterThan(.3).and(N.y.greaterThan(.25)), s.tint.mul(.42).add(.1), s.tint).add(thick))))); col.assign(select(red, vec3(.22, .004, .004), select(amb, vec3(.5, .13, .01), vec3(0))));
    const d = dustAt(P, N, s.dirt).mul(.6); col.assign(mix(col, vec3(.2, .17, .135), d)); al.assign(max(al, d.mul(.8))); ro.assign(mix(ro, .5, d));
    if (!s.cheap) If(U.wet.greaterThan(.02), () => { const w = rainDrops(face2(P, N), N.y.max(0).oneMinus(), U.wet.mul(.95)); nr.assign(bend(N, w.xy.mul(near))); al.addAssign(w.z.mul(.10)); });
    if (s.crack !== undefined) { const k = s.crack; col.assign(mix(col, vec3(.55, .58, .6), k)); al.assign(max(al, k.mul(.75))); ro.assign(mix(ro, .3, k)); nr.assign(normalize(nr.add(hash3(floor(P.mul(60))).sub(.5).mul(k.mul(.5))))); }
    return vec4(col, 1);
  })();
  return { color: main, alpha: al, rough: ro, normal: s.toView(nr) };
}
export const glassBlend = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false } as const;
