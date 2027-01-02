/** what a car (or a prop) is made of, as tools/yield/blender/nodes.py wrote it */
export interface WheelDef { c: number[]; r: number; w: number; hub: number[]; strut: number[]; rack: number; tie: number; arms: number[][]; drive: boolean }
export interface BodyDef {
  id: string; name: string; pos: number[][]; mass: number[]; groups: string[]; zones: string[]; names: string[]
  beams: [number, number, string][]; joints: { name: string; cls: string; k: number; beams: number[][] }[]; tris: number[][]
  wheels: WheelDef[]; glass: Record<string, number[]>; engine: number[]; rad: number[]; tank: number[]; eye: number[]; panes?: [number, string][]; parts: string[]; drive: string; nose: number; tail: number; W: number
}
export interface CarSpec {
  power: [number, number][]; idle: number; red: number; gears: number[]; final: number; reverse: number; mass: number; shift: number
  spring: [number, number]; damp: [number, number]; bar: [number, number]; grip: number; brake: number; bias: number; steer: number; cda: number; lock: number; split: number; tyreK: number
}
export interface Input { throttle: number; brake: number; steer: number; hand: number; gear: number /* 0 auto, else R=-1, N=-2, 1.. */ }
/** a thing that does not give way: a box (half sizes, turned by the matrix m, rows = its axes) or a round post or log */
export interface Solid {
  kind: 0 | 1; x: number; y: number; z: number; hx: number; hy: number; hz: number; m: Float64Array; r: number; h: number
  v: number[]; w: number[]; mu: number; mat: number; rad: number; id: number; moving?: boolean; plain?: boolean; load: number; on: boolean
}
export const EV = { hit: 0, break: 1, glass: 2, tyre: 3, scrape: 4, lamp: 5, boom: 6, out: 7, fire: 8, bag: 9 } as const
