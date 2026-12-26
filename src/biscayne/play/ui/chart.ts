import type { City } from '../city';
/** Draws the streets: for the round radar and for the big map. Streets are kept as paths in squares of 512 m, so only what is in sight is drawn */
const S = 512, W: [number, number, string][] = [[5, 7, '#8fa3a6'], [4, 9, '#c9cfcb'], [3, 12, '#eceae0'], [2, 15, '#fbf7ee'], [1, 11, '#f6dfa4'], [0, 17, '#f9d583']]; // class, width in metres, colour; the small ones first
export class Chart {
  private cells = new Map<string, (Path2D | undefined)[]>(); water = new Path2D();
  constructor(public city: City) {
    for (const s of city.streets) { let k = '', p: Path2D | null = null; for (let i = 0; i < s.pts.length; i++) { const [x, z] = s.pts[i], q = `${Math.floor(x / S)}_${Math.floor(z / S)}`; if (q !== k) { if (p) p.lineTo(x, z); let c = this.cells.get(q); if (!c) this.cells.set(q, c = []); p = c[s.cls] ??= new Path2D(); const [a, b] = s.pts[Math.max(0, i - 1)]; p.moveTo(a, b); p.lineTo(x, z); k = q; } else p!.lineTo(x, z); } }
    for (const w of city.water) { w.ring.forEach(([x, z], i) => (i ? this.water.lineTo(x, z) : this.water.moveTo(x, z))); this.water.closePath(); }
  }
  /** g is already turned so that one unit is a metre; draws what lies within r metres of x, z. k = dots per metre */
  streets(g: CanvasRenderingContext2D, x: number, z: number, r: number, k: number, min = 1.6) {
    g.lineCap = 'round'; g.lineJoin = 'round'; const cells: (Path2D | undefined)[][] = []; for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) { const c = this.cells.get(`${i}_${j}`); if (c) cells.push(c); }
    for (const [cls, w, col] of W) { if (cls === 5 && k < .5) continue; g.strokeStyle = col; g.lineWidth = Math.max(w, (cls < 4 ? min * 1.5 : min) / k); for (const c of cells) if (c[cls]) g.stroke(c[cls]!); }
  }
  line(g: CanvasRenderingContext2D, p: number[], w: number, col: string, from = 0) { g.beginPath(); for (let i = from * 3; i < p.length; i += 3) (i === from * 3 ? g.moveTo(p[i], p[i + 2]) : g.lineTo(p[i], p[i + 2])); g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
}
/** the player on any map: a wedge */
export function wedge(g: CanvasRenderingContext2D, r: number) { g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .74, r * .8); g.lineTo(0, r * .42); g.lineTo(-r * .74, r * .8); g.closePath(); g.fillStyle = '#ff5c40'; g.fill(); g.strokeStyle = '#fbf7ee'; g.lineWidth = r * .2; g.lineJoin = 'round'; g.stroke(); }
export class Radar {
  private g: CanvasRenderingContext2D; private n: number; private zoom = 1; private at = 0;
  constructor(private cv: HTMLCanvasElement, private chart: Chart) { this.n = cv.width = cv.height = Math.round(188 * Math.min(2, devicePixelRatio || 1)); this.g = cv.getContext('2d')!; }
  draw(p: any) {
    const { g, n } = this, s = p.sim, c = n / 2, want = s.speed > 30 ? .52 : s.speed > 14 ? .72 : 1; this.zoom += (want - this.zoom) * .06; const k = n / 2 / 135 * this.zoom, r = 150 / this.zoom; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#14313a'; g.fillRect(0, 0, n, n); // the way the car points is up: forward = (sin yaw, cos yaw)
    const a = Math.PI + s.yaw, co = Math.cos(a) * k, si = Math.sin(a) * k, set = () => g.setTransform(co, si, -si, co, c - s.x * co + s.z * si, c * 1.22 - s.x * si - s.z * co); set(); g.fillStyle = '#1f8a91'; g.fill(this.chart.water, 'evenodd'); this.chart.streets(g, s.x, s.z, r * 1.25, k, 2.4 * n / 376);
    if (p.route) { const q = p.route.p; let i0 = this.at; const d = (i: number) => (q[i * 3] - s.x) ** 2 + (q[i * 3 + 2] - s.z) ** 2; if (i0 * 3 >= q.length || d(i0) > 4000) { i0 = 0; for (let i = 0; i < q.length / 3; i++) if (d(i) < d(i0)) i0 = i; } while (i0 < q.length / 3 - 1 && d(i0 + 1) <= d(i0)) i0++; this.at = i0; this.chart.line(g, q, 5.5 * n / 188 / k, '#ff9f1c', i0); }
    const dot = (x: number, z: number, col: string, shape: number, hold = false) => { let u = x * co - z * si + c - s.x * co + s.z * si, v = x * si + z * co + c * 1.22 - s.x * si - s.z * co; const dx = u - c, dy = v - c, d = Math.hypot(dx, dy), R = c - 11 * n / 188; if (d > R) { if (!hold) return; u = c + dx / d * R; v = c + dy / d * R; } g.setTransform(1, 0, 0, 1, u, v); const w = 5 * n / 188; g.fillStyle = col; g.strokeStyle = '#0b1c23'; g.lineWidth = w * .5; g.beginPath(); if (shape === 0) g.arc(0, 0, w, 0, 7); else if (shape === 1) { g.moveTo(0, -w * 1.3); g.lineTo(w * 1.3, 0); g.lineTo(0, w * 1.3); g.lineTo(-w * 1.3, 0); g.closePath(); } else g.rect(-w * .9, -w * .9, w * 1.8, w * 1.8); g.stroke(); g.fill(); };
    if (!p.fun.run) for (const q of p.fun.sprints) dot(q.x, q.z, '#ffc83a', 1); for (const q of p.fun.cams) dot(q.x, q.z, '#fbf7ee', 2); if (p.rides?.waiting && !p.fun.run) dot(p.rides.waiting.v.x, p.rides.waiting.v.z, '#ff9f1c', 0, true); if (p.route) { const q = p.route.p; dot(q[q.length - 3], q[q.length - 1], '#ff9f1c', 0, true); }
    // north, the rim, the car
    const na = a - Math.PI / 2, nr = c - 10 * n / 188; g.setTransform(1, 0, 0, 1, c, c); g.lineWidth = n / 188 * 2.5; g.strokeStyle = 'rgba(251,247,238,.85)'; g.beginPath(); g.arc(0, 0, c - g.lineWidth / 2, 0, 7); g.stroke(); g.fillStyle = '#0b1c23'; g.beginPath(); g.arc(Math.cos(na) * nr, Math.sin(na) * nr, 9 * n / 188, 0, 7); g.fill(); g.fillStyle = '#fbf7ee'; g.font = `600 ${13 * n / 188}px Barlow`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', Math.cos(na) * nr, Math.sin(na) * nr + n / 188); g.setTransform(1, 0, 0, 1, c, c * 1.22); wedge(g, 9.5 * n / 188);
  }
}
