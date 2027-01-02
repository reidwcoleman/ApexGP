import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ROOT } from '../bx';
import { begin, finer, grow } from '../finer';
import { aside } from '../pics';
import { loadShore } from './sea';
import { MAP } from './types';
import { clouds } from './pool';
import { masks } from './masks';
/** Pictures and small shader tools that all kinds of ground share */
type N = any; const { cos, dFdx, dFdy, float, floor, fract, fwidth, length, mix, positionWorld, sin, smoothstep, texture, textureLoad, uniform, vec2, vec3, dot, min, max, cameraPosition, ivec2, select } = TSL as any;
/** layers of the surface pictures (tools/biscayne/ground/textures.py) with the metres one tile covers */
export const SURF = { asphalt: 0, tar: 1, concrete: 2, stained: 3, trodden: 4, ripples: 5, damp: 6, grass: 7, withered: 8, brick: 9, pavers: 10, planks: 11, limerock: 12, litter: 13 } as const, SIZE = [1.55, 2.1, 1.9, 3.1, 2.6, 2.2, 2.0, 1.7, 2.1, 1.8, 1.8, 1.6, 1.0, 1.5];
export const TEX_MID = .22;
function arr(data: Uint8Array, s: number, n: number, srgb: boolean, an: number) { const t = new THREE.DataArrayTexture(data as any, s, s, n); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = an; t.needsUpdate = true; return t; }
/** colour pictures, and pictures of four grey planes (normal x, normal z, roughness, height or shape) put together into one */
async function pair(c: string, p: string, n: number, s: number, an: number, tick: () => void) {
  const C = new Uint8Array(s * s * 4 * n), P = new Uint8Array(s * s * 4 * n);
  await Promise.all(Array.from({ length: n }, async (_, i) => { const [a, b] = await Promise.all([begin(`ground/${c}_${i}.webp`), begin(`ground/${p}_${i}.webp`)]), [x, y] = await aside('pair', { a, b, s }); C.set(x, i * s * s * 4); P.set(y, i * s * s * 4); tick(); }));
  return [arr(C, s, n, true, an), arr(P, s, n, false, an)];
}
/** soft tiling noise: four independent clouds in four channels, each from blobs of 1/6 down to 1/96 of the tile */
function noiseTex() { const S = 256, d = new Uint8Array(S * S * 4); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let c = 0; c < 4; c++) { const acc = new Float32Array(S * S); let amp = 1; for (let o = 6; o <= 96; o *= 2) { const g = Float32Array.from({ length: o * o }, rnd); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const fx = x / S * o, fy = y / S * o, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p: number, r: number) => g[(r % o) * o + p % o]; acc[y * S + x] += amp * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); } amp *= .55; }
    const so = acc.slice().sort(), lo = so[(S * S * .01) | 0], hi = so[(S * S * .99) | 0]; for (let i = 0; i < S * S; i++) d[i * 4 + c] = Math.max(0, Math.min(255, (acc[i] - lo) / (hi - lo) * 255)); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }
/** the maps wrap round every WRAP tiles: whatever tile comes in overwrites the one that lies WRAP tiles away */
export const WRAP = 4;
export async function loadKit(tick: () => void) {
  const pic = async (f: string, srgb: boolean) => { const t = new THREE.Texture(); await grow(t, f, 9); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.needsUpdate = true; tick(); return t; };
  const [[sC, sN], [dC, dN], aerial, map] = await Promise.all([pair('s', 'n', 14, 1024, 8, tick), pair('d', 'dn', 16, 512, 8, tick), pic('geo/aerial_0.webp', true), fetch(ROOT + 'geo/map.json').then((r) => r.json()), loadShore()]);
  const S = MAP * WRAP, mapA = new THREE.DataTexture(new Uint16Array(S * S * 2).fill(0), S, S, THREE.RGFormat, THREE.HalfFloatType), mapB = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S); /* (the Keys' own: leaves, yards, wheel tracks, masks.ts) */ const mapC = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S); for (const t of [mapA, mapB, mapC]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.userData.once = true; t.needsUpdate = true; }
  /** the rectangle (x0, z0, x1, z1) in which the maps are loaded */ const mapAt = uniform(new THREE.Vector4(0, 0, 0, 0));
  const noise = noiseTex(); clouds.d = (noise.image.data as Uint8Array).slice(); /* (for poolAt: the picture itself may be let go) */
  const b = map.bounds as number[], ph = (map.photo ?? { size: [4096, Math.round((b[3] - b[1]) / (b[2] - b[0]) * 4096)], x0: b[0], z0: b[1], s: 4096 / (b[2] - b[0]) }) as { size: number[]; x0: number; z0: number; s: number; key?: { x0: number; z0: number; px: number; py: number; s: number } };
  return { sC, sN, dC, dN, aerial, photoAt: ph, noise, mapA, mapB, mapC, mapAt, bounds: b, tiles: map.tiles as [number, number][] };
}
/** the real pictures over the small copies the game began with, what is underfoot most first */ export function sharpen(k: Kit, r: THREE.WebGPURenderer) { masks(k, r); finer(r, [0, 2, 12, 13, 1, 10, 9, 7, 3, 4, 8, 6, 5, 11].flatMap((i) => [{ tex: k.sC, layer: i, file: `ground/s_${i}.webp`, raw: true }, { tex: k.sN, layer: i, file: `ground/n_${i}.webp`, planes: true, raw: true }]), 0); finer(r, [...Array(16).keys()].flatMap((i) => [{ tex: k.dC, layer: i, file: `ground/d_${i}.webp`, raw: true }, { tex: k.dN, layer: i, file: `ground/dn_${i}.webp`, planes: true, raw: true }]), 8); }
export type Kit = Awaited<ReturnType<typeof loadKit>>;

/** shader tools; made anew for every material, so that the values are worked out once at its top */
export function tools(k: Kit) {
  const W = positionWorld as N, P = W.xz as N, gx = dFdx(P).toVar() as N, gy = dFdy(P).toVar() as N, eye = length(W.sub(cameraPosition)).toVar() as N, tN = texture(k.noise) as N, tC = texture(k.sC) as N, tP = texture(k.sN) as N;
  /** 4 clouds; `s` = metres one tile of the noise covers (blobs are s/6 and smaller) */ const noise = (s: number, off = 0): N => tN.sample(P.div(s).add(off)).grad(gx.div(s), gy.div(s)).toVar();
  /** one surface, without a visible tile: two shifted copies, the shift changing with a slow noise. Coordinates in metres with their steps from dot to dot. c = colour ratio (mean 1), n = slope x, z, r = roughness, h = height */
  const surf = (li: number, uv: N = P, dx: N = gx, dy: N = gy, vary: N = null) => { const s = 1 / SIZE[li], a = uv.mul(s), x = dx.mul(s), y = dy.mul(s); if (!vary) { const c = tC.sample(a).depth(li).grad(x, y).rgb.div(TEX_MID), p = tP.sample(a).depth(li).grad(x, y); return { c: c.toVar(), n: p.xy.mul(2).sub(1).toVar(), r: p.z, h: p.w }; }
    const l = vary.mul(7), i = floor(l), f = smoothstep(.25, .75, fract(l)).toVar(), o = (q: N) => sin(vec2(q.mul(3.1).add(li), q.mul(7.3).add(1))).mul(.5), a1 = a.add(o(i)), a2 = a.add(o(i.add(1))), c = mix(tC.sample(a1).depth(li).grad(x, y).rgb, tC.sample(a2).depth(li).grad(x, y).rgb, f).div(TEX_MID), p = mix(tP.sample(a1).depth(li).grad(x, y), tP.sample(a2).depth(li).grad(x, y), f).toVar(); return { c: c.toVar(), n: p.xy.mul(2).sub(1).toVar(), r: p.z, h: p.w }; };
  const S = 256 * WRAP, uvm = P.div(S); /** 1 = the maps are loaded here */ const lo = P.sub(k.mapAt.xy), hi = k.mapAt.zw.sub(P), here = smoothstep(1, 24, min(min(lo.x, lo.y), min(hi.x, hi.y))).toVar() as N;
  const mapA = (off?: N): N => (texture(k.mapA) as N).sample(off ? P.add(off).div(S) : uvm).level(0).toVar(), mapB = (): N => (texture(k.mapB) as N).sample(uvm).level(0).toVar(), mapC = (off?: N): N => (texture(k.mapC) as N).sample(off ? P.add(off).div(S) : uvm).level(0).toVar(), turn = (): N => textureLoad(k.mapB, ivec2(fract(uvm).mul(MAP * WRAP))).b.mul(255 / 254 * Math.PI / 2);
  /** the aerial photograph (0..1, linear). The Keys lie on the same picture in a place of their own, in the empty bay beside the mainland (geo/extra.py aerial) */ const q = k.photoAt, K2 = q.key, W2 = vec2(q.size[0], q.size[1]) as N, inK = P.y.greaterThan(4000) as N, org = (K2 ? select(inK, vec2(K2.x0 - K2.px / K2.s, K2.z0 - K2.py / K2.s), vec2(q.x0, q.z0)) : vec2(q.x0, q.z0)) as N, dots = (K2 ? select(inK, K2.s, q.s) : float(q.s)) as N, photo = (bias = 0): N => { const g = dots.mul(2 ** bias).div(W2) as N; return (texture(k.aerial) as N).sample(P.sub(org).mul(dots).div(W2)).grad(gx.mul(g), gy.mul(g)).rgb.mul(K2 ? select(inK, vec3(1.35, 1.18, 1.12), vec3(1)) : 1) /* (that flight was darker and bluer) */; };
  /** a line `w` wide around 0 of v, softened to a dot's width, fading out where it is finer than a dot */ const line = (v: N, w: number): N => { const f = fwidth(v).max(1e-4), a = v.abs(); return smoothstep(f.mul(.75).add(w / 2), float(w / 2).sub(f.mul(.75)).max(0), a).mul(min(1, float(w).div(f).mul(1.4))); };
  const rot = (v: N, a: N): N => { const c = cos(a), s = sin(a); return vec2(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s))); }, unrot = (v: N, a: N): N => { const c = cos(a), s = sin(a); return vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))); };
  /** random number of a square */ const h2 = (v0: N): N => { /* (numbers of small squares grow to forty thousand in the Keys, and the sine of ten million is nothing on this chip: every square had the same leaf in the same place, a grid of dots) */ const v = vec2(v0).sub(floor(vec2(v0).div(512)).mul(512)) as N; return fract(sin(dot(v, vec2(127.1, 311.7))).mul(43758.5453)); }; void vec3;
  return { k, W, P, gx, gy, eye, noise, surf, here, mapA, mapB, mapC, turn, photo, line, rot, unrot, h2 };
}
