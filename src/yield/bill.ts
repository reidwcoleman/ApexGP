/** what it would cost to put right, from the damage sheet (Host.sheet) */
const PRICE: Record<string, number> = { b: 9000, hood: 900, dFL: 1200, dFR: 1200, dRL: 1100, dRR: 1100, fL: 600, fR: 600, bF: 900, bR: 850, core: 1100, engine: 6500, trunk: 950, bed: 2400, nose: 700, hub0: 800, hub1: 800, hub2: 700, hub3: 700 }
export interface Sheet { hurt: Record<string, number>; glass: Record<string, number>; joints: string[]; flat: boolean[]; off: boolean[]; health: number; leak: number; fire: number }
export function repairs(s: Sheet): number {
  const sum = Object.entries(s.hurt).reduce((a, [k, v]) => a + Math.min(.35, v) * (PRICE[k] ?? 1500), 0), gl = Object.values(s.glass).reduce((a, v) => a + (v > 1 ? 380 : v ? 420 : 0), 0)
  return Math.round((sum * 6 + gl + s.joints.length * 130 + s.flat.filter(Boolean).length * 190 + s.off.filter(Boolean).length * 1400 + (1 - s.health) * 5200 + (s.leak ? 620 : 0) + (s.fire ? 9000 : 0)) / 10) * 10
}
