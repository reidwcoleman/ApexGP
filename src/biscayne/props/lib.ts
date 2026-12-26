import * as THREE from 'three/webgpu';
import { loadBx, ROOT } from '../bx';
/** models and pictures as they come off the disk (made by tools/biscayne/blender/props/pack.py) */
export interface Lod { geo: THREE.BufferGeometry; tris: number }
export interface Model { name: string; lods: (Lod | null)[]; lo: number[]; hi: number[]; /** metres of the tallest use, for trees */ H?: number; meta: any }
export async function loadModels(file: string): Promise<Record<string, Model>> {
  const b = await loadBx('props/' + file), out: Record<string, Model> = {}, c = b.a.c as Uint8Array, V = c.length / 4; let v = 0, i = 0;
  // stored as steps from point to point, one component after the other (see pack.py diff): add them up
  const sum = (d: any, s: number, o: any) => { const n = d.length / s; for (let k = 0; k < s; k++) { let a = 0; for (let j = 0; j < n; j++) { a += d[k * n + j]; o[j * s + k] = a; } } return o; }, pb = b.a.p as Uint8Array, p = new Int16Array(V * 3), nn = b.a.n as Int8Array, n = new Int8Array(V * 4);
  for (let k = 0; k < 3; k++) { let a = 0; const lo = k * 2 * V, hi = lo + V; for (let j = 0; j < V; j++) { a = (a + pb[lo + j] + (pb[hi + j] << 8)) & 0xffff; p[j * 3 + k] = a; } } for (let k = 0; k < 4; k++) for (let j = 0; j < V; j++) n[j * 4 + k] = nn[k * V + j]; const t = sum(b.a.t, 2, new Int16Array(V * 2)), w = sum(b.a.w, 4, new Uint8Array(V * 4)), f = sum(b.a.f, 1, new Uint16Array(b.a.f.length));
  for (const [name, m] of Object.entries<any>(b.meta.models)) {
    const lods = m.lods.map((l: any) => { if (!l) return null; const P = new Float32Array(l.nv * 3), T = new Float32Array(l.nv * 2), k = l.s / 32767, q = l.ts / 32767; for (let j = 0; j < l.nv * 3; j++) P[j] = p[v * 3 + j] * k + l.c[j % 3]; for (let j = 0; j < l.nv * 2; j++) T[j] = t[v * 2 + j] * q + l.t[j % 2];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(n.slice(v * 4, (v + l.nv) * 4)), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(c.slice(v * 4, (v + l.nv) * 4)), 4, true)); g.setAttribute('aW', new THREE.BufferAttribute(new Uint8Array(w.slice(v * 4, (v + l.nv) * 4)), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(f.slice(i, i + l.ni)), 1)); v += l.nv; i += l.ni; return { geo: g, tris: l.ni / 3 }; });
    out[name] = { name, lods, lo: m.lo, hi: m.hi, H: m.H, meta: m };
  }
  return out;
}
async function bitmap(file: string) { const r = await fetch(ROOT + 'props/' + file); if (!r.ok) throw new Error(`${r.status} ${file}`); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
/** pictures (or pieces of them) as the layers of one array texture. `across` and `down` cut a picture into that many layers, row by row */
export async function layers(files: string[], w: number, h: number, srgb: boolean, across = 1, down = 1): Promise<THREE.DataArrayTexture> {
  const ims = await Promise.all(files.map(bitmap)), n = files.length * across * down, data = new Uint8Array(w * h * 4 * n), cv = new OffscreenCanvas(w, h), g = cv.getContext('2d', { willReadFrequently: true })!; let k = 0;
  for (const im of ims) for (let b = 0; b < down; b++) for (let a = 0; a < across; a++) { g.globalCompositeOperation = 'copy'; g.drawImage(im, a * im.width / across, b * im.height / down, im.width / across, im.height / down, 0, 0, w, h); data.set(g.getImageData(0, 0, w, h).data, w * h * 4 * k++); }
  const t = new THREE.DataArrayTexture(data, w, h, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = across > 1 ? 4 : 2; t.needsUpdate = true; return t;
}
/** one plain picture */
export async function picture(file: string, srgb: boolean): Promise<THREE.Texture> { const t = new THREE.Texture(await bitmap(file) as any); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
