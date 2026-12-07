// Deep Cut's Sea: the same game as a fishing trip. A little boat on a bright sea, the drill robot holding a
// rod, and a line that drops through the sunlit zone (kelp, light rays, schools of fish), the twilight zone
// (jellyfish, a passing whale), the midnight zone (anglerfish lights, marine snow) and the abyss
// (bioluminescence, a giant squid). Every answer hooks a fish at the depth it reached: an old boot for a
// common answer, up to a glowing leviathan for one nobody says.
import { Scene, hash, ramp, mix, lerp, type Find, type FindLook } from './scene.ts';

const WATER: [number, string][] = [[0, '#5fd3ea'], [120, '#26a6d6'], [450, '#1177b0'], [1000, '#0c4d80'], [1800, '#082f58'], [2800, '#061a3a'], [3800, '#040e24'], [5000, '#02060f']];

export class Sea extends Scene {
  private bubbles: { x: number; m: number; r: number; s: number }[] = [];
  private bite = 0;
  protected skyMetres() { return this.h * 0.2 / this.ppm; }
  colAt(m: number) { return this.w * this.colX + 30 + Math.sin(m * 0.003 + this.time * 0.6) * Math.min(18, m * 0.08); }

  protected arrive(f: FindLook) { this.bite = 1; for (let i = 0; i < 18; i++) this.bubbles.push({ x: this.colAt(this.depth) + (Math.random() - 0.5) * 40, m: this.depth, r: 2 + Math.random() * 4, s: 40 + Math.random() * 60 }); void f; }
  protected tick(dt: number) {
    this.bite *= Math.exp(-dt * 3);
    if (this.digging && !this.calm && Math.random() < 0.7) this.bubbles.push({ x: this.colAt(this.depth) + (Math.random() - 0.5) * 10, m: this.depth, r: 1.5 + Math.random() * 3, s: 50 + Math.random() * 50 });
    if (!this.calm && Math.random() < 0.15) this.bubbles.push({ x: Math.random() * this.w, m: this.cam + 400 + Math.random() * 200, r: 1 + Math.random() * 2.5, s: 30 + Math.random() * 30 });
    for (const b of this.bubbles) { b.m -= b.s * dt; b.x += Math.sin(this.time * 3 + b.r * 10) * 0.3; }
    this.bubbles = this.bubbles.filter((b) => b.m > 0 && b.m > this.cam - 900).slice(-160);
  }

  protected drawWorld(now: number, top: number, bottom: number) {
    const g = this.g, w = this.w, h = this.h;
    const surf = this.yOf(0);
    // water: a vertical gradient across what's on screen
    const y0 = Math.max(-20, surf), y1 = h + 20;
    if (y1 > y0) {
      const wg = g.createLinearGradient(0, y0, 0, y1);
      const m0 = Math.max(0, top), m1 = Math.max(m0 + 1, bottom);
      for (let i = 0; i <= 6; i++) wg.addColorStop(i / 6, ramp(WATER, lerp(m0, m1, i / 6)));
      g.fillStyle = wg; g.fillRect(-20, y0, w + 40, y1 - y0);
    }
    if (surf > -20) this.sky(surf, now);
    if (top < 400) this.rays(surf, now);
    if (top < 260) this.kelp(now);
    this.creatures(now, top, bottom);
    if (bottom > 700) this.snow(now, top, bottom);
    // bubbles
    for (const b of this.bubbles) {
      const y = this.yOf(b.m); if (y < surf || y > h + 10) continue;
      g.strokeStyle = 'rgba(220,250,255,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.arc(b.x, y, b.r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(b.x - b.r * 0.35, y - b.r * 0.35, b.r * 0.3, 0, Math.PI * 2); g.fill();
    }
    if (surf > -40 && surf < h + 40) this.waves(surf, now, true);
    // the line from the rod tip to the lure
    const tip = this.rodTip(now);
    const lx = this.colAt(this.depth), ly = this.yOf(this.depth);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(tip.x, tip.y);
    if (surf > -40) { g.quadraticCurveTo(tip.x + 6, tip.y + 30, this.colAt(0), surf); }
    else g.moveTo(this.colAt(top), -10);
    for (let m = Math.max(0, top - 20); m < this.depth; m += 12) g.lineTo(this.colAt(m), this.yOf(m));
    g.lineTo(lx, ly - 16);
    g.stroke();
  }

  private sky(surf: number, now: number) {
    const g = this.g, w = this.w, h = this.h;
    const sky = g.createLinearGradient(0, surf - h, 0, surf);
    sky.addColorStop(0, '#3fa9e8'); sky.addColorStop(0.6, '#8fd4f5'); sky.addColorStop(1, '#ffe9c2');
    g.fillStyle = sky; g.fillRect(-20, -20, w + 40, surf + 20);
    const sx = w * 0.82, sy = surf - Math.min(h * 0.5, 300);
    const glow = g.createRadialGradient(sx, sy, 10, sx, sy, 170);
    glow.addColorStop(0, 'rgba(255,250,220,0.95)'); glow.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = glow; g.fillRect(sx - 170, sy - 170, 340, 340);
    g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(sx, sy, 42, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 353 + now * 0.01 * (1 + i * 0.25)) % (w + 360)) - 180, cy = surf - 170 - i * 58 - (i % 2) * 30;
      if (cy < -60) continue;
      g.fillStyle = 'rgba(255,255,255,0.95)';
      for (const [ex, ey, r] of [[0, 0, 22], [26, -12, 28], [56, -2, 22], [30, 6, 22], [-20, 6, 16]]) { g.beginPath(); g.arc(cx + ex, cy + ey, r, 0, Math.PI * 2); g.fill(); }
    }
    // island with palms on the horizon
    const ix = this.colX < 0.4 ? w * 0.07 : w * 0.85;
    g.fillStyle = '#e9cf8f'; g.beginPath(); g.ellipse(ix, surf - 2, 120, 22, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#7cc46a'; g.beginPath(); g.ellipse(ix + 10, surf - 14, 70, 18, 0, Math.PI, 0); g.fill();
    for (const [px, ph, lean] of [[-30, 70, -0.25], [20, 86, 0.15], [55, 60, 0.3]]) {
      const bx = ix + px, by = surf - 14;
      const tx = bx + Math.sin(lean) * ph, ty = by - ph;
      g.strokeStyle = '#8a5a30'; g.lineWidth = 5; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + lean * 30, by - ph * 0.5, tx, ty); g.stroke();
      g.strokeStyle = '#3f9a48'; g.lineWidth = 5; g.lineCap = 'round';
      for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.7 + Math.sin(now * 0.002 + k) * 0.08; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * 20, ty + Math.sin(a) * 20 - 6, tx + Math.cos(a) * 34, ty + Math.sin(a) * 34 + 10); g.stroke(); }
    }
    // gulls
    g.strokeStyle = 'rgba(40,50,70,0.65)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = ((now * 0.035 + i * 160) % (w + 200)) - 100, by = surf - 200 - i * 30 + Math.sin(now * 0.002 + i) * 10, f = Math.sin(now * 0.01 + i * 2) * 6;
      g.beginPath(); g.moveTo(bx - 9, by - f); g.quadraticCurveTo(bx - 4, by - 5, bx, by); g.quadraticCurveTo(bx + 4, by - 5, bx + 9, by - f); g.stroke();
    }
    this.waves(surf, now, false);
    this.boat(surf, now);
  }

  private waves(surf: number, now: number, front: boolean) {
    const g = this.g, w = this.w;
    const wave = (x: number) => surf + Math.sin(x * 0.02 + now * 0.002) * 4 + Math.sin(x * 0.045 - now * 0.003) * 2.5;
    if (!front) {
      // the sea seen from the side: a band above the waterline
      g.fillStyle = '#4cc4e4'; g.beginPath(); g.moveTo(-20, surf - 18);
      for (let x = -20; x <= w + 40; x += 16) g.lineTo(x, surf - 16 + Math.sin(x * 0.03 + now * 0.0015) * 3);
      g.lineTo(w + 40, surf + 4); g.lineTo(-20, surf + 4); g.fill();
      return;
    }
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(-20, wave(-20));
    for (let x = -20; x <= w + 40; x += 12) g.lineTo(x, wave(x));
    for (let x = w + 40; x >= -20; x -= 12) g.lineTo(x, wave(x) + 10);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.beginPath();
    for (let x = -20; x <= w + 40; x += 12) g.lineTo(x, wave(x));
    g.stroke();
    // foam caps
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 14; i++) { const x = ((i * 97 + now * 0.02) % (w + 80)) - 40; g.beginPath(); g.ellipse(x, wave(x) - 1, 7, 2.5, 0, 0, Math.PI * 2); g.fill(); }
  }
  private boatPose(now: number) {
    const x = this.colAt(0) - 40, y = this.yOf(0);
    return { x, y: y - 6 + Math.sin(now * 0.002) * 3, a: Math.sin(now * 0.0016) * 0.05 };
  }
  private rodTip(now: number) {
    const p = this.boatPose(now);
    const lx = 10, ly = -66; // tip in boat space
    return { x: p.x + lx * Math.cos(p.a) - ly * Math.sin(p.a) + 36, y: p.y + lx * Math.sin(p.a) + ly * Math.cos(p.a) + (this.bite > 0.1 ? this.bite * 10 : 0) };
  }
  private boat(_surf: number, now: number) {
    const g = this.g, p = this.boatPose(now);
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    // robot sitting
    g.fillStyle = '#f28b30'; g.beginPath(); g.roundRect(-14, -40, 30, 28, 10); g.fill();
    g.fillStyle = '#ffbe6b'; g.beginPath(); g.roundRect(-10, -38, 22, 7, 4); g.fill();
    g.fillStyle = '#3a210f'; g.beginPath(); g.roundRect(-9, -29, 22, 12, 5); g.fill();
    g.fillStyle = '#9ff0ff'; g.beginPath(); g.arc(-3, -23, 2.4, 0, Math.PI * 2); g.arc(7, -23, 2.4, 0, Math.PI * 2); g.fill();
    // sun hat
    g.fillStyle = '#ffe27a'; g.beginPath(); g.ellipse(1, -41, 22, 5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(1, -46, 11, 8, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#ff6a3d'; g.fillRect(-10, -46, 22, 3);
    // rod
    g.strokeStyle = '#5b3a22'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(12, -20); g.quadraticCurveTo(30, -50, 46, -66 + (this.bite > 0.1 ? this.bite * 10 : 0)); g.stroke();
    g.fillStyle = '#c9ccd4'; g.beginPath(); g.arc(14, -22, 4, 0, Math.PI * 2); g.fill();
    // hull
    g.fillStyle = '#e2553a'; g.beginPath(); g.moveTo(-48, -14); g.lineTo(52, -14); g.quadraticCurveTo(46, 10, 30, 12); g.lineTo(-34, 12); g.quadraticCurveTo(-46, 6, -48, -14); g.fill();
    g.fillStyle = '#fff6e6'; g.fillRect(-46, -14, 96, 5);
    g.fillStyle = '#b8402a'; g.fillRect(-40, 2, 76, 3);
    g.fillStyle = '#fff6e6'; g.font = '700 9px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillText('DEEP CUT', 2, 0);
    g.restore();
  }

  private rays(surf: number, now: number) {
    const g = this.g, w = this.w;
    g.save();
    for (let i = 0; i < 7; i++) {
      const x = (i / 6) * w + Math.sin(now * 0.0004 + i) * 40, wd = 30 + hash(i) * 50;
      const gr = g.createLinearGradient(0, surf, 0, surf + 420 * this.ppm);
      gr.addColorStop(0, 'rgba(255,255,230,0.22)'); gr.addColorStop(1, 'rgba(255,255,230,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x, surf); g.lineTo(x + wd, surf); g.lineTo(x + wd + 120, surf + 420 * this.ppm); g.lineTo(x + 80, surf + 420 * this.ppm); g.fill();
    }
    g.restore();
  }
  private kelp(now: number) {
    const g = this.g;
    const sides = this.colX < 0.4 ? [this.w * 0.02, this.w * 0.42, this.w * 0.96] : [this.w * 0.05, this.w * 0.92];
    sides.forEach((bx, k) => {
      for (let j = 0; j < 4; j++) {
        const x0 = bx + j * 16 - 24, base = this.yOf(240 + hash(k * 9 + j) * 30), len = 160 + hash(k * 3 + j) * 80;
        g.strokeStyle = j % 2 ? '#2f8a4a' : '#3fa35a'; g.lineWidth = 6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x0, base);
        for (let s = 0; s <= len; s += 10) g.lineTo(x0 + Math.sin(now * 0.0015 + s * 0.03 + j) * (s * 0.12), base - s * this.ppm);
        g.stroke();
        g.fillStyle = '#4fb86a';
        for (let s = 30; s < len; s += 34) { const lx = x0 + Math.sin(now * 0.0015 + s * 0.03 + j) * (s * 0.12), ly = base - s * this.ppm; g.beginPath(); g.ellipse(lx + 7, ly, 9, 3.5, 0.5, 0, Math.PI * 2); g.fill(); }
      }
    });
  }
  private snow(now: number, top: number, bottom: number) {
    const g = this.g;
    g.fillStyle = 'rgba(220,235,255,0.5)';
    for (let i = 0; i < 70; i++) {
      const m = Math.max(700, top) + ((hash(i * 7) * (bottom - top) + now * 0.008 * (1 + hash(i))) % Math.max(1, bottom - Math.max(700, top)));
      const x = (hash(i * 13) * this.w + Math.sin(now * 0.0007 + i) * 20 + this.w) % this.w;
      g.fillRect(x, this.yOf(m), 1.6, 1.6);
    }
  }

  private creatures(now: number, top: number, bottom: number) {
    const g = this.g, w = this.w;
    // fixed homes for passing animals, walked by deterministic cells
    const cell = 140;
    for (let c = Math.floor(Math.max(0, top - cell) / cell); c <= Math.ceil(bottom / cell); c++) {
      const m = c * cell + hash(c * 7) * cell;
      if (m < 30) continue;
      const kind = hash(c * 31);
      const speed = 20 + hash(c * 5) * 30, dir = hash(c * 11) > 0.5 ? 1 : -1;
      const x = ((hash(c * 3) * (w + 400) + dir * now * 0.001 * speed) % (w + 400) + w + 400) % (w + 400) - 200;
      const y = this.yOf(m);
      if (m < 450) {
        if (kind < 0.6) this.school(x, y, dir, now, c, m < 200 ? '#ffd15c' : '#c7e6f5');
        else if (kind < 0.75) this.turtle(x, y, dir, now);
      } else if (m < 1500) {
        if (kind < 0.55) this.jelly(x * 0.3 + hash(c) * w * 0.7, y + Math.sin(now * 0.0008 + c) * 30, now, c);
        else if (kind < 0.7) this.school(x, y, dir, now, c, '#8fb6d6');
      } else {
        if (kind < 0.5) this.lights(hash(c * 19) * w, y, now, c);
        else if (kind < 0.75) this.jelly(hash(c * 23) * w, y + Math.sin(now * 0.0006 + c) * 30, now, c, true);
      }
    }
    // a whale passing at 350 m, a giant squid at 3200 m
    if (top < 520 && bottom > 200) {
      const x = ((now * 0.012) % (w + 900)) - 450;
      this.whale(x, this.yOf(350));
    }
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
    const g = this.g;
    g.save(); g.translate(x, y); g.scale(dir, 1);
    const f = Math.sin(now * 0.004) * 0.4;
    g.fillStyle = '#7cc27a';
    g.save(); g.rotate(f); g.beginPath(); g.ellipse(6, 10, 14, 4, 0.6, 0, Math.PI * 2); g.fill(); g.restore();
    g.save(); g.rotate(-f); g.beginPath(); g.ellipse(6, -10, 14, 4, -0.6, 0, Math.PI * 2); g.fill(); g.restore();
    g.beginPath(); g.ellipse(26, 0, 8, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4f8a3f'; g.beginPath(); g.ellipse(4, 0, 20, 13, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3c6e30'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-8, -6); g.lineTo(16, 6); g.moveTo(-8, 6); g.lineTo(16, -6); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.arc(29, -2, 1.5, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  private jelly(x: number, y: number, now: number, seed: number, glow = false) {
    const g = this.g;
    const p = 1 + Math.sin(now * 0.004 + seed) * 0.12, col = ['#ff9ed8', '#b48cff', '#7ee0ff'][seed % 3];
    if (glow) { const gl = g.createRadialGradient(x, y, 0, x, y, 40); gl.addColorStop(0, col + '66'); gl.addColorStop(1, col + '00'); g.fillStyle = gl; g.fillRect(x - 40, y - 40, 80, 80); }
    g.globalAlpha = 0.75; g.fillStyle = col;
    g.beginPath(); g.ellipse(x, y, 16 * p, 12 / p, 0, Math.PI, 0); g.quadraticCurveTo(x, y + 4, x - 16 * p, y); g.fill();
    g.strokeStyle = col; g.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) { const tx = x - 10 + i * 5; g.beginPath(); g.moveTo(tx, y + 2); for (let s = 0; s < 30; s += 5) g.lineTo(tx + Math.sin(now * 0.004 + s * 0.2 + i) * 3, y + 2 + s); g.stroke(); }
    g.globalAlpha = 1;
  }
  private lights(x: number, y: number, now: number, seed: number) {
    const g = this.g;
    for (let i = 0; i < 6; i++) {
      const lx = x + (hash(seed + i * 3) - 0.5) * 120, ly = y + (hash(seed * 5 + i) - 0.5) * 80;
      const a = 0.4 + 0.6 * Math.max(0, Math.sin(now * 0.002 + i * 1.7 + seed));
      const col = ['#7efff0', '#9dc3ff', '#ffef8a'][(seed + i) % 3];
      const gl = g.createRadialGradient(lx, ly, 0, lx, ly, 10);
      gl.addColorStop(0, col); gl.addColorStop(1, col + '00');
      g.globalAlpha = a; g.fillStyle = gl; g.fillRect(lx - 10, ly - 10, 20, 20);
    }
    g.globalAlpha = 1;
  }
  private whale(x: number, y: number) {
    const g = this.g;
    g.fillStyle = 'rgba(10,40,70,0.55)';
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
    const g = this.g;
    // lure: a glowing bobbing hook
    const sway = Math.sin(now * 0.003) * 3;
    const gl = g.createRadialGradient(x, y, 0, x, y, 40);
    gl.addColorStop(0, 'rgba(255,240,170,0.6)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
    g.fillStyle = gl; g.fillRect(x - 40, y - 40, 80, 80);
    g.fillStyle = '#ff6a3d'; g.beginPath(); g.ellipse(x + sway * 0.3, y - 16, 6, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff6e6'; g.beginPath(); g.ellipse(x + sway * 0.3, y - 20, 6, 3.5, 0, Math.PI, 0); g.fill();
    g.strokeStyle = '#d4d8e0'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y + 6); g.arc(x + 6, y + 6, 6, Math.PI, 0, true); g.lineTo(x + 12, y + 1); g.stroke();
  }

  protected drawFind(f: Find, x: number, y: number, now: number) {
    const age = f.born ? Math.min(1, (now - f.born) / 600) : 1;
    const pop = age < 1 ? 1 + Math.sin(age * Math.PI) * 0.5 : 1;
    const swim = Math.sin(now * 0.002 + f.depth) * 6;
    fish(this.g, x + swim, y, 15 * pop, f.id, f.side, now);
    this.label(f.label, x + swim, y, f.side, age, f.color);
  }
  protected drawOver(_now: number, top: number, bottom: number) {
    this.ruler(top, bottom, 'rgba(220,245,255,');
    this.vignette(Math.min(0.65, 0.1 + Math.max(0, this.cam) / 5000));
  }
}

/** a catch drawn on a canvas: boot, sardine, clownfish, swordfish, anglerfish, leviathan */
export function fish(g: CanvasRenderingContext2D, x: number, y: number, s: number, id: string, dir: number, now: number) {
  g.save(); g.translate(x, y); g.scale(-dir, 1);
  const tail = Math.sin(now * 0.01) * 0.25;
  if (id === 'pebble') {
    // an old boot
    g.fillStyle = '#7a5a3e';
    g.beginPath(); g.moveTo(-s * 0.6, -s); g.lineTo(s * 0.1, -s); g.lineTo(s * 0.15, s * 0.1); g.lineTo(s * 1.1, s * 0.3); g.quadraticCurveTo(s * 1.3, s * 0.8, s * 0.9, s * 0.8); g.lineTo(-s * 0.7, s * 0.8); g.closePath(); g.fill();
    g.fillStyle = '#4e3826'; g.fillRect(-s * 0.75, s * 0.6, s * 1.9, s * 0.25);
    g.strokeStyle = '#d9c7a0'; g.lineWidth = 1.2; g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(-s * 0.4, -s * 0.6 + i * s * 0.3); g.lineTo(s * 0.0, -s * 0.5 + i * s * 0.3); } g.stroke();
    g.fillStyle = '#4f9a48'; g.beginPath(); g.ellipse(-s * 0.2, -s * 1.05, s * 0.35, s * 0.12, -0.4, 0, Math.PI * 2); g.fill();
  } else if (id === 'copper') {
    // sardine
    g.fillStyle = '#a9c2d4'; g.beginPath(); g.ellipse(0, 0, s * 1.2, s * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5f7f99'; g.beginPath(); g.ellipse(0, -s * 0.15, s * 1.1, s * 0.22, 0, Math.PI, 0); g.fill();
    g.save(); g.translate(s * 1.05, 0); g.rotate(tail); g.fillStyle = '#7f9bb3'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.6, -s * 0.45); g.lineTo(s * 0.6, s * 0.45); g.fill(); g.restore();
    eye(g, -s * 0.8, -s * 0.06, s * 0.13);
  } else if (id === 'silver') {
    // clownfish
    g.fillStyle = '#ff8a2a'; g.beginPath(); g.ellipse(0, 0, s, s * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.ellipse(0, 0, s, s * 0.6, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#fff'; for (const bx of [-0.45, 0.25]) g.fillRect(bx * s, -s, s * 0.22, s * 2);
    g.fillStyle = '#2b1a0e'; for (const bx of [-0.47, -0.23, 0.23, 0.47]) g.fillRect(bx * s, -s, s * 0.04, s * 2);
    g.restore();
    g.save(); g.translate(s * 0.9, 0); g.rotate(tail); g.fillStyle = '#ff8a2a'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.7, -s * 0.7, s * 0.6, 0); g.quadraticCurveTo(s * 0.7, s * 0.7, 0, 0); g.fill(); g.restore();
    eye(g, -s * 0.6, -s * 0.1, s * 0.15);
  } else if (id === 'gold') {
    // swordfish
    g.fillStyle = '#3f76d6'; g.beginPath(); g.ellipse(0, 0, s * 1.4, s * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c9dcff'; g.beginPath(); g.ellipse(0, s * 0.14, s * 1.25, s * 0.2, 0, 0, Math.PI); g.fill();
    g.fillStyle = '#2a55a8'; g.beginPath(); g.moveTo(-s * 0.6, -s * 0.3); g.lineTo(-s * 0.1, -s * 1.1); g.lineTo(s * 0.2, -s * 0.35); g.fill();
    g.strokeStyle = '#2a55a8'; g.lineWidth = s * 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 1.35, -s * 0.05); g.lineTo(-s * 2.5, -s * 0.12); g.stroke();
    g.save(); g.translate(s * 1.3, 0); g.rotate(tail); g.fillStyle = '#2a55a8'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.5, -s * 0.8); g.lineTo(s * 0.25, 0); g.lineTo(s * 0.5, s * 0.8); g.fill(); g.restore();
    eye(g, -s * 0.95, -s * 0.08, s * 0.12);
  } else if (id === 'emerald') {
    // anglerfish with its lure lit
    const gl = g.createRadialGradient(-s * 1.5, -s * 1.4, 0, -s * 1.5, -s * 1.4, s * 1.6);
    gl.addColorStop(0, 'rgba(160,255,220,0.8)'); gl.addColorStop(1, 'rgba(160,255,220,0)');
    g.fillStyle = gl; g.fillRect(-s * 3.2, -s * 3, s * 3.4, s * 3.4);
    g.fillStyle = '#2b4a4a'; g.beginPath(); g.arc(0, 0, s, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(s * 0.9, 0); g.rotate(tail); g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.7, -s * 0.6); g.lineTo(s * 0.7, s * 0.6); g.fill(); g.restore();
    g.fillStyle = '#0d1a1a'; g.beginPath(); g.moveTo(-s, -s * 0.1); g.lineTo(-s * 0.2, s * 0.2); g.lineTo(-s * 0.9, s * 0.6); g.fill();
    g.fillStyle = '#f5f5f0'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-s * 0.95 + i * s * 0.18, -s * 0.05 + i * s * 0.07); g.lineTo(-s * 0.85 + i * s * 0.18, s * 0.12 + i * s * 0.07); g.lineTo(-s * 0.78 + i * s * 0.18, -s * 0.0 + i * s * 0.07); g.fill(); }
    g.strokeStyle = '#2b4a4a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-s * 0.3, -s * 0.9); g.quadraticCurveTo(-s * 1.2, -s * 2, -s * 1.5, -s * 1.4); g.stroke();
    g.fillStyle = '#b8fff0'; g.beginPath(); g.arc(-s * 1.5, -s * 1.4, s * 0.2 + Math.sin(now * 0.008) * s * 0.05, 0, Math.PI * 2); g.fill();
    eye(g, -s * 0.4, -s * 0.4, s * 0.18);
  } else {
    // leviathan: a glowing sea serpent
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, s * 4);
    gl.addColorStop(0, 'rgba(140,220,255,0.55)'); gl.addColorStop(1, 'rgba(140,220,255,0)');
    g.fillStyle = gl; g.fillRect(-s * 4, -s * 4, s * 8, s * 8);
    g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? '#8fe6ff' : '#2a6f9e'; g.lineWidth = pass ? s * 0.25 : s * 0.7;
      g.beginPath();
      for (let i = 0; i <= 20; i++) { const t = i / 20, px = -s * 1.2 + t * s * 4, py = Math.sin(t * Math.PI * 2 + now * 0.004) * s * 0.6 * t; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
      g.stroke();
    }
    g.fillStyle = '#2a6f9e'; g.beginPath(); g.ellipse(-s * 1.3, 0, s * 0.75, s * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c9a6ff'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-s * 1.4 + i * s * 0.25, -s * 0.4); g.lineTo(-s * 1.2 + i * s * 0.25, -s * 0.95); g.lineTo(-s * 1.05 + i * s * 0.25, -s * 0.35); g.fill(); }
    g.fillStyle = '#ffef8a'; g.beginPath(); g.arc(-s * 1.55, -s * 0.12, s * 0.14, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
function eye(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#111'; g.beginPath(); g.arc(x - r * 0.2, y, r * 0.55, 0, Math.PI * 2); g.fill();
}
export { mix };
