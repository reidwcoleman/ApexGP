import * as THREE from 'three';
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { HEATERS, LIFTS, PAD, PANES, POOL, SIGN } from './level.ts';
import { city } from './city.ts';
import { level, loadArena, loadMaps, LOW, setProbes, SKYF, stuff, SUN, SUNC, U, url, type Part } from './look.ts';
import type { Sim } from './sim.ts';

/** what is done to the finished picture: the state of the heart is in here */
class Film extends Effect {
  constructor() {
    super('Film', /* glsl */ `
      uniform float stop, slow, hurt, weak, rush, kill, tick;
      float hh( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + tick ) * 43758.5453 ); }
      void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
        vec2 q = uv - 0.5; float r = dot( q, q ); vec3 c = inputColor.rgb;
        float ab = 0.0012 + r * ( 0.004 + 0.012 * hurt + 0.01 * slow + 0.014 * stop );
        float smear = rush * r * 0.16 + stop * r * 0.05;
        vec3 s = vec3( 0.0 );
        for ( int i = 0; i < 5; i ++ ) { float k = 1.0 - smear * ( float( i ) + hh( uv * 311.0 ) ) / 5.0; vec2 p = q * k + 0.5; s += vec3( texture2D( inputBuffer, p + q * ab ).r, texture2D( inputBuffer, p ).g, texture2D( inputBuffer, p - q * ab ).b ); }
        c = s / 5.0;
        float l = dot( c, vec3( 0.3, 0.59, 0.11 ) );
        c = mix( c, vec3( l ) * vec3( 1.02, 1.0, 1.0 ), stop * 0.94 );
        c = mix( c, mix( vec3( l ), c, 0.55 ) * vec3( 0.86, 1.0, 1.16 ) + vec3( 0.0, 0.01, 0.025 ), slow * 0.8 );
        c = mix( c, ( c - 0.5 ) * 1.12 + 0.5, stop + slow * 0.5 );
        float v = smoothstep( 0.18, 0.62, r );
        c *= 1.0 - v * ( 0.55 + 0.3 * stop );
        c = mix( c, vec3( 0.62, 0.0, 0.03 ), smoothstep( 0.1, 0.55, r ) * clamp( hurt * 0.75 + weak * 0.42, 0.0, 0.85 ) );
        c += vec3( 1.0, 0.25, 0.2 ) * kill * 0.07 * ( 1.0 - r * 2.0 );
        c += ( hh( uv * 913.0 ) - 0.5 ) * 0.009;
        outputColor = vec4( c, inputColor.a );
      }`, { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.CONVOLUTION, uniforms: new Map(['stop', 'slow', 'hurt', 'weak', 'rush', 'kill', 'tick'].map((k) => [k, new THREE.Uniform(0)])) });
  }
  set(k: string, v: number) { this.uniforms.get(k)!.value = v; }
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(82, 1, 0.05, 2600);
  readonly r: THREE.WebGLRenderer;
  readonly sun = new THREE.DirectionalLight(SUNC, 11);
  readonly film = new Film();
  parts!: Map<string, Part>;
  /** 0 low, 1 medium, 2 high */
  tier = 2;
  private composer!: EffectComposer;
  private readonly mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
  private readonly mcam = new THREE.PerspectiveCamera();
  /** what the mirror must not show: itself, and the player's own hands */
  readonly unseen: THREE.Object3D[] = [];
  private readonly glass: { mesh: THREE.InstancedMesh; ids: number[] }[] = [];
  private readonly heat: THREE.InstancedMesh[] = [];
  private readonly doors: THREE.Mesh[][] = [];
  private readonly open = [0, 0];
  private readonly heli = new THREE.Group(); private readonly rotor = new THREE.Group(); private readonly ropes: THREE.Mesh[] = [];
  private water!: THREE.Mesh;
  private eyes = 1;
  ease = 1;
  /** how much of the picture's pixels, on low, till it keeps up */ onPace: (k: number) => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: LOW.on, powerPreference: 'high-performance', stencil: false });
    this.r.shadowMap.enabled = !LOW.on;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.toneMapping = LOW.on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.scene.add(this.sun, this.sun.target);
    this.scene.matrixAutoUpdate = false;
  }

  async load(tick: () => void) {
    const L = new THREE.TextureLoader(), pic = async (f: string) => { const t = await L.loadAsync(url(f)); t.colorSpace = THREE.NoColorSpace; tick(); return t; };
    const [parts, sky, info, lm, probes] = await Promise.all([loadArena().then((p) => { tick(); return p; }), pic('sky.webp'), fetch(url('sky.json')).then((r) => r.json()), pic(LOW.on ? 'light_low.webp' : 'light.webp'), fetch(url('probes.bin')).then((r) => r.arrayBuffer()), loadMaps(LOW.on ? 2 : Math.min(8, this.r.capabilities.getMaxAnisotropy()), tick)]);
    this.parts = parts;
    sky.wrapS = THREE.RepeatWrapping; sky.minFilter = THREE.LinearMipmapLinearFilter; sky.generateMipmaps = true;
    U.sky.value = sky; U.skyK.value = info.k;
    lm.minFilter = THREE.LinearFilter; lm.generateMipmaps = false; U.lmap.value = lm;
    setProbes(probes);
    this.scene.add(city(LOW.on));
    // ---- the place
    for (const [k, p] of parts) {
      if (k.includes('/')) continue;
      const m = new THREE.Mesh(p.geo, stuff(k)), bright = ['glow', 'lamp', 'amber', 'neon', 'neonred', 'aqua', 'tilelight', 'line'].includes(k);
      m.matrixAutoUpdate = false;
      m.castShadow = !bright && k !== 'mosaic'; m.receiveShadow = !bright;
      m.frustumCulled = false;
      if (k === 'slab' || k === 'marble') this.unseen.push(m);
      if (LOW.on && k === 'blade') { const g = p.geo, i = g.index!; g.setDrawRange(0, Math.floor(i.count / 3 / 8) * 3 * 3); }
      this.scene.add(m);
    }
    this.panes();
    this.swim();
    this.things();
    this.halo();
    // ---- the sun
    const s = this.sun;
    if (!LOW.on) {
      s.castShadow = true;
      s.position.copy(SUN).multiplyScalar(90); s.target.position.set(0, 0, 0); s.target.updateMatrixWorld();
      Object.assign(s.shadow.camera, { left: -34, right: 34, top: 15, bottom: -13, near: 20, far: 170 });
      s.shadow.camera.updateProjectionMatrix();
      s.shadow.bias = -0.0005; s.shadow.normalBias = 0.04; s.shadow.radius = 1.2;
      this.composer = new EffectComposer(this.r, { frameBufferType: THREE.HalfFloatType });
      this.composer.addPass(new RenderPass(this.scene, this.cam));
      this.composer.addPass(new EffectPass(this.cam, new BloomEffect({ intensity: 0.42, luminanceThreshold: 1.5, luminanceSmoothing: 0.6, mipmapBlur: true, radius: 0.76 }), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
      this.composer.addPass(new EffectPass(this.cam, new SMAAEffect()));
      this.composer.addPass(new EffectPass(this.cam, this.film));
    } else { s.intensity = 5.5; s.position.copy(SUN).multiplyScalar(90); }
    this.quality();
    addEventListener('resize', () => this.resize());
  }

  private panes() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { sky: U.sky, skyK: U.skyK, sunD: { value: SUN } },
      vertexShader: 'varying vec3 p, n, q, s; void main() { mat4 m = instanceMatrix; s = vec3( length( m[0].xyz ), length( m[1].xyz ), length( m[2].xyz ) ); q = position; vec4 w = m * vec4( position, 1.0 ); p = w.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `varying vec3 p, n, q, s; uniform vec3 sunD; ${SKYF}
        void main() { vec3 v = normalize( p - cameraPosition ), m = n * sign( - dot( v, n ) + 1e-5 ); float f = 0.045 + 0.95 * pow( 1.0 - abs( dot( v, m ) ), 5.0 );
          vec3 r = reflect( v, m ), c = min( skyAt( r, 1.5 ), vec3( ${LOW.on ? "2.4, 1.3, 0.9" : "9.0, 6.0, 5.0"} ) ) * f; c += vec3( 1.0, 0.5, 0.2 ) * pow( max( dot( r, sunD ), 0.0 ), 700.0 ) * 14.0;
          // light caught in the edges, and a smear of dust with the sun behind it
          vec3 e = ( 0.5 - abs( q ) ) * s; float a = min( e.x + step( s.x, 0.1 ) * 9.0, min( e.y + step( s.y, 0.1 ) * 9.0, e.z + step( s.z, 0.1 ) * 9.0 ) );
          float edge = smoothstep( 0.02, 0.004, a ); c += edge * vec3( 0.3, 0.5, 0.46 ) * 0.4;
          c += vec3( 1.0, 0.5, 0.25 ) * pow( max( dot( v, sunD ), 0.0 ), 10.0 ) * 0.05;
          gl_FragColor = vec4( c, clamp( 0.05 + f * 0.6 + edge * 0.4, 0.0, 0.9 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (const kind of ['wall', 'rail', 'sky'] as const) {
      const ids = PANES.map((_, i) => i).filter((i) => PANES[i].kind === kind), mesh = new THREE.InstancedMesh(geo, mat, ids.length);
      mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.matrixAutoUpdate = false;
      this.glass.push({ mesh, ids }); this.scene.add(mesh);
    }
    this.mend();
  }
  private readonly m4 = new THREE.Matrix4();
  mend() {
    for (const g of this.glass) { g.ids.forEach((id, i) => { const { a, b } = PANES[id]; g.mesh.setMatrixAt(i, this.m4.makeScale(b[0] - a[0], b[1] - a[1], b[2] - a[2]).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)); }); g.mesh.instanceMatrix.needsUpdate = true; }
    this.heat.forEach((m) => { HEATERS.forEach((h, i) => m.setMatrixAt(i, this.m4.makeTranslation(...h))); m.instanceMatrix.needsUpdate = true; });
  }
  shatter(id: number) { for (const g of this.glass) { const i = g.ids.indexOf(id); if (i >= 0) { g.mesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); g.mesh.instanceMatrix.needsUpdate = true; } } }
  heaterGone(i: number) { for (const m of this.heat) { m.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true; } }

  private swim() {
    const w = POOL.x1 - POOL.x0 - 0.08, d = POOL.z1 - POOL.z0 - 0.08;
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((POOL.x0 + POOL.x1) / 2, POOL.water, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...U },
      vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: /* glsl */ `varying vec3 p; uniform float time, mirOn; uniform vec2 res; uniform sampler2D mir; ${SKYF}
        void main() { vec3 v = normalize( p - cameraPosition ); vec2 q = p.xz; vec2 g = vec2( 0.0 );
          for ( int i = 0; i < 4; i ++ ) { float a = float( i ) * 1.9 + 0.4, k = 1.7 + float( i ) * 1.65; vec2 d = vec2( cos( a ), sin( a ) ); g += d * cos( dot( q, d ) * k + time * ( 0.9 + 0.5 * float( i ) ) ) * 0.026; }
          vec3 n = normalize( vec3( g.x, 1.0, g.y ) ); float f = 0.03 + 0.97 * pow( 1.0 - max( dot( - v, n ), 0.0 ), 5.0 );
          vec3 r = skyAt( reflect( v, n ), 1.0 );
          if ( mirOn > 0.5 ) { vec2 u = gl_FragCoord.xy / res; u.x = 1.0 - u.x; r = textureLod( mir, u + n.xz * vec2( 0.55, 0.8 ), 0.6 ).rgb; }
          gl_FragColor = vec4( r * f + vec3( 0.004, 0.09, 0.1 ) * 1.3, clamp( f + 0.3, 0.0, 1.0 ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.water.renderOrder = 2; this.water.matrixAutoUpdate = false;
    this.unseen.push(this.water);
    this.scene.add(this.water);
  }

  private things() {
    for (const k of ['steel', 'dark', 'fire']) { const m = new THREE.InstancedMesh(this.parts.get(`heater/${k}`)!.geo, stuff(k, true), HEATERS.length); m.castShadow = m.receiveShadow = k !== 'fire'; m.frustumCulled = false; this.heat.push(m); this.scene.add(m); }
    this.mend();
    const leaf = new THREE.BoxGeometry(1.1, 2.48, 0.05); leaf.setAttribute('lm', new THREE.BufferAttribute(new Float32Array(leaf.attributes.position.count * 2).fill(1), 2));
    for (const l of LIFTS) { const mid = (l.x0 + l.x1) / 2, two = [-1, 1].map((s) => { const m = new THREE.Mesh(leaf, stuff('steel', true)); m.position.set(mid + s * 0.55, 1.24, l.z - 0.04); m.receiveShadow = true; this.scene.add(m); return m; }); this.doors.push(two); }
    for (const [k, p] of this.parts) { const [n, s] = k.split('/'); if (n === 'heli' || n === 'rotor') { const m = new THREE.Mesh(p.geo, stuff(s, true)); m.castShadow = true; (n === 'heli' ? this.heli : this.rotor).add(m); } }
    this.rotor.position.set(0, 3.0, 0); this.heli.add(this.rotor);
    const blur = new THREE.Mesh(new THREE.CircleGeometry(5.05, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0808, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); blur.position.y = 3.02; this.heli.add(blur);
    for (const s of [-1.05, 1.05]) { const c = new THREE.CylinderGeometry(0.018, 0.018, 1, 6).translate(0, -0.5, 0); c.setAttribute('lm', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2).fill(1), 2)); const m = new THREE.Mesh(c, stuff('dark', true)); m.position.set(s, 1.2, -0.2); m.visible = false; this.heli.add(m); this.ropes.push(m); }
    this.heli.visible = false;
    this.scene.add(this.heli);
  }
  /** the red air round the sign */
  private halo() {
    const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 512; c.height = 128;
    x.filter = 'blur(22px)'; x.fillStyle = '#fff'; x.fillRect(60, 44, 392, 40);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(21, 6.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(1.5, 0.02, 0.06), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(0, SIGN.y + 1.15, SIGN.z + 0.3); m.renderOrder = 4; this.scene.add(m);
  }
  readonly heliAt = new THREE.Vector3();
  /** what moves by itself */
  update(dt: number, sim: Sim) {
    this.doors.forEach((d, i) => { const to = sim.s.lifts[i].on ? 0 : 1; this.open[i] += Math.sign(to - this.open[i]) * Math.min(Math.abs(to - this.open[i]), dt * 2.4); const k = this.open[i] * this.open[i] * (3 - 2 * this.open[i]), mid = (LIFTS[i].x0 + LIFTS[i].x1) / 2; d[0].position.x = mid - 0.55 - k * 1.06; d[1].position.x = mid + 0.55 + k * 1.06; });
    const t = sim.heliT, h = this.heli;
    h.visible = t >= 0;
    if (t >= 0) {
      const s = (a: number, b: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); }, come = 1 - s(0, 5), go = s(12.5, 17), bob = Math.sin(t * 1.3) * 0.12;
      h.position.set(PAD.x - come * 150 - go * 120, PAD.y + 7.4 + come * 26 + go * 40 + bob, PAD.z - come * 120 + go * 170);
      h.rotation.set(come * 0.18 - go * 0.3 + Math.sin(t * 0.9) * 0.015, 0.9 * come + go * -0.7, Math.sin(t * 1.1) * 0.03 + come * 0.2, 'YXZ');
      this.rotor.rotation.y += dt * 38;
      const drop = s(5, 5.6) * (1 - s(11.8, 12.4)); for (const r of this.ropes) { r.visible = drop > 0.02; r.scale.y = Math.max(0.01, drop * 8.4); }
      this.heliAt.copy(h.position);
    }
  }

  quality() {
    if (!LOW.on) { this.sun.shadow.mapSize.setScalar(this.tier > 1 ? 3072 : 2048); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.resize();
  }
  resize() {
    const k = [0.85, 1, 1.35][this.tier] * this.ease;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 1.5) >= k ? k : Math.min(devicePixelRatio, k));
    this.r.setSize(innerWidth, innerHeight, false);
    this.composer?.setSize(innerWidth, innerHeight, false);
    const s = this.r.getDrawingBufferSize(new THREE.Vector2());
    U.res.value.copy(s);
    if (!LOW.on) this.mirror.setSize(Math.max(4, Math.floor(s.x * (this.tier > 1 ? 0.5 : 0.36))), Math.max(4, Math.floor(s.y * (this.tier > 1 ? 0.5 : 0.36))));
    this.cam.aspect = innerWidth / innerHeight;
    this.cam.updateProjectionMatrix();
  }

  private readonly pl = new THREE.Plane(); private readonly v4 = new THREE.Vector4(); private readonly qv = new THREE.Vector4();
  /** the scene upside down, for the wet floor to give back */
  private reflect() {
    const c = this.cam, m = this.mcam, e = c.matrixWorld.elements;
    m.position.set(e[12], -e[13], e[14]);
    m.up.set(e[4], -e[5], e[6]);
    m.lookAt(e[12] - e[8], -(e[13] - e[9]), e[14] - e[10]);
    m.projectionMatrix.copy(c.projectionMatrix);
    m.updateMatrixWorld(true);
    // (nothing below the floor)
    m.matrixWorldInverse.copy(m.matrixWorld).invert();
    this.pl.set(new THREE.Vector3(0, 1, 0), -0.012).applyMatrix4(m.matrixWorldInverse);
    const p = m.projectionMatrix.elements, k = this.v4.set(this.pl.normal.x, this.pl.normal.y, this.pl.normal.z, this.pl.constant), q = this.qv;
    q.set((Math.sign(k.x) + p[8]) / p[0], (Math.sign(k.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    k.multiplyScalar(2 / k.dot(q));
    p[2] = k.x; p[6] = k.y; p[10] = k.z + 1; p[14] = k.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const was = this.unseen.map((o) => o.visible), sh = this.r.shadowMap.needsUpdate;
    this.unseen.forEach((o) => (o.visible = false));
    this.r.shadowMap.needsUpdate = false;
    U.mirOn.value = 0;
    this.r.setRenderTarget(this.mirror);
    this.r.clear();
    this.r.render(this.scene, m);
    this.r.setRenderTarget(null);
    this.unseen.forEach((o, i) => (o.visible = was[i]));
    this.r.shadowMap.needsUpdate = sh;
    U.mir.value = this.mirror.texture; U.mirOn.value = 1;
  }

  private last = 0; private tick = 0; private slow = 0; private seen = 0;
  render() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000), p = this.cam.position;
    const e = this.cam.matrixWorld.elements, l = level(p) * 0.5 + level({ x: p.x - e[8] * 4, y: p.y, z: p.z - e[10] * 4 }) * 0.5, want = Math.min(1.5, Math.max(0.8, (0.3 / (l + 0.05)) ** 0.4)) * 0.92;
    this.eyes += (want - this.eyes) * (1 - Math.exp(-dt * 2));
    this.r.toneMappingExposure = this.eyes * (LOW.on ? 0.68 : 1);
    if (LOW.on) { this.r.setRenderTarget(null); this.r.render(this.scene, this.cam); this.pace(now); }
    else {
      // (shadows every other frame: nobody can tell)
      if (this.tick++ % 2 === 0) this.r.shadowMap.needsUpdate = true;
      this.film.set('tick', (now / 1000) % 7);
      // (not before the sun has drawn its first shadows: there is nothing yet for the scene to read them from)
      if (p.y < 9 && this.sun.shadow.map) this.reflect(); else U.mirOn.value = 0;
      this.composer.render(dt);
    }
    this.last = now;
  }
  /** a machine that cannot keep up gets a smaller picture, a step at a time */
  private pace(now: number) {
    const ms = now - this.last;
    if (ms > 250 || document.hidden) return;
    this.slow += ms;
    if (++this.seen < 50) return;
    const mean = this.slow / this.seen, was = this.ease;
    this.slow = this.seen = 0;
    if (mean > 21 && this.ease > 0.55) this.ease = Math.max(0.55, this.ease - 0.12); else if (mean < 14 && this.ease < 1) this.ease = Math.min(1, this.ease + 0.06);
    if (this.ease !== was) { this.resize(); this.onPace(this.ease); }
  }
}
