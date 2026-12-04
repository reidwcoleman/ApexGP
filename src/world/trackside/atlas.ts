import * as THREE from 'three';
import { drawBrand, drawTitle, drawWordmark, printWear, type Brand } from '../brands.ts';
import { roster } from '../partners.ts';
import { CREATIVES, drawCreative } from '../adCreative.ts';
import { EVENT } from '../event.ts';
import { TEAMS } from '../../race/Teams.ts';
import { Rng } from './noise.ts';
import { drawPhoto, multiplyPhoto, trackPhoto } from './photos.ts';

/**
 * Canvas atlases for everything printed trackside.
 *
 *  - `PrintAtlas` 2048² in 512×128 cells (4:1): sponsor boards (fictional brands),
 *    conveyor-belt tyre-wall covers, tyre tops/sides, concrete, chevrons,
 *    distance boards, signs, timing screen, gantry banner, team plates.
 *  - `DecalAtlas` 1024² with transparent background: grid numbers, "PIT", "80",
 *    chequer, white, launch-streak.
 *
 * Both are drawn once with a fallback font and redrawn when Titillium Web has loaded.
 */

export interface UVRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const FONT = '"Titillium Web", "Arial Narrow", Arial, sans-serif';

/**
 * The boards: 'ad0'…'ad19' are the circuit's 20 partners (partners.ts order, title partner first,
 * then the series partners, then the local ones), each in its own colour block; 'ad20' is the
 * series' own board.
 */
export const AD_COUNT = 21;
const SERIES_BOARD: [string, string, string, number, string] = ['APEX GP', '#e10600', '#ffffff', 5, '#15151e'];
/** the cell of a partner's board by key ('title', 'timing', 'tyres', a local key…) */
export const adName = (key: string) => 'ad' + roster().index(key);
/**
 * A board for the paddock-wide runs (barriers, wall paint), drawn by contract weight from a hash
 * u in [0, 1): the title partner holds the most runs, the big series contracts the next most
 * (docs/F1_ADVERTISING.md §2, §5); 1 in 12 is the series' own board.
 */
export const adMixed = (u: number) => {
  const mix = roster().mix;
  if (u > 11 / 12) return 'ad20';
  const f = ((u * 12) / 11) * mix.length;
  const i = Math.min(mix.length - 1, Math.floor(f));
  // (and which of the brand's creatives this contract runs: the logo board, the campaign or the
  // programme — docs/F1_ADVERTISING.md §6)
  return adCreative(mix[i], Math.floor((f - i) * CREATIVES * 7.31));
};
/** the cell of creative v of brand i (0: its logo board) */
export const adCreative = (i: number, v: number) => {
  const k = ((v % CREATIVES) + CREATIVES) % CREATIVES;
  return k === 0 || i >= AD_COUNT - 1 ? 'ad' + i : `ad${i}c${k}`;
};

export const BELTS = ['belt_red', 'belt_blue', 'belt_white', 'belt_yellow', 'belt_black', 'belt_redwhite'] as const;

export class PrintAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private readonly names = new Map<string, number>();
  private readonly cw = 512;
  private readonly ch = 128;
  private readonly cols = 4;
  private readonly size = 2048;
  /** (twice as tall as wide: every partner's three creatives) */
  private readonly sizeH = 4096;

  constructor(aniso: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.sizeH;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = aniso;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.register();
    this.draw();
  }

  private register() {
    const list: string[] = [];
    for (let i = 0; i < AD_COUNT; i++) list.push('ad' + i);
    for (let i = 0; i < AD_COUNT - 1; i++) for (let k = 1; k < CREATIVES; k++) list.push(`ad${i}c${k}`);
    list.push(...BELTS, 'belt_logo0', 'belt_logo1', 'belt_logo2');
    list.push('tyre_top', 'tyre_side', 'tecpro', 'concrete', 'concrete_paint', 'chevron', 'boards', 'signs', 'screen', 'gantry', 'monitor', 'glass', 'pitwall', 'signs2', 'posts0', 'posts1', 'posts2', 'wall_stripes', 'wall_champions');
    TEAMS.forEach((t) => list.push('team_' + t.id));
    list.forEach((n, i) => this.names.set(n, i));
    if (list.length > (this.size / this.cw) * (this.sizeH / this.ch)) throw new Error('atlas overflow');
  }

  /** UV rectangle of a whole cell (inset to avoid bleeding). */
  cell(name: string): UVRect {
    const i = this.names.get(name);
    if (i === undefined) throw new Error('no atlas cell ' + name);
    const cx = (i % this.cols) * this.cw;
    const cy = Math.floor(i / this.cols) * this.ch;
    const pad = 3;
    return {
      u0: (cx + pad) / this.size,
      u1: (cx + this.cw - pad) / this.size,
      // CanvasTexture has flipY: canvas row 0 is v = 1
      v0: 1 - (cy + this.ch - pad) / this.sizeH,
      v1: 1 - (cy + pad) / this.sizeH,
    };
  }

  /** Sub-rectangle of a cell: fractions (x0..x1, y0..y1) with y measured from the cell bottom. */
  sub(name: string, x0: number, x1: number, y0: number, y1: number): UVRect {
    const c = this.cell(name);
    const du = c.u1 - c.u0, dv = c.v1 - c.v0;
    return { u0: c.u0 + du * x0, u1: c.u0 + du * x1, v0: c.v0 + dv * y0, v1: c.v0 + dv * y1 };
  }

  private origin(name: string): [number, number] {
    const i = this.names.get(name)!;
    return [(i % this.cols) * this.cw, Math.floor(i / this.cols) * this.ch];
  }

  draw() {
    const ctx = this.canvas.getContext('2d')!;
    ctx.fillStyle = '#777';
    ctx.fillRect(0, 0, this.size, this.sizeH);
    const W = this.cw, H = this.ch;
    const R = roster();
    for (let i = 0; i < AD_COUNT; i++) {
      const [x, y] = this.origin('ad' + i);
      // the series' own board keeps its livery; the rest are the circuit's partners in their colour blocks
      if (i === AD_COUNT - 1) drawAd(ctx, x, y, W, H, SERIES_BOARD);
      else drawBrand(ctx, x, y, W, H, R.brands[i % R.brands.length]);
      printWear(ctx, x, y, W, H, 101 + i);
      if (i === AD_COUNT - 1) continue;
      for (let k = 1; k < CREATIVES; k++) {
        const [cx, cy] = this.origin(`ad${i}c${k}`);
        drawCreative(ctx, cx, cy, W, H, R.brands[i % R.brands.length], k);
        printWear(ctx, cx, cy, W, H, 301 + i * 3 + k);
      }
    }
    const beltCols: Record<string, string[]> = {
      belt_red: ['#b3121f'],
      belt_blue: ['#16408f'],
      belt_white: ['#e9e9e6'],
      belt_yellow: ['#f2c200'],
      belt_black: ['#1b1b1d'],
      belt_redwhite: ['#b3121f', '#e9e9e6'],
    };
    for (const b of BELTS) {
      const [x, y] = this.origin(b);
      drawBelt(ctx, x, y, W, H, beltCols[b], null);
    }
    // tyre-wall belts printed in a partner's colours: the title partner's, the tyre maker's, the freight company's
    (['title', 'tyres', 'logistics'] as const).forEach((key, k) => {
      const [x, y] = this.origin('belt_logo' + k);
      const b = R.b(key);
      drawBelt(ctx, x, y, W, H, [b.bg], b);
    });
    {
      const [x, y] = this.origin('tyre_top');
      drawTyreTop(ctx, x, y, W, H);
    }
    {
      const [x, y] = this.origin('tyre_side');
      drawTyreSide(ctx, x, y, W, H);
    }
    {
      // TecPro polyethylene, white: each block's colour multiplies it (barriers.ts)
      const [x, y] = this.origin('tecpro');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, W, H);
      const wear = trackPhoto('tecpro');
      if (wear) multiplyPhoto(ctx, wear, x, y, W, H);
    }
    {
      const [x, y] = this.origin('concrete');
      drawConcrete(ctx, x, y, W, H, '#8d8b86', 1);
      const [x2, y2] = this.origin('concrete_paint');
      drawConcrete(ctx, x2, y2, W, H, '#d9d7d0', 2);
      // painted red/white blocks (1 m), then weathered like the rest
      const [x3, y3] = this.origin('wall_stripes');
      const wallPhoto = trackPhoto('concrete');
      if (wallPhoto) {
        // paint first, then the one photographed weathering over both colours
        ctx.fillStyle = '#dcdad3';
        ctx.fillRect(x3, y3, W, H);
        ctx.fillStyle = 'rgba(190,24,30,0.93)';
        for (let k = 0; k < 4; k += 2) ctx.fillRect(x3 + k * 128, y3, 128, H);
        drawConcrete(ctx, x3, y3, W, H, 'rgba(0,0,0,0.0)', 3.5);
      } else {
        drawConcrete(ctx, x3, y3, W, H, '#dcdad3', 3);
        ctx.fillStyle = 'rgba(190,24,30,0.93)';
        for (let k = 0; k < 4; k += 2) ctx.fillRect(x3 + k * 128, y3, 128, H);
        drawConcrete(ctx, x3, y3, W, H, 'rgba(0,0,0,0)', 4);
      }
      // the Wall of Champions: white paint, black hand-painted lettering
      const [x4, y4] = this.origin('wall_champions');
      drawConcrete(ctx, x4, y4, W, H, '#e6e4de', 5);
      ctx.save();
      ctx.fillStyle = '#111';
      ctx.font = `italic 700 50px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BIENVENUE AU QUÉBEC', x4 + W / 2, y4 + H * 0.46, W - 24);
      ctx.restore();
      drawConcrete(ctx, x4, y4, W, H, 'rgba(0,0,0,0)', 6);
    }
    {
      const [x, y] = this.origin('chevron');
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, W, H);
      ctx.clip();
      ctx.fillStyle = '#f2c200';
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = '#141414';
      for (let k = -4; k < 12; k++) {
        ctx.beginPath();
        const x0 = x + k * 64;
        ctx.moveTo(x0, y + H);
        ctx.lineTo(x0 + 32, y + H);
        ctx.lineTo(x0 + 32 + H, y);
        ctx.lineTo(x0 + H, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    {
      // braking boards: 150 / 100 / 50 / 200 — each 128×128, white with a sponsor strip
      const [x, y] = this.origin('boards');
      ['150', '100', '50', '200'].forEach((t, k) => {
        const bx = x + k * 128;
        ctx.fillStyle = '#f4f4f2';
        ctx.fillRect(bx, y, 128, 128);
        // (the title partner's strip along the foot, in its colours)
        const tp = R.b('title');
        ctx.fillStyle = tp.bg;
        ctx.fillRect(bx, y + 100, 128, 28);
        drawWordmark(ctx, bx + 4, y + 101, 120, 26, tp);
        ctx.fillStyle = '#111111';
        ctx.font = `700 ${t.length > 2 ? 58 : 70}px ${FONT}`;
        ctx.save();
        ctx.translate(bx + 64, y + 54);
        ctx.scale(t.length > 2 ? 0.86 : 1, 1);
        ctx.fillText(t, 0, 0);
        ctx.restore();
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 4;
        ctx.strokeRect(bx + 2, y + 2, 124, 124);
      });
    }
    {
      // signs: DRS (activation), DRS detection, PIT, 80
      const [x, y] = this.origin('signs');
      const sign = (k: number, bg: string, fg: string, t: string, sz: number, t2?: string) => {
        const bx = x + k * 128;
        ctx.fillStyle = bg;
        ctx.fillRect(bx, y, 128, 128);
        ctx.strokeStyle = fg;
        ctx.lineWidth = 6;
        ctx.strokeRect(bx + 8, y + 8, 112, 112);
        ctx.fillStyle = fg;
        ctx.font = `700 ${sz}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t, bx + 64, y + (t2 ? 54 : 66));
        if (t2) {
          ctx.font = `700 20px ${FONT}`;
          ctx.fillText(t2, bx + 64, y + 94);
        }
      };
      sign(0, '#0a3d91', '#ffffff', 'DRS', 50);
      sign(1, '#ffffff', '#0a3d91', 'DRS', 46, 'DETECTION');
      sign(2, '#0a3d91', '#ffffff', 'PIT', 52);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 384, y, 128, 128);
      ctx.strokeStyle = '#d0021b';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(x + 448, y + 64, 50, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.font = `700 52px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('80', x + 448, y + 68);
    }
    {
      const [x, y] = this.origin('screen');
      drawScreen(ctx, x, y, W, H);
    }
    {
      // the start gantry's banner: the race's title, the title partner's block first (§2)
      const [x, y] = this.origin('gantry');
      drawTitle(ctx, x, y, W, H, R.title, EVENT.gp, { bg: '#0d0f14', fg: '#ffffff', accent: '#e10600', bands: EVENT.colours });
    }
    {
      const [x, y] = this.origin('monitor');
      ctx.fillStyle = '#05070a';
      ctx.fillRect(x, y, W, H);
      const rng = new Rng(5);
      for (let k = 0; k < 4; k++) {
        const mx = x + 6 + k * 126;
        ctx.fillStyle = '#0b1a2a';
        ctx.fillRect(mx, y + 8, 116, 112);
        for (let r = 0; r < 9; r++) {
          ctx.fillStyle = r % 2 ? '#1f5f8f' : '#2aa4d6';
          ctx.fillRect(mx + 6, y + 14 + r * 11, 20 + rng.next() * 80, 6);
        }
        ctx.strokeStyle = '#39ff8f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let t = 0; t < 100; t += 4) ctx.lineTo(mx + 8 + t, y + 100 - Math.sin(t * 0.13 + k) * 10 - rng.next() * 6);
        ctx.stroke();
      }
    }
    {
      const [x, y] = this.origin('glass');
      const g = ctx.createLinearGradient(x, y, x, y + H);
      g.addColorStop(0, '#5a6b7a');
      g.addColorStop(1, '#1b2229');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (let k = 0; k < 6; k++) ctx.fillRect(x + k * 90 + 20, y, 14, H);
    }
    {
      const [x, y] = this.origin('pitwall');
      ctx.fillStyle = '#e9e9e6';
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = '#e10600';
      ctx.fillRect(x, y + H - 26, W, 26);
      ctx.fillStyle = '#15151e';
      ctx.font = `italic 700 58px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('APEX GP', x + W / 2, y + 50);
    }
    {
      // sector boards S1/S2/S3 + a marshal-post header
      const [x, y] = this.origin('signs2');
      ['S1', 'S2', 'S3'].forEach((t, k) => {
        const bx = x + k * 128;
        ctx.fillStyle = '#15151e';
        ctx.fillRect(bx, y, 128, 128);
        ctx.fillStyle = ['#e10600', '#ffd400', '#00a3e0'][k];
        ctx.fillRect(bx, y + 104, 128, 24);
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 64px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t, bx + 64, y + 54);
      });
      ctx.fillStyle = '#e8641c';
      ctx.fillRect(x + 384, y, 128, 128);
      ctx.fillStyle = '#111';
      ctx.font = `700 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('POST', x + 448, y + 64);
    }
    for (let c = 0; c < 3; c++) {
      // marshal post numbers: 8 per cell, 64×128 each, white on orange
      const [x, y] = this.origin('posts' + c);
      for (let k = 0; k < 8; k++) {
        const bx = x + k * 64;
        ctx.fillStyle = '#e8641c';
        ctx.fillRect(bx, y, 64, 128);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx + 4, y + 4, 56, 120);
        ctx.fillStyle = '#111111';
        const num = String(c * 8 + k + 1);
        ctx.font = `700 ${num.length > 1 ? 44 : 60}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(num, bx + 32, y + 66);
      }
    }
    TEAMS.forEach((t) => {
      const [x, y] = this.origin('team_' + t.id);
      ctx.fillStyle = t.primary;
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = t.secondary;
      ctx.fillRect(x, y + H - 24, W, 24);
      ctx.fillStyle = t.accent;
      ctx.fillRect(x, y + H - 30, W, 6);
      ctx.fillStyle = t.ink;
      ctx.font = `italic 700 54px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.name.toUpperCase(), x + W / 2, y + 50, W - 30);
    });
    this.texture.needsUpdate = true;
  }
}

function drawAd(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, sp: [string, string, string, number, string]) {
  const [text, bg, fg, style, accent] = sp;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let tx = x + W / 2;
  const ty = y + H / 2 + 3;
  switch (style) {
    case 1: {
      // accent swoosh at the left
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(x, y + H);
      ctx.lineTo(x + 70, y + H);
      ctx.lineTo(x + 130, y);
      ctx.lineTo(x + 60, y);
      ctx.closePath();
      ctx.fill();
      tx = x + W / 2 + 40;
      break;
    }
    case 2: {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(x + 10, y + 10, W - 20, H - 20);
      break;
    }
    case 3: {
      ctx.fillStyle = accent;
      ctx.fillRect(x, y + H - 16, W, 16);
      ctx.fillRect(x, y, W, 8);
      break;
    }
    case 4: {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x + 58, y + H / 2, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(x + 58, y + H / 2, 22, 0, Math.PI * 2);
      ctx.fill();
      tx = x + W / 2 + 36;
      break;
    }
    case 5: {
      // chevrons both ends
      ctx.fillStyle = accent;
      for (const side of [0, 1]) {
        for (let k = 0; k < 2; k++) {
          const bx = side ? x + W - 40 - k * 26 : x + 14 + k * 26;
          ctx.beginPath();
          const d = side ? -1 : 1;
          ctx.moveTo(bx, y + 24);
          ctx.lineTo(bx + 14 * d, y + H / 2);
          ctx.lineTo(bx, y + H - 24);
          ctx.lineTo(bx + 10 * d, y + H - 24);
          ctx.lineTo(bx + 24 * d, y + H / 2);
          ctx.lineTo(bx + 10 * d, y + 24);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    default:
      break;
  }
  ctx.fillStyle = fg;
  const size = text.length > 10 ? 58 : 76;
  ctx.font = `italic 700 ${size}px ${FONT}`;
  ctx.fillText(text, tx, ty, W - (style === 1 || style === 4 ? 150 : 50));
  ctx.restore();
}

function drawBelt(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, cols: string[], brand: Brand | null) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
  // horizontal belt strips (each ~ 1/3 of the height), alternate colours if two
  const strips = 3;
  for (let k = 0; k < strips; k++) {
    ctx.fillStyle = cols[k % cols.length];
    ctx.fillRect(x, y + (k * H) / strips, W, H / strips + 1);
  }
  const rng = new Rng(x * 7 + y);
  const wear = trackPhoto('belt');
  if (brand) drawWordmark(ctx, x + W * 0.06, y + H * 0.2, W * 0.88, H * 0.6, brand);
  // the photographed belt's rub marks, chips and grime over the paint and the print
  if (wear) multiplyPhoto(ctx, wear, x, y, W, H, ((x * 0.37 + y * 0.11) / W) % 1);
  // rubber texture: subtle horizontal streaks
  for (let k = 0; k < (wear ? 0 : 120); k++) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + rng.next() * 0.06})`;
    ctx.fillRect(x + rng.next() * W, y + rng.next() * H, 20 + rng.next() * 120, 1 + rng.next() * 2);
  }
  // seams between strips + bolts
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let k = 1; k < strips; k++) ctx.fillRect(x, y + (k * H) / strips - 1, W, 3);
  for (let k = 0; k < strips; k++) {
    const by = y + ((k + 0.5) * H) / strips;
    for (let bx = x + 16; bx < x + W; bx += 64) {
      ctx.fillStyle = '#9a9a9a';
      ctx.beginPath();
      ctx.arc(bx, by - 12, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(bx - 1, by - 12, 3, 3);
    }
  }
  // scuffs from impacts, darker at the bottom
  const g = ctx.createLinearGradient(x, y, x, y + H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.05)');
  g.addColorStop(1, `rgba(20,16,10,${wear ? 0.2 : 0.35})`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, W, H);
  for (let k = 0; k < (wear ? 0 : 10); k++) {
    ctx.fillStyle = `rgba(10,10,10,${0.1 + rng.next() * 0.2})`;
    ctx.fillRect(x + rng.next() * W, y + H * (0.35 + rng.next() * 0.5), 20 + rng.next() * 60, 2 + rng.next() * 4);
  }
  ctx.restore();
}

function drawTyreTop(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number) {
  const photo = trackPhoto('tyretop');
  if (photo) return drawPhoto(ctx, photo, x, y, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
  ctx.fillStyle = '#0c0c0d';
  ctx.fillRect(x, y, W, H);
  // 4 m × ~1.2 m: two staggered rows of 0.6 m tyres (≈ 77 px)
  const r = 37;
  for (let row = 0; row < 2; row++) {
    const cy = y + 32 + row * 64;
    for (let k = -1; k < 8; k++) {
      const cx = x + k * 74 + (row ? 37 : 0) + 30;
      const g = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r);
      g.addColorStop(0, '#050505');
      g.addColorStop(0.55, '#050505');
      g.addColorStop(0.6, '#2a2a2b');
      g.addColorStop(0.8, '#1e1e1f');
      g.addColorStop(1, '#0a0a0a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawTyreSide(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number) {
  const photo = trackPhoto('tyreside');
  if (photo) return drawPhoto(ctx, photo, x, y, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, W, H);
  ctx.clip();
  ctx.fillStyle = '#0b0b0c';
  ctx.fillRect(x, y, W, H);
  // 4 tyres high (each ~ 32 px), sidewalls seen edge-on as rounded bands
  for (let row = 0; row < 4; row++) {
    const ty = y + row * 32;
    for (let k = 0; k < 7; k++) {
      const tx = x + k * 77 + (row % 2 ? 38 : 0) - 20;
      const g = ctx.createLinearGradient(0, ty, 0, ty + 30);
      g.addColorStop(0, '#1d1d1e');
      g.addColorStop(0.5, '#2c2c2e');
      g.addColorStop(1, '#101011');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(tx, ty + 1, 74, 29, 12);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawConcrete(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, base: string, seed: number) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, W, H);
  const rng = new Rng(seed * 31);
  // the photographed barrier face: pores, stains, rain streaks, tyre rubber (painted walls show it through the paint)
  const photo = trackPhoto('concrete');
  if (photo) {
    multiplyPhoto(ctx, photo, x, y, W, H, (seed * 0.29) % 1, base === 'rgba(0,0,0,0)' ? 0 : 1);
    return panelJoints(ctx, x, y, W, H);
  }
  for (let k = 0; k < 900; k++) {
    const l = rng.next();
    ctx.fillStyle = l < 0.5 ? `rgba(0,0,0,${0.03 + rng.next() * 0.05})` : `rgba(255,255,255,${0.02 + rng.next() * 0.04})`;
    ctx.fillRect(x + rng.next() * W, y + rng.next() * H, 1 + rng.next() * 3, 1 + rng.next() * 3);
  }
  // rain streaks + rubber scuffs near the bottom
  for (let k = 0; k < 18; k++) {
    ctx.fillStyle = `rgba(40,35,30,${0.05 + rng.next() * 0.08})`;
    ctx.fillRect(x + rng.next() * W, y, 2 + rng.next() * 6, H * (0.3 + rng.next() * 0.7));
  }
  if (seed === 2) {
    // tyre scuffs on the track-facing painted concrete
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = `rgba(10,10,10,${0.08 + rng.next() * 0.14})`;
      ctx.fillRect(x + rng.next() * W, y + H * (0.6 + rng.next() * 0.3), 30 + rng.next() * 90, 1 + rng.next() * 3);
    }
  }
  panelJoints(ctx, x, y, W, H);
}

/** panel joints every 2 m (128 px) */
function panelJoints(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let k = 0; k <= 4; k++) ctx.fillRect(x + k * 128 - 1, y, 2, H);
}

function drawScreen(ctx: CanvasRenderingContext2D, x: number, y: number, W: number, H: number) {
  ctx.fillStyle = '#020304';
  ctx.fillRect(x, y, W, H);
  ctx.fillStyle = '#e10600';
  ctx.fillRect(x + 6, y + 6, 150, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 20px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAP 1 / 58', x + 14, y + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd400';
  ctx.fillText(EVENT.place, x + W - 10, y + 20);
  const rows = TEAMS.slice(0, 6);
  rows.forEach((t, k) => {
    const col = k % 2;
    const row = Math.floor(k / 2);
    const bx = x + 10 + col * 250;
    const by = y + 46 + row * 26;
    ctx.fillStyle = t.primary;
    ctx.fillRect(bx, by - 9, 6, 18);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText(`${k + 1}  ${t.drivers[0].code}`, bx + 14, by);
    ctx.fillStyle = '#9fe870';
    ctx.textAlign = 'right';
    ctx.fillText(k === 0 ? '1:21.408' : `+${(k * 0.731 + 0.214).toFixed(3)}`, bx + 230, by);
  });
}

// ------------------------------------------------------------------ decals

export class DecalAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  static readonly SIZE = 1024;

  constructor(aniso: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = DecalAtlas.SIZE;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = aniso;
    this.texture.premultiplyAlpha = false;
    this.draw();
  }

  /** pixel rect → uv rect (flipY) */
  private rect(px: number, py: number, pw: number, ph: number, pad = 2): UVRect {
    const S = DecalAtlas.SIZE;
    return { u0: (px + pad) / S, u1: (px + pw - pad) / S, v0: 1 - (py + ph - pad) / S, v1: 1 - (py + pad) / S };
  }
  /** grid number 1..20: 128×128 cells, rows 0..2 */
  number(k: number): UVRect {
    const i = k - 1;
    return this.rect((i % 8) * 128, Math.floor(i / 8) * 128, 128, 128);
  }
  get pit(): UVRect {
    return this.rect(0, 384, 256, 128);
  }
  get eighty(): UVRect {
    return this.rect(256, 384, 128, 128);
  }
  get white(): UVRect {
    return this.rect(400, 400, 96, 96, 24);
  }
  get chequer(): UVRect {
    return this.rect(512, 384, 512, 64, 0);
  }
  get streak(): UVRect {
    return this.rect(512, 448, 512, 64, 2);
  }
  /** painted run-off logos (white on transparent, 4:1), k = 0..1 */
  logo(k: number): UVRect {
    return this.rect(0, 512 + k * 256, 1024, 256, 4);
  }

  draw() {
    const ctx = this.canvas.getContext('2d')!;
    const S = DecalAtlas.SIZE;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 1; k <= 20; k++) {
      const i = k - 1;
      const x = (i % 8) * 128, y = Math.floor(i / 8) * 128;
      ctx.font = `700 ${k >= 10 ? 104 : 118}px ${FONT}`;
      ctx.save();
      ctx.translate(x + 64, y + 68);
      ctx.scale(k >= 10 ? 0.78 : 0.9, 1);
      ctx.fillText(String(k), 0, 0);
      ctx.restore();
    }
    ctx.font = `700 118px ${FONT}`;
    ctx.fillText('PIT', 128, 384 + 70);
    ctx.font = `700 104px ${FONT}`;
    ctx.save();
    ctx.translate(320, 384 + 70);
    ctx.scale(0.8, 1);
    ctx.fillText('80', 0, 0);
    ctx.restore();
    ctx.fillRect(384, 384, 128, 128);
    // chequer: 16 × 2 squares of 32 px
    for (let cx = 0; cx < 16; cx++)
      for (let cy = 0; cy < 2; cy++) {
        ctx.fillStyle = (cx + cy) % 2 ? '#101010' : '#ffffff';
        ctx.fillRect(512 + cx * 32, 384 + cy * 32, 32, 32);
      }
    // launch streak: soft white band (tinted dark by vertex colour), fading along its length
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 64;
    const c2 = sc.getContext('2d')!;
    const g = c2.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.06, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c2.fillStyle = g;
    c2.fillRect(0, 0, 512, 64);
    c2.globalCompositeOperation = 'destination-in';
    const gv = c2.createLinearGradient(0, 0, 0, 64);
    gv.addColorStop(0, 'rgba(0,0,0,0)');
    gv.addColorStop(0.3, 'rgba(0,0,0,1)');
    gv.addColorStop(0.7, 'rgba(0,0,0,1)');
    gv.addColorStop(1, 'rgba(0,0,0,0)');
    c2.fillStyle = gv;
    c2.fillRect(0, 0, 512, 64);
    ctx.drawImage(sc, 512, 448);
    // run-off logos, painted white (tinted by the vertex colour): the title partner's (or the
    // presenting partner's) at the big first-corner run-offs, a series partner's at the rest — the
    // energy company's, or the freight company's where energy holds the title (§3)
    const R = roster();
    const second = R.title === R.b('energy') ? 'logistics' : 'energy';
    [R.b('title'), R.b(second)].forEach((b, k) => {
      const y = 512 + k * 256;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, 1024, 256);
      ctx.clip();
      drawWordmark(ctx, 24, y + 28, 976, 200, b, '#ffffff');
      ctx.restore();
    });
    this.texture.needsUpdate = true;
  }
}
