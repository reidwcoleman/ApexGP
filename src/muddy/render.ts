// Muddy Sunday: draws a match on a low-resolution canvas that is scaled up in whole pixels.
import { Match, W, MID, type Body, type Sky } from './match.ts';
import { ovr } from './data.ts';
import { Ground, XS, YS, OX, TOP, FIELD_H, WORLD_W, WORLD_H, wx, wy, letters, type Hour } from './field.ts';
import { canvas, sprite, buildOf, mix, FOOT, MIDX, INK } from './sprites.ts';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; col: string; s: number; flat?: boolean; puff?: boolean }
const Z = 7, LAMP = '#ffc93c';
export const RT = ['#ff7a59', '#5cc8ff', '#ffe066', '#a8ec6a', '#e09cff'];
export class View {
  g: CanvasRenderingContext2D; w = 480; h = 270; scale = 3; css = 1; camX = 300; camY = 20; ground!: Ground; bits: Bit[] = []; trail: [number, number][] = []; shake = 0; roar = 0; time = 0; cut = 0; flash = 0;
  /** room the page's own panels take at the bottom, in css pixels */
  floor = 0; calm = false; pops: { t: string; x: number; y: number; a: number }[] = []; thunder: (() => void) | null = null;
  constructor(public el: HTMLCanvasElement) { this.g = el.getContext('2d', { alpha: false })!; this.resize(); }
  resize() {
    const dpr = Math.min(3, devicePixelRatio || 1), W0 = innerWidth * dpr, H0 = innerHeight * dpr;
    this.scale = Math.max(1, Math.round(W0 < H0 ? (H0 * 0.62) / (FIELD_H + 190) : Math.min(H0 / 358, W0 / 500)));
    this.w = Math.ceil(W0 / this.scale); this.h = Math.ceil(H0 / this.scale); this.css = this.scale / dpr; this.el.width = this.w; this.el.height = this.h; this.el.style.width = `${this.w * this.css}px`; this.el.style.height = `${this.h * this.css}px`; this.g.imageSmoothingEnabled = false; this.W = this.w; this.H = this.h; this.main = this.g; [this.buf, this.bg] = canvas(this.w, this.h); this.bg.imageSmoothingEnabled = false;
  }
  private W = 1; private H = 1; private main!: CanvasRenderingContext2D; private buf!: HTMLCanvasElement; private bg!: CanvasRenderingContext2D;
  /** how far in the camera has come: 1 is the whole picture, more is closer */
  zoom = 1; private zv = 0; private vx = 0; private vy = 0;
  private get k() { return this.css * this.zoom; }
  load(m: Match, sky: Sky, host: 0 | 1 = 0, hour: Hour = 'dusk', level = 2) { this.ground = new Ground(m.teams[host].club, m.teams[1 - host].club, sky, hour, level, host); this.bits = []; this.intro = this.calm ? 0 : 3.6; this.snapCam(m); }
  toWorld(cx: number, cy: number) { return { x: (cx / this.k + this.camX - OX) / XS, y: (cy / this.k + this.camY - TOP) / YS }; }
  toScreen(x: number, y: number, z = 0) { return { x: (wx(x) - this.camX) * this.k, y: (wy(y) - z * Z - this.camY) * this.k }; }

  splash(x: number, y: number, n: number, dx = 0) { const p = this.ground.pal, c = [p.wear[1], p.wear[2], p.wear[3], p.grass[1], mix(p.grass[0], '#ffffff', 0.2)]; for (let i = 0; i < n; i++) this.bits.push({ x, y, z: 0.2, vx: (Math.random() - 0.5) * 8 + dx * 3, vy: (Math.random() - 0.5) * 6, vz: 3 + Math.random() * 7, t: 0.45 + Math.random() * 0.4, col: c[(Math.random() * c.length) | 0], s: Math.random() < 0.45 ? 2 : 1 }); }
  puff(x: number, y: number, n = 5) { for (let i = 0; i < n; i++) this.bits.push({ x: x + (Math.random() - 0.5), y: y + (Math.random() - 0.5) * 0.8, z: 0.2, vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 2, vz: 1, t: 0.32 + Math.random() * 0.2, col: mix(this.ground.pal.wear[1], '#ffffff', 0.45), s: 4, puff: true }); }
  confetti(cols: string[]) { for (let i = 0; i < 190; i++) { const p = this.toWorld(Math.random() * innerWidth, 0); this.bits.push({ x: p.x, y: 2 + Math.random() * 50, z: 16 + Math.random() * 30, vx: (Math.random() - 0.5) * 5, vy: 0, vz: -2, t: 3.6, col: cols[i % cols.length], s: 2, flat: true }); } }

  private aimAt(m: Match): [number, number] {
    const b = m.ball, d = m.dir(m.poss); let fx = b.x, fy = b.y;
    if (m.unit === 'fg' || m.unit === 'xp') return [m.phase === 'live' ? b.x + d * 6 : (b.x + (d > 0 ? 123 : -3)) / 2, MID - 4];
    if (m.phase === 'kick') return [b.x + d * (m.kick.by === m.o.user ? 13 : 19), MID];
    if (m.phase === 'live' && b.mode === 'air') { const u = Math.min(1, b.u * 1.25); fx = b.x + (b.tx - b.x) * 0.5 * u + d * 5; fy = b.y + (b.ty - b.y) * 0.5; } else if (m.phase === 'live' && m.carrier && (m.runner || !m.scrimmage)) { fx = b.x + d * 9 + m.carrier.vx * 0.25; fy = b.y + m.carrier.vy * 0.25; } else if (m.unit === 'scrimmage' && m.phase !== 'dead') { fx = Math.min(b.x, m.los) * (d > 0 ? 1 : 0) + Math.max(b.x, m.los) * (d < 0 ? 1 : 0) + d * 14; fy = m.phase === 'live' ? b.y : (b.y + MID) / 2; }
    if (m.phase === 'live' && m.aiming && m.carrier) { fx = m.carrier.x * 0.42 + m.aiming.x * 0.58; fy = m.carrier.y * 0.6 + m.aiming.y * 0.4; }
    return [fx, fy];
  }
  private clampCam() { const fl = this.floor / this.k, my = WORLD_H - this.h + fl; this.camX = WORLD_W < this.w ? (WORLD_W - this.w) / 2 : Math.max(0, Math.min(WORLD_W - this.w, this.camX)); this.camY = Math.max(0, Math.min(Math.max(0, my), this.camY)); }
  /** jump straight to the next picture, for the cut between plays */
  /** where the camera wants to be up and down: if the whole field fits, it stays framed with the grass strip below; otherwise it follows */
  private wantY(m: Match, y: number, vh: number) { if (m.o.user === -1) return TOP + FIELD_H * 0.62 - vh * 0.5; const t = vh >= FIELD_H + 64 ? TOP + FIELD_H + 30 - vh : wy(y) - vh * (this.zoom > 1.05 ? 0.56 : 0.63); if (this.intro <= 0) return t; const u = Math.max(0, Math.min(1, 1 - (this.intro - 0.6) / 3)); return t * u * u * (3 - 2 * u); }
  /** seconds left of the look round the ground before kickoff */
  intro = 0;
  snapCam(m: Match) { this.zoom = this.zoomFor(m); this.zv = 0; this.vx = 0; this.vy = 0; this.w = this.W / this.zoom; this.h = this.H / this.zoom; const [x, y] = this.aimAt(m), vh = this.h - this.floor / this.k; this.camX = wx(x) - this.w / 2; this.camY = this.wantY(m, y, vh); this.clampCam(); this.w = this.W; this.h = this.H; }

  /** how close the camera should be: wide before the snap and while a pass is in the air (wide enough for passer and target), in on whoever is running with the ball, closest of all on a score */
  private zoomFor(m: Match) {
    if (this.calm || this.intro > 0 || m.o.user === -1) return 1;
    const b = m.ball, c = m.carrier, fit = (span: number) => (Number.isFinite(span) ? Math.max(1, Math.min(1.34, this.W / (span * XS + 150))) : 1);
    if (m.phase === 'dead' && this.roar > 1.2) return 1.42;
    if (m.unit === 'fg' || m.unit === 'xp' || m.phase === 'kick' || m.phase === 'huddle' || m.phase === 'set' || m.phase === 'pat' || m.phase === 'half' || m.phase === 'final') return 1;
    if (m.phase === 'live' && b.mode === 'air') { const from = m.passer ?? c; return m.scrimmage && m.thrown && from ? fit(Math.abs(b.tx - from.x) + 6) : 1; }
    if (m.phase === 'live' && c) { if (m.canThrow) return m.aiming ? fit(Math.abs(m.aiming.x - c.x) + 8) : 1.06; const mine = c.side === m.o.user; return mine ? 1.32 : 1.16; }
    if (m.phase === 'dead') return Math.max(1, this.zoom - 0.0001);
    return 1;
  }
  frame(m: Match, dt: number) {
    // the zoom moves on a spring so it never jerks; out faster than in, so a throw is never lost
    const zt = this.zoomFor(m), zw = zt < this.zoom ? 5 : 2.6; this.zv += ((zt - this.zoom) * zw * zw - 2 * zw * this.zv) * Math.min(dt, 0.05); this.zoom = Math.max(1, Math.min(1.5, this.zoom + this.zv * dt)); if (!Number.isFinite(this.zoom)) { this.zoom = 1; this.zv = 0; } if (m.phase === 'dead' && this.roar <= 1.2 && this.phaseDead(m) > 0.7) { /* settle back out after the whistle */ const back = 1 - Math.exp(-dt * 2); this.zoom += (1 - this.zoom) * back; }
    const z = this.zoom; if (z < 1.003) { this.zoom = 1; this.scene(m, dt); return; }
    const vw = this.W / z, vh = this.H / z; this.g = this.bg; this.w = Math.ceil(vw); this.h = Math.ceil(vh);
    this.scene(m, dt);
    this.g = this.main; this.w = this.W; this.h = this.H; this.g.drawImage(this.buf, 0, 0, vw, vh, 0, 0, this.W, this.H);
  }
  private deadT = 0; private lastPhase = '';
  private phaseDead(m: Match) { return m.phase === 'dead' ? this.deadT : 0; }
  private scene(m: Match, dt: number) {
    if (m.phase !== this.lastPhase) { this.lastPhase = m.phase; this.deadT = 0; } this.deadT += dt;
    this.time += dt; this.roar = Math.max(0, this.roar - dt * 0.35); this.shake = Math.max(0, this.shake - dt * 14); this.cut = Math.max(0, this.cut - dt); this.flash = Math.max(0, this.flash - dt); this.intro = Math.max(0, this.intro - dt); if (m.phase === 'live' && this.intro > 0.6) this.intro = 0.6;
    this.ground.update(m, dt); const g = this.g, b = m.ball, G = this.ground, [fx, fy] = this.aimAt(m), vh = this.h - this.floor / this.k, live = m.phase === 'live', om = live ? 5.2 : 3.4, d = Math.min(dt, 0.05);
    this.vx += ((wx(fx) - this.w / 2 - this.camX) * om * om - 2 * om * this.vx) * d; this.vy += ((this.wantY(m, fy, vh) - this.camY) * om * om * 0.8 - 2 * om * this.vy) * d; this.camX += this.vx * dt; this.camY += this.vy * dt; if (!Number.isFinite(this.camX + this.camY)) { this.vx = this.vy = 0; this.camX = wx(fx) - this.w / 2; this.camY = this.wantY(m, fy, vh); } this.clampCam();
    const jig = () => (this.shake > 0.2 ? (Math.random() - 0.5) * this.shake : 0), cx = Math.round(this.camX + jig()), cy = Math.round(this.camY + jig());
    // sky, town, stands, pitch
    if (cy < 124) { g.fillStyle = G.pal.near; g.fillRect(0, 0, this.w, 130); const sky = (q: { town: HTMLCanvasElement; clouds: HTMLCanvasElement }) => { for (let x = -((Math.round(cx * 0.3) % 900) + 900) % 900; x < this.w; x += 900) g.drawImage(q.town, x, -Math.round(cy * 0.92)); for (let x = -((Math.round(cx * 0.12 + this.time * (2 + m.wx.wind * 0.4)) % 900) + 900) % 900; x < this.w; x += 900) g.drawImage(q.clouds, x, -cy + 4); }; if (G.was) { sky(G.was); g.globalAlpha = G.fade; } sky(G); g.globalAlpha = 1; }
    const fr = this.roar > 0.15 ? (((this.time * 7) | 0) % 2) + 1 : ((this.time * 1.5) | 0) % 5 === 0 ? 1 : 0;
    if (cy < TOP) { if (G.style.towers) this.towers(cx, cy); g.drawImage(G.stands[fr], -cx, -cy); this.board(m, cx, cy);
      // snow settles along the tops of the roofs and stands
      if (m.wx.cover > 0.04 && G.roof.length) { g.globalAlpha = Math.min(1, m.wx.cover * 1.2); g.fillStyle = '#f2f6fa'; for (let x = 0; x < this.w; x++) { const X = x + cx; if (X < 0 || X >= G.roof.length) continue; const y = G.roof[X]; if (y < TOP - 40) g.fillRect(x, y - cy - 1, 1, 2 + (((X * 7) % 5) === 0 ? 1 : 0)); } g.globalAlpha = 1; } }
    g.fillStyle = G.pal.grass[1]; g.fillRect(0, Math.max(0, TOP - 20 - cy), this.w, this.h); g.drawImage(G.field, -cx, TOP - 20 - cy);
    // the last of the touchline people stand on the grass
    if (cy < TOP) g.drawImage(G.stands[fr], 0, TOP - 22, WORLD_W, 22, -cx, TOP - 22 - cy, WORLD_W, 22);
    g.save(); g.translate(-cx, -cy);
    const scr = m.unit === 'scrimmage' && m.phase !== 'half' && m.phase !== 'final', fd = Math.abs(m.first - (m.poss === 0 ? 110 : 10)) > 0.2; if (scr) { this.vline(m.los, '#3f9bff'); if (fd) this.vline(m.first, LAMP); this.chain(m.los, '#ff8a2a', false); if (fd) this.chain(m.first, '#ff8a2a', true); }
    if (scr && (m.phase === 'set' || m.phase === 'huddle') && m.userOff) this.routes(m);
    const me = m.me, hands = me && (live || m.phase === 'set' || m.phase === 'huddle'); if (hands) this.ring(me.x, me.y, '#ffffff', 0.85, 1);
    if (b.mode === 'air' && live && !(m.unit === 'fg' || m.unit === 'xp')) { const s = 1.9 - Math.min(1, b.u) * 1.1; this.ring(b.tx, b.ty, INK, s + 0.09, 1); this.ring(b.tx, b.ty, '#ffffff', s, 1); this.cross(b.tx, b.ty, '#ffffff'); }
    if (m.aiming && m.carrier) this.arc(m); if (m.phase === 'kick' && m.kick.by === m.o.user) this.kickArrow(m);
    this.post(0, true); this.post(120, true); this.snappers();
    const list = [...m.bodies].sort((p, q) => p.y - q.y || p.key - q.key); for (const p of list) this.shadow(p); this.ballShadow(m); let done = b.mode === 'held' || b.mode === 'dead' && !scr && m.unit === 'scrimmage';
    if (live && b.mode === 'air') { this.trail.push([wx(b.x), wy(b.y) - b.z * Z]); if (this.trail.length > 7) this.trail.shift(); } else this.trail.length = 0;
    this.trail.forEach(([x, y], i) => { g.globalAlpha = i / 12; g.fillStyle = '#ffffff'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 2); }); g.globalAlpha = 1;
    for (const p of list) { if (!done && b.y < p.y - 0.3) { this.ball(m); done = true; } this.person(m, p, list); } if (!done) this.ball(m);
    this.post(0, false); this.post(120, false);
    if ((m.phase === 'set' || m.phase === 'huddle' || live) && m.userOff && scr && !m.thrown && !m.isRun) this.tags(m);
    void hands;
    this.words(dt); this.fx(dt); g.drawImage(G.front, 0, TOP + FIELD_H + 20); g.restore();
    const under = WORLD_H - cy; if (under < this.h) { g.fillStyle = '#151027'; g.fillRect(0, under, this.w, this.h - under); }
    this.weather(m, dt, cx, cy);
    // the light going, and the gloom of bad weather
    const wash = (c: string, a: number) => { if (a > 0.004) { g.globalAlpha = a; g.fillStyle = c; g.fillRect(0, 0, this.w, this.h); g.globalAlpha = 1; } }, gloom = m.wx.rain * 0.13 + m.wx.fog * 0.03; wash('#a8442a', Math.max(0, 1 - Math.abs(G.lit - 1) * 1.4) * 0.12); wash('#0c0e3a', Math.max(0, Math.min(1, G.lit - 0.9)) * 0.2); wash('#1a2440', gloom); const sh = Math.min(1, Math.max(0, G.lit - 0.5) * 0.7 + m.wx.rain * 0.5); if (sh > 0.03) { g.globalAlpha = sh; g.drawImage(G.shade, 0, 0, this.w, Math.min(this.h, under)); g.globalAlpha = 1; }
    if (this.flash > 0) { g.globalAlpha = Math.min(0.5, this.flash * 4); g.fillStyle = '#fff6da'; g.fillRect(0, 0, this.w, this.h); g.globalAlpha = 1; }
    // the cut: shutters slide away in the club's colours
    if (this.cut > 0) { const u = 1 - this.cut / 0.3, n = 9, bw = Math.ceil(this.w / n) + 1; for (let i = 0; i < n; i++) { const q = Math.max(0, Math.min(1, u * 1.7 - i * 0.075)), hh = Math.round(this.h * (1 - q)); g.fillStyle = i & 1 ? '#17352f' : '#1d4239'; g.fillRect(i * bw, i & 1 ? 0 : this.h - hh, bw, hh); } }
  }
  private towers(cx: number, cy: number) {
    const g = this.g, on = this.ground.lit > 0.55 || this.ground.sky !== 'clear'; for (let i = 0; i < 5; i++) { const x = Math.round(70 + i * 330 - cx * 0.94), y = -cy + 2; if (x < -60 || x > this.w + 60) continue; g.fillStyle = '#2c2742'; g.fillRect(x + 13, y + 16, 5, 110); g.fillStyle = '#4b4568'; g.fillRect(x + 13, y + 16, 1, 110); for (let k = 0; k < 9; k++) { g.fillStyle = '#4b4568'; g.fillRect(x + 13 + (k & 1 ? 3 : 0), y + 20 + k * 8, 2, 1); } if (on) { g.fillStyle = 'rgba(255,238,180,.07)'; g.fillRect(x - 18, y - 12, 67, 42); g.fillRect(x - 11, y - 8, 53, 34); g.fillRect(x - 5, y - 4, 41, 26); } g.fillStyle = INK; g.fillRect(x - 1, y - 1, 33, 18); g.fillStyle = '#4a4466'; g.fillRect(x, y, 31, 16); for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) { g.fillStyle = on ? '#fff0b0' : '#c9d2dc'; g.fillRect(x + 2 + a * 6, y + 2 + b * 7, 4, 5); g.fillStyle = '#ffffff'; g.fillRect(x + 2 + a * 6, y + 2 + b * 7, 2, 2); } }
  }
  /** the big screen in the stands: both scores, the clock, and the word when someone scores */
  private board(m: Match, cx: number, cy: number) {
    const g = this.g, B = this.ground.board, x = B.x - cx, y = B.y - cy; if (x > this.w || x + B.w < 0 || y > this.h || y + B.h < 0) return;
    const h = this.ground.host, t = (s: 0 | 1) => m.teams[s], a = t(h), b = t((1 - h) as 0 | 1), R = (px: number, py: number, w: number, hh: number, c: string) => { g.fillStyle = c; g.fillRect(px, py, w, hh); };
    R(x, y, B.w, B.h, '#06070b'); g.globalAlpha = 0.08; for (let yy = 0; yy < B.h; yy += 2) R(x, y + yy, B.w, 1, '#8aa0ff'); g.globalAlpha = 1;
    if (this.roar > 1.4 && ((this.time * 5) | 0) % 2) { const word = 'TOUCHDOWN'; letters(g, word, x + Math.round(B.w / 2 - (word.length * 12 - 2) / 2), y + 14, 2, '#ffe24a'); return; }
    const side = (c: typeof a, v: number, px: number) => { R(px, y + 3, 44, 9, c.club.main); letters(g, c.club.abbr, px + 4, y + 4, 1, '#ffffff'); const s = String(v); letters(g, s, px + 22 - Math.round((s.length * 18 - 3) / 2), y + 16, 3, '#ffe9a0'); };
    side(a, m.score[h], x + 4); side(b, m.score[1 - h], x + B.w - 48);
    const sec = Math.ceil(m.clock), c1 = String((sec / 60) | 0), c2 = String(sec % 60).padStart(2, '0'), mx = x + B.w / 2; letters(g, c1, mx - 16, y + 8, 2, '#ff9a3a'); R(mx - 3, y + 11, 2, 2, '#ff9a3a'); R(mx - 3, y + 17, 2, 2, '#ff9a3a'); letters(g, c2, mx + 1, y + 8, 2, '#ff9a3a');
    for (let i = 0; i < 4; i++) R(mx - 15 + i * 8, y + 30, 6, 3, i < m.q ? '#ffe24a' : '#2a3040');
  }
  private vline(x: number, col: string) { const g = this.g, X = Math.round(wx(x)); g.globalAlpha = 0.3; g.fillStyle = col; g.fillRect(X - 2, TOP, 5, FIELD_H); g.globalAlpha = 0.9; g.fillRect(X - 1, TOP, 2, FIELD_H); g.globalAlpha = 1; }
  private chain(x: number, col: string, dot: boolean) { const g = this.g, X = Math.round(wx(x)), y = TOP - 8; g.fillStyle = INK; g.fillRect(X - 1, y - 26, 4, 28); g.fillStyle = col; g.fillRect(X, y - 25, 2, 26); g.fillStyle = INK; g.fillRect(X - 5, y - 36, 12, 12); g.fillStyle = col; g.fillRect(X - 4, y - 35, 10, 10); g.fillStyle = INK; if (dot) g.fillRect(X - 1, y - 32, 4, 4); else { g.fillRect(X, y - 33, 2, 6); } }
  /** the goal seen from up in the stands: a blue padded base behind the line, a neck, and the bar and uprights in one long yellow stroke */
  private post(x: number, back: boolean) {
    if (!back) return;
    const g = this.g, d = x ? 1 : -1, X = Math.round(wx(x)) + d * 3, mid = Math.round(wy(MID)), a = Math.round(wy(MID - 3.08)), b = Math.round(wy(MID + 3.08)), bar = 20, upr = 40, px = X + d * 12, R = (qx: number, qy: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(qx, qy, w, h); };
    R(px - 4, mid - 1, 10, 3, 'rgba(12,14,34,.3)'); R(X - 1, b - 1, 4, 2, 'rgba(12,14,34,.25)');
    // the pad
    R(px - 5, mid - 19, 11, 21, INK); R(px - 4, mid - 18, 9, 19, '#2f55c8'); R(px - 4, mid - 18, 2, 19, '#6386f2'); R(px + 3, mid - 18, 2, 19, '#1d3a94'); R(px - 4, mid - 18, 9, 1, '#87a4ff');
    // the neck, up from the pad and over to the bar
    const top = mid - bar - 4, lo = Math.min(px, X), hi = Math.max(px, X);
    R(px - 2, top - 1, 5, mid - 17 - top, INK); R(lo - 1, top - 1, hi - lo + 3, 5, INK); R(px - 1, top, 3, mid - 18 - top, '#f2e14a'); R(lo, top, hi - lo + 1, 3, '#f2e14a'); R(lo, top, hi - lo + 1, 1, '#fff59a');
    // crossbar and uprights
    const y0 = a - bar - upr, y1 = b - bar; R(X - 3, y0 - 1, 7, y1 - y0 + 2, INK); R(X - 2, y0, 5, y1 - y0, '#f2e14a'); R(X - 2, y0, 1, y1 - y0, '#fff59a'); R(X + 2, y0, 1, y1 - y0, '#b9a21e');
    for (const y of [a - bar, b - bar - 2]) { R(X - 3, y - 1, 7, 4, INK); R(X - 2, y, 5, 2, '#fffbd0'); }
  }
  /** people with cameras stand behind each end line */
  private snappers() {
    const g = this.g, kit = { helm: '#2e4bb0', stripe: '#2e4bb0', jersey: '#2e4bb0', trim: '#ffffff', pants: '#3b3d48', sock: '#3b3d48' };
    for (const x of [0, 120]) { const d = x ? 1 : -1; for (let i = 0; i < 26; i++) { const y = -2 + i * 2.25; if (Math.abs(y - MID) < 3.2) continue; const X = Math.round(wx(x)) + d * (31 + (i % 2) * 9 + ((i * 7) % 3)), Y = Math.round(wy(y)), s = sprite(kit, { tone: (i * 3 + x) % 5, num: 0, build: 'mid', kind: 1 }, i % 4 ? 'stand0' : 'point', d > 0 ? -1 : 1); g.fillStyle = 'rgba(12,14,34,.3)'; g.fillRect(X - 5, Y - 1, 10, 2); g.drawImage(s, X - (d > 0 ? s.width - MIDX : MIDX), Y - FOOT); if (i % 4) { const cx = X - d * 5; g.fillStyle = INK; g.fillRect(cx - (d > 0 ? 4 : 0), Y - 16, 5, 4); g.fillStyle = '#5b5e6c'; g.fillRect(cx - (d > 0 ? 3 : -1), Y - 15, 3, 2); } } }
  }
  /** a word that floats up off a player: Caught! */
  pop(t: string, x: number, y: number) { this.pops.push({ t, x, y, a: 0 }); }
  private words(dt: number) {
    const g = this.g; this.pops = this.pops.filter((p) => (p.a += dt) < 1.3);
    for (const p of this.pops) { const T = p.t.toUpperCase(), w = T.length * 6 - 1, X = Math.round(wx(p.x) - w / 2), Y = Math.round(wy(p.y) - 34 - Math.min(1, p.a * 3) * 6); if (p.a > 1 && ((p.a * 12) | 0) % 2) continue; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) letters(g, T, X + dx, Y + dy, 1, INK); letters(g, T, X, Y, 1, '#ffffff'); }
  }
  private ring(x: number, y: number, col: string, r: number, th = 1) { const g = this.g, X = wx(x), Y = wy(y), rx = r * XS, ry = rx * 0.46; void YS; g.fillStyle = col; const n = Math.ceil(rx * 5); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; g.fillRect(Math.round(X + Math.cos(a) * rx), Math.round(Y + Math.sin(a) * ry), th, 1); } }
  private cross(x: number, y: number, col: string) { const g = this.g, X = Math.round(wx(x)), Y = Math.round(wy(y)); g.fillStyle = col; g.fillRect(X - 3, Y, 7, 1); g.fillRect(X, Y - 2, 1, 5); }
  private dots(x0: number, y0: number, x1: number, y1: number, col: string, off: number) { const g = this.g, d = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / (d || 1), uy = (y1 - y0) / (d || 1); for (const [c, o] of [[INK, 1], [col, 0]] as [string, number][]) { g.fillStyle = c; for (let i = off; i < d; i += 7) { const X = Math.round(x0 + ux * i), Y = Math.round(y0 + uy * i); g.fillRect(X - 1 + o, Y - 1 + o, 3, 2); } } }
  private head(x: number, y: number, dx: number, dy: number, col: string) { const g = this.g; for (const [c, o] of [[INK, 1], [col, 0]] as [string, number][]) { g.fillStyle = c; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.fillRect(Math.round(x - dx * i - dy * i * s) + o, Math.round(y - dy * i + dx * i * s) + o, 2, 2); } }
  /** a solid two-pixel route line with a dark edge */
  private solid(x0: number, y0: number, x1: number, y1: number, col: string) { const g = this.g, d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d)); for (const [c, o] of [['rgba(10,20,10,.45)', 1], [col, 0]] as [string, number][]) { g.fillStyle = c; for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - 1 + o, Math.round(y0 + ((y1 - y0) * i) / n) - 1 + o, 2, 2); } }
  private routes(m: Match) {
    const d = m.dir(m.poss), G = '#5fdc5a', B = '#5aa8ff';
    if (m.isRun) { const rb = m.bodies.find((b) => b.role === 'RB' && b.side === m.poss)!, hx = wx(m.los + d), hy = wy(Math.max(3, Math.min(W - 3, m.spotY + (m.play.gap ?? 0)))); this.solid(wx(rb.hx), wy(rb.hy), hx, hy, B); this.solid(hx, hy, hx + d * 66, hy, B); return; }
    for (const b of m.bodies) if (b.elig >= 0 && b.side === m.poss && b.route.length) { const c = b.elig === 4 ? B : G; let x = wx(b.hx), y = wy(b.hy); for (const [rx, ry] of b.route) { const nx = wx(Math.max(1, Math.min(119, rx))), ny = wy(ry); this.solid(x, y, nx, ny, c); x = nx; y = ny; } this.g.fillStyle = c; this.g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5); }
  }
  /** who is going out for a pass: their initials, and a star over the one you are aiming at */
  private tags(m: Match) {
    const g = this.g, hot = m.aimHot;
    for (const b of m.bodies) if (b.elig >= 0 && b.side === m.poss && b.route.length) { const x = Math.round(wx(b.x)) + 6, y = Math.round(wy(b.y)) - 24, a = b.who.first[0].toUpperCase(), z = b.who.last[0].toUpperCase(); for (const [dx, dy, c] of [[1, 1, 'rgba(0,0,0,.7)'], [0, 0, hot === b.elig ? '#ffe24a' : '#ffffff']] as [number, number, string][]) { letters(g, a, x + dx, y + dy, 1, c); g.fillStyle = c; g.fillRect(x + 6 + dx, y + 6 + dy, 1, 1); letters(g, z, x + 8 + dx, y + dy, 1, c); }
      if (hot === b.elig || ovr(b.who) >= 80) { const sx = Math.round(wx(b.x)), sy = Math.round(wy(b.y)) - 30; g.fillStyle = '#1a1a1a'; g.fillRect(sx - 3, sy - 1, 7, 6); g.fillStyle = '#ffe24a'; g.fillRect(sx, sy - 2, 1, 1); g.fillRect(sx - 1, sy - 1, 3, 1); g.fillRect(sx - 3, sy, 7, 1); g.fillRect(sx - 2, sy + 1, 5, 2); g.fillRect(sx - 2, sy + 3, 2, 1); g.fillRect(sx + 1, sy + 3, 2, 1); } }
  }
  private arc(m: Match) {
    const q = m.carrier!, a = m.aiming!, max = 34 + q.who.pow * 0.3; let dx = a.x - q.x, dy = a.y - q.y; const d0 = Math.hypot(dx, dy), d = Math.min(d0, max); if (d0 > 0) { dx *= d / d0; dy *= d / d0; }
    const ap = 0.8 + d * 0.15, n = Math.max(6, (d * 0.75) | 0), g = this.g, off = (this.time * 3) % 1, col = m.aimHot >= 0 ? '#8dff7a' : LAMP;
    for (let i = 0; i < n; i++) { const u = (i + off) / n, z = 2 - 0.8 * u + 4 * ap * u * (1 - u), x = Math.round(wx(q.x + dx * u)), y = Math.round(wy(q.y + dy * u) - z * Z); g.fillStyle = INK; g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = '#fff9e6'; g.fillRect(x - 1, y - 1, 3, 3); }
    this.ring(q.x + dx, q.y + dy, INK, 1.5, 2); this.ring(q.x + dx, q.y + dy, col, 1.36, 2); this.cross(q.x + dx, q.y + dy, col);
  }
  private shadow(p: Body) { const g = this.g, x = Math.round(wx(p.x)), y = Math.round(wy(p.y)), lie = p.st === 'down' || p.st === 'dive', w = lie ? 10 : 6; g.fillStyle = this.ground.sky === 'snow' && this.ground.fade > 0.9 ? 'rgba(50,80,120,.28)' : 'rgba(12,14,34,.34)'; g.fillRect(x - w, y - 1, w * 2, 3); g.fillRect(x - w + 2, y - 2, w * 2 - 4, 5); if (!lie) g.fillRect(x - w + 3, y - 3, w * 2 - 6, 6); }

  /** which pose fits what this player is doing right now */
  private pose(m: Match, p: Body): [string, 1 | -1, number] {
    const v = Math.hypot(p.vx, p.vy), b = m.ball, has = m.carrier === p && b.mode === 'held', T = this.time, live = m.phase === 'live', leg = ((p.step * 3.2) | 0) & 7, face = p.face, ph = ((T * 6 + p.key) | 0) & 1;
    if (p.st === 'dive') return ['dive', face, 5]; if (p.st === 'down') { if (p.age < 0.07) return ['fall0', face, 3]; if (p.age < 0.15) return ['fall1', face, 1]; if (live && p.t < 0.3 && p.t > 0) return ['rise', face, 0]; return [p.key % 3 === 0 ? 'down1' : 'down0', face, 0]; }
    if (p.st === 'cheer') { if (p.age < 0.4 && p === m.scorer) return ['spike', face, 0]; const j = Math.abs(Math.sin(T * 8 + p.key)); return [j > 0.4 ? 'up1' : 'up0', face, j * 6]; }
    if (p.jump > 0) return ['jump', face, Math.sin(Math.min(1, p.jump / 0.42) * Math.PI) * 11];
    if (p.st === 'spin') return [`${has ? 'carry' : 'run'}${(p.age * 26) & 7}`, ((p.age * 13) | 0) & 1 ? (-face as 1 | -1) : face, 1]; if (p.st === 'juke') return [p.age < 0.11 ? 'juke0' : 'juke1', face, p.age < 0.11 ? 1 : 0]; if (p.arm > 0 && has) return [v > 0.9 ? `stiff${leg}` : 'hold', face, 0]; if (p.st === 'stun') return [p.age < 0.25 ? 'rise' : 'crouch', face, 0];
    if (p.eng) return [`block${ph}`, face, 0];
    if (live && p.role === 'K' && this.kicked(m)) { if (m.liveT < 0.1) return ['kick0', face, 0]; if (m.liveT < 0.55) return ['kick1', face, 0]; } if (p.role === 'HOLD') return ['knee', face, 0];
    if (p === m.passer && m.scrimmage && live) {
      if (m.thrown) { if (m.sinceThrow < 0.13) return ['throw0', face, 0]; if (m.sinceThrow < 0.55) return ['throw1', face, 0]; } else if (m.isRun && !m.handed) return ['hand', face, 0]; else if (!m.runner && has) { if (m.aiming) return ['wind', face, 0]; if (v < 4.4) return [v < 0.6 ? `qb${((T * 4) | 0) & 1}` : `qb${leg >> 1 & 1}`, face, leg & 2 ? 1 : 0]; }
    }
    if (live && b.mode === 'air' && !b.kick && b.u > 0.5 && (p === m.target || p === m.me)) { const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < 3.4) return [b.z > 2.1 ? 'catch0' : 'catch1', face, 0]; } if (live && b.kick && b.mode === 'air' && p.role === 'RET' && b.u > 0.8) return ['catch0', face, 0];
    if (has && v > 0.9) { const near = m.bodies.some((o) => o.side !== p.side && !o.eng && o.st !== 'down' && Math.hypot(o.x - p.x, o.y - p.y) < 1.9 && (o.x - p.x) * p.face > 0); return [`${near ? 'stiff' : 'carry'}${leg}`, face, 0]; }
    if (v > 0.9) { const c = m.carrier; if (live && c && c.side !== p.side && Math.hypot(c.x - p.x, c.y - p.y) < 1.6) return ['wrap', c.x > p.x ? 1 : -1, 0]; return [`run${leg}`, face, 0]; }
    if (has) return ['hold', face, 0]; if (m.phase === 'dead' && p.age > 0.2) return [p.key % 5 === 0 ? 'hips' : p.key % 7 === 1 ? 'sad' : `stand${((T * 2 + p.key * 0.7) | 0) & 1}`, face, 0];
    if (m.phase === 'huddle' || m.phase === 'set' || (m.phase === 'kick' && m.unit !== 'kickoff')) { if (p.role === 'OL' || p.role === 'DL') return ['three', face, 0]; if (p.role === 'WR' || p.role === 'TE') return ['ready', face, 0]; if (p.role !== 'K') return [p.role === 'QB' ? 'under' : ((T * 2 + p.key * 0.37) | 0) & 3 ? 'crouch' : 'ready', face, 0]; }
    return [`stand${((T * 2.2 + p.key * 0.61) | 0) & 1}`, face, 0];
  }
  private kicked(m: Match) { return m.unit !== 'scrimmage' && m.ball.kick; }
  private person(m: Match, p: Body, _l: Body[]) {
    const team = m.teams[p.side], kit = team.kitAway ? team.club.away : team.club.home, [f, face, up] = this.pose(m, p), s = sprite(kit, { tone: p.who.tone, num: p.who.num, build: buildOf(p.who.pos) }, f, face, p.mud), g = this.g, x = Math.round(wx(p.x)), y = Math.round(wy(p.y) - up);
    g.drawImage(s, x - (face === 1 ? MIDX : s.width - MIDX), y - FOOT);
    if (m.fire > 0 && p.side === m.o.user && m.phase === 'live' && p.st !== 'down') for (let i = 0; i < 3; i++) { const u = (this.time * 1.9 + i * 0.33 + p.key * 0.21) % 1, a = p.key * 1.7 + i * 2.1; g.fillStyle = u < 0.35 ? '#fff0a8' : u < 0.7 ? '#ffb02e' : '#f0592a'; const z = u < 0.5 ? 2 : 1; g.fillRect(Math.round(x + Math.cos(a) * 7 - Math.sign(p.vx) * u * 5), Math.round(y - 3 - u * 20), z, z + 1); }
    if (p.st === 'stun') for (let i = 0; i < 3; i++) { const a = this.time * 8 + i * 2.1; g.fillStyle = INK; g.fillRect(Math.round(x + Math.cos(a) * 7) - 1, Math.round(y - 25 + Math.sin(a) * 2) - 1, 4, 4); g.fillStyle = '#ffe066'; g.fillRect(Math.round(x + Math.cos(a) * 7), Math.round(y - 25 + Math.sin(a) * 2), 2, 2); }
  }
  private ballShadow(m: Match) { const b = m.ball; if (b.mode === 'held') return; const g = this.g, w = Math.max(2, 5 - b.z * 0.15); g.fillStyle = 'rgba(12,12,34,.45)'; g.fillRect(Math.round(wx(b.x) - w), Math.round(wy(b.y)), Math.round(w * 2), 2); }
  private ball(m: Match) {
    const g = this.g, b = m.ball, x = Math.round(wx(b.x)), y = Math.round(wy(b.y) - b.z * Z) - 2; let a = 0; if (b.mode === 'air' && !b.kick) { const vx = (b.tx - b.x0) * XS, vz = -((1.2 - b.z0) + 4 * b.apex * (1 - 2 * b.u)) * Z + (b.ty - b.y0) * YS; a = Math.atan2(vz, vx); } else if (b.mode === 'air' || (b.mode === 'loose' && Math.hypot(b.vx, b.vy, b.vz) > 1)) a = this.time * 13; const c = Math.cos(a), s = Math.sin(a), lace = ((this.time * 18) | 0) & 1;
    for (let pass = 0; pass < 2; pass++) for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const u = i * c + j * s, v = -i * s + j * c, d = (u * u) / 23 + (v * v) / 8.2, e = (u * u) / 35 + (v * v) / 15; if (pass === 0) { if (e <= 1) { g.fillStyle = INK; g.fillRect(x + i, y + j, 1, 1); } } else if (d <= 1) { g.fillStyle = Math.abs(v) < 0.6 && Math.abs(u) < 2 && (lace || b.mode !== 'air') ? '#fff4de' : Math.abs(Math.abs(u) - 3.3) < 0.6 ? '#f0dfc4' : v < -0.6 ? '#cf8049' : v > 1.2 ? '#7a3c1a' : '#a65a2a'; g.fillRect(x + i, y + j, 1, 1); } }
  }
  private fx(dt: number) {
    const g = this.g; this.bits = this.bits.filter((p) => (p.t -= dt) > 0);
    for (const p of this.bits) { if (p.flat) { p.vx += (Math.random() - 0.5) * 20 * dt; p.z += p.vz * dt * 3; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx = 0; } } else if (!p.puff) { p.vz -= 26 * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vx = p.vy = p.vz = 0; } } else p.z += p.vz * dt; p.x += p.vx * dt; p.y += p.vy * dt; const s = p.puff ? Math.max(1, Math.round(p.t * 11)) : p.s; g.globalAlpha = p.puff ? 0.55 : 1; g.fillStyle = p.col; const X = Math.round(wx(p.x) - s / 2), Y = Math.round(wy(p.y) - p.z * Z - s / 2); g.fillRect(X, Y, s, p.flat && ((p.t * 9) | 0) & 1 ? 1 : s); } g.globalAlpha = 1;
  }
  /** swings with the needle, then fills with the power */
  private kickArrow(m: Match) {
    const k = m.kick; if (k.step > 1) return; const d = m.dir(k.by), a = (k.step ? k.aim : m.kickAim()) * (k.type === 'kickoff' ? 0.3 : k.type === 'punt' ? 0.34 : 0.21) * 1.6, p = k.step ? m.kickPow() : 0, n = 13, x0 = wx(m.ball.x), y0 = wy(m.ball.y), g = this.g, ux = Math.cos(a) * d, uy = Math.sin(a);
    for (let i = 2; i < n; i++) { const X = Math.round(x0 + ux * i * 9), Y = Math.round(y0 + uy * i * 9 * (YS / XS) * 2.1), on = k.step ? i / n <= p : true, s = i === n - 1 ? 0 : 4; g.fillStyle = INK; g.fillRect(X - 3, Y - 3, s + 2, s + 2); g.fillStyle = !k.step ? '#ffffff' : on ? (p > 0.94 ? '#ff6a4a' : LAMP) : '#3b5f55'; g.fillRect(X - 2, Y - 2, s, s); }
    const hx = x0 + ux * n * 9, hy = y0 + uy * n * 9 * (YS / XS) * 2.1; this.head(hx, hy, ux, uy * 0.9, p > 0.94 ? '#ff6a4a' : LAMP); this.head(hx - ux * 4, hy, ux, uy * 0.9, p > 0.94 ? '#ff6a4a' : LAMP);
  }
  private bolt = 0; private boltX = 0; private boltSeed = 0; private boom = 0; private fogTex: HTMLCanvasElement | null = null; private puffs: { x: number; y: number; a: number }[] = []; private puffT = 0;
  /** soft banks of fog, made once and slid across the picture */
  private fogBank() { if (this.fogTex) return this.fogTex; const [c, q] = canvas(512, 96); for (let i = 0; i < 160; i++) { const x = (i * 97.13) % 512, y = 20 + ((i * 53.7) % 60), r = 10 + ((i * 7) % 22); for (let k = 3; k >= 1; k--) { q.globalAlpha = 0.05; q.fillStyle = '#e8ece6'; q.beginPath(); q.ellipse(x, y, r * k * 0.9, r * k * 0.38, 0, 0, Math.PI * 2); q.fill(); q.beginPath(); q.ellipse(x - 512, y, r * k * 0.9, r * k * 0.38, 0, 0, Math.PI * 2); q.fill(); q.beginPath(); q.ellipse(x + 512, y, r * k * 0.9, r * k * 0.38, 0, 0, Math.PI * 2); q.fill(); } } q.globalAlpha = 1; return (this.fogTex = c); }
  private streaks = new Map<string, HTMLCanvasElement>();
  /** one rain streak, drawn once for each length and slant */
  private streak(len: number, sl: number, wd: number, a: number) { const k = `${len}|${sl}|${wd}|${a}`; let c = this.streaks.get(k); if (!c) { const W = Math.ceil(Math.abs(len * sl)) + wd + 1, [cc, q] = canvas(W, len); q.fillStyle = `rgba(206,222,244,${a})`; for (let i = 0; i < len; i++) q.fillRect(Math.round((len - i) * sl - Math.min(0, len * sl)), i, wd, 1); c = cc; this.streaks.set(k, c); } return c; }
  private weather(m: Match, dt: number, cx: number, cy: number) {
    const g = this.g, X = m.wx, w = this.w, h = this.h, md = (a: number, b: number) => ((a % b) + b) % b, t = this.time, calm = this.calm;
    // gusts come and go on top of the wind
    const gust = Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 0.31 + 1.3)), wind = X.wind * (1 + gust * 0.8), storm = X.rain > 0.55 && Math.abs(X.wind) >= 7;
    const pour = X.rain * (0.72 + 0.28 * Math.sin(t * 0.37) + (storm ? 0.35 * gust : 0)), field = TOP - cy;
    // the sky closes in over the ground
    if (X.rain + X.snow > 0.05) { const a = X.rain * 0.42 + X.snow * 0.18, bot = Math.max(0, Math.min(h, field - 60)); for (let y = 0; y < bot; y += 4) { g.globalAlpha = a * (1 - y / Math.max(1, bot)) * 0.5; g.fillStyle = '#1c2236'; g.fillRect(0, y, w, 4); } g.globalAlpha = 1; }
    if (X.rain > 0.02) {
      // three depths of rain: fine and slow far off, long and quick close by
      for (const [n, len, sp, a, wd, dep] of [[170, 3, 300, 0.2, 1, 0.5], [120, 6, 470, 0.32, 1, 0.8], [48, 12, 720, 0.5, 2, 1.25]] as [number, number, number, number, number, number][]) {
        const N = Math.round(pour * n), sl = Math.round((0.2 + wind * 0.04) * dep * 20) / 20, img = this.streak(len, sl, wd, a);
        for (let i = 0; i < N; i++) { const s = sp + (i % 5) * 40, x = md(i * 97.3 + dep * 400 - t * (60 + wind * 12) * dep - cx * (0.6 + dep * 0.3), w + 40) - 20, y = md(i * 53.7 + dep * 91 + t * s - cy * dep, h + len * 2) - len; g.drawImage(img, Math.round(x + Math.min(0, len * sl)), Math.round(y)); }
      }
      // splashes jump off the turf
      g.fillStyle = 'rgba(220,236,250,.6)'; for (let i = 0; i < pour * 46; i++) { const u = t * 2.6 + i * 0.37, f = u % 1, k = Math.floor(u), x = md(k * 71.7 + i * 131 - cx, w), y = field + md(k * 37.1 + i * 59, FIELD_H + 20), r = Math.round(f * 3.5), up = Math.round(Math.sin(f * Math.PI) * 3); if (y < 0 || y > h) continue; g.fillRect(Math.round(x - r), Math.round(y - up), 1, 1); g.fillRect(Math.round(x + r), Math.round(y - up), 1, 1); if (f < 0.3) g.fillRect(Math.round(x), Math.round(y - 2), 1, 2); }
      // sheets of rain blow across in the squalls
      if (pour > 0.6) for (let i = 0; i < 4; i++) { const x = md(i * 330 - t * wind * 14 - cx * 0.8, w + 260) - 130; g.globalAlpha = (pour - 0.6) * 0.16 * (0.6 + 0.4 * Math.sin(t * 0.8 + i)); g.fillStyle = '#c8d4e2'; for (let k = 0; k < 6; k++) g.fillRect(Math.round(x + k * 14 + Math.sin(t + k) * 4), 0, 10, h); } g.globalAlpha = 1;
      // a storm: a fork of lightning behind the stands, the ground lit white, thunder after
      if (storm && dt > 0 && this.bolt <= 0 && Math.random() < dt / 7) { this.bolt = 0.5; this.boltX = Math.random() * w; this.boltSeed = (Math.random() * 1e6) | 0; this.boom = 0.4 + Math.random() * 1.2; }
      if (this.boom > 0) { this.boom -= dt; if (this.boom <= 0) this.thunder?.(); }
      if (this.bolt > 0) {
        this.bolt -= dt; const on = this.bolt > 0.38 || (this.bolt > 0.16 && this.bolt < 0.26);
        if (on && !calm) {
          g.globalAlpha = 0.26; g.fillStyle = '#e6ecff'; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
          const G = this.ground, stop = (x: number) => { const X2 = Math.round(x + cx); return G.roof.length && X2 >= 0 && X2 < G.roof.length ? G.roof[X2] - cy : field - 80; };
          let x = this.boltX, y = Math.max(0, -cy), r = this.boltSeed; const rnd = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
          while (y < stop(x) && y < h) { const ny = y + 4 + rnd() * 6, nx = x + (rnd() - 0.5) * 10; for (let k = 0; k <= 6; k++) { const px = Math.round(x + (nx - x) * k / 6), py = Math.round(y + (ny - y) * k / 6); g.fillStyle = 'rgba(150,170,255,.35)'; g.fillRect(px - 3, py, 8, 1); g.fillStyle = 'rgba(200,215,255,.8)'; g.fillRect(px - 1, py, 4, 1); g.fillStyle = '#ffffff'; g.fillRect(px, py, 2, 1); } if (rnd() < 0.15) { let bx = nx, by = ny; for (let q = 0; q < 5; q++) { const qx = bx + (rnd() - 0.3) * 8, qy = by + 4; g.fillStyle = 'rgba(220,230,255,.7)'; g.fillRect(Math.round(qx), Math.round(qy), 1, 3); bx = qx; by = qy; } } x = nx; y = ny; }
        }
      }
    }
    if (X.snow > 0.02) {
      // three depths of snow, swirled about by the gusts
      for (const [n, sz, sp, dep] of [[150, 1, 16, 0.5], [90, 1, 28, 0.85], [34, 2, 44, 1.3]] as [number, number, number, number][]) {
        const N = Math.round(X.snow * n * (0.8 + gust * 0.4)); g.fillStyle = dep > 1 ? '#ffffff' : dep > 0.7 ? '#f2f6fa' : 'rgba(236,242,248,.75)';
        for (let i = 0; i < N; i++) { const s = sp + (i % 7) * 6, sw = Math.sin(t * (0.6 + (i % 5) * 0.15) + i) * (10 + gust * 18), x = md(i * 71.1 + dep * 300 + sw + t * wind * 3.5 * dep - cx * (0.6 + dep * 0.3), w + 10) - 5, y = md(i * 37.9 + dep * 70 + t * s - cy * dep, h + 6) - 3, z = sz + (dep > 1 && i % 3 === 0 ? 1 : 0); g.fillRect(Math.round(x), Math.round(y), z, z); }
      }
    }
    // breath in the cold: little puffs off the players
    const cold = X.snow > 0.3 || (this.ground.lit > 1.5 && (X.rain > 0.3 || X.fog > 0.3));
    if (cold && dt > 0 && !calm) { this.puffT -= dt; if (this.puffT <= 0) { this.puffT = 0.12; const p = m.bodies[(Math.random() * m.bodies.length) | 0]; if (p && p.st !== 'down') this.puffs.push({ x: wx(p.x) + (p.face ?? 1) * 4 - cx, y: wy(p.y) - 19 - cy, a: 0 }); } }
    this.puffs = this.puffs.filter((p) => (p.a += dt) < 1); for (const p of this.puffs) { const r = 1 + p.a * 3; g.globalAlpha = (1 - p.a) * 0.45; g.fillStyle = '#f2f6fa'; g.fillRect(Math.round(p.x + p.a * wind * 0.6 - r), Math.round(p.y - p.a * 5 - r * 0.6), Math.round(r * 2), Math.round(r * 1.2)); } g.globalAlpha = 1;
    if (X.fog > 0.02) {
      // banks of fog rolling with the wind, thickest over the far side
      const F = this.fogBank(), sp = 6 + Math.abs(wind) * 2; for (let i = 0; i < 4; i++) { const y = Math.round(i * (h / 3.2) - 40 + Math.sin(t * 0.2 + i) * 10), x0 = -md(t * sp * (0.6 + i * 0.25) * Math.sign(wind || 1) + cx * (0.4 + i * 0.15) + i * 170, 512); g.globalAlpha = X.fog * (0.9 - i * 0.15); for (let x = x0; x < w; x += 512) g.drawImage(F, Math.round(x), y, 512, 96 + i * 20); }
      g.globalAlpha = X.fog * 0.16; g.fillStyle = '#dfe4dc'; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    }
    // a windy day: streaks of wind, and leaves and litter blown across
    if (Math.abs(wind) > 7 && X.snow < 0.3) { g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 7; i++) { const x = md(i * 211 + t * wind * 30 - cx, w + 120) - 60, y = md(i * 83 + Math.sin(t + i) * 8 - cy * 0.5, h), L = 30 + (i % 3) * 14; g.fillRect(Math.round(x), Math.round(y), L, 1); } }
    if (Math.abs(wind) > 4 && X.rain < 0.3 && X.snow < 0.3) for (let i = 0; i < 6 + Math.abs(wind); i++) { const x = md(i * 173 + t * wind * (7 + (i % 3) * 2) * (1 + gust) - cx * 0.95, w + 20) - 10, y = md(i * 61 + Math.sin(t * 2 + i * 2) * 12 + t * 14 - cy * 0.9, h), f = ((t * 8 + i) | 0) & 1; g.fillStyle = i % 4 === 3 ? '#efe9dc' : ['#d98a2b', '#c4502c', '#e0b23c'][i % 3]; g.fillRect(Math.round(x), Math.round(y), f ? 3 : 2, f ? 1 : 2); }
  }
}
export { canvas };
