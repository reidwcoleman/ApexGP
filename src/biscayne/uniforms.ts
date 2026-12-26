import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
/** Shared by every material. Set by the engine once a frame from ctx.env; only read them */
export const U = {
  time: uniform(0), dt: uniform(0.016), night: uniform(0), wet: uniform(0), rain: uniform(0), cloud: uniform(0), /** see Env in ctx.ts: thunderstorm, fog, gust of this moment, lightning in this frame */ storm: uniform(0), fog: uniform(0), gust: uniform(0), flash: uniform(0),
  sunDir: uniform(new THREE.Vector3(0.4, 0.6, 0.3)), sunColor: uniform(new THREE.Color(1, 1, 1)), skyColor: uniform(new THREE.Color(0.5, 0.7, 1)),
  /** wind in m/s, x and z */ wind: uniform(new THREE.Vector2(2.4, -1.1)), eye: uniform(new THREE.Vector3()),
  /** scene light for one lux at this hour (about 4e-5 at noon, 0.055 at night): see docs/biscayne/ENGINE.md. A screen of 300 candela per square metre gives 300 * unit; helper `nits()` in gfx/surface.ts */ unit: uniform(0.00005),
};
