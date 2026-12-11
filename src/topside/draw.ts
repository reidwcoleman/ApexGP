// Topside: drawing the tower, the climbers and the race HUD on a 2D canvas.
import { type Course, type Plat, THEMES, platX, blinkState, laserOn, windAt, sectionAt, metres, rng } from './course.ts';
import { type Body, Crumbles, HALF, TALL } from './body.ts';

export interface Climber {
  id: string;
  name: string;
  color: string;
  b: Body;
  me?: boolean;
  done?: number; // finish time (s)
  bot?: boolean;
}

interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number; g: number }

const mix = (a: string, b: string, t: number) => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Painter {
  readonly cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private c: Course | null = null;
  private backs: HTMLCanvasElement[] = [];
  private bits: Bit[] = [];
  camX = 480;
  camY = -300;
  scale = 1;
  private w = 0;
  private h = 0;
  private dpr = 1;
  lean: boolean;
  shake = 0;
  private flashT = 0;
  private flashText = '';
  private flashSub = '';
  private lightning = 0;

  constructor(cv: HTMLCanvasElement, lean: boolean) {
    this.cv = cv;
    this.lean = lean;
    this.g = cv.getContext('2d', { alpha: false })!;
    this.backs = THEMES.map((_, i) => this.backdrop(i));
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setCourse(c: Course) { this.c = c; this.bits = []; }

  resize() {
    this.dpr = Math.min(this.lean ? 1 : 2, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    this.cv.width = Math.round(this.w * this.dpr);
    this.cv.height = Math.round(this.h * this.dpr);
    this.cv.style.width = this.w + 'px';
    this.cv.style.height = this.h + 'px';
    this.scale = this.h / 760;
    if (this.w / this.scale < 560) this.scale = this.w / 560;
  }

  get viewW() { return this.w / this.scale; }
  get viewH() { return this.h / this.scale; }

  /** follow a climber (or look at a spot) */
  follow(x: number, y: number, dt: number, snap = false) {
    const c = this.c;
    const tx = c && this.viewW >= c.W + 60 ? c.W / 2 : clamp(x, (this.viewW / 2) - 30, (c?.W ?? 960) - this.viewW / 2 + 30);
    const ty = y - this.viewH * 0.12;
    const k = snap ? 1 : 1 - Math.exp(-dt * 6);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
  }

  flash(text: string, sub = '') { this.flashT = 2.6; this.flashText = text; this.flashSub = sub; }

  // ---- effects ------------------------------------------------------------------------------------
  puff(x: number, y: number, n: number, c = 'rgba(255,255,255,0.8)', spread = 120, up = 60) {
    if (this.lean) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI;
      this.bits.push({ x, y, vx: Math.cos(a) * spread * (0.4 + Math.random()), vy: -Math.sin(a) * up * Math.random() - 10, life: 0, max: 0.35 + Math.random() * 0.3, c, r: 3 + Math.random() * 4, g: 120 });
    }
  }
  sparks(x: number, y: number, c: string, n = 16) {
    if (this.lean) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 320;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.4 + Math.random() * 0.4, c, r: 2 + Math.random() * 2.5, g: 500 });
    }
  }
  confetti(x: number, y: number) {
    const cs = ['#ff4f9e', '#ffd23f', '#2ec4d6', '#4cb963', '#a45cf2', '#ff6b4a'];
    for (let i = 0; i < (this.lean ? 60 : 140); i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 300 + Math.random() * 600;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.6 + Math.random() * 1.4, c: cs[i % cs.length], r: 3 + Math.random() * 3, g: 520 });
    }
  }
  strike() { this.lightning = 0.35; }

  // ---- the frame ----------------------------------------------------------------------------------
  frame(t: number, dt: number, who: Climber[], cr: Crumbles, hud: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    const g = this.g, c = this.c;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.sky(t);
    if (!c) { hud(g, this.w, this.h); return; }
    const sh = this.shake > 0 ? this.shake * 8 : 0;
    this.shake = Math.max(0, this.shake - dt * 3);
    g.save();
    g.translate(this.w / 2 + (Math.random() - 0.5) * sh, this.h / 2 + (Math.random() - 0.5) * sh);
    g.scale(this.scale, this.scale);
    g.translate(-this.camX, -this.camY);
    const top = this.camY - this.viewH / 2 - 80, bot = this.camY + this.viewH / 2 + 80;

    this.pillars(top, bot);
    // platforms
    for (const p of c.plats) {
      if (p.y < top || p.y > bot + 40) continue;
      if (p.floor) this.floor(p, t);
      else this.plat(p, t, cr);
    }
    this.finish(t);
    for (const l of c.lasers) {
      if (l.y < top || l.y > bot) continue;
      this.laser(l.x, l.y, l.w, laserOn(l, t), t, THEMES[c.sections[l.sec]?.theme ?? 4].plat[1]);
    }
    // climbers: others, then me on top
    for (const k of who) if (!k.me) this.climber(k, t, false);
    for (const k of who) if (k.me) this.climber(k, t, true);
    this.particles(dt);
    this.weather(t, top, bot);
    g.restore();

    if (this.lightning > 0) {
      g.fillStyle = `rgba(230,240,255,${this.lightning * 1.6})`;
      g.fillRect(0, 0, this.w, this.h);
      this.lightning -= dt;
    }
    this.offscreen(who);
    if (this.flashT > 0) this.banner(dt);
    hud(g, this.w, this.h);
  }

  private sky(t: number) {
    const g = this.g, c = this.c;
    let i = 0, f = 0;
    if (c) {
      const y = this.camY;
      i = sectionAt(c, y);
      const s = c.sections[i];
      // blend into the next theme over the top fifth of each section
      f = clamp((s.y0 - y) / (s.y0 - s.y1), 0, 1);
      f = clamp((f - 0.8) / 0.2, 0, 1);
    }
    const th = c ? c.sections[i].theme : 0;
    const nx = c && c.sections[i + 1] ? c.sections[i + 1].theme : th;
    const atTop = c && this.camY < c.topY + 200;
    const A = THEMES[th].sky, B = THEMES[nx].sky;
    let top = mix(A[0], B[0], f), low = mix(A[1], B[1], f);
    if (atTop) { top = '#0b1030'; low = '#3a2a6a'; }
    const gr = g.createLinearGradient(0, 0, 0, this.h);
    gr.addColorStop(0, top); gr.addColorStop(1, low);
    g.fillStyle = gr;
    g.fillRect(0, 0, this.w, this.h);
    if (!c) { g.drawImage(this.backs[0], 0, this.h - this.backs[0].height * (this.w / this.backs[0].width), this.w, this.backs[0].height * (this.w / this.backs[0].width)); return; }
    // far backdrop: sinks as you climb, crossfades between themes
    const draw = (k: number, a: number) => {
      if (a <= 0.01) return;
      const im = this.backs[c.sections[k].theme];
      const s = c.sections[k];
      const prog = clamp((s.y0 - this.camY) / (s.y0 - s.y1), -0.2, 1.2);
      const sc = Math.max(this.w / im.width, (this.h * 0.75) / im.height);
      const iw = im.width * sc, ih = im.height * sc;
      const y = this.h - ih + prog * ih * 0.45;
      g.globalAlpha = a;
      g.drawImage(im, (this.w - iw) / 2 + (this.camX - 480) * -0.05, y, iw, ih);
      g.globalAlpha = 1;
    };
    draw(i, 1 - f);
    if (f > 0 && c.sections[i + 1]) draw(i + 1, f);
    if (atTop || THEMES[th].sky[0] === '#1a0b3d') this.stars(t);
  }

  private stars(t: number) {
    const g = this.g, r = rng(9);
    g.fillStyle = '#fff';
    for (let i = 0; i < 90; i++) {
      const x = r() * this.w, y = ((r() * this.h + (this.camY * -0.02)) % this.h + this.h) % this.h;
      g.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * (0.5 + r()) + i));
      g.fillRect(x, y, 1.6, 1.6);
    }
    g.globalAlpha = 1;
  }

  /** a wide silhouette scene for each theme, drawn once */
  private backdrop(th: number): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = 1600; cv.height = 640;
    const g = cv.getContext('2d')!;
    const r = rng(31 + th * 7);
    const W = cv.width, H = cv.height;
    const layer = (col: string, base: number, amp: number, step: number, fn: (x: number) => number) => {
      g.fillStyle = col;
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += step) g.lineTo(x, base - fn(x) * amp);
      g.lineTo(W, H); g.closePath(); g.fill();
    };
    if (th === 0) { // base camp: hills and pines
      layer('#8fd0a0', 380, 90, 20, (x) => Math.sin(x * 0.004) * 0.6 + Math.sin(x * 0.011 + 1) * 0.4 + 1);
      layer('#5fae6e', 460, 70, 16, (x) => Math.sin(x * 0.006 + 2) * 0.5 + Math.sin(x * 0.017) * 0.3 + 1);
      g.fillStyle = '#2f7a46';
      for (let i = 0; i < 70; i++) { const x = r() * W, y = 470 + r() * 120, s = 22 + r() * 34; g.beginPath(); g.moveTo(x, y - s * 2.2); g.lineTo(x - s * 0.6, y); g.lineTo(x + s * 0.6, y); g.fill(); }
      layer('#3f8f55', 590, 30, 20, (x) => Math.sin(x * 0.01) + 1);
    } else if (th === 1) { // scaffold: a city at golden hour, cranes
      g.fillStyle = 'rgba(255,200,140,0.6)';
      for (let x = 0; x < W;) { const w = 40 + r() * 70, h = 120 + r() * 260; g.fillRect(x, H - h - 80, w, h + 80); x += w + r() * 10; }
      g.fillStyle = '#b8684a';
      for (let x = 0; x < W;) { const w = 50 + r() * 90, h = 80 + r() * 220; g.fillRect(x, H - h, w, h); g.fillStyle = 'rgba(255,230,160,0.5)'; for (let wy = H - h + 10; wy < H - 10; wy += 16) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (r() < 0.35) g.fillRect(wx, wy, 5, 7); g.fillStyle = '#b8684a'; x += w + r() * 8; }
      g.strokeStyle = '#6a3a2a'; g.lineWidth = 6;
      for (let i = 0; i < 3; i++) { const x = 300 + i * 520 + r() * 100, y = 140 + r() * 60; g.beginPath(); g.moveTo(x, H); g.lineTo(x, y); g.lineTo(x + 260, y); g.moveTo(x - 60, y); g.lineTo(x, y); g.stroke(); g.beginPath(); g.moveTo(x + 220, y); g.lineTo(x + 220, y + 120); g.stroke(); }
    } else if (th === 2) { // cloudline: a sea of clouds
      for (let k = 0; k < 3; k++) {
        g.fillStyle = ['#ffffff', '#f3f0ff', '#e6f3ff'][k];
        for (let i = 0; i < 30; i++) { const x = r() * W, y = 360 + k * 90 + r() * 60, s = 60 + r() * 90; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill(); }
        g.fillRect(0, 400 + k * 90, W, H);
      }
    } else if (th === 3) { // frostbite: snowy peaks
      const peaks = (col: string, snow: string, base: number, n: number, hgt: number) => {
        for (let i = 0; i < n; i++) {
          const x = (i / n) * W + r() * 80 - 40, w = 220 + r() * 220, h = hgt * (0.6 + r() * 0.5);
          g.fillStyle = col; g.beginPath(); g.moveTo(x - w / 2, base); g.lineTo(x, base - h); g.lineTo(x + w / 2, base); g.fill();
          g.fillStyle = snow; g.beginPath(); g.moveTo(x - w * 0.14, base - h * 0.72); g.lineTo(x, base - h); g.lineTo(x + w * 0.14, base - h * 0.72); g.lineTo(x + w * 0.05, base - h * 0.66); g.lineTo(x - w * 0.04, base - h * 0.74); g.fill();
        }
      };
      peaks('#7fa8cf', '#f4fbff', 520, 9, 360);
      peaks('#4f7ea8', '#e6f4ff', 640, 7, 300);
    } else if (th === 4) { // neon heights: a city at night
      for (let x = 0; x < W;) {
        const w = 40 + r() * 80, h = 140 + r() * 360;
        g.fillStyle = '#140a2e'; g.fillRect(x, H - h, w, h);
        const hue = ['#ff3df2', '#3df2ff', '#ffd23f'][Math.floor(r() * 3)];
        g.fillStyle = hue; g.fillRect(x, H - h, w, 3);
        g.globalAlpha = 0.7;
        for (let wy = H - h + 12; wy < H - 6; wy += 14) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (r() < 0.3) { g.fillStyle = r() < 0.6 ? '#ffe9a8' : hue; g.fillRect(wx, wy, 4, 6); }
        g.globalAlpha = 1;
        x += w + 4 + r() * 10;
      }
    } else { // stormcap: towering dark clouds over a peak
      g.fillStyle = '#2c3446';
      g.beginPath(); g.moveTo(200, H); g.lineTo(800, 120); g.lineTo(1400, H); g.fill();
      g.fillStyle = '#dfe6f2'; g.beginPath(); g.moveTo(690, 260); g.lineTo(800, 120); g.lineTo(910, 260); g.lineTo(850, 240); g.lineTo(800, 270); g.lineTo(750, 235); g.fill();
      for (let i = 0; i < 40; i++) { const v = 38 + r() * 34; g.fillStyle = `rgba(${v | 0},${(v + 7) | 0},${(v + 22) | 0},0.92)`; const x = r() * W, y = 380 + r() * 260, s = 70 + r() * 110; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill(); }
    }
    return cv;
  }

  private pillars(top: number, bot: number) {
    const g = this.g, c = this.c!;
    const th = THEMES[c.sections[sectionAt(c, this.camY)].theme];
    for (const side of [0, 1]) {
      const x = side ? c.W : -60;
      const gr = g.createLinearGradient(x, 0, x + 60, 0);
      gr.addColorStop(side ? 0 : 1, th.plat[2]);
      gr.addColorStop(side ? 1 : 0, mix(th.plat[2], '#000000', 0.4));
      g.fillStyle = gr;
      g.fillRect(x, top, 60, bot - top);
      // bolts / bands
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let y = Math.floor(top / 120) * 120; y < bot; y += 120) g.fillRect(x, y, 60, 8);
      g.fillStyle = th.plat[1];
      g.fillRect(side ? c.W : -6, top, 6, bot - top);
    }
  }

  private plat(p: Plat, t: number, cr: Crumbles) {
    const g = this.g, c = this.c!;
    const th = THEMES[c.sections[p.sec].theme];
    const bs = blinkState(p, t);
    const cs = cr.state(p, t);
    let x = platX(p, t);
    let y = p.y;
    let a = 1;
    if (p.kind === 'blink') {
      if (!bs.solid) a = 0.16;
      else if (bs.warn > 0) a = 0.55 + 0.45 * (Math.sin(t * 40) > 0 ? 1 : 0);
    }
    if (p.kind === 'crumble') {
      if (!cs.solid) { a = Math.max(0, 1 - cs.gone * 3); y += cs.gone * cs.gone * 500; if (cs.gone > Crumbles.BACK - 0.4) { a = (cs.gone - (Crumbles.BACK - 0.4)) / 0.4 * 0.6; y = p.y; } }
      else if (cs.shake > 0) x += Math.sin(t * 70) * 2.5 * cs.shake;
    }
    if (a <= 0.01) return;
    g.globalAlpha = a;
    const h = 18;
    const [base, lip, edge] = th.plat;
    if (p.kind === 'cloud') {
      const n = Math.max(2, Math.round(p.w / 34));
      const puffs = () => { g.beginPath(); for (let i = 0; i < n; i++) { const cx = x + (i + 0.5) * (p.w / n), r = p.w / n * 0.62; g.moveTo(cx + r, y + 6); g.arc(cx, y + 6, r, 0, Math.PI * 2); } };
      g.fillStyle = '#9fb6dd'; g.save(); g.translate(0, 4); puffs(); g.fill(); g.restore();
      g.fillStyle = '#ffffff'; puffs(); g.fill();
      g.strokeStyle = 'rgba(80,110,170,0.5)'; g.lineWidth = 1.5; puffs(); g.stroke();
      g.fillStyle = '#ffffff'; g.fillRect(x + 6, y + 2, p.w - 12, 10);
    } else if (p.kind === 'bounce') {
      g.fillStyle = '#3a3f4f'; this.rr(x + 6, y + 6, p.w - 12, 14, 4); g.fill();
      g.strokeStyle = '#c9ced8'; g.lineWidth = 3; g.beginPath();
      for (let i = 0; i <= 6; i++) { const sx = x + 14 + (p.w - 28) * (i / 6); g.lineTo(sx, y + (i % 2 ? 2 : 12)); }
      g.stroke();
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      g.fillStyle = mix('#ff3d7f', '#ff8ab4', pulse); this.rr(x, y - 6, p.w, 10, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(x + 8, y - 4, p.w - 16, 2);
    } else {
      // body
      const body = p.kind === 'ice' ? '#a9e6ff' : p.kind === 'crumble' ? mix(base, '#8a6a4a', 0.35) : base;
      g.fillStyle = edge; this.rr(x, y, p.w, h + 3, 6); g.fill();
      g.fillStyle = body; this.rr(x, y, p.w, h, 6); g.fill();
      g.strokeStyle = 'rgba(20,18,50,0.45)'; g.lineWidth = 1.5; this.rr(x, y - 2, p.w, h + 5, 6); g.stroke();
      g.fillStyle = p.kind === 'ice' ? '#f4fdff' : lip; this.rr(x, y - 2, p.w, 7, 4); g.fill();
      if (th === THEMES[4] && p.kind !== 'ice') { g.shadowColor = lip; g.shadowBlur = this.lean ? 0 : 12; g.fillRect(x + 2, y - 1, p.w - 4, 3); g.shadowBlur = 0; }
      if (p.kind === 'crumble') {
        g.strokeStyle = 'rgba(40,20,10,0.55)'; g.lineWidth = 1.5; g.beginPath();
        for (let i = 1; i < p.w / 26; i++) { const cx = x + i * 26; g.moveTo(cx, y + 5); g.lineTo(cx - 5, y + 10); g.lineTo(cx + 2, y + h); }
        g.stroke();
      } else if (p.kind === 'belt') {
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 4, y + 6, p.w - 8, 9);
        g.fillStyle = 'rgba(255,255,255,0.75)';
        const d = Math.sign(p.belt!), off = ((t * p.belt!) % 18 + 18) % 18;
        for (let cx = x + 6 + off; cx < x + p.w - 10; cx += 18) { g.beginPath(); g.moveTo(cx, y + 7); g.lineTo(cx + 5 * d, y + 10.5); g.lineTo(cx, y + 14); g.fill(); }
      } else if (p.kind === 'ice') {
        g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(x + 10, y + 6, p.w * 0.3, 2); g.fillRect(x + p.w * 0.55, y + 10, p.w * 0.2, 2);
        g.fillStyle = '#d8f6ff';
        for (let ix = x + 10; ix < x + p.w - 10; ix += 22) { g.beginPath(); g.moveTo(ix, y + h); g.lineTo(ix + 4, y + h + 10 + ((ix * 7) % 9)); g.lineTo(ix + 8, y + h); g.fill(); }
      } else if (p.kind === 'move') {
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.beginPath(); g.moveTo(x + 8, y + 9); g.lineTo(x + 14, y + 5); g.lineTo(x + 14, y + 13); g.fill();
        g.beginPath(); g.moveTo(x + p.w - 8, y + 9); g.lineTo(x + p.w - 14, y + 5); g.lineTo(x + p.w - 14, y + 13); g.fill();
      } else if (p.kind === 'blink') {
        g.strokeStyle = lip; g.lineWidth = 2; g.setLineDash([6, 5]); this.rr(x + 3, y + 3, p.w - 6, h - 6, 4); g.stroke(); g.setLineDash([]);
      } else if (th === THEMES[1]) {
        g.strokeStyle = 'rgba(90,50,0,0.4)'; g.lineWidth = 2; g.beginPath();
        for (let cx = x + 8; cx < x + p.w - 14; cx += 16) { g.moveTo(cx, y + 6); g.lineTo(cx + 12, y + h - 2); }
        g.stroke();
      } else if (th === THEMES[0]) {
        g.fillStyle = 'rgba(60,30,10,0.35)'; for (let cx = x + 22; cx < x + p.w - 6; cx += 30) g.fillRect(cx, y + 5, 2, h - 6);
      }
    }
    g.globalAlpha = 1;
  }

  private floor(p: Plat, t: number) {
    const g = this.g, c = this.c!;
    const th = THEMES[c.sections[p.sec].theme];
    const [base, lip, edge] = th.plat;
    const y = p.y;
    g.fillStyle = edge; g.fillRect(-60, y, c.W + 120, 40);
    g.fillStyle = p.y === 0 ? '#6a4a2a' : base; g.fillRect(0, y, c.W, 34);
    g.fillStyle = p.y === 0 ? '#6fcf4a' : lip; g.fillRect(0, y - 3, c.W, 9);
    // hazard trim
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 0; x < c.W; x += 40) g.fillRect(x, y + 30, 20, 6);
    if (p.y === 0) {
      this.sign(c.W / 2, y + 110, 'START', 'Race to the top!', '#ff4f9e');
      return;
    }
    const i = c.sections.findIndex((s) => s.y1 === p.y);
    if (i >= 0 && i < c.sections.length - 1) {
      const next = THEMES[c.sections[i + 1].theme];
      // a checkpoint flag on each side, and the summit's name painted on the floor
      for (const fx of [70, c.W - 70]) this.flag(fx, y, next.plat[1], t);
      g.textAlign = 'center';
      g.font = '400 21px "Lilita One", system-ui';
      // (dark letters on the pale floors: clouds and ice)
      const pale = parseInt(base.slice(1, 3), 16) + parseInt(base.slice(3, 5), 16) + parseInt(base.slice(5, 7), 16) > 560;
      g.fillStyle = pale ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.35)';
      g.fillText(`SUMMIT ${i + 1}  ·  NEXT: ${next.name.toUpperCase()}`, c.W / 2 + 1.5, y + 26.5);
      g.fillStyle = pale ? '#2a3a66' : '#fff';
      g.fillText(`SUMMIT ${i + 1}  ·  NEXT: ${next.name.toUpperCase()}`, c.W / 2, y + 25);
    }
  }

  private finish(t: number) {
    const g = this.g, c = this.c!;
    const y = c.topY, x = c.flagX;
    // a trophy plinth and a big flag
    g.fillStyle = '#ffd23f'; this.rr(x - 70, y - 26, 140, 26, 6); g.fill();
    g.fillStyle = '#e0a800'; g.fillRect(x - 70, y - 8, 140, 8);
    g.fillStyle = '#4a3a10'; g.font = '900 15px "Lilita One", system-ui'; g.textAlign = 'center'; g.fillText('FINISH', x, y - 8);
    g.fillStyle = '#ddd'; g.fillRect(x - 3, y - 260, 6, 234);
    const wave = Math.sin(t * 5) * 6;
    g.fillStyle = '#111';
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) {
      g.fillStyle = (r + k) % 2 ? '#111' : '#fff';
      g.beginPath();
      const x0 = x + 3 + k * 20, y0 = y - 258 + r * 18 + Math.sin(t * 5 + k * 0.7) * 4;
      g.rect(x0, y0, 20, 18); g.fill();
    }
    void wave;
    this.sign(x, y - 320, 'THE TOP', 'First one here wins', '#ffd23f');
  }

  private flag(x: number, y: number, col: string, t: number) {
    const g = this.g;
    g.fillStyle = '#e8e8ef'; g.fillRect(x - 2, y - 90, 4, 90);
    g.fillStyle = col === '#ffffff' ? '#7ec6ff' : col;
    g.beginPath(); g.moveTo(x + 2, y - 88);
    g.quadraticCurveTo(x + 22, y - 80 + Math.sin(t * 6) * 4, x + 44, y - 76);
    g.lineTo(x + 2, y - 62); g.fill();
  }

  private sign(x: number, y: number, big: string, small: string, col: string) {
    const g = this.g;
    g.textAlign = 'center';
    g.font = '400 44px "Lilita One", system-ui';
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeText(big, x, y);
    g.fillStyle = col; g.fillText(big, x, y);
    g.font = '600 18px Fredoka, system-ui';
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4;
    g.strokeText(small, x, y + 26); g.fillText(small, x, y + 26);
  }

  private laser(x: number, y: number, w: number, s: { on: boolean; warn: number }, t: number, col: string) {
    const g = this.g;
    const c = col === '#ffffff' ? '#ff3d5a' : col === '#ffd23f' ? '#ff3d5a' : col;
    // emitters
    g.fillStyle = '#2a2a35';
    this.rr(x - 12, y - 10, 14, 20, 4); g.fill();
    this.rr(x + w - 2, y - 10, 14, 20, 4); g.fill();
    g.fillStyle = s.on ? c : s.warn > 0 && Math.sin(t * 30) > 0 ? c : '#555';
    g.fillRect(x - 2, y - 4, 4, 8); g.fillRect(x + w - 2, y - 4, 4, 8);
    if (s.on) {
      g.save();
      if (!this.lean) { g.shadowColor = c; g.shadowBlur = 18; }
      g.fillStyle = c; g.globalAlpha = 0.85 + Math.sin(t * 50) * 0.15;
      g.fillRect(x, y - 3, w, 6);
      g.fillStyle = '#fff'; g.fillRect(x, y - 1, w, 2);
      g.restore();
    } else if (s.warn > 0) {
      g.fillStyle = c; g.globalAlpha = 0.25 * s.warn; g.fillRect(x, y - 1, w, 2); g.globalAlpha = 1;
    }
  }

  private climber(k: Climber, t: number, me: boolean) {
    const g = this.g, b = k.b;
    const run = b.ground && Math.abs(b.vx) > 30;
    const sq = b.land * 0.22 - (!b.ground ? clamp(-b.vy / 3000, -0.12, 0.18) : 0);
    const w = HALF * 2 * (1 + sq), h = TALL * (1 - sq);
    const x = b.x, y = b.y;
    const bob = run ? Math.abs(Math.sin(t * 16)) * 2 : 0;
    g.save();
    if (!me) g.globalAlpha = 0.9;
    // shadow on the ground
    if (b.ground) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x, y + 1, w * 0.55, 4, 0, 0, Math.PI * 2); g.fill(); }
    // feet
    g.fillStyle = mix(k.color, '#000000', 0.45);
    const fo = run ? Math.sin(t * 16) * 5 : 0;
    g.beginPath(); g.ellipse(x - 7 + fo, y - 3, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + 7 - fo, y - 3, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
    // body
    const top = y - h - bob;
    g.fillStyle = mix(k.color, '#000000', 0.3);
    this.rr(x - w / 2 - 1.5, top - 1.5, w + 3, h - 2 + 3, w / 2 + 1.5); g.fill();
    const gr = g.createLinearGradient(x - w / 2, top, x + w / 2, top + h);
    gr.addColorStop(0, mix(k.color, '#ffffff', 0.25)); gr.addColorStop(1, k.color);
    g.fillStyle = gr;
    this.rr(x - w / 2, top, w, h - 2, w / 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.ellipse(x - w * 0.18, top + h * 0.22, w * 0.14, h * 0.12, -0.3, 0, Math.PI * 2); g.fill();
    // face
    const f = b.face, ex = x + f * 5, ey = top + h * 0.34;
    const blink = Math.sin(t * 1.3 + k.name.length) > 0.985;
    g.fillStyle = '#fff';
    for (const dx of [-5.5, 5.5]) { g.beginPath(); g.ellipse(ex + dx, ey, 4.6, blink ? 1 : 5.6, 0, 0, Math.PI * 2); g.fill(); }
    if (!blink) {
      g.fillStyle = '#141420';
      const ly = b.vy > 400 ? 2.2 : b.vy < -200 ? -2 : 0;
      for (const dx of [-5.5, 5.5]) { g.beginPath(); g.arc(ex + dx + f * 1.6, ey + ly, 2.4, 0, Math.PI * 2); g.fill(); }
    }
    // a scared mouth when falling far, otherwise a smile
    g.strokeStyle = '#141420'; g.lineWidth = 1.8;
    if (b.vy > 900) { g.fillStyle = '#141420'; g.beginPath(); g.ellipse(ex, ey + 10, 3, 4, 0, 0, Math.PI * 2); g.fill(); }
    else { g.beginPath(); g.arc(ex, ey + 6, 4, 0.2, Math.PI - 0.2); g.stroke(); }
    if (b.stun > 0) {
      g.fillStyle = '#ffd23f';
      for (let i = 0; i < 3; i++) { const a = t * 8 + i * 2.1; g.beginPath(); g.arc(x + Math.cos(a) * 16, top - 6 + Math.sin(a) * 4, 3, 0, Math.PI * 2); g.fill(); }
    }
    const crowned = k.done !== undefined;
    if (crowned) this.crown(x, top - 1);
    g.globalAlpha = 1;
    // name tag (above the crown once they've finished)
    const ty = top - (crowned ? 40 : 26);
    g.font = '700 13px Fredoka, system-ui'; g.textAlign = 'center';
    const label = me ? 'YOU' : k.name;
    const tw = g.measureText(label).width + 12;
    g.fillStyle = me ? '#ffffff' : 'rgba(10,12,30,0.6)';
    this.rr(x - tw / 2, ty, tw, 18, 9); g.fill();
    g.fillStyle = me ? '#141420' : '#ffffff';
    g.fillText(label, x, ty + 13);
    g.restore();
  }

  private crown(x: number, y: number) {
    const g = this.g;
    g.fillStyle = '#ffd23f'; g.strokeStyle = '#a07800'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x - 12, y - 12); g.lineTo(x - 5, y - 6); g.lineTo(x, y - 14); g.lineTo(x + 5, y - 6); g.lineTo(x + 12, y - 12); g.lineTo(x + 10, y); g.closePath(); g.fill(); g.stroke();
  }

  private particles(dt: number) {
    const g = this.g;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const p = this.bits[i];
      p.life += dt;
      if (p.life >= p.max) { this.bits.splice(i, 1); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = 1 - p.life / p.max;
      g.fillStyle = p.c;
      g.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
    }
    g.globalAlpha = 1;
  }

  private weather(t: number, top: number, bot: number) {
    const g = this.g, c = this.c!;
    const th = c.sections[sectionAt(c, this.camY)].theme;
    const n = this.lean ? 40 : 110;
    const r = rng(77);
    const x0 = this.camX - this.viewW / 2, span = bot - top;
    if (th === 3) {
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < n; i++) {
        const sp = 40 + r() * 60;
        const x = x0 + ((r() * this.viewW + Math.sin(t + i) * 20) % this.viewW);
        const y = top + (((r() * span + t * sp) % span) + span) % span;
        g.beginPath(); g.arc(x, y, 1.5 + r() * 2, 0, Math.PI * 2); g.fill();
      }
    } else if (th === 5) {
      const wd = windAt(c, this.camY, t);
      g.strokeStyle = 'rgba(200,215,240,0.45)'; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = x0 + (((r() * this.viewW + t * wd * 0.6) % this.viewW) + this.viewW) % this.viewW;
        const y = top + (((r() * span + t * 900) % span) + span) % span;
        g.moveTo(x, y); g.lineTo(x + wd * 0.03, y + 18);
      }
      g.stroke();
      if (Math.random() < 0.002) this.strike();
    }
  }

  /** arrows at the screen edge for climbers out of view */
  private offscreen(who: Climber[]) {
    const g = this.g;
    const me = who.find((k) => k.me);
    if (!me) return;
    for (const k of who) {
      if (k.me) continue;
      const sy = (k.b.y - 20 - this.camY) * this.scale + this.h / 2;
      const sx = (k.b.x - this.camX) * this.scale + this.w / 2;
      if (sy > 40 && sy < this.h - 40) continue;
      const above = sy <= 40;
      const x = clamp(sx, 60, this.w - 60), y = above ? 52 : this.h - 46;
      const dm = Math.round(Math.abs(k.b.y - me.b.y) / 20);
      g.fillStyle = k.color;
      g.beginPath();
      if (above) { g.moveTo(x, y - 18); g.lineTo(x - 9, y - 6); g.lineTo(x + 9, y - 6); }
      else { g.moveTo(x, y + 18); g.lineTo(x - 9, y + 6); g.lineTo(x + 9, y + 6); }
      g.fill();
      g.font = '700 12px Fredoka, system-ui'; g.textAlign = 'center';
      const s = `${k.name} ${above ? '+' : '-'}${dm} m`;
      const tw = g.measureText(s).width + 12;
      g.fillStyle = 'rgba(10,12,30,0.65)'; this.rr(x - tw / 2, y - 5, tw, 18, 9); g.fill();
      g.fillStyle = '#fff'; g.fillText(s, x, y + 8);
    }
  }

  private banner(dt: number) {
    const g = this.g;
    this.flashT -= dt;
    const a = clamp(Math.min(this.flashT / 0.4, (2.6 - this.flashT) / 0.25), 0, 1);
    const y = this.h * 0.26 - (1 - a) * 20;
    g.globalAlpha = a;
    g.textAlign = 'center';
    g.font = `400 ${Math.min(72, this.w / 10)}px "Lilita One", system-ui`;
    g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.strokeText(this.flashText, this.w / 2, y);
    g.fillStyle = '#fff'; g.fillText(this.flashText, this.w / 2, y);
    if (this.flashSub) {
      g.font = `600 ${Math.min(24, this.w / 26)}px Fredoka, system-ui`;
      g.lineWidth = 5; g.strokeText(this.flashSub, this.w / 2, y + 36);
      g.fillText(this.flashSub, this.w / 2, y + 36);
    }
    g.globalAlpha = 1;
  }

  rr(x: number, y: number, w: number, h: number, r: number) {
    const g = this.g;
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  /** world → screen, for the HUD */
  toScreen(x: number, y: number) { return { x: (x - this.camX) * this.scale + this.w / 2, y: (y - this.camY) * this.scale + this.h / 2 }; }
  get ctx() { return this.g; }
  get size() { return { w: this.w, h: this.h }; }
}

export { metres };
