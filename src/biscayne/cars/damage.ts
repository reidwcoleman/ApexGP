import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { hash3 } from './mats';
const { Fn, If, Loop, float, vec2, vec3, normalize, smoothstep, length, dot, max, uniformArray, uniform, sin, fract, floor, abs, atan, saturate, cross, select, min, step } = TSL as any; // (its types do not follow the shader code)
/** up to eight blows on one car: where (car frame) + radius, and which way + how deep. The skin gives way in the vertex shader; the paint shows it in the fragment shader */
export const BLOWS = 8;
export class Damage {
  at = Array.from({ length: BLOWS }, () => new THREE.Vector4(0, -99, 0, 1)); way = Array.from({ length: BLOWS }, () => new THREE.Vector4()); n = 0; total = 0;
  uAt = uniformArray(this.at as any, 'vec4') as any; uWay = uniformArray(this.way as any, 'vec4') as any; on = uniform(0);
  /** p, d in the car's frame; v m/s */
  hit(p: THREE.Vector3, d: THREE.Vector3, v: number) {
    const side = Math.abs(d.x), most = .30 - .2 * side, depth = Math.min(most, Math.max(0, v - 2.5) * .0135); if (depth < .008) return 0; const r = .28 + Math.min(.75, v * .035);
    // the same place again goes deeper instead of taking a new slot; when all are used the smallest is replaced
    let k = -1; for (let i = 0; i < Math.min(this.n, BLOWS); i++) if (Math.hypot(this.at[i].x - p.x, this.at[i].y - p.y, this.at[i].z - p.z) < .35) k = i;
    if (k < 0) { if (this.n < BLOWS) k = this.n++; else { k = 0; for (let i = 1; i < BLOWS; i++) if (this.way[i].w < this.way[k].w) k = i; if (this.way[k].w > depth) return depth; this.way[k].w = 0; } }
    this.at[k].set(p.x, p.y, p.z, Math.max(r, this.way[k].w ? this.at[k].w : 0)); this.way[k].set(d.x, d.y, d.z, Math.min(most * 1.15, Math.hypot(this.way[k].w, depth))); this.on.value = 1; this.total = Math.min(1, this.total + depth * 1.6); return depth;
  }
  clear() { this.n = 0; this.total = 0; this.on.value = 0; for (let i = 0; i < BLOWS; i++) { this.at[i].set(0, -99, 0, 1); this.way[i].set(0, 0, 0, 0); } }
  /** where a point of the body goes */
  move = Fn(([p]: any) => { const o = vec3(0).toVar(); Loop(BLOWS, ({ i }: any) => { const a = this.uAt.element(i), w = this.uWay.element(i), q = length(p.sub(a.xyz)).div(a.w), f = saturate(q.mul(q).oneMinus()); const fold = float(1).sub(abs(sin(p.x.mul(13).add(p.y.mul(17)).add(sin(p.z.mul(9)).mul(1.3)))).mul(2)).add(float(1).sub(abs(sin(p.z.mul(15).sub(p.y.mul(21)).add(p.x.mul(7)))).mul(2)).mul(.6)); /* sheet metal folds in long creases a hand wide */ o.addAssign(w.xyz.mul(w.w.mul(f.mul(f)).add(min(w.w, .16).mul(.13).mul(f).mul(fold)))); }); return p.add(o); });
  /** place and normal after the blows */
  bend(p: any, n: any): [any, any] {
    const P = vec3(0).toVar(), N = vec3(0).toVar(); const go = Fn(() => { P.assign(p); N.assign(n); If(this.on.greaterThan(.5), () => { const t = normalize(cross(n, select(abs(n.y).greaterThan(.9), vec3(1, 0, 0), vec3(0, 1, 0)))), b = cross(n, t), e = .012, a = this.move(p).toVar(), u = this.move(p.add(t.mul(e))).sub(a), v = this.move(p.add(b.mul(e))).sub(a); P.assign(a); N.assign(normalize(cross(u, v))); }); return P; })(); return [go, N];
  }
  /** 0..1 how badly the skin is scraped here */
  scar = Fn(([p]: any) => { const o = float(0).toVar(); If(this.on.greaterThan(.5), () => { Loop(BLOWS, ({ i }: any) => { const a = this.uAt.element(i), w = this.uWay.element(i), q = length(p.sub(a.xyz)).div(a.w.mul(.95)); o.addAssign(saturate(q.oneMinus()).mul(saturate(w.w.mul(5)))); }); }); return saturate(o); });
  /** 0..1 crack lines in glass: spokes and rings round the blow */
  crack = Fn(([p]: any) => { const o = float(0).toVar(); If(this.on.greaterThan(.5), () => { Loop(BLOWS, ({ i }: any) => {
    const a = this.uAt.element(i), w = this.uWay.element(i), d = p.sub(a.xyz), r = length(d), reach = a.w.mul(1.25), force = saturate(w.w.mul(6).sub(.35)); const ang = atan(d.y.add(d.z.mul(.6)), d.x.add(d.z.mul(.4))).mul(3.5), k = floor(ang), j = hash3(vec3(k, float(i), 3)), f = abs(fract(ang).sub(j.x.mul(.6).add(.2)).add(sin(r.mul(31).add(k)).mul(.05))), spoke = smoothstep(.0035, .0008, f.mul(r).div(3.5)); const ring = abs(fract(r.mul(11).add(j.y.mul(.5))).sub(.5)), rings = smoothstep(.05, .015, ring).mul(step(j.z, .55)); const web = max(spoke, rings.mul(smoothstep(.45, .1, r.div(reach)))); const dust = smoothstep(.09, .01, r).mul(.8); o.assign(max(o, max(web, dust).mul(smoothstep(reach, reach.mul(.6), r)).mul(force)));
  }); }); return saturate(o); });
}
