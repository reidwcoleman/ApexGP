import * as THREE from 'three';
/** The models made in Blender (tools/sunny/blend), as one mesh each: colour by corner, and how rough, metallic or glowing by corner too. */
interface Head { lo: number[]; hi: number[]; nv: number; ni: number; big: boolean; groups: [string, number, number][]; at: number }
export interface Model { pos: Float32Array; nor: Float32Array; col: Float32Array; rm: Float32Array; index: Uint32Array; glass: Uint32Array; lo: number[]; hi: number[] }
export const url = (f: string) => `${import.meta.env.BASE_URL}sunny/${f}`;
/** a file of the game's; one the server fumbles is asked for again */
export async function get(f: string): Promise<Response> {
  for (let n = 0; ; n++) {
    try { const r = await fetch(url(f), n ? { cache: 'reload' } : undefined); if (r.ok) return r; throw new Error(`${f}: ${r.status}`); } catch (e) { if (n >= 4) throw e; await new Promise((k) => setTimeout(k, 300 * 2 ** n)); }
  }
}
const RM: Record<string, [number, number, number]> = { matte: [0.78, 0, 0], gloss: [0.24, 0, 0], metal: [0.28, 1, 0], glow: [0.6, 0, 1], glass: [0.05, 0, 0] };
const LIN = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r);
export async function loadPack(f: string): Promise<Map<string, Model>> {
  const b = await (await get(f)).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Record<string, Head>, out = new Map<string, Model>();
  for (const [name, h] of Object.entries(head)) {
    let at = 4 + n + h.at;
    const q = new Uint16Array(b, at, h.nv * 3); at += h.nv * 6 + (h.nv % 2 ? 2 : 0);
    const idx = h.big ? new Uint32Array(b, at, h.ni) : new Uint16Array(b, at, h.ni); at += h.ni * (h.big ? 4 : 2);
    const N = new Uint8Array(b, at, h.nv * 3), C = new Uint8Array(b, at + h.nv * 3, h.nv * 3), m: Model = { pos: new Float32Array(h.nv * 3), nor: new Float32Array(h.nv * 3), col: new Float32Array(h.nv * 3), rm: new Float32Array(h.nv * 3), index: new Uint32Array(0), glass: new Uint32Array(0), lo: h.lo, hi: h.hi };
    for (let i = 0; i < h.nv * 3; i++) { const k = i % 3; m.pos[i] = h.lo[k] + (q[i] / 65535) * (h.hi[k] - h.lo[k]); m.nor[i] = (N[i] - 128) / 127; m.col[i] = LIN[C[i]]; }
    const solid: number[] = [], glass: number[] = [];
    for (const [kind, a, c] of h.groups) for (let i = a; i < a + c; i++) { (kind === 'glass' ? glass : solid).push(idx[i]); m.rm.set(RM[kind], idx[i] * 3); }
    m.index = Uint32Array.from(solid); m.glass = Uint32Array.from(glass);
    out.set(name, m);
  }
  return out;
}
export interface Placed { m: Model; mat: THREE.Matrix4; /** the light that reaches each corner, worked out beforehand */ lit?: Uint8Array }
/** many models as one mesh */
export function merge(list: Placed[], glass = false): THREE.BufferGeometry | null {
  let nv = 0, ni = 0;
  for (const p of list) { const i = glass ? p.m.glass : p.m.index; if (i.length) { nv += p.m.pos.length / 3; ni += i.length; } }
  if (!ni) return null;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), rm = new Float32Array(nv * 3), index = new Uint32Array(ni), v = new THREE.Vector3(), N3 = new THREE.Matrix3();
  let a = 0, b = 0;
  for (const { m, mat, lit } of list) {
    const ix = glass ? m.glass : m.index;
    if (!ix.length) continue;
    N3.getNormalMatrix(mat);
    for (let i = 0; i < m.pos.length; i += 3) { v.set(m.pos[i], m.pos[i + 1], m.pos[i + 2]).applyMatrix4(mat).toArray(pos, a * 3 + i); v.set(m.nor[i], m.nor[i + 1], m.nor[i + 2]).applyMatrix3(N3).normalize().toArray(nor, a * 3 + i); }
    col.set(m.col, a * 3); rm.set(m.rm, a * 3);
    if (lit) for (let i = 0; i < lit.length; i++) { const k = (lit[i] / 255) ** 1.15; col[(a + i) * 3] *= k; col[(a + i) * 3 + 1] *= k ** 1.12; col[(a + i) * 3 + 2] *= k ** 1.2; }
    for (let i = 0; i < ix.length; i++) index[b + i] = ix[i] + a;
    a += m.pos.length / 3; b += ix.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('rm', new THREE.BufferAttribute(rm, 3)); g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}
export type Toy = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
/** the one material nearly everything wears */
export function toy(lite: boolean, o: { color?: THREE.ColorRepresentation; map?: THREE.Texture | null; rough?: number; vertex?: boolean } = {}): Toy {
  const vertex = o.vertex ?? true, m: Toy = lite ? new THREE.MeshLambertMaterial({ color: o.color ?? 0xffffff, map: o.map ?? null, vertexColors: vertex }) : new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, map: o.map ?? null, vertexColors: vertex, roughness: o.rough ?? 1, metalness: vertex ? 1 : 0 });
  if (vertex) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRm;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vRm.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vRm.y;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vRm.z * 1.7;');
    };
    m.customProgramCacheKey = () => 'toy';
  }
  return m;
}
export const glassy = (lite: boolean) => lite ? new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, transparent: true, opacity: 0.3, depthWrite: false });
/** a painted picture; round: how sharp it stays when seen from the side */
export async function picture(f: string, round: number): Promise<THREE.Texture> {
  const b = await createImageBitmap(await (await get(f)).blob(), { imageOrientation: 'flipY' }), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = round; t.needsUpdate = true; return t;
}
/** what the forts wear: a picture, and the light on every corner */
export const painted = (lite: boolean, map: THREE.Texture, rough: number): Toy => lite ? new THREE.MeshLambertMaterial({ map, vertexColors: true }) : new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: rough });
