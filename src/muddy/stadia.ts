// Muddy Sunday: every club's ground, from the touchline up. Two tiers of seats in the club's colours, a band with
// the club's name, a roof (or none) of the club's own kind, and something behind it the town is known for.
import { mix, INK, badge, inks } from './sprites.ts';
import type { Club } from './data.ts';

export type Roof = 'arch' | 'truss' | 'timber' | 'sails' | 'glass' | 'dome' | 'hex' | 'gothic' | 'rock' | 'canti';
export interface Stadium { name: string; roof: Roof; seats: [string, string]; shell: string; tint?: string; back: string; towers?: boolean; boardAt?: number }
export const STADIUM: Record<string, Stadium> = {
  mil: { name: 'Heron Park', roof: 'arch', seats: ['#1f8a8c', '#e4eeea'], shell: '#56606e', back: 'reeds' },
  cop: { name: 'The Foundry', roof: 'truss', seats: ['#c5642c', '#3a3438'], shell: '#4a3a36', tint: '#b0643a', back: 'stacks' },
  sal: { name: 'The Crabpot', roof: 'canti', seats: ['#d23a3f', '#e9e4dc'], shell: '#3d4a66', tint: '#d23a3f', back: 'lighthouse' },
  pin: { name: 'Timber Yard', roof: 'timber', seats: ['#2d6b3c', '#d8a24a'], shell: '#5a4230', back: 'pines' },
  dus: { name: 'The Sandpit', roof: 'sails', seats: ['#e09a2b', '#7a3f2a'], shell: '#8a6a4a', back: 'scorpion', towers: true },
  har: { name: 'Pier Nine', roof: 'canti', seats: ['#5f7d9c', '#ffd84d'], shell: '#3c4656', tint: '#7d97b3', back: 'cranes' },
  app: { name: 'The Orchard', roof: 'canti', seats: ['#a4243b', '#8fbf4d'], shell: '#4a3c3a', tint: '#4f7f34', back: 'apple' },
  nig: { name: 'Lantern Dome', roof: 'glass', seats: ['#5b3a91', '#ffcf4a'], shell: '#2a2440', back: 'skyline' },
  fro: { name: 'The Ice Bowl', roof: 'dome', seats: ['#6fb9dd', '#f4f8fb'], shell: '#6a7c92', back: 'peaks' },
  bel: { name: 'Clocktower Field', roof: 'gothic', seats: ['#7a1f3d', '#e9e2d2'], shell: '#7d7468', back: 'clock', towers: true, boardAt: 0.28 },
  quo: { name: 'The Pit', roof: 'rock', seats: ['#474b57', '#f07fa0'], shell: '#5b5a60', back: 'headframe', towers: true },
  sun: { name: 'The Hive', roof: 'hex', seats: ['#f2c230', '#26231f'], shell: '#4a3f22', back: 'sunflowers' },
};
export const stadiumOf = (id: string) => STADIUM[id] ?? STADIUM.mil;

const hash = (x: number, y: number) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

/** where the tiers sit in a stand canvas `top` high */
export const tiers = (top: number) => { const wall = top - 28, yUp = 92, nUp = 7, yBand = yUp + nUp * 9 + 9, yLow = yBand + 22, nLow = Math.max(3, Math.floor((wall - 4 - yLow) / 9)); return { wall, yUp, nUp, yBand, yLow, nLow }; };

export interface Paint {
  g: CanvasRenderingContext2D; w: number; top: number; club: Club; frame: number; night: number; snow: boolean; sky: string[];
  fan: (x: number, y: number, seed: number, dim: number) => void; letters: (t: string, x: number, y: number, s: number, col: string) => void;
}

export function paintStadium(p: Paint) {
  const { g, w, top, club: A, frame, night } = p, S = stadiumOf(A.id), T = tiers(top), x0 = 26, x1 = w - 26, mid = w / 2;
  const R = (x: number, y: number, ww: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(h)); };
  const dk = (c: string, k: number) => mix(c, '#141026', k), lt = (c: string, k: number) => mix(c, '#ffffff', k);
  const glow = (x: number, y: number, r: number, col: string, a: number) => { for (let k = 3; k >= 1; k--) { g.globalAlpha = a * (0.22 / k); g.fillStyle = col; g.fillRect(Math.round(x - r * k), Math.round(y - r * k * 0.6), Math.round(r * k * 2), Math.round(r * k * 1.2)); } g.globalAlpha = 1; };

  g.save(); g.translate(0, T.yUp - 58); backdrop(p, S, R, dk, lt, glow); g.restore();

  // the bowl: a concrete shell, then the upper tier, the club's band, the lower tier
  R(x0 - 8, T.yUp - 6, x1 - x0 + 16, T.wall - T.yUp + 6, dk(S.shell, 0.35)); R(x0 - 8, T.yUp - 6, x1 - x0 + 16, 2, lt(S.shell, 0.2));
  const rows = (y0: number, n: number, full: number, seed: number, dim: number) => {
    for (let r = 0; r < n; r++) {
      const y = y0 + r * 9, d = dim + (n - r) * 0.02;
      for (let x = x0; x < x1 - 7; x += 8) {
        const blk = Math.floor((x - x0) / 136), aisle = (x - x0) % 136 > 126;
        if (aisle) { R(x, y + 7, 8, 9, dk('#8b84a4', d + 0.2)); R(x, y + 11, 8, 1, dk('#4d4766', d)); continue; }
        // the seats spell out a pattern in the club's colours: stripes for some grounds, blocks for others
        const col = (S.roof === 'canti' || S.roof === 'hex' ? (r + blk) & 1 : blk & 1) ? S.seats[1] : S.seats[0];
        R(x, y + 7, 8, 9, dk(col, d + 0.12)); R(x + 1, y + 6, 6, 3, dk(col, d)); R(x + 1, y + 6, 6, 1, lt(dk(col, d), 0.25));
        if (hash(x, seed + r) < full) p.fan(x + ((hash(x, seed + r + 50) * 2) | 0), y - 3, x * 7 + r * 131 + seed, d);
      }
    }
  };
  rows(T.yUp, T.nUp, 0.86, 400, 0.2);
  // the band: the club's colours and name all the way along, with its badge between
  const yb = T.yBand; R(x0 - 8, yb, x1 - x0 + 16, 14, A.main); R(x0 - 8, yb, x1 - x0 + 16, 1, lt(A.main, 0.4)); R(x0 - 8, yb + 13, x1 - x0 + 16, 2, dk(A.main, 0.5));
  const [ink] = inks(A.main, A.alt), word = `${A.town} ${A.name}`.toUpperCase(), ww = word.length * 6 - 1, b = badge(A.id, ...inks(A.main, A.alt), 1);
  for (let x = x0 + 8; x < x1 - ww - 30; x += ww + 40) { g.drawImage(b, x, yb); p.letters(word, x + 20, yb + 4, 1, ink); }
  rows(T.yLow, T.nLow, 0.9, 900, 0.04);
  // light under the roof at night
  roof(p, S, T, R, dk, lt, glow);
  if (night > 0.3) { g.globalAlpha = Math.min(0.18, (night - 0.3) * 0.3); g.fillStyle = '#ffe9b0'; g.fillRect(x0, T.yUp, x1 - x0, T.wall - T.yUp); g.globalAlpha = 1; }

  // the big screen: its housing here; the picture is drawn live by the renderer
  const bx = Math.round(w * (S.boardAt ?? 0.5) - 74), by = T.yUp + 6; R(bx - 4, by - 4, 156, 50, INK); R(bx - 3, by - 3, 154, 48, '#3a3a46'); R(bx - 3, by - 3, 154, 1, '#6a6a7a'); R(bx + 20, by + 44, 4, T.yBand - by - 44, '#2a2a34'); R(bx + 124, by + 44, 4, T.yBand - by - 44, '#2a2a34');
  void mid; void frame;
  return { board: { x: bx, y: by, w: 148, h: 42 } };
}

type Rf = (x: number, y: number, w: number, h: number, c: string) => void;
type Sh = (c: string, k: number) => string;
type Gl = (x: number, y: number, r: number, c: string, a: number) => void;

/** what stands behind the ground */
function backdrop(p: Paint, S: Stadium, R: Rf, dk: Sh, lt: Sh, glow: Gl) {
  const { g, w, night, frame, snow } = p, far = mix(p.sky[1], '#1a1830', 0.55), N = (k = 0) => dk(far, k);
  const tri = (cx: number, base: number, hw: number, h: number, col: string) => { for (let y = 0; y < h; y++) { const q = (hw * (y + 1)) / h; R(cx - q, base - h + y, q * 2, 1, col); } };
  switch (S.back) {
    case 'reeds': // a river mill and reeds; herons on the roof are the arches
      for (let x = 0; x < w; x += 3) { const h = 10 + hash(x, 7) * 14; R(x, 58 - h, 1, h, N(0.1)); if (hash(x, 9) < 0.2) R(x - 1, 58 - h - 3, 3, 3, mix(N(), '#c08a40', 0.4)); }
      break;
    case 'stacks': // chimneys from the works, glowing at the top
      for (const [x, h] of [[w / 2 - 300, 74], [w / 2 - 240, 60], [w / 2 + 190, 70], [w / 2 + 250, 84], [80, 66], [w - 100, 70]]) { R(x, 60 - h, 16, h + 20, dk('#6a3a2a', 0.2)); for (let y = 60 - h + 6; y < 70; y += 8) R(x, y, 16, 2, dk('#4a2418', 0.2)); R(x - 2, 60 - h, 20, 4, '#3a2a28'); glow(x + 8, 60 - h, 8, '#ff7a2a', 0.6 + night * 0.4); for (let k = 0; k < 6; k++) { const r = 4 + k * 2.2, sx = x + 8 + k * 7 + ((frame + k) % 3), sy = 52 - h - k * 7; g.globalAlpha = 0.35 - k * 0.04; g.fillStyle = '#8a8590'; g.fillRect(sx - r, sy - r * 0.6, r * 2, r * 1.2); g.globalAlpha = 1; } }
      break;
    case 'lighthouse': { // red and white, its lamp turning
      const x = w / 2 - 250; for (let y = 0; y < 170; y++) { const hw = 9 + y * 0.05; R(x - hw, -26 + y, hw * 2, 1, Math.floor(y / 14) & 1 ? '#e9e4dc' : '#d23a3f'); } R(x - 12, -30, 24, 6, '#2a2a34'); R(x - 7, -34, 14, 6, '#ffe48a'); if (frame !== 1 || night > 0.4) glow(x, -30, 10, '#fff2b0', 0.5 + night * 0.5);
      for (let i = 0; i < 18; i++) { const bx = 120 + i * 80; R(bx, 40, 1, 20, '#cfc9dc'); R(bx + 1, 41, 10, 6, i % 2 ? '#d23a3f' : '#22335c'); }
      break; }
    case 'pines':
      for (let i = 0; i < 40; i++) { const x = (i / 40) * w + hash(i, 3) * 20, h = 40 + hash(i, 4) * 36; tri(x, 64, 10 + hash(i, 5) * 6, h, i & 1 ? '#1f4630' : '#24503a'); if (snow) tri(x, 64 - h * 0.55, 5, h * 0.45, 'rgba(240,246,250,.75)'); R(x - 1, 60, 3, 6, '#3a2a1e'); }
      break;
    case 'scorpion': { // mesas, and a tail of iron curling over the far corner
      for (let x = 0; x < w; x++) { const h = 22 + Math.max(0, Math.sin(x / 140) * 26) + (Math.sin(x / 37) > 0.6 ? 10 : 0); R(x, 62 - h, 1, h, mix('#b5603a', far, 0.45)); }
      const sx = w / 2 + 300, seg = [[sx, 58, 9], [sx - 8, 44, 8], [sx - 10, 30, 7], [sx - 4, 17, 6], [sx + 8, 8, 5], [sx + 22, 4, 5], [sx + 34, 8, 4]];
      for (const [x, y, r] of seg) { for (let yy = -r; yy <= r; yy++) { const q = Math.sqrt(r * r - yy * yy); R(x - q - 1, y + yy, q * 2 + 2, 1, INK); } for (let yy = -r + 1; yy < r; yy++) { const q = Math.sqrt(r * r - yy * yy) - 1; R(x - q, y + yy, q * 2, 1, yy < -r / 3 ? '#e8a84a' : '#b86a28'); } }
      R(sx + 36, 10, 3, 9, INK); R(sx + 37, 11, 1, 7, '#ffd890');
      break; }
    case 'cranes': // container cranes and stacks of boxes
      for (const x of [w / 2 - 330, w / 2 + 170, 60, w - 200]) { R(x, 0, 5, 62, '#e0a030'); R(x + 50, 0, 5, 62, '#e0a030'); R(x - 20, 6, 150, 6, '#e8b040'); R(x - 20, 6, 150, 1, '#ffe08a'); R(x + 20, 14, 20, 10, '#3a4656'); for (let k = 0; k < 6; k++) R(x + k * 9, 12 + k * 8, 2, 2, '#c08020'); }
      for (let i = 0; i < 26; i++) { const x = 160 + ((i * 53) % (w - 400)), y = 44 - ((i * 7) % 3) * 8; R(x, y, 26, 8, ['#c04a3a', '#3a6ab0', '#e0a030', '#4a8a5a'][i % 4]); R(x, y, 26, 1, 'rgba(255,255,255,.3)'); for (let k = 3; k < 26; k += 4) R(x + k, y + 1, 1, 7, 'rgba(0,0,0,.25)'); }
      break;
    case 'apple': { // an apple-shaped water tower over the orchard
      for (let i = 0; i < 50; i++) { const x = (i / 50) * w, r = 7 + hash(i, 2) * 5; for (let y = -r; y <= r; y++) { const q = Math.sqrt(r * r - y * y); R(x - q, 56 + y, q * 2, 1, i & 1 ? '#3f6a2a' : '#4a7a30'); } if (hash(i, 6) < 0.5) R(x - 1, 54, 2, 2, '#c03040'); }
      const x = w / 2 + 230, y = 18; R(x - 2, y + 18, 4, 30, '#6a6060'); R(x - 14, y + 26, 2, 22, '#6a6060'); R(x + 12, y + 26, 2, 22, '#6a6060'); for (let yy = -16; yy <= 16; yy++) { const q = Math.sqrt(256 - yy * yy) * (yy < -8 ? 0.8 : 1); R(x - q - 1, y + yy, q * 2 + 2, 1, INK); R(x - q, y + yy, q * 2, 1, yy < -6 ? '#d84050' : '#a4243b'); } R(x - 1, y - 22, 3, 7, '#5a3a20'); R(x + 2, y - 22, 8, 4, '#8fbf4d'); p.letters('APP', x - 8, y - 2, 1, '#fff4e0');
      break; }
    case 'skyline': // towers lit up, and a neon sign
      for (let i = 0; i < 34; i++) { const bw = 22 + hash(i, 1) * 30, x = (i / 34) * w + hash(i, 2) * 14, h = 34 + hash(i, 3) * 64, col = dk(['#3a3060', '#2c2a50', '#43376a'][i % 3], 0.1); R(x, 66 - h, bw, h, col); for (let yy = 70 - h; yy < 62; yy += 5) for (let xx = x + 3; xx < x + bw - 3; xx += 5) if (hash(xx | 0, yy) < 0.35 + night * 0.3) R(xx, yy, 2, 2, hash(xx | 0, yy + 1) < 0.5 ? '#ffd76a' : '#9fd0ff'); }
      { const t = 'NIGHTJAR', x = w / 2 - 330, y = 12; R(x - 4, y - 4, t.length * 12 + 6, 18, '#1a1030'); glow(x + t.length * 6, y + 5, 30, '#ff4fd8', 0.35 + night * 0.4); for (const [dx, dy] of [[1, 0], [0, 1]]) p.letters(t, x + dx, y + dy, 2, '#8a1a7a'); p.letters(t, x, y, 2, frame === 1 && night < 0.3 ? '#ff9ae8' : '#ffd0f4'); }
      break;
    case 'peaks':
      for (let x = 0; x < w; x++) { const q = x / w * Math.PI * 2, h = 50 + Math.abs(Math.sin(q * 3.1)) * 30 + Math.sin(q * 11) * 6; R(x, 64 - h, 1, h, mix('#8aa0bc', far, 0.4)); const cap = Math.max(0, h - 46); R(x, 64 - h, 1, cap * 0.8, '#f2f6fa'); }
      break;
    case 'clock': { // the old clock tower on the halfway line
      const x = w / 2; R(x - 22, 0, 44, 70, '#8a8074'); for (let y = 4; y < 70; y += 6) R(x - 22, y, 44, 1, '#6e665c'); tri(x, 2, 26, 30, '#4a3a3a'); R(x - 1, -30, 2, 6, '#c9a85a');
      for (let yy = -13; yy <= 13; yy++) { const q = Math.sqrt(169 - yy * yy); R(x - q - 1, 28 + yy, q * 2 + 2, 1, INK); R(x - q, 28 + yy, q * 2, 1, '#f2ead6'); } R(x - 1, 18, 2, 11, INK); R(x, 27, 8, 2, INK); glow(x, 28, 12, '#fff0c0', night * 0.6);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; R(x + Math.cos(a) * 11 - 0.5, 28 + Math.sin(a) * 11 - 0.5, 1, 1, INK); }
      break; }
    case 'headframe': // the mine's winding tower and a sign
      for (let x = 0; x < w; x++) { const h = 30 + hash(x >> 3, 1) * 26; R(x, 66 - h, 1, h, mix('#6a6670', far, 0.3)); if (hash(x, 4) < 0.05) R(x, 66 - h, 1, h, '#55525c'); }
      { const x = w / 2 - 280; R(x, 0, 4, 64, '#6a4a3a'); R(x + 40, 0, 4, 64, '#6a4a3a'); for (let k = 0; k < 8; k++) { R(x, k * 8, 44, 1, '#6a4a3a'); } for (let yy = -9; yy <= 9; yy++) { const q = Math.sqrt(81 - yy * yy); R(x + 22 - q, 4 + yy, 1, 1, '#c0c0c8'); R(x + 22 + q, 4 + yy, 1, 1, '#c0c0c8'); }
        const t = 'THE PIT', sx = w / 2 + 170; glow(sx + 40, 22, 26, '#ff6fa8', 0.4 + night * 0.4); p.letters(t, sx + 1, 17, 2, '#7a1a4a'); p.letters(t, sx, 16, 2, '#ffc0dc'); }
      break;
    case 'sunflowers':
      for (let i = 0; i < 70; i++) { const x = (i / 70) * w + hash(i, 1) * 10, h = 18 + hash(i, 2) * 22; R(x, 64 - h, 1, h, '#3f6a2a'); R(x + 1, 58 - h * 0.6, 3, 1, '#4f8a3a'); for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) R(x + dx - 1, 64 - h + dy - 1, 2, 2, '#f2c230'); R(x - 1, 64 - h - 1, 3, 3, '#4a2a14'); }
      break;
  }
  void lt;
}

/** the roof over the upper tier, of the ground's own kind */
function roof(p: Paint, S: Stadium, T: ReturnType<typeof tiers>, R: Rf, dk: Sh, lt: Sh, glow: Gl) {
  const { g, w, night, snow } = p, x0 = 26, x1 = w - 26, L = x1 - x0, edge = T.yUp - 8, lamps = (y: number, every = 22) => { for (let x = x0 + 6; x < x1; x += every) { R(x, y, 4, 2, night > 0.4 ? '#fff6d0' : '#d8d4c4'); if (night > 0.4) glow(x + 2, y + 2, 5, '#fff2c0', 0.5); } };
  switch (S.roof) {
    case 'arch': { // two great white arches, the roof hung from them on cables
      R(x0 - 12, edge - 4, L + 24, 7, 'rgba(236,244,246,.9)'); for (let x = x0; x < x1; x += 18) R(x, edge - 4, 1, 7, '#b8c4ca');
      for (const [off, h] of [[0, 84], [30, 72]] as [number, number][]) { const a = x0 + 30 + off, b = x1 - 30 - off, c = (a + b) / 2, hw = (b - a) / 2; for (let x = a; x <= b; x++) { const u = (x - c) / hw, y = edge - 2 - h * (1 - u * u); R(x, y - 3, 1, 6, INK); R(x, y - 2, 1, 4, '#f4f8fa'); R(x, y + 1, 1, 1, '#b8c4ca'); if ((x - a) % 34 === 0 && x > a + 10 && x < b - 10) R(x, y + 3, 1, edge - 4 - (y + 3), 'rgba(220,230,236,.7)'); } }
      lamps(edge + 3); break; }
    case 'truss': { // a deep copper truss on columns
      R(x0 - 10, edge - 18, L + 20, 20, INK); R(x0 - 9, edge - 17, L + 18, 4, S.tint!); R(x0 - 9, edge - 3, L + 18, 4, dk(S.tint!, 0.3)); for (let x = x0 - 9; x < x1 + 9; x += 12) { for (let k = 0; k < 10; k++) { R(x + k, edge - 13 + k, 1, 1, lt(S.tint!, 0.2)); R(x + 11 - k, edge - 13 + k, 1, 1, dk(S.tint!, 0.2)); } }
      for (let x = x0 + 60; x < x1; x += 200) R(x, edge, 5, T.yBand - edge, dk(S.tint!, 0.45)); lamps(edge + 2); break; }
    case 'timber': { // a row of pitched timber roofs
      for (let x = x0 - 10; x < x1; x += 150) { for (let y = 0; y < 34; y++) { const q = (75 * (y + 1)) / 34; R(x + 75 - q, edge - 34 + y, q * 2, 1, y < 2 ? INK : (y + (x >> 4)) % 5 === 0 ? '#6a4224' : y < 6 ? '#a87444' : '#8a5a32'); } if (snow) for (let y = 0; y < 6; y++) { const q = (75 * (y + 1)) / 34; R(x + 75 - q, edge - 34 + y, q * 2, 1, '#f2f6fa'); } R(x + 2, edge, 4, T.yBand - edge, '#5a3a20'); }
      R(x0 - 10, edge, L + 20, 3, '#4a2e18'); lamps(edge + 3, 30); break; }
    case 'sails': // no roof: sails on masts in the club's colours
      for (let x = x0 + 20, i = 0; x < x1; x += 180, i++) { R(x, 0, 3, T.yUp, '#d8d0c0'); for (let y = 0; y < 34; y++) { const q = (y * 90) / 34; R(x + 3, edge - 50 + y, q, 1, y < 1 ? INK : (i & 1 ? p.club.alt : p.club.main)); R(x + 3 + q - 1, edge - 50 + y, 1, 1, INK); } }
      break;
    case 'glass': { // a curved glass canopy, lit from under
      for (let x = x0 - 10; x < x1 + 10; x++) { const u = (x - x0) / L, top = edge - 10 - Math.sin(u * Math.PI) * 50; R(x, top, 1, edge - top, 'rgba(160,140,230,.38)'); R(x, top - 1, 1, 2, '#e0d8ff'); if ((x - x0) % 24 === 0) R(x, top, 1, edge - top, 'rgba(230,220,255,.55)'); }
      for (let y = 0; y < 3; y++) R(x0 - 10, edge - 4 - y * 9, L + 20, 1, 'rgba(230,220,255,.4)'); R(x0 - 10, edge, L + 20, 3, '#ffcf4a'); lamps(edge + 3, 16); break; }
    case 'dome': // a white roof heavy with ice
      for (let x = x0 - 12; x < x1 + 12; x++) { const u = (x - x0) / L, top = edge - 8 - Math.sin(u * Math.PI) * 36; R(x, top - 1, 1, 1, INK); R(x, top, 1, edge - top + 2, '#e4ecf4'); R(x, edge, 1, 2, '#a8bccc'); if (hash(x, 3) < 0.4) R(x, edge + 2, 1, 1 + ((hash(x, 4) * 6) | 0), '#cfe6f6'); }
      lamps(edge - 4, 26); break;
    case 'hex': { // a honeycomb front, yellow and black
      for (let y = 0, r = 0; y < 30; y += 8, r++) for (let x = x0 - 10 + (r & 1) * 7; x < x1 + 10; x += 14) { const c = hash(x, y) < 0.15 ? '#ffe680' : '#f2c230'; R(x, edge - 30 + y, 12, 8, INK); R(x + 1, edge - 29 + y, 10, 6, c); R(x + 3, edge - 31 + y, 6, 2, INK); R(x + 3, edge - 24 + y, 6, 1, INK); }
      R(x0 - 10, edge, L + 20, 3, '#26231f'); lamps(edge + 3, 28); break; }
    case 'gothic': { // stone battlements and pointed windows
      R(x0 - 10, edge - 16, L + 20, 18, '#8a8074'); for (let x = x0 - 10; x < x1 + 10; x += 12) R(x, edge - 22, 7, 6, '#8a8074'); for (let x = x0; x < x1; x += 30) { R(x, edge - 12, 6, 10, '#3a2a30'); R(x + 1, edge - 14, 4, 2, '#3a2a30'); if (night > 0.4) R(x + 1, edge - 10, 4, 7, '#ffcf7a'); }
      for (let x = x0 - 10; x < x1 + 10; x += 4) R(x, edge - 16 + ((x >> 2) % 3), 4, 1, '#6e665c'); break; }
    case 'rock': // no roof: the quarry wall and lamps on poles
      for (let x = x0 - 20; x < x1 + 20; x++) { const top = edge - 22 - hash(x >> 2, 9) * 34 - Math.max(0, Math.sin(x / 90)) * 14; R(x, top, 1, edge - top + 6, hash(x >> 1, (top | 0) >> 2) < 0.5 ? '#6a6670' : '#5b5862'); if (hash(x, 2) < 0.1) R(x, top, 1, 1, '#8a8690'); }
      R(x0, edge + 2, L, 2, '#ff6fa8'); if (night > 0.3) for (let x = x0; x < x1; x += 40) glow(x, edge + 3, 6, '#ff6fa8', 0.4);
      break;
    case 'canti': { // a steel roof reaching out over the seats, held from behind by struts
      const c = S.tint!, striped = p.club.id === 'sal'; R(x0 - 10, edge - 6, L + 20, 9, INK); for (let x = x0 - 9; x < x1 + 9; x++) R(x, edge - 5, 1, 7, striped ? ((x >> 4) & 1 ? '#e9e4dc' : c) : x % 40 < 1 ? dk(c, 0.3) : c); R(x0 - 9, edge - 5, L + 18, 1, lt(c, 0.4));
      for (let x = x0 + 30; x < x1; x += 120) for (let k = 0; k < 26; k++) R(x + k, edge - 6 - k * 1.2, 3, 2, '#3a3a46'); lamps(edge + 3); break; }
  }
}
