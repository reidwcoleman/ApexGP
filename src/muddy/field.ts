// Muddy Sunday: the ground. The pitch is painted once and then churned by the match; behind it a bank of
// bleachers, the home crowd, and the town on the skyline under Friday-night floodlights.
import type { Club } from './data.ts';
import type { Sky } from './match.ts';
import { canvas, mix } from './sprites.ts';

/** pixels per yard along and across, where the pitch starts in the world, and the size of the world */
export const XS = 9, YS = 4.6, OX = 90, TOP = 74, FIELD_H = Math.round(53.3 * YS), WORLD_W = 120 * XS + OX * 2, WORLD_H = TOP + FIELD_H + 24;
export const wx = (x: number) => OX + x * XS, wy = (y: number) => TOP + y * YS;

// 3×5 and 5×7 letters for paint on grass
const GLYPH: Record<string, string> = { A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01111100001000010000100001000001111', D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', G: '01111100001000010011100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110', J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', M: '10001110111010110101100011000110001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110', V: '10001100011000110001010100101000100', W: '10001100011000110101101011101110001', X: '10001010100010000100001000101010001', Y: '10001010100010000100001000010000100', Z: '11111000010001000100010001000011111', 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100110010001000011111', 3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110' };
function letters(g: CanvasRenderingContext2D, t: string, x: number, y: number, s: number, col: string, rot = false, sy = s) {
  g.fillStyle = col;
  [...t].forEach((ch, i) => { const m = GLYPH[ch]; if (!m) return; for (let k = 0; k < 35; k++) if (m[k] === '1') { const a = k % 5, b = (k / 5) | 0; if (rot) g.fillRect(x + b * s, y - (i * 6 + a + 1) * sy, s, sy); else g.fillRect(x + (i * 6 + a) * s, y + b * sy, s, sy); } });
}
const hash = (x: number, y: number) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

export const SKIES: Record<Sky, { top: string; mid: string; low: string; grass: [string, string]; line: string; far: string; near: string }> = {
  clear: { top: '#2a2357', mid: '#8a3f73', low: '#f59a5b', grass: ['#4f9a4a', '#458c46'], line: '#eef3df', far: '#5a3568', near: '#33224a' },
  rain: { top: '#1c2740', mid: '#33466a', low: '#6d86a0', grass: ['#3f7f51', '#37734b'], line: '#d5e2d8', far: '#35486a', near: '#1f2b47' },
  snow: { top: '#38507d', mid: '#7d9cc4', low: '#dfe9f2', grass: ['#c9d8dc', '#bccdd4'], line: '#4d7fa8', far: '#7f97ba', near: '#4b6289' },
  fog: { top: '#3f4f5c', mid: '#71838a', low: '#b7c0b8', grass: ['#5e8f5c', '#558455'], line: '#e6ebdd', far: '#8d9c9e', near: '#62747a' },
};

export class Ground {
  field: HTMLCanvasElement; private fg: CanvasRenderingContext2D;
  town: HTMLCanvasElement; stands: HTMLCanvasElement[];
  constructor(public club: Club, public away: Club, public sky: Sky) {
    [this.field, this.fg] = canvas(WORLD_W, WORLD_H - TOP + 8);
    this.paintField(); this.town = this.paintTown(); this.stands = [0, 1, 2].map((i) => this.paintStands(i));
  }
  private paintField() {
    const g = this.fg, S = SKIES[this.sky], w = this.field.width, h = this.field.height, oy = 8;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const band = Math.floor((x - OX) / (XS * 5)) & 1, r = hash(x, y);
      if (r < 0.12) continue; void band;
    }
    for (let b = -2; b < 26; b++) { g.fillStyle = S.grass[b & 1]; g.fillRect(OX + b * XS * 5, 0, XS * 5, h); }
    g.fillStyle = S.grass[0]; g.fillRect(0, 0, OX, h); g.fillStyle = S.grass[1]; g.fillRect(OX + 120 * XS, 0, OX, h);
    // blades and wear
    for (let i = 0; i < 9000; i++) { const x = (hash(i, 1) * w) | 0, y = (hash(i, 2) * h) | 0, v = hash(i, 3); g.fillStyle = v < 0.5 ? 'rgba(20,45,45,.16)' : 'rgba(255,255,190,.13)'; g.fillRect(x, y, v < 0.25 ? 2 : 1, 1); }
    // end zones: each club's colours, hatched, name down the side
    const ez = (x0: number, c: Club, flip: boolean) => {
      g.fillStyle = mix(c.main, S.grass[0], this.sky === 'snow' ? 0.45 : 0.16); g.fillRect(x0, oy, 10 * XS, FIELD_H);
      g.fillStyle = mix(c.main, '#160f26', 0.25); for (let y = 0; y < FIELD_H; y++) for (let x = 0; x < 10 * XS; x++) if ((x + y) % 14 < 2) g.fillRect(x0 + x, oy + y, 1, 1);
      const t = c.name.toUpperCase(), s = t.length > 9 ? 3 : 4, len = (t.length * 6 - 1) * s, bx = x0 + 45 - (7 * 5) / 2;
      const draw = (dx: number, dy: number, col: string) => { if (!flip) letters(g, t, bx + dx, oy + FIELD_H / 2 + len / 2 + dy, 5, col, true, s); else { g.save(); g.translate(x0 + 45, oy + FIELD_H / 2); g.rotate(Math.PI); letters(g, t, -17.5 + -dx, len / 2 - dy, 5, col, true, s); g.restore(); } };
      draw(2, 2, 'rgba(18,10,34,.45)'); draw(0, 0, c.alt === '#2b2730' || c.alt === '#22335c' || c.alt === '#5a2f22' || c.alt === '#26231f' ? '#f7f0de' : c.alt);
    };
    ez(OX, this.club, false); ez(OX + 110 * XS, this.club, true);
    // chalk
    const L = S.line; g.fillStyle = L;
    g.fillRect(OX - 3, oy - 3, 120 * XS + 6, 3); g.fillRect(OX - 3, oy + FIELD_H, 120 * XS + 6, 3); g.fillRect(OX - 3, oy, 3, FIELD_H); g.fillRect(OX + 120 * XS, oy, 3, FIELD_H);
    for (let y = 10; y <= 110; y += 5) { g.fillStyle = L; g.globalAlpha = y % 10 ? 0.6 : 0.85; g.fillRect(OX + y * XS - (y === 10 || y === 110 ? 1 : 0), oy, y === 10 || y === 110 ? 3 : 1, FIELD_H); }
    g.globalAlpha = 0.7;
    for (let y = 11; y < 110; y++) for (const k of [1, 20.6, 32.7, 52]) g.fillRect(OX + y * XS, oy + Math.round(k * YS), 1, 4);
    for (let y = 20; y <= 100; y += 10) { const n = String(y <= 60 ? y - 10 : 110 - y), px = OX + y * XS; for (const yy of [6.5, 42]) { letters(g, n[0], px - 13, oy + yy * YS, 2, L, false, 3); letters(g, n[1], px + 4, oy + yy * YS, 2, L, false, 3); } }
    g.globalAlpha = 1;
    // the middle: a ring and the club's letter
    const cx = OX + 60 * XS, cy = oy + FIELD_H / 2; g.fillStyle = mix(this.club.main, S.grass[0], 0.15);
    for (let y = -26; y <= 26; y++) { const hw = Math.round(Math.sqrt(26 * 26 - y * y) * 1.35); g.fillRect(cx - hw, cy + y, hw * 2, 1); }
    letters(g, this.club.name[0], cx - 14, cy - 20, 6, 'rgba(18,10,34,.4)', false, 6); letters(g, this.club.name[0], cx - 16, cy - 22, 6, '#f7f0de', false, 6);
    // worn earth from other Sundays
    for (let i = 0; i < 40; i++) this.churn(12 + hash(i, 9) * 96, 21 + hash(i, 8) * 12, 0.02);
  }
  /** boots and bodies tear the grass up */
  churn(x: number, y: number, a: number) {
    if (a < 0.04 && Math.random() < 0.45) return;
    const g = this.fg, n = Math.min(60, 2 + a * 230), rad = 3 + Math.sqrt(a) * 22, snow = this.sky === 'snow';
    for (let i = 0; i < n; i++) {
      const an = Math.random() * 6.283, r = Math.random() * rad, px = (wx(x) + Math.cos(an) * r) | 0, py = (wy(y) - TOP + 8 + Math.sin(an) * r * 0.5) | 0, v = Math.random();
      g.fillStyle = v < 0.45 ? '#5d4029' : v < 0.8 ? '#6f4e32' : v < 0.93 ? '#4a3223' : snow ? '#8a7a72' : '#86643f'; g.fillRect(px, py, v < 0.3 ? 2 : 1, 1);
    }
  }
  private paintTown() {
    const S = SKIES[this.sky], w = 760, h = TOP, [c, g] = canvas(w, h), stops = [S.top, mix(S.top, S.mid, 0.5), S.mid, mix(S.mid, S.low, 0.5), S.low];
    // dithered evening
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x += 2) { const f = Math.min(3.99, (y / 52) * 4), i = f | 0, t = f - i, th = ((x >> 1) & 1) === (y & 1) ? 0.3 : 0.7; g.fillStyle = stops[t > th ? i + 1 : i]; g.fillRect(x, y, 2, 1); }
    if (this.sky === 'clear') for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,240,210,.8)'; g.fillRect((hash(i, 5) * w) | 0, (hash(i, 6) * 18) | 0, 1, 1); }
    const house = (x: number, y: number, bw: number, col: string, tall: number, roof: boolean) => {
      g.fillStyle = col; g.fillRect(x, y - tall, bw, tall + 40); if (roof) for (let k = 0; k < bw / 2; k++) g.fillRect(x + k - 1, y - tall - Math.min(k, 7), bw - k * 2 + 2, 1);
      for (let yy = y - tall + 3; yy < y; yy += 5) for (let xx = x + 2; xx < x + bw - 2; xx += 4) if (hash(xx, yy) < 0.5) { g.fillStyle = this.sky === 'snow' ? '#ffe9a8' : '#ffc861'; g.fillRect(xx, yy, 2, 2); }
      g.fillStyle = col;
    };
    for (let i = 0; i < 26; i++) house(i * 30 + ((hash(i, 11) * 10) | 0), 52, 16 + ((hash(i, 12) * 14) | 0), S.far, 8 + ((hash(i, 13) * 14) | 0), hash(i, 14) < 0.5);
    // the water tower, the steeple and the mill chimney
    g.fillStyle = S.near; g.fillRect(212, 14, 26, 13); g.fillRect(215, 11, 20, 3); g.fillRect(221, 8, 8, 3); for (const k of [214, 224, 234]) g.fillRect(k, 27, 2, 30); g.fillRect(212, 36, 26, 1);
    letters(g, this.club.abbr, 216, 17, 1, '#ffe2a6');
    g.fillStyle = S.near; g.fillRect(470, 24, 14, 34); for (let k = 0; k < 14; k++) g.fillRect(470 + (k >> 1), 24 - k, 14 - (k >> 1) * 2, 1); g.fillRect(476, 5, 2, 6); g.fillRect(474, 7, 6, 1);
    g.fillRect(620, 10, 8, 50); g.fillRect(619, 10, 10, 2);
    for (let i = 0; i < 24; i++) house(i * 33 + 4, 60, 18 + ((hash(i, 21) * 12) | 0), S.near, 6 + ((hash(i, 22) * 10) | 0), true);
    return c;
  }
  private paintStands(frame: number) {
    const [c, g] = canvas(WORLD_W, TOP + 2), S = SKIES[this.sky], y0 = 30, w = WORLD_W;
    const A = this.club, cols = [A.main, A.main, A.alt, A.home.jersey, '#f3ead8', '#3c3550', this.away.main];
    const skin = ['#f0c39a', '#dba577', '#b27a4e', '#8a5735', '#5d3a26'];
    for (let r = 0; r < 5; r++) {
      const y = y0 + r * 7; g.fillStyle = r & 1 ? '#3a3350' : '#443c5c'; g.fillRect(24, y + 4, w - 48, 7); g.fillStyle = '#6c6488'; g.fillRect(24, y + 9, w - 48, 1);
      for (let x = 28; x < w - 32; x += 7) {
        const k = hash(x, r * 31); if (k < 0.13 || (x % 210) < 10) continue;
        const up = frame === 0 ? 0 : hash(x + frame * 3, r) < (frame === 1 ? 0.3 : 0.75) ? 2 : 0, px = x + ((k * 3) | 0), py = y - up, col = cols[(hash(x, r + 7) * cols.length) | 0];
        g.fillStyle = '#1a1420'; g.fillRect(px - 1, py - 1, 6, 9); g.fillStyle = col; g.fillRect(px, py + 4, 4, 5); g.fillStyle = skin[(hash(x, r + 3) * 5) | 0]; g.fillRect(px, py, 4, 4);
        g.fillStyle = hash(x, r + 5) < 0.45 ? col : hash(x, r + 6) < 0.5 ? '#2a1d1a' : '#7a5230'; g.fillRect(px, py - 1, 4, 2);
        if (up && frame === 2) { g.fillStyle = skin[(hash(x, r + 3) * 5) | 0]; g.fillRect(px - 1, py - 1, 1, 4); g.fillRect(px + 4, py - 1, 1, 4); }
      }
    }
    // the wall with painted boards
    g.fillStyle = '#241d34'; g.fillRect(0, TOP - 9, w, 11); const boards = ['BAIT AND TACKLE', 'NANS PIES', 'LUMBER', 'EGGS 24 HRS', 'TRACTOR PARTS', 'THE ODEON', 'WELL WATER', 'BOOTS']; const bc = ['#c8463c', '#2f6f8f', '#d79a2f', '#3f7f51', '#6b4a8c'];
    for (let i = 0, x = 14; x < w - 100; i++) { const t = boards[i % boards.length], bw = t.length * 6 + 10; g.fillStyle = bc[i % bc.length]; g.fillRect(x, TOP - 8, bw, 9); letters(g, t, x + 5, TOP - 7, 1, '#f7f0de'); x += bw + 16; }
    void S; return c;
  }
}
