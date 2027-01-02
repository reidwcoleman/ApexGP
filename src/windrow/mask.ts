import * as THREE from 'three';
import { U } from './light';
import { CELL, GRID, HALF, LAWNS, Land, MASK, clamp, lawnAt, tall } from './world';

/**
 * What the mower has done. Three pictures of the whole garden on the graphics card (how short, which way it leans, how many clippings lie there; 4 cm
 * to the dot) and a coarser grid here that counts. Every pass is also kept as a list of strokes, so a mown garden can be saved and played back.
 */
const quadGeo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 400 * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(4 * 400 * 4), 4).setUsage(THREE.DynamicDrawUsage)); const I = new Uint16Array(6 * 400); for (let i = 0; i < 400; i++) I.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };
const VS = /* glsl */`attribute vec4 aD; varying vec4 vD; varying vec2 vP; void main(){ vD=aD; vP=position.xy; gl_Position=vec4(position.xy/${HALF.toFixed(1)},0.,1.); }`;
const HASH = 'float h1(vec2 p){ return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453); }';
class Brush { geo = quadGeo(); n = 0; scene = new THREE.Scene(); constructor(public mat: THREE.ShaderMaterial) { const m = new THREE.Mesh(this.geo, mat); m.frustumCulled = false; this.scene.add(m); }
  quad(p: number[], d: number[][]) { if (this.n >= 400) return; const P = this.geo.attributes.position as THREE.BufferAttribute, D = this.geo.attributes.aD as THREE.BufferAttribute, k = this.n++ * 4; for (let i = 0; i < 4; i++) { P.setXYZ(k + i, p[i * 2], p[i * 2 + 1], 0); D.setXYZW(k + i, d[i][0], d[i][1], d[i][2], d[i][3]); } }
  flush(r: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget, c: THREE.Camera) { if (!this.n) return; this.geo.setDrawRange(0, this.n * 6); this.geo.attributes.position.needsUpdate = this.geo.attributes.aD.needsUpdate = true; r.setRenderTarget(t); r.render(this.scene, c); this.n = 0; } }
/** x, z, heading, cutting height in cm (0 = blades off) */
export type Stroke = [number, number, number, number];
/** the count of what grows, if somebody has done it already */ export interface Counted { grid: Uint8Array<ArrayBuffer>; total: number[] }
export const DECK = { half: .685, front: .14, back: -.62, chute: .80 };
export class Mask {
  short!: THREE.WebGLRenderTarget; lean!: THREE.WebGLRenderTarget; clips!: THREE.WebGLRenderTarget; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private cutB: Brush; private leanB: Brush; private clipB: Brush; private mulch: Brush;
  grid = new Uint8Array(GRID * GRID); /* 0 nothing grows, otherwise the lawn + 1, and 128 once it is cut */ total = [0, 0, 0, 0, 0]; done = [0, 0, 0, 0, 0]; strokes: Stroke[] = []; /** square metres ever cut */ area = 0; private prev: { x: number; z: number; h: number } | null = null; private wheel: { x: number; z: number; h: number } | null = null;
  hooks: { cell?: (x: number, z: number) => void } = {};
  constructor(private r: THREE.WebGLRenderer, private land: Land, size = MASK, private ready?: Counted) { this.short = this.rt(size, THREE.RedFormat); this.lean = this.rt(size, THREE.RGBAFormat); this.clips = this.rt(size / 2, THREE.RedFormat);
    const M = (frag: string, o: Partial<THREE.ShaderMaterialParameters>) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec4 vD; varying vec2 vP;' + HASH + `void main(){ ${frag} }`, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o });
    // aD for the cut: how far across (-1..1), height, lean
    this.cutB = new Brush(M('float e=1.-abs(vD.x); if(e*.685<h1(vP*55.)*.022)discard; gl_FragColor=vec4(vD.y+(h1(vP*31.)-.5)*.006);', { blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.leanB = new Brush(M('float w=.5+.5*sin(vD.x*9.); if(1.-abs(vD.x)<h1(vP*55.)*.03)discard; gl_FragColor=vec4(vD.yz*(.86+.14*w)*.5+.5,vD.w,1.);', { blending: THREE.NoBlending }));
    this.clipB = new Brush(M('float e=exp(-vD.x*vD.x*2.2); gl_FragColor=vec4(vD.y*e*(.35+1.3*h1(vP*9.)*h1(vP*2.7+7.)+.3*h1(vP*24.)));', { blending: THREE.AdditiveBlending }));
    this.mulch = new Brush(M('gl_FragColor=vec4(.55);', { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }));
    U.uCutH.value = this.short.texture; U.uCutD.value = this.lean.texture; U.uClip.value = this.clips.texture; this.fill();
  }
  private rt(n: number, format: THREE.PixelFormat) { const t = new THREE.WebGLRenderTarget(n, n, { format, type: THREE.UnsignedByteType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false }); t.texture.minFilter = THREE.LinearFilter; return t; }
  private fill() { if (this.ready) { this.grid = this.ready.grid; this.total = this.ready.total; this.clear(); return; } const L = this.land; for (let j = 0, i = 0; j < GRID; j++) for (let k = 0; k < GRID; k++, i++) { const x = -HALF + (k + .5) * CELL, z = -HALF + (j + .5) * CELL, g = L.grass(x, z); if (g < .02) continue; const q = lawnAt(x, z); this.grid[i] = q + 1; /* the last hand's breadth along a wall or a trunk is nobody's fault */ if (q && g > .16) this.total[q]++; else if (q) this.grid[i] = 1; } this.clear(); }
  /** unmown again, to look at; the count stays */
  blank() { const k = this.grid.slice(), d = [...this.done], s = this.strokes, a = this.area; this.strokes = []; this.clear(); this.grid.set(k); this.done = d; this.strokes = s; this.area = a; }
  clear() { const r = this.r, old = r.getRenderTarget(), c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); for (const [t, col, al] of [[this.short, 0xffffff, 1], [this.lean, 0x808000, 1], [this.clips, 0, 0]] as const) { r.setRenderTarget(t); r.setClearColor(new THREE.Color().setHex(col, THREE.LinearSRGBColorSpace), al); r.clear(true, false, false); } r.setClearColor(c, a); r.setRenderTarget(old); for (let i = 0; i < this.grid.length; i++) this.grid[i] &= 127; this.done.fill(0); this.strokes = []; this.area = 0; this.lift(); }
  /** the next stroke does not join on to the last */
  lift() { this.prev = this.wheel = null; }
  /** the mower is at x, z (middle of the rear axle), heading h (0 = south, and +side is its left, as in the model: it faces +z). cm: cutting height, 0 when the blades are still. Returns how much grass just went through the deck, in cubic metres of standing grass */
  step(x: number, z: number, h: number, cm: number, count = true, keep = true): number {
    const w = this.wheel, s = Math.sin(h), c = Math.cos(h), at = (px: number, pz: number, H: number, side: number, fwd: number): [number, number] => [px + Math.sin(H) * fwd + Math.cos(H) * side, pz + Math.cos(H) * fwd - Math.sin(H) * side];
    if (w && Math.hypot(x - w.x, z - w.z) < .11 && Math.abs(h - w.h) < .03) return 0; let got = 0; const back = w ? (x - w.x) * s + (z - w.z) * c < 0 : false, sg = back ? -1 : 1;
    if (w && Math.hypot(x - w.x, z - w.z) < 1) {
      if (cm > 0 && this.prev) { const p = this.prev, F = .74 + DECK.front, K = DECK.half; // the deck hangs under the middle of the machine
        const [ax, az] = at(p.x, p.z, p.h, -K, back ? F - .6 : F - .1), [bx, bz] = at(p.x, p.z, p.h, K, back ? F - .6 : F - .1), [ex, ez] = at(x, z, h, -K, back ? F - .66 : F), [fx, fz] = at(x, z, h, K, back ? F - .66 : F), H = cm / 100 / .6, L = [s * .92 * sg, c * .92 * sg];
        this.cutB.quad([ax, az, bx, bz, ex, ez, fx, fz], [-1, 1, -1, 1].map((q) => [q, H, 0, 0])); this.leanB.quad([ax, az, bx, bz, ex, ez, fx, fz], [-1, 1, -1, 1].map((q) => [q, L[0], L[1], 0])); this.mulch.quad([ax, az, bx, bz, ex, ez, fx, fz], [0, 0, 0, 0].map(() => [0, 0, 0, 0]));
        if (count) got = this.count([ax, az, bx, bz, fx, fz, ex, ez], cm / 100);
        if (got > 0 || (!count && cm > 0)) { const a = count ? clamp(got * 14, 0, .8) : .22, q = .62, [gx, gz] = at(p.x, p.z, p.h, -K - .05, F - .30), [hx, hz] = at(p.x, p.z, p.h, -K - .05 - q * 1.5, F - .5), [ix, iz] = at(x, z, h, -K - .05, F - .30), [jx, jz] = at(x, z, h, -K - .05 - q * 1.5, F - .5); this.clipB.quad([gx, gz, hx, hz, ix, iz, jx, jz], [-1, 1.5, -1, 1.5].map((e) => [e, a, 0, 0])); }
      }
      // wheels lay the grass over, tall or short
      for (const [side, fw, half] of [[-.43, 0, .125], [.43, 0, .125], [-.40, 1.27, .075], [.40, 1.27, .075]] as const) { if (fw > 0 && cm > 0 && !back) continue; const [ax, az] = at(w.x, w.z, w.h, side - half, fw - .05), [bx, bz] = at(w.x, w.z, w.h, side + half, fw - .05), [ex, ez] = at(x, z, h, side - half, fw), [fx, fz] = at(x, z, h, side + half, fw); this.leanB.quad([ax, az, bx, bz, ex, ez, fx, fz], [-.8, .8, -.8, .8].map((q) => [q, s * sg * .97, c * sg * .97, .8])); }
      if (keep) this.strokes.push([x, z, h, cm]);
    } else if (keep) this.strokes.push([x, z, h, -1]); // a jump
    this.wheel = { x, z, h }; this.prev = cm > 0 ? { x, z, h } : null; return got;
  }
  /** counts the cells in a four-cornered patch */
  private count(q: number[], cut: number) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < 8; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); } const a = Math.max(0, Math.floor((x0 + HALF) / CELL)), b = Math.min(GRID - 1, Math.ceil((x1 + HALF) / CELL)), c = Math.max(0, Math.floor((z0 + HALF) / CELL)), d = Math.min(GRID - 1, Math.ceil((z1 + HALF) / CELL)); let n = 0;
    for (let j = c; j <= d; j++) for (let k = a; k <= b; k++) { const i = j * GRID + k, v = this.grid[i]; if (!v || v & 128) continue; const x = -HALF + (k + .5) * CELL, z = -HALF + (j + .5) * CELL; let neg = false, pos = false; for (let e = 0; e < 8; e += 2) { const f = (e + 2) % 8, t = (q[f] - q[e]) * (z - q[e + 1]) - (q[f + 1] - q[e + 1]) * (x - q[e]); if (t < 0) neg = true; else pos = true; } if (neg && pos) continue; this.grid[i] = v | 128; const l = v - 1; if (l) this.done[l]++; this.area += CELL * CELL; n += CELL * CELL * Math.max(0, tall(x, z, 9)[0] - cut); this.hooks.cell?.(x, z); } return n; }
  /** paints what was asked for since the last frame */
  flush() { const r = this.r, old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; this.cutB.flush(r, this.short, this.cam); this.leanB.flush(r, this.lean, this.cam); this.mulch.flush(r, this.clips, this.cam); this.clipB.flush(r, this.clips, this.cam); r.setRenderTarget(old); r.autoClear = auto; }
  get room() { return 90 - Math.max(this.cutB.n, Math.ceil(this.leanB.n / 5), this.clipB.n); }
  part(l: number) { return this.total[l] ? Math.min(1, this.done[l] / this.total[l]) : 0; }
  /** plays saved strokes back on to the pictures, a handful a frame: call until it returns true */
  *replay(S: Stroke[], count: boolean) { this.lift(); let n = 0; for (const s of S) { if (s[3] < 0) { this.lift(); this.step(s[0], s[1], s[2], 0, false, count); } else this.step(s[0], s[1], s[2], s[3], count, count); if (++n % 70 === 0) { this.flush(); yield n; } } this.flush(); this.lift(); }
}
export const lawnName = (l: number) => LAWNS[l - 1]?.name ?? '';
