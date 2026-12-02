import * as THREE from 'three';
import type { CityMap } from './map';
import type { CollisionWorld } from '../physics/collide';
import { shared } from '../render/kitMaterial';

/**
 * Real grass near the camera: clumps of blades (three crossed cards with a painted blade
 * texture) scattered on the lawns and the beach park within ~38 m, at fixed hashed spots so
 * they never swim, swaying in the wind and shrinking away at the edge of the ring.
 */

const R = 30;
const CELL = 0.42;
const MAX = 18000;

function bladeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 110; i++) {
    const x = 10 + r() * 236;
    const h = 120 + r() * 130;
    const w = 3 + r() * 4;
    const lean = (r() - 0.5) * 60;
    const shade = 0.55 + r() * 0.45;
    const dry = r() < 0.18;
    const col = dry ? [190, 176, 112] : [104 + r() * 40, 150 + r() * 40, 62 + r() * 25];
    const grad = g.createLinearGradient(0, 256, 0, 256 - h);
    // the base matches the lawn under it, the tips catch the light
    grad.addColorStop(0, `rgb(${col[0] * 0.78 * shade},${col[1] * 0.78 * shade},${col[2] * 0.7 * shade})`);
    grad.addColorStop(1, `rgb(${Math.min(255, col[0] * 1.1 * shade)},${Math.min(255, col[1] * 1.05 * shade)},${col[2] * 0.9 * shade})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x - w, 256);
    g.quadraticCurveTo(x + lean * 0.3, 256 - h * 0.6, x + lean, 256 - h);
    g.quadraticCurveTo(x + lean * 0.3 + w * 0.3, 256 - h * 0.6, x + w, 256);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

function clumpGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [], idx: number[] = [];
  const W = 0.6, H = 0.2;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const dx = Math.cos(a) * W / 2, dz = Math.sin(a) * W / 2;
    const b = pos.length / 3;
    pos.push(-dx, 0, -dz, dx, 0, dz, dx, H, dz, -dx, H, -dz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    // grass lit like the ground it grows from
    for (let i = 0; i < 4; i++) nrm.push(0, 1, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

export class Grass {
  readonly mesh: THREE.InstancedMesh;
  private lastX = Infinity;
  private lastZ = Infinity;

  constructor(private map: CityMap, private collide: CollisionWorld) {
    const mat = new THREE.MeshStandardMaterial({ map: bladeTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shared.uTime;
      sh.uniforms.uWind = shared.uWind;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
{
  vec3 ip = instanceMatrix[3].xyz;
  float sway = sin(uTime * 1.7 + ip.x * 0.31 + ip.z * 0.23) * 0.6 + sin(uTime * 3.1 + ip.x * 0.9) * 0.25;
  float k = uv.y * uv.y * (0.06 + uWind * 0.12);
  transformed.x += sway * k;
  transformed.z += sway * k * 0.6;
}`,
        );
      // both faces of a card take the ground's up normal (no back-face flip)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    mat.customProgramCacheKey = () => 'grass';
    this.mesh = new THREE.InstancedMesh(clumpGeometry(), mat, MAX);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  }

  private grassy(x: number, z: number): boolean {
    const m = this.map;
    let land = false;
    // the park, sand and docks lie on top of the land rects: they decide first
    for (const q of m.rects) {
      if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue;
      if (q.kind === 'park') return !(x > q.x0 + 9.5 && x < q.x0 + 16.5);
      if (q.kind === 'green') return Math.abs(x - (q.x0 + q.x1) / 2) > 2.4 && Math.abs(z - (q.z0 + q.z1) / 2) > 2.4;
      if (q.kind === 'sand' || q.kind === 'dock' || q.kind === 'plaza' || q.kind === 'lot' || q.kind === 'apron' || q.kind === 'pond') return false;
      if (q.kind === 'swamp' || q.kind === 'land') land = true;
    }
    if (!land) return false;
    const zone = m.zoneAt(x, z);
    return zone !== 'downtown' && zone !== 'port' && zone !== 'deco' && zone !== 'airport';
  }

  /** off the roads, sidewalks and buildings */
  private clear(x: number, z: number): boolean {
    for (const rd of this.map.roads) {
      const v = rd.x0 === rd.x1;
      const hw = rd.width / 2 + rd.walk + 0.3;
      if (v ? Math.abs(x - rd.x0) <= hw && z >= rd.z0 - hw && z <= rd.z1 + hw : Math.abs(z - rd.z0) <= hw && x >= rd.x0 - hw && x <= rd.x1 + hw) return false;
    }
    return !this.collide.pushCircle(x, z, 0.3, 0.2);
  }

  update(cam: THREE.Vector3) {
    if (Math.hypot(cam.x - this.lastX, cam.z - this.lastZ) < 5 && this.mesh.count > 0) return;
    if (cam.y > 60) {
      this.mesh.count = 0;
      return;
    }
    this.lastX = cam.x;
    this.lastZ = cam.z;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const col = this.mesh.instanceColor!;
    let n = 0;
    const i0 = Math.floor((cam.x - R) / CELL), i1 = Math.ceil((cam.x + R) / CELL);
    const j0 = Math.floor((cam.z - R) / CELL), j1 = Math.ceil((cam.z + R) / CELL);
    for (let i = i0; i <= i1 && n < MAX; i++)
      for (let j = j0; j <= j1 && n < MAX; j++) {
        // a fixed hash per cell: the same clump at the same spot every time
        let h = (i * 73856093) ^ (j * 19349663);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const h1 = ((h >>> 0) % 1000) / 1000, h2 = ((h >>> 10) % 1000) / 1000, h3 = ((h >>> 20) % 1000) / 1000;
        const x = (i + h1) * CELL, z = (j + h2) * CELL;
        const d = Math.hypot(x - cam.x, z - cam.z);
        if (d > R) continue;
        if (!this.grassy(x, z) || !this.clear(x, z)) continue;
        const k = (0.7 + h3 * 0.6) * (1 - THREE.MathUtils.smoothstep(d, R * 0.7, R));
        if (k < 0.05) continue;
        p.set(x, 0, z);
        q.setFromAxisAngle(up, h3 * 6.283);
        sc.set(k, k * (0.8 + h1 * 0.5), k);
        m4.compose(p, q, sc);
        this.mesh.setMatrixAt(n, m4);
        const tone = 0.85 + h2 * 0.3;
        col.setXYZ(n, tone, tone * (0.97 + h1 * 0.06), tone * 0.9);
        n++;
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    col.needsUpdate = true;
  }
}
