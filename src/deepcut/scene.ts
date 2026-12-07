// Deep Cut: what the two worlds (the Mine and the Sea) share. A camera that follows a depth in metres down
// a column of the screen, finds left at the depth an answer reached, particles, shake, and the timing of a
// descent. Each world draws its own surroundings, its rig (drill or fishing line) and its finds.
import type { TierId } from './rarity.ts';

export interface FindLook { id: TierId; color: string; label: string; sp?: string }
export interface Find extends FindLook { depth: number; born: number; side: 1 | -1 }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number; g: number; round?: boolean }

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash = (n: number) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };
/** a colour along a list of [metres, colour] stops */
export function ramp(stops: [number, string][], m: number): string {
  if (m <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (m < stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (m - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
  return stops[stops.length - 1][1];
}

export abstract class Scene {
  protected g: CanvasRenderingContext2D;
  protected w = 0; protected h = 0; private dpr = 1;
  depth = 0;
  protected target = 0;
  protected cam = 0;
  protected camTo = 0;
  protected finds: Find[] = [];
  private bits: Bit[] = [];
  protected shake = 0;
  protected digging = 0;
  protected flash = 0;
  protected flashColor = '#ffffff';
  private last = performance.now();
  protected time = 0;
  active = false;
  colX = 0.5;
  rowY = 0.42;
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** how many metres the camera sits above the surface on the title screen */
  protected abstract skyMetres(): number;

  constructor(protected c: HTMLCanvasElement) {
    this.g = c.getContext('2d')!;
    addEventListener('resize', () => this.size());
    this.size();
    requestAnimationFrame(this.frame);
  }
  private size() {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    if (this.active) { this.c.width = Math.round(this.w * this.dpr); this.c.height = Math.round(this.h * this.dpr); }
  }
  activate() { this.active = true; this.size(); }
  protected get ppm() { return Math.max(0.55, Math.min(1.1, this.h / 720)); }

  reset(showSky = true) {
    this.depth = this.target = 0;
    this.finds = [];
    this.cam = this.camTo = showSky ? -this.skyMetres() : 0;
  }
  look(m: number) { this.camTo = m; }
  /** go down `metres` more; resolves when the rig stops */
  descend(metres: number, find?: FindLook): Promise<void> {
    this.target = this.depth + metres;
    this.camTo = this.target;
    this.digging = 1;
    const secs = this.calm ? 0.2 : Math.min(2.3, 0.75 + metres / 400);
    const from = this.depth, to = this.target, t0 = performance.now();
    return new Promise((done) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / (secs * 1000));
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.depth = lerp(from, to, e);
        if (t < 1) { requestAnimationFrame(step); return; }
        this.depth = to; this.digging = 0;
        if (find) {
          this.finds.push({ ...find, depth: to, born: performance.now(), side: this.finds.length % 2 ? -1 : 1 });
          this.burst(this.colAt(to), this.yOf(to), find.color, find.id === 'diamond' ? 60 : find.id === 'emerald' ? 44 : 26);
          this.flash = find.id === 'diamond' || find.id === 'emerald' ? 0.55 : 0.25; this.flashColor = find.color;
          this.arrive(find);
        }
        this.shake = this.calm ? 0 : find && (find.id === 'diamond' || find.id === 'emerald') ? 12 : 6;
        done();
      };
      step();
    });
  }
  protected arrive(_f: FindLook) { /* a world's own reaction */ }
  /** descend without the show (replaying a day already played) */
  jump(metres: number, find?: FindLook) {
    this.depth = this.target = this.depth + metres;
    this.camTo = this.cam = this.target;
    if (find) this.finds.push({ ...find, depth: this.depth, born: 0, side: this.finds.length % 2 ? -1 : 1 });
  }
  bump() { this.shake = this.calm ? 0 : 10; this.burst(this.colAt(this.depth), this.yOf(this.depth), '#8a7a6a', 16); }

  abstract colAt(m: number): number;
  yOf(m: number) { return this.h * this.rowY + (m - this.cam) * this.ppm; }
  /** screen position of the rig, for effects in the page above */
  rigOnScreen() { return { x: this.colAt(this.depth), y: this.yOf(this.depth) }; }

  protected burst(x: number, y: number, color: string, n: number, gravity = 700) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 300;
      const life = 0.6 + Math.random() * 0.8;
      this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 140, life, max: life, c: i % 3 ? color : '#ffffff', r: 2 + Math.random() * 3.5, g: gravity, round: i % 4 === 0 });
    }
  }
  protected spray(x: number, y: number, color: string, vx: number, vy: number, r: number, life: number, gravity: number, round = false) {
    if (this.calm) return;
    this.bits.push({ x, y, vx, vy, life, max: life, c: color, r, g: gravity, round });
  }

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    requestAnimationFrame(this.frame);
    if (!this.active) return;
    this.time += dt;
    this.cam = lerp(this.cam, this.camTo, 1 - Math.exp(-dt * (this.digging ? 7 : 3.2)));
    this.shake *= Math.exp(-dt * 9);
    this.flash *= Math.exp(-dt * 4);
    this.tick(dt);
    for (const b of this.bits) { b.life -= dt; b.vy += b.g * dt; b.vx *= 1 - dt * 0.6; b.x += b.vx * dt; b.y += b.vy * dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.shake > 0.3) g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    const top = this.cam - (this.h * this.rowY) / this.ppm, bottom = top + this.h / this.ppm;
    this.drawWorld(now, top, bottom);
    for (const f of this.finds) {
      const y = this.yOf(f.depth);
      if (y < -80 || y > this.h + 80) continue;
      this.drawFind(f, this.colAt(f.depth) + f.side * 54, y, now);
    }
    this.drawRig(this.colAt(this.depth), this.yOf(this.depth), now);
    for (const b of this.bits) {
      g.globalAlpha = Math.min(1, (b.life / b.max) * 2);
      g.fillStyle = b.c;
      if (b.round) { g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r);
    }
    g.globalAlpha = 1;
    this.drawOver(now, top, bottom);
    if (this.flash > 0.02) { g.globalAlpha = this.flash * 0.5; g.fillStyle = this.flashColor; g.fillRect(-20, -20, this.w + 40, this.h + 40); g.globalAlpha = 1; }
  };
  protected tick(_dt: number) { /* per-frame world state */ }
  protected abstract drawWorld(now: number, top: number, bottom: number): void;
  protected abstract drawRig(x: number, y: number, now: number): void;
  protected abstract drawFind(f: Find, x: number, y: number, now: number): void;
  protected drawOver(_now: number, _top: number, _bottom: number) { /* vignette, ruler */ }

  /** a label beside a find */
  protected label(text: string, x: number, y: number, side: number, alpha: number, color: string) {
    const g = this.g;
    g.font = '600 14px Fredoka, system-ui, sans-serif';
    g.textBaseline = 'middle';
    const w = g.measureText(text).width + 16;
    const bx = side > 0 ? x + 22 : x - 22 - w;
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(24,12,4,0.72)';
    g.beginPath(); g.roundRect(bx, y - 12, w, 24, 12); g.fill();
    g.strokeStyle = color; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#fff6e6'; g.textAlign = 'left';
    g.fillText(text, bx + 8, y + 1);
    g.globalAlpha = 1;
  }
  /** depth ticks down the right edge */
  protected ruler(top: number, bottom: number, color = 'rgba(255,240,220,') {
    const g = this.g;
    g.font = '600 11px Fredoka, system-ui, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let m = Math.max(0, Math.ceil(top / 100) * 100); m <= bottom; m += 100) {
      const y = this.yOf(m), big = m % 500 === 0;
      g.fillStyle = color + '0.45)'; g.fillRect(this.w - (big ? 22 : 12), y, big ? 22 : 12, big ? 2 : 1);
      if (big) { g.fillStyle = color + '0.75)'; g.fillText(`${m.toLocaleString('en-US')} m`, this.w - 28, y); }
    }
  }
  protected vignette(strength: number) {
    const g = this.g, w = this.w, h = this.h;
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(5,2,0,${strength})`);
    g.fillStyle = v; g.fillRect(-20, -20, w + 40, h + 40);
  }
}
