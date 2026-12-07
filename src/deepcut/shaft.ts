// Deep Cut: the dig itself, drawn behind everything on a 2D canvas. A cross-section of the ground: sky and
// a wooden headframe at the surface, rock layers that change as you go down (topsoil, clay, sandstone,
// limestone, shale, granite, basalt, then the glow of the deep), the shaft you've cut, the finds you left
// in its wall, and the little drill robot at the bottom.
import type { Tier } from './rarity.ts';

interface Find { depth: number; tier: Tier; label: string; born: number; side: 1 | -1 }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; c: string; r: number }

const LAYERS: [number, string, string][] = [
  // from (m), base colour, speck colour
  [0, '#6b4a2f', '#4e3420'],
  [140, '#9a5b36', '#7a4325'],
  [480, '#c38a52', '#9c6a3a'],
  [950, '#d6c299', '#b5a074'],
  [1550, '#6f6476', '#554b5c'],
  [2250, '#8b8088', '#c9c0c6'],
  [3100, '#3d3742', '#5c5462'],
  [4100, '#4a1f1a', '#ff8a3d'],
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; };
function layerAt(m: number): [string, string] {
  for (let i = LAYERS.length - 1; i >= 0; i--) {
    if (m >= LAYERS[i][0]) {
      const nx = LAYERS[i + 1];
      if (!nx) return [LAYERS[i][1], LAYERS[i][2]];
      // the last 120 m of a layer blend into the next
      const t = Math.max(0, (m - (nx[0] - 120)) / 120);
      return t > 0 ? [mix(LAYERS[i][1], nx[1], t), mix(LAYERS[i][2], nx[2], t)] : [LAYERS[i][1], LAYERS[i][2]];
    }
  }
  return [LAYERS[0][1], LAYERS[0][2]];
}
const hash = (n: number) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

export class Shaft {
  private c: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1;
  depth = 0;            // where the drill is now (m)
  private target = 0;   // where it is going
  private cam = -120;   // camera centre (m)
  private camTo = -120;
  private finds: Find[] = [];
  private bits: Bit[] = [];
  private shake = 0;
  private spin = 0;
  private digging = 0;
  private last = performance.now();
  /** where the shaft runs across the screen (0..1) and where the drill sits down it */
  colX = 0.5;
  rowY = 0.42;
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(c: HTMLCanvasElement) {
    this.c = c;
    this.g = c.getContext('2d')!;
    addEventListener('resize', () => this.size());
    this.size();
    requestAnimationFrame(this.frame);
  }
  private size() {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    this.c.width = Math.round(this.w * this.dpr); this.c.height = Math.round(this.h * this.dpr);
  }
  private get ppm() { return Math.max(0.55, Math.min(1.1, this.h / 720)); } // pixels per metre

  /** start over at the surface (camera above ground for the title) */
  reset(showSky = true) {
    this.depth = this.target = 0;
    this.finds = [];
    this.cam = this.camTo = showSky ? -this.h * 0.18 / this.ppm : 0;
  }
  /** follow the drill */
  follow() { this.camTo = this.target; }
  look(m: number) { this.camTo = m; }
  /** dig `metres` further; resolves when the drill stops */
  dig(metres: number, find?: { tier: Tier; label: string }): Promise<void> {
    this.target = this.depth + metres;
    this.camTo = this.target;
    this.digging = 1;
    const secs = this.calm ? 0.2 : Math.min(2.2, 0.7 + metres / 420);
    const from = this.depth, to = this.target, t0 = performance.now();
    return new Promise((done) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / (secs * 1000));
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.depth = lerp(from, to, e);
        if (t < 1) { requestAnimationFrame(step); return; }
        this.depth = to; this.digging = 0;
        if (find) { this.finds.push({ depth: to, tier: find.tier, label: find.label, born: performance.now(), side: this.finds.length % 2 ? -1 : 1 }); this.burst(to, find.tier.color, 26); }
        this.shake = this.calm ? 0 : 6;
        done();
      };
      step();
    });
  }
  /** dig without the show (replaying a dig already made) */
  jump(metres: number, find?: { tier: Tier; label: string }) {
    this.depth = this.target = this.depth + metres;
    this.camTo = this.cam = this.target;
    if (find) this.finds.push({ depth: this.depth, tier: find.tier, label: find.label, born: 0, side: this.finds.length % 2 ? -1 : 1 });
  }
  bump() { this.shake = this.calm ? 0 : 10; this.burst(this.depth, '#7a6a5a', 18); }

  private colAt(m: number) {
    const base = this.w * this.colX;
    return base + Math.sin(m * 0.0042) * 26 + Math.sin(m * 0.013 + 1.3) * 9;
  }
  private yOf(m: number) { return this.h * this.rowY + (m - this.cam) * this.ppm; }

  private burst(m: number, color: string, n: number) {
    if (this.calm) return;
    const x = this.colAt(m), y = this.yOf(m);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 260;
      this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: 0.6 + Math.random() * 0.7, c: i % 3 ? color : '#fff6e0', r: 1.5 + Math.random() * 3 });
    }
  }

  private frame = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.cam = lerp(this.cam, this.camTo, 1 - Math.exp(-dt * (this.digging ? 7 : 3.2)));
    this.spin += dt * (this.digging ? 30 : 3);
    this.shake *= Math.exp(-dt * 9);
    if (this.digging && !this.calm && Math.random() < 0.9) {
      const x = this.colAt(this.depth), y = this.yOf(this.depth) + 18;
      const [, sp] = layerAt(this.depth + 10);
      for (let i = 0; i < 2; i++) this.bits.push({ x: x + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 300, vy: -80 - Math.random() * 200, life: 0.5 + Math.random() * 0.4, c: sp, r: 1.5 + Math.random() * 2.5 });
    }
    for (const b of this.bits) { b.life -= dt; b.vy += 700 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    this.bits = this.bits.filter((b) => b.life > 0);
    this.draw(now);
    requestAnimationFrame(this.frame);
  };

  private draw(now: number) {
    const g = this.g, w = this.w, h = this.h, ppm = this.ppm;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    g.translate(sx, sy);
    const top = this.cam - (h * this.rowY) / ppm, bottom = top + h / ppm;
    const surfY = this.yOf(0);

    // sky
    if (surfY > -10) {
      const sky = g.createLinearGradient(0, surfY - h, 0, surfY);
      sky.addColorStop(0, '#ffcf8f'); sky.addColorStop(0.6, '#ffe3b8'); sky.addColorStop(1, '#fff1d6');
      g.fillStyle = sky; g.fillRect(-20, -20, w + 40, surfY + 20);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      const sun = { x: w * 0.82, y: surfY - Math.min(h * 0.5, 300) };
      g.beginPath(); g.arc(sun.x, sun.y, 46, 0, Math.PI * 2); g.fillStyle = '#fff4d8'; g.fill();
      g.beginPath(); g.arc(sun.x, sun.y, 70, 0, Math.PI * 2); g.fillStyle = 'rgba(255,244,216,0.35)'; g.fill();
      // far hills
      g.fillStyle = '#e7b47a';
      g.beginPath(); g.moveTo(0, surfY);
      for (let x = 0; x <= w + 40; x += 40) g.lineTo(x, surfY - 40 - Math.sin(x * 0.006 + 1) * 26 - Math.sin(x * 0.017) * 10);
      g.lineTo(w + 40, surfY); g.fill();
      g.fillStyle = '#d99c62';
      g.beginPath(); g.moveTo(0, surfY);
      for (let x = 0; x <= w + 40; x += 30) g.lineTo(x, surfY - 18 - Math.sin(x * 0.01 + 3) * 14);
      g.lineTo(w + 40, surfY); g.fill();
      // clouds
      g.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 337 + now * 0.006 * (i + 1)) % (w + 300)) - 150, cy = surfY - 160 - i * 55 - (i % 2) * 30;
        if (cy < -60) continue;
        for (const [ex, ey, rx, ry] of [[0, 0, 60, 16], [34, -10, 36, 16], [-30, -6, 30, 12]]) { g.beginPath(); g.ellipse(cx + ex, cy + ey, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
      }
    }

    // rock layers: bands every few tens of metres, wavy edges, a shade of the layer's colour each
    const band = 34;
    const b0 = Math.floor(Math.max(0, top) / band), b1 = Math.ceil(bottom / band);
    for (let b = b0; b <= b1; b++) {
      const m = b * band;
      const [base] = layerAt(m);
      const shade = (hash(b) - 0.5) * 0.16;
      g.fillStyle = base;
      g.beginPath();
      const ya = (x: number, mm: number) => this.yOf(mm) + Math.sin(x * 0.011 + mm * 0.3) * 4 + Math.sin(x * 0.031 + mm) * 2;
      g.moveTo(-20, ya(-20, m));
      for (let x = -20; x <= w + 40; x += 30) g.lineTo(x, ya(x, m));
      for (let x = w + 40; x >= -20; x -= 30) g.lineTo(x, ya(x, m + band) + 1);
      g.closePath(); g.fill();
      g.fillStyle = shade > 0 ? `rgba(255,240,220,${shade})` : `rgba(20,10,0,${-shade})`;
      g.fill();
    }
    // specks, pebbles and the odd fossil, fixed to the rock
    const cell = 40;
    const c0 = Math.floor(Math.max(0, top) / cell), c1 = Math.ceil(bottom / cell);
    for (let c = c0; c <= c1; c++) {
      const m = c * cell;
      const [, speck] = layerAt(m);
      const deep = m > 4100;
      for (let i = 0; i < 9; i++) {
        const r = hash(c * 131 + i * 7 + 1), r2 = hash(c * 97 + i * 13 + 5), r3 = hash(c * 53 + i * 3 + 9);
        const x = r * w, y = this.yOf(m + r2 * cell);
        if (Math.abs(x - this.colAt(m)) < 34) continue;
        g.fillStyle = speck;
        g.globalAlpha = deep ? 0.5 + 0.5 * Math.sin(now * 0.002 + i + c) : 0.55;
        if (r3 < 0.7) { g.beginPath(); g.ellipse(x, y, 2 + r3 * 4, 1.5 + r3 * 3, r2 * 3, 0, Math.PI * 2); g.fill(); }
        else if (r3 < 0.95) { g.beginPath(); g.ellipse(x, y, 7 + r2 * 8, 5 + r * 5, r * 3, 0, Math.PI * 2); g.fill(); g.globalAlpha *= 0.5; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - 2, y - 2, 3, 2, 0, 0, Math.PI * 2); g.fill(); }
        else if (m > 300 && m < 3000) this.fossil(x, y, 9 + r2 * 8, speck);
        g.globalAlpha = 1;
      }
    }

    // grass lip at the surface
    if (surfY > -20 && surfY < h + 20) {
      g.fillStyle = '#7fae4f'; g.fillRect(-20, surfY - 6, w + 40, 12);
      g.fillStyle = '#9cc964';
      for (let x = -10; x < w + 20; x += 9) { g.beginPath(); g.moveTo(x, surfY - 4); g.lineTo(x + 3, surfY - 12 - hash(x) * 6); g.lineTo(x + 6, surfY - 4); g.fill(); }
    }

    // the shaft: from the surface to the drill
    const sTop = Math.max(0, top - 10), sBot = Math.min(this.depth, bottom + 10);
    if (sBot > sTop) {
      g.beginPath();
      for (let m = sTop; m <= sBot; m += 6) g.lineTo(this.colAt(m) - 24, this.yOf(m));
      for (let m = sBot; m >= sTop; m -= 6) g.lineTo(this.colAt(m) + 24, this.yOf(m));
      g.closePath();
      g.fillStyle = 'rgba(26,14,6,0.72)'; g.fill();
      g.strokeStyle = 'rgba(255,230,190,0.18)'; g.lineWidth = 3; g.stroke();
      // ladder and lamps
      g.strokeStyle = 'rgba(214,170,110,0.55)'; g.lineWidth = 2;
      g.beginPath();
      for (let m = Math.ceil(sTop / 12) * 12; m <= sBot; m += 12) { const x = this.colAt(m); g.moveTo(x - 9, this.yOf(m)); g.lineTo(x + 9, this.yOf(m)); }
      g.stroke();
      for (let m = Math.ceil(sTop / 90) * 90; m <= sBot - 20; m += 90) {
        const x = this.colAt(m) + 18, y = this.yOf(m);
        const glow = g.createRadialGradient(x, y, 0, x, y, 40);
        glow.addColorStop(0, 'rgba(255,200,110,0.45)'); glow.addColorStop(1, 'rgba(255,200,110,0)');
        g.fillStyle = glow; g.fillRect(x - 40, y - 40, 80, 80);
        g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
      }
    }

    // headframe over the shaft
    if (surfY > -200 && surfY < h + 200) this.headframe(this.colAt(0), surfY, now);

    // finds in the wall
    for (const f of this.finds) {
      const y = this.yOf(f.depth);
      if (y < -60 || y > h + 60) continue;
      const age = Math.min(1, (now - f.born) / 500);
      const x = this.colAt(f.depth) + f.side * 46;
      this.gem(x, y, 13 * (0.6 + 0.4 * age), f.tier, now);
      g.font = '600 13px Fredoka, system-ui, sans-serif';
      g.textAlign = f.side > 0 ? 'left' : 'right'; g.textBaseline = 'middle';
      const tx = x + f.side * 20;
      g.lineWidth = 4; g.strokeStyle = 'rgba(20,10,4,0.75)'; g.globalAlpha = age;
      g.strokeText(f.label, tx, y); g.fillStyle = '#fff4e0'; g.fillText(f.label, tx, y);
      g.globalAlpha = 1;
    }

    // the drill robot
    this.drill(this.colAt(this.depth), this.yOf(this.depth), now);

    for (const b of this.bits) { g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.c; g.fillRect(b.x - b.r / 2, b.y - b.r / 2, b.r, b.r); }
    g.globalAlpha = 1;

    // depth ruler
    g.font = '600 11px Fredoka, system-ui, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let m = Math.max(0, Math.ceil(top / 100) * 100); m <= bottom; m += 100) {
      const y = this.yOf(m), big = m % 500 === 0;
      g.fillStyle = 'rgba(255,240,220,0.45)'; g.fillRect(w - (big ? 22 : 12), y, big ? 22 : 12, big ? 2 : 1);
      if (big) { g.fillStyle = 'rgba(255,240,220,0.7)'; g.fillText(`${m.toLocaleString('en-US')} m`, w - 28, y); }
    }
    // deep glow vignette
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(10,4,0,${Math.min(0.55, 0.18 + Math.max(0, this.cam) / 6000)})`);
    g.fillStyle = v; g.fillRect(-20, -20, w + 40, h + 40);
  }

  private fossil(x: number, y: number, r: number, c: string) {
    const g = this.g;
    g.strokeStyle = c; g.lineWidth = 1.6; g.globalAlpha = 0.6;
    g.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.25) { const rr = (r * a) / (Math.PI * 5); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.stroke();
  }

  gem(x: number, y: number, s: number, tier: Tier, now: number) {
    const g = this.g;
    if (tier.id === 'pebble') {
      g.fillStyle = tier.color; g.beginPath(); g.ellipse(x, y, s, s * 0.75, 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(x - s * 0.3, y - s * 0.3, s * 0.35, s * 0.22, 0.3, 0, Math.PI * 2); g.fill();
      return;
    }
    const glow = g.createRadialGradient(x, y, 0, x, y, s * 2.6);
    glow.addColorStop(0, tier.color + '88'); glow.addColorStop(1, tier.color + '00');
    g.fillStyle = glow; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6);
    g.fillStyle = tier.color;
    g.beginPath(); g.moveTo(x - s, y - s * 0.35); g.lineTo(x - s * 0.5, y - s * 0.85); g.lineTo(x + s * 0.5, y - s * 0.85); g.lineTo(x + s, y - s * 0.35); g.lineTo(x, y + s); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.moveTo(x - s, y - s * 0.35); g.lineTo(x - s * 0.5, y - s * 0.85); g.lineTo(x, y - s * 0.35); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath(); g.moveTo(x, y - s * 0.35); g.lineTo(x + s, y - s * 0.35); g.lineTo(x, y + s); g.closePath(); g.fill();
    const tw = 0.5 + 0.5 * Math.sin(now * 0.004 + x);
    g.fillStyle = `rgba(255,255,255,${0.5 + tw * 0.5})`;
    g.beginPath(); g.moveTo(x + s * 0.6, y - s * 1.3); g.lineTo(x + s * 0.7, y - s * 1.05); g.lineTo(x + s * 0.95, y - s * 0.95); g.lineTo(x + s * 0.7, y - s * 0.85); g.lineTo(x + s * 0.6, y - s * 0.6); g.lineTo(x + s * 0.5, y - s * 0.85); g.lineTo(x + s * 0.25, y - s * 0.95); g.lineTo(x + s * 0.5, y - s * 1.05); g.closePath(); g.fill();
  }

  private headframe(x: number, y: number, now: number) {
    const g = this.g;
    g.strokeStyle = '#7a4a26'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 46, y - 2); g.lineTo(x - 8, y - 96); g.moveTo(x + 46, y - 2); g.lineTo(x + 8, y - 96);
    g.moveTo(x - 32, y - 36); g.lineTo(x + 32, y - 36); g.moveTo(x - 20, y - 66); g.lineTo(x + 20, y - 66); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(x - 32, y - 36); g.lineTo(x + 20, y - 66); g.moveTo(x + 32, y - 36); g.lineTo(x - 20, y - 66); g.stroke();
    // wheel
    const a = now * 0.001 * (this.digging ? 6 : 0.4);
    g.fillStyle = '#5a3418'; g.beginPath(); g.arc(x, y - 100, 16, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#e8b56a'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 100, 13, 0, Math.PI * 2); g.stroke();
    g.beginPath(); for (let i = 0; i < 4; i++) { const t = a + (i * Math.PI) / 2; g.moveTo(x, y - 100); g.lineTo(x + Math.cos(t) * 13, y - 100 + Math.sin(t) * 13); } g.stroke();
    // cable down the shaft to the drill
    g.strokeStyle = 'rgba(40,24,12,0.8)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x + 13, y - 100); g.lineTo(x + 13, Math.min(this.h + 10, this.yOf(this.depth) - 26)); g.stroke();
    // flag
    g.strokeStyle = '#5a3418'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 116); g.lineTo(x, y - 140); g.stroke();
    g.fillStyle = '#e2553a'; g.beginPath(); g.moveTo(x, y - 140); g.lineTo(x + 20 + Math.sin(now * 0.005) * 2, y - 134); g.lineTo(x, y - 128); g.fill();
    // a crate and a pick
    g.fillStyle = '#b87a3e'; g.fillRect(x - 96, y - 22, 26, 20); g.strokeStyle = '#7a4a26'; g.lineWidth = 2; g.strokeRect(x - 96, y - 22, 26, 20);
    g.beginPath(); g.moveTo(x - 96, y - 22); g.lineTo(x - 70, y - 2); g.stroke();
  }

  private drill(x: number, y: number, now: number) {
    const g = this.g;
    const bob = this.digging ? Math.sin(now * 0.05) * 1.5 : Math.sin(now * 0.003) * 2;
    g.save(); g.translate(x, y - 14 + bob);
    // headlamp beam
    const beam = g.createRadialGradient(0, 10, 0, 0, 30, 70);
    beam.addColorStop(0, 'rgba(255,230,160,0.4)'); beam.addColorStop(1, 'rgba(255,230,160,0)');
    g.fillStyle = beam; g.beginPath(); g.moveTo(-6, 0); g.lineTo(-40, 70); g.lineTo(40, 70); g.lineTo(6, 0); g.fill();
    // body
    g.fillStyle = '#f08a2e'; g.beginPath(); g.roundRect(-17, -22, 34, 28, 10); g.fill();
    g.fillStyle = '#ffb85c'; g.beginPath(); g.roundRect(-13, -19, 26, 9, 5); g.fill();
    g.fillStyle = '#4b2a14'; g.beginPath(); g.arc(-6, -4, 3.2, 0, Math.PI * 2); g.arc(6, -4, 3.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-5, -5, 1.1, 0, Math.PI * 2); g.arc(7, -5, 1.1, 0, Math.PI * 2); g.fill();
    // lamp on top
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(0, -24, 4, 0, Math.PI * 2); g.fill();
    // drill bit, spinning stripes
    g.fillStyle = '#c9ccd4';
    g.beginPath(); g.moveTo(-13, 6); g.lineTo(13, 6); g.lineTo(0, 30); g.closePath(); g.fill();
    g.save(); g.clip();
    g.strokeStyle = '#7d828f'; g.lineWidth = 3;
    const off = (this.spin * 6) % 10;
    for (let i = -2; i < 5; i++) { const yy = 6 + i * 10 + off; g.beginPath(); g.moveTo(-14, yy); g.lineTo(14, yy - 6); g.stroke(); }
    g.restore();
    g.restore();
  }
}
