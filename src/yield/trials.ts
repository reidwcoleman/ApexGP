/** the challenges: what counts, when it is over, and what it is worth */
import { WH, type Layout } from './frame.ts'
export interface Trial { id: string; name: string; note: string; how: string; medals: [number, number, number]; less?: true; rocket: boolean }
// medals: gold, silver, bronze, in metres, pins, dollars or seconds
export const TRIALS: Trial[] = [
  { id: 'throw', name: 'Human cannonball', note: 'No belt, no windscreen, one concrete block', how: 'Hit the block. Distance is how far the dummy ends up', medals: [95, 60, 30], rocket: true },
  { id: 'bowl', name: 'Ten pins', note: 'Three metres tall, one car', how: 'Knock down all ten', medals: [10, 8, 5], rocket: true },
  { id: 'jump', name: 'Long jump', note: 'Down the mountain and over the wash', how: 'Distance in the air. No rocket', medals: [240, 200, 120], rocket: false },
  { id: 'stop', name: 'Stop short', note: 'Flat out at the wall, then brake', how: 'Pass 80 mph, then stop as close as you dare. No rocket', medals: [1.5, 5, 12], less: true, rocket: false },
  { id: 'wreck', name: 'Write-off', note: 'The biggest repair bill in 30 seconds', how: 'Break everything', medals: [70000, 50000, 30000], rocket: true },
  { id: 'chase', name: 'Last one running', note: 'Three cars in the dunes, all after you', how: 'Keep moving. It ends when your car does', medals: [90, 50, 25], rocket: true },
  { id: 'loop', name: 'Clean loop', note: 'All the way round, as little damage as possible', how: 'Hold 55 mph into it. No rocket', medals: [3900, 6000, 15000], less: true, rocket: false },
]
export const show = (id: string, v: number, mph: boolean) => id === 'bowl' ? `${v} ${v === 1 ? 'pin' : 'pins'}` : id === 'wreck' || id === 'loop' ? '$' + Math.round(v).toLocaleString('en-US') : id === 'chase' ? v.toFixed(1) + ' s' : id === 'stop' ? mph ? v * 3.281 < 20 ? (v * 3.281).toFixed(1) + ' ft' : Math.round(v * 3.281) + ' ft' : v.toFixed(1) + ' m' : mph ? Math.round(v * 3.281) + ' ft' : Math.round(v) + ' m'
/** 3 gold, 2 silver, 1 bronze, 0 none */
export const medal = (t: Trial, v: number | undefined) => { if (v === undefined) return 0; const i = t.medals.findIndex(m => t.less ? v <= m : v >= m); return i < 0 ? 0 : 3 - i }
export class Run {
  t: Trial; t0 = -1; v: number | undefined; now = ''; over = false; why = ''; a = 0; b = 0; c = 0; top = 0; pins: number[]; home = new Map<number, number[]>(); air = 0
  constructor(t: Trial, pins: number[]) { this.t = t; this.pins = pins }
  private end(v: number | undefined, why = '') { this.over = true; this.v = v; this.why = why }
  /** one frame of the world. bill: what repairs cost so far */
  step(F: Float32Array, L: Layout, bill: number, mph: boolean) {
    if (this.over) return; if (this.t0 < 0) this.t0 = F[0]; const s = F[0] - this.t0, a = F[16 + F[2]], kmh = Math.abs(F[a + 12]), dt = Math.min(.1, Math.max(0, F[0] - this.c)); this.c = F[0]; this.top = Math.max(this.top, kmh); const S = (v: number) => show(this.t.id, v, mph), d = F[14] + F[2] * F[15]
    switch (this.t.id) {
      case 'throw': { const x = F[d + 4 + 21], z = F[d + 6 + 21]; if (F[d] === 1) { this.v = Math.max(0, z - 22); this.now = S(this.v); if (!this.a) this.a = s; if (F[d + 3] < .5) this.b += dt; if (this.b > .5 || s - this.a > 14) this.end(this.v); void x } else { this.now = S(0); if (this.top > 20 && kmh < 3 && F[a + 2] > 0) { this.b += dt; if (this.b > 1.6) this.end(undefined, 'The dummy stayed in the car. Go faster') } else this.b = 0; if (F[a + 2] > 60) this.end(undefined, 'You missed the block') } break }
      case 'bowl': { let n = 0; for (const i of this.pins) { const e = F[5] + i * 9, q = this.home.get(i); if (!q) { this.home.set(i, [F[e], F[e + 2]]); continue } if (1 - 2 * (F[e + 3] ** 2 + F[e + 5] ** 2) < .75 || Math.hypot(F[e] - q[0], F[e + 2] - q[1]) > 1.2) n++ } this.v = n; this.now = S(n); if (n && !this.a) this.a = s; if (this.a && s - this.a > 5.5 || s > 30) this.end(n); break }
      case 'jump': this.now = this.air ? S(this.air) : S(0); if (this.air > 30) { this.b += dt; if (this.b > 1.2) this.end(this.air) } else if (s > 45 || s > 6 && kmh < 2 && this.top > 30) this.end(undefined, 'No jump. Keep it straight down the ramp'); break
      case 'stop': { if (this.top < 129) { this.now = mph ? 'Get past 80 mph' : 'Get past 129 km/h'; if (F[8] > 15) this.end(undefined, 'Too slow, and you still hit it'); break } let m = -1e9; for (let k = 0; k < L.n; k++) m = Math.max(m, F[a + L.nodes + k * 3 + 2]); const gap = 173.8 - m; this.now = S(Math.max(0, gap)); if (F[8] > 15) this.end(undefined, 'You hit the wall'); else if (kmh < .7) { this.b += dt; if (this.b > .35) gap > 150 ? this.end(undefined, 'Nowhere near') : this.end(gap) } else this.b = 0; break }
      case 'wreck': this.v = bill; this.now = `${S(bill)}  ${Math.max(0, 30 - s).toFixed(0)} s left`; if (s >= 30) this.end(bill); break
      case 'chase': { let off = 0; for (let w = 0; w < 4; w++) off += F[a + L.wheels + w * WH + 18]; this.now = S(s); if (kmh < 2.5 && s > 4) this.b += dt; else this.b = 0; if (!F[a + 36] || !F[a + 46] || off > 1 || this.b > 4 || s > 150) this.end(s, !F[a + 36] ? 'Engine dead' : !F[a + 46] ? 'Engine off its mounts' : off > 1 ? 'Out of wheels' : 'Stuck'); break }
      case 'loop': { const up = F[a + 7]; if (up < -.7) this.a = Math.max(this.a, 1); let con = 0; for (let w = 0; w < 4; w++) con += +(F[a + L.wheels + w * WH + 14] > 100); this.now = this.a ? S(bill) : 'Hold 55 mph'; if (this.a === 1 && up > .8 && con > 1 && F[a + 1] < 3) this.a = 2; if (this.a === 2) { this.b += dt; if (this.b > 2) up > .7 && kmh > 6 ? this.end(bill) : this.end(undefined, 'Round, but not driving any more') } if (s > 28 || this.a && up < .2 && kmh < 3) this.end(undefined, 'It did not get round'); break }
    }
  }
}
