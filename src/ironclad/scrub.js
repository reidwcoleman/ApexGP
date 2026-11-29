// Ground cover: dry desert scrub, grass tufts and pebbles, instanced and swaying in the wind.
import * as THREE from 'three';

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

// a dry bush: many thin forked twigs from one root, a few clumps of dead leaves
function bushGeo(seed) {
  const r = rng(seed), pos = [], col = [];
  const tri = (a, b, c, ca, cb) => { pos.push(...a, ...b, ...c); col.push(...ca, ...ca, ...cb); };
  const twig = (o, d, len, w, depth) => {
    const e = o.clone().addScaledVector(d, len);
    const side = new THREE.Vector3(d.z, 0, -d.x).normalize().multiplyScalar(w);
    const dark = [0.16, 0.11, 0.07], lite = [0.34, 0.26, 0.17];
    tri(o.clone().add(side).toArray(), o.clone().sub(side).toArray(), e.toArray(), dark, lite);
    tri(o.clone().add(new THREE.Vector3(0, 0, w)).toArray(), o.clone().sub(new THREE.Vector3(0, 0, w)).toArray(), e.toArray(), dark, lite);
    if (depth > 0) for (let k = 0; k < 2; k++) {
      const nd = d.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, (r() - 0.2) * 0.5, (r() - 0.5) * 1.2)).normalize();
      twig(o.clone().lerp(e, 0.55 + r() * 0.35), nd, len * (0.5 + r() * 0.2), w * 0.6, depth - 1);
    }
    if (depth === 0 && r() < 0.6) {
      // dead leaf clump
      const c = e.clone(), s = 0.07 + r() * 0.06, lc = [0.42 + r() * 0.1, 0.36 + r() * 0.08, 0.2];
      for (let k = 0; k < 3; k++) {
        const a = r() * 6.28;
        tri(c.toArray(), c.clone().add(new THREE.Vector3(Math.cos(a) * s, s * 0.6, Math.sin(a) * s)).toArray(), c.clone().add(new THREE.Vector3(Math.cos(a + 1.2) * s, -s * 0.3, Math.sin(a + 1.2) * s)).toArray(), lc, lc);
      }
    }
  };
  const n = 6 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + r() * 0.6;
    const d = new THREE.Vector3(Math.cos(a) * (0.5 + r() * 0.5), 0.8 + r() * 0.5, Math.sin(a) * (0.5 + r() * 0.5)).normalize();
    twig(new THREE.Vector3((r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.08), d, 0.35 + r() * 0.3, 0.018, 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// a tuft of dry grass: curved blades, pale tips
function tuftGeo(seed) {
  const r = rng(seed), pos = [], col = [];
  const n = 14 + Math.floor(r() * 10);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, lean = 0.15 + r() * 0.45, h = 0.22 + r() * 0.3, w = 0.012 + r() * 0.01;
    const base = new THREE.Vector3(Math.cos(a) * r() * 0.12, 0, Math.sin(a) * r() * 0.12);
    const dir = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(w);
    const mid = base.clone().addScaledVector(dir, h * 0.55), tip = base.clone().addScaledVector(dir, h).add(new THREE.Vector3(Math.cos(a) * h * lean * 0.6, -h * lean * 0.3, Math.sin(a) * h * lean * 0.6));
    const cb = [0.3, 0.25, 0.13], cm = [0.52, 0.45, 0.27], ct = [0.74, 0.66, 0.46];
    pos.push(...base.clone().add(side).toArray(), ...base.clone().sub(side).toArray(), ...mid.clone().add(side.clone().multiplyScalar(0.7)).toArray());
    col.push(...cb, ...cb, ...cm);
    pos.push(...base.clone().sub(side).toArray(), ...mid.clone().sub(side.clone().multiplyScalar(0.7)).toArray(), ...mid.clone().add(side.clone().multiplyScalar(0.7)).toArray());
    col.push(...cb, ...cm, ...cm);
    pos.push(...mid.clone().add(side.clone().multiplyScalar(0.7)).toArray(), ...mid.clone().sub(side.clone().multiplyScalar(0.7)).toArray(), ...tip.toArray());
    col.push(...cm, ...cm, ...ct);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function pebbleGeo(seed) {
  const r = rng(seed);
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + r() * 0.4;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.55, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

// wind: sway by height above the root, phase from the instance position
function windy(mat, amp) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = mat.userData.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float ph = ip.x * 0.37 + ip.z * 0.21;
      float gust = 0.6 + 0.4 * sin(uTime * 0.7 + ip.x * 0.05);
      float h = max(position.y, 0.0);
      transformed.x += sin(uTime * 2.3 + ph) * h * h * ${amp.toFixed(3)} * gust;
      transformed.z += cos(uTime * 1.9 + ph * 1.3) * h * h * ${(amp * 0.6).toFixed(3)} * gust;`);
  };
  mat.userData.time = { value: 0 };
  return mat;
}

export class Scrub {
  constructor(scene, T, bounds, palette = {}, avoid = []) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.mats = [];
    const r = rng(91);
    const tint = new THREE.Color(palette.sand ?? 0xc8a070);
    const lists = { bush: [[], [], []], tuft: [[], [], []], peb: [[], []] };
    const blocked = (x, z) => avoid.some(([ax, az, ar]) => (x - ax) ** 2 + (z - az) ** 2 < ar * ar);
    for (let i = 0; i < 60000; i++) {
      const x = bounds.x0 + r() * (bounds.x1 - bounds.x0), z = bounds.z0 + r() * (bounds.z1 - bounds.z0);
      const d = T.open(x, z);
      if (d > -0.6) continue;
      if (blocked(x, z)) continue;
      const edge = Math.max(0, 1 - (-d) / 14); // denser near the canyon walls
      const v = r();
      if (v < 0.035 + edge * 0.05) lists.bush[Math.floor(r() * 3)].push([x, z, 0.6 + r() * 0.9 + edge * 0.5]);
      else if (v < 0.11 + edge * 0.1) lists.tuft[Math.floor(r() * 3)].push([x, z, 0.7 + r() * 0.8]);
      else if (v < 0.3) lists.peb[Math.floor(r() * 2)].push([x, z, 0.04 + r() * r() * 0.22]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const place = (geo, mat, list, shadow, tilt) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, k], i) => {
        e.set((r() - 0.5) * tilt, r() * 6.28, (r() - 0.5) * tilt);
        q.setFromEuler(e); s.setScalar(k); p.set(x, T.height(x, z) - 0.02 * k, z);
        im.setMatrixAt(i, m4.compose(p, q, s));
      });
      im.castShadow = shadow; im.receiveShadow = true;
      im.frustumCulled = false;
      this.group.add(im);
    };
    const bushMat = windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 0.05);
    const tuftMat = windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 0.35);
    const pebMat = new THREE.MeshStandardMaterial({ color: tint.clone().multiplyScalar(0.62).lerp(new THREE.Color(0.35, 0.3, 0.27), 0.4), roughness: 0.92 });
    this.mats.push(bushMat, tuftMat);
    lists.bush.forEach((l, k) => place(bushGeo(11 + k * 17), bushMat, l, true, 0.25));
    lists.tuft.forEach((l, k) => place(tuftGeo(7 + k * 13), tuftMat, l, false, 0.2));
    lists.peb.forEach((l, k) => place(pebbleGeo(3 + k * 5), pebMat, l, false, 0.6));
  }
  update(t) { for (const m of this.mats) m.userData.time.value = t; }
  dispose() { this.group.traverse((o) => o.geometry?.dispose()); this.group.parent?.remove(this.group); }
}
