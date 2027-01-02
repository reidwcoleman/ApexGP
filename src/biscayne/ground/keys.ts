import * as TSL from 'three/tsl';
import { KIND } from '../ctx';
import { HOUSE, RUT } from './gate';
import { SURF, type tools } from './kit';
import { leaves, lum } from './mats';
/** The ground of the Keys (all soft kinds south of z = 4200; docs/biscayne/GROUND.md). Four things one can name, one on top of the other: grey marl dust, crushed limerock, straw-dry grass thatch, fallen leaves.
 *  At every dot one of them has the upper hand: `w = smoothstep(-wide, wide, amount + (its height - the height below) * k)`, so the borders are some hands wide and as ragged as the scans' own stones and leaves,
 *  never a wash of one into the other. Where which lies: metres from the asphalt (mapA), the yards, wheel tracks, leaf fall and bare places of masks.ts, the height over the sea, and patches of several sizes.
 *  The map's kinds (grass, dirt, sand) are not asked: their borders are straight cuts. props/lawn.ts has the same rule for its blades: change both together. */
type N = any; const { If, sign, abs, clamp, exp, float, floor, fract, length, max, mix, smoothstep, step, vec2, vec3 } = TSL as any;
/** mean colours (linear): limerock #B9B3A3, marl #A29A86, thatch #8C8459 .. #6F7A45, leaf litter #5B4A36, mud #57503F */
export const KEYS_TONE = { rock: [.285, .262, .208], marl: [.312, .274, .200], straw: [.214, .182, .098], green: [.122, .136, .064], litter: [.102, .076, .046], mud: [.095, .080, .050], /** a wheel track: crushed rock ground to meal and pressed */ rut: [.372, .340, .262], /** what all of it comes to from far off */ far: [.206, .186, .118] } as const;
const V = (c: readonly number[]) => vec3(c[0], c[1], c[2]);
export interface KeysOut { c: N; r: N; b2: N; h: N; blades: N; pud: N; low: N; por: N }
export function keysGround(T: ReturnType<typeof tools>, K: N, o: KeysOut) {
  const { P, W, gx, gy, eye, here, noise, surf, h2, rot } = T;
  const A = T.mapA();
  const d = mix(float(6), A.r.negate().max(0), here).toVar() as N /* metres from the asphalt, six at the most */, near = smoothstep(34, 9, eye).toVar() as N, y = W.y;
  const n1 = noise(131, .5), n2 = noise(29, .2), n3 = noise(5.3, .8), n4 = noise(2.1, .37), n5 = noise(.71, .63), n6 = noise(.23, .11);
  /* the masks are half a metre a dot and their strokes are round-ended and straight: looked up a little aside, by two sizes of noise, no edge of theirs is a line */
  const M = T.mapC(vec2(n4.r.sub(.5), n4.g.sub(.5)).mul(1.1).add(vec2(n5.a.sub(.5), n5.b.sub(.5)).mul(.35))).mul(here).toVar() as N, lit = M.r, yard = M.g, bare = M.a;
  /** 1 in the half of a stroke's edge: there the two grounds run into each other over some hands, in single leaves and tufts */ const fray = max(bare.mul(bare.oneMinus()), lit.mul(lit.oneMinus())).mul(4).toVar() as N;
  const shoulder = smoothstep(1.55, .85, d).toVar() as N;
  // the grey dust underneath all
  const t1 = 1.1, ma = surf(SURF.trodden, rot(P, t1), rot(gx, t1), rot(gy, t1)) as N;
  const col = V(KEYS_TONE.marl).mul(mix(vec3(1), ma.c, .75)).mul(mix(float(1), float(.86), smoothstep(.46, .74, n3.a))).toVar() as N, hh = ma.h.mul(.55).toVar() as N, nn = ma.n.mul(.45).toVar() as N, rr = float(.94).toVar() as N;
  const lay = (amount: N, height: N): N => smoothstep(-.16, .16, amount.sub(.5).mul(2.4).add(height.sub(hh).mul(.55))), soft2 = (amount: N, height: N, wide: N): N => smoothstep(wide.negate(), wide, amount.sub(.5).mul(2.4).add(height.sub(hh).mul(wide.mul(2).add(.23))));
  // crushed limestone: everywhere on the shoulder, much of a yard, in patches elsewhere
  const rk = surf(SURF.limerock, P, gx, gy, n2.a) as N;
  /* the same stones a second time, turned and 2.7 times as large, for their colour alone: the tile does not come round again */ const t2 = .93, k2 = 1 / 2.7, rkc = rk.c.mul(mix(vec3(1), surf(SURF.limerock, rot(P, t2).mul(k2), rot(gx, t2).mul(k2), rot(gy, t2).mul(k2)).c, .5)).toVar() as N;
  /* from 12 m on the stones are no longer told apart, only their tile coming round: they give way to their mean, broken at 3, 9 and 30 m */ const gone_ = smoothstep(12, 35, eye) as N, broad = noise(3.1, .2).r.sub(.5).mul(.22).add(noise(9.3, .7).g.sub(.5).mul(.22)).add(noise(31, .4).b.sub(.5).mul(.26)).add(1) as N, rkh = mix(rk.h, float(.5), gone_) as N; rkc.assign(mix(rkc, vec3(broad), gone_));
  const rockAt = float(.20).add(shoulder.mul(.70)).add(yard.mul(.20)).add(smoothstep(3.6, 1.3, d).mul(.14)).add(n2.a.sub(.5).mul(.70)).add(n3.r.sub(.5).mul(.70)).add(n4.g.sub(.5).mul(.45)).add(n5.r.sub(.5).mul(.28)) as N;
  const wR = lay(rockAt, rkh).toVar() as N, pale = V(KEYS_TONE.rock).mul(mix(vec3(lum(rkc)), rkc, .5).mul(.70).add(.30)).mul(mix(float(.86), float(1.06), smoothstep(.3, .7, n2.g))).toVar() as N;
  /* the wheels have rolled the edge flat: less contrast, a little darker, grey with rubber dust */ pale.assign(mix(pale, V(KEYS_TONE.marl).mul(1.12).mul(mix(float(1), rkc.y, .45)), shoulder.mul(smoothstep(.30, .72, n3.g)).mul(.6)));
  /* stones lie about in the dust as well, one here and one there */ col.assign(mix(col, V(KEYS_TONE.rock).mul(mix(vec3(lum(rkc)), rkc, .5).mul(.7).add(.3)), smoothstep(.60, .70, rkh.add(n6.r.sub(.5).mul(.4))).mul(.8).mul(gone_.oneMinus()))); col.mulAssign(n6.g.sub(.5).mul(.22).add(1)); nn.addAssign(rk.n.mul(.30).mul(gone_.oneMinus()));
  col.assign(mix(col, pale, wR)); hh.assign(mix(hh, rkh, wR)); nn.assign(mix(nn, rk.n.mul(.85).mul(gone_.oneMinus()), wR)); rr.assign(mix(rr, .92, wR));
  // the drive of the house's lot: two tracks a tyre wide, from the lane's torn end through the gate to the truck, pressed pale and smooth, their sides soft; grass holds on between them (gate.ts, RUT)
  const rut = float(0).toVar() as N, crest = float(0).toVar() as N, side = float(0).toVar() as N;
  { const q = P.sub(vec2(HOUSE.x, HOUSE.z)) as N, lx = q.x.mul(HOUSE.cos).sub(q.y.mul(HOUSE.sin)) as N, lz = q.x.mul(HOUSE.sin).add(q.y.mul(HOUSE.cos)) as N;
    If(abs(lx.sub(7.3)).lessThan(2).and(abs(lz.sub(9)).lessThan(8)), () => {
      const sx = lx.sub(RUT.mid).sub(smoothstep(10.5, 16.4, lz).mul(RUT.bend)).add(n3.g.sub(.5).mul(.14)) as N, off = abs(sx).sub(RUT.half).add(n5.r.sub(.5).mul(.08)) as N, run = smoothstep(RUT.from, RUT.from + 1.2, lz).mul(smoothstep(RUT.to, RUT.to - 1, lz)) as N;
      rut.assign(smoothstep(.20, .085, abs(off).add(n6.g.sub(.5).mul(.05))).mul(run)); crest.assign(smoothstep(.55, .30, abs(sx)).mul(run));
      /* the low sides of a track, toward and away from its middle (for the light) */ side.assign(smoothstep(.04, .11, abs(off)).mul(smoothstep(.23, .13, abs(off))).mul(sign(off)).mul(sign(sx)).mul(run));
    }); }
  // dry grass: none on the shoulder but a few tufts, patchy to 3.5 m with the rock showing, whole on open land, thin in a yard
  const amount = mix(float(.04), float(.50), smoothstep(.75, 1.5, d)).toVar() as N; amount.assign(mix(amount, float(.90), smoothstep(2.7, 4.4, d))); amount.assign(mix(amount, float(.33), yard));
  amount.subAssign(bare.mul(.95).add(rut.mul(2)).add(lit.mul(.30)).add(smoothstep(1.45, .95, y).mul(.45))); amount.addAssign(crest.mul(.40)); /* single tufts across a frayed edge */ amount.addAssign(n5.a.sub(.5).mul(fray).mul(1.3)); /* and single tufts stand out in front of every edge */ amount.addAssign(smoothstep(.66, .82, n6.r).mul(.30).sub(.03));
  amount.addAssign(n2.b.sub(.5).mul(.85).add(n3.g.sub(.5).mul(.70)).add(n4.r.sub(.5).mul(.55)).add(n5.g.sub(.5).mul(.45)).add(n6.b.sub(.5).mul(.50)));
  const th = surf(SURF.withered, P, gx, gy, n2.g) as N, wG = soft2(amount, th.h.mul(.8).add(.12), fray.mul(.35).add(.30)).toVar() as N /* (no patch of grass is cut out: each thins over some hands into stalks) */;
  const straw = mix(V(KEYS_TONE.straw), V(KEYS_TONE.green), smoothstep(.46, .72, n2.g.mul(.55).add(n3.b.mul(.3)).add(n4.b.mul(.15))).mul(smoothstep(.9, 2.5, d))).mul(mix(vec3(1), mix(vec3(lum(th.c)), th.c, .55), .92)).mul(mix(float(.70), float(1.26), th.h)).mul(mix(float(.80), float(1.20), n6.a)) as N /* (dark between the stalks, pale on top, thin here and thick there) */;
  col.assign(mix(col, straw, wG)); hh.assign(mix(hh, th.h.mul(.8).add(.12), wG)); nn.assign(mix(nn, th.n, wG)); rr.assign(mix(rr, .9, wG));
  col.assign(mix(col, V(KEYS_TONE.rut).mul(mix(float(1), rkc.y, .3)).mul(mix(float(.93), float(1.06), n3.r)).mul(mix(float(.94), float(1.06), n6.g)), rut.mul(.92))); nn.assign(mix(nn, rk.n.mul(.22), rut)); hh.assign(mix(hh, .35, rut.mul(.7))); rr.assign(mix(rr, .9, rut));
  nn.addAssign(vec2(HOUSE.cos, -HOUSE.sin).mul(side.mul(-.42)));
  // dead leaves and twigs where crowns stand over it
  const wL = float(0).toVar() as N;
  If(lit.greaterThan(.02), () => {
    const l = surf(SURF.litter, P, gx, gy, n2.r) as N, much = lit.mul(1.25).add(n3.b.sub(.5).mul(.95)).add(n4.a.sub(.5).mul(.80)).add(n5.b.sub(.5).mul(.60)).sub(.22) as N /* (torn at every size, or the fall under one crown is a disc) */;
    wL.assign(soft2(much, l.h, float(.55)).mul(smoothstep(.02, .30, lit)).mul(rut.mul(-.8).add(1)));
    col.assign(mix(col, V(KEYS_TONE.litter).mul(l.c).mul(mix(float(.82), float(1.18), n4.r)), wL)); nn.assign(mix(nn, l.n.mul(.9), wL)); hh.assign(mix(hh, l.h, wL)); rr.assign(mix(rr, .87, wL));
  });
  // a hand's size: stones that stand out of the rest, each with its own round back (the sun lights it)
  If(eye.lessThan(30), () => {
    const q = P.div(.24) as N, i = floor(q) as N, h = h2(i) as N, at = vec2(fract(h.mul(17.3)), fract(h.mul(41.7))).mul(.5).add(.25) as N, v = fract(q).sub(at) as N, size = fract(h.mul(7.13)).mul(fract(h.mul(7.13))).mul(.10).add(.075) as N;
    const v2 = v.mul(vec2(1, fract(h.mul(3.3)).mul(.7).add(.85))) as N, out = length(v2).add(n4.g.sub(.5).mul(.0)).add(abs(v.x.mul(v.y)).mul(1.3)) as N, much = wR.mul(.065).add(shoulder.mul(.05)).mul(wL.mul(-.8).add(1)).mul(rut.oneMinus()) as N;
    const a = smoothstep(size, size.sub(.035), out).mul(step(h, much)).mul(near) as N;
    col.assign(mix(col, V(KEYS_TONE.rock).mul(mix(float(.72), float(1.18), fract(h.mul(97.7)))).mul(mix(float(1), rk.c.y, .5)), a)); nn.assign(mix(nn, v.div(size).mul(.95), a)); rr.assign(mix(rr, .88, a));
    /* its own shade round its foot */ col.mulAssign(smoothstep(size.add(.09), size, out).mul(smoothstep(size.sub(.035), size, out)).mul(step(h, much)).mul(near).mul(-.34).add(1));
  });
  // the asphalt breaks off: crumbs of it in the shoulder, and tongues of it that reach a hand's breadth out
  If(d.lessThan(.95), () => {
    const q = P.div(.105) as N, i = floor(q) as N, h = h2(i.add(31)) as N, v = fract(q).sub(vec2(fract(h.mul(13.1)), fract(h.mul(71.9))).mul(.4).add(.3)) as N, size = fract(h.mul(5.7)).mul(.24).add(.14) as N;
    const crumb = smoothstep(size, size.sub(.09), length(v).add(abs(v.x.sub(v.y)).mul(.25))).mul(step(h, exp(d.div(-.24)).mul(.6))).mul(smoothstep(28, 8, eye)) as N;
    const tongue = smoothstep(.035, -.035, d.sub(n4.r.sub(.60).mul(.40)).sub(n3.g.sub(.5).mul(.12)).sub(rk.h.sub(.5).mul(.08))).mul(here) as N;
    const tar = vec3(.165, .158, .145).mul(mix(float(1), rk.c.y, .55)) as N;
    col.assign(mix(col, tar.mul(mix(float(.7), float(1.35), fract(h.mul(23.3)))), crumb)); nn.assign(mix(nn, v.mul(2.2), crumb)); col.assign(mix(col, tar, tongue)); nn.assign(mix(nn, rk.n.mul(.4), tongue)); rr.assign(mix(rr, .86, max(crumb, tongue))); wG.mulAssign(tongue.oneMinus());
  });
  // where the tide comes, under the mangroves: wet grey-brown mud with rotten leaves
  const mud = smoothstep(.80, .44, y.add(n3.r.sub(.5).mul(.45)).add(n4.g.sub(.5).mul(.14))).toVar() as N;
  col.assign(mix(col, V(KEYS_TONE.mud).mul(mix(vec3(1), rk.c, .35)).mul(mix(float(.75), float(1.3), n4.b)), mud)); rr.assign(mix(rr, .55, mud)); nn.mulAssign(mud.mul(-.4).add(1));
  const lf = leaves(T, lit.mul(.12).add(fray.mul(.10)).add(smoothstep(.55, .8, n2.r.mul(.55).add(n3.b.mul(.45))).mul(.06)).add(.012).mul(rut.mul(-.7).add(1))) as N; col.assign(mix(col, lf.rgb.mul(.95), lf.a.mul(.8)));
  // over metres one place is lighter than the next
  col.mulAssign(n2.r.sub(.5).mul(.20).add(n1.g.sub(.5).mul(.12)).add(n3.r.sub(.5).mul(.08)).add(1));
  o.c.assign(col); o.r.assign(rr); o.b2.assign(nn); o.h.assign(hh);
  const soft = clamp(wG.add(wL.mul(.6)).add(mud.mul(.2)), 0, 1) as N;
  o.blades.assign(soft); o.pud.assign(soft.oneMinus().mul(.36)); o.low.assign(rut.mul(.55).add(hh.oneMinus().mul(.10))); o.por.assign(mix(float(.70), float(.42), soft)); void K; void KIND;
}
