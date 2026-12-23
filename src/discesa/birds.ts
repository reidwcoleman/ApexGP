/** Pigeons: they pick about on the open squares and go up all at once when a bike comes at them. */
import * as THREE from 'three';
import { U, SKYFN } from './city';
import { Track, type Ground } from './track';
interface Bird { x: number; y: number; z: number; yaw: number; s: number; t: number; vx: number; vy: number; vz: number; ph: number; hx: number; hy: number; hz: number; walk: number }
const FLOCK: [number, number, number, number][] = [[70, 4, 5.5, 14], [545, 3, 3.5, 8], [636, 3, 3.5, 9], [806, 4, 4, 9], [1008, 9, 5, 26], [1034, 7, 5, 20]];      // along, spread along, spread across, how many
export class Birds {
  mesh: THREE.InstancedMesh; b: Bird[] = []; a: THREE.InstancedBufferAttribute; m = new THREE.Matrix4(); q = new THREE.Quaternion(); e = new THREE.Euler(); p = new THREE.Vector3(); o = new THREE.Vector3(1, 1, 1);
  constructor(tr: Track, low: boolean) {
    const P: number[] = [], N: number[] = [], C: number[] = [], K: number[] = [], I: number[] = [];
    const blob = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: number[], k = 0, tip = 0) => { const g = new THREE.SphereGeometry(1, 10, 7), n = P.length / 3, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = z > 0 ? 1 - tip * z : 1; P.push(cx + x * rx * f, cy + y * ry * f, cz + z * rz); const l = Math.hypot(x / rx, y / ry, z / rz); N.push(x / rx / l, y / ry / l, z / rz / l); C.push(...c); K.push(k); } for (const i of g.index!.array) I.push(n + i); };
    blob(0, .10, .02, .052, .056, .115, [.20, .215, .24], 0, .55); blob(0, .165, -.085, .026, .05, .03, [.075, .12, .105]); blob(0, .205, -.105, .023, .024, .03, [.11, .125, .15]); blob(0, .20, -.142, .006, .006, .016, [.05, .045, .045]); blob(0, .088, .165, .034, .008, .062, [.09, .095, .105]); for (const s of [-1, 1]) blob(s * .018, .03, .01, .005, .03, .005, [.34, .09, .075]);
    for (const s of [-1, 1]) { const n = P.length / 3, v = [[.03, -.055], [.03, .075], [.17, -.075], [.17, .07], [.31, -.01], [.30, .055]]; v.forEach(([x, z], i) => { P.push(s * x, .125, z); N.push(0, 1, 0); C.push(...(i < 2 ? [.25, .27, .30] : i < 4 ? [.17, .18, .205] : [.055, .06, .07])); K.push(s); }); for (const f of [[0, 2, 1], [1, 2, 3], [2, 4, 3], [3, 4, 5]]) I.push(...f.map((i) => n + i)); }
    let sd = 11; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, gr: Ground = { h: 0, k: 0, deck: false };
    for (const [s, l, w, n] of FLOCK) for (let i = 0; i < (low ? n / 2 : n); i++) { const S = s + (R() - .5) * 2 * l, j = Math.round(S * 2), side = R() < .5 ? 1 : -1, room = Math.min(w, (side > 0 ? tr.c.left[j] : tr.c.right[j]) - .35), d = side * (.3 + R() * Math.max(.2, room - .3)); const a = tr.at(S, d); if (tr.ground(S, d, gr).deck || gr.k === 5) continue; this.b.push({ x: a.x, y: gr.h, z: a.z, hx: a.x, hy: gr.h, hz: a.z, yaw: R() * 6.28, s: S, t: -1, vx: 0, vy: 0, vz: 0, ph: R() * 9, walk: 0 }); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.b.length * 2), 2); g.setAttribute('aF', this.a);
    const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: U, vertexShader: `in vec3 position, aN, aC; in float aK; in vec2 aF; in mat4 instanceMatrix; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP, vN, vC;
void main() { vec3 p = position, n = aN; if (aK != 0.) { float a = aF.x > .5 ? sin(aF.y) * 1.05 + .15 : -1.15; float x = p.x * aK - .03; if (aF.x < .5) { p = vec3(aK * (.047 + x * .05), .125 - x * .12, p.z * .9 + x * .55); n = vec3(aK * .9, .4, 0.); } else { float b = a * (.55 + x * 2.); p = vec3(aK * (.03 + cos(b) * x), .125 + sin(b) * x, p.z); n = vec3(-aK * sin(b), cos(b), 0.); } } else if (aF.x > .5 && p.y < .06 && abs(p.z) < .03) p.y = .06; else if (aF.x < .5 && p.y > .14) { p.y += min(aF.y, 0.) * .11; p.z -= max(aF.y, 0.) * .025 - min(aF.y, 0.) * .04; }
vec4 w = instanceMatrix * vec4(p, 1.); vP = w.xyz; vN = mat3(instanceMatrix) * n; vC = aC; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: `precision highp float; ${SKYFN} uniform vec3 cameraPosition; in vec3 vP, vN, vC; out vec4 oC; void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N; vec3 a = mix(vec3(.26, .24, .21), vec3(.62, .70, .82), N.y * .5 + .5) * .8; oC = vec4(fogged(vC * (a + uSunE * max(dot(N, uSun), 0.) * .8) + vC.g * .25 * pow(1. - max(dot(N, V), 0.), 3.), vP, cameraPosition), 1.); }` });
    this.mesh = new THREE.InstancedMesh(g, mat, this.b.length); this.mesh.frustumCulled = false;
  }
  reset() { for (const b of this.b) { b.t = -1; b.x = b.hx; b.y = b.hy; b.z = b.hz; } }
  /** returns how many went up just now, for their wings to be heard */
  step(dt: number, t: number, x: number, z: number, vx: number, vz: number, s: number): number {
    let up = 0; const near = this.b.some((b) => Math.abs(b.s - s) < 90); this.mesh.visible = near; if (!near) return 0; const v = Math.hypot(vx, vz);
    this.b.forEach((b, i) => {
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz);
      if (b.t < 0 && d < 3.2 + v * .55 + (b.ph % 1) * 1.6) { b.t = 0; up++; const k = 1 / Math.max(d, .5), sd = Math.sign(dx * vz - dz * vx) || 1, n = Math.max(v, 1); b.vx = dx * k * 1.8 - sd * -vz / n * 2.2 + vx * .35; b.vz = dz * k * 1.8 - sd * vx / n * 2.2 + vz * .35; b.vy = 2.6 + (b.ph % 2) * .7; }
      let f = 0, w = 0; if (b.t >= 0) { b.t += dt; b.vy += (2.3 - b.vy) * dt * .8; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 + dt * .35; b.vz *= 1 + dt * .35; b.yaw = Math.atan2(-b.vx, -b.vz); f = 1; w = b.t * 46 + b.ph; if (b.t > 9) b.y = -50; }
      else { const c = (t * .5 + b.ph) % 5; w = c < 2.2 ? Math.sin(t * 9 + b.ph) * .5 - .5 : Math.sin(t * 6 + b.ph); if (c > 3.6) { const st = dt * .18, nx = b.x - Math.sin(b.yaw) * st, nz = b.z - Math.cos(b.yaw) * st; if (Math.hypot(nx - b.hx, nz - b.hz) < .5) { b.x = nx; b.z = nz; } else b.yaw += dt * 3; } }
      this.a.setXY(i, f, w); this.e.set(f ? .35 : 0, b.yaw, f ? Math.sin(b.t * 2 + b.ph) * .2 : 0, 'YXZ'); this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromEuler(this.e), this.o); this.mesh.setMatrixAt(i, this.m);
    }); this.a.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true; return up;
  }
}
