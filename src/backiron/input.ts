import type { Input } from './match.ts';
/** Keys, touch and gamepad, turned into where to go (in the camera's terms) and what was asked for. */
export class Controls {
  keys = new Set<string>(); q: { k: string; v?: number }[] = []; touch: { id: number; x: number; y: number; cx: number; cy: number } | null = null; hold = new Set<string>(); last: 'key' | 'touch' | 'pad' = 'key'; ui: (k: string) => boolean = () => false; private was: boolean[] = [];
  static MAP: Record<string, string> = { KeyE: 'pass', KeyR: 'lob', KeyQ: 'cross', KeyF: 'behind', KeyG: 'spin', KeyZ: 'hesi', KeyT: 'legs', KeyX: 'fake', KeyC: 'screen', KeyB: 'back' };
  constructor() {
    addEventListener('keydown', (e) => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.last = 'key'; if (this.ui(e.code)) return; this.keys.add(e.code); const a = Controls.MAP[e.code]; if (a) this.q.push({ k: a }); const n = /^Digit([1-4])$/.exec(e.code); if (n) this.q.push({ k: 'pass', v: +n[1] }); }); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.hold.clear(); });
  }
  /** on defence the same buttons do defensive things */
  read(yaw: number, o: Input, attack: boolean) {
    const K = this.keys; let x = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), y = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), run = K.has('ShiftLeft') || K.has('ShiftRight') || this.hold.has('run'), sh = K.has('Space') || this.hold.has('shoot'); if (this.touch) { x = (this.touch.x - this.touch.cx) / 50; y = -(this.touch.y - this.touch.cy) / 50; run = run || Math.hypot(x, y) > 1.2; }
    const g = navigator.getGamepads?.().find((p) => p && p.connected && p.axes.length > 1); if (g) { const d = g.buttons.map((b) => b.pressed), on = (i: number) => d[i] && !this.was[i]; if (Math.hypot(g.axes[0], g.axes[1]) > 0.18) { x = g.axes[0]; y = -g.axes[1]; this.last = 'pad'; } if (d.some((b, i) => b && !this.was[i])) this.last = 'pad'; run = run || (g.buttons[7]?.value ?? 0) > 0.3; sh = sh || d[2]; if (on(0) && !this.ui('Enter')) this.q.push({ k: 'pass' }); if (on(3)) this.q.push({ k: 'lob' }); if (on(1)) this.q.push({ k: 'fake' }); if (on(4)) this.q.push({ k: 'screen' }); if (on(5)) this.q.push({ k: 'hesi' }); if (on(9)) this.ui('Escape'); if (on(12)) this.ui('ArrowUp'); if (on(13)) this.ui('ArrowDown'); if (on(14)) this.ui('ArrowLeft'); if (on(15)) this.ui('ArrowRight'); const rx = g.axes[2] ?? 0, ry = g.axes[3] ?? 0, m = Math.hypot(rx, ry) > 0.7; if (m && !this.flick) this.q.push({ k: Math.abs(rx) > Math.abs(ry) ? (rx > 0 ? 'cross' : 'behind') : ry > 0 ? 'back' : 'spin' }); this.flick = m; this.was = d; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } const s = Math.sin(yaw), c = Math.cos(yaw); o.mx = s * y - c * x; o.mz = c * y + s * x; o.sprint = run; o.shoot = sh; o.act = this.q.map((a) => attack ? a : { k: a.k === 'pass' ? 'steal' : a.k === 'cross' || a.k === 'lob' ? 'switch' : a.k === 'fake' ? 'jump' : a.k }); this.q = [];
  }
  private flick = false;
}
