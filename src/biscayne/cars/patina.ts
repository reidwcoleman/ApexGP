import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { grow } from '../finer';
import { bend, face2, srgb } from './mats';
import { U } from '../uniforms';
import { detailTile } from './detail';
const { Fn, If, abs, atan, clamp, dot, float, floor, fract, fwidth, length, max, min, mix, mx_cell_noise_float, mx_noise_float, saturate, select, smoothstep, step, texture, vec2, vec3, vec4 } = TSL as any;
/** Thirty-odd years in salt air, for the old pickup. Where rust blisters stand, where the lacquer has let go and where rain has drawn things down is one picture of the body from five sides (tools/biscayne/blender/cars/mule/patina.py);
 *  what is smaller than a finger is worked out here: the single blisters, the torn edge of the lacquer and its pale rim, chalk, dust. The colour chosen in the garage is the one that has faded: the wear stays */
let pic: THREE.Texture | undefined; export const loadWear = async () => { if (pic) return; const t = new THREE.Texture(); await grow(t, 'cars/mule_wear.webp', 1); t.flipY = false; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; t.name = 'cars.wear'; pic = t; };
const W = 1536, H = 1860, S = 1536 / 5.5, Z1 = 2.60, Y1 = 1.868, X1 = 1.022, T = (uv: any) => texture(detailTile(), uv);
/** the picture at a place of the body: the side that faces us most */
const at = (P: any, N: any) => { const a = abs(N), side = a.x.greaterThan(max(a.y.mul(.85), a.z)), top = a.y.greaterThan(a.z), u = select(side.or(top), float(Z1).sub(P.z), float(X1).sub(P.x)).mul(S), v = select(side, float(Y1).sub(P.y), select(top, float(X1).sub(P.x), float(Y1).sub(P.y))).mul(S), o = select(side, vec2(0, N.x.greaterThan(0).select(0, 424)), select(top, vec2(0, 848), vec2(N.z.greaterThan(0).select(0, 592), 1432))), dots = max(length(fwidth(P)).mul(S * .7), 1); return (texture(pic!, vec2(u, v).add(o).div(vec2(W, H))) as any).level(dots.log2()).rgb; };
/** the tired springs: height as the body was drawn, before it sagged */ const unsag = (P: any) => P.y.add(saturate(float(1.45).sub(P.z).div(3.15)).mul(saturate(P.x.add(.95).div(1.9))).mul(.025));
// linear colours: the dull silver below the second crease, the wing from the junk yard, limestone road dust, rust (core, rim), primer
const SILVER = vec3(.258, .268, .248), IVORY = vec3(.50, .48, .415), DUST = vec3(.485, .423, .314), FILM = .65 /* (on the glass it is a thin film: as much light as the dust there gave before it was limestone's colour) */, CORE = vec3(.040, .0145, .0085), ORANGE = vec3(.235, .068, .017), PRIMER = vec3(.24, .235, .22);
/** a step in a distance or a noise, as sharp as the dots on the screen allow */ const crisp = (k: any, min_: number, max_ = .2) => { const e = clamp(fwidth(k).mul(.75), min_, max_); return smoothstep(e.negate(), e, k); };
/** for `paint` (paint.ts): bias = the corner's own [rust, bare, kept from the sun], ivory = 1 on the wing from another truck */
export const wearPaint = (P: any, bias: any, ivory: any, _door?: any) => (v: any) => {
  const { col, ro, me, nr, cn, cc, cr, ao, N, near } = v, q = face2(P, N), w = at(P, N).toVar(), t1 = T(q.mul(1.1)).toVar(), t2 = T(q.mul(5.3).add(.31)).toVar(), t3 = T(q.mul(17.7)).toVar(), n1 = t1.b, n2 = t2.b, n3 = t3.b, speck = t3.a.sub(.5).mul(near), fresh = bias.z.toVar(), iv = float(ivory).toVar(), y = unsag(P).toVar(), ax = abs(P.x);
  // whose colour: the garage's above the second crease, silver below it, the other wing off-white all over; metres of uneven fading over everything
  const lower = crisp(float(.668).sub(y), .0008).toVar(), tone = n1.sub(.5).mul(.11).add(n2.sub(.5).mul(.04)).add(1), base = mix(mix(col, SILVER, lower), IVORY, iv).toVar(), grey = dot(base, vec3(.3, .59, .11)), high = smoothstep(.62, 1.15, y).toVar();
  const faded = mix(base, mix(vec3(grey), base, .72).mul(1.14).add(.014), high.mul(saturate(n1.mul(1.3).sub(.12))).mul(fresh.oneMinus()).mul(lower.oneMinus())).toVar(); col.assign(faded.mul(tone).mul(mix(float(1), float(.80), fresh)));
  // what lacquer is left on upright sheet has gone soft (a sharp one mirrors the trees in blotches); low down the road has taken it off
  const low = smoothstep(.95, .50, y).toVar(), wear_ = saturate(low.add(n2.sub(.5).mul(.55).mul(low.add(.3))));
  me.assign(lower.mul(iv.oneMinus()).mul(.22)); ro.assign(mix(float(.40), float(.55), wear_)); cc.assign(mix(float(.46), float(.22), wear_)); cr.assign(mix(float(.16), float(.30), wear_).add(n3.sub(.5).mul(.04)).add(speck.mul(.05)));
  // what looks up: dulled everywhere, and in ragged islands the lacquer is gone altogether, with a pale lifting rim where it tears
  const flat_ = smoothstep(.55, .84, N.y).toVar(), haze = flat_.mul(n1.mul(.5).add(.30)).mul(fresh.oneMinus()).toVar(), chalk = mix(col.mul(.45).add(vec3(.232, .258, .272)), vec3(.52, .505, .455), iv).toVar();
  col.assign(mix(col, chalk, haze.mul(.34))); ro.addAssign(haze.mul(.10)); cc.mulAssign(haze.mul(.45).oneMinus()); cr.addAssign(haze.mul(.14));
  // (the torn edge: crumbs and pinholes of it either side, from noise of a hand's and a finger's width)
  const broad = w.y.sub(.5).mul(.08).toVar(), edge_ = smoothstep(.040, .012, abs(broad)), satel = T(q.mul(2.9).add(vec2(.43, .19))).b.sub(.60).mul(.115).add(T(q.mul(9.3).add(.7)).b.sub(.56).mul(.055));
  const sd = mix(float(-.035), broad.add(satel.mul(edge_)).add(n2.sub(.5).mul(.024)).add(n3.sub(.5).mul(.012)).add(speck.mul(.004)), flat_).add(bias.y.mul(.01)).toVar(), gone = crisp(sd, .0004, .012).mul(iv.oneMinus()).toVar(), wide = smoothstep(.38, .76, t2.g.mul(.3).add(n1.mul(.7))).mul(.0095).add(.0022), rim = crisp(sd.add(wide), .0004, .006).mul(gone.oneMinus()).mul(iv.oneMinus()).mul(flat_).toVar();
  // under it the colour coat, powdered by the sun: rain has washed it in streaks and left grime in the low places, mildew specks it, a few crumbs of lacquer are left; where the sun has had it longest the grey primer comes through
  const drift = T(vec2(P.x.mul(5.1).add(n1.mul(.12)), P.z.mul(.55))).b, t4 = T(q.mul(2.2).add(vec2(.13, .57))).toVar(), crumbs = smoothstep(.70, .80, n3.mul(.65).add(n2.mul(.35))).mul(smoothstep(.10, .0, sd)), dry = chalk.mul(.90).mul(n1.sub(.5).mul(.40).add(n2.sub(.5).mul(.22)).add(drift.sub(.5).mul(.42)).add(t4.b.sub(.5).mul(.30)).add(speck.mul(.22)).add(1)).toVar();
  dry.assign(mix(dry, vec3(.150, .135, .110), smoothstep(.56, .80, drift.mul(.55).add(t4.b.mul(.45))).mul(.42))); dry.assign(mix(dry, vec3(.055, .060, .052), smoothstep(.66, .84, n3.mul(.55).add(t4.b.mul(.45))).mul(smoothstep(.70, .95, t3.a)).mul(.75)));
  const prime = crisp(t4.b.mul(.55).add(n2.mul(.30)).add(n3.mul(.15)).add(smoothstep(.02, .045, broad).mul(.10)).sub(.69), .005).mul(smoothstep(.012, .03, broad)); dry.assign(mix(dry, PRIMER.mul(n3.mul(.35).add(.85)), prime.mul(.85)));
  col.assign(mix(col, mix(dry, faded.mul(.92), crumbs.mul(.85)), gone)); ro.assign(mix(ro, float(.80).sub(crumbs.mul(.35)), gone)); me.mulAssign(gone.oneMinus()); cc.mulAssign(gone.oneMinus()); cr.assign(mix(cr, .5, gone));
  const lift = rim.mul(n3.mul(.9).add(.45)); col.assign(mix(col, chalk.mul(.55).add(vec3(.31, .33, .34)), saturate(lift.mul(.85)))); ro.assign(mix(ro, .55, rim)); cc.mulAssign(rim.mul(.6).oneMinus());
  // the other wing came with its own knocks: patches of primer no one painted over
  const bare = iv.mul(crisp(n2.mul(.55).add(n3.mul(.25)).add(n1.mul(.20)).sub(.70), .006)).toVar(); col.assign(mix(col, PRIMER.mul(n3.mul(.3).add(.85)), bare)); cc.mulAssign(bare.oneMinus()); ro.assign(mix(ro, .7, bare));
  // rust water and road film drawn down by the rain
  const run = saturate(w.z.mul(n2.mul(.6).add(.70))).toVar(); col.mulAssign(mix(vec3(1), vec3(.66, .44, .27), run.mul(.78))); cc.mulAssign(run.mul(.45).oneMinus()); ro.addAssign(run.mul(.14));
  // rust: blisters of 4 to 15 mm standing in clusters, each dark brown in its heart with a thin orange ring; the paint lifts round them
  const zone = w.x.add(bias.x.mul(.5)).toVar(), bq = q.mul(13.3).add(.11), bn = T(bq).b.toVar(), k = zone.mul(.95).add(bn.sub(.5).mul(1.5)).add(n3.sub(.5).mul(.55)).add(speck.mul(.12)).sub(.04).toVar(), on = smoothstep(.06, .24, zone);
  const skirt = crisp(k.sub(.66), .008).mul(on).toVar(), heart = crisp(k.sub(.76), .008).mul(on).toVar(), swell = smoothstep(.50, .66, k).mul(skirt.oneMinus()).mul(on), hole = crisp(zone.add(bn.sub(.5).mul(.35)).sub(.93), .006).toVar();
  col.assign(mix(col, col.mul(vec3(.90, .66, .50)), swell.mul(.8))); col.assign(mix(col, ORANGE.mul(n3.mul(.8).add(.6)), skirt)); col.assign(mix(col, CORE.mul(t3.a.mul(.9).add(.55)).add(ORANGE.mul(smoothstep(.62, .80, n2).mul(.25))), heart)); col.assign(mix(col, vec3(.004, .0033, .003), hole)); ro.assign(mix(ro, .93, skirt)); ro.assign(mix(ro, 1, hole)); me.mulAssign(skirt.oneMinus()); cc.mulAssign(skirt.oneMinus());
  const g = .006, sx = T(bq.add(vec2(g, 0))).b.sub(bn), sy = T(bq.add(vec2(0, g))).b.sub(bn), relief = vec2(sx, sy).negate().mul(swell.mul(2.6).add(skirt.mul(3.2))).add(t3.rg.sub(.502).mul(heart.mul(.6).add(gone.mul(.07)))).mul(near.mul(.8).add(.2)).toVar(); nr.assign(bend(nr, relief)); cn.assign(bend(cn, relief));
  // limestone dust: low down, fanned out thick behind each wheel; on the tail it lies up to a third of the gate, to a ragged edge with spatter over it
  const side = smoothstep(.70, .86, ax), fan = (zw: number) => { const d = float(zw - .36).sub(P.z); return smoothstep(0, .14, d).mul(smoothstep(1.05, .30, d)).mul(smoothstep(1.04, .52, y.add(d.mul(.22)))); };
  const thick = saturate(smoothstep(.80, .46, y).mul(.55).add(max(fan(1.68), fan(-1.68)).mul(side).mul(.85)).add(flat_.mul(.04))).mul(n1.mul(1.0).add(.45)).add(speck.mul(.5).mul(smoothstep(1.0, .5, y))).toVar();
  /* (worked out only where the tail is, and the spatter only along its edge: noise is dear) */ If(N.z.lessThan(-.5), () => {
    const rain = mx_noise_float(vec2(P.x.mul(21), y.mul(2.4))).toVar(), lip = y.sub(.862).sub(n1.sub(.5).mul(.15)).sub(rain.mul(.042)).sub(n3.sub(.5).mul(.018)).toVar(), drop = float(0).toVar();
    If(lip.lessThan(.10).and(near.greaterThan(0)), () => { const cell = vec2(P.x, y).mul(91).add(n2.mul(.35)).toVar(), own = floor(cell).toVar(), h1 = mx_cell_noise_float(own.add(.5)).toVar(), h2 = mx_cell_noise_float(own.add(37.5)), h3 = mx_cell_noise_float(own.add(91.5)), r = h1.mul(h1).mul(.20).add(.03).toVar(); drop.assign(smoothstep(r.add(.05), r.sub(.03), length(fract(cell).sub(vec2(h2, h3).mul(.5).add(.25)))).mul(step(.45, h1)).mul(near)); });
    const tail = smoothstep(.070, -.080, lip).mul(mix(float(.44), float(.88), smoothstep(.87, .68, y))).mul(smoothstep(.15, .65, rain).mul(smoothstep(.66, .80, y)).mul(.45).oneMinus()).mul(n1.mul(.3).add(.85)).add(smoothstep(.10, .0, lip).mul(drop).mul(.34)); // (the rain has run down it in streaks and washed some off; the spatter over the edge is round drops of 1 to 5 mm, one to a cell of 11 mm, many cells empty: bands of noise read as little worms)
    thick.assign(mix(thick, saturate(tail).mul(.90), smoothstep(-.5, -.9, N.z)));
  });
  // a film of it round the door handle and the tailgate's latch, with the fingers' wipes through it
  const hand = max(smoothstep(.17, .06, length(vec2(P.z.add(.062), y.sub(1.015).mul(1.5)))).mul(smoothstep(.90, .95, ax)), smoothstep(.20, .06, length(vec2(P.x, y.sub(1.11).mul(1.8)))).mul(smoothstep(-2.66, -2.70, P.z))), wipes = smoothstep(.50, .62, T(vec2(P.z.add(P.x).mul(2.6).add(y.mul(2.2)), y.mul(11).sub(P.z.mul(3.5)))).b);
  const dust = saturate(thick.add(hand.mul(float(.42).sub(wipes.mul(.5))))).mul(.86).toVar(); col.assign(mix(col, DUST.mul(n2.mul(.3).add(.85)), dust)); ro.assign(mix(ro, .88, dust)); me.mulAssign(dust.oneMinus()); cc.mulAssign(dust.mul(.9).oneMinus()); cr.assign(mix(cr, .4, dust));
  // the storm surge: it stood to half way up the wheels. A thin silt line, hard below and soft above, broken; under it everything a little greyer
  const tide = y.sub(.55).sub(T(vec2(P.x.add(P.z).mul(.42), .37)).b.sub(.5).mul(.045)), line = smoothstep(-.003, .001, tide).mul(smoothstep(.030, .004, tide)).mul(smoothstep(.30, .55, n2.mul(.6).add(n1.mul(.4)))), under = smoothstep(.002, -.002, tide);
  col.mulAssign(mix(vec3(1), vec3(.86, .84, .81), under.mul(.55))); col.assign(mix(col, vec3(.135, .112, .088), line.mul(.55).mul(flat_.oneMinus()))); ro.assign(mix(ro, .85, line.mul(.55))); cc.mulAssign(line.mul(.5).oneMinus());
  col.mulAssign(mix(float(1), ao.mul(.55).add(.45), .8)); ao.mulAssign(skirt.mul(.16).oneMinus());
};
/** for `solid` (mats.ts): steel with paint on it (`texpaint`: tint = its colour, a = how far gone), chrome that has gone dull and is pitted (tint.a), rubber gone grey, dust-brown tyres. s = metres a unit of P */
export const wearSolid = (tint: any) => (v: any) => {
  const { is, col, ro, me, nr, N, P, near } = v, q = face2(P, N), n1 = T(q.mul(2.3).add(.17)).b.toVar(), n2 = T(q.mul(9.7)).b.toVar(), t3 = T(q.mul(31)).toVar(), a = tint.w;
  /* rust: dark brown, a dull red-brown where it is thin */ const rusty = (k: any, n: any) => mix(vec3(.112, .050, .024), CORE, saturate(k.mul(1.3).add(n.sub(.5).mul(1.0)))).mul(n.mul(.5).add(.75));
  If(is('texpaint'), () => { const k = n1.mul(.40).add(n2.mul(.34)).add(t3.b.mul(.26)).add(a.sub(.5).mul(1.05)), R = crisp(k.sub(.62), .012); const c = srgb(tint.xyz).mul(n2.mul(.24).add(.84)).mul(n1.sub(.5).mul(.2).add(1)); col.assign(mix(mix(c, c.mul(vec3(.74, .55, .40)), smoothstep(.44, .62, k)), rusty(smoothstep(.62, .94, k), t3.a.mul(.4).add(n2.mul(.6))), R)); ro.assign(mix(float(.58), float(.93), R)); me.assign(0); nr.assign(bend(nr, t3.rg.sub(.502).mul(R.mul(.9)).mul(near))); });
  If(is('chrome', 'satin'), () => { const film = smoothstep(.25, .8, n1.mul(.6).add(n2.mul(.4)).add(a.sub(.5).mul(.7))), k = n2.mul(.52).add(t3.b.mul(.30)).add(n1.mul(.18)).add(a.sub(.5).mul(.62)), pit = crisp(k.sub(.72), .012); col.assign(mix(col.mul(vec3(.78, .77, .74)), vec3(.30, .285, .255), film.mul(.66))); ro.assign(mix(float(.25), float(.54), film)); col.assign(mix(col, rusty(smoothstep(.72, .95, k), t3.a), pit)); me.assign(mix(me.mul(film.mul(.30).oneMinus()), 0, pit)); ro.assign(mix(ro, .92, pit)); });
  // the front bumper: bare steel; rust only round its bolts (mule/body.py, x = +-.42 and +-.66) and where the right corner was pushed in
  If(is('genm').and(P.z.greaterThan(2.25)).and(P.y.lessThan(.74)), () => {
    const bx = min(abs(abs(P.x).sub(.42)), abs(abs(P.x).sub(.66))), size = mx_noise_float(vec2(P.x.mul(4.1), .7)).mul(.010).add(P.x.mul(7).sin().mul(.009)) /* (no two alike) */, bolt = smoothstep(.025, .010, length(vec2(bx, P.y.sub(.648))).sub(size).add(n2.sub(.5).mul(.040)).add(t3.b.sub(.5).mul(.022)));
    const run = smoothstep(.012, .001, bx.add(t3.b.sub(.5).mul(.016))).mul(smoothstep(.548, .645, P.y)).mul(smoothstep(.652, .640, P.y)).mul(select(P.x.lessThan(0), float(.8), float(.35))), hit = length(vec2(P.x.add(.76).mul(.75), P.y.sub(.60))).add(n2.sub(.5).mul(.16));
    const k = saturate(bolt.add(run).add(smoothstep(.15, .04, hit).mul(crisp(n2.mul(.6).add(t3.b.mul(.4)).sub(.47), .02)))).toVar();
    col.assign(mix(srgb(tint.xyz).mul(n1.sub(.5).mul(.12).add(1)), rusty(n2, t3.a).mul(.68), k)); me.assign(smoothstep(.9, .55, k)) /* a thin stain is still bare metal, only browned: half-way to paint it shone as a white ring, a bullet hole */; ro.assign(mix(mix(float(.26), float(.35), smoothstep(.3, .7, n1)), .9, k));
  });
  // the left headlamp's bowl and lens have gone yellow with the salt and the sun
  If(is('reflector').and(P.x.greaterThan(0)).and(P.z.greaterThan(2)), () => { col.mulAssign(vec3(.88, .77, .48).mul(n2.mul(.3).add(.85))); ro.assign(.34); });
  If(is('rubber'), () => { col.assign(mix(vec3(.022, .0215, .021), vec3(.080, .072, .062), saturate(n1.mul(.9).add(N.y.max(0).mul(.5)).sub(.32)))); ro.assign(.86); });
  If(is('tyre'), () => { col.assign(mix(col.mul(1.35), vec3(.078, .060, .043), saturate(n1.mul(1.1).add(n2.mul(.4)).sub(.45)))); ro.addAssign(.04); });
  If(is('grille', 'under'), () => { col.assign(mix(col, vec3(.060, .044, .030), saturate(n1.mul(.8).add(n2.mul(.5)).sub(.45)))); });
};

// ---------------- the windscreen: a film of pale dust that only the two wipers have cleared away (their pivots and throw: moving.ts, the same measures the rain uses)
type Blades = { at: [number, number][]; a: [number, number] }; type Glazing = { ok: boolean; y0: number; y1: number; rake: number };
/** how much of the glass at this place is dusty, 0..~.3 */
const veil = (P: any, pane: Glazing, w: Blades) => {
  const s = P.y.sub(pane.y0).mul(pane.rake); let swept: any = float(0), edge: any = float(0), arc: any = float(0);
  for (const [px, R] of w.at) {
    const d = vec2(P.x.sub(px), s.sub(.02)), r = length(d), f = float(w.a[0]).sub(atan(d.y, d.x)).div(w.a[0] - w.a[1]), inF = smoothstep(-.015, .012, f).mul(smoothstep(1.015, .988, f)), inR = smoothstep(R * .16 - .012, R * .16 + .012, r).mul(smoothstep(R + .010, R - .006, r)), here = inF.mul(inR);
    swept = max(swept, here); /* what the blade pushed up lies in a line along the end of its stroke and at its turning places */ edge = max(edge, smoothstep(.022, .002, abs(r.sub(R + .010))).mul(inF).max(smoothstep(.040, .004, abs(f.sub(1.02)).mul(r).mul(w.a[0] - w.a[1])).mul(inR)).mul(smoothstep(-.35, .45, mx_noise_float(vec2(r.mul(23), f.mul(5.1).add(px * 3))))));
    arc = max(arc, smoothstep(.42, .72, mx_noise_float(vec2(r.mul(190), f.mul(2.6).add(px * 7)))).mul(here)); // the fine arcs a tired blade leaves
  }
  const n = mx_noise_float(P.mul(vec3(7, 9, 7))).mul(.5).add(mx_noise_float(P.mul(vec3(23, 31, 23))).mul(.3)), low = smoothstep(.20, .02, s), top = smoothstep(.66, .84, s), side = smoothstep(.52, .76, abs(P.x));
  const dirty = float(.060).add(low.mul(.13)).add(side.mul(.05)).add(top.mul(.03)).mul(n.add(1)), clean = float(.008).add(arc.mul(.035));
  return saturate(mix(dirty, clean, swept).add(edge.mul(.055).mul(n.add(1)).mul(swept.oneMinus()))).mul(smoothstep(-.045, .0, s));
};
/** for the glass seen from outside (paint.ts glass, premultiplied): `front` = this is the windscreen */
export const wearGlass = (G: any, P: any, front: any, pane: Glazing, w: Blades) => {
  if (!pane.ok) return G; const d = Fn(() => { const v = float(0).toVar(); If(front.and(P.z.greaterThan(-.2)), () => { v.assign(veil(P, pane, w)); }); return v; })().toVar();
  return { ...G, color: vec4(mix(G.color.rgb, DUST.mul(FILM), d.mul(.85)), G.color.a), alpha: saturate(G.alpha.add(d.mul(.55))), rough: mix(G.rough, float(.55), saturate(d.mul(3.5))) };
};
/** the same film from the driver's seat (paint.ts glassInside: light added, and how much it takes away) */
export const wearGlassInside = (In: any, P: any, pane: Glazing, w: Blades) => {
  if (!pane.ok) return In; const d = Fn(() => { const v = float(0).toVar(); If(P.z.greaterThan(0).and(P.y.greaterThan(pane.y0 - .06)).and(abs(P.x).lessThan(.80)), () => { v.assign(veil(P, pane, w)); }); return v; })().toVar();
  return vec4(In.rgb.add(U.sunColor.mul(DUST.mul(FILM)).mul(d).mul(.060)), saturate(In.a.add(d.mul(.20))));
};
