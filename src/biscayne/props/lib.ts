import * as THREE from 'three/webgpu';
import { loadBx, ROOT } from '../bx';
/** models and pictures as they come off the disk (made by tools/biscayne/blender/props/pack.py) */
export interface Lod { geo: THREE.BufferGeometry; tris: number; /** palms: half the width of a leaflet, m */ half?: number }
export interface Model { name: string; lods: (Lod | null)[]; lo: number[]; hi: number[]; /** metres of the tallest use, for trees */ H?: number; meta: any }
/** Palm leaflets are real blades, from 17 m on narrower than a dot of the picture: then the sky shines through every one and the crown breaks into pale grain. So `sway` (mats.ts) keeps them at least two and a half dots wide.
 *  For that every corner of a leaflet must know which way "across" is: an angle about its own normal, kept in aW.x (it is 1 for all of them, so it was free). Returns half the usual width */
export const blade = (c: ArrayLike<number>, t: ArrayLike<number>, i: number) => { if (c[i * 4 + 3] !== 0 || t[i * 2 + 1] * 2048 > 63.5) return 2; const r = ((t[i * 2 + 1] * 2048 - 2) % 20 + 20) % 20; return r < 5 ? -1 : r > 13 ? 1 : 0; };
function across(g: THREE.BufferGeometry): number {
  const P = g.attributes.position.array, N = g.attributes.aN.array, T = g.attributes.uv.array, C = g.attributes.aC.array, W = g.attributes.aW.array as Uint8Array, I = g.index!.array; let sum = 0, n = 0;
  const put = (v: number, x: number, y: number, z: number) => { let a = N[v * 4], b = N[v * 4 + 1], c = N[v * 4 + 2]; const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; /* t1 = n x up (or n x east), t2 = n x t1: the same in mats.ts */ let ux = -c, uy = 0, uz = a; if (Math.abs(b) > .9) { ux = 0; uy = c; uz = -b; } const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m; const vx = b * uz - c * uy, vy = c * ux - a * uz, vz = a * uy - b * ux; W[v * 4] = 1 + Math.round((Math.atan2(x * vx + y * vy + z * vz, x * ux + y * uy + z * uz) / 6.28318 + .5) * 252); };
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3], p = blade(C, T, a), q = blade(C, T, b); if (Math.abs(p) !== 1 || q !== -p || Math.abs(T[a * 2] - T[b * 2]) > 2 / 2048) continue; const s = q, x = (P[b * 3] - P[a * 3]) * s, y = (P[b * 3 + 1] - P[a * 3 + 1]) * s, z = (P[b * 3 + 2] - P[a * 3 + 2]) * s; put(a, x, y, z); put(b, x, y, z); sum += Math.hypot(x, y, z) / 2; n++; }
  return n ? sum / n : 0;
}
export async function loadModels(file: string): Promise<Record<string, Model>> {
  const b = await loadBx('props/' + file), out: Record<string, Model> = {}, c = b.a.c as Uint8Array, V = c.length / 4; let v = 0, i = 0;
  // stored as steps from point to point, one component after the other (see pack.py diff): add them up
  const sum = (d: any, s: number, o: any) => { const n = d.length / s; for (let k = 0; k < s; k++) { let a = 0; for (let j = 0; j < n; j++) { a += d[k * n + j]; o[j * s + k] = a; } } return o; }, pb = b.a.p as Uint8Array, p = new Int16Array(V * 3), nn = b.a.n as Int8Array, n = new Int8Array(V * 4);
  for (let k = 0; k < 3; k++) { let a = 0; const lo = k * 2 * V, hi = lo + V; for (let j = 0; j < V; j++) { a = (a + pb[lo + j] + (pb[hi + j] << 8)) & 0xffff; p[j * 3 + k] = a; } } for (let k = 0; k < 4; k++) for (let j = 0; j < V; j++) n[j * 4 + k] = nn[k * V + j]; const t = sum(b.a.t, 2, new Int16Array(V * 2)), w = sum(b.a.w, 4, new Uint8Array(V * 4)), f = sum(b.a.f, 1, new Uint16Array(b.a.f.length));
  for (const [name, m] of Object.entries<any>(b.meta.models)) {
    const lods = m.lods.map((l: any) => { if (!l) return null; const P = new Float32Array(l.nv * 3), T = new Float32Array(l.nv * 2), k = l.s / 32767, q = l.ts / 32767; for (let j = 0; j < l.nv * 3; j++) P[j] = p[v * 3 + j] * k + l.c[j % 3]; for (let j = 0; j < l.nv * 2; j++) T[j] = t[v * 2 + j] * q + l.t[j % 2];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(n.slice(v * 4, (v + l.nv) * 4)), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(c.slice(v * 4, (v + l.nv) * 4)), 4, true)); g.setAttribute('aW', new THREE.BufferAttribute(new Uint8Array(w.slice(v * 4, (v + l.nv) * 4)), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(f.slice(i, i + l.ni)), 1)); v += l.nv; i += l.ni; return { geo: g, tris: l.ni / 3, half: name.startsWith('palm') ? across(g) : 0 }; });
    lods[0] ??= lods.find(Boolean) ?? null; /* (the finest level of trees comes later, plants0.binz) */ out[name] = { name, lods, lo: m.lo, hi: m.hi, H: m.H, meta: m };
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
