// Muddy Sunday: the ground. Grass, chalk and a field that is really worn away: every footfall and tackle adds to a
// fine grid of wear, and the pixels under it go from grass to scuffed grass to mud to wet mud. Behind it the home
// club's stands (from a grass bank with a few planks up to a roofed, two-deck stadium), the town and the sky.
import { SLOTS, type Club } from './data.ts';
import type { Match, Sky } from './match.ts';
import { light, type Clock } from './weather.ts';
import { canvas, mix, badge, inks, sprite, ramp, INK, SKIN, FOOT, MIDX, buildOf } from './sprites.ts';
void SLOTS;

/** pixels per yard along and across, where the pitch starts in the world, and the size of the world */
export const XS = 11, YS = 4.7, OX = 120, TOP = 136, FIELD_H = Math.round(53.3 * YS), WORLD_W = 120 * XS + OX * 2, WORLD_H = TOP + FIELD_H + 54;
export const wx = (x: number) => OX + x * XS, wy = (y: number) => TOP + y * YS;

const GLYPH: Record<string, string> = { A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01111100001000010000100001000001111', D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', G: '01111100001000010011100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110', J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', M: '10001110111010110101100011000110001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110', V: '10001100011000110001010100101000100', W: '10001100011000110101101011101110001', X: '10001010100010000100001000101010001', Y: '10001010100010000100001000010000100', Z: '11111000010001000100010001000011111', 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100110010001000011111', 3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '01110100001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010000101110' };
export function letters(g: CanvasRenderingContext2D, t: string, x: number, y: number, s: number, col: string, sy = s) { g.fillStyle = col; [...t].forEach((ch, i) => { const m = GLYPH[ch]; if (m) for (let k = 0; k < 35; k++) if (m[k] === '1') g.fillRect(x + (i * 6 + (k % 5)) * s, y + ((k / 5) | 0) * sy, s, sy); }); }
const hash = (x: number, y: number) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** soft noise for patches */
const soft = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const rgb = (c: string): [number, number, number] => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

export type Hour = 'day' | 'dusk' | 'night';
interface Pal { sky: string[]; far: string; mid: string; near: string; lit: number; grass: [string, string]; line: string; wear: string[]; dim: number }
const WEAR = ['#7d8a3f', '#8a6a3c', '#6d4a2c', '#4f3421'];
export const PAL = (sky: Sky, hour: Hour): Pal => {
  if (sky === 'snow') return { sky: ['#6f8fb8', '#93b0d0', '#b9cfe2', '#dfe9f0', '#f2f4f2'], far: '#a3b9cf', mid: '#7f97b3', near: '#5b7090', lit: 0.5, grass: ['#e4ecee', '#d6e1e6'], line: '#5a86b4', wear: ['#a9bfae', '#8d9a6c', '#7a5c40', '#5a402c'], dim: 0 };
  if (sky === 'rain') return { sky: ['#26334d', '#34456a', '#4a5f82', '#667d98', '#8597a6'], far: '#4b5f7c', mid: '#34455f', near: '#222f47', lit: 0.75, grass: ['#3d8a55', '#347d4c'], line: '#dbe7e0', wear: ['#5f7a40', '#6b5332', '#553923', '#3c2819'], dim: 0.16 };
  if (sky === 'fog') return { sky: ['#8c9a9c', '#a0adaa', '#b3bdb6', '#c5cbc0', '#d3d6ca'], far: '#aab4ae', mid: '#93a09b', near: '#74837f', lit: 0.6, grass: ['#619a5e', '#568e56'], line: '#eceee2', wear: WEAR, dim: 0.04 };
  if (hour === 'day') return { sky: ['#3f8fd0', '#5fa8de', '#86c1e8', '#b2d9ef', '#dcebea'], far: '#8fb4c8', mid: '#5f8b8e', near: '#3f6a62', lit: 0.12, grass: ['#5cb04c', '#4fa244'], line: '#fbfaf0', wear: WEAR, dim: 0 };
  if (hour === 'night') return { sky: ['#0d1230', '#141b42', '#1d2654', '#2a3566', '#3b4676'], far: '#27305a', mid: '#1b2246', near: '#111632', lit: 0.8, grass: ['#41955a', '#36874f'], line: '#f0f3ea', wear: WEAR, dim: 0.14 };
  return { sky: ['#2b2459', '#5a2f6e', '#a4466f', '#e57a5b', '#f9b765'], far: '#8a4a72', mid: '#5c3565', near: '#38234c', lit: 0.65, grass: ['#54a24b', '#489443'], line: '#fbf5e2', wear: WEAR, dim: 0.05 };
};

export class Ground {
  field: HTMLCanvasElement; front: HTMLCanvasElement; town!: HTMLCanvasElement; clouds!: HTMLCanvasElement; stands: HTMLCanvasElement[]; shade: HTMLCanvasElement; pal: Pal; host: 0 | 1 = 0;
  private fg: CanvasRenderingContext2D; private clean!: ImageData; private wear: Float32Array; private ww: number; private wh: number; private pw!: [number, number, number][];
  /** the painted scoreboard in the stands: where its panels are */
  board = { x: OX + 60 * XS - 62, y: 34, w: 124, h: 40 };
  /** the light (0 afternoon, 1 sunset, 2 night), and the picture of the sky before the one showing now */
  lit = 0; look = ''; was: { town: HTMLCanvasElement; clouds: HTMLCanvasElement } | null = null; fade = 1; start: Clock;
  private white!: ImageData; private mask: Uint8Array; private snowWear = PAL('snow', 'day').wear.map(rgb); private cov = 0; private wet = 0; private sweepX = -1; private skies = new Map<string, { town: HTMLCanvasElement; clouds: HTMLCanvasElement; pal: Pal }>();
  constructor(public club: Club, public away: Club, public sky: Sky, public hour: Hour, public level: number) {
    this.start = hour; const w = WORLD_W, h = FIELD_H + 40; [this.field, this.fg] = canvas(w, h); this.ww = Math.ceil(w / 2); this.wh = Math.ceil(h / 2); this.wear = new Float32Array(this.ww * this.wh); this.mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.mask[y * w + x] = Math.max(2, Math.min(250, (soft(x / 13, y / 8) * 0.55 + BAYER[(y & 3) * 4 + (x & 3)] * 0.3 + hash(x, y) * 0.15) * 255));
    // the same field twice, green and under snow; which one shows is decided pixel by pixel as it falls and melts
    const paint = (k: Sky) => { this.sky = k; this.pal = PAL(k, 'day'); this.paintField(); return this.fg.getImageData(0, 0, w, h); }; this.pal = PAL(sky, hour); this.white = paint('snow'); this.clean = paint('clear'); this.pw = this.pal.wear.map(rgb); this.sky = sky; this.cov = sky === 'snow' ? 1 : 0; this.wet = sky === 'rain' ? 0.8 : 0; if (this.cov || this.wet) this.repaint(0, 0, w, h);
    // other Sundays: the middle is always a little tired
    for (let i = 0; i < 46; i++) this.churn(14 + hash(i, 9) * 92, 17 + hash(i, 8) * 19, 0.03 + hash(i, 7) * 0.05);
    this.lit = light(hour, 0); this.scene(sky, hour); this.stands = [0, 1, 2].map((i) => this.paintStands(i)); this.front = this.paintFront(); this.shade = this.paintShade();
  }
  /** change what is above the stands: the old sky fades into the new one */
  private above(sky: Sky, hour: Hour) { let q = this.skies.get(sky + hour); if (!q) { const keep = [this.sky, this.hour, this.pal] as const; this.sky = sky; this.hour = hour; this.pal = PAL(sky, hour); q = { town: this.paintTown(), clouds: this.paintClouds(), pal: this.pal }; [this.sky, this.hour, this.pal] = keep; this.skies.set(sky + hour, q); } return q; }
  private hourAt(far: number): Hour { const l = light(this.start, far); return l < 0.62 ? 'day' : l < 1.5 ? 'dusk' : 'night'; }
  private todo: [Sky, Hour][] | null = null; private wait = 0;
  private scene(sky: Sky, hour: Hour) {
    const key = sky + hour; if (key === this.look) return; const q = this.above(sky, hour); this.sky = sky; this.hour = hour; this.pal = q.pal;
    if (this.look) { this.was = { town: this.town, clouds: this.clouds }; this.fade = 0; } this.look = key; this.town = q.town; this.clouds = q.clouds;
  }
  /** follow the match's weather and clock. New skies are only painted between plays, so nothing stutters */
  update(m: Match, dt: number) {
    // paint every sky this game will need while the teams are being introduced, one at a time
    if (!this.todo) { this.todo = []; const L = m.wx.list; for (let k = 0; k <= 10; k++) { const far = k / 10, f = L.filter((x) => x.at <= far + 0.05).pop() ?? L[0], h = this.hourAt(far); if (!this.todo.some(([a, b]) => a === f.to && b === h)) this.todo.push([f.to, h]); } }
    if (this.todo.length && m.phase !== 'live' && ++this.wait % 8 === 0) this.above(...this.todo.shift()!);
    this.lit = light(this.start, m.far); const hour = this.hourAt(m.far); if (m.phase !== 'live' && this.fade >= 1) this.scene(m.wx.look, hour); if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / 3.5); if (this.fade >= 1) this.was = null; }
    if (this.sweepX < 0 && (Math.abs(m.wx.cover - this.cov) > 0.03 || Math.abs(m.wx.damp - this.wet) > 0.08)) { this.cov = m.wx.cover; this.wet = m.wx.damp; this.sweepX = 0; }
    if (this.sweepX >= 0) { this.repaint(this.sweepX, 0, 40, this.field.height); this.sweepX += 40; if (this.sweepX >= this.field.width) this.sweepX = -1; }
  }

  // ------------------------------------------------------------------ grass
  private paintField() {
    const g = this.fg, P = this.pal, w = this.field.width, h = this.field.height, oy = 20, snow = this.sky === 'snow';
    const a = rgb(P.grass[0]), b = rgb(P.grass[1]), im = g.createImageData(w, h), D = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const band = Math.floor((x - OX) / (XS * 5)) & 1, c = band ? b : a, n = soft(x / 26, y / 15) - 0.5, r = hash(x, y), blade = hash(x, y >> 1) > 0.86 ? 7 : r < 0.1 ? -8 : 0, j = (y * w + x) * 4, k = (snow ? 7 : 15) * (n > 0.18 ? 1 : n < -0.2 ? -1 : 0) * (BAYER[(y & 3) * 4 + (x & 3)] > 0.5 ? 1 : 0.4);
      D[j] = c[0] + k * 0.8 + blade; D[j + 1] = c[1] + k + blade; D[j + 2] = c[2] + k * 0.5 + blade * 0.5; D[j + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    // the apron outside the chalk
    g.fillStyle = 'rgba(16,20,40,.13)'; g.fillRect(0, 0, w, oy - 5); g.fillRect(0, oy + FIELD_H + 5, w, h);
    const ez = (x0: number, turn: boolean) => {
      const c = this.club, [z, q] = canvas(10 * XS, FIELD_H), base = mix(c.main, P.grass[0], snow ? 0.3 : 0.08), low = mix(c.main, INK, 0.18), light = (v: string) => { const [r, gg, bb] = rgb(v); return r * 0.3 + gg * 0.6 + bb * 0.1; }, ink = Math.abs(light(c.alt) - light(c.main)) > 60 ? c.alt : '#f7f0de';
      q.fillStyle = base; q.fillRect(0, 0, z.width, z.height); for (let y = 0; y < z.height; y++) for (let x = 0; x < z.width; x++) { if ((x + y) % 24 < 11) { q.fillStyle = (x + y) % 24 === 0 || (x + y) % 24 === 10 ? mix(base, low, 0.5) : low; q.fillRect(x, y, 1, 1); } if (hash(x + x0, y) < 0.05) { q.fillStyle = 'rgba(255,255,255,.12)'; q.fillRect(x, y, 1, 1); } }
      const t = c.name.toUpperCase(), s = Math.min(6, Math.floor((FIELD_H - 24) / (t.length * 6 - 1))), len = (t.length * 6 - 1) * s, [l, lg] = canvas(len + 6, 7 * 8 + 6);
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [2, 2], [3, 3]]) letters(lg, t, 2 + dx, 2 + dy, s, mix(c.main, INK, 0.65), 8); letters(lg, t, 2, 2, s, ink, 8);
      q.save(); q.translate(z.width / 2, z.height / 2); q.rotate(turn ? Math.PI / 2 : -Math.PI / 2); q.drawImage(l, -Math.floor(l.width / 2), -Math.floor(l.height / 2)); q.restore(); g.drawImage(z, x0, oy);
    };
    ez(OX, false); ez(OX + 110 * XS, true);
    const L = P.line, box = (x: number, y: number, ww: number, hh: number) => { g.fillStyle = L; g.fillRect(x, y, ww, hh); };
    box(OX - 5, oy - 5, 120 * XS + 10, 5); box(OX - 5, oy + FIELD_H, 120 * XS + 10, 5); box(OX - 5, oy, 5, FIELD_H); box(OX + 120 * XS, oy, 5, FIELD_H);
    for (let y = 10; y <= 110; y += 5) { g.globalAlpha = y % 10 ? 0.72 : 0.95; const goal = y === 10 || y === 110; box(OX + y * XS - (goal ? 2 : 1), oy, goal ? 4 : 2, FIELD_H); }
    g.globalAlpha = 0.8; for (let y = 11; y < 110; y++) if (y % 5) for (const k of [0.7, 20.6, 32, 52]) box(OX + y * XS, oy + Math.round(k * YS), 1, 5);
    for (let y = 20; y <= 100; y += 10) { const n = String(y <= 60 ? y - 10 : 110 - y), px = OX + y * XS; for (const yy of [6.4, 41.6]) { for (const [dx, dy, c] of [[1, 1, 'rgba(18,24,40,.35)'], [0, 0, L]] as [number, number, string][]) { letters(g, n[0], px - 16 + dx, oy + yy * YS + dy, 2, c, 4); letters(g, n[1], px + 6 + dx, oy + yy * YS + dy, 2, c, 4); } if (y !== 60) { g.fillStyle = L; for (let i = 0; i < 4; i++) g.fillRect(y < 60 ? px - 21 - 3 + i : px + 20 + 3 - i, oy + yy * YS + 14 - i, 1, i * 2 + 1); } } }
    g.globalAlpha = 1;
    // the club's badge on halfway
    const c = this.club, s = 5, cx = OX + 60 * XS, cy = oy + FIELD_H / 2, R = 44; for (let y = -R; y <= R; y++) for (let x = -R * 1.25; x <= R * 1.25; x++) { const d = Math.hypot(x / 1.25, y) / R; if (d > 1) continue; g.fillStyle = d > 0.93 ? L : d > 0.88 ? mix(c.main, INK, 0.4) : mix(P.grass[0], c.main, snow ? 0.5 : 0.62); if (d > 0.88 || BAYER[(y & 3) * 4 + (x & 3)] < 0.92) g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1); }
    const bx = cx - 6.5 * s, by = cy - 6.5 * s, rim = inks(c.main, c.alt)[0] === '#f7f0de' ? mix(c.main, INK, 0.7) : mix(c.main, '#ffffff', 0.55), dark = badge(c.id, rim, rim, s); for (const [dx, dy] of [[-2, 0], [2, 0], [0, 2], [0, -2], [3, 3]]) g.drawImage(dark, bx + dx, by + dy); g.drawImage(badge(c.id, ...inks(c.main, c.alt), s), bx, by);
    // fade the paint into the turf
    for (let i = 0; i < 26000; i++) { const x = (hash(i, 31) * w) | 0, y = (hash(i, 32) * h) | 0; g.fillStyle = `rgba(${snow ? '225,235,238' : '60,120,60'},.28)`; g.fillRect(x, y, 1, 1); }
  }
  /** boots and bodies wear the grass away: `a` is about 0.01 for a step and 0.16 for a pile-up */
  churn(x: number, y: number, a: number) {
    const cx = wx(x) / 2, cy = (y * YS + 20) / 2, step = a < 0.04, R = step ? 1.9 : 3.5 + a * 34, amp = step ? a * 5 : 0.2 + a * 1.5, x0 = Math.max(0, Math.floor(cx - R * 1.5)), x1 = Math.min(this.ww - 1, Math.ceil(cx + R * 1.5)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(this.wh - 1, Math.ceil(cy + R));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot((i - cx) / 1.45, j - cy) / R; if (d < 1) { const k = j * this.ww + i; this.wear[k] = Math.min(1.25, this.wear[k] + amp * (1 - d * d) * (0.35 + soft(i / 2.6, j / 1.9) * 1.1)); } }
    this.repaint(x0 * 2, y0 * 2, (x1 - x0 + 1) * 2, (y1 - y0 + 1) * 2);
  }
  private repaint(x0: number, y0: number, w: number, h: number) {
    const W = this.field.width; w = Math.min(w, W - x0); h = Math.min(h, this.field.height - y0); if (w <= 0 || h <= 0) return;
    const im = this.fg.createImageData(w, h), D = im.data, S = this.clean.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x0 + x, Y = y0 + y, s = (Y * W + X) * 4, d = (y * w + x) * 4, at = (i: number, j: number) => this.wear[Math.min(this.wh - 1, j) * this.ww + Math.min(this.ww - 1, i)];
      const i = Y * W + X, white = this.mask[i] < this.cov * 256, B = white ? this.white.data : S, v = (X & 1 ? (at(X >> 1, Y >> 1) + at((X >> 1) + 1, Y >> 1)) / 2 : at(X >> 1, Y >> 1)) + (BAYER[(Y & 3) * 4 + (X & 3)] - 0.5) * 0.16 + (hash(X, Y) - 0.5) * 0.1;
      let c: [number, number, number] | null = null; const w4 = white ? this.snowWear : this.pw; if (v > 0.98) c = w4[3]; else if (v > 0.62) c = w4[2]; else if (v > 0.4) c = w4[1]; else if (v > 0.2) c = w4[0];
      if (!c) { D[d] = B[s]; D[d + 1] = B[s + 1]; D[d + 2] = B[s + 2]; } else { const sp = hash(X + 9, Y) > 0.93 ? 16 : hash(X, Y + 5) < 0.06 ? -14 : 0, gl = this.wet > 0.4 && v > 1.02 && ((X + Y * 2) % 7 < 3) ? 46 : 0; D[d] = c[0] + sp + gl * 0.6; D[d + 1] = c[1] + sp + gl * 0.8; D[d + 2] = c[2] + sp * 0.8 + gl; }
      if (this.wet > 0.02 && !white) { const k = 1 - this.wet * 0.2; D[d] *= k * 0.95; D[d + 1] *= k; D[d + 2] = D[d + 2] * k + this.wet * 9; }
      D[d + 3] = 255;
    }
    this.fg.putImageData(im, x0, y0);
  }

  // ------------------------------------------------------------------ sky and town
  private paintTown() {
    const P = this.pal, w = 900, h = 124, [c, g] = canvas(w, h), dark = P.lit;
    for (let y = 0; y < h; y++) { const f = Math.min(3.999, (y / 84) * 4), i = f | 0, t = f - i; for (let x = 0; x < w; x++) { g.fillStyle = P.sky[t > BAYER[(y & 3) * 4 + (x & 3)] ? i + 1 : i]; g.fillRect(x, y, 1, 1); } }
    if (this.hour !== 'day' && this.sky === 'clear') for (let i = 0; i < 90; i++) { g.fillStyle = hash(i, 3) < 0.2 ? '#ffffff' : 'rgba(255,240,220,.55)'; g.fillRect((hash(i, 5) * w) | 0, (hash(i, 6) * 36) | 0, 1, 1); }
    if (this.sky === 'clear') { const mx = 640, my = this.hour === 'dusk' ? 56 : 22, r = this.hour === 'dusk' ? 13 : 9, mc = this.hour === 'night' ? '#f4efd8' : '#ffe9a0'; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r && !(this.hour === 'night' && Math.hypot(x - 4, y + 3) < r - 1)) { g.fillStyle = mc; g.fillRect(mx + x, my + y, 1, 1); } }
    // hills, two ranges
    for (let x = 0; x < w; x++) { const q = (x / w) * Math.PI * 2, a = 66 + Math.sin(q * 2) * 7 + Math.sin(q * 5 + 1) * 4, b = 76 + Math.sin(q * 3 + 2) * 5 + Math.sin(q * 7) * 2.5; g.fillStyle = P.far; g.fillRect(x, a, 1, h); g.fillStyle = mix(P.far, P.mid, 0.55); g.fillRect(x, b, 1, h); if (hash(x, 4) < 0.4) g.fillRect(x, b - 2 - hash(x, 6) * 3, 1, 4); }
    const win = (x: number, y: number, q: number) => { g.fillStyle = q < dark ? (q < dark * 0.25 ? '#fff2b8' : '#ffc861') : mix(P.near, '#ffffff', 0.12); };
    const house = (x: number, base: number, bw: number, tall: number, col: string, roof: number) => { g.fillStyle = col; g.fillRect(x, base - tall, bw, h); g.fillStyle = mix(col, '#ffffff', 0.1); g.fillRect(x, base - tall, 1, h); g.fillStyle = mix(col, INK, 0.3); if (roof === 0) for (let k = 0; k < 8; k++) g.fillRect(x - 1 + k, base - tall - k, bw + 2 - k * 2, 1); else if (roof === 1) { g.fillRect(x - 1, base - tall - 2, bw + 2, 3); g.fillRect(x + 3, base - tall - 6, 3, 5); } else { g.fillRect(x, base - tall - 3, bw, 3); } for (let yy = base - tall + 4; yy < base; yy += 6) for (let xx = x + 3; xx < x + bw - 3; xx += 5) { win(xx, yy, hash(xx, yy)); g.fillRect(xx, yy, 2, 3); } };
    for (let i = 0; i < 30; i++) house(i * 30 + ((hash(i, 11) * 9) | 0), 90, 18 + ((hash(i, 12) * 10) | 0), 9 + ((hash(i, 13) * 12) | 0), P.mid, (hash(i, 14) * 3) | 0);
    // landmarks: water tower with the club's letters, church, mill
    const N = P.near, N2 = mix(N, '#ffffff', 0.12); g.fillStyle = N; for (const k of [0, 13, 27]) g.fillRect(236 + k, 48, 2, 60); g.fillRect(236, 62, 29, 1); g.fillRect(236, 76, 29, 1); for (let i = 0; i < 5; i++) g.fillRect(238 + i * 3, 16 - i + 4, 26 - i * 6 + 0, 1); g.fillRect(231, 21, 39, 22); g.fillRect(234, 43, 33, 4); g.fillStyle = N2; g.fillRect(231, 21, 39, 2); g.fillRect(231, 21, 2, 22); letters(g, this.club.abbr, 242, 29, 1, '#ffe2a6');
    g.fillStyle = N; g.fillRect(500, 50, 18, 60); g.fillRect(516, 64, 34, 50); for (let k = 0; k < 22; k++) g.fillRect(500 + (k * 9 / 22 | 0), 50 - k, 18 - ((k * 9 / 22) | 0) * 2, 1); g.fillRect(508, 20, 2, 8); g.fillRect(506, 23, 6, 1); for (let k = 0; k < 8; k++) g.fillRect(516, 64 - k, 34 - k * 2, 1); g.fillStyle = '#ffc861'; g.fillRect(507, 56, 4, 6); for (let k = 0; k < 4; k++) g.fillRect(523 + k * 7, 72, 2, 6);
    g.fillStyle = N; g.fillRect(730, 24, 9, 80); g.fillRect(728, 24, 13, 3); g.fillRect(744, 34, 7, 70); g.fillRect(700, 66, 72, 50); for (let k = 0; k < 6; k++) for (let j = 0; j < 7; j++) g.fillRect(700 + k * 12 + j, 66 - j, 12 - j, 1);
    g.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 16; i++) { const r = 2 + i * 0.35; g.fillRect((735 + i * 3.4 - r) | 0, (20 - i * 0.9 - r / 2) | 0, r * 2, r); }
    for (let i = 0; i < 26; i++) house(i * 35 + 4, 104, 20 + ((hash(i, 21) * 11) | 0), 8 + ((hash(i, 22) * 11) | 0), N, (hash(i, 24) * 3) | 0);
    // trees along the road
    for (let i = 0; i < 60; i++) { const x = (hash(i, 41) * w) | 0, r = 3 + hash(i, 42) * 3; g.fillStyle = mix(N, this.sky === 'snow' ? '#ffffff' : '#2c5a3c', this.sky === 'snow' ? 0.35 : 0.35); for (let y = -r; y <= r; y++) { const q = Math.sqrt(r * r - y * y); g.fillRect((x - q) | 0, (98 + y) | 0, (q * 2) | 0, 1); } }
    return c;
  }
  private paintClouds() {
    const [c, g] = canvas(900, 60), P = this.pal; if (this.sky === 'fog') return c; const lit = mix(P.sky[this.sky === 'clear' ? 4 : 3], '#ffffff', this.hour === 'day' ? 0.7 : 0.1), low = P.sky[this.sky === 'clear' ? 2 : 1], n = this.sky === 'clear' ? 8 : 20;
    for (let i = 0; i < n; i++) { const x = hash(i, 61) * 860, y = 8 + hash(i, 62) * 30, L = 22 + hash(i, 63) * 42; for (let k = 0; k < 7; k++) { const u = k / 6, r = 2.5 + Math.sin(u * Math.PI) * (4 + hash(i, k) * 4), cx = x + u * L; for (let yy = -r; yy <= r * 0.5; yy++) { const q = Math.sqrt(r * r - yy * yy) * 1.5; g.fillStyle = yy < -r * 0.3 ? lit : mix(lit, low, 0.45); g.fillRect((cx - q) | 0, (y + yy) | 0, (q * 2) | 0, 1); } } }
    return c;
  }

  // ------------------------------------------------------------------ stands
  private fan(g: CanvasRenderingContext2D, x: number, y: number, s: number, frame: number, dim: number) {
    const A = this.club, h = (k: number) => hash(s * 17 + 3, k * 29), pick = h(1), top = pick < 0.42 ? A.main : pick < 0.62 ? A.alt : pick < 0.7 ? A.home.jersey : pick < 0.78 ? this.away.main : ['#efe7d6', '#53618a', '#7a4a3c', '#3d3a4c', '#8c8f9c'][(h(2) * 5) | 0], sk = SKIN[(h(3) * 5) | 0], d = (c: string) => (dim ? mix(c, '#151230', dim) : c), T = ramp(top);
    const up = frame === 0 ? 0 : h(4 + frame) < (frame === 1 ? 0.35 : 0.85) ? 1 : 0, Y = y - up * 2;
    g.fillStyle = d(T[1]); g.fillRect(x, Y + 5, 6, 6); g.fillStyle = d(T[2]); g.fillRect(x + 4, Y + 6, 2, 5); g.fillStyle = d(T[0]); g.fillRect(x, Y + 5, 3, 1);
    g.fillStyle = d(sk[0]); g.fillRect(x + 1, Y + 1, 4, 4); g.fillStyle = d(sk[1]); g.fillRect(x + 4, Y + 2, 1, 3); g.fillStyle = d('#2a1c1c'); g.fillRect(x + 2, Y + 2, 1, 1);
    const hat = h(8); if (hat < 0.34) { g.fillStyle = d(A.main); g.fillRect(x + 1, Y - 1, 4, 2); g.fillStyle = d(A.alt); g.fillRect(x + 1, Y, 4, 1); if (hat < 0.1) g.fillRect(x + 2, Y - 2, 2, 1); } else if (hat < 0.5) { g.fillStyle = d(A.alt); g.fillRect(x + 1, Y, 5, 1); g.fillRect(x + 1, Y - 1, 3, 1); } else { g.fillStyle = d(['#2a1c18', '#5a3822', '#a8783f', '#8d8a88', '#1a1418'][(h(9) * 5) | 0]); g.fillRect(x + 1, Y, 4, 1 + (hat > 0.8 ? 1 : 0)); if (hat > 0.85) g.fillRect(x, Y + 1, 1, 4); }
    if (up) { g.fillStyle = d(sk[0]); g.fillRect(x - 1, Y - 1, 1, 4); g.fillRect(x + 6, Y - 1, 1, 4); g.fillStyle = d(T[1]); g.fillRect(x - 1, Y + 3, 1, 3); g.fillRect(x + 6, Y + 3, 1, 3); if (h(11) < 0.14) { g.fillStyle = d(A.main); g.fillRect(x - 3, Y - 6, 13, 5); g.fillStyle = d(A.alt); g.fillRect(x - 3, Y - 4, 13, 1); } } else if (h(12) < 0.1) { g.fillStyle = d(A.alt); g.fillRect(x, Y + 5, 6, 2); }
  }
  private paintStands(frame: number) {
    const [c, g] = canvas(WORLD_W, TOP), A = this.club, L = this.level, w = WORLD_W, wall = TOP - 28, steel = '#3a3550', steelL = '#5c5678', B = this.board, mid = B.x + B.w / 2, R = (x: number, y: number, ww: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(h)); };
    const rows = (x0: number, x1: number, y0: number, n: number, full: number, seed: number, dim: number) => {
      for (let r = 0; r < n; r++) { const y = y0 + r * 9, dk = dim + (n - r) * 0.025; R(x0, y + 7, x1 - x0, 9, mix('#6b6484', '#17122a', dk)); R(x0, y + 7, x1 - x0, 1, mix('#9c95b4', '#17122a', dk)); for (let x = x0 + 3; x < x1 - 7; x += 8) { const a = ((x - x0) % 132) > 120; if (a) { R(x, y + 7, 8, 9, mix('#8b84a4', '#17122a', dk)); R(x, y + 11, 8, 1, mix('#4d4766', '#17122a', dk)); continue; } if (hash(x, seed + r) < full) this.fan(g, x + ((hash(x, seed + r + 50) * 2) | 0), y - 3, x * 7 + r * 131 + seed, frame, dk); } }
    };
    const flag = (x: number, y: number, col: string, k: number) => { R(x, y, 1, 16, '#cfc9dc'); const o = (frame + k) % 3; for (let i = 0; i < 11; i++) R(x + 1 + i, y + 1 + (((i + o * 2) >> 2) & 1), 1, 6, i < 3 ? A.alt : col); };
    const x0 = 34, x1 = w - 34, full = 0.62 + L * 0.075;
    if (L === 0) {
      // a grass bank, a few planks, people on blankets
      for (let x = 0; x < w; x++) { const y = wall - 26 - Math.sin(x / 70) * 5 - Math.sin(x / 23) * 1.5; R(x, y, 1, 80, this.pal.grass[1]); R(x, y, 1, 2, mix(this.pal.grass[0], '#ffffff', 0.12)); if (hash(x, 3) < 0.2) R(x, y + 5 + hash(x, 5) * 20, 1, 2, mix(this.pal.grass[1], INK, 0.2)); }
      for (let i = 0; i < 90; i++) this.fan(g, 30 + ((hash(i, 71) * (w - 70)) | 0), wall - 22 + ((i * 14) / 90 | 0), i * 31, frame, 0);
      for (const bx of [190, 420, 880, 1130]) { rows(bx, bx + 150, wall - 33, 3, 0.8, bx, 0.06); R(bx, wall - 26, 1, 27, steelL); R(bx + 149, wall - 26, 1, 27, steelL); }
    } else {
      const deck = L >= 2 ? 4 : 5, yLow = wall - deck * 9 - 6;
      if (L >= 2) {
        const n = L >= 3 ? 5 : 4, yUp = yLow - 14 - n * 9, a = L >= 4 ? x0 : 120, z = L >= 4 ? x1 : w - 120; R(a, yUp - 2, z - a, wall - yUp, mix(steel, INK, 0.25)); rows(a, z, yUp, n, full, 400, L >= 3 ? 0.3 : 0.12);
        // the front of the upper deck: a painted band with bunting
        const yb = yUp + n * 9 + 6; R(a, yb, z - a, 8, A.main); R(a, yb, z - a, 1, mix(A.main, '#ffffff', 0.35)); R(a, yb + 7, z - a, 2, mix(A.main, INK, 0.5)); for (let x = a + 4; x < z - 10; x += 14) for (let k = 0; k < 4; k++) R(x + k, yb + 2 + k, 8 - k * 2, 1, A.alt); for (let x = a; x < z; x += 66) R(x, yb + 9, 3, 40, steelL);
        if (L >= 3) { for (let x = a + 10; x < z; x += 88) { R(x, yUp - 24, 2, 70, steelL); R(x + 2, yUp - 24, 1, 70, steel); } R(a - 8, yUp - 32, z - a + 16, 8, '#4a4466'); R(a - 8, yUp - 32, z - a + 16, 1, '#8d86a8'); R(a - 8, yUp - 24, z - a + 16, 2, '#241f38'); for (let x = a - 6; x < z + 6; x += 6) R(x, yUp - 31, 1, 7, '#3b3654'); for (let x = a + 30; x < z; x += 44) R(x, yUp - 23, 6, 2, '#fff3c4'); if (L >= 4) for (let i = 0, x = a + 20; x < z; x += 92, i++) flag(x, yUp - 48, i & 1 ? A.main : this.away.main === A.main ? A.alt : A.main, i); }
      }
      rows(x0, x1, yLow, deck, full, 900, L >= 2 ? 0.04 : 0.08); if (L === 1) { R(x0, yLow + 3, x1 - x0, 1, steelL); for (let x = x0; x < x1; x += 40) R(x, yLow - 3, 1, 10, steelL); for (let i = 0; i < 6; i++) flag(110 + i * 250, yLow - 14, A.main, i); }
    }
    // the scoreboard: posts, a painted face, blank panels (render.ts writes the numbers)
    const by = B.y; for (const x of [mid - 44, mid + 40]) { R(x, by + B.h, 4, wall - by - B.h, '#3c2b22'); R(x, by + B.h, 1, wall - by - B.h, '#6b4e3c'); } R(B.x - 4, by - 4, B.w + 8, B.h + 8, '#241a18'); R(B.x - 3, by - 3, B.w + 6, B.h + 6, '#7a573e'); R(B.x, by, B.w, B.h, '#17352f'); R(B.x, by, B.w, 1, '#2b5a4d'); if (L >= 2) { R(B.x - 4, by - 12, B.w + 8, 8, A.main); R(B.x - 4, by - 12, B.w + 8, 1, mix(A.main, '#ffffff', 0.4)); const t = A.town.toUpperCase().replace(/[^A-Z ]/g, ''); letters(g, t, mid - (t.length * 6 - 1) / 2, by - 11, 1, '#f7f0de'); }
    // the wall: painted boards for town businesses
    R(0, wall, w, 14, '#241d34'); R(0, wall, w, 1, '#5c5278'); const T = ['BAIT AND TACKLE', 'NANS PIES', 'HOLLIS LUMBER', 'EGGS 24 HRS', 'TRACTOR PARTS', 'THE ODEON', 'WELL WATER', 'GOOD BOOTS', 'CREEK RADIO'], C = [['#c8463c', '#fff0d8'], ['#2f6f8f', '#fff0d8'], ['#d79a2f', '#2a1d14'], ['#3f7f51', '#fff0d8'], ['#6b4a8c', '#ffe08a'], ['#e9dfc8', '#7a2430'], [A.main, '#f7f0de']];
    for (let i = 0, x = 16; x < w - 90; i++) { const t = T[i % T.length], k = C[(i * 3) % C.length], bw = t.length * 6 + 12; R(x, wall + 2, bw, 11, k[0]); R(x, wall + 2, bw, 1, mix(k[0], '#ffffff', 0.35)); R(x, wall + 12, bw, 1, mix(k[0], INK, 0.4)); letters(g, t, x + 6, wall + 4, 1, k[1]); x += bw + 7; }
    R(0, wall + 14, w, 1, INK);
    // touchline: benches, kit, and everyone who is not playing
    const gy = TOP - 8, teams: [Club, 'home' | 'away', number][] = [[A, 'home', wx(34)], [this.away, 'away', wx(66)]];
    for (const [cl, side, bx] of teams) { const kit = cl[side]; R(bx, gy - 9, 190, 3, '#a8763f'); R(bx, gy - 9, 190, 1, '#d6a566'); R(bx, gy - 6, 190, 1, '#5b3a20'); for (let x = bx + 6; x < bx + 190; x += 44) R(x, gy - 6, 3, 7, '#5b3a20'); for (let i = 0; i < 9; i++) { const s = sprite(kit, { tone: (i * 7 + (side === 'home' ? 1 : 3)) % 5, num: 10 + ((i * 17) % 80), build: buildOf(i % 3 ? 'WR' : 'OL') }, frame === 2 && i % 2 ? 'up0' : i % 4 === 0 ? 'hips' : (i + frame) % 3 ? 'stand0' : 'stand1', i % 5 === 3 ? -1 : 1, 0); g.drawImage(s, Math.round(bx + 6 + i * 21 - MIDX + hash(i, 5) * 6), gy - FOOT + 1); } g.drawImage(sprite(kit, { tone: side === 'home' ? 1 : 3, num: 1, build: 'mid', kind: 1 }, frame === 2 ? 'up1' : frame ? 'point' : 'hips', side === 'home' ? 1 : -1), Math.round(side === 'home' ? bx + 200 : bx - 34), gy - FOOT + 3); R(bx + 202, gy - 12, 12, 13, '#f08a2e'); R(bx + 202, gy - 12, 12, 2, '#ffffff'); R(bx + 206, gy - 3, 3, 2, '#7a3f12'); }
    return c;
  }
  /** the near touchline: a rail and the backs of the front row */
  private paintFront() {
    const h = 34, [c, g] = canvas(WORLD_W, h), A = this.club, R = (x: number, y: number, w: number, hh: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, hh); }; R(0, 5, WORLD_W, 2, '#d8d2e2'); R(0, 7, WORLD_W, 1, '#3a3350'); for (let x = 10; x < WORLD_W; x += 34) R(x, 5, 2, 30, '#8d86a8');
    R(0, 18, WORLD_W, 20, '#1b1630');
    for (let x = 4; x < WORLD_W - 12; x += 13) { const k = hash(x, 91), y = 9 + ((hash(x, 92) * 5) | 0); if (k < 0.1) continue; const col = k < 0.45 ? A.main : k < 0.65 ? A.alt : ['#4a4468', '#6a3f38', '#33506a'][(hash(x, 93) * 3) | 0], hair = hash(x, 94) < 0.4 ? A.main : ['#2a1c18', '#5a3822', '#a8783f', '#1a1418'][(hash(x, 95) * 4) | 0]; R(x - 1, y - 1, 10, 9, INK); R(x, y, 8, 7, mix(hair, '#17122a', 0.2)); R(x, y, 8, 2, mix(hair, '#ffffff', 0.18)); R(x - 3, y + 7, 14, 1, INK); R(x - 3, y + 8, 14, 20, mix(col, '#17122a', 0.3)); R(x - 3, y + 8, 14, 1, mix(col, '#ffffff', 0.2)); }
    return c;
  }
  /** evening falls in at the edges of the picture; drawn over everything, screen-sized by the renderer */
  private paintShade() {
    const [c, g] = canvas(128, 96), k = 0.16; for (let y = 0; y < 96; y++) for (let x = 0; x < 128; x++) { const d = Math.hypot((x - 64) / 74, (y - 50) / 58), a = Math.max(0, d - 0.45) * k * 3.4; g.fillStyle = `rgba(14,12,44,${Math.min(0.6, a).toFixed(3)})`; g.fillRect(x, y, 1, 1); } return c;
  }
}
