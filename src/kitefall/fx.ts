import * as THREE from 'three';
import { ATMOS, SUN, U } from './look.ts';
import { HALF, SIZE, lerp } from './shared.ts';

/** Dust, sparks, splinters, smoke, tracers, glows: one batch of camera-facing quads. */
const CAP = 2600;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; r: number; g: number; b: number; a: number; kind: number; rot: number; vr: number; grav: number; drag: number; lx: number; ly: number; lz: number }
/** kinds: 0 soft puff, 1 spark (additive), 2 chip, 3 streak (additive, stretched along l), 4 ring, 5 glow (additive), 6 star, 7 leaf/paper */
export class Fx {
  private ps: P[] = [];
  private mesh: THREE.Mesh;
  private a: Record<string, THREE.InstancedBufferAttribute> = {};
  readonly storm: THREE.Mesh;
  readonly light = new THREE.PointLight(0xffb060, 0, 14, 1.8);
  private lit = 0;
  extra: (() => void) | null = null;
  scale = 1;
  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, k] of [['iP', 4], ['iC', 4], ['iD', 4], ['iK', 2]] as const) g.setAttribute(n, (this.a[n] = new THREE.InstancedBufferAttribute(new Float32Array(CAP * k), k).setUsage(THREE.DynamicDrawUsage)));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      uniforms: { ...U },
      vertexShader: `attribute vec4 iP; attribute vec4 iC; attribute vec4 iD; attribute vec2 iK; varying vec2 q; varying vec4 vC; varying float vK; varying vec3 vW;
        void main(){ q = position.xy; vC = iC; vK = iK.x; vec3 c = iP.xyz; vec3 w;
          vec3 R = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), Q = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
          if ( iD.w > 0.5 ) { vec3 d = iD.xyz; vec3 v = normalize( cameraPosition - c ); vec3 s = normalize( cross( d, v ) ); w = c + d * ( position.y * 0.5 ) + s * position.x * iP.w; }
          else if ( iK.x > 3.5 && iK.x < 4.5 ) w = c + vec3( position.x, 0.0, position.y ) * iP.w;
          else { float a = cos( iK.y ), b = sin( iK.y ); vec2 p = mat2( a, b, - b, a ) * position.xy * iP.w; w = c + R * p.x + Q * p.y; }
          vW = w; gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`,
      fragmentShader: `varying vec2 q; varying vec4 vC; varying float vK; varying vec3 vW; ${ATMOS}
        void main(){ float d = length( q ), a = 0.0, add = 0.0; vec3 c = vC.rgb;
          if ( vK < 0.5 ) { float l = 0.5 + 0.5 * q.y; float e = 1.0 - smoothstep( 0.55, 1.0, d + sin( atan( q.y, q.x ) * 5.0 + vC.g * 30.0 ) * 0.1 ); a = e; c *= mix( vec3( 0.62, 0.64, 0.78 ), vec3( 1.12, 1.06, 0.96 ), l ); }
          else if ( vK < 1.5 ) { a = 1.0 - smoothstep( 0.0, 1.0, d ); a *= a; add = 1.0; }
          else if ( vK < 2.5 ) { a = step( max( abs( q.x ) * 1.1, abs( q.y ) ), 0.82 ); c *= 0.8 + 0.4 * step( 0.0, q.y ); }
          else if ( vK < 3.5 ) { a = ( 1.0 - smoothstep( 0.0, 1.0, abs( q.x ) ) ) * smoothstep( -1.0, 0.6, q.y ); add = 1.0; }
          else if ( vK < 4.5 ) { a = smoothstep( 0.62, 0.86, d ) * ( 1.0 - smoothstep( 0.9, 1.0, d ) ); add = 0.7; }
          else if ( vK < 5.5 ) { a = exp( - d * d * 5.0 ) - 0.0067; add = 1.0; }
          else if ( vK < 6.5 ) { float s = atan( q.y, q.x ); float k = 0.32 + 0.6 * pow( abs( cos( s * 2.5 ) ), 5.0 ); a = 1.0 - smoothstep( k * 0.5, k, d ); add = 0.85; }
          else { a = 1.0 - smoothstep( 0.78, 0.84, abs( q.x ) * 1.7 + abs( q.y ) ); }
          a *= vC.a; if ( a < 0.003 ) discard;
          if ( add < 0.5 ) c = kfAir( c, vW );
          gl_FragColor = vec4( c * a, a * ( 1.0 - add ) ); }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    scene.add(this.mesh, this.light);
    // the squall's wall: sheets of rain and torn cloud going round
    const sg = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true);
    sg.translate(0, 0.5, 0);
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
      vertexShader: 'varying vec3 vW; varying vec2 u; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; u = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp sampler2DArray; varying vec3 vW; varying vec2 u; uniform sampler2DArray uTexC; uniform sampler2D uHeight; uniform vec4 uZone; uniform float uTime;
        float ht( vec2 p ) { vec2 q = clamp( p + ${HALF}.0, vec2( 0.0 ), vec2( ${SIZE - 1}.0 ) ); return texelFetch( uHeight, ivec2( q ), 0 ).r; }
        float h1( float n ) { return fract( sin( n * 91.345 ) * 47453.5 ); }
        void main(){ float R = uZone.z, arc = u.x * 6.28318 * R, y = vW.y; vec2 p = vec2( arc, y );
          // three sheets of cloud going round at their own speeds, the big one slow and the torn one quick
          float n1 = texture( uTexC, vec3( p * vec2( 0.0042, 0.0035 ) + vec2( uTime * 0.012, - uTime * 0.006 ), 1.0 ) ).g;
          float n2 = texture( uTexC, vec3( p * vec2( 0.013, 0.008 ) + vec2( uTime * 0.034, uTime * 0.012 ) + n1 * 0.2, 1.0 ) ).g;
          float n3 = texture( uTexC, vec3( p * vec2( 0.045, 0.02 ) + vec2( uTime * 0.09, uTime * 0.05 ) + n2 * 0.15, 18.0 ) ).g;
          float cl = smoothstep( 0.22, 0.95, n1 * 0.6 + n2 * 0.42 + n3 * 0.16 );
          float rain = texture( uTexC, vec3( p * vec2( 0.2, 0.016 ) + vec2( uTime * 0.16, uTime * 0.7 ), 13.0 ) ).g;
          float g = max( 0.0, y - max( 0.0, ht( vW.xz ) ) ), top = 1.0 - smoothstep( 120.0, 230.0, y );
          float d = distance( vW, cameraPosition ), near = smoothstep( 0.4, 7.0, d );
          vec3 deep = vec3( 0.105, 0.05, 0.24 ), mid = vec3( 0.34, 0.2, 0.62 ), lit = vec3( 0.7, 0.52, 0.98 );
          vec3 c = mix( deep, mid, cl * 0.8 ); c = mix( c, lit, smoothstep( 0.8, 1.0, cl ) * 0.3 );
          // long streaks of rain hanging in it
          c *= 0.86 + 0.28 * texture( uTexC, vec3( p * vec2( 0.05, 0.004 ) + vec2( uTime * 0.02, uTime * 0.16 ), 13.0 ) ).g;
          c *= 0.72 + 0.4 * smoothstep( 0.0, 120.0, y );
          c += vec3( 0.55, 0.66, 1.0 ) * smoothstep( 0.8, 1.0, rain ) * 0.16;
          // lightning: now and then a stretch of the wall is lit from within, with a vein of it running down
          float seg = floor( u.x * 14.0 ), tk = floor( uTime * 5.0 ), on = step( 0.972, h1( seg * 7.13 + tk * 3.7 ) ) * step( 0.25, fract( uTime * 5.0 ) * 0.0 + 1.0 );
          float bx = ( fract( u.x * 14.0 ) - 0.5 ) * 6.28318 * R / 14.0, wig = ( texture( uTexC, vec3( vec2( y * 0.03, seg * 0.37 + tk * 0.11 ), 1.0 ) ).g - 0.5 ) * 26.0;
          float bolt = smoothstep( 1.6, 0.0, abs( bx - wig ) ) * smoothstep( 150.0, 60.0, y );
          c += on * ( vec3( 0.62, 0.6, 1.0 ) * ( 0.35 + cl * 0.5 ) + vec3( 1.0, 0.96, 1.0 ) * bolt * 2.2 );
          // where it meets the ground it burns: a bright hem that crawls
          float hem = exp( - g * 0.5 ) * ( 0.65 + 0.35 * sin( arc * 0.4 + uTime * 3.0 + n3 * 6.0 ) ), hem2 = exp( - g * 0.09 );
          c += vec3( 1.0, 0.62, 1.0 ) * hem * 1.5 + vec3( 0.5, 0.26, 0.85 ) * hem2 * 0.38;
          float a = ( 0.8 + cl * 0.14 + hem * 0.3 + on * 0.06 ) * top * near;
          gl_FragColor = vec4( c, clamp( a, 0.0, 0.96 ) ); }`,
    });
    this.storm = new THREE.Mesh(sg, sm);
    this.storm.frustumCulled = false;
    this.storm.renderOrder = 7;
    scene.add(this.storm);
  }
  zone(x: number, z: number, r: number, on: boolean) {
    this.storm.visible = on;
    this.storm.position.set(x, -4, z);
    this.storm.scale.set(Math.max(0.5, r), 240, Math.max(0.5, r));
    U.uZone.value.set(x, z, on ? r : 9000, 1);
  }
  add(p: Partial<P>) {
    if (this.ps.length >= CAP - 300) return;
    this.ps.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0.5, s0: 0.1, s1: 0.1, r: 1, g: 1, b: 1, a: 1, kind: 0, rot: Math.random() * 6.28, vr: 0, grav: 0, drag: 1, lx: 0, ly: 0, lz: 0, ...p });
  }
  burst(n: number, f: (i: number) => Partial<P>) {
    n = Math.max(1, Math.round(n * this.scale));
    for (let i = 0; i < n; i++) this.add(f(i));
  }
  flash(x: number, y: number, z: number, k: number, c = 0xffb060) {
    this.light.position.set(x, y, z);
    this.light.color.set(c);
    this.lit = k;
  }
  muzzle(x: number, y: number, z: number, big: number) {
    this.add({ x, y, z, life: 0.06, s0: 0.26 * big, s1: 0.4 * big, kind: 6, r: 6, g: 3.4, b: 1.2 });
    this.add({ x, y, z, life: 0.09, s0: 0.5 * big, s1: 0.7 * big, kind: 5, r: 1.7, g: 0.85, b: 0.3 });
    this.burst(2, () => ({ x, y, z, vx: (Math.random() - 0.5) * 0.7, vy: 0.5 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.7, life: 0.5 + Math.random() * 0.3, s0: 0.06, s1: 0.28 * big, r: 0.75, g: 0.75, b: 0.78, a: 0.3, vr: 1 }));
  }
  tracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number, fat = 1) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
    if (l < 2) return;
    const k = Math.min(l, 9), v = 420;
    this.add({ x: ax + (dx / l) * k * 0.5, y: ay + (dy / l) * k * 0.5, z: az + (dz / l) * k * 0.5, vx: (dx / l) * v, vy: (dy / l) * v, vz: (dz / l) * v, lx: (dx / l) * k, ly: (dy / l) * k, lz: (dz / l) * k, life: Math.max(0.02, (l - k) / v), s0: 0.028 * fat, s1: 0.02 * fat, kind: 3, r: 4.5, g: 2.8, b: 1.1, drag: 0, a: 0.9 });
  }
  /** what flies off when something is struck */
  chips(x: number, y: number, z: number, nx: number, ny: number, nz: number, mat: string, k = 1) {
    const c = mat === 'wood' ? [0.6, 0.33, 0.13] : mat === 'stone' ? [0.72, 0.66, 0.55] : mat === 'metal' ? [0.75, 0.36, 0.16] : mat === 'leaf' ? [0.36, 0.5, 0.1] : [0.4, 0.28, 0.14];
    this.burst(6 * k, () => ({ x, y, z, vx: nx * 2.6 + (Math.random() - 0.5) * 4, vy: ny * 2 + Math.random() * 3.6, vz: nz * 2.6 + (Math.random() - 0.5) * 4, life: 0.5 + Math.random() * 0.4, s0: 0.035 + Math.random() * 0.05, s1: 0.02, kind: mat === 'leaf' ? 7 : 2, r: c[0] * (0.8 + Math.random() * 0.5), g: c[1] * (0.8 + Math.random() * 0.5), b: c[2], grav: 13, vr: 12 }));
    this.burst(2 * k, () => ({ x: x + nx * 0.05, y: y + ny * 0.05, z: z + nz * 0.05, vx: nx * 0.9 + (Math.random() - 0.5) * 0.8, vy: 0.6, vz: nz * 0.9 + (Math.random() - 0.5) * 0.8, life: 0.5 + Math.random() * 0.4, s0: 0.1, s1: 0.4 + 0.2 * k, r: c[0] * 1.1 + 0.2, g: c[1] * 1.1 + 0.2, b: c[2] + 0.2, a: 0.5, vr: 1 }));
    if (mat === 'metal') this.burst(6 * k, () => ({ x, y, z, vx: nx * 4 + (Math.random() - 0.5) * 7, vy: ny * 3 + Math.random() * 4, vz: nz * 4 + (Math.random() - 0.5) * 7, life: 0.25 + Math.random() * 0.2, s0: 0.05, s1: 0.01, kind: 1, r: 6, g: 3, b: 0.8, grav: 12 }));
  }
  collapse(x: number, y: number, z: number, mat: string) {
    const c = mat === 'wood' ? [0.6, 0.35, 0.15] : mat === 'stone' ? [0.75, 0.7, 0.6] : [0.7, 0.38, 0.2];
    this.burst(12, () => ({ x: x + (Math.random() - 0.5) * 3, y: y + Math.random() * 2.6, z: z + (Math.random() - 0.5) * 3, vx: (Math.random() - 0.5) * 5, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 5, life: 0.6 + Math.random() * 0.5, s0: 0.03 + Math.random() * 0.04, s1: 0.02, kind: 2, r: c[0] * (0.7 + Math.random() * 0.6), g: c[1] * (0.7 + Math.random() * 0.6), b: c[2], grav: 14, vr: 9 }));
    this.burst(6, () => ({ x: x + (Math.random() - 0.5) * 2.6, y: y + Math.random() * 2, z: z + (Math.random() - 0.5) * 2.6, vx: (Math.random() - 0.5) * 1.6, vy: 0.6, vz: (Math.random() - 0.5) * 1.6, life: 0.9 + Math.random() * 0.5, s0: 0.4, s1: 1.4, r: c[0] + 0.15, g: c[1] + 0.2, b: c[2] + 0.2, a: 0.42, vr: 0.7 }));
  }
  boom(x: number, y: number, z: number, r: number) {
    const ball = (v0: number, v1: number) => { const a = Math.random() * 6.28, e = Math.random() * 1.45, v = v0 + Math.random() * (v1 - v0); return { vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v }; };
    // smoke first (it draws underneath), then fire, then sparks
    this.burst(12, () => ({ x, y: y + 0.6, z, ...ball(3, 9), life: 0.9 + Math.random() * 0.9, s0: 0.5, s1: 1.9 + Math.random() * 0.6, r: 0.3, g: 0.25, b: 0.24, a: 0.6, drag: 3.4, vr: 1.2 }));
    this.burst(10, () => { const a = Math.random() * 6.28; return { x, y: y + 0.15, z, vx: Math.cos(a) * 11, vy: 0.5, vz: Math.sin(a) * 11, life: 0.6 + Math.random() * 0.4, s0: 0.3, s1: 1.2, r: 0.85, g: 0.7, b: 0.5, a: 0.4, drag: 5, vr: 1 }; });
    this.burst(16, () => ({ x, y: y + 0.5, z, ...ball(4, 12), life: 0.28 + Math.random() * 0.3, s0: 0.5, s1: 1.2 + Math.random() * 0.7, r: 3.2, g: 1.15 + Math.random() * 0.8, b: 0.2, a: 0.95, drag: 5, vr: 2 }));
    this.burst(12, () => ({ x, y: y + 0.5, z, ...ball(3, 9), life: 0.25 + Math.random() * 0.25, s0: 1.2, s1: 2.6, kind: 5, r: 4, g: 1.5, b: 0.3, drag: 5 }));
    this.add({ x, y: y + 0.5, z, life: 0.16, s0: r * 0.6, s1: r * 1.1, kind: 6, r: 9, g: 6, b: 3 });
    this.add({ x, y: y + 0.15, z, life: 0.4, s0: 0.5, s1: r * 1.5, kind: 4, r: 3.4, g: 2.2, b: 1.1 });
    this.burst(30, () => ({ x, y: y + 0.4, z, ...ball(9, 22), life: 0.4 + Math.random() * 0.5, s0: 0.1, s1: 0.02, kind: 1, r: 9, g: 4.4, b: 1, grav: 18, drag: 1 }));
    this.flash(x, y + 1, z, 120);
  }
  /** someone's kite snatches them away */
  away(x: number, y: number, z: number, c: [number, number]) {
    this.burst(26, (i) => { const a = Math.random() * 6.28, v = 1 + Math.random() * 3, k = c[i % 2]; return { x: x + Math.cos(a) * 0.4, y: y + Math.random() * 1.7, z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: 3 + Math.random() * 8, vz: Math.sin(a) * v, life: 0.9 + Math.random() * 0.8, s0: 0.12, s1: 0.06, kind: 7, r: ((k >> 16) / 255) ** 2.2, g: (((k >> 8) & 255) / 255) ** 2.2, b: ((k & 255) / 255) ** 2.2, vr: 8, drag: 1.4 }; });
    this.add({ x, y: y + 0.1, z, life: 0.5, s0: 0.3, s1: 2.4, kind: 4, r: 1.4, g: 1.6, b: 1.8 });
    this.add({ x, y: y + 7, z, lx: 0, ly: 16, lz: 0, life: 0.6, s0: 0.5, s1: 0.05, kind: 3, r: 1.1, g: 1.5, b: 1.9, drag: 0 });
  }
  /** one quad for this frame only */
  now(p: Partial<P>) {
    this.add({ ...p, life: 1e-6, t: 0, rot: p.rot ?? 0 });
  }
  update(dt: number) {
    const A = this.a, P = A.iP.array as Float32Array, C = A.iC.array as Float32Array, D = A.iD.array as Float32Array, K = A.iK.array as Float32Array;
    this.lit *= Math.exp(-16 * dt);
    this.light.intensity = this.lit;
    let n = 0;
    const keep: P[] = [];
    for (const p of this.ps) {
      const once = p.life < 1e-5;
      p.t += dt;
      if (p.t > p.life && !once) continue;
      const u = once ? 0 : p.t / p.life, d = Math.exp(-p.drag * dt);
      if (!once) {
        p.vx *= d;
        p.vy = p.vy * d - p.grav * dt;
        p.vz *= d;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rot += p.vr * dt;
        keep.push(p);
      }
      if (n >= CAP) continue;
      P.set([p.x, p.y, p.z, lerp(p.s0, p.s1, p.kind === 0 ? Math.sqrt(u) : u)], n * 4);
      const a = p.a * (p.kind === 2 || p.kind === 7 ? Math.min(1, (1 - u) * 4) : once || p.kind === 3 ? 1 : 1 - u);
      C.set([p.r, p.g, p.b, a], n * 4);
      D.set([p.lx, p.ly, p.lz, p.lx || p.ly || p.lz ? 1 : 0], n * 4);
      K.set([p.kind, p.rot], n * 2);
      n++;
    }
    this.ps = keep;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    for (const k in A) {
      A[k].clearUpdateRanges();
      A[k].addUpdateRange(0, n * A[k].itemSize);
      A[k].needsUpdate = true;
    }
    this.mesh.visible = n > 0;
  }
}
void SUN;
