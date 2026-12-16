import { SKIN_LIGHT } from '../render/skin';
import * as THREE from 'three';
import type { Person } from '../../people/Humans';

/**
 * Wounds on a person's own skin and clothes: up to eight places (kept in the body's rest pose, so they move with it)
 * where the cloth is soaked through, spreading for a few seconds, dark and wet. And the parts that come off, cut out of
 * the person's own mesh: the head in their face, the arm in their sleeve.
 */
const N = 8;
const GLSL = /* glsl */ `
  {
    float bl = 0.0, core = 0.0;
    for (int i = 0; i < ${N}; i++) {
      if (uWound[i].w <= 0.0) continue;
      vec3 d = vRest - uWound[i].xyz;
      // it runs downhill
      d.y = d.y < 0.0 ? d.y * 0.62 : d.y * 1.25;
      float n = apNoise(vRest * 38.0) * 0.5 + apNoise(vRest * 110.0) * 0.28;
      float q = length(d) / uWound[i].w + (n - 0.39) * 0.9;
      bl = max(bl, 1.0 - smoothstep(0.72, 1.0, q));
      core = max(core, 1.0 - smoothstep(0.1, 0.3, q));
    }
    float fine = smoothstep(0.0, 0.03, apNoise(vRest * 74.0) * 0.6 + apNoise(vRest * 17.0) * 0.4 - (0.86 - uSplash * 0.24)) * step(0.01, uSplash);
    bl = max(bl, fine * 0.9);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.12, 0.004, 0.005), vec3(0.028, 0.001, 0.0015), core), bl * 0.94);
    gRough = mix(gRough, 0.2, bl);
    gSheen *= 1.0 - bl;
  }
  if (uIce > 0.0) {
    float fr = apNoise(vRest * 26.0) * 0.6 + apNoise(vRest * 90.0) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.07, 0.27, 0.46), vec3(0.6, 0.83, 0.96), fr * fr), uIce * (0.62 + fr * 0.3));
    gRough = mix(gRough, 0.12, uIce);
  }
  if (uChar > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.015, 0.014) * (0.6 + apNoise(vRest * 50.0)), uChar * 0.95);
`;

export class Wounds {
  private u = { uWound: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 0)) }, uSplash: { value: 0 }, uIce: { value: 0 }, uChar: { value: 0 } };
  private grow: number[] = [];
  private n = 0;
  readonly material: THREE.Material;

  constructor(private p: Person) {
    const mat = (this.material = p.body.material as THREE.MeshPhysicalMaterial);
    const base = mat.onBeforeCompile;
    mat.userData.wounds = this.u; // (for the light renderer's stand-in)
    mat.onBeforeCompile = (sh, r) => {
      base.call(mat, sh, r);
      Object.assign(sh.uniforms, this.u);
      const mark = 'gSkin = ( 1.0 - cloth ) * clamp( rbSkinLike( a.rgb, uSkinRef ), 0.0, 1.0 );\n}';
      sh.fragmentShader = sh.fragmentShader
        .replace('uniform sampler2D uHeadMap;', `uniform vec4 uWound[${N}]; uniform float uSplash; uniform float uIce; uniform float uChar; uniform sampler2D uHeadMap;`)
        .replace(mark, mark + GLSL)
        .replace('#include <lights_fragment_end>', SKIN_LIGHT('gSkin'));
    };
    mat.customProgramCacheKey = () => 'sw-person-wounds-2';
  }

  /** a wound at a world point, r metres across once it has soaked through */
  add(at: THREE.Vector3, r: number) {
    const sk = this.p.skeleton;
    let best = -1, bd = Infinity;
    const v = new THREE.Vector3();
    for (let i = 0; i < sk.bones.length; i++) {
      const name = sk.bones[i].name;
      if (!/Spine|Head|Neck|Arm|Fore|Thigh|Calf|Pelvis/.test(name)) continue;
      const d = v.setFromMatrixPosition(sk.bones[i].matrixWorld).distanceToSquared(at);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best < 0) return;
    const m = new THREE.Matrix4().multiplyMatrices(sk.bones[best].matrixWorld, sk.boneInverses[best]).invert();
    v.copy(at).applyMatrix4(m);
    const k = this.n++ % N;
    this.u.uWound.value[k].set(v.x, v.y, v.z, r * 0.35);
    this.grow[k] = r;
  }

  /** spattered (by somebody else, or all over): 0..1 */
  splash(k: number) {
    this.u.uSplash.value = Math.min(1, Math.max(this.u.uSplash.value, k));
  }
  ice(k: number) {
    this.u.uIce.value = k;
  }
  char(k: number) {
    this.u.uChar.value = k;
  }

  update(dt: number) {
    for (let k = 0; k < this.grow.length; k++) {
      const w = this.u.uWound.value[k];
      if (this.grow[k] && w.w > 0 && w.w < this.grow[k]) w.w = Math.min(this.grow[k], w.w + this.grow[k] * 0.16 * dt);
    }
  }

  clear() {
    for (const w of this.u.uWound.value) w.set(0, 0, 0, 0);
    this.grow.length = 0;
    this.n = 0;
    this.u.uSplash.value = this.u.uIce.value = this.u.uChar.value = 0;
  }
}

const cut = new Map<string, THREE.BufferGeometry | null>();
/** the part of a person's mesh that hangs from a bone (rest pose, where it stood: hang it at minus the joint's rest position) */
export function partOf(p: Person, bone: string, hair = false): THREE.BufferGeometry | null {
  const key = `${p.asset.key}|${bone}|${hair}`;
  const had = cut.get(key);
  if (had !== undefined) return had;
  const src = hair ? p.asset.hair : p.asset.geometry;
  const root = p.asset.lm.joint[bone];
  let out: THREE.BufferGeometry | null = null;
  if (src && root !== undefined) {
    const inSet = p.asset.body.parents.map(() => false);
    p.asset.body.parents.forEach((q, i) => (inSet[i] = i === root || (q >= 0 && inSet[q])));
    const si = src.getAttribute('skinIndex'), sw = src.getAttribute('skinWeight'), n = si.count;
    const on = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (inSet[si.getComponent(i, c)]) w += sw.getComponent(i, c);
      on[i] = w > 0.5 ? 1 : 0;
    }
    const idx = src.getIndex();
    const tris = idx ? idx.count / 3 : n / 3;
    const at = (k: number) => (idx ? idx.getX(k) : k);
    const remap = new Map<number, number>(), order: number[] = [], index: number[] = [];
    for (let t = 0; t < tris; t++) {
      const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2);
      if (on[a] + on[b] + on[c] < 2) continue;
      for (const v of [a, b, c]) {
        let m = remap.get(v);
        if (m === undefined) {
          m = order.length;
          order.push(v);
          remap.set(v, m);
        }
        index.push(m);
      }
    }
    if (index.length) {
      out = new THREE.BufferGeometry();
      for (const name of Object.keys(src.attributes)) {
        if (name === 'skinIndex' || name === 'skinWeight') continue;
        const A = src.getAttribute(name), s = A.itemSize;
        const arr = new Float32Array(order.length * s);
        order.forEach((v, i) => {
          for (let c = 0; c < s; c++) arr[i * s + c] = A.getComponent(v, c);
        });
        out.setAttribute(name, new THREE.BufferAttribute(arr, s));
      }
      out.setIndex(index);
      out.computeBoundingSphere();
    }
  }
  cut.set(key, out);
  return out;
}
