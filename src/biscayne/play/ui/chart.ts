import type { City } from '../city';
/** Draws the streets for the big map (the small one: minimap.ts). Streets are kept as paths in squares of 512 m, so only what is in sight is drawn */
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
