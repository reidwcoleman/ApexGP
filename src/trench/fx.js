// Particles (sparks, fire, smoke, dust), blaster bolts, flashes, scorch marks, camera shake.
import * as THREE from 'three';

const MAX = 4000;

function particleSystem(additive) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX), seed = new Float32Array(MAX * 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 2).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 600 }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0 } },
    vertexShader: `attribute vec4 color; attribute float size; attribute vec2 seed; varying vec4 vC; varying float vFog; varying vec2 vS; varying float vBig;
      uniform float uScale; uniform float uFogDensity;
      void main(){ vC = color; vS = seed; vBig = step(0.25, size); vec4 mv = modelViewMatrix*vec4(position,1.0);
        gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix*mv;
        float d = -mv.z; vFog = 1.0 - exp(-uFogDensity*uFogDensity*d*d); }`,
    fragmentShader: `varying vec4 vC; varying float vFog; varying vec2 vS; varying float vBig; uniform vec3 uFogColor;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = gl_PointCoord*2.0-1.0; float r = dot(p,p); if(r>1.0) discard;
        // billows: rotated, slowly churning value noise per particle (big puffs only; sparks stay round)
        float an = vS.x * 6.283 + vS.y * 1.5;
        vec2 q = mat2(cos(an), -sin(an), sin(an), cos(an)) * p;
        float n = vn(q * 2.2 + vS.x * 17.0 + vS.y * 0.8) * 0.6 + vn(q * 5.0 - vS.x * 9.0 - vS.y * 1.3) * 0.4;
        float a = ${additive ? 'pow(1.0-r, 1.6) * mix(1.0, smoothstep(0.15, 0.75, n + 0.45 * (1.0 - r) - 0.1), vBig)' : 'mix(smoothstep(1.0, 0.2, r), smoothstep(0.0, 0.55, n * (1.15 - r) - vS.y * 0.25 + 0.05) * smoothstep(1.0, 0.6, r), vBig)'} * vC.a;
        vec3 c = ${additive ? 'vC.rgb' : 'mix(vC.rgb, uFogColor, vFog)'};
        gl_FragColor = vec4(c, a${additive ? ' * (1.0-vFog)' : ''}); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = additive ? 10 : 9;
  return { pts, pos, col, size, seed, g, list: [] };
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.add = particleSystem(true);
    this.alpha = particleSystem(false);
    scene.add(this.add.pts, this.alpha.pts);
    this.bolts = [];
    this.boltGeo = new THREE.CapsuleGeometry(0.045, 1.1, 4, 8).rotateX(Math.PI / 2);
    this.boltMat = {
      enemy: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.25), toneMapped: false }),
      player: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 4.5, 3.6), toneMapped: false }),
      heavy: new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 1.2, 0.3), toneMapped: false }),
      ally: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 2.0, 7), toneMapped: false }),
    };
    this.lights = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 9, 2);
      l.userData.t = 0;
      scene.add(l);
      this.lights.push(l);
    }
    this.shake = 0;
    this.decals = [];
    this.scorchTex = scorchTexture();
  }
  setFog(fog) {
    for (const s of [this.add, this.alpha]) {
      s.pts.material.uniforms.uFogColor.value.copy(fog.color);
      s.pts.material.uniforms.uFogDensity.value = fog.density;
    }
  }
  setScale(h) { this.add.pts.material.uniforms.uScale.value = h * 0.6; this.alpha.pts.material.uniforms.uScale.value = h * 0.6; }

  spawn(add, p, v, life, size, color, opts = {}) {
    const S = add ? this.add : this.alpha;
    if (S.list.length >= MAX) S.list.shift();
    S.list.push({ p: p.clone(), v: v.clone(), life, t: 0, size, size1: opts.size1 ?? size, c: color, a: opts.a ?? 1, drag: opts.drag ?? 0.5, g: opts.g ?? 0, fadeIn: opts.fadeIn ?? 0, seed: Math.random() });
  }
  flash(p, color, intensity = 30, dur = 0.12, dist = 12) {
    let l = this.lights.reduce((a, b) => (a.userData.t < b.userData.t ? a : b));
    l.position.copy(p); l.color.set(color); l.userData.i0 = intensity; l.userData.t = dur; l.userData.d = dur; l.distance = dist;
  }
  sparks(p, n, color = [1, 0.6, 0.25], speed = 6) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random()));
      this.spawn(true, p, v, 0.25 + Math.random() * 0.35, 0.06, [color[0] * 3, color[1] * 3, color[2] * 3], { g: -9, drag: 1 });
    }
  }
  puff(p, n, color = [0.55, 0.45, 0.35], size = 0.6, up = 0.6) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(Math.random() - 0.5, Math.random() * up, Math.random() - 0.5).multiplyScalar(2);
      this.spawn(false, p, v, 0.8 + Math.random() * 0.8, size, color, { size1: size * 2.6, a: 0.5, drag: 1.5 });
    }
  }
  impact(p, n, enemyBolt) {
    this.sparks(p, 10, enemyBolt ? [1, 0.3, 0.15] : [0.4, 1, 0.9], 5);
    this.puff(p, 3, [0.5, 0.42, 0.34], 0.35);
    this.flash(p, enemyBolt ? 0xff5522 : 0x66ffe0, 12, 0.1, 6);
    if (n && n.y > 0.5) this.scorch(p, n, 0.5);
  }
  explosion(p, scale = 1) {
    const v = new THREE.Vector3();
    // white-hot core, then rolling orange fire that cools to red
    for (let i = 0; i < 6; i++) this.spawn(true, p, v.set(0, 0, 0), 0.12 + Math.random() * 0.08, 1.4 * scale, [3, 2.2, 1.2], { size1: 2.6 * scale, drag: 4 });
    for (let i = 0; i < 26 * scale; i++) {
      v.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar((2.5 + Math.random() * 6) * scale);
      const hot = Math.random();
      this.spawn(true, p, v, 0.45 + Math.random() * 0.55, 1.0 * scale, [1.6 + hot, 0.45 + hot * 0.6, 0.08], { size1: 2.2 * scale, drag: 3.2, g: 1.5 });
    }
    for (let i = 0; i < 26 * scale; i++) {
      v.set(Math.random() - 0.5, 0.3 + Math.random(), Math.random() - 0.5).multiplyScalar(4 * scale);
      const g = 0.06 + Math.random() * 0.08;
      this.spawn(false, p.clone().add(v.clone().multiplyScalar(0.08)), v, 2.8 + Math.random() * 2.5, 1.4 * scale, [g, g * 0.9, g * 0.82], { size1: 5.5 * scale, a: 0.85, drag: 1.6, g: 0.8, fadeIn: 0.15 });
    }
    this.sparks(p, 30 * scale, [1, 0.6, 0.2], 14 * scale);
    this.flash(p, 0xffa040, 220 * scale, 0.35, 30 * scale);
    this.shake = Math.max(this.shake, 0.6 * scale);
    this.scorch(p.clone().setY(p.y), new THREE.Vector3(0, 1, 0), 2.6 * scale);
  }
  scorch(p, n, s) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: this.scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0.85 }));
    m.position.copy(p).addScaledVector(n, 0.03);
    m.lookAt(p.clone().add(n));
    m.rotateZ(Math.random() * 6.28);
    this.scene.add(m);
    this.decals.push(m);
    if (this.decals.length > 60) { const d = this.decals.shift(); this.scene.remove(d); d.geometry.dispose(); d.material.dispose(); }
  }
  bolt(from, dir, speed, kind) {
    const m = new THREE.Mesh(this.boltGeo, this.boltMat[kind] ?? this.boltMat.enemy);
    if (kind === 'heavy') m.scale.set(2.4, 2.4, 1.6);
    m.position.copy(from);
    m.lookAt(from.clone().add(dir));
    this.scene.add(m);
    return m;
  }
  removeBolt(m) { this.scene.remove(m); }

  update(dt, camera) {
    for (const S of [this.add, this.alpha]) {
      let n = 0;
      const L = S.list;
      for (let i = L.length - 1; i >= 0; i--) {
        const q = L[i];
        q.t += dt;
        if (q.t >= q.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
        q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
        q.v.y += q.g * dt;
        q.p.addScaledVector(q.v, dt);
      }
      for (const q of L) {
        const k = q.t / q.life;
        S.pos[n * 3] = q.p.x; S.pos[n * 3 + 1] = q.p.y; S.pos[n * 3 + 2] = q.p.z;
        const fade = (1 - k) * (q.fadeIn ? Math.min(1, q.t / q.fadeIn) : 1);
        S.col[n * 4] = q.c[0]; S.col[n * 4 + 1] = q.c[1]; S.col[n * 4 + 2] = q.c[2]; S.col[n * 4 + 3] = q.a * fade;
        S.size[n] = q.size + (q.size1 - q.size) * k;
        S.seed[n * 2] = q.seed; S.seed[n * 2 + 1] = k;
        n++;
      }
      S.g.setDrawRange(0, n);
      S.g.attributes.position.needsUpdate = S.g.attributes.color.needsUpdate = S.g.attributes.size.needsUpdate = S.g.attributes.seed.needsUpdate = true;
    }
    for (const l of this.lights) {
      if (l.userData.t > 0) { l.userData.t -= dt; l.intensity = l.userData.i0 * Math.max(0, l.userData.t / l.userData.d); }
      else l.intensity = 0;
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }
}

function scorchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(10,6,4,0.95)');
  g.addColorStop(0.5, 'rgba(20,12,8,0.6)');
  g.addColorStop(1, 'rgba(20,12,8,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.3})`;
    const a = Math.random() * 6.28, r = Math.random() * 50;
    x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2 + Math.random() * 8, 0, 6.28); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
