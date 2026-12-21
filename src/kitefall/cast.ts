import * as THREE from 'three';
import { dress, U } from './look.ts';

/** The sculpted cast (tools/kitefall/cast.mjs) as skinned meshes sharing one painted material. */
export interface CastMeta {
  name: string;
  title: string;
  n: number;
  lods: number[];
  bones: number[][];
  kite: [number, number];
  head: number;
}
interface CastFile { names: string[]; parents: number[]; scale: number; cast: Record<string, CastMeta> }
export class Cast {
  file!: CastFile;
  private geo = new Map<string, THREE.BufferGeometry[]>();
  private inv = new Map<string, THREE.Matrix4[]>();
  private base = '';
  async index(base: string) {
    this.base = base + 'cast/';
    this.file = await fetch(this.base + 'cast.json').then((r) => r.json());
  }
  get ids() {
    return Object.keys(this.file.cast);
  }
  meta(id: string) {
    return this.file.cast[id];
  }
  async load(id: string) {
    if (this.geo.has(id)) return;
    const m = this.file.cast[id], buf = await fetch(this.base + id + '.bin').then((r) => r.arrayBuffer()), n = m.n;
    let o = 0;
    const at = (bytes: number) => ((o += bytes), o - bytes);
    const p16 = new Int16Array(buf, at(n * 6), n * 3), n8 = new Int8Array(buf, at(n * 4), n * 4), c8 = new Uint8Array(buf, at(n * 4), n * 4), si = new Uint8Array(buf, at(n * 4), n * 4), sw = new Uint8Array(buf, at(n * 4), n * 4);
    o = Math.ceil(o / 4) * 4;
    const pos = new Float32Array(n * 3), k = this.file.scale / 32767;
    for (let i = 0; i < n * 3; i++) pos[i] = p16[i] * k;
    const A = {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(n8, 4, true), aSkin: new THREE.BufferAttribute(c8, 4, true),
      skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true),
    };
    const gs = m.lods.map((l) => {
      const g = new THREE.BufferGeometry();
      for (const [a, b] of Object.entries(A)) g.setAttribute(a, b);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, at(l * 4), l), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
      return g;
    });
    this.geo.set(id, gs);
    const W: THREE.Matrix4[] = [];
    m.bones.forEach((b, i) => {
      const l = new THREE.Matrix4().compose(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Quaternion(b[3], b[4], b[5], b[6]), new THREE.Vector3(1, 1, 1));
      W.push(this.file.parents[i] >= 0 ? W[this.file.parents[i]].clone().multiply(l) : l);
    });
    this.inv.set(id, W.map((w) => w.invert()));
  }
  /** a body: one skeleton, three levels of detail */
  body(id: string): { root: THREE.Group; bones: Record<string, THREE.Bone>; meshes: THREE.SkinnedMesh[]; skeleton: THREE.Skeleton; meta: CastMeta } {
    const m = this.file.cast[id], root = new THREE.Group(), list = m.bones.map((b, i) => {
      const o = new THREE.Bone();
      o.name = this.file.names[i];
      o.position.set(b[0], b[1], b[2]);
      o.quaternion.set(b[3], b[4], b[5], b[6]);
      return o;
    });
    list.forEach((b, i) => (this.file.parents[i] >= 0 ? list[this.file.parents[i]].add(b) : root.add(b)));
    const sk = new THREE.Skeleton(list, this.inv.get(id)!), mat = castMaterial();
    const meshes = this.geo.get(id)!.map((g, i) => {
      const o = new THREE.SkinnedMesh(g, mat);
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
/** cloth 0, skin 1, leather 2, metal 3, glow 4, eyes 5 */
export function castMaterial(): THREE.MeshStandardMaterial {
  if (mat) return mat;
  mat = dress(new THREE.MeshStandardMaterial({ roughness: 0.8 }), {
    key: 'cast',
    vertHead: 'attribute vec4 aSkin; varying vec4 vSk; varying vec3 vBp; varying vec3 vBn; uniform float uFlash;',
    vert: 'vSk = aSkin; vBp = position; vBn = normal;',
    fragHead: 'varying vec4 vSk; varying vec3 vBp; varying vec3 vBn; precision highp sampler2DArray; uniform sampler2DArray uTexC; uniform sampler2DArray uTexN;',
    uniforms: {},
    frag: `
      // somebody right up against the camera melts away, so they're never a wall of coat
      { float nd = distance( vW, cameraPosition ); if ( nd < 1.05 ) { float dz = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ); if ( dz > smoothstep( 0.4, 1.05, nd ) ) discard; } }
      float mt = floor( vSk.a * 255.0 + 0.5 ); vec3 bc = pow( vSk.rgb, vec3( 2.2 ) );
      vec3 an = abs( normalize( vBn ) ); vec2 cuv = an.z > an.x && an.z > an.y ? vBp.xy : an.x > an.y ? vBp.zy : vBp.xz;
      float wv = texture( uTexC, vec3( cuv * 2.1, 16.0 ) ).g * 2.0; float fine = texture( uTexC, vec3( cuv * 9.0, mt == 2.0 ? 16.0 : 6.0 ) ).g * 2.0;
      vec3 vd = normalize( vViewPosition ); float fr = pow( 1.0 - max( dot( normal, vd ), 0.0 ), 3.0 );
      vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
      diffuseColor.rgb = bc;
      if ( mt < 0.5 ) { diffuseColor.rgb *= mix( 1.0, wv, 0.3 ) * mix( 1.0, fine, 0.16 ); roughnessFactor = 0.92; }
      else if ( mt < 1.5 ) { roughnessFactor = 0.52; totalEmissiveRadiance += bc * vec3( 0.5, 0.1, 0.05 ) * ( 0.12 + fr * 0.6 ); }
      else if ( mt < 2.5 ) { diffuseColor.rgb *= mix( 1.0, wv, 0.5 ); roughnessFactor = 0.5; }
      else if ( mt < 3.5 ) { diffuseColor.rgb *= mix( 1.0, wv, 0.5 ); roughnessFactor = 0.34; metalnessFactor = 0.75; }
      else if ( mt < 4.5 ) { totalEmissiveRadiance += bc * ( 3.2 + 0.7 * sin( uTime * 7.0 ) * sin( uTime * 3.1 ) ); }
      else { roughnessFactor = 0.12; totalEmissiveRadiance += bc * 0.16; }
      // a rim from the sky, so people read against the land
      totalEmissiveRadiance += ( bc * 0.6 + 0.1 ) * fr * max( dot( normal, up ) * 0.5 + 0.5, 0.0 ) * vec3( 0.75, 0.9, 1.15 ) * 0.55 * ( mt < 3.5 ? 1.0 : 0.0 );`,
  });
  return mat;
}
void U;
