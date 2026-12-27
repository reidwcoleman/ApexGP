import * as THREE from 'three/webgpu';
import { max, smoothstep, uniform } from 'three/tsl';
/** Shared by every material. Set by the engine once a frame from ctx.env; only read them */
export const U = {
  time: uniform(0), dt: uniform(0.016), night: uniform(0), wet: uniform(0), rain: uniform(0), cloud: uniform(0), /** see Env in ctx.ts: thunderstorm, fog, gust of this moment, lightning in this frame */ storm: uniform(0), fog: uniform(0), gust: uniform(0), flash: uniform(0),
  sunDir: uniform(new THREE.Vector3(0.4, 0.6, 0.3)), sunColor: uniform(new THREE.Color(1, 1, 1)), skyColor: uniform(new THREE.Color(0.5, 0.7, 1)),
  /** wind in m/s, x and z */ wind: uniform(new THREE.Vector2(2.4, -1.1)), eye: uniform(new THREE.Vector3()),
  /** scene light for one lux at this hour (about 4e-5 at noon, 0.055 at night): see docs/biscayne/ENGINE.md. A screen of 300 candela per square metre gives 300 * unit; helper `nits()` in gfx/surface.ts */ unit: uniform(0.00005),
};
/** how much daylight falls into a room, 0..1: next to none under a black sky (a fixed number burnt out as soon as the eye opened for the storm) */
export const INDOORS = U.night.oneMinus().mul(smoothstep(.55, 1, U.cloud).mul(-.62).add(1)).mul(U.storm.mul(smoothstep(.6, .95, U.cloud)).mul(-.45).add(1)) as any;
/** when lamps and windows are switched on, 0..1: by night, and by day under a thundercloud (`U.night` itself also moves the units and the eye: leave that to the hour) */
export const DARK = max(U.night, smoothstep(.35, .8, U.storm).mul(smoothstep(.6, .95, U.cloud)).mul(.85)) as any;
