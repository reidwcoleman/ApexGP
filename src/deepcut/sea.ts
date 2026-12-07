// Deep Cut's world: a fishing trip. A boat on a bright sea with the robot angler, and a line that drops
// through the Sunlight Zone (kelp, light rays, schools of fish, a turtle), the Twilight Zone (jellyfish,
// a passing whale), the Midnight Zone (deep-sea lights, marine snow) and the Abyss (a giant squid).
// Every answer hooks a catch at the depth it reached and leaves it swimming beside the line.
import { Scene, hash, ramp, lerp, type Find, type FindLook } from './scene.ts';
import { BY_SPECIES, drawSpecies } from './species.ts';

const WATER: [number, string][] = [[0, '#56d0ea'], [120, '#24a5d8'], [450, '#1477b3'], [1000, '#0d4c85'], [1800, '#092f5e'], [2800, '#071b42'], [3800, '#050f2b'], [5000, '#030818']];
const ZONES: [number, string][] = [[200, 'Twilight Zone'], [1000, 'Midnight Zone'], [3000, 'The Abyss'], [5000, 'The Trench']];
const INK = '#10223b';

export class Sea extends Scene {
  private bubbles: { x: number; m: number; r: number; s: number }[] = [];
  private bite = 0;
  /** where the surface sits on the title screen, as a share of the screen height */
  homeSurface = 0.72;
  protected skyMetres() { return (this.h * (this.homeSurface - this.rowY)) / this.ppm; }
  colAt(m: number) { return this.w * this.colX + Math.sin(m * 0.003 + this.time * 0.6) * Math.min(18, m * 0.06); }

  protected arrive(_f: FindLook) {
    this.bite = 1;
    for (let i = 0; i < 22; i++) this.bubbles.push({ x: this.colAt(this.depth) + (Math.random() - 0.5) * 50, m: this.depth, r: 2 + Math.random() * 4, s: 50 + Math.random() * 70 });
  }
  protected tick(dt: number) {
    this.bite *= Math.exp(-dt * 3);
    if (this.digging && !this.calm && Math.random() < 0.8) this.bubbles.push({ x: this.colAt(this.depth) + (Math.random() - 0.5) * 12, m: this.depth, r: 1.5 + Math.random() * 3, s: 60 + Math.random() * 60 });
    if (!this.calm && Math.random() < 0.12) this.bubbles.push({ x: Math.random() * this.w, m: Math.max(10, this.cam + 300 + Math.random() * 300), r: 1 + Math.random() * 2.5, s: 30 + Math.random() * 30 });
    for (const b of this.bubbles) { b.m -= b.s * dt; b.x += Math.sin(this.time * 3 + b.r * 10) * 0.3; }
    this.bubbles = this.bubbles.filter((b) => b.m > 0 && b.m > this.cam - 900).slice(-180);
  }

  protected drawWorld(now: number, top: number, bottom: number) {
    const g = this.g, w = this.w, h = this.h;
    const surf = this.yOf(0);
    const y0 = Math.max(-20, surf), y1 = h + 20;
    if (y1 > y0) {
      const wg = g.createLinearGradient(0, y0, 0, y1);
      const m0 = Math.max(0, top), m1 = Math.max(m0 + 1, bottom);
      for (let i = 0; i <= 6; i++) wg.addColorStop(i / 6, ramp(WATER, lerp(m0, m1, i / 6)));
      g.fillStyle = wg; g.fillRect(-20, y0, w + 40, y1 - y0);
    }
    if (surf > -20) this.sky(surf, now);
    if (top < 420) this.rays(surf, now);
    if (top < 300) this.kelp(now);
    this.zones(top, bottom);
    this.creatures(now, top, bottom);
    if (bottom > 700) this.snow(now, top, bottom);
    for (const b of this.bubbles) {
      const y = this.yOf(b.m); if (y < surf + 4 || y > h + 10) continue;
      g.strokeStyle = 'rgba(220,250,255,0.6)'; g.lineWidth = 1.3; g.beginPath(); g.arc(b.x, y, b.r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(b.x - b.r * 0.35, y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2); g.fill();
    }
    if (surf > -40 && surf < h + 40) { this.boat(now); this.waves(surf, now); }
    this.line(now, top);
  }

  // ---- above the water ------------------------------------------------------------------------------
  private sky(surf: number, now: number) {
    const g = this.g, w = this.w, h = this.h;
    const sky = g.createLinearGradient(0, surf - h, 0, surf);
    sky.addColorStop(0, '#2f9fe6'); sky.addColorStop(0.55, '#86d1f5'); sky.addColorStop(1, '#ffeac4');
    g.fillStyle = sky; g.fillRect(-20, -20, w + 40, surf + 20);
    const sx = this.colX < 0.4 ? w * 0.12 : w * 0.82, sy = surf - Math.min(h * 0.5, 280);
    const gl = g.createRadialGradient(sx, sy, 10, sx, sy, 180);
    gl.addColorStop(0, 'rgba(255,250,220,0.95)'); gl.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = gl; g.fillRect(sx - 180, sy - 180, 360, 360);
    g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(sx, sy, 44, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 353 + now * 0.01 * (1 + i * 0.25)) % (w + 360)) - 180, cy = surf - 150 - i * 56 - (i % 2) * 28;
      if (cy < -60) continue;
      g.fillStyle = 'rgba(255,255,255,0.96)';
      for (const [ex, ey, r] of [[0, 0, 22], [26, -12, 28], [56, -2, 22], [30, 6, 22], [-20, 6, 16]]) { g.beginPath(); g.arc(cx + ex, cy + ey, r, 0, Math.PI * 2); g.fill(); }
    }
    // far island with palms, kept away from the boat
    const ix = this.colX < 0.4 ? w * 0.06 : (this.colAt(0) > w * 0.6 ? w * 0.15 : w * 0.86);
    g.fillStyle = '#5fbf73'; g.beginPath(); g.ellipse(ix + 8, surf - 6, 80, 20, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#f2d590'; g.beginPath(); g.ellipse(ix, surf - 1, 110, 14, 0, Math.PI, 0); g.fill();
    for (const [px, ph, lean] of [[-24, 62, -0.25], [18, 78, 0.15], [50, 54, 0.32]]) {
      const bx = ix + px, by = surf - 12, tx = bx + Math.sin(lean) * ph, ty = by - ph;
      g.strokeStyle = '#8a5a30'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + lean * 30, by - ph * 0.5, tx, ty); g.stroke();
      g.strokeStyle = '#3f9a48'; g.lineWidth = 5;
      for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.7 + Math.sin(now * 0.002 + k) * 0.08; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * 20, ty + Math.sin(a) * 20 - 6, tx + Math.cos(a) * 34, ty + Math.sin(a) * 34 + 10); g.stroke(); }
    }
    // gulls
    g.strokeStyle = 'rgba(30,40,60,0.7)'; g.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const bx = ((now * 0.035 + i * 190) % (w + 200)) - 100, by = surf - 190 - i * 34 + Math.sin(now * 0.002 + i) * 10, f = Math.sin(now * 0.01 + i * 2) * 6;
      g.beginPath(); g.moveTo(bx - 10, by - f); g.quadraticCurveTo(bx - 5, by - 6, bx, by); g.quadraticCurveTo(bx + 5, by - 6, bx + 10, by - f); g.stroke();
    }
    // the far water band
    g.fillStyle = '#3cb7dd'; g.beginPath(); g.moveTo(-20, surf - 14);
    for (let x = -20; x <= w + 40; x += 16) g.lineTo(x, surf - 12 + Math.sin(x * 0.03 + now * 0.0015) * 2.5);
    g.lineTo(w + 40, surf + 4); g.lineTo(-20, surf + 4); g.fill();
  }
  private wave(x: number, now: number) { return this.yOf(0) + Math.sin(x * 0.02 + now * 0.002) * 4 + Math.sin(x * 0.045 - now * 0.003) * 2.5; }
  private waves(_surf: number, now: number) {
    const g = this.g, w = this.w;
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(-20, this.wave(-20, now));
    for (let x = -20; x <= w + 40; x += 12) g.lineTo(x, this.wave(x, now));
    for (let x = w + 40; x >= -20; x -= 12) g.lineTo(x, this.wave(x, now) + 12);
    g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.beginPath();
    for (let x = -20; x <= w + 40; x += 12) g.lineTo(x, this.wave(x, now));
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    for (let i = 0; i < 16; i++) { const x = ((i * 97 + now * 0.02) % (w + 80)) - 40; g.beginPath(); g.ellipse(x, this.wave(x, now) - 1, 8, 2.6, 0, 0, Math.PI * 2); g.fill(); }
  }
  private pose(now: number) {
    const s = Math.min(1.5, Math.max(1, this.w / 900));
    const x = this.colAt(0) - 86 * s;
    return { x, y: this.wave(x, now) - 4 * s, a: Math.sin(now * 0.0016) * 0.06, s };
  }
  /** the rod's tip, where the line starts */
  private tip(now: number) {
    const p = this.pose(now), lx = 74 * p.s, ly = (-96 + this.bite * 12) * p.s;
    return { x: p.x + lx * Math.cos(p.a) - ly * Math.sin(p.a), y: p.y + lx * Math.sin(p.a) + ly * Math.cos(p.a) };
  }
  private boat(now: number) {
    const g = this.g, p = this.pose(now), s = p.s;
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(s, s);
    g.lineJoin = 'round'; g.lineCap = 'round';
    // rod (behind the angler)
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(8, -26); g.quadraticCurveTo(46, -70, 74, -96 + this.bite * 12); g.stroke();
    g.strokeStyle = '#c98a4a'; g.lineWidth = 3; g.stroke();
    // angler: the drill robot, now with a sun hat
    g.fillStyle = '#f28b30'; g.beginPath(); g.roundRect(-22, -62, 40, 40, 12); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#ffbe6b'; g.beginPath(); g.roundRect(-17, -58, 30, 8, 4); g.fill();
    g.fillStyle = '#20324d'; g.beginPath(); g.roundRect(-16, -47, 30, 17, 6); g.fill();
    const blink = now % 3400 < 130;
    g.fillStyle = '#9ff0ff';
    if (blink || this.bite > 0.3) { g.fillRect(-11, -40, 8, 2.5); g.fillRect(2, -40, 8, 2.5); }
    else { g.beginPath(); g.arc(-7, -39, 3.2, 0, Math.PI * 2); g.arc(6, -39, 3.2, 0, Math.PI * 2); g.fill(); }
    if (this.bite > 0.3) { g.strokeStyle = '#9ff0ff'; g.lineWidth = 2; g.beginPath(); g.arc(-1, -35, 4, 0.2, Math.PI - 0.2); g.stroke(); }
    // arm holding the rod
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(14, -36); g.lineTo(10, -26); g.stroke();
    g.strokeStyle = '#f28b30'; g.lineWidth = 3.5; g.stroke();
    // reel
    g.fillStyle = '#c9ccd4'; g.beginPath(); g.arc(12, -28, 5, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    // hat
    g.fillStyle = '#ffe27a'; g.beginPath(); g.ellipse(-2, -64, 30, 7, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke();
    g.beginPath(); g.ellipse(-2, -69, 15, 11, 0, Math.PI, 0); g.fill(); g.stroke();
    g.fillStyle = '#ff6a3d'; g.fillRect(-16, -70, 28, 4);
    // hull
    g.fillStyle = '#ff6b4a'; g.beginPath(); g.moveTo(-66, -22); g.lineTo(70, -22); g.quadraticCurveTo(62, 12, 40, 16); g.lineTo(-46, 16); g.quadraticCurveTo(-62, 8, -66, -22); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff6e6'; g.fillRect(-63, -22, 130, 7);
    g.fillStyle = '#d94a30'; g.fillRect(-54, 3, 100, 4);
    g.fillStyle = '#fff6e6'; g.font = '700 12px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DEEP CUT', 0, -6);
    // a bucket of catches
    g.fillStyle = '#7fa6c9'; g.beginPath(); g.moveTo(-54, -22); g.lineTo(-50, -42); g.lineTo(-32, -42); g.lineTo(-28, -22); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#ffb02e'; g.beginPath(); g.moveTo(-44, -42); g.lineTo(-38, -54); g.lineTo(-34, -42); g.fill();
    g.restore();
  }
  private line(now: number, top: number) {
    const g = this.g, t = this.tip(now), surf = this.yOf(0);
    const lx = this.colAt(this.depth), ly = this.yOf(this.depth) - 22;
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.6;
    g.beginPath();
    if (surf > -40) { g.moveTo(t.x, t.y); g.quadraticCurveTo(t.x + 4, t.y + (surf - t.y) * 0.6, this.colAt(0), surf); }
    else g.moveTo(this.colAt(Math.max(0, top - 30)), -10);
    for (let m = Math.max(0, top - 30); m < this.depth; m += 10) g.lineTo(this.colAt(m), this.yOf(m));
    g.lineTo(lx, ly);
    g.stroke();
  }

  // ---- under the water ------------------------------------------------------------------------------
  private rays(surf: number, now: number) {
    const g = this.g, w = this.w;
    for (let i = 0; i < 8; i++) {
      const x = (i / 7) * w + Math.sin(now * 0.0004 + i) * 40, wd = 30 + hash(i) * 50, len = 460 * this.ppm;
      const gr = g.createLinearGradient(0, surf, 0, surf + len);
      gr.addColorStop(0, 'rgba(255,255,230,0.22)'); gr.addColorStop(1, 'rgba(255,255,230,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x, surf); g.lineTo(x + wd, surf); g.lineTo(x + wd + 120, surf + len); g.lineTo(x + 80, surf + len); g.fill();
    }
  }
  private kelp(now: number) {
    const g = this.g, w = this.w;
    const at = this.colX < 0.4 ? [w * 0.03, w * 0.44, w * 0.97] : [w * 0.06, w * 0.94];
    at.forEach((bx, k) => {
      for (let j = 0; j < 4; j++) {
        const x0 = bx + j * 16 - 24, base = this.yOf(260 + hash(k * 9 + j) * 30), len = 170 + hash(k * 3 + j) * 80;
        g.strokeStyle = j % 2 ? '#2f8a4a' : '#3fa35a'; g.lineWidth = 7; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, base);
        for (let s = 0; s <= len; s += 10) g.lineTo(x0 + Math.sin(now * 0.0015 + s * 0.03 + j) * (s * 0.12), base - s * this.ppm);
        g.stroke();
        g.fillStyle = '#58c271';
        for (let s = 30; s < len; s += 32) { const lx = x0 + Math.sin(now * 0.0015 + s * 0.03 + j) * (s * 0.12), ly = base - s * this.ppm; g.beginPath(); g.ellipse(lx + 8, ly, 10, 4, 0.5, 0, Math.PI * 2); g.fill(); }
      }
    });
  }
  private zones(top: number, bottom: number) {
    const g = this.g, w = this.w;
    for (const [m, name] of ZONES) {
      if (m < top - 20 || m > bottom + 20) continue;
      const y = this.yOf(m);
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2; g.setLineDash([10, 10]);
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]);
      g.font = '400 22px "Lilita One", Fredoka, sans-serif'; g.textBaseline = 'bottom';
      g.textAlign = this.colX < 0.4 ? 'left' : 'right';
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillText(name.toUpperCase(), this.colX < 0.4 ? 16 : w - 34, y - 6);
    }
  }
  private snow(now: number, top: number, bottom: number) {
    const g = this.g;
    g.fillStyle = 'rgba(220,235,255,0.5)';
    const from = Math.max(700, top), span = Math.max(1, bottom - from);
    for (let i = 0; i < 80; i++) {
      const m = from + ((hash(i * 7) * span + now * 0.008 * (1 + hash(i))) % span);
      const x = (hash(i * 13) * this.w + Math.sin(now * 0.0007 + i) * 20 + this.w) % this.w;
      g.fillRect(x, this.yOf(m), 1.8, 1.8);
    }
  }
  private creatures(now: number, top: number, bottom: number) {
    const w = this.w, cell = 150;
    for (let c = Math.floor(Math.max(0, top - cell) / cell); c <= Math.ceil(bottom / cell); c++) {
      const m = c * cell + hash(c * 7) * cell;
      if (m < 40) continue;
      const kind = hash(c * 31), speed = 20 + hash(c * 5) * 30, dir = hash(c * 11) > 0.5 ? 1 : -1;
      const x = ((hash(c * 3) * (w + 400) + dir * now * 0.001 * speed) % (w + 400) + w + 400) % (w + 400) - 200;
      const y = this.yOf(m);
      if (m < 450) { if (kind < 0.6) this.school(x, y, dir, now, c, m < 200 ? '#ffd15c' : '#c7e6f5'); else if (kind < 0.75) this.turtle(x, y, dir, now); }
      else if (m < 1500) { if (kind < 0.55) this.jelly(hash(c) * w, y + Math.sin(now * 0.0008 + c) * 30, now, c); else if (kind < 0.7) this.school(x, y, dir, now, c, '#8fb6d6'); }
      else { if (kind < 0.5) this.lights(hash(c * 19) * w, y, now, c); else if (kind < 0.75) this.jelly(hash(c * 23) * w, y + Math.sin(now * 0.0006 + c) * 30, now, c, true); }
    }
    if (top < 520 && bottom > 200) this.whale(((now * 0.012) % (w + 900)) - 450, this.yOf(350));
    if (top < 3500 && bottom > 2900) this.squid(this.colX < 0.4 ? w * 0.7 : w * 0.18, this.yOf(3200), now);
  }
  private school(x: number, y: number, dir: number, now: number, seed: number, col: string) {
    const g = this.g;
    g.fillStyle = col;
    for (let i = 0; i < 9; i++) {
      const fx = x + (hash(seed * 17 + i) - 0.5) * 90 + Math.sin(now * 0.002 + i) * 4, fy = y + (hash(seed * 29 + i) - 0.5) * 50 + Math.cos(now * 0.0025 + i) * 3;
      g.save(); g.translate(fx, fy); g.scale(dir, 1);
      g.beginPath(); g.ellipse(0, 0, 8, 3.5, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(-6, 0); g.lineTo(-12, -4); g.lineTo(-12, 4); g.fill();
      g.restore();
    }
  }
  private turtle(x: number, y: number, dir: number, now: number) {
    const g = this.g, f = Math.sin(now * 0.004) * 0.4;
    g.save(); g.translate(x, y); g.scale(dir, 1);
    g.fillStyle = '#7cc27a';
    g.save(); g.rotate(f); g.beginPath(); g.ellipse(6, 10, 14, 4, 0.6, 0, Math.PI * 2); g.fill(); g.restore();
    g.save(); g.rotate(-f); g.beginPath(); g.ellipse(6, -10, 14, 4, -0.6, 0, Math.PI * 2); g.fill(); g.restore();
    g.beginPath(); g.ellipse(26, 0, 8, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4f8a3f'; g.beginPath(); g.ellipse(4, 0, 20, 13, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3c6e30'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-8, -6); g.lineTo(16, 6); g.moveTo(-8, 6); g.lineTo(16, -6); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.arc(29, -2, 1.5, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  private jelly(x: number, y: number, now: number, seed: number, lit = false) {
    const g = this.g, p = 1 + Math.sin(now * 0.004 + seed) * 0.12, col = ['#ff9ed8', '#b48cff', '#7ee0ff'][seed % 3];
    if (lit) { const gl = g.createRadialGradient(x, y, 0, x, y, 40); gl.addColorStop(0, col + '66'); gl.addColorStop(1, col + '00'); g.fillStyle = gl; g.fillRect(x - 40, y - 40, 80, 80); }
    g.globalAlpha = 0.78; g.fillStyle = col;
    g.beginPath(); g.ellipse(x, y, 16 * p, 12 / p, 0, Math.PI, 0); g.quadraticCurveTo(x, y + 4, x - 16 * p, y); g.fill();
    g.strokeStyle = col; g.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) { const tx = x - 10 + i * 5; g.beginPath(); g.moveTo(tx, y + 2); for (let s = 0; s < 30; s += 5) g.lineTo(tx + Math.sin(now * 0.004 + s * 0.2 + i) * 3, y + 2 + s); g.stroke(); }
    g.globalAlpha = 1;
  }
  private lights(x: number, y: number, now: number, seed: number) {
    const g = this.g;
    for (let i = 0; i < 6; i++) {
      const lx = x + (hash(seed + i * 3) - 0.5) * 120, ly = y + (hash(seed * 5 + i) - 0.5) * 80;
      const a = 0.4 + 0.6 * Math.max(0, Math.sin(now * 0.002 + i * 1.7 + seed)), col = ['#7efff0', '#9dc3ff', '#ffef8a'][(seed + i) % 3];
      const gl = g.createRadialGradient(lx, ly, 0, lx, ly, 10); gl.addColorStop(0, col); gl.addColorStop(1, col + '00');
      g.globalAlpha = a; g.fillStyle = gl; g.fillRect(lx - 10, ly - 10, 20, 20);
    }
    g.globalAlpha = 1;
  }
  private whale(x: number, y: number) {
    const g = this.g;
    g.fillStyle = 'rgba(10,40,70,0.5)';
    g.beginPath(); g.ellipse(x, y, 150, 42, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(x - 140, y); g.lineTo(x - 210, y - 34); g.lineTo(x - 196, y); g.lineTo(x - 210, y + 30); g.fill();
    g.beginPath(); g.ellipse(x + 20, y + 40, 40, 10, 0.4, 0, Math.PI * 2); g.fill();
  }
  private squid(x: number, y: number, now: number) {
    const g = this.g;
    g.fillStyle = 'rgba(120,40,60,0.55)';
    g.beginPath(); g.ellipse(x, y - 60, 34, 80, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(120,40,60,0.55)'; g.lineWidth = 6; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const sx = x - 24 + i * 7; g.beginPath(); g.moveTo(sx, y + 10); for (let s = 0; s < 140; s += 10) g.lineTo(sx + Math.sin(now * 0.002 + s * 0.04 + i) * (s * 0.15), y + 10 + s); g.stroke(); }
    g.fillStyle = 'rgba(255,230,120,0.8)'; g.beginPath(); g.arc(x - 12, y - 10, 5, 0, Math.PI * 2); g.arc(x + 12, y - 10, 5, 0, Math.PI * 2); g.fill();
  }

  protected drawRig(x: number, y: number, now: number) {
    const g = this.g, sway = Math.sin(now * 0.003) * 3;
    if (this.depth < 1) {
      // (line not cast yet: the bobber floats where the line meets the water)
      const by = this.wave(x, now) + 2;
      g.fillStyle = '#ff6b4a'; g.beginPath(); g.arc(x, by, 7, 0, Math.PI); g.fill();
      g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(x, by, 7, Math.PI, 0); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(x, by, 7, 0, Math.PI * 2); g.stroke();
      return;
    }
    const gl = g.createRadialGradient(x, y, 0, x, y, 46);
    gl.addColorStop(0, 'rgba(255,240,170,0.55)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = gl; g.fillRect(x - 46, y - 46, 92, 92);
    // bobber
    g.save(); g.translate(x + sway * 0.3, y - 18);
    g.fillStyle = '#ff6b4a'; g.beginPath(); g.arc(0, 0, 8, 0, Math.PI); g.fill();
    g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(0, 0, 8, Math.PI, 0); g.fill();
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.stroke();
    g.restore();
    // hook
    g.strokeStyle = '#e2e6ee'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x, y + 6); g.arc(x + 6, y + 6, 6, Math.PI, 0, true); g.lineTo(x + 12, y + 1); g.stroke();
  }
  protected drawFind(f: Find, x: number, y: number, now: number) {
    const sp = f.sp ? BY_SPECIES.get(f.sp) : undefined;
    const age = f.born ? Math.min(1, (now - f.born) / 600) : 1;
    const pop = age < 1 ? 1 + Math.sin(age * Math.PI) * 0.5 : 1;
    const swim = Math.sin(now * 0.002 + f.depth) * 6;
    const fx = x + f.side * 22 + swim;
    if (sp) drawSpecies(this.g, sp, fx, y, Math.max(16, Math.min(22, this.w / 60)) * pop, now / 1000 + f.depth, -f.side as 1 | -1);
    this.label(f.label, fx + f.side * 26, y, f.side, age, f.color);
  }
  protected drawOver(_now: number, top: number, bottom: number) {
    this.ruler(top, bottom, 'rgba(220,245,255,');
    this.vignette(Math.min(0.62, 0.08 + Math.max(0, this.cam) / 5000));
  }
}
