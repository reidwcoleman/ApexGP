import * as THREE from 'three';
import { dress, U } from './look.ts';

/** The sculpted cast (tools/kitefall/cast.mjs) as skinned meshes sharing one painted material. */
export interface CastMeta {
  name: string;
  title: string;
  /** points in the near body (drawn with its painted picture) and in the far one (a colour at each point) */
  n: number;
  nf: number;
  lods: number[];
  bones: number[][];
  kite: [number, number];
  head: number;
}
/**
 * Outfits: the same sculpt in other cloth. Each one says what every colour of the original becomes (six slices of the colour wheel, so a coat
 * and its trousers stay different from each other), how bright and how strong, and whether the cloth turns to metal or its trim lights up.
 */
export interface Outfit { id: string; name: string; tier: number; hues: number[]; sat: number; lum: [number, number]; grey?: [number, number]; metal?: boolean; glow?: number }
export const OUTFITS: Outfit[] = [
  { id: '', name: 'Own colours', tier: 0, hues: [], sat: 1, lum: [0, 1] },
  { id: 'deep', name: 'Deepwater', tier: 1, hues: [0.58, 0.53, 0.47, 0.5, 0.6, 0.63], sat: 0.95, lum: [0, 0.96] },
  { id: 'rise', name: 'Sunrise', tier: 1, hues: [0.02, 0.09, 0.13, 0.96, 0.92, 0.05], sat: 1.05, lum: [0.03, 1] },
  { id: 'heath', name: 'Heather', tier: 1, hues: [0.8, 0.86, 0.91, 0.74, 0.78, 0.83], sat: 0.9, lum: [0.02, 1] },
  { id: 'moss', name: 'Mossback', tier: 2, hues: [0.08, 0.11, 0.24, 0.29, 0.34, 0.1], sat: 0.72, lum: [0, 0.9] },
  { id: 'chalk', name: 'Chalk and Signal', tier: 2, hues: [0.01, 0.1, 0.1, 0.1, 0.58, 0.01], sat: 0.22, lum: [0.5, 0.5], grey: [0.1, 0.1] },
  { id: 'night', name: 'Midnight Watch', tier: 3, hues: [0.62, 0.66, 0.7, 0.6, 0.64, 0.68], sat: 0.6, lum: [0, 0.42], glow: 0.5 },
  { id: 'gilt', name: 'Gilded', tier: 4, hues: [0.115, 0.125, 0.12, 0.11, 0.13, 0.12], sat: 0.8, lum: [0.1, 0.8], grey: [0.1, 0.3], metal: true },
];
/** a skin is a sculpt, or a sculpt in an outfit: 'juno', 'juno~night' */
export const skinOf = (skin: string) => { const [id, o] = skin.split('~'); return { id, outfit: OUTFITS.find((q) => q.id === (o ?? '')) ?? OUTFITS[0] }; };
function hsl(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-5) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1) + 1e-6), h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, Math.min(1, s), l];
}
function rgb(h: number, s: number, l: number): [number, number, number] {
  const f = (n: number) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}
/** the sculpt's own colours, cut again for an outfit */
function recut(c: Uint8Array, o: Outfit): Uint8Array {
  const out = new Uint8Array(c.length), memo = new Map<number, number>();
  for (let i = 0; i < c.length; i += 4) {
    const key = (c[i] << 24) | (c[i + 1] << 16) | (c[i + 2] << 8) | c[i + 3];
    let v = memo.get(key);
    if (v === undefined) {
      let mt = c[i + 3], q: [number, number, number] = [c[i] / 255, c[i + 1] / 255, c[i + 2] / 255];
      // skin and eyes are theirs to keep; cloth, leather, metal and lamps change
      if (mt !== 1 && mt !== 5) {
        const [h, s0, l0] = hsl(...q), plain = s0 < 0.16, l = o.lum[0] + l0 * o.lum[1];
        if (o.metal) { q = mt === 0 ? rgb(o.hues[Math.floor(h * 6) % 6], plain ? 0.55 : o.sat, 0.22 + l0 * 0.5) : rgb(0.07, 0.4, l0 * 0.5); if (mt === 0) mt = 3; }
        else if (plain) q = rgb(o.grey?.[0] ?? o.hues[0], o.grey?.[1] ?? 0.1, l);
        else {
          q = rgb(o.hues[Math.floor(h * 6) % 6], Math.min(1, s0 * o.sat + (o.id === 'chalk' && s0 > 0.55 ? 0.6 : 0)), o.id === 'chalk' && s0 > 0.55 ? 0.46 : l);
          // the brightest trim of a night outfit is lit from inside
          if (o.glow && mt === 0 && s0 > 0.5 && l0 > o.glow) (q = rgb(0.5, 0.9, 0.56)), (mt = 4);
        }
      }
      v = ((Math.round(q[0] * 255) << 24) | (Math.round(q[1] * 255) << 16) | (Math.round(q[2] * 255) << 8) | mt) >>> 0;
      memo.set(key, v);
    }
    out[i] = v >>> 24; out[i + 1] = (v >>> 16) & 255; out[i + 2] = (v >>> 8) & 255; out[i + 3] = v & 255;
  }
  return out;
}
/** the eight sailors everybody starts with; only these have outfits */
export const FIRST = ['marlow', 'juno', 'brine', 'tansy', 'wick', 'gull', 'hush', 'reed'];
interface Skin { near: THREE.BufferGeometry[]; far: THREE.BufferGeometry; map: THREE.Texture; bump: THREE.Texture | null }
interface CastFile { names: string[]; parents: number[]; scale: number; cast: Record<string, CastMeta> }
export class Cast {
  file!: CastFile;
  private geo = new Map<string, Skin>();
  /** a small machine: half-size pictures, and no fine relief */
  lean = false;
  /** hands a picture to the graphics chip now, rather than in the middle of a fight */
  warm: (t: THREE.Texture) => void = () => {};
  private inv = new Map<string, THREE.Matrix4[]>();
  private base = '';
  async index(base: string) {
    this.base = base + 'cast2/';
    this.file = await fetch(this.base + 'cast.json').then((r) => r.json());
  }
  /** everybody: the eight who were always here, then the sixteen there are to win */
  get ids() {
    const all = Object.keys(this.file.cast);
    return [...FIRST.filter((q) => all.includes(q)), ...all.filter((q) => !FIRST.includes(q))];
  }
  /** the ones whose sculpts have arrived */
  get ready() {
    return this.ids.filter((q) => this.geo.has(q));
  }
  private wait: Promise<void> | null = null;
  /** fetch the rest, one after another, while the quay is on screen */
  all(): Promise<void> {
    return (this.wait ??= (async () => { for (const id of this.ids) await this.load(id).catch(() => {}); })());
  }
  /** what to stand in for somebody whose sculpt hasn't come yet */
  private got(skin: string) {
    const id = skinOf(skin).id;
    return this.geo.has(id) ? id : FIRST.find((q) => this.geo.has(q)) ?? this.ids[0];
  }
  meta(skin: string) {
    return this.file.cast[skinOf(skin).id] ?? this.file.cast[this.ids[0]];
  }
  /** has this skin's sculpt arrived? */
  has(skin: string) {
    return this.geo.has(skinOf(skin).id);
  }
  /** every skin there is to wear: each sculpt, in each outfit */
  get skins() {
    return this.ids.flatMap((id) => (FIRST.includes(id) ? OUTFITS.map((o) => (o.id ? `${id}~${o.id}` : id)) : [id]));
  }
  private cut = new Map<string, THREE.BufferGeometry>();
  /** the far body in an outfit's colours (near ones are recoloured as they're drawn) */
  private farOf(skin: string): THREE.BufferGeometry {
    const { outfit } = skinOf(skin), id = this.got(skin), base = this.geo.get(id)!.far;
    if (!outfit.id) return base;
    const key = id + '~' + outfit.id;
    let g = this.cut.get(key);
    if (!g) {
      g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, k === 'aSkin' ? new THREE.BufferAttribute(recut(a.array as Uint8Array, outfit), 4, true) : a);
      g.setIndex(base.index);
      g.boundingSphere = base.boundingSphere;
      this.cut.set(key, g);
    }
    return g;
  }
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private matOf(skin: string): THREE.MeshStandardMaterial {
    const { outfit } = skinOf(skin), id = this.got(skin), key = id + '~' + outfit.id, k = this.geo.get(id)!;
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, (m = paintedMaterial(k.map, k.bump, outfit)));
    return m;
  }
  private loading = new Map<string, Promise<void>>();
  load(id: string): Promise<void> {
    let q = this.loading.get(id);
    if (!q) this.loading.set(id, (q = this.fetch(id)));
    return q;
  }
  private async fetch(id: string) {
    if (this.geo.has(id)) return;
    const m = this.file.cast[id], pic = (e: string) => fetch(this.base + id + e + '.webp').then((r) => { if (!r.ok) throw new Error(id + e + ' ' + r.status); return r.blob(); }).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(this.lean ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' as const } : {}) }));
    const [buf, col, rel] = await Promise.all([fetch(this.base + id + '.bin').then((r) => r.arrayBuffer()), pic('_c'), this.lean ? null : pic('_n')]);
    if (this.geo.has(id)) return;
    let o = 0;
    const at = (bytes: number) => ((o += bytes), o - bytes), k = this.file.scale / 32767, ball = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
    const body = (n: number, near: boolean) => {
      const p16 = new Int16Array(buf, at(n * 6), n * 3), n8 = new Int8Array(buf, at(n * 4), n * 4), mid = at(n * 4), si = new Uint8Array(buf, at(n * 4), n * 4), sw = new Uint8Array(buf, at(n * 4), n * 4), pos = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) pos[i] = p16[i] * k;
      const A: Record<string, THREE.BufferAttribute> = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(n8, 4, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
      if (near) {
        const mt = new Uint8Array(n);
        for (let i = 0; i < n; i++) mt[i] = n8[i * 4 + 3];
        A.aUv = new THREE.BufferAttribute(new Uint16Array(buf, mid, n * 2), 2, true);
        A.aMt = new THREE.BufferAttribute(mt, 1);
      } else A.aSkin = new THREE.BufferAttribute(new Uint8Array(buf, mid, n * 4), 4, true);
      return A;
    };
    // (each block is 22 bytes a point: an odd number of points leaves the next one's two-byte numbers where they may still be read)
    const N = body(m.n, true), F = body(m.nf, false);
    o = Math.ceil(o / 4) * 4;
    const [g0, g1, far] = m.lods.map((l, i) => {
      const g = new THREE.BufferGeometry();
      for (const [a, b] of Object.entries(i < 2 ? N : F)) g.setAttribute(a, b);
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at(l * 2), l), 1));
      g.boundingSphere = ball;
      return g;
    });
    const tex = (b: ImageBitmap) => {
      const t = new THREE.Texture(b);
      t.flipY = false;
      t.colorSpace = THREE.NoColorSpace;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = this.lean ? 2 : 4;
      t.needsUpdate = true;
      // (once the chip has it, the copy here can go)
      t.onUpdate = () => { b.close(); t.onUpdate = null; };
      this.warm(t);
      return t;
    };
    this.geo.set(id, { near: [g0, g1], far, map: tex(col), bump: rel && tex(rel) });
    const W: THREE.Matrix4[] = [];
    m.bones.forEach((b, i) => {
      const l = new THREE.Matrix4().compose(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Quaternion(b[3], b[4], b[5], b[6]), new THREE.Vector3(1, 1, 1));
      W.push(this.file.parents[i] >= 0 ? W[this.file.parents[i]].clone().multiply(l) : l);
    });
    this.inv.set(id, W.map((w) => w.invert()));
  }
  /** a body: one skeleton, three levels of detail */
  body(skin: string): { root: THREE.Group; bones: Record<string, THREE.Bone>; meshes: THREE.SkinnedMesh[]; skeleton: THREE.Skeleton; meta: CastMeta } {
    const id = this.got(skin), m = this.file.cast[id], root = new THREE.Group(), list = m.bones.map((b, i) => {
      const o = new THREE.Bone();
      o.name = this.file.names[i];
      o.position.set(b[0], b[1], b[2]);
      o.quaternion.set(b[3], b[4], b[5], b[6]);
      return o;
    });
    list.forEach((b, i) => (this.file.parents[i] >= 0 ? list[this.file.parents[i]].add(b) : root.add(b)));
    const sk = new THREE.Skeleton(list, this.inv.get(id)!), near = this.matOf(skin), q = this.geo.get(id)!;
    const meshes = [...q.near, this.farOf(skin)].map((g, i) => {
      const o = new THREE.SkinnedMesh(g, i < 2 ? near : castMaterial());
      o.bind(sk, new THREE.Matrix4());
      o.frustumCulled = false;
      o.castShadow = i < 2;
      o.receiveShadow = true;
      o.visible = i === 0;
      o.boundingSphere = g.boundingSphere!.clone();
      root.add(o);
      return o;
    });
    const bones: Record<string, THREE.Bone> = {};
    for (const b of list) bones[b.name.replace('Bip01_', '')] = b;
    return { root, bones, meshes, skeleton: sk, meta: m };
  }
}
let mat: THREE.MeshStandardMaterial | null = null;
/** what each stuff does with the light: cloth 0, skin 1, leather 2, metal 3, glow 4, eyes 5 */
const STUFF = `
      // somebody right up against the camera melts away, so they're never a wall of coat
      { float nd = distance( vW, cameraPosition ); if ( nd < 1.05 ) { float dz = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ); if ( dz > smoothstep( 0.4, 1.05, nd ) ) discard; } }
      vec3 an = abs( normalize( vBn ) ); vec2 cuv = an.z > an.x && an.z > an.y ? vBp.xy : an.x > an.y ? vBp.zy : vBp.xz;
      float fine = texture( uTexC, vec3( cuv * 9.0, mt == 2.0 ? 16.0 : 6.0 ) ).g * 2.0;
      vec3 vd = normalize( vViewPosition ); float fr = pow( 1.0 - max( dot( normal, vd ), 0.0 ), 3.0 );
      vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
      diffuseColor.rgb = bc;
      if ( mt < 0.5 ) { diffuseColor.rgb *= mix( 1.0, fine, 0.2 ); roughnessFactor = 0.9; totalEmissiveRadiance += bc * ( 0.05 + fr * 0.1 ); }
      else if ( mt < 1.5 ) { roughnessFactor = 0.48; totalEmissiveRadiance += bc * ( vec3( 0.16, 0.12, 0.11 ) + vec3( 0.55, 0.16, 0.1 ) * fr * 0.6 ); }
      else if ( mt < 2.5 ) { diffuseColor.rgb *= mix( 1.0, fine, 0.22 ); roughnessFactor = 0.46; }
      else if ( mt < 3.5 ) { diffuseColor.rgb *= mix( 1.0, fine, 0.3 ); roughnessFactor = 0.3; metalnessFactor = 0.62; totalEmissiveRadiance += bc * 0.1; }
      else if ( mt < 4.5 ) { totalEmissiveRadiance += bc * ( 3.2 + 0.7 * sin( uTime * 7.0 ) * sin( uTime * 3.1 ) ); }
      else { roughnessFactor = 0.1; totalEmissiveRadiance += bc * 0.2; }
      // a rim from the sky, so people read against the land
      totalEmissiveRadiance += ( bc * 0.6 + 0.1 ) * fr * max( dot( normal, up ) * 0.5 + 0.5, 0.0 ) * vec3( 0.75, 0.9, 1.15 ) * 0.55 * ( mt < 3.5 ? 1.0 : 0.0 );`;
const ARR = 'precision highp sampler2DArray; uniform sampler2DArray uTexC; uniform sampler2DArray uTexN;';
/** for the far body: a colour at each point */
export function castMaterial(): THREE.MeshStandardMaterial {
  return (mat ??= dress(new THREE.MeshStandardMaterial({ roughness: 0.8 }), {
    key: 'cast',
    vertHead: 'attribute vec4 aSkin; varying vec4 vSk; varying vec3 vBp; varying vec3 vBn; uniform float uFlash;',
    vert: 'vSk = aSkin; vBp = position; vBn = normal;',
    fragHead: 'varying vec4 vSk; varying vec3 vBp; varying vec3 vBn; ' + ARR,
    frag: 'float mt = floor( vSk.a * 255.0 + 0.5 ); vec3 bc = pow( vSk.rgb, vec3( 2.2 ) );' + STUFF,
  }));
}
/** for the near one: its painted picture, the fine relief of the sculpt it was thinned from, and its colours cut again for an outfit (recut(), done by the chip) */
function paintedMaterial(map: THREE.Texture, bump: THREE.Texture | null, o: Outfit): THREE.MeshStandardMaterial {
  const chalk = o.id === 'chalk', cut = !!o.id;
  return dress(new THREE.MeshStandardMaterial({ roughness: 0.8 }), {
    key: 'body' + (bump ? 'n' : '') + (cut ? 'o' : ''),
    uniforms: {
      uSk: { value: map }, uSn: { value: bump }, uHue: { value: cut ? o.hues : [0, 0, 0, 0, 0, 0] },
      uCut: { value: new THREE.Vector4(o.sat, o.lum[0], o.lum[1], o.glow ?? 0) }, uGrey: { value: new THREE.Vector4(o.grey?.[0] ?? o.hues[0] ?? 0, o.grey?.[1] ?? 0.1, o.metal ? 1 : 0, chalk ? 1 : 0) },
    },
    vertHead: 'attribute vec2 aUv; attribute float aMt; varying vec2 vUu; varying float vMt; varying vec3 vBp; varying vec3 vBn; varying mat3 vTurn;',
    vert: 'vUu = aUv; vMt = aMt; vBp = position; vBn = normal; vTurn = normalMatrix * mat3( bindMatrixInverse * skinMatrix * bindMatrix );',
    fragHead: `varying vec2 vUu; varying float vMt; varying vec3 vBp; varying vec3 vBn; varying mat3 vTurn; uniform sampler2D uSk; uniform sampler2D uSn; ${ARR}
      ${cut ? `uniform float uHue[ 6 ]; uniform vec4 uCut; uniform vec4 uGrey;
      vec3 hslOf( vec3 c ) { float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) ), l = ( mx + mn ) * 0.5, d = mx - mn; if ( d < 1e-4 ) return vec3( 0.0, 0.0, l );
        float h = mx == c.r ? mod( ( c.g - c.b ) / d + 6.0, 6.0 ) : mx == c.g ? ( c.b - c.r ) / d + 2.0 : ( c.r - c.g ) / d + 4.0; return vec3( h / 6.0, min( 1.0, d / ( 1.0 - abs( 2.0 * l - 1.0 ) + 1e-5 ) ), l ); }
      vec3 rgbOf( float h, float s, float l ) { vec3 k = mod( vec3( 0.0, 8.0, 4.0 ) + h * 12.0, 12.0 ); return l - s * min( l, 1.0 - l ) * max( vec3( -1.0 ), min( min( k - 3.0, 9.0 - k ), vec3( 1.0 ) ) ); }` : ''}`,
    frag: `
      float mt = floor( vMt + 0.5 ); vec3 sc = texture2D( uSk, vUu ).rgb;
      ${bump ? 'normal = normalize( vTurn * ( texture2D( uSn, vUu ).xyz * 2.0 - 1.0 ) );' : ''}
      ${cut ? `if ( mt != 1.0 && mt != 5.0 ) {
        vec3 hs = hslOf( sc ); float hu = uHue[ int( mod( floor( hs.x * 6.0 ), 6.0 ) ) ]; bool plain = hs.y < 0.16; float l = uCut.y + hs.z * uCut.z; float bold = uGrey.w * smoothstep( 0.48, 0.64, hs.y );
        if ( uGrey.z > 0.5 ) { sc = mt < 0.5 ? rgbOf( hu, plain ? 0.55 : uCut.x, 0.22 + hs.z * 0.5 ) : rgbOf( 0.07, 0.4, hs.z * 0.5 ); if ( mt < 0.5 ) mt = 3.0; }
        else if ( plain ) sc = rgbOf( uGrey.x, uGrey.y, l );
        else { sc = rgbOf( hu, min( 1.0, hs.y * uCut.x + bold * 0.6 ), mix( l, 0.46 * ( 0.4 + hs.z * 1.2 ), bold ) ); if ( uCut.w > 0.0 && mt < 0.5 ) { float g = smoothstep( 0.54, 0.68, hs.y ) * smoothstep( uCut.w - 0.05, uCut.w + 0.06, hs.z ); sc = mix( sc, rgbOf( 0.5, 0.9, 0.56 ), g ); if ( g > 0.6 ) mt = 4.0; } }
      }` : ''}
      vec3 bc = pow( sc, vec3( 2.2 ) );` + STUFF,
  });
}
void U;
