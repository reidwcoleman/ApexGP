import { V3 } from './math.ts';

/**
 * RocketSim (github.com/ZealanL/RocketSim, MIT; the Rust 0.4 line), compiled to WebAssembly: the real
 * game's car, ball and arena physics, checked bit for bit against recordings of the real game.
 * src/boost/sim/rs holds the build (rs.wasm, from tools/rocketsim/rsjs via tools/rocketsim/build.sh) and
 * arena.bin, the arena's collision meshes from tools/boost/arenamesh.py. tools/boost/rlcheck.mjs replays
 * recorded matches through it.
 *
 * RocketSim's world is the mirror image of ours (its y is the car's right, ours its left), so
 * everything crosses through x → −x: positions and velocities flip x; spins (axial vectors) flip y
 * and z; a car's right becomes our −left.
 */

interface RSModule {
  memory: WebAssembly.Memory;
  rs_init(p: number, n: number): number;
  rs_create(): void;
  rs_add_car(team: number, preset: number): number;
  rs_clear_cars(): void;
  rs_controls(id: number, th: number, st: number, pi: number, ya: number, ro: number, j: number, b: number, h: number): void;
  rs_step(n: number): void;
  rs_tick(): number;
  rs_set_tick(t: number): void;
  rs_get_car(id: number, p: number): void;
  rs_set_car(id: number, p: number): void;
  rs_get_ball(p: number): void;
  rs_set_ball(p: number): void;
  rs_ahead(p: number, n: number, every: number): number;
  rs_set_mode(mode: number): void;
  rs_set_mutators(gravity: number, bounce: number, maxSpeed: number, hitScale: number): void;
  rs_pad_count(): number;
  rs_pad_info(k: number, p: number): void;
  rs_get_pads(p: number): void;
  rs_set_pads(p: number): void;
  rs_events(p: number, max: number): number;
  rs_malloc(n: number): number;
  rs_free(p: number, n: number): void;
  rs_fresh_contacts(): void;
  rs_set_boost(id: number, boost: number): void;
}

/** a car's state in RocketSim's layout (see rsjs/src/lib.rs), 98 numbers: the first 73 are what the game
 * reads, the rest RocketSim's hidden timers and wheel contacts */
export const CS = 98;
/** the ball's state: pos, vel, spin, rotation (18), then Heatseeker's target goal (y sign, 0 none),
 * target speed and time since its last speed-up (BH + 0, 1, 2), then whether it's asleep (BA: 0 awake,
 * 1 asleep, held where it is until touched) and how long it's been slow */
export const BS = 23;
export const BH = 18;
export const BA = 21;
// offsets into a car state
export const K = {
  pos: 0,
  vel: 3,
  ang: 6,
  fwd: 9,
  right: 12,
  up: 15,
  onGround: 18,
  wheels: 19,
  hasJumped: 23,
  hasDoubleJumped: 24,
  hasFlipped: 25,
  flipTorque: 26,
  jumpTime: 29,
  flipTime: 30,
  isFlipping: 31,
  isJumping: 32,
  airTime: 33,
  airTimeSinceJump: 34,
  boost: 35,
  timeSinceBoosted: 36,
  isBoosting: 37,
  boostingTime: 38,
  isSupersonic: 39,
  supersonicTime: 40,
  handbrake: 41,
  isAutoFlipping: 42,
  autoFlipTimer: 43,
  autoFlipScale: 44,
  worldContact: 45,
  contactNormal: 46,
  otherCar: 49,
  bumpCooldown: 50,
  isDemoed: 51,
  demoTimer: 52,
  hitValid: 53,
  hitTick: 63,
  extraTick: 64,
  lastControls: 65,
  jumpHoldBroken: 73,
  jumpElapsed: 74,
  jumpInactive: 75,
  jumpBlocked: 76,
  jumpCachedGround: 77,
  flipClock: 78,
  stickyPrev: 79,
  worldWheels: 80,
  boostAmount: 81,
  wheelNormals: 82,
  hasLastNormal: 94,
} as const;

/** doubles in the scratch the states cross in */
const SCRATCH = 1024;
let M: RSModule | null = null;
let buf = 0;

const isNode = typeof window === 'undefined';
async function readFile(u: URL): Promise<Uint8Array> {
  if (isNode) {
    // (headless tools under node; the name is built so the bundler leaves it alone)
    const fs = (await import(/* @vite-ignore */ 'node:' + 'fs')) as { readFileSync(u: URL): Uint8Array };
    return new Uint8Array(fs.readFileSync(u));
  }
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${u} ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** load the module and the arena (once, before any World is made) */
export async function loadRocketSim(): Promise<void> {
  if (M) return;
  const [wasm, mesh] = await Promise.all([readFile(new URL('./rs/rs.wasm', import.meta.url)), readFile(new URL('./rs/arena.bin', import.meta.url))]);
  const { instance } = await WebAssembly.instantiate(wasm as BufferSource, {});
  const m = instance.exports as unknown as RSModule;
  const p = m.rs_malloc(mesh.length);
  new Uint8Array(m.memory.buffer).set(mesh, p);
  let count = 0;
  const dv = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
  for (let o = 0; o < mesh.length; o += 4 + dv.getInt32(o, true)) count++;
  const n = m.rs_init(p, count);
  m.rs_free(p, mesh.length);
  if (n !== count) throw new Error("RocketSim didn't take the arena");
  buf = m.rs_malloc(8 * SCRATCH);
  M = m;
}

export function rocketSimReady(): boolean {
  return M !== null;
}

function mod(): RSModule {
  if (!M) throw new Error('RocketSim not loaded: await loadRocketSim() first');
  return M;
}
let view: Float64Array | null = null;
/** the scratch the states cross in (looked up again whenever the module's memory has grown) */
const heap = () => {
  const b = mod().memory.buffer;
  if (!view || view.buffer !== b) view = new Float64Array(b, buf, SCRATCH);
  return view;
};

/** one RocketSim arena (the module holds a single one: a new World starts it over) */
export class RSArena {
  constructor() {
    mod().rs_create();
  }
  /** the game mode RocketSim runs: soccar, or Heatseeker (its own seeking ball, 100 boost that never
   * runs out) */
  setMode(heat: boolean): void {
    mod().rs_set_mode(heat ? 1 : 0);
  }
  /** mutators on top of the mode (after setMode): gravity scale, the ball's bounce, top speed, hit scale */
  setMutators(gravity: number, bounce: number, maxSpeed: number, hitScale: number): void {
    mod().rs_set_mutators(gravity, bounce, maxSpeed, hitScale);
  }
  /** preset: the hitbox class (0 octane, 1 dominus, 2 plank, 3 breakout, 4 hybrid, 5 merc) */
  addCar(team: number, preset = 0): number {
    return mod().rs_add_car(team, preset);
  }
  clearCars(): void {
    mod().rs_clear_cars();
  }
  controls(id: number, th: number, st: number, pi: number, ya: number, ro: number, j: boolean, b: boolean, h: boolean): void {
    mod().rs_controls(id, th, st, pi, ya, ro, j ? 1 : 0, b ? 1 : 0, h ? 1 : 0);
  }
  step(n = 1): void {
    mod().rs_step(n);
  }
  get tick(): number {
    return mod().rs_tick();
  }
  set tick(t: number) {
    mod().rs_set_tick(t);
  }
  /** a car's raw state (RocketSim's frame) into out */
  getCar(id: number, out: Float64Array | Float32Array, o = 0): void {
    mod().rs_get_car(id, buf);
    const h = heap();
    for (let k = 0; k < CS; k++) out[o + k] = h[k];
  }
  setCar(id: number, src: ArrayLike<number>, o = 0): void {
    const h = heap();
    for (let k = 0; k < CS; k++) h[k] = src[o + k];
    mod().rs_set_car(id, buf);
  }
  /** fill the tank without touching anything else about the car */
  setBoost(id: number, boost: number): void {
    mod().rs_set_boost(id, boost);
  }
  /** forget old contacts: something was put somewhere else, not driven there */
  freshContacts(): void {
    mod().rs_fresh_contacts();
  }
  getBall(out: Float64Array | Float32Array, o = 0): void {
    mod().rs_get_ball(buf);
    const h = heap();
    for (let k = 0; k < BS; k++) out[o + k] = h[k];
  }
  setBall(src: ArrayLike<number>, o = 0): void {
    const h = heap();
    for (let k = 0; k < BS; k++) h[k] = src[o + k];
    mod().rs_set_ball(buf);
  }
  /** the ball's way if nobody touches it, worked out by the physics itself: st is a ball's state, every how
   * many ticks to note where it is (x, y, z in our frame into out), for up to n ticks. goal: it ended in one */
  ahead(st: ArrayLike<number>, n: number, every: number, out: Float32Array): { count: number; goal: boolean } {
    const h = heap();
    for (let k = 0; k < BS; k++) h[k] = st[k];
    const c = mod().rs_ahead(buf, n, every);
    const g = heap();
    const count = Math.min(Math.abs(c), Math.floor(out.length / 3));
    for (let k = 0; k < count; k++) {
      out[k * 3] = -g[k * 3];
      out[k * 3 + 1] = g[k * 3 + 1];
      out[k * 3 + 2] = g[k * 3 + 2];
    }
    return { count, goal: c < 0 };
  }
  padCount(): number {
    return mod().rs_pad_count();
  }
  /** a pad's position in our frame and whether it's big */
  padInfo(k: number): { x: number; y: number; big: boolean } {
    mod().rs_pad_info(k, buf);
    const h = heap();
    return { x: -h[0], y: h[1], big: h[3] > 0.5 };
  }
  getPads(out: Float64Array | Float32Array, o = 0): void {
    mod().rs_get_pads(buf);
    const h = heap();
    const n = this.padCount() * 3;
    for (let k = 0; k < n; k++) out[o + k] = h[k];
  }
  setPads(src: ArrayLike<number>, o = 0): void {
    const h = heap();
    const n = this.padCount() * 3;
    for (let k = 0; k < n; k++) h[k] = src[o + k];
    mod().rs_set_pads(buf);
  }
  /** bumps since the last call, as [hitter id, victim id, demo] */
  events(): [number, number, boolean][] {
    const n = mod().rs_events(buf, 300);
    const h = heap();
    const r: [number, number, boolean][] = [];
    for (let k = 0; k + 2 < n; k += 3) r.push([h[k], h[k + 1], h[k + 2] > 0.5]);
    return r;
  }
}

// ---- crossing the mirror (x → −x)
export function vecIn(s: ArrayLike<number>, o: number, out: V3): V3 {
  return out.set(-s[o], s[o + 1], s[o + 2]);
}
export function vecOut(v: V3, s: { [k: number]: number }, o: number): void {
  s[o] = -v.x;
  s[o + 1] = v.y;
  s[o + 2] = v.z;
}
/** spins and torques are axial: in the mirror their y and z change sign */
export function spinIn(s: ArrayLike<number>, o: number, out: V3): V3 {
  return out.set(s[o], -s[o + 1], -s[o + 2]);
}
export function spinOut(v: V3, s: { [k: number]: number }, o: number): void {
  s[o] = v.x;
  s[o + 1] = -v.y;
  s[o + 2] = -v.z;
}
