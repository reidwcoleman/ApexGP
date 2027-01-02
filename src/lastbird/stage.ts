import * as THREE from 'three';
import { BlendFunction, Effect, EffectAttribute, EffectComposer, EffectPass, Pass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { BIRD, GATES, PANES } from './level.ts';
import { folded, glsl, level, loadMaps, loadShip, LOW, NEAR, stuff, SUN, SUNC, SUNK, U, unzip, url, useProbes, type Part } from './look.ts';
import { Sea } from './sea.ts';

/** what is done to the finished picture */
/** light that spills round what is very bright: the bright part at a quarter of the size, blurred near and blurred wide */
class Glow extends Pass {
  private readonly t: THREE.WebGLRenderTarget[]; private readonly pick: THREE.ShaderMaterial; private readonly blur: THREE.ShaderMaterial;
  constructor() {
    super('Glow'); this.needsSwap = false; this.t = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    const vs = 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', m = (fs: string) => new THREE.ShaderMaterial({ uniforms: { map: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: vs, fragmentShader: 'varying vec2 vU; uniform sampler2D map; uniform vec2 d;' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.pick = m('vec4 p( vec2 o ) { vec3 c = min( max( texture2D( map, vU + o * d ).rgb, vec3( 0.0 ) ), vec3( 40.0 ) ); float l = max( c.r, max( c.g, c.b ) ); return vec4( c * smoothstep( 1.1, 2.4, l ), 1.0 ) / ( 1.0 + l * 0.5 ); } void main() { vec4 s = p( vec2( -1.0 ) ) + p( vec2( 1.0, -1.0 ) ) + p( vec2( -1.0, 1.0 ) ) + p( vec2( 1.0 ) ); gl_FragColor = vec4( s.rgb / s.a, 1.0 ); }');
    this.blur = m('void main() { vec3 c = texture2D( map, vU ).rgb * 0.227; c += ( texture2D( map, vU + d * 1.385 ).rgb + texture2D( map, vU - d * 1.385 ).rgb ) * 0.316; c += ( texture2D( map, vU + d * 3.231 ).rgb + texture2D( map, vU - d * 3.231 ).rgb ) * 0.07; gl_FragColor = vec4( c, 1.0 ); }');
  }
  get near() { return this.t[2].texture; } get wide() { return this.t[4].texture; }
  override setSize(w: number, h: number) { this.t.forEach((t, i) => { const k = i < 1 ? 4 : i < 3 ? 8 : 24; t.setSize(Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k))); }); }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget) {
    const go = (m: THREE.ShaderMaterial, from: THREE.Texture, to: number, x: number, y: number) => { this.fullscreenMaterial = m; m.uniforms.map.value = from; m.uniforms.d.value.set(x, y); r.setRenderTarget(this.t[to]); r.render(this.scene, this.camera); }, a = this.t[1], b = this.t[3];
    go(this.pick, input.texture, 0, 1 / input.width, 1 / input.height); go(this.blur, this.t[0].texture, 1, 1 / a.width, 0); go(this.blur, this.t[1].texture, 2, 0, 1 / a.height); go(this.blur, this.t[2].texture, 3, 1.3 / b.width, 0); go(this.blur, this.t[3].texture, 4, 0, 1.3 / b.height);
  }
}
/** the dark where things meet: how much of the sky each point loses to what is within half a metre of it. Worked out at half the size from the distances alone, then smoothed without crossing an edge */
class Touch extends Pass {
  private readonly t: THREE.WebGLRenderTarget[]; private readonly ao: THREE.ShaderMaterial; private readonly soft: THREE.ShaderMaterial; private readonly eye: THREE.PerspectiveCamera;
  constructor(cam: THREE.PerspectiveCamera) {
    super('Touch'); this.needsSwap = false; this.needsDepthTexture = true; this.eye = cam; this.t = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
    const vs = 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', m = (u: Record<string, THREE.IUniform>, fs: string) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 vU; ' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.ao = m({ depth: { value: null }, lens: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } }, `uniform sampler2D depth; uniform vec2 lens, nf, px; float far( vec2 u ) { float d = texture2D( depth, u ).r; return nf.x * nf.y / ( nf.y - d * ( nf.y - nf.x ) ); } vec3 at( vec2 u ) { float z = far( u ); return vec3( ( u * 2.0 - 1.0 ) * lens * z, - z ); }
      void main() { vec3 p = at( vU ); float z = - p.z; if ( z < 0.4 || z > 70.0 ) { gl_FragColor = vec4( 1.0, z, 0.0, 1.0 ); return; }
        vec3 a = at( vU + vec2( px.x, 0.0 ) ) - p, b = p - at( vU - vec2( px.x, 0.0 ) ), c = at( vU + vec2( 0.0, px.y ) ) - p, d = p - at( vU - vec2( 0.0, px.y ) ); vec3 n = normalize( cross( abs( a.z ) < abs( b.z ) ? a : b, abs( c.z ) < abs( d.z ) ? c : d ) );
        float turn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), sum = 0.0; vec2 r = min( vec2( 0.16 ), 0.6 / ( z * lens * 2.0 ) ); if ( r.x < px.x * 1.5 ) { gl_FragColor = vec4( 1.0, z, 0.0, 1.0 ); return; }
        for ( int i = 0; i < 11; i ++ ) { float k = ( float( i ) + turn ) / 11.0, t = float( i ) * 2.39996 + turn * 6.2832; vec3 v = at( vU + vec2( cos( t ), sin( t ) ) * r * ( 0.06 + 0.94 * k * k ) ) - p; float l = length( v ) + 1e-4; sum += max( 0.0, dot( n, v ) / l - 0.1 - 0.012 * z / 10.0 ) * smoothstep( 0.95, 0.2, l ); }
        gl_FragColor = vec4( clamp( 1.0 - sum / 11.0 * 2.5, 0.0, 1.0 ), z, 0.0, 1.0 ); }`);
    this.soft = m({ map: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D map; uniform vec2 d; void main() { vec2 c = texture2D( map, vU ).rg; float s = c.x, w = 1.0; for ( int i = - 3; i <= 3; i ++ ) { if ( i == 0 ) continue; vec2 q = texture2D( map, vU + d * float( i ) * 1.4 ).rg; float k = exp( - abs( q.y - c.y ) * 9.0 / ( 0.4 + c.y * 0.12 ) ); s += q.x * k; w += k; } gl_FragColor = vec4( s / w, c.y, 0.0, 1.0 ); }');
  }
  get texture() { return this.t[0].texture; } override setDepthTexture(t: THREE.Texture) { this.ao.uniforms.depth.value = t; }
  override setSize(w: number, h: number) { for (const t of this.t) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  override render(r: THREE.WebGLRenderer) {
    const go = (m: THREE.ShaderMaterial, to: number) => { this.fullscreenMaterial = m; r.setRenderTarget(this.t[to]); r.render(this.scene, this.camera); }, u = this.ao.uniforms, c = this.eye, k = Math.tan(THREE.MathUtils.degToRad(c.fov / 2)), a = this.t[0]; (u.lens.value as THREE.Vector2).set(k * c.aspect, k); (u.nf.value as THREE.Vector2).set(c.near, c.far); (u.px.value as THREE.Vector2).set(1 / a.width, 1 / a.height);
    go(this.ao, 0); this.soft.uniforms.map.value = this.t[0].texture; (this.soft.uniforms.d.value as THREE.Vector2).set(1 / a.width, 0); go(this.soft, 1); this.soft.uniforms.map.value = this.t[1].texture; (this.soft.uniforms.d.value as THREE.Vector2).set(0, 1 / a.height); go(this.soft, 0);
  }
}
/** an eye has one distance it sees sharply: what is nearer to it than the sight goes soft (only the gun and the hands are ever that near) */
export const FOCUS = { /** nearer than this is soft, metres */ value: 0.12, k: 0.6 };
class Soft extends Pass {
  private readonly t: THREE.WebGLRenderTarget[]; private readonly pick: THREE.ShaderMaterial; private readonly blur: THREE.ShaderMaterial;
  constructor() {
    super('Soft'); this.needsSwap = false; this.needsDepthTexture = true; this.t = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    const m = (fs: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader: 'varying vec2 vU; ' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.pick = m('uniform sampler2D map, depth; uniform vec2 f; void main() { float d = texture2D( depth, vU ).r, a = 0.0; if ( d < 0.0601 ) { float z = 0.4 / ( 20.01 - ( d / 0.03 - 1.0 ) * 19.99 ); a = smoothstep( f.x, f.x * 0.42, z ) * f.y; } gl_FragColor = vec4( min( texture2D( map, vU ).rgb, vec3( 12.0 ) ) * a, a ); }', { map: { value: null }, depth: { value: null }, f: { value: new THREE.Vector2() } });
    this.blur = m('uniform sampler2D map; uniform vec2 d; void main() { vec4 c = texture2D( map, vU ) * 0.16; for ( int i = 1; i < 6; i ++ ) { float x = float( i ); c += ( texture2D( map, vU + d * x ) + texture2D( map, vU - d * x ) ) * ( 0.16 * exp( - x * x / 9.0 ) ); } gl_FragColor = c / 0.84; }', { map: { value: null }, d: { value: new THREE.Vector2() } });
  }
  get texture() { return this.t[0].texture; } override setDepthTexture(t: THREE.Texture) { this.pick.uniforms.depth.value = t; }
  override setSize(w: number, h: number) { for (const t of this.t) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget) {
    const a = this.t[0], k = a.height / 540, go = (m: THREE.ShaderMaterial, to: number) => { this.fullscreenMaterial = m; r.setRenderTarget(this.t[to]); r.render(this.scene, this.camera); }, b = this.blur.uniforms; this.pick.uniforms.map.value = input.texture; (this.pick.uniforms.f.value as THREE.Vector2).set(FOCUS.value, FOCUS.k); go(this.pick, 0);
    b.map.value = a.texture; (b.d.value as THREE.Vector2).set((1.25 * k) / a.width, 0); go(this.blur, 1); b.map.value = this.t[1].texture; (b.d.value as THREE.Vector2).set(0, (1.25 * k) / a.height); go(this.blur, 0);
  }
}
/** the glow put on the picture, while it is still light and not yet colours */
class Spill extends Effect { constructor(g: Glow, t: Touch, f: Soft) { super('Spill', 'uniform sampler2D near, wide, touch, soft; void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) { vec4 sf = texture2D( soft, uv ); vec3 pic = mix( inputColor.rgb, sf.rgb / max( sf.a, 0.001 ), smoothstep( 0.02, 0.6, sf.a ) ); float lit = dot( pic, vec3( 0.33 ) ), ao = texture2D( touch, uv ).r; outputColor = vec4( pic * mix( ao, 1.0, smoothstep( 0.5, 2.2, lit ) * 0.7 ) + texture2D( near, uv ).rgb * 0.16 + texture2D( wide, uv ).rgb * 0.13, inputColor.a ); }', { uniforms: new Map([['near', new THREE.Uniform(g.near)], ['wide', new THREE.Uniform(g.wide)], ['touch', new THREE.Uniform(t.texture)], ['soft', new THREE.Uniform(f.texture)]]) }); } }
class Film extends Effect {
  constructor() {
    super('Film', /* glsl */ `
      uniform float hurt, low, aim, slow, rush, kill, tick, white, black;
      float hh( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) + tick ) * 43758.5453 ); }
      void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
        vec2 q = uv - 0.5; float r = dot( q, q ); vec3 c = inputColor.rgb; float ab = 0.0006 + r * ( 0.0026 + 0.012 * hurt + 0.008 * slow ), sm = ( rush * 0.14 + aim * 0.05 ) * max( 0.0, r - 0.05 );
        if ( sm < 0.0012 ) c = vec3( texture2D( inputBuffer, uv + q * ab ).r, c.g, texture2D( inputBuffer, uv - q * ab ).b ); else { vec3 s = vec3( 0.0 ); for ( int i = 0; i < 5; i ++ ) { float k = 1.0 - sm * ( float( i ) + hh( uv * 311.0 ) ); vec2 p = q * k + 0.5; s += vec3( texture2D( inputBuffer, p + q * ab ).r, texture2D( inputBuffer, p ).g, texture2D( inputBuffer, p - q * ab ).b ); } c = s / 5.0; }
        // the grade: cold in the dark, warm in the light, a little less colour than life
        float l = dot( c, vec3( 0.3, 0.59, 0.11 ) ); c = mix( vec3( l ), c, 0.94 ); c *= mix( vec3( 0.93, 1.0, 1.07 ), vec3( 1.045, 1.0, 0.945 ), smoothstep( 0.08, 0.72, l ) ); c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.26 );
        c = mix( c, vec3( l ) * vec3( 0.86, 0.98, 1.12 ), slow * 0.5 ); c = mix( c, vec3( l ), low * 0.55 );
        float v = smoothstep( 0.16, 0.62, r ); c *= 1.0 - v * ( 0.42 + 0.25 * aim + 0.3 * low ); c = mix( c, vec3( 0.42, 0.01, 0.01 ), smoothstep( 0.08, 0.5, r ) * clamp( hurt * 0.7 + low * 0.45, 0.0, 0.8 ) );
        c += ( hh( uv * 913.0 ) - 0.5 ) * 0.011 * ( 0.35 + l ); c = mix( c, vec3( 1.0 ), white ); c *= 1.0 - black; outputColor = vec4( c, inputColor.a );
      }`, { blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.CONVOLUTION, uniforms: new Map(['hurt', 'low', 'aim', 'slow', 'rush', 'kill', 'tick', 'white', 'black'].map((k) => [k, new THREE.Uniform(0)])) });
  }
  set(k: string, v: number) { this.uniforms.get(k)!.value = v; }
  get(k: string) { return this.uniforms.get(k)!.value as number; }
}

/** edges made smooth for a small computer: the finished picture looked over once, and only where light meets dark. Less than half of what smoothing everything as it is drawn costs */
class Smooth {
  private tex: THREE.FramebufferTexture | null = null; private readonly u = { map: { value: null as THREE.Texture | null }, d: { value: new THREE.Vector2() } }; private readonly quad: THREE.Mesh; private readonly cam = new THREE.Camera();
  constructor() {
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 q; void main() { q = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 q; uniform sampler2D map; uniform vec2 d; float l( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
        void main() { vec3 c = texture2D( map, q ).rgb; float m = l( c ), a = l( texture2D( map, q + vec2( - d.x, - d.y ) * 0.75 ).rgb ), b = l( texture2D( map, q + vec2( d.x, - d.y ) * 0.75 ).rgb ), e = l( texture2D( map, q + vec2( - d.x, d.y ) * 0.75 ).rgb ), f = l( texture2D( map, q + d * 0.75 ).rgb ), lo = min( m, min( min( a, b ), min( e, f ) ) ), hi = max( m, max( max( a, b ), max( e, f ) ) );
          if ( hi - lo < max( 0.035, hi * 0.11 ) ) { gl_FragColor = vec4( c, 1.0 ); return; }
          vec2 g = vec2( - ( ( a + b ) - ( e + f ) ), ( a + e ) - ( b + f ) ); g = clamp( g / ( min( abs( g.x ), abs( g.y ) ) + max( ( a + b + e + f ) * 0.03, 0.008 ) ), - 6.0, 6.0 ) * d;
          vec3 x = 0.5 * ( texture2D( map, q - g * 0.1667 ).rgb + texture2D( map, q + g * 0.1667 ).rgb ), y = x * 0.5 + 0.25 * ( texture2D( map, q - g * 0.5 ).rgb + texture2D( map, q + g * 0.5 ).rgb ); float k = l( y ); gl_FragColor = vec4( k < lo || k > hi ? x : y, 1.0 ); }` })); this.quad.frustumCulled = false;
  }
  run(r: THREE.WebGLRenderer) {
    const s = r.getDrawingBufferSize(new THREE.Vector2()); if (!this.tex || this.tex.image.width !== s.x || this.tex.image.height !== s.y) { this.tex?.dispose(); this.tex = new THREE.FramebufferTexture(s.x, s.y); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.u.map.value = this.tex; this.u.d.value.set(1 / s.x, 1 / s.y); }
    r.copyFramebufferToTexture(this.tex); const was = r.autoClear; r.autoClear = false; r.render(this.quad as unknown as THREE.Scene, this.cam); r.autoClear = was;
  }
}
/** how a small computer gives way, a step at a time: how sharp, and whether its edges are smoothed */
const STEPS: [number, boolean][] = [[1, true], [0.86, true], [0.76, true], [0.76, false], [0.66, false], [0.57, false], [0.48, false]];

export class Stage {
  readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(75, 1, 0.05, 9000); readonly r: THREE.WebGLRenderer;
  readonly sun = new THREE.DirectionalLight(SUNC, SUNK); readonly film = new Film(); sea!: Sea; parts!: Map<string, Part>;
  /** 0 low, 1 medium, 2 high */ tier = 2;
  private composer!: EffectComposer; private glass!: THREE.InstancedMesh; readonly doors = new Map<string, THREE.Group>(); readonly bird = new THREE.Group(); readonly rotor = new THREE.Group(); private readonly tail = new THREE.Group(); private blur!: THREE.Mesh; /** how fast the blades go, 0..1 */ spin = 0;
  /** what a scope sees: the same scene again through a narrow lens */ readonly scope = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); readonly scam = new THREE.PerspectiveCamera(10, 1, 0.3, 9000); scoping = false; readonly unseen: THREE.Object3D[] = [];
  /** the ship's own pieces, by which stretch of her they are in */ private readonly decks: THREE.Mesh[][] = []; private readonly rank: number[] = [];
  /** what is where, worked out only for what is there and may have moved (a thing that sees to its own says so: userData.still); and the nearest stretch of the ship first, so that what is behind it need not be painted */
  private settle() {
    for (const o of this.scene.children) if (o.visible && !o.userData.still) o.updateMatrixWorld();
    const z = this.cam.position.z, mid = this.decks.map((q) => { const b = q[0].geometry.boundingSphere!; return Math.abs(b.center.z - z); }); this.rank.length = 0; mid.forEach((_, i) => this.rank.push(i)); this.rank.sort((a, b) => mid[a] - mid[b]); this.rank.forEach((d, i) => { for (const m of this.decks[d]) m.renderOrder = Math.min(i, LOW.on ? 1 : 9) - 10; });
    const P = U; P.popOn.value = P.flash.value.w > 0.001 || P.flash2.value.w > 0.001 || P.fires.value.some((f) => f.w > 0.001) ? 1 : 0;
  }
  private eyes = 1; ease = 1; /** (small computers) which of the steps it is on */ step = 1; /** too slow for sixty whatever is done: every other frame is left out, so that the rest come evenly */ half = false; /** how long the processor was at the last frames, ms */ work = 0; private fails = 0; private readonly smooth = LOW.on ? new Smooth() : null; t = 0; onPace: (k: number) => void = () => {};
  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); const r = this.r;
    r.shadowMap.enabled = !LOW.on; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = LOW.on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    if (!LOW.on) this.scene.add(this.sun, this.sun.target); this.scene.matrixAutoUpdate = false; this.scene.matrixWorldAutoUpdate = false;
  }
  async load(tick: () => void) {
    const L = new THREE.TextureLoader(), pic = async (f: string) => { const t = await L.loadAsync(url(f)); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; tick(); return t; };
    const [parts, sky, lm, ls, probes] = await Promise.all([loadShip(LOW.on ? 'ship_low' : 'ship').then((p) => { tick(); return p; }), pic('sky.webp'), pic(LOW.on ? 'light_low.webp' : 'light.webp'), LOW.on ? null : pic('sun.webp'), unzip('probes.binz').then((b) => { tick(); return b; }), loadMaps(LOW.on ? 2 : Math.min(8, this.r.capabilities.getMaxAnisotropy()), tick)]);
    this.parts = parts; sky.wrapS = THREE.RepeatWrapping; sky.minFilter = THREE.LinearMipmapLinearFilter; sky.generateMipmaps = true; U.sky.value = sky; U.lmap.value = lm; U.lsun.value = ls; useProbes(probes); if (LOW.on) folded(this.r);
    this.sea = new Sea(); this.scene.add(this.sea.group);
    for (const [k, p] of parts) { const [n, c] = k.split('@'); if (c === undefined) continue; const m = new THREE.Mesh(p.geo, stuff(n)), glow = /^(lamp|led|screen)/.test(n); m.matrixAutoUpdate = false; m.userData.still = true; (this.decks[+c] ??= []).push(m); m.castShadow = !glow && n !== 'mark' && n !== 'net'; m.receiveShadow = !glow; this.scene.add(m); }
    const piece = (name: string) => { const g = new THREE.Group(); for (const [k, p] of parts) { const [n, m] = k.split('/'); if (n === name && m) { const q = new THREE.Mesh(p.geo, stuff(m, true)); q.castShadow = q.receiveShadow = !/^(lamp|led|screen)/.test(m); g.add(q); } } return g; };
    for (const g of GATES) { const d = new THREE.Group(), q = piece('door'); q.position.set(0.68, 0, 0); d.add(q); const alongz = g.b[2] - g.a[2] > g.b[0] - g.a[0]; d.position.set(alongz ? (g.a[0] + g.b[0]) / 2 : g.a[0], g.a[1], alongz ? g.b[2] : (g.a[2] + g.b[2]) / 2); d.rotation.y = alongz ? Math.PI / 2 : 0; this.doors.set(g.id, d); this.scene.add(d); }
    this.bird.add(piece('heli')); this.rotor.add(piece('rotor')); this.rotor.position.set(0, 3.62, -0.1); this.tail.add(piece('tail')); this.tail.position.set(0.16, 3.3, -7.0); this.bird.add(this.rotor, this.tail);
    this.blur = new THREE.Mesh(new THREE.RingGeometry(0.5, 6.25, 64, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { k: { value: 0 }, time: U.time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 q; void main() { q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 q; uniform float k, time; void main() { float r = length( q ) / 6.25, a = atan( q.y, q.x ) * 0.7958 + time * 2.3; float s = pow( abs( fract( a ) - 0.5 ) * 2.0, 3.0 ); gl_FragColor = vec4( vec3( 0.02 ), k * ( 0.09 + 0.34 * s ) * ( 1.0 - 0.55 * r ) * smoothstep( 1.0, 0.93, r ) ); }' })); this.blur.position.y = 3.64; this.bird.add(this.blur); this.bird.position.set(BIRD.x, BIRD.y, BIRD.z); this.bird.rotation.y = BIRD.yaw; this.scene.add(this.bird);
    this.panes(); const s = this.sun;
    if (!LOW.on) {
      s.castShadow = true; Object.assign(s.shadow.camera, { left: -NEAR, right: NEAR, top: NEAR, bottom: -NEAR, near: 5, far: 210 }); s.shadow.camera.updateProjectionMatrix(); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.035; s.shadow.radius = 1.3;
      this.composer = new EffectComposer(this.r, { frameBufferType: THREE.HalfFloatType }); this.composer.addPass(new RenderPass(this.scene, this.cam)); const touch = new Touch(this.cam), glow = new Glow(), soft = new Soft(); this.composer.addPass(touch); this.composer.addPass(soft); this.composer.addPass(glow);
      this.composer.addPass(new EffectPass(this.cam, new Spill(glow, touch, soft), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
      this.composer.addPass(new EffectPass(this.cam, new SMAAEffect())); this.composer.addPass(new EffectPass(this.cam, this.film));
    } else s.intensity = 0;
    this.quality(); addEventListener('resize', () => this.resize());
  }
  private panes() {
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { sky: U.sky, skyK: U.skyK, tilt: U.tilt },
      vertexShader: 'varying vec3 p, n; void main() { vec4 w = instanceMatrix * vec4( position, 1.0 ); p = w.xyz; n = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 p, n; ${glsl.sky} void main() { vec3 v = normalize( p - cameraPosition ), m = n * sign( - dot( v, n ) + 1e-5 ); float f = 0.05 + 0.95 * pow( 1.0 - abs( dot( v, m ) ), 5.0 ); vec3 r = reflect( v, m ); float salt = 0.03 + 0.05 * smoothstep( 1.0, 0.0, fract( p.y ) ); vec3 c = min( skyAt( r, 1.5 ), vec3( 6.0 ) ) * f * 0.7 + vec3( 0.5, 0.5, 0.48 ) * salt; gl_FragColor = vec4( c, clamp( 0.1 + f * 0.6 + salt, 0.0, 0.9 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, PANES.length); this.glass.frustumCulled = false; this.glass.renderOrder = 3; this.scene.add(this.glass); this.mend();
  }
  private readonly m4 = new THREE.Matrix4();
  mend() { PANES.forEach(({ a, b }, i) => this.glass.setMatrixAt(i, this.m4.makeScale(b[0] - a[0], b[1] - a[1], b[2] - a[2]).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2))); this.glass.instanceMatrix.needsUpdate = true; for (const d of this.doors.values()) d.visible = true; }
  shatter(i: number) { this.glass.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); this.glass.instanceMatrix.needsUpdate = true; }
  /** what moves by itself */
  update(dt: number) { this.t += dt; U.time.value = this.t; this.rotor.rotation.y += dt * this.spin * 30; this.tail.rotation.x += dt * this.spin * 60; this.rotor.visible = this.spin < 0.75; (this.blur.material as THREE.ShaderMaterial).uniforms.k.value = Math.max(0, this.spin - 0.3) * 1.3; }
  quality() { if (!LOW.on) { this.sun.shadow.mapSize.setScalar(this.tier > 1 ? 3072 : 2048); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.resize(); }
  resize() {
    const k = LOW.on ? STEPS[this.step][0] : [0.8, 1, 1.2][this.tier] * this.ease; this.r.setPixelRatio(Math.min(devicePixelRatio * (this.tier > 1 ? 1 : 1), k)); this.r.setSize(innerWidth, innerHeight, false); this.composer?.setSize(innerWidth, innerHeight, false);
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), q = Math.floor(s.y * (LOW.on ? 0.5 : this.tier > 1 ? 0.9 : 0.66)); this.scope.setSize(q, q); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
  }
  private readonly f = new THREE.Vector3(); private readonly sx = new THREE.Vector3(); private readonly sy = new THREE.Vector3(); private last = 0; private tick = 0; private slow = 0; private seen = 0; private held = 0;
  /** the sun's shadows, drawn round a place ahead of the eye, moved a whole texel at a time so they do not crawl */
  private shade() {
    const s = this.sun, c = this.cam, t = (NEAR * 2) / s.shadow.mapSize.x; c.getWorldDirection(this.f); this.f.y *= 0.3; this.f.multiplyScalar(NEAR * 0.55).add(c.position);
    this.sx.set(0, 1, 0).cross(SUN).normalize(); this.sy.copy(SUN).cross(this.sx).normalize(); const a = this.f.dot(this.sx), b = this.f.dot(this.sy), d = this.f.dot(SUN);
    this.f.set(0, 0, 0).addScaledVector(this.sx, Math.round(a / t) * t).addScaledVector(this.sy, Math.round(b / t) * t).addScaledVector(SUN, d); s.target.position.copy(this.f); s.position.copy(this.f).addScaledVector(SUN, 110); s.target.updateMatrixWorld(); s.updateMatrixWorld(); U.shC.value.copy(this.f);
  }
  render(menu = false) {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000), p = this.cam.position; this.sea.update(this.t, p);
    const e = this.cam.matrixWorld.elements, l = level(p) * 0.5 + level({ x: p.x - e[8] * 5, y: p.y - e[9] * 5, z: p.z - e[10] * 5 }) * 0.5, out = Math.abs(p.x) > 16 || p.y > 15 ? 0.42 : l, want = Math.min(2.6, Math.max(0.78, (0.6 / (out + 0.05)) ** 0.5)) * (1 - 0.42 * Math.max(0, -(e[8] * SUN.x + e[9] * SUN.y + e[10] * SUN.z)) ** 3 * Math.min(1, out * 2.5)); this.eyes += (want - this.eyes) * (menu ? 1 : 1 - Math.exp(-dt * 2.2)); this.r.toneMappingExposure = this.eyes * (LOW.on ? 0.88 : 1.0);
    this.settle(); if (!LOW.on) { this.shade(); if (this.tick++ % 2 === 0) this.r.shadowMap.needsUpdate = true; this.film.set('tick', (now / 1000) % 7); }
    if (this.scoping) { const was = this.unseen.map((o) => o.visible), tm = this.r.toneMapping; this.unseen.forEach((o) => (o.visible = false)); this.r.toneMapping = THREE.NoToneMapping; this.r.setRenderTarget(this.scope); this.r.clear(); this.r.render(this.scene, this.scam); this.r.setRenderTarget(null); this.r.toneMapping = tm; this.unseen.forEach((o, i) => (o.visible = was[i])); this.r.shadowMap.needsUpdate = false; }
    this.pace(now); if (LOW.on) { this.r.render(this.scene, this.cam); if (STEPS[this.step][1]) this.smooth!.run(this.r); } else this.composer.render(dt);   // (the size first: to change it after would wipe the picture just drawn)
    this.last = now;
  }
  /** a machine that cannot keep up gets a smaller picture, a step at a time */
  private lates = 0; private halves = 0; private whole = 0; private vain = 0; private tried: { step: number; mean: number } | null = null;
  /** a new beginning: what was slow while it was made ready says nothing of how it will run */
  anew() { this.half = false; this.slow = this.seen = this.lates = this.halves = 0; this.tried = null; this.from = performance.now() + 1200; }
  private from = 0;
  private pace(now: number) {
    const ms = now - this.last; if (ms > 250 || document.hidden || now < this.from) return; this.slow += ms; if (++this.seen < 50) return;
    const mean = this.slow / this.seen, was = this.ease; this.slow = this.seen = 0; const least = 0.6;
    if (LOW.on) {
      // a step down is tried and then judged: if the frames came no sooner for it, it is the processor that is late, and the picture gets its sharpness back
      const from = this.step, last = STEPS.length - 1, late = mean > (this.half ? 37 : 20), t = this.tried; this.tried = null;
      if (t && mean > t.mean * 0.92 && late) { this.step = t.step; this.vain = now + 45000; }
      else if (late && this.step < last && now > this.vain) { this.tried = { step: this.step, mean }; this.step = Math.min(last, this.step + (mean > 30 ? 2 : 1)); this.held = now + 20000 * 2 ** Math.min(4, this.fails++); }
      else if (late && !this.half && mean > 23) { if (++this.lates > 1) { this.half = true; this.lates = 0; this.whole = now + 15000 * 2 ** Math.min(4, this.halves++); } }
      else if (!late) {
        this.lates = 0; if (this.half) { if (now > this.whole) this.half = false; }   // (every so often sixty is tried again: what made it late may have passed)
        else if (mean < 17.3 && this.step > 0 && now > this.held) { this.step--; this.held = now + 20000 * 2 ** Math.min(4, this.fails); }
      }
      if (this.step !== from) { this.resize(); this.onPace(STEPS[this.step][0]); } return;
    } if (mean > 20.5 && this.ease > least) { this.ease = Math.max(least, this.ease - 0.1); this.held = now + 25000; } else if (mean < 17.4 && this.ease < 1 && now > this.held) { this.ease = Math.min(1, this.ease + 0.1); this.held = now + 25000; } if (this.ease !== was) { this.resize(); this.onPace(this.ease); }
  }
}
