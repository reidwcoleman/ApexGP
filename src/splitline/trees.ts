import * as THREE from 'three';
import type { TreeSlot } from './road';

/**
 * The tree lines: ApexGP's baked scans (public/trees: 12 species x 8 view angles, albedo + coverage and
 * normal + crown AO) drawn as camera-facing impostor cards, one instanced draw for every tree on the map.
 */
const PROTOS = [
  { W: 26.677, Hc: 21.197 }, { W: 33.184, Hc: 17.16 }, { W: 18.85, Hc: 18.169 }, { W: 9.5, Hc: 11.2 }, { W: 11, Hc: 26.5 },
  { W: 12.5, Hc: 24.4 }, { W: 11, Hc: 28.4 }, { W: 11.6, Hc: 25.4 }, { W: 10.6, Hc: 22.4 }, { W: 3.4, Hc: 3.5 }, { W: 2.9, Hc: 3 }, { W: 2.6, Hc: 2.6 },
];
const FRAMES = 8, ROWS = 12;

export class Trees {
  mesh: THREE.InstancedMesh;
  uniforms: { [k: string]: THREE.IUniform };
  private aRow: THREE.InstancedBufferAttribute;
  private count = 0;
  constructor(private max: number, colorTex: THREE.Texture, normalTex: THREE.Texture) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    this.aRow = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // row, W, Hc, rot
    g.setAttribute('aRow', this.aRow);
    this.uniforms = {
      uC: { value: colorTex }, uN: { value: normalTex },
      uSun: { value: new THREE.Vector3(0.3, 0.6, -0.7).normalize() },
      uSunCol: { value: new THREE.Color(0.6, 0.6, 0.62) },
      uAmb: { value: new THREE.Color(0.35, 0.37, 0.4) },
      uTint: { value: new THREE.Color(0.85, 0.88, 0.8) },
      fogColor: { value: new THREE.Color() }, fogDensity: { value: 0.0007 }, fogNear: { value: 1 }, fogFar: { value: 2000 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      fog: true,
      vertexShader: /* glsl */ `
        attribute vec4 aRow;
        varying vec2 vUv; varying float vFog; varying vec3 vRight; varying float vDepth;
        #include <fog_pars_vertex>
        void main() {
          vec3 base = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float sc = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          vec3 toCam = cameraPosition - base; toCam.y = 0.0;
          float dist = length(toCam);
          vec3 dir = toCam / max(dist, 1e-3);
          vec3 right = vec3(dir.z, 0.0, -dir.x);
          vRight = right;
          // pick the frame from the view angle around the tree (its own rotation spins the atlas)
          float ang = atan(dir.x, dir.z) + aRow.w;
          float fr = mod(floor(ang / 6.2831853 * ${FRAMES}.0 + 0.5), ${FRAMES}.0);
          vec3 p = base + right * position.x * aRow.y * sc + vec3(0.0, position.y * aRow.z * sc, 0.0);
          vUv = vec2((fr + uv.x) / ${FRAMES}.0, 1.0 - (aRow.x + 1.0 - uv.y) / ${ROWS}.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vec4 mvPosition = mv;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uC; uniform sampler2D uN; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uTint;
        varying vec2 vUv; varying vec3 vRight;
        #include <fog_pars_fragment>
        void main() {
          vec4 c = texture2D(uC, vUv);
          if (c.a < 0.5) discard;
          vec4 nn = texture2D(uN, vUv);
          vec3 n = normalize(vec3(nn.x * 2.0 - 1.0, nn.y * 2.0 - 1.0, 0.6));
          vec3 fwd = cross(vRight, vec3(0.0, 1.0, 0.0));
          vec3 wn = normalize(vRight * n.x + vec3(0.0, 1.0, 0.0) * n.y - fwd * n.z);
          float ao = nn.a;
          float diff = max(dot(wn, uSun), 0.0);
          vec3 col = pow(c.rgb, vec3(2.2)) * uTint * (uAmb * (0.45 + 0.55 * ao) + uSunCol * diff * ao);
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  private m = new THREE.Matrix4();
  /** rebuild from every live chunk's trees (cheap: a few thousand matrices when a chunk comes or goes) */
  set(slots: TreeSlot[]) {
    const n = Math.min(slots.length, this.max);
    const a = this.aRow.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const t = slots[i];
      this.m.makeScale(t.scale, t.scale, t.scale).setPosition(t.x, t.y, t.z);
      this.mesh.setMatrixAt(i, this.m);
      const p = PROTOS[t.row];
      a[i * 4] = t.row; a[i * 4 + 1] = p.W; a[i * 4 + 2] = p.Hc; a[i * 4 + 3] = t.rot;
    }
    this.mesh.count = n;
    this.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aRow.needsUpdate = true;
  }
}
