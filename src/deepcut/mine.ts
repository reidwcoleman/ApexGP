// Deep Cut's Mine: a cross-section of the ground. Sky, hills, trees and a wooden headframe at the surface;
// roots, rock layers that change with depth (topsoil, clay, sandstone, limestone, shale, granite, basalt,
// magma), buried bones, chests and a dinosaur, crystal caves, an underground lake, lava; the timbered
// shaft you've cut, each answer as a gem in its wall, and the drill robot at the bottom.
import { Scene, hash, ramp, mix, type Find } from './scene.ts';

const ROCK: [number, string][] = [[0, '#6e4b2f'], [130, '#93583a'], [450, '#c0864f'], [950, '#d6c094'], [1500, '#7a6c7c'], [2200, '#8c8189'], [3000, '#433a47'], [4000, '#3a1d1a'], [5000, '#2a0d0b']];
const SPECK: [number, string][] = [[0, '#4e3420'], [130, '#723f26'], [450, '#9a6638'], [950, '#b29d70'], [1500, '#5a4d5e'], [2200, '#cbc2c8'], [3000, '#5d5464'], [4000, '#ff8a3d'], [5000, '#ffb347']];

export class Mine extends Scene {
  protected skyMetres() { return this.h * 0.2 / this.ppm; }
  colAt(m: number) { return this.w * this.colX + Math.sin(m * 0.004) * 24 + Math.sin(m * 0.012 + 1.3) * 8; }

  protected tick() {
    if (this.digging && !this.calm) {
      const x = this.colAt(this.depth), y = this.yOf(this.depth) + 20;
      const sp = ramp(SPECK, this.depth + 10);
      for (let i = 0; i < 3; i++) this.spray(x + (Math.random() - 0.5) * 26, y, i ? sp : ramp(ROCK, this.depth), (Math.random() - 0.5) * 340, -90 - Math.random() * 220, 1.5 + Math.random() * 3, 0.5 + Math.random() * 0.4, 700);
      if (Math.random() < 0.3) this.spray(x + (Math.random() - 0.5) * 10, y, '#ffe9a0', (Math.random() - 0.5) * 400, -100 - Math.random() * 200, 1.5, 0.3, 300, true);
    }
  }

  protected drawWorld(now: number, top: number, bottom: number) {
    const g = this.g, w = this.w, h = this.h;
    const surf = this.yOf(0);
    if (surf > -10) this.surface(surf, now);
    // rock bands with wavy edges
    const band = 32;
    for (let b = Math.floor(Math.max(0, top) / band); b <= Math.ceil(bottom / band); b++) {
      const m = b * band;
      const base = ramp(ROCK, m), shade = (hash(b) - 0.5) * 0.18;
      g.fillStyle = shade > 0 ? mix(base, '#fff3e0', shade) : mix(base, '#000000', -shade);
      const ya = (x: number, mm: number) => this.yOf(mm) + Math.sin(x * 0.011 + mm * 0.3) * 5 + Math.sin(x * 0.033 + mm) * 2;
      g.beginPath(); g.moveTo(-20, ya(-20, m));
      for (let x = -20; x <= w + 40; x += 28) g.lineTo(x, ya(x, m));
      for (let x = w + 40; x >= -20; x -= 28) g.lineTo(x, ya(x, m + band) + 1);
      g.closePath(); g.fill();
    }
    if (top < 80) this.roots(now);
    // features, fixed to the rock
    const cell = 60;
    for (let c = Math.floor(Math.max(0, top - 60) / cell); c <= Math.ceil((bottom + 60) / cell); c++) this.cellStuff(c, cell, now);
    this.landmarks(now, top, bottom);
    this.shaft(top, bottom, now);
    if (surf > -260 && surf < h + 200) this.headframe(this.colAt(0), surf, now);
  }

  private surface(surf: number, now: number) {
    const g = this.g, w = this.w, h = this.h;
    const sky = g.createLinearGradient(0, surf - h, 0, surf);
    sky.addColorStop(0, '#7fc8f0'); sky.addColorStop(0.55, '#bfe3f2'); sky.addColorStop(0.85, '#ffe6bd'); sky.addColorStop(1, '#ffd49a');
    g.fillStyle = sky; g.fillRect(-20, -20, w + 40, surf + 20);
    // sun
    const sx = w * 0.84, sy = surf - Math.min(h * 0.55, 330);
    const glow = g.createRadialGradient(sx, sy, 10, sx, sy, 150);
    glow.addColorStop(0, 'rgba(255,248,214,0.9)'); glow.addColorStop(1, 'rgba(255,248,214,0)');
    g.fillStyle = glow; g.fillRect(sx - 150, sy - 150, 300, 300);
    g.fillStyle = '#fff6cf'; g.beginPath(); g.arc(sx, sy, 40, 0, Math.PI * 2); g.fill();
    // clouds
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 331 + now * 0.008 * (1 + i * 0.3)) % (w + 360)) - 180, cy = surf - 180 - i * 60 - (i % 2) * 34;
      if (cy < -60) continue;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      for (const [ex, ey, r] of [[0, 0, 22], [26, -12, 28], [56, -2, 22], [30, 6, 22], [-20, 6, 16]]) { g.beginPath(); g.arc(cx + ex, cy + ey, r, 0, Math.PI * 2); g.fill(); }
    }
    // birds
    g.strokeStyle = 'rgba(60,40,30,0.6)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = ((now * 0.03 + i * 140) % (w + 200)) - 100, by = surf - 230 - i * 24 + Math.sin(now * 0.002 + i) * 8, f = Math.sin(now * 0.012 + i * 2) * 5;
      g.beginPath(); g.moveTo(bx - 8, by - f); g.quadraticCurveTo(bx - 4, by - 4, bx, by); g.quadraticCurveTo(bx + 4, by - 4, bx + 8, by - f); g.stroke();
    }
    // hills
    const hill = (col: string, base: number, amp: number, f: number, ph: number) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(-20, surf);
      for (let x = -20; x <= w + 40; x += 24) g.lineTo(x, surf - base - Math.sin(x * f + ph) * amp - Math.sin(x * f * 2.7 + ph) * amp * 0.3);
      g.lineTo(w + 40, surf); g.fill();
    };
    hill('#a9cf8a', 70, 30, 0.004, 1); hill('#8cbf6a', 38, 18, 0.008, 3);
    // trees
    for (let i = 0; i < 14; i++) {
      const tx = hash(i * 17 + 3) * w, s = 0.7 + hash(i * 5) * 0.6;
      if (Math.abs(tx - this.colAt(0)) < 110) continue;
      const ty = surf - 6, sway = Math.sin(now * 0.0015 + i) * 2;
      g.fillStyle = '#6b4226'; g.fillRect(tx - 3 * s, ty - 26 * s, 6 * s, 26 * s);
      if (hash(i) > 0.5) {
        g.fillStyle = '#4f9a48'; g.beginPath(); g.arc(tx + sway, ty - 36 * s, 18 * s, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#6fba5a'; g.beginPath(); g.arc(tx - 5 * s + sway, ty - 41 * s, 10 * s, 0, Math.PI * 2); g.fill();
      } else {
        g.fillStyle = '#3f7f47';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(tx - (20 - k * 4) * s + sway, ty - (16 + k * 14) * s); g.lineTo(tx + sway * 1.3, ty - (44 + k * 14) * s); g.lineTo(tx + (20 - k * 4) * s + sway, ty - (16 + k * 14) * s); g.fill(); }
      }
    }
    // grass lip with flowers
    g.fillStyle = '#6fa64a'; g.fillRect(-20, surf - 7, w + 40, 13);
    g.fillStyle = '#8ec95e';
    for (let x = -10; x < w + 20; x += 8) { const hgt = 8 + hash(x) * 8 + Math.sin(now * 0.002 + x) * 1.5; g.beginPath(); g.moveTo(x, surf - 5); g.lineTo(x + 3, surf - 5 - hgt); g.lineTo(x + 6, surf - 5); g.fill(); }
    for (let i = 0; i < 22; i++) {
      const fx = hash(i * 31 + 7) * w; if (Math.abs(fx - this.colAt(0)) < 60) continue;
      g.fillStyle = ['#ff7a8a', '#ffd34d', '#ffffff', '#b38bff'][i % 4];
      g.beginPath(); g.arc(fx, surf - 12, 3, 0, Math.PI * 2); g.fill();
    }
  }

  private roots(now: number) {
    const g = this.g;
    g.strokeStyle = 'rgba(70,40,20,0.55)'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const x0 = hash(i * 17 + 3) * this.w; if (Math.abs(x0 - this.colAt(0)) < 90) continue;
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(x0, this.yOf(0));
      let x = x0;
      for (let m = 4; m < 50; m += 6) { x += Math.sin(m * 0.3 + i) * 4; g.lineTo(x, this.yOf(m)); }
      g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, this.yOf(10)); g.quadraticCurveTo(x0 + 14, this.yOf(22), x0 + 22 + Math.sin(now * 0.0005) , this.yOf(34)); g.stroke();
    }
  }

  private cellStuff(c: number, cell: number, now: number) {
    const g = this.g;
    const m = c * cell, sp = ramp(SPECK, m), hot = m > 4000;
    for (let i = 0; i < 10; i++) {
      const r = hash(c * 131 + i * 7 + 1), r2 = hash(c * 97 + i * 13 + 5), r3 = hash(c * 53 + i * 3 + 9);
      const x = r * this.w, y = this.yOf(m + r2 * cell);
      if (Math.abs(x - this.colAt(m)) < 40) continue;
      g.fillStyle = sp; g.globalAlpha = hot ? 0.45 + 0.45 * Math.sin(now * 0.003 + i + c) : 0.6;
      if (r3 < 0.72) { g.beginPath(); g.ellipse(x, y, 2 + r3 * 4, 1.5 + r3 * 3, r2 * 3, 0, Math.PI * 2); g.fill(); }
      else { g.beginPath(); g.ellipse(x, y, 8 + r2 * 9, 6 + r * 5, r * 3, 0, Math.PI * 2); g.fill(); g.globalAlpha *= 0.45; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x - 3, y - 2, 3.5, 2, 0, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    }
    // one buried thing in some cells
    const pick = hash(c * 7919 + 11);
    if (pick > 0.32 || m < 20) return;
    const x = hash(c * 313) * this.w, y = this.yOf(m + hash(c * 211) * cell);
    if (Math.abs(x - this.colAt(m)) < 90) return;
    const kind = Math.floor(hash(c * 41) * 6);
    if (m > 3800) { this.lava(x, y, 26 + hash(c) * 24, now); return; }
    if (m > 1300 && kind < 2) { this.crystals(x, y, 30 + hash(c) * 20, c, now); return; }
    if (kind === 0 || kind === 1) this.fossil(x, y, 10 + hash(c * 3) * 10, sp);
    else if (kind === 2) this.bone(x, y, hash(c * 9) * 3, '#efe3c8');
    else if (kind === 3 && m < 2200) this.chest(x, y);
    else if (kind === 4) this.skull(x, y);
    else this.pebbles(x, y, c);
  }

  private landmarks(now: number, top: number, bottom: number) {
    // a dinosaur at 700 m, an underground lake at 1900 m, a crystal cavern at 2700 m, a magma pool at 4300 m
    const g = this.g;
    const near = (m: number, span: number) => m + span > top && m - span < bottom;
    const side = (k: number) => (this.colX < 0.4 ? this.w * (0.55 + k * 0.1) : (k % 2 ? this.w * 0.2 : this.w * 0.78));
    if (near(700, 200)) this.dino(side(0), this.yOf(700));
    if (near(1900, 200)) {
      const x = side(1), y = this.yOf(1900);
      g.fillStyle = 'rgba(15,10,20,0.6)'; g.beginPath(); g.ellipse(x, y, 170, 60, 0, 0, Math.PI * 2); g.fill();
      const wat = g.createLinearGradient(0, y, 0, y + 55);
      wat.addColorStop(0, '#3fb0d9'); wat.addColorStop(1, '#14507a');
      g.fillStyle = wat; g.beginPath(); g.ellipse(x, y + 8, 160, 46, 0, 0, Math.PI); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.beginPath();
      for (let i = -150; i <= 150; i += 10) g.lineTo(x + i, y + 8 + Math.sin(now * 0.003 + i * 0.1) * 1.5);
      g.stroke();
      for (let i = 0; i < 6; i++) { const sx = x - 120 + i * 48; g.fillStyle = '#6d6474'; g.beginPath(); g.moveTo(sx - 8, y - 56 + (i % 2) * 6); g.lineTo(sx + 8, y - 56 + (i % 2) * 6); g.lineTo(sx, y - 20 - (i % 3) * 8); g.fill(); }
    }
    if (near(2700, 200)) { this.crystals(side(2), this.yOf(2700), 90, 77, now); }
    if (near(4300, 220)) this.lava(side(3), this.yOf(4300), 150, now);
  }

  private shaft(top: number, bottom: number, now: number) {
    const g = this.g;
    const sTop = Math.max(0, top - 10), sBot = Math.min(this.depth, bottom + 10);
    if (sBot <= sTop) return;
    const W = 26;
    g.beginPath();
    for (let m = sTop; m <= sBot; m += 5) g.lineTo(this.colAt(m) - W, this.yOf(m));
    for (let m = sBot; m >= sTop; m -= 5) g.lineTo(this.colAt(m) + W, this.yOf(m));
    g.closePath();
    const sh = g.createLinearGradient(this.colAt(this.depth) - W, 0, this.colAt(this.depth) + W, 0);
    sh.addColorStop(0, 'rgba(20,10,4,0.92)'); sh.addColorStop(0.5, 'rgba(48,28,14,0.85)'); sh.addColorStop(1, 'rgba(20,10,4,0.92)');
    g.fillStyle = sh; g.fill();
    g.strokeStyle = 'rgba(255,220,170,0.25)'; g.lineWidth = 3; g.stroke();
    // timber frames every 40 m, a lamp on every other
    for (let m = Math.ceil(sTop / 40) * 40; m <= sBot - 6; m += 40) {
      const x = this.colAt(m), y = this.yOf(m);
      g.fillStyle = '#8a5a30'; g.fillRect(x - W, y - 3, W * 2, 6);
      g.fillStyle = '#6b4220'; g.fillRect(x - W, y - 3, 5, 18); g.fillRect(x + W - 5, y - 3, 5, 18);
      if ((m / 40) % 2 === 0) {
        const lx = x + W - 9, ly = y + 12, fl = 0.85 + Math.sin(now * 0.01 + m) * 0.08;
        const lg = g.createRadialGradient(lx, ly, 0, lx, ly, 48);
        lg.addColorStop(0, `rgba(255,200,110,${0.5 * fl})`); lg.addColorStop(1, 'rgba(255,200,110,0)');
        g.fillStyle = lg; g.fillRect(lx - 48, ly - 48, 96, 96);
        g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(lx, ly, 3.5, 0, Math.PI * 2); g.fill();
      }
    }
    // ladder
    g.strokeStyle = 'rgba(214,170,110,0.5)'; g.lineWidth = 2; g.beginPath();
    for (let m = Math.ceil(sTop / 10) * 10; m <= sBot; m += 10) { const x = this.colAt(m) - 8; g.moveTo(x - 7, this.yOf(m)); g.lineTo(x + 7, this.yOf(m)); }
    g.stroke();
  }

  private headframe(x: number, y: number, now: number) {
    const g = this.g;
    g.lineCap = 'round';
    g.strokeStyle = '#6b3e1e'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(x - 50, y - 2); g.lineTo(x - 9, y - 104); g.moveTo(x + 50, y - 2); g.lineTo(x + 9, y - 104);
    g.moveTo(x - 35, y - 38); g.lineTo(x + 35, y - 38); g.moveTo(x - 22, y - 72); g.lineTo(x + 22, y - 72); g.stroke();
    g.lineWidth = 3.5; g.beginPath(); g.moveTo(x - 35, y - 38); g.lineTo(x + 22, y - 72); g.moveTo(x + 35, y - 38); g.lineTo(x - 22, y - 72); g.stroke();
    const a = now * 0.001 * (this.digging ? 8 : 0.5);
    g.fillStyle = '#4e2c14'; g.beginPath(); g.arc(x, y - 108, 18, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#f0b866'; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 108, 14, 0, Math.PI * 2); g.stroke();
    g.beginPath(); for (let i = 0; i < 4; i++) { const t = a + (i * Math.PI) / 2; g.moveTo(x, y - 108); g.lineTo(x + Math.cos(t) * 14, y - 108 + Math.sin(t) * 14); } g.stroke();
    g.strokeStyle = 'rgba(40,24,12,0.85)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(x + 14, y - 108); g.lineTo(x + 14, Math.min(this.h + 10, this.yOf(this.depth) - 34)); g.stroke();
    // flag
    g.strokeStyle = '#4e2c14'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y - 126); g.lineTo(x, y - 156); g.stroke();
    g.fillStyle = '#ff6a3d'; g.beginPath(); g.moveTo(x, y - 156);
    for (let i = 0; i <= 6; i++) g.lineTo(x + i * 4.5, y - 156 + i * 0.6 + Math.sin(now * 0.008 + i) * 2);
    for (let i = 6; i >= 0; i--) g.lineTo(x + i * 4.5, y - 143 + Math.sin(now * 0.008 + i) * 2);
    g.fill();
    // crates, cart and pick
    g.fillStyle = '#c4884a'; g.fillRect(x - 104, y - 24, 28, 22); g.strokeStyle = '#7a4a26'; g.lineWidth = 2; g.strokeRect(x - 104, y - 24, 28, 22);
    g.beginPath(); g.moveTo(x - 104, y - 24); g.lineTo(x - 76, y - 2); g.stroke();
    g.fillStyle = '#7d828f'; g.beginPath(); g.moveTo(x + 66, y - 22); g.lineTo(x + 106, y - 22); g.lineTo(x + 100, y - 6); g.lineTo(x + 72, y - 6); g.fill();
    g.fillStyle = '#c38a52'; g.beginPath(); g.ellipse(x + 86, y - 22, 18, 6, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#2b1a0e'; g.beginPath(); g.arc(x + 76, y - 4, 4, 0, Math.PI * 2); g.arc(x + 96, y - 4, 4, 0, Math.PI * 2); g.fill();
  }

  protected drawRig(x: number, y: number, now: number) {
    const g = this.g;
    const dig = this.digging;
    const bob = dig ? Math.sin(now * 0.06) * 1.6 : Math.sin(now * 0.003) * 2.2;
    g.save(); g.translate(x, y - 18 + bob);
    // lamp beam
    const beam = g.createRadialGradient(0, 14, 0, 0, 40, 90);
    beam.addColorStop(0, 'rgba(255,236,170,0.45)'); beam.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = beam; g.beginPath(); g.moveTo(-8, 4); g.lineTo(-48, 96); g.lineTo(48, 96); g.lineTo(8, 4); g.fill();
    // tracks / arms
    g.fillStyle = '#5b3a22'; g.beginPath(); g.roundRect(-24, -6, 8, 18, 4); g.roundRect(16, -6, 8, 18, 4); g.fill();
    // body
    g.fillStyle = '#c95f17'; g.beginPath(); g.roundRect(-20, -26, 40, 36, 13); g.fill();
    g.fillStyle = '#f28b30'; g.beginPath(); g.roundRect(-20, -28, 40, 34, 13); g.fill();
    g.fillStyle = '#ffbe6b'; g.beginPath(); g.roundRect(-15, -25, 30, 9, 5); g.fill();
    // face screen
    g.fillStyle = '#3a210f'; g.beginPath(); g.roundRect(-13, -14, 26, 15, 6); g.fill();
    const blink = (now % 3200) < 120;
    g.fillStyle = '#9ff0ff';
    if (dig) { g.fillRect(-9, -8, 7, 2.5); g.fillRect(2, -8, 7, 2.5); }
    else if (blink) { g.fillRect(-9, -7, 6, 1.6); g.fillRect(3, -7, 6, 1.6); }
    else { g.beginPath(); g.arc(-5, -7, 3, 0, Math.PI * 2); g.arc(5, -7, 3, 0, Math.PI * 2); g.fill(); }
    // antenna + light
    g.strokeStyle = '#5b3a22'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -28); g.lineTo(0, -38); g.stroke();
    const on = 0.6 + 0.4 * Math.sin(now * 0.008);
    g.fillStyle = `rgba(255,90,60,${on})`; g.beginPath(); g.arc(0, -40, 4, 0, Math.PI * 2); g.fill();
    // drill bit
    g.fillStyle = '#d4d8e0'; g.beginPath(); g.moveTo(-15, 6); g.lineTo(15, 6); g.lineTo(0, 36); g.closePath(); g.fill();
    g.save(); g.clip();
    g.strokeStyle = '#7d828f'; g.lineWidth = 3.5;
    const off = (now * (dig ? 0.12 : 0.01)) % 10;
    for (let i = -2; i < 6; i++) { const yy = 6 + i * 10 + off; g.beginPath(); g.moveTo(-16, yy); g.lineTo(16, yy - 7); g.stroke(); }
    g.restore();
    g.restore();
  }

  protected drawFind(f: Find, x: number, y: number, now: number) {
    const age = f.born ? Math.min(1, (now - f.born) / 500) : 1;
    const pop = age < 1 ? 1 + Math.sin(age * Math.PI) * 0.6 : 1;
    gem(this.g, x, y, 13 * pop, f.id, f.color, now);
    this.label(f.label, x, y, f.side, age, f.color);
  }

  protected drawOver(_now: number, top: number, bottom: number) {
    this.ruler(top, bottom);
    this.vignette(Math.min(0.6, 0.15 + Math.max(0, this.cam) / 5500));
  }

  // ---- props --------------------------------------------------------------------------------------
  private fossil(x: number, y: number, r: number, c: string) {
    const g = this.g;
    g.strokeStyle = c; g.lineWidth = 2; g.globalAlpha = 0.75;
    g.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.2) { const rr = (r * a) / (Math.PI * 5); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.stroke(); g.globalAlpha = 1;
  }
  private bone(x: number, y: number, rot: number, c: string) {
    const g = this.g;
    g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = c;
    g.fillRect(-12, -2.5, 24, 5);
    for (const sx of [-12, 12]) for (const sy of [-3, 3]) { g.beginPath(); g.arc(sx, sy, 4, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  private skull(x: number, y: number) {
    const g = this.g;
    g.fillStyle = '#efe3c8'; g.beginPath(); g.arc(x, y, 10, Math.PI, 0); g.lineTo(x + 8, y + 8); g.lineTo(x - 8, y + 8); g.fill();
    g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(x - 4, y, 2.6, 0, Math.PI * 2); g.arc(x + 4, y, 2.6, 0, Math.PI * 2); g.fill();
    g.fillRect(x - 0.8, y + 3, 1.6, 3);
  }
  private chest(x: number, y: number) {
    const g = this.g;
    g.fillStyle = '#7a4520'; g.beginPath(); g.roundRect(x - 16, y - 8, 32, 20, 3); g.fill();
    g.fillStyle = '#9a5a2a'; g.beginPath(); g.ellipse(x, y - 8, 16, 7, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#f3c24d'; g.fillRect(x - 16, y - 2, 32, 3); g.fillRect(x - 3, y - 5, 6, 8);
    g.fillStyle = 'rgba(255,220,100,0.8)'; g.beginPath(); g.arc(x + 10, y - 13, 2, 0, Math.PI * 2); g.fill();
  }
  private pebbles(x: number, y: number, c: number) {
    const g = this.g;
    for (let i = 0; i < 5; i++) { g.fillStyle = mix('#8a7a6a', '#c9b8a2', hash(c + i)); g.beginPath(); g.ellipse(x + (i - 2) * 9, y + hash(c * i) * 6, 6, 4.5, 0, 0, Math.PI * 2); g.fill(); }
  }
  private crystals(x: number, y: number, r: number, seed: number, now: number) {
    const g = this.g;
    g.fillStyle = 'rgba(12,6,20,0.6)'; g.beginPath(); g.ellipse(x, y, r * 1.6, r * 0.8, 0, 0, Math.PI * 2); g.fill();
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 1.8);
    glow.addColorStop(0, 'rgba(160,120,255,0.35)'); glow.addColorStop(1, 'rgba(160,120,255,0)');
    g.fillStyle = glow; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
    const n = 5 + Math.floor(r / 12);
    for (let i = 0; i < n; i++) {
      const cx = x + (hash(seed * 7 + i) - 0.5) * r * 2.4, hgt = r * (0.4 + hash(seed + i * 3) * 0.6), lean = (hash(seed * 3 + i) - 0.5) * 0.6;
      const col = ['#b48cff', '#7ee0ff', '#ff9ed8'][i % 3], tw = 0.7 + 0.3 * Math.sin(now * 0.003 + i);
      g.save(); g.translate(cx, y + r * 0.6); g.rotate(lean);
      g.globalAlpha = tw; g.fillStyle = col;
      g.beginPath(); g.moveTo(-6, 0); g.lineTo(-5, -hgt * 0.8); g.lineTo(0, -hgt); g.lineTo(5, -hgt * 0.8); g.lineTo(6, 0); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.moveTo(-5, -hgt * 0.8); g.lineTo(0, -hgt); g.lineTo(0, 0); g.lineTo(-6, 0); g.fill();
      g.restore(); g.globalAlpha = 1;
    }
  }
  private lava(x: number, y: number, r: number, now: number) {
    const g = this.g;
    const glow = g.createRadialGradient(x, y, 0, x, y, r * 2);
    glow.addColorStop(0, 'rgba(255,140,40,0.55)'); glow.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = glow; g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
    const lg = g.createLinearGradient(0, y - r * 0.4, 0, y + r * 0.4);
    lg.addColorStop(0, '#ffd257'); lg.addColorStop(0.5, '#ff7a1f'); lg.addColorStop(1, '#c2280e');
    g.fillStyle = lg; g.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.3) { const rr = r * (1 + Math.sin(a * 3 + now * 0.002) * 0.08); g.lineTo(x + Math.cos(a) * rr * 1.5, y + Math.sin(a) * rr * 0.45); }
    g.fill();
    g.fillStyle = 'rgba(255,240,180,0.8)';
    for (let i = 0; i < 3; i++) { const bx = x + Math.sin(now * 0.001 + i * 2) * r, by = y + Math.cos(now * 0.0013 + i) * r * 0.15; g.beginPath(); g.arc(bx, by, 2 + (Math.sin(now * 0.004 + i) + 1) * 1.5, 0, Math.PI * 2); g.fill(); }
  }
  private dino(x: number, y: number) {
    const g = this.g;
    g.strokeStyle = '#efe3c8'; g.fillStyle = '#efe3c8'; g.lineCap = 'round'; g.globalAlpha = 0.85;
    // spine
    g.lineWidth = 5; g.beginPath(); g.moveTo(x - 120, y + 10); g.quadraticCurveTo(x - 40, y - 40, x + 40, y - 20); g.quadraticCurveTo(x + 80, y - 14, x + 100, y - 30); g.stroke();
    // ribs
    g.lineWidth = 3;
    for (let i = 0; i < 7; i++) { const t = i / 6, bx = x - 70 + t * 100, by = y - 28 + Math.sin(t * Math.PI) * -10; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 10, by + 30, bx - 2, by + 42 - Math.abs(t - 0.5) * 20); g.stroke(); }
    // legs
    g.lineWidth = 5; g.beginPath(); g.moveTo(x - 50, y - 10); g.lineTo(x - 60, y + 30); g.lineTo(x - 50, y + 56); g.moveTo(x + 20, y - 18); g.lineTo(x + 14, y + 24); g.lineTo(x + 24, y + 56); g.stroke();
    // skull
    g.beginPath(); g.moveTo(x + 98, y - 40); g.lineTo(x + 140, y - 36); g.lineTo(x + 138, y - 22); g.lineTo(x + 100, y - 18); g.closePath(); g.fill();
    g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(x + 112, y - 32, 3.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(x + 116 + i * 4, y - 22); g.lineTo(x + 118 + i * 4, y - 18); } g.stroke();
    g.globalAlpha = 1;
  }
}

/** a gem (or a pebble) drawn on a canvas */
export function gem(g: CanvasRenderingContext2D, x: number, y: number, s: number, id: string, color: string, now: number) {
  if (id === 'pebble') {
    g.fillStyle = color; g.beginPath(); g.ellipse(x, y, s, s * 0.78, 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.32)'; g.beginPath(); g.ellipse(x - s * 0.3, y - s * 0.3, s * 0.36, s * 0.22, 0.3, 0, Math.PI * 2); g.fill();
    return;
  }
  const big = id === 'diamond' || id === 'emerald';
  const glow = g.createRadialGradient(x, y, 0, x, y, s * (big ? 3.4 : 2.4));
  glow.addColorStop(0, color + 'aa'); glow.addColorStop(1, color + '00');
  g.fillStyle = glow; g.fillRect(x - s * 4, y - s * 4, s * 8, s * 8);
  if (big) {
    g.save(); g.translate(x, y); g.rotate(now * 0.0008);
    g.fillStyle = color + '40';
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 0.3, -s * 3); g.lineTo(s * 0.3, -s * 3); g.fill(); }
    g.restore();
  }
  g.fillStyle = color;
  g.beginPath(); g.moveTo(x - s, y - s * 0.35); g.lineTo(x - s * 0.5, y - s * 0.85); g.lineTo(x + s * 0.5, y - s * 0.85); g.lineTo(x + s, y - s * 0.35); g.lineTo(x, y + s); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.moveTo(x - s, y - s * 0.35); g.lineTo(x - s * 0.5, y - s * 0.85); g.lineTo(x, y - s * 0.35); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(x, y - s * 0.35); g.lineTo(x + s, y - s * 0.35); g.lineTo(x, y + s); g.closePath(); g.fill();
  const tw = 0.5 + 0.5 * Math.sin(now * 0.004 + x);
  g.fillStyle = `rgba(255,255,255,${0.4 + tw * 0.6})`;
  const sx = x + s * 0.65, sy = y - s * 1.05, r = s * (0.25 + tw * 0.15);
  g.beginPath(); g.moveTo(sx, sy - r * 1.6); g.lineTo(sx + r * 0.35, sy - r * 0.35); g.lineTo(sx + r * 1.6, sy); g.lineTo(sx + r * 0.35, sy + r * 0.35); g.lineTo(sx, sy + r * 1.6); g.lineTo(sx - r * 0.35, sy + r * 0.35); g.lineTo(sx - r * 1.6, sy); g.lineTo(sx - r * 0.35, sy - r * 0.35); g.closePath(); g.fill();
}
