import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { U } from '../uniforms';
import { LIGHT, PAINTS, SPECS, type CarOpts, type CarState, type CarView, type HeroId, type Paint } from './api';
import { loadCar, part, type CarFile } from './load';
import { M, MATS, kind, solid, still, type SolidIn } from './mats';
import { Cockpit, loadCabin } from './cockpit';
import { glass, glassBlend, paint, paintUniforms } from './paint';
import { LAYER } from '../gfx/shadows';
import { Damage } from './damage';
import { people, person } from './person';
import { plateTexture } from './plate';
const { attribute, normalGeometry, positionGeometry, uniform, uniformArray, varying, vec3, vec4, float, transformNormalToView, texture, saturate, select, mix, smoothstep, Fn, positionPrevious } = TSL as any; // (its types do not follow the shader code)
/** One of the player's cars: body, four wheels that spin and steer, calipers that only steer, lamps, damage. Four levels of detail. */
const files = new Map<string, CarFile>(); const file = async (p: string) => { if (!files.has(p)) files.set(p, await loadCar(p)); };
export const RIMS: Record<HeroId, [number, number, number, number]> = { fulgor: [.035, .035, .037, .2], marea: [.03, .03, .032, .22], brisa: [.34, .33, .31, .2] };
const CAL: Record<HeroId, number> = { fulgor: 0xd8a400, marea: 0xe05a00, brisa: 0xb01010 };
let cabin: Promise<void> | undefined; export function loadHero(id: HeroId) { return Promise.all([cabin ??= loadCabin(), people(), file(`cars/${id}_hi.binz`), file(`cars/${id}.binz`)]); }
export function makeHero(c: Ctx, id: HeroId, o: CarOpts = {}): CarView & { frame(dt: number): void } {
  const hi = files.get(`cars/${id}_hi.binz`)!, lo = files.get(`cars/${id}.binz`)!, meta = lo.meta, spec = SPECS[id], group = new THREE.Group(), chassis = new THREE.Group(), body = new THREE.Group(); group.name = 'car.' + id; group.rotation.order = chassis.rotation.order = body.rotation.order = 'YXZ'; group.add(body); void chassis;
  const pick = (p?: string | Paint): Paint => typeof p === 'object' ? p : PAINTS[p ?? ''] ?? PAINTS[{ fulgor: 'arancio', marea: 'blu', brisa: 'celeste' }[id]];
  const pu = paintUniforms(pick(o.paint)), dmg = new Damage(), dirt = uniform(.12), heat = uniform(0), tint = uniform(.5), cal = uniform(new THREE.Color(CAL[id])), rim = uniform(new THREE.Vector4(...RIMS[id])), trim = uniform(new THREE.Color(.03, .026, .024)), wheelDim = [0, 1].map((a) => uniform(new THREE.Vector3(meta.wheelR[a], meta.wheelR[a] - .06, meta.tyreW[a] / 2)));
  const glow = MATS.map(() => new THREE.Vector4()), glowU = uniformArray(glow as any, 'vec4') as any, plate = plateTexture(o.plate ?? 'BSC 305');
  const mats = (wheel: number | null, scale: number) => { // three materials for one mesh
    const k = kind(), p0 = positionGeometry.xyz.mul(scale), n0 = normalGeometry, [vp, vn] = wheel === null ? dmg.bend(p0, n0) : [p0, n0], P = varying(p0) as any, N = varying(vn) as any, toView = (n: any) => transformNormalToView(n);
    const base: SolidIn = { id: k.id, ao: k.ao, P: wheel === null ? P : vec3(0, .5, 0).add(P), N, col: varying(attribute('tint', 'vec4')), uv: varying(attribute('uv', 'vec2')), toView, glow: (i) => glowU.element(i).rgb.mul(U.unit), dirt, caliper: cal, rim, trim, heat, plate: (uv) => texture(plate, uv).rgb, hub: wheel === null ? undefined : { P, dim: wheelDim[wheel] } };
    const S = solid(base), solidM = new THREE.MeshPhysicalNodeMaterial(); solidM.positionNode = still(vp); solidM.colorNode = S.color as any; solidM.roughnessNode = S.rough; solidM.metalnessNode = S.metal; solidM.normalNode = S.normal; solidM.emissiveNode = S.glow; solidM.aoNode = S.ao; solidM.clearcoatNode = S.coat; solidM.clearcoatRoughnessNode = float(.06); solidM.clearcoatNormalNode = toView(N); solidM.name = 'car.solid';
    if (wheel !== null) return { solidM };
    const Q = paint({ P, N, ao: k.ao, toView, dirt, u: pu, scar: dmg.scar(P) }), paintM = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }); paintM.positionNode = still(vp); paintM.colorNode = Q.color as any; paintM.roughnessNode = Q.rough; paintM.metalnessNode = Q.metal; paintM.normalNode = Q.normal; paintM.aoNode = Q.ao; paintM.clearcoatNode = Q.coat; paintM.clearcoatRoughnessNode = Q.coatRough; paintM.clearcoatNormalNode = Q.coatNormal; paintM.name = 'car.paint';
    const Gl = glass({ P, N, id: k.id, toView, dirt, tint, crack: dmg.crack(P) }, { clear: M.clear, redglass: M.redglass, amber: M.amber }), glassM = new THREE.MeshPhysicalNodeMaterial(glassBlend as any); glassM.positionNode = still(vp); glassM.colorNode = Gl.color as any; glassM.opacityNode = saturate(Gl.alpha); glassM.roughnessNode = Gl.rough; glassM.metalnessNode = float(0); glassM.normalNode = Gl.normal; glassM.side = THREE.FrontSide; glassM.name = 'car.glass'; glassM.emissiveNode = glowU.element(k.id.toInt()).rgb.mul(U.unit) as any;
    return { solidM, paintM, glassM };
  };
  const bodyM = mats(null, 3.2) as any, wheelM = [mats(0, .5), mats(1, .5)], shadowM = new THREE.MeshBasicNodeMaterial(); shadowM.positionNode = dmg.bend(positionGeometry.xyz.mul(3.2), normalGeometry)[0]; shadowM.colorWrite = false; shadowM.depthWrite = false;
  const levels: THREE.Object3D[][] = [[], [], [], []], hubs: { steer: THREE.Group; spin: THREE.Group; side: number; axle: number; rest: THREE.Vector3 }[] = [];
  const addMesh = (into: THREE.Object3D, f: CarFile, name: string, m: any, lv: number) => { const q = f.mesh[name]; if (!q) return; q.info.run.forEach((r, i) => { const mm = [m.paintM, m.solidM, m.glassM][i] ?? m.solidM; if (!r[1]) return; const x = new THREE.Mesh(part(q.geo, r), mm); x.name = `${id}.${name}.${i}`; x.receiveShadow = true; if (i === 2) x.renderOrder = 3; into.add(x); levels[lv].push(x); }); };
  addMesh(body, hi, 'body0', bodyM, 0); addMesh(body, lo, 'body1', bodyM, 1); addMesh(body, lo, 'body2', bodyM, 2); addMesh(body, lo, 'far', bodyM, 3);
  const sh = new THREE.Mesh(part(lo.mesh.body2.geo, [0, lo.mesh.body2.info.run[2][0]]), shadowM); sh.castShadow = true; sh.name = id + '.shadow'; body.add(sh);
  for (let w = 0; w < 4; w++) { const axle = w >> 1, side = w & 1 ? -1 : 1, A = 'FR'[axle], [x, y, z] = meta.wheels[A], steer = new THREE.Group(), spin = new THREE.Group(), flip = new THREE.Group(); steer.position.set(x * side, y, z); if (side < 0) flip.rotation.y = Math.PI; steer.add(flip); flip.add(spin); group.add(steer); hubs.push({ steer, spin, side, axle, rest: steer.position.clone() });
    for (let lv = 0; lv < 3; lv++) { addMesh(spin, lv ? lo : hi, `wheel${A}${lv}`, wheelM[axle], lv); addMesh(flip, lv ? lo : hi, `cal${A}${lv}`, wheelM[axle], lv); }
    const cast = new THREE.Mesh(lo.mesh[`wheel${A}2`].geo, wheelShadow()); cast.castShadow = true; cast.name = 'cast'; spin.add(cast); }
  const st: CarState = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, heave: 0, bodyPitch: 0, bodyRoll: 0, spin: [0, 0, 0, 0], steer: [0, 0, 0, 0], susp: [0, 0, 0, 0], hand: 0, lights: 0, brake: 0, heat: 0, speed: 0, rpm: 900, gear: 1, throttle: 0, dirt: .12, doors: [0, 0], wing: 0, wipers: 0 };
  // real light on the road from the headlamps
  const spots = (meta.lamps.head as number[][]).map((h) => ({ h, l: c.lamps.add({ x: 0, y: 0, z: 0, r: 1, g: .96, b: .9, power: 5600, reach: 75, dir: [0, 0, 1, .9], on: () => (group.visible && st.lights & (LIGHT.low | LIGHT.high) ? (st.lights & LIGHT.high ? 1 : .6) : 0) }) })), rears = (meta.lamps.tail as number[][]).slice(0, 2).map((h) => ({ h, l: c.lamps.add({ x: 0, y: 0, z: 0, r: 1, g: .05, b: .03, power: 70, reach: 8, dir: [0, 0, -1, .1], on: () => (group.visible ? Math.max(st.brake > .02 || st.lights & LIGHT.brake ? 1 : 0, st.lights & LIGHT.low ? .25 : 0) : 0) }) }));
  const cock = new Cockpit(c, id, spec); body.add(cock.group);
  const man = o.driver === false ? null : person({ fulgor: 0, marea: 2, brisa: 1 }[id]); let inIt = false; if (man) { const e = cock.eye(new THREE.Vector3()); const low = { fulgor: .085, marea: .03, brisa: 0 }[id]; man.rotation.x = -low * 2.4; man.position.set(e.x, e.y - .75 - low, e.z + .02 + low * .9); body.add(man); }
  const v = new THREE.Vector3(), q = new THREE.Vector3(), inv = new THREE.Matrix4(); let level = -1, gone = false;
  const lampsNow = () => { const on = (b: number) => (st.lights & b ? 1 : 0), bl = (U.time.value as number * 1.5) % 1 < .5 ? 1 : 0, br = Math.max(st.brake > .02 ? 1 : 0, on(LIGHT.brake)), s = (m: string, r: number, g: number, b: number, k: number) => glow[M[m]].set(r * k, g * k, b * k, 1);
    // candela per square metre
    s('low', 1, .95, .86, on(LIGHT.low) * 22000 + on(LIGHT.drl) * 1500); s('high', 1, .97, .92, on(LIGHT.high) * 40000); s('drl', .92, .96, 1, Math.max(on(LIGHT.drl) * 7000, on(LIGHT.low) * 4000)); s('tail', 1, .018, .01, br * 2800 + (on(LIGHT.low) ? 700 : on(LIGHT.drl) * 200)); s('brake', 1, .018, .01, br * 3500); s('left', 1, .3, .02, on(LIGHT.left) * bl * 3500); s('right', 1, .3, .02, on(LIGHT.right) * bl * 3500); s('reverse', 1, .97, .92, on(LIGHT.reverse) * 3500); s('redglass', 1, .01, .006, br * 300 + on(LIGHT.low) * 60); s('amber', 1, .35, .03, on(LIGHT.low) * 120); s('reflector', 1, .95, .88, on(LIGHT.low) * 500); };
  const place = () => { group.position.set(st.x, st.y, st.z); group.rotation.set(st.pitch, st.yaw, st.roll); body.position.y = st.heave; body.rotation.set(st.bodyPitch, 0, st.bodyRoll);
    hubs.forEach((h, i) => { h.steer.position.copy(h.rest); h.steer.position.y += st.susp[i]; h.steer.rotation.y = st.steer[i]; h.spin.rotation.x = st.spin[i] * h.side; }); };
  const view: CarView & { frame(dt: number): void; body: THREE.Group; uniforms: any } = {
    id, spec, group, state: st, body, uniforms: { pu, dirt, heat, tint, cal, rim, trim },
    set(s) { Object.assign(st, s); place(); },
    frame(dt) { if (gone) return; group.updateMatrixWorld(); dirt.value = st.dirt; heat.value = st.heat; lampsNow(); const d = c.camera.position.distanceTo(group.position) * Math.tan(c.camera.fov * Math.PI / 360) / .55, want = d < 13 && !inIt ? 0 : d < 38 ? 1 : d < 130 ? 2 : 3; if (want !== level) { level = want; levels.forEach((L, i) => L.forEach((m) => { m.visible = i === level; })); }
      cock.frame(dt, st, d); if (man) man.visible = !inIt && d < 70;
      for (const s of spots) { v.set(s.h[0], s.h[1], s.h[2] + .15).applyMatrix4(body.matrixWorld); s.l.x = v.x; s.l.y = v.y; s.l.z = v.z; q.set(0, st.lights & LIGHT.high ? -.02 : -.09, 1).transformDirection(body.matrixWorld); const D = s.l.dir!; D[0] = q.x; D[1] = q.y; D[2] = q.z; } for (const s of rears) { v.set(s.h[0], s.h[1], s.h[2] - .3).applyMatrix4(body.matrixWorld); s.l.x = v.x; s.l.y = v.y; s.l.z = v.z; q.set(0, -.25, -1).transformDirection(body.matrixWorld); const D = s.l.dir!; D[0] = q.x; D[1] = q.y; D[2] = q.z; } },
    hit(x, y, z, dx, dy, dz, sp) { body.updateWorldMatrix(true, false); inv.copy(body.matrixWorld).invert(); v.set(x, y, z).applyMatrix4(inv); q.set(dx, dy, dz).transformDirection(inv); dmg.hit(v, q, sp); },
    get damage() { return dmg.total; }, repair() { dmg.clear(); }, inside(on) { tint.value = on ? .1 : .5; cock.inside(on); inIt = on; }, eye(out) { body.updateWorldMatrix(true, false); return cock.eye(out).applyMatrix4(body.matrixWorld); },
    repaint(p) { pu.set(pick(p)); }, screen(d) { Object.assign(cock.dials.info, d); }, remove() { gone = true; group.removeFromParent(); for (const s of [...spots, ...rears]) s.l.remove(); },
  };
  place(); group.traverse((x) => x.layers.set(LAYER.main)); sh.layers.set(LAYER.shadow); for (const h of hubs) h.spin.children.forEach((x) => { if (x.name === 'cast') x.layers.set(LAYER.shadow); }); c.scene.add(group); return view;
}
let wsh: THREE.MeshBasicNodeMaterial | undefined; const wheelShadow = () => { if (!wsh) { wsh = new THREE.MeshBasicNodeMaterial(); wsh.positionNode = positionGeometry.xyz.mul(.5); wsh.colorWrite = false; wsh.depthWrite = false; } return wsh; };
