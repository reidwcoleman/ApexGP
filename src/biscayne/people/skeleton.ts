import * as THREE from 'three/webgpu';
import { unzip, parseBx, ROOT } from '../bx';
import type { ClipName } from './api';
declare const GPUBufferUsage: Record<string, number>;
/** Bones and clips. Every pose is made on the graphics chip: one small record per person goes up each frame (which frames of which clips, how mixed, where the head turns),
 *  a compute pass turns it into 55 bone matrices per person, kept for this frame and the last one (for the motion vectors). */
export const NB = 55, STRIDE = NB * 3, REC = 11, RAGBONES = 25, MAXRAG = 24;
export interface Clip { n: number; loop: boolean; speed: number; phase: number; low: number; /** first frame in the big table */ at: number; seconds: number }
export interface Skeletons { bones: string[]; parent: number[]; ix: Record<string, number>; /** per sex: bind position and rotation of every bone, offset from the parent */ bind: Record<'f' | 'm', { p: Float32Array; q: Float32Array; off: Float32Array }>; clips: Record<'f' | 'm', Record<ClipName, Clip>>; /** what is in the hands during a clip, frame by frame: [x, y, z, x, y, z] in the person's own frame (life/clips.mjs) */ tools?: Record<'f' | 'm', Record<string, number[][]>>; /** rotations, 4 x i16 a bone, 56 a frame (the 56th = where the root is, in 1/16000 m) */ frames: Int16Array }
const S = 1 / 32767; export const ROOTSCALE = 16000;
export async function loadSkeletons(meta: any): Promise<Skeletons> {
  /* (the second file: what people do with their hands in the streets, tools/biscayne/life/clips.mjs) */ const get = async (f: string) => parseBx(await unzip(await fetch(ROOT + f))), files = (await Promise.all([get('people/clips.binz'), get('life/clips.binz').catch(() => null)])).filter((q) => !!q), ix: Record<string, number> = {}; meta.bones.forEach((b: string, i: number) => (ix[b] = i)); const bind: any = {}, clips: any = {}; let total = 0; for (const c of files) for (const s of ['f', 'm']) for (const k of Object.values<any>(c.meta.sexes[s])) total += k.n;
  const frames = new Int16Array(total * (NB + 1) * 4), a = new THREE.Quaternion(), b = new THREE.Quaternion(), v = new THREE.Vector3(); let at = 0;
  for (const s of ['f', 'm']) { const B = meta.bind[s], p = new Float32Array(NB * 3), q = new Float32Array(NB * 4), off = new Float32Array(NB * 3); B.forEach((x: number[], i: number) => { p.set(x.slice(0, 3), i * 3); q.set(x.slice(3, 7), i * 4); }); for (let i = 0; i < NB; i++) { const o = meta.parent[i]; v.fromArray(p, i * 3); if (o >= 0) { v.sub(new THREE.Vector3().fromArray(p, o * 3)).applyQuaternion(a.fromArray(q, o * 4).invert()); } v.toArray(off, i * 3); } bind[s] = { p, q, off };
    clips[s] = {}; for (const c of files) { const F = c.a[s + '_f'], K = c.a[s + '_q'], R = c.a[s + '_r']; let k = 0; for (const [name, m] of Object.entries<any>(c.meta.sexes[s])) { clips[s][name] = { n: m.n, loop: m.loop, speed: m.ground ?? m.speed, phase: m.phase, low: m.low, at, seconds: (m.n - 1) / 30 };
      for (let bn = 0; bn < NB; bn++) { const n = m.k[bn]; let j = 0; for (let f = 0; f < m.n; f++) { while (j < n - 2 && F[k + j + 1] <= f) j++; const o = (at + f) * (NB + 1) * 4 + bn * 4; if (n === 1) for (let e = 0; e < 4; e++) frames[o + e] = K[k * 4 + e]; else { const f0 = F[k + j], f1 = F[k + j + 1]; a.fromArray(K as any, (k + j) * 4); b.fromArray(K as any, (k + j + 1) * 4); a.x *= S; a.y *= S; a.z *= S; a.w *= S; b.x *= S; b.y *= S; b.z *= S; b.w *= S; a.normalize().slerp(b.normalize(), Math.min(1, (f - f0) / (f1 - f0))); frames[o] = a.x * 32767; frames[o + 1] = a.y * 32767; frames[o + 2] = a.z * 32767; frames[o + 3] = a.w * 32767; } } k += n; }
      for (let f = 0; f < m.n; f++) { const o = (at + f) * (NB + 1) * 4 + NB * 4; for (let e = 0; e < 3; e++) frames[o + e] = R[(m.r + f) * 3 + e] * ROOTSCALE; } at += m.n; } } }
  return { bones: meta.bones, parent: meta.parent, ix, bind, clips, frames, tools: files[1]?.meta.tools };
}
const WGSL = (max: number, parent: number[], ix: Record<string, number>) => /* wgsl */`
struct G { half: u32, other: u32, count: u32, pad: u32 };
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var<storage, read> rec: array<vec4f>;      // ${REC} per person
@group(0) @binding(2) var<storage, read> frames: array<vec2u>;   // ${NB + 1} per frame
@group(0) @binding(3) var<storage, read> rest: array<vec4f>;     // per sex and bone: offset (w: how much of the upper layer it takes), bind position, bind rotation
@group(0) @binding(4) var<storage, read> rag: array<vec4f>;      // per slot: ${RAGBONES} local rotations, then the root's place
@group(0) @binding(5) var<storage, read> list: array<u32>;
@group(0) @binding(6) var<storage, read_write> outp: array<vec4f>;
const PARENT = array<i32, ${NB}>(${parent.join(',')});
fn rot(q: vec4f, v: vec3f) -> vec3f { let t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn mul(a: vec4f, b: vec4f) -> vec4f { return vec4f(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
fn load(f: f32, b: u32) -> vec4f { let u = frames[u32(f) * ${NB + 1}u + b]; return vec4f(unpack2x16snorm(u.x), unpack2x16snorm(u.y)); }
fn mixq(a: vec4f, b: vec4f, t: f32) -> vec4f { return normalize(a * (1. - t) + b * select(t, -t, dot(a, b) < 0.)); }
fn sample(c: vec4f, b: u32) -> vec4f { return mixq(load(c.x, b), load(c.y, b), c.z); }
fn place(c: vec4f) -> vec3f { return mix(load(c.x, ${NB}u).xyz, load(c.y, ${NB}u).xyz, c.z) * ${(32767 / ROOTSCALE).toFixed(6)}; }
fn axis(a: vec3f, r: f32) -> vec4f { return vec4f(a * sin(r * .5), cos(r * .5)); }
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= g.count) { return; } let who = list[id.x]; let fresh = (who >> 31u) == 1u; let p = who & 0x7fffffffu; let R = p * ${REC}u;
  let r0 = rec[R]; let A = rec[R + 1u]; let B = rec[R + 2u]; let C = rec[R + 3u]; let D = rec[R + 4u]; let look = rec[R + 5u]; let e = rec[R + 6u]; // e: scale, sex, ragdoll weight, ragdoll slot
  let sex = u32(e.y) * ${NB}u; var W: array<vec4f, ${NB}>; var P: array<vec3f, ${NB}>; let rs = u32(e.w) * ${RAGBONES + 1}u; var root = place(A); if (B.w > 0.) { root = mix(root, place(B), B.w); } if (e.z > 0.) { root = mix(root, rag[rs + ${RAGBONES}u].xyz, e.z); }
  let H = rec[R + 9u]; /* the arm that holds something */ let own = rec[R + 10u]; /* how somebody carries themselves: lean, arms away from the body, breath */ let grip = rec[R + 8u].w; let yawq = axis(vec3f(0., 1., 0.), r0.w); let turn = look.x; let nod = look.y;
  for (var b = 0u; b < ${NB}u; b++) { var q = sample(A, b); if (B.w > 0.) { q = mixq(q, sample(B, b), B.w); } let up = rest[(sex + b) * 3u].w; if (up > 0.) { if (D.w > 0.) { q = mixq(q, sample(D, b), D.w * up); } if (C.w > 0.) { q = mixq(q, sample(C, b), C.w * up); } } if (H.w > 0. && ((b >= ${ix.R_UpperArm}u && b <= ${ix.R_Hand}u) || b >= ${ix.R_Finger0}u)) { q = mixq(q, sample(H, b), H.w); } if (grip > 0. && b >= ${ix.R_Finger1}u && b <= ${ix.R_Finger42}u) { q = mul(q, axis(vec3f(0., 0., 1.), grip)); } if (e.z > 0. && b < ${RAGBONES}u) { q = mixq(q, rag[rs + b], e.z); }
    let a = PARENT[b]; if (a < 0) { W[b] = q; P[b] = root; } else { P[b] = P[a] + rot(W[a], rest[(sex + b) * 3u].xyz); var w = mul(W[a], q); var k = 0.; if (b == ${ix.Spine2}u) { k = .16; } if (b == ${ix.Neck}u) { k = .34; } if (b == ${ix.Head}u) { k = .5; }
      if (b == ${ix.Spine1}u) { w = mul(axis(vec3f(1., 0., 0.), own.x - own.z * .4), w); } if (b == ${ix.Spine2}u) { w = mul(axis(vec3f(1., 0., 0.), -own.z), w); } if (b == ${ix.Neck}u) { w = mul(axis(vec3f(1., 0., 0.), own.z * 1.4 - own.x * .85), w); } if (b == ${ix.L_UpperArm}u) { w = mul(axis(vec3f(0., 0., 1.), own.y), w); } if (b == ${ix.R_UpperArm}u) { w = mul(axis(vec3f(0., 0., 1.), -own.y * (1. - H.w)), w); }
      if (k > 0.) { w = mul(mul(axis(vec3f(0., 1., 0.), turn * k), axis(vec3f(1., 0., 0.), nod * k)), w); } if (b == ${ix.LEye}u || b == ${ix.REye}u) { let h = W[${ix.Head}u]; let bh = rest[(sex + ${ix.Head}u) * 3u + 2u]; let hr = mul(h, vec4f(-bh.xyz, bh.w)); /* whatever the clip does with the head, the eyes stay on the level, a little below it: people look where they walk */ let fy = rot(hr, vec3f(0., 0., 1.)).y; let level = select(0., clamp(fy * .9 + .02, -.3, .3), abs(fy) < .7); w = mul(hr, mul(mul(axis(vec3f(0., 1., 0.), look.z), axis(vec3f(1., 0., 0.), clamp(look.w + level, -.32, .38))), rest[(sex + b) * 3u + 2u])); } W[b] = w; } }
  for (var b = 0u; b < ${NB}u; b++) { let bq = rest[(sex + b) * 3u + 2u]; let q = mul(yawq, mul(W[b], vec4f(-bq.xyz, bq.w))); let t = r0.xyz + e.x * (rot(yawq, P[b]) - rot(q, rest[(sex + b) * 3u + 1u].xyz)); let x2 = q.xyz + q.xyz; let xx = q.x * x2.x; let yy = q.y * x2.y; let zz = q.z * x2.z; let xy = q.x * x2.y; let xz = q.x * x2.z; let yz = q.y * x2.z; let wx = q.w * x2.x; let wy = q.w * x2.y; let wz = q.w * x2.z; let o = p * ${STRIDE}u + b * 3u;
    let m0 = vec4f(e.x * (1. - yy - zz), e.x * (xy - wz), e.x * (xz + wy), t.x); let m1 = vec4f(e.x * (xy + wz), e.x * (1. - xx - zz), e.x * (yz - wx), t.y); let m2 = vec4f(e.x * (xz - wy), e.x * (yz + wx), e.x * (1. - xx - yy), t.z);
    outp[g.half + o] = m0; outp[g.half + o + 1u] = m1; outp[g.half + o + 2u] = m2; if (fresh) { outp[g.other + o] = m0; outp[g.other + o + 1u] = m1; outp[g.other + o + 2u] = m2; } }
}`;
export class Poser {
  readonly rec: Float32Array<ArrayBuffer>; readonly rag = new Float32Array(MAXRAG * (RAGBONES + 1) * 4); readonly list: Uint32Array<ArrayBuffer>; ragDirty = false;
  private dev: GPUDevice; private pipe: GPUComputePipeline; private bg: GPUBindGroup; private bRag: GPUBuffer; private bList: GPUBuffer; private uni: GPUBuffer; private bRec: GPUBuffer; private half = 0; private max: number;
  constructor(dev: GPUDevice, sk: Skeletons, max: number, recBuf: GPUBuffer, outBuf: GPUBuffer) { this.dev = dev; this.max = max; this.rec = new Float32Array(max * REC * 4); this.list = new Uint32Array(max); const mk = (size: number, usage: number) => dev.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST }), ST = GPUBufferUsage.STORAGE;
    const rest = new Float32Array(2 * NB * 12); (['f', 'm'] as const).forEach((s, j) => { const b = sk.bind[s]; for (let i = 0; i < NB; i++) { const o = (j * NB + i) * 12, n = sk.bones[i]; rest.set(b.off.subarray(i * 3, i * 3 + 3), o); rest[o + 3] = /Thigh|Calf|Foot|Toe|Pelvis|Bip01/.test(n) ? 0 : n === 'Spine' ? .3 : n === 'Spine1' ? .7 : 1; rest.set(b.p.subarray(i * 3, i * 3 + 3), o + 4); rest.set(b.q.subarray(i * 4, i * 4 + 4), o + 8); } });
    const bf = mk(sk.frames.byteLength, ST), br = mk(rest.byteLength, ST); dev.queue.writeBuffer(bf, 0, sk.frames as any); dev.queue.writeBuffer(br, 0, rest); this.bRec = recBuf; this.bRag = mk(this.rag.byteLength, ST); this.bList = mk(this.list.byteLength, ST); this.uni = mk(16, GPUBufferUsage.UNIFORM);
    this.pipe = dev.createComputePipeline({ layout: 'auto', compute: { module: dev.createShaderModule({ code: WGSL(max, sk.parent, sk.ix) }), entryPoint: 'main' } }); this.bg = dev.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [this.uni, recBuf, bf, br, this.bRag, this.bList, outBuf].map((buffer, binding) => ({ binding, resource: { buffer } })) }); }
  /** pose `n` people of the list; returns where this frame's bones begin in the buffer (the last frame's are in the other half) */
  run(n: number, top: number): [number, number] { this.half ^= 1; const H = this.max * STRIDE, cur = this.half * H, old = (this.half ^ 1) * H; if (!n) return [cur, old]; const q = this.dev.queue; q.writeBuffer(this.uni, 0, new Uint32Array([cur, old, n, 0])); q.writeBuffer(this.bRec, 0, this.rec, 0, top * REC * 4); q.writeBuffer(this.bList, 0, this.list, 0, n); if (this.ragDirty) { q.writeBuffer(this.bRag, 0, this.rag); this.ragDirty = false; }
    const e = this.dev.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(this.pipe); c.setBindGroup(0, this.bg); c.dispatchWorkgroups(n); c.end(); q.submit([e.finish()]); return [cur, old]; }
}
