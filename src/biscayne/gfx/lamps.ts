import * as THREE from 'three/webgpu';
import { buffer, renderGroup, instancedArray as _ia, texture, uniform, uv, vec3, positionGeometry, instanceIndex, Fn, cameraViewMatrix, cameraPosition, cameraProjectionMatrix, vec4, float, varying, screenCoordinate } from 'three/tsl';
import { W, K, eset, E, EPTR } from './core';
import type { Ctx } from '../ctx';
/** Small lights by the thousand. A flat grid of 8 m cells lies around the player (512 m wide); each cell names the lamps that reach it, so a wall, a face or a mirror asks one cell only and it works in every pass.
 *  Lamps further away shine as light on the city map; every lamp also has a soft glow in the damp air, down to a point of light at the horizon. */
const BMAX = 48;
export const LMAX = 640, GN = 64, CELL = 8, PER = 24;
const NORM = 1, instancedArray = _ia as any, vary = varying as any;
/** diffuse, highlight and clear-coat highlight of all lamps that reach P */
export const LAMP_WGSL = K(`
fn ggx(nl: f32, nv: f32, nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; let D = a2 / (PI * d * d); let V = 0.5 / max(nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2), 1e-5); return D * V; }
`);
export const LAMPS = W(`fn cityLamps($E, lp: ptr<uniform, array<vec4f, ${LMAX * 3}>>, grid: texture_2d<u32>, P: vec3f, N: vec3f, V: vec3f, rough: f32, f0: vec3f, Nc: vec3f, rc: f32, cc: f32, wrap: f32) -> mat4x4f {
  var D = vec3f(0.0); var S = vec3f(0.0); var C = vec3f(0.0); let g = (*e)[E_GRID]; if ((*e)[E_LIGHTCOL].w <= 0.0) { return mat4x4f(); }
  let c = floor((P.xz - g.xy) * g.z); if (any(c < vec2f(0.0)) || any(c >= vec2f(g.w))) { return mat4x4f(); } let nv = max(dot(N, V), 1e-3); let a0 = max(rough * rough, 0.002); let nvc = max(dot(Nc, V), 1e-3); let ac = max(rc * rc, 0.002);
  var four = vec4u(0u); for (var i = 0; i < ${PER}; i++) { /* (eight names at a time; what belongs to a lamp is fetched in one go) */ if ((i & 7) == 0) { four = textureLoad(grid, vec2i(i32(c.x) * ${PER / 8} + (i >> 3), i32(c.y)), 0); } let id = four.x & 0xffffu; if (id == 0u) { break; } if ((i & 1) == 1) { four = vec4u(four.yzw, 0u); } else { four.x = four.x >> 16u; }
    let at = (id - 1u) * 3u; let A = (*lp)[at]; let d = A.xyz - P; let d2 = dot(d, d); if (d2 > A.w * A.w) { continue; } let B = (*lp)[at + 1u]; let F = (*lp)[at + 2u]; let dist = sqrt(d2); let l = d / dist;
    let q = d2 / (A.w * A.w); let win = (1.0 - q * q); var att = win * win / (d2 + 0.03);
    if (F.w > -1.5) { att *= smoothstep(F.w, F.w + (1.0 - F.w) * 0.55, dot(-l, F.xyz)); }
    let nl0 = dot(N, l); let col = B.rgb * att; D += col * max(0.0, (nl0 + wrap) / (1.0 + wrap)); let nl = max(nl0, 0.0);
    let h = normalize(l + V); let vh = max(dot(V, h), 0.0); let fr = pow(1.0 - vh, 5.0); let grow = B.w / (2.0 * dist);
    if (nl > 0.0) { let a = min(1.0, a0 + grow); let nm = a0 / a; S += col * nl * (f0 + (1.0 - f0) * fr) * min(ggx(nl, nv, max(dot(N, h), 0.0), a), 600.0) * nm * nm; }
    if (cc > 0.0) { let nlc = max(dot(Nc, l), 0.0); let a = min(1.0, ac + grow); let nm = ac / a; C += col * nlc * (0.04 + 0.96 * fr) * min(ggx(nlc, nvc, max(dot(Nc, h), 0.0), a), 600.0) * nm * nm; } }
  return mat4x4f(vec4f(D, 0.0), vec4f(S, 0.0), vec4f(C, 0.0), vec4f(0.0)); }`, [LAMP_WGSL]);

/** the lamps that shine now, three vec4 each: place and reach; light and size; direction and edge (-2 = all round). Plain numbers that every program sees: much quicker to read in a loop than a picture */
const LAMP_LIST = new Float32Array(LMAX * 3 * 4); export const LAMP_BUF = (buffer(LAMP_LIST as any, 'vec4', LMAX * 3) as any).setGroup(renderGroup);
const A3 = (t: Float32Array, o: number, d: number[]) => { t[o] = d[0]; t[o + 1] = d[1]; t[o + 2] = d[2]; t[o + 3] = d[3]; };
interface L { x: number; y: number; z: number; r: number; g: number; b: number; power: number; reach: number; on?: () => number; night?: boolean; dir?: [number, number, number, number]; size?: number; k?: number; far?: number }
export class LampSystem {
  grid: THREE.DataTexture; private D = LAMP_LIST; private G = new Uint16Array(GN * PER * GN); private cnt = new Uint8Array(GN * GN); private pick: L[] = []; private score = new Float64Array(0); lit = 0; private gx = 1e9; private gz = 1e9;
  glowMesh: THREE.Mesh; private glowBuf: any; private glowBuf2: any; private glowBuf3: any; private gC: Float32Array; private gA: Float32Array; private gB: Float32Array; glowMax: number; private known = 0; private close: L[] = []; private sx = 1e9; private sz = 1e9; private tick = 0; glowDirty = true; private uK = uniform(0); private uHaze = uniform(1);
  constructor(glowMax: number, depth: THREE.Texture, /** lamps a cell may name */ private per = PER) {
    this.glowMax = glowMax; this.grid = new THREE.DataTexture(new Uint32Array(this.G.buffer) as any, GN * PER / 8, GN, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); this.grid.name = 'lamp.grid'; for (const t of [this.grid]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
    // the glow in the air: one square per lamp that always faces the camera, brightness = the light scattered along the line of sight past the lamp (closed form, no steps)
    this.gA = new Float32Array(glowMax * 4); this.gB = new Float32Array(glowMax * 4); this.gC = new Float32Array(glowMax * 4); this.glowBuf3 = instancedArray(this.gC, 'vec4'); this.glowBuf = instancedArray(this.gA, 'vec4'); this.glowBuf2 = instancedArray(this.gB, 'vec4');
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; const m = new THREE.MeshBasicNodeMaterial(); m.name = 'lamp glow'; m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.depthTest = false; m.fog = false; m.toneMapped = false;
    const a = this.glowBuf.element(instanceIndex), b = this.glowBuf2.element(instanceIndex), view = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz, dist = view.length(), corner = positionGeometry.xy; const minR = dist.mul(.0016), rad = a.w.mul((this.uHaze as any).sub(1).mul(.16).add(.55)).max(minR); const off = vary(corner), near = vary(dist), aim = this.glowBuf3.element(instanceIndex), toEye = cameraPosition.sub(a.xyz).normalize(), beam = aim.w.lessThan(-1.5).select(1, aim.xyz.dot(toEye).smoothstep(aim.w.sub(.25), aim.w.add(1).mul(.5)).mul(.97).add(.03)), col = vary(b.xyz.mul(beam)), rr = vary(rad), core = vary(b.w);
    m.vertexNode = (Fn as any)(() => { const p = view.add((vec3 as any)(corner.mul(rad), 0)).toVar(); return cameraProjectionMatrix.mul(vec4(p, 1)); })();
    const shape = (W(`fn lampGlow(e: ptr<uniform, array<vec4f, NN>>, dep: texture_2d<f32>, px: vec2f, o: vec2f, rad: f32, dist: f32, haze: f32, core: f32) -> f32 { let q = length(o); if (q >= 1.0) { return 0.0; } let h = max(q * rad, 0.10); let zs = abs(textureLoad(dep, vec2i(px), 0).r); let beh = (atan((zs - dist) / h) + 1.5708) / 3.14159; let air = (1.0 / h) * beh * (1.0 - q) * (1.0 - q) * 0.00011 * haze; /* clear sea air: hardly anything beyond a hand's breadth */ let far = smoothstep(120.0, 420.0, dist); let c = max(0.22, dist * 0.0011); let w = q * rad / c; /* far off a lamp is a point, not a disc */ let dotp = core * exp(-1.4 * w * w) * far / (c * c) * 0.02 * smoothstep(-3.0, -1.0, zs - dist); return air + dotp; }`.replace('ptr<uniform, array<vec4f, NN>>', EPTR.slice(3))) as any)({ e: E, dep: texture(depth), px: screenCoordinate, o: off, rad: rr, dist: near, haze: this.uHaze, core });
    m.colorNode = col.mul(shape).mul(this.uK) as any; m.opacityNode = float(1); this.glowMesh = new THREE.Mesh(g, m); this.glowMesh.name = 'lamp glow'; this.glowMesh.frustumCulled = false; this.glowMesh.renderOrder = 50; this.glowMesh.layers.set(3); this.beams = this.makeBeams(depth);
    void texture; void uv; void screenCoordinate; void E;
  }
  // beams: a cone of lit air before every strong narrow lamp nearby (headlamps, searchlights)
  beams: THREE.Mesh; private bA = new Float32Array(BMAX * 4); private bB = new Float32Array(BMAX * 4); private bC = new Float32Array(BMAX * 4); private bufs: any[] = [];
  private makeBeams(depth: THREE.Texture) {
    const g0 = new THREE.CylinderGeometry(1, 1, 1, 28, 6, true), g = new THREE.InstancedBufferGeometry(); g.index = g0.index; g.setAttribute('position', g0.attributes.position); g.instanceCount = 0; const m = new THREE.MeshBasicNodeMaterial(); m.name = 'beam'; m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.depthTest = false; m.side = THREE.FrontSide; m.fog = false;
    this.bufs = [this.bA, this.bB, this.bC].map((b) => instancedArray(b, 'vec4')); const [A, B, C] = this.bufs.map((b) => b.element(instanceIndex)), V = vary, pg: any = positionGeometry; const wp = V(vec3(0) as any, 'beamP'), wn = V(vec3(0) as any, 'beamN'), wt = V(float(0) as any, 'beamT'), wc = V(vec3(0) as any, 'beamC'), wl = V(float(0) as any, 'beamL');
    m.vertexNode = (Fn as any)(() => { const t = pg.y.add(.5).pow(1.7).toVar(), d = B.xyz, up = d.y.abs().lessThan(.98).select(vec3(0, 1, 0), vec3(1, 0, 0)), x = up.cross(d).normalize().toVar(), y = d.cross(x).toVar(), rad = t.mul(A.w).mul(C.w).add(.05), side = x.mul(pg.x).add(y.mul(pg.z)).toVar(), p = A.xyz.add(d.mul(t.mul(A.w))).add(side.mul(rad)).toVar(); wp.assign(p); wn.assign(side); wt.assign(t); wc.assign(C.xyz); wl.assign(A.w); return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1))); })();
    const sh = (W(`fn lampBeam(e: ptr<uniform, array<vec4f, NN>>, dep: texture_2d<f32>, px: vec2f, P: vec3f, N: vec3f, t: f32, L: f32, haze: f32) -> f32 { let V = normalize((*e)[E_EYE].xyz - P); let z = dot(P - (*e)[E_EYE].xyz, (*e)[E_FORWARD].xyz); let zs = abs(textureLoad(dep, vec2i(px), 0).r); let soft = sat((zs - z) * 0.7 + 0.15); let edge = pow(abs(dot(normalize(N), V)), 2.4); let d = 0.35 + t * L; return edge * soft * pow(1.0 - t, 1.6) / d * 0.000055 * haze * sat(z * 0.4); }`.replace('ptr<uniform, array<vec4f, NN>>', EPTR.slice(3))) as any)({ e: E, dep: texture(depth), px: screenCoordinate, P: wp, N: wn, t: wt, L: wl, haze: this.uHaze });
    m.colorNode = wc.mul(sh).mul(this.uK) as any; m.opacityNode = float(1); const o = this.beams = new THREE.Mesh(g, m); o.name = 'beams'; o.frustumCulled = false; o.renderOrder = 51; o.layers.set(3); return o;
  }
  /** choose, fade and file the lamps around the player. `unit` = scene light per lux */
  update(c: Ctx, unit: number, dt: number, haze: number) {
    const list = (c.lamps as any).list as Set<L>, e = c.env, cam = c.camera.position, cx = cam.x + (c.focus.x - cam.x) * .5, cz = cam.z + (c.focus.z - cam.z) * .5, R = GN * CELL / 2, P = this.pick; this.tick++; this.uK.value = unit; this.uHaze.value = haze; P.length = 0;
    const night = e.night; let n = 0;
    // twelve thousand lamps stand in the city: who is anywhere near is asked four times a second, the rest of the work is done with those only
    if (this.tick % 15 === 1 || Math.abs(cx - this.sx) + Math.abs(cz - this.sz) > 30) { this.sx = cx; this.sz = cz; this.close.length = 0; for (const l of list) { const dx = l.x - cx, dz = l.z - cz, lim = R + 70 + l.reach * .5; if (dx * dx + dz * dz < lim * lim) this.close.push(l); } }
    for (const l of this.close) { if (!list.has(l)) continue; const dx = l.x - cx, dz = l.z - cz, d2 = dx * dx + dz * dz, lim = R + l.reach * .5; if (d2 > lim * lim) { l.k = 0; continue; } let on = l.on ? l.on() : 1; if (l.night !== false) on *= night; if (on <= .002 || l.power <= 0) { l.k = 0; continue; }
      const d = Math.sqrt(d2), edge = Math.min(1, Math.max(0, (R - 8 - d) / 40)); l.k = on * edge; l.far = d2 / (l.power * l.reach + 1); if (l.k > .002) { P.push(l); n++; } }
    if (n > LMAX) { P.sort((a, b) => a.far! - b.far!); const last = P[LMAX - 1].far!; P.length = LMAX; for (const l of P) l.k! *= Math.min(1, Math.max(0, (last - l.far!) / (last * .25))); }
    const D = this.D, G = this.G, cnt = this.cnt, gx = Math.round(cx / CELL) * CELL - R, gz = Math.round(cz / CELL) * CELL - R; this.gx = gx; this.gz = gz; cnt.fill(0); G.fill(0); P.sort((a, b) => a.far! - b.far!);
    for (let i = 0; i < P.length; i++) { const l = P[i], o = i * 12, k = l.power * l.k! * unit * NORM; D[o] = l.x; D[o + 1] = l.y; D[o + 2] = l.z; D[o + 3] = l.reach; D[o + 4] = l.r * k; D[o + 5] = l.g * k; D[o + 6] = l.b * k; D[o + 7] = l.size ?? .12; const q = l.dir; if (q) { D[o + 8] = q[0]; D[o + 9] = q[1]; D[o + 10] = q[2]; D[o + 11] = q[3]; } else D[o + 11] = -2;
      let mx = l.x, mz = l.z, r = l.reach; if (q && q[3] > .5) { const s = l.reach * .5; mx += q[0] * s; mz += q[2] * s; r = s * Math.sqrt(1 + (1 / (q[3] * q[3]) - 1) * 4) + 1; } // a narrow beam only touches the cells before it
      const x0 = Math.max(0, Math.floor((mx - r - gx) / CELL)), x1 = Math.min(GN - 1, Math.floor((mx + r - gx) / CELL)), z0 = Math.max(0, Math.floor((mz - r - gz) / CELL)), z1 = Math.min(GN - 1, Math.floor((mz + r - gz) / CELL)), r2 = r * r;
      for (let j = z0; j <= z1; j++) for (let ii = x0; ii <= x1; ii++) { const bx = Math.max(0, Math.abs(gx + (ii + .5) * CELL - mx) - CELL / 2), bz = Math.max(0, Math.abs(gz + (j + .5) * CELL - mz) - CELL / 2); if (bx * bx + bz * bz > r2) continue; const h = j * GN + ii, m = cnt[h]; if (m < this.per) { G[j * GN * PER + ii * PER + m] = i + 1; cnt[h] = m + 1; } } }
    let b = 0; for (const l of P) { if (b >= BMAX) break; const q = l.dir; if (!q || q[3] < .8 || l.power < 2500) continue; const o = b++ * 4, len = Math.min(16, l.reach * .35), k = l.power * l.k!; this.bA[o] = l.x; this.bA[o + 1] = l.y; this.bA[o + 2] = l.z; this.bA[o + 3] = len; const n = Math.hypot(q[0], q[1], q[2]) || 1; this.bB[o] = q[0] / n; this.bB[o + 1] = q[1] / n; this.bB[o + 2] = q[2] / n; this.bC[o] = l.r * k; this.bC[o + 1] = l.g * k; this.bC[o + 2] = l.b * k; this.bC[o + 3] = Math.tan(Math.acos(q[3])) * .7; }
    (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount = b; this.beams.visible = b > 0; if (b) for (const x of this.bufs) x.value.needsUpdate = true;
    this.lit = P.length; this.grid.needsUpdate = true; eset('GRID', gx, gz, 1 / CELL, GN);
    // glows: all lamps that are on, nearest first, chosen anew now and then; the moving ones every frame would cost more than it shows
    if (this.tick % 40 === 1 || this.glowDirty) this.glows(list, cam, night); void dt;
  }
  private glows(list: Set<L>, cam: THREE.Vector3, night: number) {
    this.glowDirty = false; const all: L[] = []; for (const l of list) { if (l.power < 25) continue; const on = (l.on ? l.on() : 1) * (l.night === false ? 1 : night); if (on < .01) continue; l.far = (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2; all.push(l); }
    if (all.length > this.glowMax) { all.sort((a, b) => a.far! - b.far!); const keep = Math.floor(this.glowMax * .6), rest = this.glowMax - keep, step = (all.length - keep) / rest; for (let i = 0; i < rest; i++) all[keep + i] = all[Math.floor(keep + i * step)]; all.length = this.glowMax; } /* the far ones: every so-manyeth, to the horizon */ const A = this.gA, B = this.gB; let i = 0;
    for (const l of all) { const o = i++ * 4, p = (l.dir && l.dir[3] > .8 ? Math.min(l.power, 1100) : l.power) * (l.on ? l.on() : 1) * (l.night === false ? 1 : night), rad = Math.min(5, .5 + Math.sqrt(p) * .055); A[o] = l.x; A[o + 1] = l.y; A[o + 2] = l.z; A[o + 3] = rad; const s = 1; if (l.dir) A3(this.gC, o, l.dir); else this.gC[o + 3] = -2; B[o] = l.r * p * s; B[o + 1] = l.g * p * s; B[o + 2] = l.b * p * s; B[o + 3] = 1; }
    (this.glowMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = i; this.glowMesh.visible = i > 0; this.glowBuf.value.needsUpdate = true; this.glowBuf2.value.needsUpdate = true; this.glowBuf3.value.needsUpdate = true;
  }
  /** light of all standing night lamps on the ground, for far streets and for the glow between walls (w*h*3, lux per `unit`) */
  ground(list: Iterable<L>, b: number[], w: number, h: number) {
    const f = new Float32Array(w * h * 3), sx = (b[2] - b[0]) / w, sz = (b[3] - b[1]) / h; let n = 0; for (const l of list) { if (l.night === false || l.reach < 4 || l.on) continue; n++; const y = Math.max(2, l.y - 1.5), r = Math.min(4, Math.ceil(l.reach / sx)), ci = Math.floor((l.x - b[0]) / sx), cj = Math.floor((l.z - b[1]) / sz); for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (i < 0 || j < 0 || i >= w || j >= h) continue; const dx = b[0] + (i + .5) * sx - l.x, dz = b[1] + (j + .5) * sz - l.z, d2 = dx * dx + dz * dz + y * y; if (d2 > l.reach * l.reach) continue; const q = d2 / l.reach ** 2, k = l.power * y / (d2 * Math.sqrt(d2)) * (1 - q * q) ** 2, o = (j * w + i) * 3; f[o] += l.r * k; f[o + 1] += l.g * k; f[o + 2] += l.b * k; } } this.known = n; return f;
  }
  /** has the standing light of the city changed enough to draw its map anew? (lamps with an `on` of their own come and go: they are left out) */
  count(list: Set<L>) { let n = 0; for (const l of list) if (l.night !== false && l.reach >= 4 && !l.on) n++; return Math.abs(n - this.known) > this.known * .02; }
}
