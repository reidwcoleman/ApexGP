import type * as THREE from 'three/webgpu';
/** What every part of the game shares. Metres, seconds, radians. x = east, y = up, z = SOUTH (north is -z). yaw 0 faces +z (south), yaw + turns toward +x (forward = [sin yaw, cos yaw]). */
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export const KIND = { asphalt: 0, concrete: 1, sidewalk: 2, curb: 3, grass: 4, sand: 5, parking: 6, paver: 7, bridge: 8, dirt: 9, water: 10, wetsand: 11, wood: 12, path: 13, median: 14 } as const;
export interface Hit { y: number; nx: number; ny: number; nz: number; /** KIND */ kind: number }
/** the ground everywhere, from the same triangles that are drawn. `near` = the height you are at now: under a flyover it picks the road you are on. Works for loaded tiles; null over open water or tiles not loaded */
export interface Ground { at(x: number, z: number, near?: number): Hit | null; loaded(x: number, z: number): boolean }
/** a solid thing: walls (segments with a top) and posts. Buildings, sea walls, rails, trunks, poles all register here; cars and people read it */
export interface Solids {
  /** wall from (x0,z0) to (x1,z1), solid between y0 and y1 */ addWalls(key: string, w: Float32Array /* x0,z0,x1,z1,y0,y1 per wall */): void;
  /** round posts: x, z, radius, y0, y1, strength (0 = snaps at a touch, 1 = immovable) */ addPosts(key: string, p: Float32Array): void;
  remove(key: string): void;
  /** visit everything near a circle */ near(x: number, z: number, r: number, wall: (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => void, post: (x: number, z: number, rad: number, y0: number, y1: number, strength: number, key: string, index: number) => void): void;
}
/** anything that moves and others must mind: the player's car, traffic, people */
export interface Mover { id: number; kind: 'player' | 'car' | 'person'; x: number; y: number; z: number; vx: number; vz: number; yaw: number; /** half length, half width */ hl: number; hw: number; /** called when something hits it: world point, direction (unit) and speed of the blow (m/s) */ struck?(x: number, z: number, nx: number, nz: number, v: number, by: Mover): void; mass: number; tag?: any }
export interface Movers { all: Set<Mover>; near(x: number, z: number, r: number): Mover[] }
/** small lights by the thousand (street lamps, neon, shop windows, headlamps): the engine picks who really shines. Colour linear rgb, power in candela-ish units, reach in metres. Returns a handle */
export interface Lamps { add(l: { x: number; y: number; z: number; r: number; g: number; b: number; power: number; reach: number; /** 0..1 on: read each frame */ on?: () => number; night?: boolean; /** [x,y,z,cos half angle] makes it a spot */ dir?: [number, number, number, number]; /** false = no glow in the air round it (what drives: the glows are set anew only now and then, and hung behind the car as a ball of haze) */ air?: boolean }): { x: number; y: number; z: number; dir?: [number, number, number, number]; remove(): void } }
export interface Env {
  /** hours 0..24 */ hour: number; /** 0 dry .. 1 pouring */ rain: number; /** 0 dry .. 1 soaked ground (follows rain, dries slowly) */ wet: number; /** 0 day .. 1 night (lamps, windows, neon) */ night: number; /** 0 clear .. 1 overcast */ cloud: number; wind: [number, number];
  /** 0 none .. 1 a thunderstorm at its height (dark cloud base, lightning, gusts) */ storm: number; /** 0 clear air .. 1 thick sea fog */ fog: number; /** 0..1 how hard it blows at this moment, on top of `wind` (comes and goes in seconds) */ gust: number; /** 0..1 light of a lightning stroke in this frame */ flash: number;
  /** toward the sun (or the moon at night) */ sun: THREE.Vector3;
}
/** the same as TSL uniforms, for materials: import { U } from './uniforms' */
export interface System { name: string; init(c: Ctx): Promise<void> | void; /** once a frame, before drawing; dt is game time, never more than .1 */ update?(dt: number, t: number): void; /** for tests: anything worth printing */ stats?(): Record<string, unknown> }
export interface Ctx {
  renderer: THREE.WebGPURenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; quality: Quality; q: URLSearchParams; env: Env;
  ground: Ground; solids: Solids; movers: Movers; lamps: Lamps;
  /** where the world is centred (the player): streaming and crowds follow it */ focus: { x: number; y: number; z: number; vx: number; vz: number; yaw: number };
  /** other systems by name, once they are ready */ sys: Record<string, any>;
  on(ev: string, fn: (d: any) => void): void; emit(ev: string, d?: any): void;
  /** 0..1 loading progress of a named part, for the loading screen */ progress(part: string, k: number): void;
}
