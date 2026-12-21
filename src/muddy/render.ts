// Muddy Sunday: draws a match on a low-resolution canvas that is scaled up in whole pixels.
import { Match, W, MID, type Body, type Sky } from './match.ts';
import { ROUTES } from './playbook.ts';
import { Ground, XS, YS, OX, TOP, WORLD_W, WORLD_H, wx, wy } from './field.ts';
import { canvas, sprite, FW, FH, PADX, PADY } from './sprites.ts';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; col: string; s: number; flat?: boolean }
const INK = '#1a1420';
export class View {
  g: CanvasRenderingContext2D; buf: HTMLCanvasElement; w = 480; h = 270; scale = 3; css = 1;
  camX = 300; camY = 20; ground!: Ground; bits: Bit[] = []; shake = 0; roar = 0; time = 0; zoomed = false;
  /** room the page's own panels take at the bottom, in css pixels */
  floor = 0;
  constructor(public el: HTMLCanvasElement) { this.buf = el; this.g = el.getContext('2d', { alpha: false })!; this.resize(); }
  resize() {
    const dpr = Math.min(3, devicePixelRatio || 1), W0 = innerWidth * dpr, H0 = innerHeight * dpr;
    this.scale = Math.max(1, Math.round(W0 < H0 ? (H0 * 0.6) / WORLD_H : Math.min(H0 / 262, W0 / 380) + 0.15));
    this.w = Math.ceil(W0 / this.scale); this.h = Math.ceil(H0 / this.scale); this.css = this.scale / dpr;
    this.el.width = this.w; this.el.height = this.h; this.el.style.width = `${this.w * this.css}px`; this.el.style.height = `${this.h * this.css}px`; this.g.imageSmoothingEnabled = false;
  }
  load(m: Match, sky: Sky, host = 0) { this.ground = new Ground(m.teams[host].club, m.teams[1 - host].club, sky); this.bits = []; this.camX = wx(m.los) - this.w / 2; }
  toWorld(cx: number, cy: number) { return { x: (cx / this.css + this.camX - OX) / XS, y: (cy / this.css + this.camY - TOP) / YS }; }
  toScreen(x: number, y: number, z = 0) { return { x: (wx(x) - this.camX) * this.css, y: (wy(y) - z * 6 - this.camY) * this.css }; }

  splash(x: number, y: number, n: number, col?: string[]) { const c = col ?? (this.ground.sky === 'snow' ? ['#ffffff', '#dfe9f2', '#8a7a72'] : ['#6f4e32', '#4a3223', '#86643f', '#4f9a4a']); for (let i = 0; i < n; i++) this.bits.push({ x, y, z: 0.3, vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 7, vz: 3 + Math.random() * 7, t: 0.5 + Math.random() * 0.4, col: c[(Math.random() * c.length) | 0], s: Math.random() < 0.4 ? 2 : 1 }); }
  confetti(cols: string[]) { for (let i = 0; i < 160; i++) { const p = this.toWorld(Math.random() * innerWidth, 0); this.bits.push({ x: p.x, y: p.y + Math.random() * 50, z: 18 + Math.random() * 25, vx: (Math.random() - 0.5) * 6, vy: 0, vz: -2, t: 3.4, col: cols[i % cols.length], s: 2, flat: true }); } }

  frame(m: Match, dt: number, alpha: { trail?: boolean } = {}) {
    void alpha; this.time += dt; this.roar = Math.max(0, this.roar - dt * 0.35); this.shake = Math.max(0, this.shake - dt * 9);
    const g = this.g, b = m.ball, dirn = m.dir(m.poss);
    // the camera leads the play; before a snap it leans the way the ball is going
    let fx = b.x, fy = b.y;
    if (m.phase === 'live' && m.carrier && !(m.scrimmage && !m.runner)) { fx = b.x + dirn * 7; } else if (m.phase === 'live' && b.mode === 'air') { fx = b.x + (b.tx - b.x) * 0.45; fy = b.y + (b.ty - b.y) * 0.45; } else if (m.phase === 'huddle' || m.phase === 'set' || (m.phase === 'live' && m.scrimmage)) fx = b.x + dirn * 13;
    else if (m.phase === 'kick') fx = m.kick.type === 'kickoff' || m.kick.type === 'punt' ? b.x + dirn * 14 : (b.x + (dirn > 0 ? 122 : -2)) / 2;
    if (m.phase === 'live' && m.aiming && m.carrier) fx = m.carrier.x * 0.45 + m.aiming.x * 0.55;
    const fl = this.floor / this.css, viewH = this.h - fl, tx = wx(fx) - this.w / 2, ty = wy(fy) - viewH * 0.56, k = 1 - Math.exp(-dt * (m.phase === 'live' ? 4.6 : 3.2));
    this.camX += (tx - this.camX) * k; this.camY += ((m.o.user === -1 ? 0 : ty) - this.camY) * k;
    this.camX = Math.max(0, Math.min(WORLD_W - this.w, this.camX)); if (WORLD_W < this.w) this.camX = (WORLD_W - this.w) / 2;
    const maxY = WORLD_H - this.h + fl; this.camY = Math.max(0, Math.min(Math.max(0, maxY), this.camY));
    const cx = Math.round(this.camX + (this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0)), cy = Math.round(this.camY + (this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0));

    // town, stands, pitch
    g.fillStyle = '#241d34'; g.fillRect(0, 0, this.w, this.h);
    const T = this.ground.town, px = Math.round(-cx * 0.35); for (let x = (px % T.width) - T.width; x < this.w; x += T.width) g.drawImage(T, x, -cy);
    const fr = this.roar > 0.15 ? (((this.time * 7) | 0) % 2) + 1 : ((this.time * 1.2) | 0) % 4 === 0 ? 1 : 0;
    this.lights(cx, cy); g.drawImage(this.ground.stands[fr], -cx, -cy); g.drawImage(this.ground.field, -cx, TOP - 8 - cy);
    g.save(); g.translate(-cx, -cy);
    this.posts(0, false); this.posts(120, false);
    if (m.unit === 'scrimmage' && m.phase !== 'half' && m.phase !== 'final') { this.vline(m.los, '#4fb7ff'); if (Math.abs(m.first - (m.poss === 0 ? 110 : 10)) > 0.2) this.vline(m.first, '#ffc93c'); }
    if (m.unit === 'scrimmage' && (m.phase === 'set' || m.phase === 'huddle') && m.userOff) this.routes(m);
    // the one being moved, and where a ball will come down
    const me = m.me; if (me && (m.phase === 'live' || m.phase === 'set' || m.phase === 'kick')) this.ring(me.x, me.y, '#ffc93c', 1.05 + Math.sin(this.time * 8) * 0.06);
    if (b.mode === 'air' && m.phase === 'live' && !(m.unit === 'fg' || m.unit === 'xp')) { const s = 1.6 - Math.min(1, b.u) * 0.9; this.ring(b.tx, b.ty, '#ffffff', s); this.cross(b.tx, b.ty, '#ffffff'); }
    if (m.aiming && m.carrier) this.arc(m);
    // everyone, back to front
    const list = [...m.bodies].sort((p, q) => p.y - q.y); let ballDrawn = false;
    for (const p of list) this.shadow(p);
    this.ballShadow(m);
    for (const p of list) { if (!ballDrawn && b.mode !== 'held' && b.y < p.y - 0.4) { this.ball(m); ballDrawn = true; } this.person(m, p); }
    if (!ballDrawn && b.mode !== 'held') this.ball(m);
    if ((m.phase === 'set' || m.phase === 'live') && m.userOff && m.unit === 'scrimmage' && !m.thrown && !m.isRun) this.tags(m);
    if (me && m.phase !== 'dead' && (m.phase === 'live' || m.phase === 'set')) { const x = Math.round(wx(me.x)), y = Math.round(wy(me.y)) - FH - 9 + Math.round(Math.sin(this.time * 6)); g.fillStyle = INK; g.fillRect(x - 4, y - 1, 9, 3); g.fillRect(x - 3, y + 2, 7, 1); g.fillRect(x - 2, y + 3, 5, 1); g.fillRect(x - 1, y + 4, 3, 1); g.fillStyle = '#ffc93c'; g.fillRect(x - 3, y, 7, 1); g.fillRect(x - 2, y + 1, 5, 1); g.fillRect(x - 1, y + 2, 3, 1); g.fillRect(x, y + 3, 1, 1); }
    this.fx(dt); g.restore();
    this.weather(dt, cx, cy);
  }
  private lights(cx: number, cy: number) {
    const g = this.g; for (let i = 0; i < 5; i++) { const x = Math.round(80 + i * 290 - cx * 0.8), y = 2 - cy; g.fillStyle = '#1f1830'; g.fillRect(x + 9, y + 8, 3, 40); g.fillRect(x, y, 21, 10); g.fillStyle = '#fff3c4'; for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) g.fillRect(x + 2 + a * 5, y + 1 + b * 5, 3, 3); g.fillStyle = 'rgba(255,240,180,.09)'; g.fillRect(x - 8, y - 6, 37, 22); g.fillRect(x - 3, y - 2, 27, 14); }
  }
  private vline(x: number, col: string) { const g = this.g; g.globalAlpha = 0.75; g.fillStyle = col; g.fillRect(Math.round(wx(x)) - 1, TOP, 2, Math.round(W * YS)); g.globalAlpha = 1; }
  private posts(x: number, _f: boolean) {
    const g = this.g, X = Math.round(wx(x)), a = Math.round(wy(MID - 3.08)), b = Math.round(wy(MID + 3.08)); g.fillStyle = INK; g.fillRect(X - 1, wy(MID) - 20, 4, 22); g.fillStyle = '#ffc93c'; g.fillRect(X, wy(MID) - 19, 2, 20);
    for (const y of [a, b]) { g.fillStyle = INK; g.fillRect(X - 1, y - 62, 4, 44); g.fillStyle = '#ffc93c'; g.fillRect(X, y - 61, 2, 43); g.fillStyle = '#e8503a'; g.fillRect(X + 2, y - 61, 5, 2); } g.fillStyle = INK; g.fillRect(X - 1, a - 19, 4, b - a + 3); g.fillStyle = '#ffc93c'; g.fillRect(X, a - 19, 2, b - a + 2);
  }
  private ring(x: number, y: number, col: string, r: number) { const g = this.g, X = wx(x), Y = wy(y), rx = r * 9, ry = r * 4.4; g.fillStyle = col; for (let a = 0; a < 6.283; a += 0.16) g.fillRect(Math.round(X + Math.cos(a) * rx), Math.round(Y + Math.sin(a) * ry), 1, 1); }
  private cross(x: number, y: number, col: string) { const g = this.g, X = Math.round(wx(x)), Y = Math.round(wy(y)); g.fillStyle = col; g.fillRect(X - 2, Y, 5, 1); g.fillRect(X, Y - 1, 1, 3); }
  private dots(x0: number, y0: number, x1: number, y1: number, col: string, off = 0) { const g = this.g, d = Math.hypot(x1 - x0, y1 - y0); g.fillStyle = col; for (let i = off; i < d; i += 5) { const t = i / d; g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 2, 2); } }
  private static RT = ['#ff7d5c', '#6fd3ff', '#ffe066', '#b7f07a', '#e6a4ff'];
  private routes(m: Match) {
    const off = (this.time * 14) % 5, d = m.dir(m.poss);
    if (m.isRun) { const rb = m.bodies.find((b) => b.role === 'RB' && b.side === m.poss)!, hx = wx(m.los + d * 1), hy = wy(Math.max(3, Math.min(W - 3, m.spotY + (m.play.gap ?? 0)))); this.dots(wx(rb.hx), wy(rb.hy), hx, hy, '#ffc93c', off); this.dots(hx, hy, hx + d * 50, hy, '#ffc93c', off); this.head(hx + d * 50, hy, d, 0, '#ffc93c'); return; }
    for (const b of m.bodies) if (b.elig >= 0 && b.side === m.poss && b.route.length) {
      const col = View.RT[b.elig]; let x = wx(b.hx), y = wy(b.hy), lx = 1, ly = 0;
      for (const [rx, ry] of b.route) { const nx = wx(Math.max(1, Math.min(119, rx))), ny = wy(ry); this.dots(x, y, nx, ny, col, off); const l = Math.hypot(nx - x, ny - y) || 1; lx = (nx - x) / l; ly = (ny - y) / l; x = nx; y = ny; }
      if (b.stopRt) { this.g.fillStyle = col; this.g.fillRect(x - 2, y - 2, 5, 5); } else this.head(x, y, lx, ly, col);
    }
    void ROUTES;
  }
  private head(x: number, y: number, dx: number, dy: number, col: string) { const g = this.g; g.fillStyle = col; for (let i = 0; i < 5; i++) { const w = i; g.fillRect(Math.round(x - dx * i - dy * w), Math.round(y - dy * i + dx * w), 2, 2); g.fillRect(Math.round(x - dx * i + dy * w), Math.round(y - dy * i - dx * w), 2, 2); } }
  private tags(m: Match) {
    const g = this.g; for (const b of m.bodies) if (b.elig >= 0 && b.side === m.poss && b.route.length) { const x = Math.round(wx(b.x)) - 3, y = Math.round(wy(b.y)) - FH - 9; g.fillStyle = INK; g.fillRect(x - 1, y - 1, 9, 9); g.fillStyle = View.RT[b.elig]; g.fillRect(x, y, 7, 7); g.fillStyle = INK; const N = ['010110010010111', '110001010100111', '110001010001110', '101101111001001', '111100110001110'][b.elig]; for (let k = 0; k < 15; k++) if (N[k] === '1') g.fillRect(x + 2 + (k % 3), y + 1 + ((k / 3) | 0), 1, 1); }
  }
  private arc(m: Match) {
    const q = m.carrier!, a = m.aiming!, max = 34 + q.who.pow * 0.3; let dx = a.x - q.x, dy = a.y - q.y; const d0 = Math.hypot(dx, dy), d = Math.min(d0, max); if (d0 > 0) { dx *= d / d0; dy *= d / d0; }
    const ap = 0.8 + d * 0.15, n = Math.max(6, (d * 0.8) | 0), g = this.g, off = (this.time * 3) % 1;
    for (let i = 0; i < n; i++) { const u = (i + off) / n, z = 2 + (1.2 - 2) * u + 4 * ap * u * (1 - u), x = Math.round(wx(q.x + dx * u)), y = Math.round(wy(q.y + dy * u) - z * 6); g.fillStyle = INK; g.fillRect(x - 1, y - 1, 4, 4); g.fillStyle = '#fff7e0'; g.fillRect(x, y, 2, 2); }
    this.ring(q.x + dx, q.y + dy, INK, 1.42); this.ring(q.x + dx, q.y + dy, '#ffc93c', 1.3); this.cross(q.x + dx, q.y + dy, '#ffc93c');
  }
  private shadow(p: Body) { const g = this.g, x = Math.round(wx(p.x)), y = Math.round(wy(p.y)), w = p.st === 'down' || p.st === 'dive' ? 9 : 6; g.fillStyle = 'rgba(16,10,30,.34)'; g.fillRect(x - w, y - 1, w * 2, 3); g.fillRect(x - w + 2, y - 2, w * 2 - 4, 5); }
  private person(m: Match, p: Body) {
    const v = Math.hypot(p.vx, p.vy), has = m.carrier === p && m.ball.mode === 'held', team = m.teams[p.side], kit = team.kitAway ? team.club.away : team.club.home; let f = 'stand', face = p.face, bob = 0;
    const st = ((p.step * 2) | 0) & 3;
    if (p.st === 'dive') f = 'dive'; else if (p.st === 'down') f = 'down'; else if (p.st === 'cheer') { f = `cheer${((this.time * 5 + p.key) | 0) & 1}`; bob = Math.abs(Math.sin(this.time * 9 + p.key)) * 4; } else if (p.jump > 0) { f = 'catch'; bob = Math.sin(Math.min(1, p.jump / 0.42) * Math.PI) * 9; } else if (p.st === 'spin') { f = has ? 'ball1' : 'run1'; face = (((this.time * 16) | 0) & 1 ? 1 : -1) as 1 | -1; } else if (p.eng) f = `block${((this.time * 6 + p.key) | 0) & 1}`; else if (m.passer === p && m.thrown && m.liveT < 6 && m.ball.mode === 'air' && m.ball.u < 0.5 && !m.ball.kick) f = 'throw'; else if (m.ball.mode === 'air' && !m.ball.kick && (m.target === p) && m.ball.u > 0.7) f = 'catch'; else if (v > 0.9) { f = `${has ? 'ball' : 'run'}${st}`; bob = st & 1 ? 1 : 0; } else if (has) f = 'hold'; else if ((m.phase === 'set' || m.phase === 'huddle') && m.unit === 'scrimmage' && ['OL', 'DL', 'WR', 'LB', 'TE'].includes(p.role) && Math.hypot(p.hx - p.x, p.hy - p.y) < 0.3) f = 'ready';
    const s = sprite(kit, f, p.who.tone, face, p.mud), low = f === 'dive' || f === 'down';
    this.g.drawImage(s, Math.round(wx(p.x) - s.width / 2), Math.round(wy(p.y) - (low ? s.height / 2 + 2 : FH + PADY - 1) - bob - (f === 'dive' ? 3 : 0)));
    void PADX; void FW;
    if (p.st === 'stun') { this.g.fillStyle = '#ffe066'; for (let i = 0; i < 3; i++) { const a = this.time * 7 + i * 2.1; this.g.fillRect(Math.round(wx(p.x) + Math.cos(a) * 7), Math.round(wy(p.y) - FH - 2 + Math.sin(a) * 2), 1, 1); } }
  }
  private ballShadow(m: Match) { const b = m.ball; if (b.mode === 'held') return; const g = this.g; g.fillStyle = 'rgba(16,10,30,.4)'; g.fillRect(Math.round(wx(b.x)) - 3, Math.round(wy(b.y)), 6, 2); }
  private ball(m: Match) {
    const g = this.g, b = m.ball, x = Math.round(wx(b.x)), y = Math.round(wy(b.y) - b.z * 6), tilt = b.mode === 'dead' ? 0 : b.zip ? 0 : ((this.time * 14) | 0) & 3; g.fillStyle = INK;
    if (tilt === 1 || tilt === 3) { g.fillRect(x - 3, y - 5, 6, 9); g.fillStyle = '#a65a2a'; g.fillRect(x - 2, y - 4, 4, 7); g.fillStyle = '#f7ecd8'; g.fillRect(x - 1, y - 2, 1, 3); } else { g.fillRect(x - 5, y - 3, 10, 5); g.fillRect(x - 3, y - 4, 6, 7); g.fillStyle = '#a65a2a'; g.fillRect(x - 4, y - 2, 8, 3); g.fillRect(x - 2, y - 3, 4, 5); g.fillStyle = '#f7ecd8'; g.fillRect(x - 1, y - 2, 3, 1); }
  }
  private fx(dt: number) {
    const g = this.g; this.bits = this.bits.filter((p) => (p.t -= dt) > 0);
    for (const p of this.bits) { if (p.flat) { p.vx += (Math.random() - 0.5) * 20 * dt; p.z += p.vz * dt * 3; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx = 0; } } else { p.vz -= 26 * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vx = p.vy = p.vz = 0; } } p.x += p.vx * dt; p.y += p.vy * dt; g.fillStyle = p.col; g.fillRect(Math.round(wx(p.x)), Math.round(wy(p.y) - p.z * 6), p.s, p.s); }
  }
  private weather(dt: number, cx: number, cy: number) {
    const g = this.g, s = this.ground.sky; void dt;
    if (s === 'rain') { g.fillStyle = 'rgba(190,215,240,.42)'; for (let i = 0; i < 130; i++) { const sp = 330 + (i % 5) * 40, x = (((i * 97.3 - this.time * 90 - cx * 0.9) % (this.w + 20)) + this.w + 20) % (this.w + 20), y = (i * 53.7 + this.time * sp - cy) % (this.h + 12); g.fillRect(Math.round(x), Math.round(y) - 6, 1, 6); } g.fillStyle = 'rgba(20,34,66,.16)'; g.fillRect(0, 0, this.w, this.h); }
    if (s === 'snow') { g.fillStyle = '#ffffff'; for (let i = 0; i < 110; i++) { const sp = 22 + (i % 7) * 7, x = (((i * 71.1 + Math.sin(this.time * 0.8 + i) * 14 - cx * 0.9) % this.w) + this.w) % this.w, y = (i * 37.9 + this.time * sp - cy) % this.h; g.fillRect(Math.round(x), Math.round(y < 0 ? y + this.h : y), i % 3 ? 1 : 2, i % 3 ? 1 : 2); } }
    if (s === 'fog') for (let i = 0; i < 4; i++) { const [y, hh] = [i * 62 + Math.sin(this.time * 0.3 + i) * 10, 40]; g.fillStyle = `rgba(214,222,214,${0.1 + (i & 1) * 0.05})`; g.fillRect(0, Math.round(y - cy * 0.4), this.w, hh); }
  }
}
export { canvas };
