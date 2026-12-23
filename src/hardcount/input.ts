import type { Input } from './match.ts';
/** Keys, mouse, touch and gamepad, turned into where to go (in the camera's terms) and what was pressed. */
export class Controls {
  keys = new Set<string>(); acts: { k: string; v?: number }[] = []; rx = 0; ry = 0; burst = false; last: 'key' | 'touch' | 'pad' = 'key'; stick: { id: number; x: number; y: number; cx: number; cy: number } | null = null; held = new Map<number, number>(); ui: (k: string) => boolean = () => false; pad: boolean[] = []; passing = () => false; hold = false; nav = 0;
  constructor() {
    addEventListener('keydown', (e) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; const k = e.code; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault(); if (e.repeat) return; this.last = 'key'; this.keys.add(k); if (this.ui(k)) return; this.press(k); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); const n = this.digit(e.code); if (n && this.held.has(n)) this.throwIt(n); }); addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
  }
  digit(k: string) { const m = /^(?:Digit|Numpad)([1-5])$/.exec(k); return m ? +m[1] : 0; }
  private press(k: string) { const n = this.digit(k); if (n) { if (this.passing()) { this.held.set(n, performance.now()); this.acts.push({ k: 'look', v: n }); } return; } const M: Record<string, string> = { Space: 'main', KeyE: 'e', KeyF: 'dive', KeyC: 'dive', KeyQ: 'hurdle', KeyT: 'away', KeyR: 'e' }; if (M[k]) this.acts.push({ k: M[k] }); }
  /** a short press is a touch pass, a long one a bullet */
  throwIt(n: number, force = false) { const t = this.held.get(n); if (t === undefined) return; this.held.delete(n); this.acts.push({ k: 'throw', v: n + (force || performance.now() - t > 210 ? 10 : 0) }); }
  /** the controller's buttons. Looked at every frame whatever is on the screen, so it works the menus, the replays and the pause as well */
  pads() {
    const gp = navigator.getGamepads?.().find((g) => g && g.connected && g.axes.length >= 2); if (!gp) return null; const now = gp.buttons.map((b) => b.pressed), was = this.pad; const down = (i: number) => now[i] && !was[i], up = (i: number) => !now[i] && was[i]; const recv = [2, 0, 1, 3, 5]; if (now.some((b, i) => b && !was[i])) this.last = 'pad'; if (this.passing()) recv.forEach((b, i) => { if (down(b)) this.held.set(i + 1, performance.now()); if (up(b)) this.throwIt(i + 1); }); else { if (down(0) && !this.ui('Space')) this.acts.push({ k: 'main' }); if (down(1) && !this.ui('Escape')) this.acts.push({ k: 'e' }); if (down(2)) this.acts.push({ k: 'dive' }); if (down(3)) this.acts.push({ k: 'hurdle' }); } if (this.passing() && down(4)) this.acts.push({ k: 'away' }); if (down(9)) this.ui('Escape'); if (down(14)) this.ui('ArrowLeft'); if (down(15)) this.ui('ArrowRight'); if (down(12)) this.ui('ArrowUp'); if (down(13)) this.ui('ArrowDown'); this.pad = now;
    // the stick turns pages too
    const sx = Math.abs(gp.axes[0]) > 0.6 ? Math.sign(gp.axes[0]) : 0, sy = Math.abs(gp.axes[1]) > 0.6 ? Math.sign(gp.axes[1]) : 0; if (this.menu()) { if (sx && sx !== this.tilt[0]) this.ui(sx > 0 ? 'ArrowRight' : 'ArrowLeft'); if (sy && sy !== this.tilt[1]) this.ui(sy > 0 ? 'ArrowDown' : 'ArrowUp'); } this.tilt = [sx, sy]; return gp;
  }
  private tilt = [0, 0]; menu = () => false;
  read(yaw: number, out: Input, offence: boolean, carrying: boolean) {
    for (const [n, t] of this.held) if (performance.now() - t > 420) this.throwIt(n, true); const K = this.keys; let x = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), y = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), burst = K.has('ShiftLeft') || K.has('ShiftRight'); if (this.stick) { x = (this.stick.x - this.stick.cx) / 52; y = -(this.stick.y - this.stick.cy) / 52; burst = burst || Math.hypot(x, y) > 1.15; }
    const gp = this.pads(); if (gp) { const gx = gp.axes[0], gy = gp.axes[1]; if (Math.hypot(gx, gy) > 0.2) { x = gx; y = -gy; this.last = 'pad'; } burst = burst || gp.buttons[7]?.value > 0.3; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const s = Math.sin(yaw), c = Math.cos(yaw); out.mx = s * y - c * x; out.mz = c * y + s * x; out.burst = burst; for (const a of this.acts) { const k = a.k === 'main' ? (carrying ? 'truck' : offence ? 'snap' : 'truck') : a.k === 'e' ? (carrying ? 'spin' : 'switch') : a.k; out.act.push({ k, v: a.v }); if (a.k === 'main') { if (carrying) out.act.push({ k: 'stiff' }); if (!offence) out.act.push({ k: 'snap' }); } } this.acts.length = 0;
  }
}
