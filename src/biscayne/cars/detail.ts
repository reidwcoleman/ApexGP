import * as THREE from 'three/webgpu';
/** small pictures painted at start: a tile of surface detail and the band of a tyre's side */
let tile: THREE.DataTexture | undefined, side: THREE.Texture | undefined;
/** 512 x 512, repeats. r,g = slope of leather grain, b = soft cloudy noise, a = fine speckle */
export function detailTile(): THREE.DataTexture {
  if (tile) return tile; const S = 512, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), rnd = mulberry(7);
  // leather: cells with rounded tops
  const G = 40, cx = new Float32Array(G * G), cy = new Float32Array(G * G), ch = new Float32Array(G * G); for (let i = 0; i < G * G; i++) { cx[i] = (i % G + .15 + rnd() * .7) / G; cy[i] = (Math.floor(i / G) + .15 + rnd() * .7) / G; ch[i] = .75 + rnd() * .25; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, gi = Math.floor(u * G), gj = Math.floor(v * G); let a = 9, b = 9, top = 1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = ((gj + j + G) % G) * G + (gi + i + G) % G; let dx = Math.abs(cx[q] - u), dy = Math.abs(cy[q] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const r = Math.hypot(dx, dy) * G; if (r < a) { b = a; a = r; top = ch[q]; } else if (r < b) b = r; } h[y * S + x] = Math.min(1, (b - a) * 2.4) ** .6 * top; }
  // clouds: sum of smooth lattices that repeat
  const cloud = new Float32Array(S * S); for (const [n, w] of [[4, .42], [8, .26], [16, .16], [32, .1], [64, .06]]) { const L = Float32Array.from({ length: n * n }, () => rnd()), at = (i: number, j: number) => L[((j + n) % n) * n + (i + n) % n]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, F = f * f * (3 - 2 * f), H = g * g * (3 - 2 * g); cloud[y * S + x] += w * ((at(i, j) * (1 - F) + at(i + 1, j) * F) * (1 - H) + (at(i, j + 1) * (1 - F) + at(i + 1, j + 1) * F) * H); } }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x, gx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], gy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]; d[k * 4] = 128 + gx * 150; d[k * 4 + 1] = 128 + gy * 150; d[k * 4 + 2] = Math.max(0, Math.min(255, (cloud[k] - .5) * 380 + 128)); d[k * 4 + 3] = rnd() * 255; }
  tile = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.magFilter = THREE.LinearFilter; tile.generateMipmaps = true; tile.anisotropy = 4; tile.needsUpdate = true; tile.name = 'cars.detail'; return tile;
}
/** 2048 x 128: once round = two repeats, v = 0 at the rim .. 1 at the shoulder. r = height (letters, ribs), g = paler rubber (raised white letters are not wanted: a little only) */
export function tyreSide(): THREE.Texture {
  if (side) return side; const W = 2048, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.fillStyle = '#404040'; g.fillRect(0, 0, W, H);
  // rim guard, fine rings, a band of slanted ribs under the shoulder; between them what stands on every tyre by law: size, load, turning direction, wear (no maker's name)
  g.fillStyle = '#5a5a5a'; for (let x = 0; x < W; x += 8) g.fillRect(x, 5, 4, 11); g.fillStyle = '#6a6a6a'; g.fillRect(0, 19, W, 2); g.fillRect(0, 24, W, 2); g.fillRect(0, 96, W, 2); g.fillRect(0, 100, W, 1); g.fillStyle = '#525252'; for (let x = 0; x < W; x += 16) { g.beginPath(); g.moveTo(x, 104); g.lineTo(x + 7, 104); g.lineTo(x + 15, 126); g.lineTo(x + 8, 126); g.fill(); }
  const t = (s: string, x: number, y: number, px: number, w = '900', f = 'Arial Black, Arial', col = '#d8d8d8') => { g.save(); g.fillStyle = col; g.font = `${w} ${px}px ${f}`; g.textBaseline = 'middle'; g.fillText(s, x, y); g.restore(); };
  t('305/30 ZR20', 60, 62, 44, '800', 'Arial'); t('(103Y)  EXTRA LOAD', 360, 48, 19, '700', 'Arial', '#b0b0b0'); t('MAX PRESS 340 kPa (50 PSI)', 360, 74, 15, '600', 'Arial', '#a0a0a0'); t('ROTATION', 690, 52, 22, '800', 'Arial', '#b8b8b8'); g.fillStyle = '#b8b8b8'; g.fillRect(690, 72, 100, 7); g.beginPath(); g.moveTo(790, 64); g.lineTo(818, 75.5); g.lineTo(790, 87); g.fill();
  t('305/30 ZR20', 1090, 62, 44, '800', 'Arial'); t('TREADWEAR 240  TRACTION AA', 1400, 48, 16, '600', 'Arial', '#a0a0a0'); t('TEMPERATURE A  TUBELESS RADIAL', 1400, 72, 16, '600', 'Arial', '#a0a0a0'); t('OUTSIDE', 1770, 60, 24, '800', 'Arial', '#b8b8b8');
  side = new THREE.CanvasTexture(c); side.wrapS = THREE.RepeatWrapping; side.colorSpace = THREE.NoColorSpace; side.anisotropy = 8; side.generateMipmaps = true; side.minFilter = THREE.LinearMipmapLinearFilter; side.name = 'cars.tyre'; return side;
}
let old: THREE.Texture | undefined; /** the side of a cross-ply tyre of 1970 */
export function tyreOld(): THREE.Texture {
  if (old) return old; const W = 2048, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.fillStyle = '#404040'; g.fillRect(0, 0, W, H); g.fillStyle = '#626262'; for (const y of [8, 12, 16, 96, 101, 106]) g.fillRect(0, y, W, 2); g.fillStyle = '#4d4d4d'; for (let x = 0; x < W; x += 12) g.fillRect(x, 111, 6, 14); const t = (s: string, x: number, y: number, px: number, col = '#cfcfcf') => { g.fillStyle = col; g.font = `700 ${px}px Arial`; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  for (const x of [0, 1024]) { t('G78-15LT', x + 60, 60, 44); t('LOAD RANGE C', x + 350, 48, 20, '#a8a8a8'); t('6 PLY RATING  TUBELESS', x + 350, 74, 15, '#989898'); t('HIGHWAY RIB', x + 660, 60, 32, '#b4b4b4'); }
  old = new THREE.CanvasTexture(c); old.wrapS = THREE.RepeatWrapping; old.colorSpace = THREE.NoColorSpace; old.anisotropy = 8; old.generateMipmaps = true; old.minFilter = THREE.LinearMipmapLinearFilter; old.name = 'cars.tyre.old'; return old;
}
export function mulberry(a: number) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
