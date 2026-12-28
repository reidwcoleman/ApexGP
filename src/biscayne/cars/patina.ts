import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ROOT } from '../bx';
import { U } from '../uniforms';
import { bend, face2, srgb } from './mats';
import { detailTile } from './detail';
const { If, abs, clamp, dot, exp, float, floor, fract, fwidth, length, max, min, mix, saturate, select, smoothstep, step, texture, vec2, vec3 } = TSL as any;
/** Forty summers by the sea, for the old pickup. Where it rusts, where the paint is worn to the primer and where brown water has run down is one picture of the whole body from five sides (tools/biscayne/blender/cars/mule/patina.py);
 *  what is smaller than a finger is worked out here: the ragged edge of the rust, blisters under the paint, chalk, scale. The colour chosen in the garage is the one that has faded: the wear stays */
let pic: THREE.Texture | undefined; export const loadWear = async () => { if (pic) return; const t = await new THREE.TextureLoader().loadAsync(ROOT + 'cars/mule_wear.webp'); t.flipY = false; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.name = 'cars.wear'; pic = t; };
const W = 1536, H = 1860, S = 1536 / 5.376, Z1 = 2.505, Y1 = 1.868, X1 = 1.022, T = (uv: any) => texture(detailTile(), uv);
/** the picture at a place of the body: the side that faces us most */
const at = (P: any, N: any) => { const a = abs(N), side = a.x.greaterThan(max(a.y.mul(.85), a.z)), top = a.y.greaterThan(a.z), u = select(side.or(top), float(Z1).sub(P.z), float(X1).sub(P.x)).mul(S), v = select(side, float(Y1).sub(P.y), select(top, float(X1).sub(P.x), float(Y1).sub(P.y))).mul(S), o = select(side, vec2(0, N.x.greaterThan(0).select(0, 424)), select(top, vec2(0, 848), vec2(N.z.greaterThan(0).select(0, 592), 1432))), dots = max(length(fwidth(P)).mul(S * .7), 1); return (texture(pic!, vec2(u, v).add(o).div(vec2(W, H))) as any).level(dots.log2()).rgb; };
/** rust itself, 0..1 = young and orange .. old, dark scale */ const rusty = (k: any, n: any) => mix(vec3(.255, .092, .028), vec3(.050, .0225, .0140), saturate(k.mul(1.15).add(n.sub(.5).mul(1.1)))).mul(n.mul(.5).add(.75));
const CREAM = vec3(.555, .515, .405), MUSTARD = vec3(.40, .245, .062), PRIMER = vec3(.36, .355, .335), OXIDE = vec3(.235, .10, .072);
/** for `paint` (paint.ts): bias = the corner's own [rust, bare, kept from the sun], ivory = 1 on the parts that were always cream, door = 1 on the left door, which came off another car */
export const wearPaint = (P: any, bias: any, ivory: any, door: any) => (v: any) => {
  const { col, ro, me, nr, cn, cc, cr, ao, N, near } = v, q = face2(P, N), w = at(P, N).toVar(), n1 = T(q.mul(1.1)).b.toVar(), n2 = T(q.mul(5.3).add(.31)).b.toVar(), t3 = T(q.mul(17.7)).toVar(), n3 = t3.b, ax = abs(P.x), fresh = bias.z;
  // whose colour: cream below the crease and on the roof, the other door mustard all over
  const edge = fwidth(P.y).mul(.7).add(.0006), two = max(max(smoothstep(edge, edge.negate(), P.y.sub(.7085)).mul(step(.70, ax)), step(1.1885, P.y).mul(step(-.60, P.z)).mul(step(P.z, .86))), ivory).toVar(), base = mix(mix(col, CREAM, two), MUSTARD, door).toVar();
  // chalk: the sun takes the binder out of the paint, most on what looks up
  const up = saturate(N.y.mul(1.1)), chalk = saturate(up.mul(.62).add(smoothstep(.45, 1.15, P.y).mul(.22)).add(n1.sub(.5).mul(.75)).add(n2.sub(.5).mul(.22)).add(.16)).mul(fresh.oneMinus()).toVar(), grey = dot(base, vec3(.3, .59, .11));
  col.assign(mix(base.mul(n2.sub(.5).mul(.22).add(.90)), mix(vec3(grey), base, .52).mul(1.18).add(.050), chalk.mul(.85))); me.assign(0); ro.assign(mix(float(.50), float(.78), chalk)); cc.assign(mix(float(.80), float(.03), saturate(chalk.mul(1.7)))); cr.assign(mix(float(.16), float(.46), saturate(chalk.mul(1.5).add(n3.sub(.5).mul(.4))))); /* fine scratches of a thousand washes */ cr.addAssign(near.mul(t3.a.sub(.5)).mul(.08));
  const rustAt = w.x.add(bias.x.mul(.52)).add(n2.sub(.5).mul(.22)).add(n3.sub(.5).mul(.20)).add(t3.a.sub(.5).mul(.05).mul(near)).toVar(), e = clamp(fwidth(rustAt).mul(.8), .012, .25), R = smoothstep(e.negate(), e, rustAt.sub(.52)).toVar(), bareAt = w.y.add(bias.y.mul(.5)).add(n2.sub(.5).mul(.30)).add(n3.sub(.5).mul(.24)), e2 = clamp(fwidth(bareAt).mul(.8), .016, .25), B = smoothstep(e2.negate(), e2, bareAt.sub(.56)).mul(fresh.oneMinus()).toVar();
  // worn through: a pale filler here, red oxide there, thin paint round it
  col.mulAssign(smoothstep(.36, .56, bareAt).mul(.16).add(1)); const prim = mix(PRIMER, OXIDE, smoothstep(.50, .66, n1.mul(.7).add(n2.mul(.3)))).mul(n3.mul(.25).add(.86)); col.assign(mix(col, prim, B.mul(.92))); ro.assign(mix(ro, .82, B)); cc.mulAssign(B.oneMinus());
  // brown water and grime
  const run = saturate(w.z.mul(n2.mul(.5).add(.72)).mul(1.05)); col.mulAssign(mix(vec3(1), vec3(.70, .50, .33), run.mul(.72))); cc.mulAssign(run.mul(.55).oneMinus()); col.mulAssign(mix(float(1), ao.mul(.55).add(.45), .8));
  // blisters: rust that has not come through yet lifts the paint; then the ragged edge, then scale
  const swell = smoothstep(.30, .50, rustAt).mul(R.oneMinus()), g = .0035, sx = T(q.mul(5.3).add(.31).add(vec2(g, 0))).b.sub(n2), sy = T(q.mul(5.3).add(.31).add(vec2(0, g))).b.sub(n2), slope = vec2(sx, sy); col.assign(mix(col, col.mul(vec3(.80, .56, .40)), swell.mul(.75)));
  const r = rusty(smoothstep(.52, .86, rustAt), n3.mul(.6).add(t3.a.mul(.4))); col.assign(mix(col, r, R)); ro.assign(mix(ro, .93, R)); cc.mulAssign(R.oneMinus()); const rough = slope.negate().mul(swell.mul(1.6).add(R.mul(2.0))).add(t3.rg.sub(.502).mul(R.mul(.55).add(B.mul(.12)))).mul(near.mul(.8).add(.2)).toVar(); nr.assign(bend(nr, rough)); cn.assign(bend(cn, rough)); ao.mulAssign(R.mul(.18).oneMinus());
};
/** for `solid` (mats.ts): steel with paint on it (`texpaint`: tint = its colour, a = how far gone), chrome that has gone dull and is pitted (tint.a), rubber gone grey. s = metres a unit of P */
export const wearSolid = (tint: any) => (v: any) => {
  const { is, col, ro, me, nr, oc, N, P, near } = v, q = face2(P, N), n1 = T(q.mul(2.3).add(.17)).b.toVar(), n2 = T(q.mul(9.7)).b.toVar(), t3 = T(q.mul(31)).toVar(), a = tint.w;
  If(is('texpaint'), () => { const k = n1.mul(.40).add(n2.mul(.34)).add(t3.b.mul(.26)).add(a.sub(.5).mul(1.05)), e = clamp(fwidth(k), .012, .2), R = smoothstep(e.negate(), e, k.sub(.60)); const c = srgb(tint.xyz).mul(n2.mul(.24).add(.84)); col.assign(mix(mix(c, c.mul(vec3(.72, .52, .38)), smoothstep(.40, .60, k)), rusty(smoothstep(.60, .92, k), t3.a.mul(.4).add(n2.mul(.6))), R)); ro.assign(mix(float(.62), float(.94), R)); me.assign(0); nr.assign(bend(nr, t3.rg.sub(.502).mul(R.mul(.9)).mul(near))); });
  If(is('chrome', 'satin'), () => { const film = smoothstep(.25, .8, n1.mul(.6).add(n2.mul(.4)).add(a.sub(.5).mul(.7))), k = n2.mul(.52).add(t3.b.mul(.30)).add(n1.mul(.18)).add(a.sub(.5).mul(.62)), e = clamp(fwidth(k), .012, .22), pit = smoothstep(e.negate(), e, k.sub(.72)); col.assign(mix(col.mul(vec3(.80, .79, .76)), vec3(.30, .285, .26), film.mul(.62))); ro.assign(mix(float(.13), float(.44), film)); col.assign(mix(col, rusty(smoothstep(.72, .95, k), t3.a), pit)); me.assign(mix(me.mul(film.mul(.30).oneMinus()), 0, pit)); ro.assign(mix(ro, .92, pit)); });
  If(is('rubber'), () => { col.assign(mix(vec3(.021, .0205, .020), vec3(.075, .072, .068), saturate(n1.mul(.9).add(N.y.max(0).mul(.5)).sub(.35)))); ro.assign(.88); });
  If(is('tyre'), () => { col.assign(mix(col.mul(1.4), vec3(.044, .041, .037), n1.mul(.40))); });
  If(is('grille', 'under'), () => { col.addAssign(vec3(.020, .016, .012).mul(n1)); void oc; });
};
void U; void exp; void floor; void fract; void min;
