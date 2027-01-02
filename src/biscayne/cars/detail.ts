import * as THREE from 'three/webgpu';
import { detailData } from './detail.raw';
import { ask } from './load';
/** small pictures painted at start: a tile of surface detail and the band of a tyre's side */
let tile: THREE.DataTexture | undefined, side: THREE.Texture | undefined;
/** the tile is painted */ export let detailIn: Promise<void> | undefined;
/** 512 x 512, repeats. r,g = slope of leather grain, b = soft cloudy noise, a = fine speckle */
export function detailTile(): THREE.DataTexture {
  if (tile) return tile; const S = 512, T = tile = new THREE.DataTexture(new Uint8Array(S * S * 4).fill(128), S, S, THREE.RGBAFormat); /* (plain for the first tenths of a second, long before anybody sees it) */ detailIn = ask({ detail: true }).then((o) => { T.image.data = o.d ?? detailData(); T.needsUpdate = true; });
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.magFilter = THREE.LinearFilter; tile.generateMipmaps = true; tile.anisotropy = 4; tile.needsUpdate = true; tile.name = 'cars.detail'; return tile;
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
export { mulberry } from './detail.raw';
