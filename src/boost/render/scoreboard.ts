import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import type { MapId } from './looks.ts';

/**
 * What the stadium's screens show: the score and the clock, big enough to read from the far goal, and a goal when
 * there is one. Everything is a few dozen flat quads (plates, stripes, letters off one sheet) put together on the
 * graphics card in a small picture of its own, drawn again only when something on it changes or moves: no canvas is
 * redrawn and sent over every second, which a small GPU felt. The worlds hang the picture on their boards (`screen` in
 * world.ts), the city on its goal walls too; each arena's is drawn in the shape of its own boards, so nothing's stretched.
 */
export interface BoardState {
  score: [number, number];
  /** what the clock says, and how much of the match is left (1 … 0) */
  clock: string;
  left: number;
  /** seconds left under a minute, else 99 */
  secs: number;
  mode: 'play' | 'overtime' | 'free' | 'end';
}

/** each arena's boards: width over height */
const SHAPES: Record<MapId, number> = { park: 17 / 6.4, tokyo: 17 / 7.3, miami: 17 / 7.3, temple: 15 / 4.2, coliseum: 13.5 / 7.2, jungle: 17 / 7.3, reef: 17 / 7.3 };
const WORDS = ['GOAL!', 'OVERTIME', 'FREE PLAY', 'BLUE', 'ORANGE', 'WINS', 'FINAL MINUTE'];
const CH = '0123456789:+';
type RGB = [number, number, number];
const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const INK = hex(0x080a10), PLATE = hex(0x343b4c), WHITE: RGB = [0.95, 0.96, 0.98], DIM = hex(0xc3cad8), VOLT = hex(0xd4ff3a), RED = hex(0xff4438);
const TEAM: RGB[] = [hex(0x1557ee), hex(0xee5f0e)], DEEP: RGB[] = [hex(0x0c369c), hex(0xa83c04)], PALE: RGB[] = [hex(0xa9c8ff), hex(0xffcfa6)];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

interface Glyph { u0: number; u1: number; v0: number; v1: number; w: number }
/** the letters: one sheet, each `w` heights wide */
function sheet(): { tex: THREE.Texture; get: Map<string, Glyph> } {
  const S = chromebook() ? 0.5 : 1, W = 2048, H = 660, c = document.createElement('canvas');
  c.width = W * S;
  c.height = H * S;
  const x = c.getContext('2d')!;
  x.scale(S, S);
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  x.textAlign = 'center';
  const get = new Map<string, Glyph>();
  // (a capital is 0.7 of the type's size: `h` is the height it stands on the sheet)
  const put = (s: string, px: number, py: number, w: number, h: number) => {
    x.font = `800 ${h / 0.7}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    x.fillText(s, px + w / 2, py + h + 8);
    get.set(s, { u0: px / W, u1: (px + w) / W, v1: 1 - py / H, v0: 1 - (py + h + 16) / H, w: w / (h + 16) });
  };
  // the digits, all one width, so the clock never shuffles
  for (let i = 0; i < CH.length; i++) put(CH[i], 4 + i * 166, 4, CH[i] === ':' ? 90 : 158, 200);
  let px = 4, py = 232;
  for (const w of WORDS) {
    const h = w === 'GOAL!' ? 200 : 88;
    x.font = `800 ${h / 0.7}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    const ww = Math.ceil(x.measureText(w).width) + 24;
    if (px + ww > W - 20) {
      px = 4;
      py += 212;
    }
    put(w, px, py, ww, h);
    px += ww + 12;
  }
  // (a patch of plain white for what isn't a letter)
  x.fillRect(W - 14, H - 14, 14, 14);
  get.set('', { u0: 1 - 7 / W, u1: 1 - 7 / W, v0: 7 / H, v1: 7 / H, w: 1 });
  const tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return { tex, get };
}

const MAX = 120;
export class Scoreboard {
  readonly target: THREE.WebGLRenderTarget;
  private readonly sheet = sheet();
  private pos = new Float32Array(MAX * 12);
  private uv = new Float32Array(MAX * 8);
  private col = new Float32Array(MAX * 16);
  private n = 0;
  private geo = new THREE.BufferGeometry();
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(0, 266, 100, 0, -1, 1);
  private W = 266;
  private map: MapId | null = null;
  private was: [number, number] | null = null;
  private goalT = -99;
  private goalBy = 0;
  private popT = -99;
  private key = '';
  private state: BoardState = { score: [0, 0], clock: '', left: 1, secs: 99, mode: 'play' };
  private t = 0;

  constructor() {
    this.target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: chromebook() ? 2 : 8 });
    const g = this.geo, idx = new Uint16Array(MAX * 6);
    for (let i = 0; i < MAX; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        name: 'scoreboard',
        uniforms: { tS: { value: this.sheet.tex } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'attribute vec4 tint; varying vec2 vU; varying vec4 vC; void main(){ vU = uv; vC = tint; gl_Position = projectionMatrix * vec4(position, 1.0); }',
        // (kept as it will look, not as light: world.ts squares it)
        fragmentShader: 'uniform sampler2D tS; varying vec2 vU; varying vec4 vC; void main(){ gl_FragColor = vec4(vC.rgb, vC.a * texture2D(tS, vU).a); }',
      }),
    );
    m.frustumCulled = false;
    this.scene.add(m);
  }

  // ---- putting it together (100 high, W wide, from the bottom left)
  private quad(p: number[], c: RGB, a = 1, g: Glyph = this.sheet.get.get('')!): void {
    if (this.n >= MAX) return;
    const i = this.n++;
    for (let k = 0; k < 4; k++) {
      this.pos[i * 12 + k * 3] = p[k * 2];
      this.pos[i * 12 + k * 3 + 1] = p[k * 2 + 1];
      this.col.set([c[0], c[1], c[2], a], i * 16 + k * 4);
    }
    this.uv.set([g.u0, g.v0, g.u1, g.v0, g.u1, g.v1, g.u0, g.v1], i * 8);
  }
  /** a plate, its left and right edges leaning by `l` and `r` over its height */
  private plate(x0: number, x1: number, y0: number, y1: number, l: number, r: number, c: RGB, a = 1): void {
    this.quad([x0, y0, x1, y0, x1 + r, y1, x0 + l, y1], c, a);
  }
  /** a word centred at (x, y), its capitals `h` high (narrowed if it would pass `most`) */
  private word(s: string, x: number, y: number, h: number, c: RGB, a = 1, most = 1e3): void {
    const whole = this.sheet.get.get(s);
    const gs = whole ? [whole] : [...s].map((k) => this.sheet.get.get(k)!).filter(Boolean);
    let k = (whole ? (s === 'GOAL!' ? 216 / 200 : 104 / 88) : 216 / 200) * h;
    // (the digits' cells stand a little into one another: their own sides are air)
    const tight = whole ? 1 : 0.84;
    let w = gs.reduce((q, g) => q + g.w * k * tight, 0);
    // (squeezed a tenth at the most; past that it's simply smaller)
    const fit = Math.min(1, most / w / 0.9);
    k *= fit;
    w *= fit;
    const sq = Math.min(1, most / w);
    let px = x - (w * sq) / 2;
    for (const g of gs) {
      const gw = g.w * k * sq, step = gw * tight, o = px - (gw - step) / 2;
      this.quad([o, y - k / 2, o + gw, y - k / 2, o + gw, y + k / 2, o, y + k / 2], c, a, g);
      px += step;
    }
  }
  /** slanted stripes running across [x0, x1] */
  private stripes(x0: number, x1: number, gap: number, run: number, c: RGB, a: number, lean = 30): void {
    for (let x = x0 - lean - gap + (((run % gap) + gap) % gap); x < x1; x += gap) this.plate(x, x + gap * 0.5, 0, 100, lean, lean, c, a);
  }

  private compose(): void {
    const { score, clock, left, secs, mode } = this.state, W = this.W, t = this.t;
    this.n = 0;
    const g = t - this.goalT, pop = t - this.popT;
    this.plate(0, W, 0, 100, 0, 0, INK);
    // the two scores, on plates in their colours, leaning in toward the clock
    const side = Math.min(W * 0.265, 92), lean = 13;
    for (const k of [0, 1]) {
      const m = (x: number) => (k ? W - x : x), s = k ? -1 : 1;
      const P = (x0: number, x1: number, y0: number, y1: number, r: number, c: RGB, a = 1) => this.quad([m(x0), y0, m(x1), y0, m(x1 + r), y1, m(x0), y1], c, a);
      P(0, side + 5, 0, 100, lean, DEEP[k]);
      P(0, side, 0, 100, lean, TEAM[k]);
      // (a lit edge along the outside, and the foot of it deeper: the name stands there)
      P(0, side - 10.4, 0, 21, lean * 0.21, DEEP[k], 0.85);
      this.word(k ? 'ORANGE' : 'BLUE', m(side * 0.48), 10.5, 11, PALE[k], 1, side * 0.8);
      const big = k === this.goalBy && pop < 0.55 ? 1 + 0.55 * (1 - ease(pop / 0.55)) : 1;
      this.word(String(score[k]), m(side * 0.5 + 2 * s * s), 60, 60 * big, WHITE, 1, side * 0.86);
    }
    // the clock, and what's left of the match running down under it
    const c0 = side + lean + 5, c1 = W - c0, mid = W / 2, room = c1 - c0;
    const hot = mode === 'play' && secs <= 10, late = mode === 'play' && secs <= 60;
    const beat = hot ? 1 + 0.1 * (1 - ease((t % 1) / 0.5)) : 1;
    const col = mode === 'overtime' ? VOLT : hot ? RED : late ? VOLT : WHITE;
    const label = mode === 'overtime' ? 'OVERTIME' : mode === 'free' ? 'FREE PLAY' : mode === 'end' ? 'WINS' : late ? 'FINAL MINUTE' : '';
    if (mode === 'free') this.word(label, mid, 52, 26, VOLT, 1, room);
    else if (mode === 'end') {
      const win = score[0] >= score[1] ? 0 : 1;
      this.word(win ? 'ORANGE' : 'BLUE', mid, 66, 30, PALE[win], 1, room);
      this.word('WINS', mid, 30, 24, WHITE, 1, room);
    } else {
      this.word(clock, mid, label ? 45 : 54, Math.min(52, room * 0.6) * beat, col, 1, room);
      if (label) this.word(label, mid, 83, 13, col, 1, room);
      const b0 = c0 + 1, b1 = c1 - 1;
      this.plate(b0, b1, 7, 12, 0.7, 0.7, PLATE);
      if (mode === 'play' && left > 0) this.plate(b0, b0 + (b1 - b0) * left, 7, 12, 0.7, 0.7, late ? col : DIM);
      if (mode === 'overtime') this.plate(b0, b1, 7, 12, 0.7, 0.7, VOLT, 0.55 + 0.45 * Math.sin(t * 5));
    }
    // a goal: the scorers' colour sweeps over all of it, the word slams in, and it sweeps off again onto the new score
    if (g < GOAL_T) {
      const k = this.goalBy, dir = k ? -1 : 1, L = 34;
      const on = ease(g / 0.38) * (W + L * 2), off = ease((g - (GOAL_T - 0.5)) / 0.5) * (W + L * 2);
      const a = off - L, b = on - L;
      const X = (x: number) => (dir > 0 ? x : W - x);
      const band = (x0: number, x1: number, c: RGB, al = 1) => this.quad([X(x0 - L * 0.5), 0, X(x1 - L * 0.5), 0, X(x1 + L * 0.5), 100, X(x0 + L * 0.5), 100], c, al);
      const flash = 0.5 + 0.5 * Math.sin(t * 13);
      band(a, b, mix(TEAM[k], PALE[k], 0.16 * flash));
      // (stripes running with it, kept inside the sweep)
      const gap = 46, run = (t * 62) % gap;
      for (let x = -gap + run; x < W + L; x += gap) {
        const s0 = Math.max(a, x), s1 = Math.min(b, x + gap * 0.5);
        if (s1 > s0) band(s0, s1, DEEP[k], 0.55);
      }
      band(b - 7, b, WHITE);
      if (off > 0) band(a, a + 7, WHITE);
      if (g > 0.2 && g < GOAL_T - 0.38) {
        const q = ease((g - 0.2) / 0.28), h = Math.min(66, W * 0.27) * (1.9 - 0.9 * q + 0.035 * Math.sin(t * 9));
        this.word('GOAL!', W / 2 + 2.2, 46.5, h, DEEP[k], q * 0.9, W * 1.4);
        this.word('GOAL!', W / 2, 50, h, WHITE, q, W * 1.4);
      }
    }
  }

  /** the arena that's on: the picture takes its boards' shape */
  setMap(id: MapId): void {
    if (id === this.map) return;
    this.map = id;
    this.W = SHAPES[id] * 100;
    const h = chromebook() ? 176 : 352;
    this.target.setSize(Math.round(h * SHAPES[id]), h);
    this.cam.right = this.W;
    this.cam.updateProjectionMatrix();
    this.key = '';
  }

  set(s: BoardState, t: number): void {
    this.t = t;
    const w = this.was;
    // (one goal at a time: a match joined at three-two isn't five of them)
    if (w && s.score[0] + s.score[1] === w[0] + w[1] + 1 && s.mode !== 'free') {
      this.goalBy = s.score[1] > w[1] ? 1 : 0;
      this.goalT = t;
      this.popT = t + GOAL_T - 0.35;
    } else if (w && s.score[0] + s.score[1] < w[0] + w[1]) this.goalT = this.popT = -99;
    this.was = [s.score[0], s.score[1]];
    this.state = s;
  }

  /** drawn again if it has to be (call once a frame, before the frame) */
  draw(r: THREE.WebGLRenderer): void {
    if (!this.map) return;
    const s = this.state, moving = this.t - this.goalT < GOAL_T || Math.abs(this.t - this.popT) < 0.6 || s.mode === 'overtime' || (s.mode === 'play' && s.secs <= 10);
    // (thirty times a second while it moves, else once for each thing it says)
    const key = moving ? `m${Math.floor(this.t * 30)}` : `${s.score}|${s.clock}|${s.mode}`;
    if (key === this.key) return;
    this.key = key;
    this.compose();
    const g = this.geo;
    for (const a of ['position', 'uv', 'tint']) g.attributes[a].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    const was = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate;
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.target);
    r.render(this.scene, this.cam);
    r.setRenderTarget(was);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = sh;
  }
}
const GOAL_T = 3.6;
