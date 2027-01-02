import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { detailTile, tyreSide } from './detail';
import { splinters } from './damage';
const { Fn, If, attribute, float, vec2, vec3, vec4, varying, normalize, mix, smoothstep, clamp, abs, max, min, pow, dot, fract, floor, sin, cos, atan, length, fwidth, select, texture, uniformArray, positionViewDirection, frontFacing, step, exp, sign, saturate, cross, positionPrevious } = TSL as any; // (its types do not follow the shader code)
/** What a car is made of. Every vertex carries a number: kit.MATS in tools/biscayne/blender/cars/kit.py has the same list. One material draws them all ("solid"); paint and glass have their own. */
export const MATS = 'paint paint2 glass clear chrome satin dark gloss plastic rubber tyre rim disc caliper carbon leather suede reflector low high drl brake tail left right reverse plate gen genm tex grille cloth screen sirenR sirenB skin mirror redglass amber under texpaint glow stitch rim2 lens decal rev icon'.split(' ');
export const M = Object.fromEntries(MATS.map((m, i) => [m, i])) as Record<string, number>;
/** plain ones: linear colour, roughness, metal */
const LOOK: Record<string, [number, number, number, number, number]> = {
  chrome: [.86, .87, .88, .05, 1], satin: [.56, .56, .57, .26, 1], dark: [.07, .072, .076, .34, 1], gloss: [.006, .006, .007, .06, 0], plastic: [.017, .017, .018, .5, 0], rubber: [.014, .014, .014, .72, 0], tyre: [.017, .017, .0175, .78, 0], rim: [.3, .3, .31, .24, 1], rim2: [.02, .02, .021, .2, .6], disc: [.42, .42, .43, .3, 1], caliper: [.6, .02, .01, .22, 0], carbon: [.018, .0185, .02, .2, 0], leather: [.02, .019, .018, .46, 0], suede: [.014, .014, .015, .95, 0], cloth: [.03, .03, .032, .9, 0], reflector: [.75, .76, .78, .12, 1],
  low: [.62, .64, .68, .1, .92], high: [.62, .64, .68, .1, .92], drl: [.62, .64, .68, .25, .2], brake: [.16, .002, .002, .14, 0], tail: [.16, .002, .002, .14, 0], left: [.45, .16, .02, .2, 0], right: [.45, .16, .02, .2, 0], reverse: [.6, .6, .62, .2, 0], plate: [.8, .8, .8, .4, 0], grille: [.012, .012, .013, .45, 0], screen: [.004, .004, .005, .08, 0], sirenR: [.3, .004, .004, .12, 0], sirenB: [.006, .02, .32, .12, 0], skin: [.42, .2, .13, .5, 0], mirror: [.9, .92, .94, .02, 1], redglass: [.2, .003, .003, .08, 0], amber: [.5, .12, .008, .1, 0], under: [.012, .012, .012, .85, 0], glow: [.02, .02, .02, .4, 0], stitch: [.35, .05, .03, .8, 0], lens: [.6, .62, .66, .05, .3], decal: [.6, .6, .6, .4, 0],
};
const tab = MATS.map((m) => { const l = LOOK[m] ?? [.05, .05, .05, .6, 0]; return new THREE.Vector4(l[0], l[1], l[2], l[3]); });
/** colour, roughness, metal of a plain material by its number (for parts that come off, pieces.ts) */ export const LOOKS_OF = (id: number): [number, number, number, number, number] => LOOK[MATS[id]] ?? [.05, .05, .05, .6, 0];
const LOOKS = uniformArray(tab as any, 'vec4') as any, METAL = MATS.map((m) => LOOK[m]?.[4] ?? 0), METALS = uniformArray(METAL as any, 'float') as any;

/** a vertex place that has not moved within the car since the last frame (the velocity buffer must be told) */
export const still = (p: any) => Fn(() => { const q = p.toVar(); positionPrevious.assign(q); return q; })();
export const srgb = (c: any) => pow(c, vec3(2.2));
/** a car's material number, shade, etc. as they arrive in the fragment */
export const kind = () => { const k = attribute('kind', 'vec4') as any; return { id: (varying(k.x.mul(255).add(.5).floor()) as any).setInterpolation('flat', 'first'), ao: varying(k.y) as any, part: k.z.mul(255).add(.5).floor() }; };
/** flat coordinates on the side of the thing that faces us most */
export const face2 = (P: any, N: any) => { const a = abs(N); return select(a.x.greaterThan(max(a.y, a.z)), P.zy, select(a.y.greaterThan(a.z), P.xz, P.xy)); };
/** put a slope (in the plane of face2) onto a normal */
export const bend = (N: any, s: any) => { const a = abs(N); return normalize(N.add(select(a.x.greaterThan(max(a.y, a.z)), vec3(0, s.y, s.x), select(a.y.greaterThan(a.z), vec3(s.x, 0, s.y), vec3(s.x, s.y, 0))))); };
export const hash3 = (p: any) => { const q0 = fract(p.mul(vec3(.1031, .103, .0973))), q = q0.add(dot(q0, q0.yxz.add(33.33))); return fract(q.xxy.add(q.yxx).mul(q.zyx)); };
export const hash2 = (p: any) => hash3(vec3(p, 7.7));
const D = () => detailTile();
/** rain on a surface: beads standing on it, rivulets on the sides. xy = slope, z = how much is water here */
export const rainDrops = Fn(([uv, steep, amount]: any) => {
  const out = vec3(0).toVar();
  for (const [s, r0, seed] of [[85, .30, 0], [48, .36, 9]] as const) { const q = uv.mul(s).add(vec2(0, U.time.mul(steep).mul(s * .012).mul(hash2(floor(uv.mul(s)).xx.add(seed)).x))), c = floor(q), h = hash2(c.add(seed)), d = fract(q).sub(.5).sub(h.xy.sub(.5).mul(.45)), r = mix(.08, r0, h.z), k = d.div(r), l = length(k), on = smoothstep(1, .82, l).mul(step(h.z.mul(.9), amount)); out.addAssign(vec3(k.mul(on).mul(l).mul(.9), on)); }
  return out;
});
/** road dust: more near the ground, in clouds. 0..1 */
export const dustAt = (P: any, N: any, dirt: any) => { const n = texture(D(), face2(P, N).mul(.55)).b, low = smoothstep(.70, .06, P.y); return saturate(low.mul(low).mul(.95).add(N.y.max(0).mul(.16)).add(n.sub(.5).mul(low.mul(.7).add(.16)))).mul(dirt); };
/** colour of road film: ground stone and rubber, hardly brown */ export const FILM = vec3(.155, .143, .125);

export interface SolidIn { id: any; ao: any; /** place in the car, metres */ P: any; /** unit normal in the car's frame */ N: any; col: any; uv: any; /** car frame -> view */ toView: (n: any) => any; /** rgb glow of a lamp material */ glow: (id: any) => any; dirt: any; /** wheel frame: place from the hub (x across), and [tyre radius, rim radius, half width] */ hub?: { P: any; dim: any; /** normal in the wheel's own frame, if N is not */ N?: any; on?: any }; caliper?: any; rim?: any; trim?: any; heat?: any; plate?: (uv: any) => any; tex?: (uv: any, page: any) => any; screen?: (uv: any) => any; /** what a mirror shows here: rgb light, a = 1 when there is a picture */ mirror?: (P: any) => any; /** cheap = far or many: no fine relief */ cheap?: boolean; /** 1 = a lamp here is smashed */ broken?: any; /** the tyre's side, if not the common one (detail.ts) */ side?: () => any; /** age: rust, pits (patina.ts) */ wear?: (v: { id: any; is: (...m: string[]) => any; col: any; ro: any; me: any; nr: any; coat: any; oc: any; N: any; P: any; near: any }) => void }
/** colour, roughness, metal, normal (car frame), glow and shade for everything that is neither paint nor glass */
export function solid(s: SolidIn) {
  const col = vec3(0).toVar('cCol'), ro = float(.5).toVar('cRo'), me = float(0).toVar('cMe'), nr = vec3(0, 1, 0).toVar('cNr'), em = vec3(0).toVar('cEm'), coat = float(0).toVar('cCoat'), oc = float(1).toVar('cOc');
  const body = Fn(() => {
    const id = s.id.toInt(), is = (...m: string[]) => m.map((x) => id.equal(M[x])).reduce((a, b) => a.or(b)) as any, L = LOOKS.element(id), N = normalize(s.N).toVar(), P = s.P; col.assign(L.rgb); ro.assign(L.w); me.assign(METALS.element(id)); nr.assign(N); oc.assign(s.ao); em.assign(s.glow(id)); /* (worked out before any branch: what three keeps in variables must not be filled inside one) */ const seen = s.mirror ? s.mirror(P).toVar() : vec4(0); const near = saturate(float(1.6).sub(fwidth(P.x.add(P.y).add(P.z)).mul(900))).toVar();
    If(is('gen', 'genm', 'skin'), () => { col.assign(srgb(s.col.rgb)); ro.assign(s.col.a); me.assign(select(id.equal(M.genm), 1, 0)); });
    if (s.hub) {
      const H = s.hub.P, R = s.hub.dim, HN = s.hub.N ? normalize(s.hub.N) : N, r = length(H.yz), a = atan(H.z, H.y).div(Math.PI * 2);
      If(is('tyre'), () => {
        const tread = smoothstep(.62, .8, abs(dot(HN, vec3(0, H.y, H.z).div(r)))), v = r.sub(R.y).div(R.x.sub(R.y));
        if (!s.cheap) { // the side: letters stand out; the tread: sipes across the blocks (the long grooves are real)
          const wall = (s.side ?? tyreSide)(), uv = vec2(a.mul(-2).mul(sign(H.x)), v), px = vec2(1 / 1024, 0), t0 = (texture(wall, uv) as any).r, dU = (texture(wall, uv.add(px)) as any).r.sub(t0), dV = (texture(wall, uv.add(vec2(0, 1 / 100))) as any).r.sub(t0), radial = vec3(0, H.y, H.z).div(r), tang = cross(vec3(1, 0, 0), radial).mul(sign(H.x).negate()); nr.assign(normalize(N.sub(tang.mul(dU).add(radial.mul(dV)).mul(near.mul(1.5)).mul(tread.oneMinus())))); col.mulAssign(mix(1, .8, tread)); col.addAssign(vec3(.012).mul(smoothstep(.55, .85, t0)).mul(tread.oneMinus()));
          const blk = fract(a.mul(64).add(abs(H.x).mul(9)).add(select(H.x.greaterThan(0), .5, 0))), cut = smoothstep(.0, .05, blk).mul(smoothstep(.16, .11, blk)).mul(tread).mul(smoothstep(.1, .3, abs(H.x).div(R.z))); col.mulAssign(cut.mul(.8).oneMinus()); oc.mulAssign(cut.mul(.6).oneMinus());
        }
        ro.assign(mix(.62, .86, tread)); const du = texture(D(), vec2(a.mul(3), r.mul(4))).b; col.assign(mix(col, vec3(.09, .08, .068), s.dirt.mul(.5).add(.035).mul(du)));
      });
      If(is('disc'), () => { // cast iron or carbon-ceramic: rings from the pads, drilled holes
        const n = fract(sin(floor(r.mul(2600)).mul(12.9898)).mul(43758.5453)); if (!s.cheap) nr.assign(normalize(N.add(vec3(0, H.y, H.z).div(r).mul(n.sub(.5).mul(.55))))); /* (the rings throw light sideways: spokes of light across the disc) */ ro.assign(mix(.24, .40, n)); col.mulAssign(mix(.72, 1.05, n)); const f = saturate(abs(HN.x).mul(4).sub(3)), rr = r.div(R.y); if (!s.cheap) { const k = floor(rr.mul(9)), w = float(26), q = a.mul(w).add(k.mul(.37)), c = vec2(fract(q).sub(.5).mul(r).mul(6.283).div(w), fract(rr.mul(9)).sub(.5).mul(R.y).div(9)), hole = smoothstep(.0052, .0044, length(c)).mul(step(.52, rr)).mul(step(rr, .93)).mul(f); col.mulAssign(hole.mul(.95).oneMinus()); me.mulAssign(hole.oneMinus()); } if (s.heat) em.addAssign(mix(vec3(1, .03, .002), vec3(1, .17, .02), s.heat).mul(s.heat.mul(s.heat).mul(mix(float(1.2), float(2.2), U.night))).mul(f).mul(smoothstep(.45, .7, rr)));
      });
      If(is('rim'), () => { if (s.rim) { col.assign(s.rim.rgb); ro.assign(s.rim.w); me.assign(1); } const du = texture(D(), H.yz.mul(2.2)).b; const bd = saturate(du.add(s.dirt).sub(.55)).mul(.5).add(smoothstep(.2, .02, abs(HN.x)).mul(.12)); col.assign(mix(col, vec3(.05, .045, .04), bd)); ro.assign(mix(ro, .75, bd)); me.mulAssign(bd.oneMinus()); });
    }
    If(is('caliper'), () => { if (s.caliper) col.assign(s.caliper); });
    If(is('carbon'), () => { // 2 x 2 twill under clear resin: warp and weft lean different ways and take the light in turn
      const uv = face2(P, N).mul(1000 / 2.2), c = floor(uv), k = c.x.add(c.y).mul(.25), warp = step(.5, fract(k)), f = fract(uv).sub(.5), t = select(warp.greaterThan(.5), vec2(f.x.mul(.9), 0), vec2(0, f.y.mul(.9))); const fine = saturate(float(1.25).sub(fwidth(uv.x).add(fwidth(uv.y)).mul(.8))); nr.assign(bend(N, t.mul(.55).mul(fine))); col.mulAssign(mix(1, mix(.55, 1.7, warp), fine)); ro.assign(.34); me.assign(.5); coat.assign(1);
    });
    if (s.cheap) If(is('low', 'reflector'), () => { // a lamp of a street car is one flat face in the model: behind its glass stands a bowl of upright flutes, darker toward the edge of each
      const q = P.x.mul(62).add(P.z.mul(50)), c = fract(q).sub(.5), fine = saturate(float(1.5).sub(fwidth(q).mul(1.5))), t = hash2(vec2(floor(q), 4)); nr.assign(bend(N, vec2(c.mul(1.1).add(t.x.sub(.5).mul(.25)), t.y.sub(.5).mul(.22)).mul(fine.mul(.8).add(.1)))); col.mulAssign(t.z.mul(.22).add(.62)); ro.assign(mix(float(.30), float(.17), fine)); col.mulAssign(mix(float(.8), smoothstep(.5, .34, abs(c)).mul(.4).add(.6), fine)); });
    if (!s.cheap) {
      If(is('leather', 'plastic', 'stitch'), () => { const g = texture(D(), face2(P, N).mul(select(id.equal(M.leather), float(11), float(16)))), k = near.mul(select(id.equal(M.leather), float(.9), float(.45))); nr.assign(bend(N, g.rg.sub(.502).mul(k))); ro.addAssign(g.b.sub(.5).mul(.05)); if (s.trim) col.assign(select(id.equal(M.leather), s.trim, col)); });
      If(is('suede', 'cloth'), () => { const g = texture(D(), face2(P, N).mul(9)); col.mulAssign(g.a.mul(.5).add(.7)); });
      If(is('grille'), () => { // a honeycomb cut into black
        const uv = face2(P, N).mul(90), q = vec2(uv.x, uv.y.mul(1.1547)), r0 = q.add(vec2(fract(floor(q.y).mul(.5)), 0)), c = fract(r0).sub(.5), e = max(abs(c.x), abs(c.x).mul(.5).add(abs(c.y).mul(.866))), web = smoothstep(.36, .42, e); const fine = saturate(float(1.4).sub(fwidth(uv.x).add(fwidth(uv.y)).mul(1.2))); col.mulAssign(mix(float(.7), web.mul(1.6), fine)); oc.mulAssign(mix(float(.6), web.mul(.85).add(.15), fine)); });
      If(is('reflector', 'low', 'high', 'lens'), () => { const uv = face2(P, N).mul(210), c = fract(uv).sub(.5), fine = saturate(float(1.4).sub(fwidth(uv.x).add(fwidth(uv.y)).mul(1.1))); nr.assign(bend(N, c.mul(fine).mul(.30))); ro.assign(mix(ro.add(.10), ro, fine)); });
      If(is('brake', 'tail', 'left', 'right', 'redglass', 'amber', 'reverse'), () => { const uv = face2(P, N).mul(260), c = fract(uv).sub(.5); nr.assign(bend(N, c.mul(near).mul(.22))); /* inside a lens the light is lost toward its rim */ col.mulAssign(mix(float(.75), smoothstep(.5, .1, max(c.x.abs(), c.y.abs())).mul(.5).add(.5), near)); });
    }
    if (!s.cheap) If(is('reflector').and(P.z.lessThan(0)), () => { col.mulAssign(vec3(.42, .30, .30)); }); // smoked bowls behind red lamps
    If(is('left', 'right'), () => { col.assign(select(P.z.lessThan(0), vec3(.2, .004, .003), col)); });
    if (s.broken) If(s.broken.greaterThan(.5).and(is('low', 'high', 'drl', 'reflector', 'tail', 'brake', 'left', 'right', 'reverse', 'lens')), () => { /* a smashed lamp: the housing gapes dark, the bowl hangs crooked in it and is scratched dull, a shard or two of it is still bright */ const b = splinters(face2(P, N).mul(.8).add(.31)), dull = is('low', 'high', 'reflector').select(float(.42), float(.22)); col.assign(mix(col.mul(dull), vec3(.007), b.x)); ro.assign(mix(max(ro, .22), float(.7), b.x)); me.mulAssign(b.x.oneMinus()); nr.assign(bend(N, vec2(.22, -.30).add(b.zw.mul(.25)).mul(b.x.oneMinus()))); oc.mulAssign(b.x.mul(.6).oneMinus()); });
    if (s.plate) If(is('plate'), () => { col.assign(s.plate!(s.uv)); });
    if (s.tex) If(is('tex', 'texpaint'), () => { const t = s.tex!(s.uv, s.col.r); col.assign(t.rgb); ro.assign(t.a); });
    if (s.mirror) If(is('mirror'), () => { const m = seen; em.assign(m.rgb.mul(m.a)); col.mulAssign(m.a.oneMinus().mul(.98).add(.02)); me.mulAssign(m.a.oneMinus()); });
    if (s.screen) If(is('screen'), () => { em.assign(s.screen!(s.uv)); });
    s.wear?.({ id, is, col, ro, me, nr, coat, oc, N, P, near });
    // rain and dust lie on everything outside
    const d = dustAt(P, N, s.dirt).mul(select(is('tyre', 'leather', 'suede', 'screen', 'skin', 'cloth'), float(0), float(.7))); col.assign(mix(col, FILM, d)); ro.assign(mix(ro, .85, d)); me.mulAssign(d.oneMinus()); coat.mulAssign(d.oneMinus());
    return vec4(col, 1);
  })();
  return { color: body, rough: ro, metal: me, normal: s.toView(nr), glow: em, ao: oc, coat };
}
