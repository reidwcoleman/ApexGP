import * as THREE from 'three';
import { Person, type PeopleKit } from '../../people/Humans';
import { loadAvatar, type RbAvatar } from '../../people/rocketbox';
import { litePeople } from '../assets/kit';
import { noFarShadow } from './sky';
import { shared } from '../render/kitMaterial';
import { SKIN_LIGHT } from '../render/skin';
import { CLOSE_PARS, UNTUCKED, wearOf, type Wear } from '../render/people';
import { NOISE_GLSL } from '../../people/shading';
import { L, L_GLSL, SHADOW_GLSL, LITE } from '../lite/lite';
import type { CityMap } from './map';
import type { CollisionWorld } from '../physics/collide';
import { CAST, BEACHED, BUILDERS, EVERYBODY, PLAIN, HATS, isWoman, whoIsHere } from './cast';

/**
 * The city's people beyond the few dozen real ones (game/peds.ts). Everybody here is an instance: each body's clips are
 * played once at the start into a texture of bone matrices, and the vertex shader reads its pose out of that, so a
 * hundred and seventy people are a couple of dozen draws and hardly any script. They walk the pavements, or have a
 * place (a spot: a café chair, a towel, a dance floor). Come close, aim at one or blow something up, and the ones
 * concerned step out of the crowd as real people wearing the same clothes; walk away and they melt back in.
 */

const CLIPS = ['idle', 'talk', 'listen', 'walk', 'jog', 'run', 'sit', 'dance', 'cheer3', 'crouch', 'work', 'work_table'] as const;
export type CrowdClip = (typeof CLIPS)[number];
const FPS = 12, LONGEST = 5, BLEND = 6;
const MEN = LITE ? ['Male_Adult_08', 'Male_Adult_01', 'Male_Adult_14', 'Male_Adult_09'] : ['Male_Adult_01', 'Male_Adult_14', 'Male_Adult_05', 'Male_Adult_08', 'Male_Adult_09', 'Male_Adult_15', 'Sports_Male_01', 'Sports_Male_02', 'Male_Adult_07', 'Male_Adult_12'];
const WOMEN = LITE ? ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_04'] : ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_04', 'Sports_Female_02', 'Pilot_Female_02'];
const WORKERS = ['Gardener_Male_01', 'Delivery_Male_01'];
const SHIRTS = [0xf4a7b9, 0x7fc8c4, 0xffffff, 0xf3e3c3, 0x2457c5, 0xff8a3d, 0x1d2a3a, 0xd8262f, 0x6c5ce7, 0x3a7d44, 0xffd23f, 0xe9e7e2, 0x111214, 0x8a2be2, 0x0f9ba8, 0xff5d8f].map((c) => new THREE.Color(c));
const MAX = LITE ? 60 : 300;
/** how near somebody has to be to be real, and how far before they are one of the crowd again */
const NEAR = LITE ? 13 : 17, FAR = LITE ? 20 : 27, RANGE = LITE ? 95 : 150;

/** somewhere somebody is usually found, doing something */
export interface Spot {
  x: number;
  y: number;
  z: number;
  h: number;
  clip: CrowdClip;
  /** flat on their back (a towel) */
  lie?: boolean;
  /** only at these hours [from, to) (may run past midnight) */
  hours?: [number, number];
  who?: 'man' | 'woman' | 'worker';
  /** they walk back and forth between here and there */
  to?: { x: number; z: number };
  pace?: number;
  tint?: number;
  /** nobody there until (seconds of play) */
  empty?: number;
  taken?: Folk | null;
  i?: number;
}

export interface Folk {
  x: number;
  y: number;
  z: number;
  h: number;
  body: number;
  tint: THREE.Color;
  dyed: number;
  /** one number that says the rest of what they look like (render/people.ts), and what it came to */
  seed: number;
  wear?: Wear;
  size: number;
  clip: CrowdClip;
  phase: number;
  rate: number;
  spot: Spot | null;
  // ---- walking
  edge: number;
  side: number;
  dir: number;
  s: number;
  off: number;
  speed: number;
  pause: number;
  goal: { x: number; z: number } | null;
  /** walking beside somebody */
  with: Folk | null;
  fear: number;
  fx: number;
  fz: number;
  gone: boolean;
}

interface Body {
  name: string;
  clips: Map<string, { row: number; n: number; rate: number }>;
  near: THREE.InstancedMesh[];
  far: THREE.InstancedMesh[];
  anim: THREE.InstancedBufferAttribute;
  look: THREE.InstancedBufferAttribute;
  legs: THREE.InstancedBufferAttribute;
  legsF: THREE.InstancedBufferAttribute;
  hair: THREE.InstancedBufferAttribute;
  hairF: THREE.InstancedBufferAttribute;
  animF: THREE.InstancedBufferAttribute;
  lookF: THREE.InstancedBufferAttribute;
  n: number;
  nf: number;
}

const SKIN_VS = /* glsl */ `
attribute vec2 aBone;
attribute vec2 aWgt;
attribute vec4 iAnim;
uniform highp sampler2D tBones;
uniform float uCrowdT;
mat4 cBone(float b, int row) {
  int x = int(b + 0.5) * 3;
  vec4 a = texelFetch(tBones, ivec2(x, row), 0), c = texelFetch(tBones, ivec2(x + 1, row), 0), d = texelFetch(tBones, ivec2(x + 2, row), 0);
  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0);
}
mat4 cPose() {
  float f = mod(uCrowdT * iAnim.w + iAnim.z * iAnim.y, iAnim.y), k = fract(f);
  int r0 = int(iAnim.x + floor(f)), r1 = int(iAnim.x + mod(floor(f) + 1.0, iAnim.y));
  mat4 p = cBone(aBone.x, r0) * (aWgt.x * (1.0 - k)) + cBone(aBone.x, r1) * (aWgt.x * k);
  if (aWgt.y > 0.04) p += cBone(aBone.y, r0) * (aWgt.y * (1.0 - k)) + cBone(aBone.y, r1) * (aWgt.y * k);
  return p;
}`;
const DYE = /* glsl */ `
{
  const vec3 LM = vec3(0.2126, 0.7152, 0.0722);
  vec3 a = diffuseColor.rgb;
  if (vMapUv.x < 0.5) {
    float cloth = texture2D(uMask, vMapUv).r, lm = dot(a, LM);
    float above = max(smoothstep(uWaist - 0.004, uWaist + 0.004, vRest.y), uHem * pplHem(a, uShirtMean, vRest.y, uWaist)), shirt = cloth * vShirt.x * above;
    if (vLegs.a > 0.0) a = pplLegs(a, PMAP, vMapUv, cloth * min(1.0, vShirt.y + vShirt.x * (1.0 - above)), vLegs);
    float rel = clamp((lm + 0.01) / (dot(uShirtMean, LM) + 0.01), 0.35, 1.6);
    a = mix(a, min(vLook.rgb * mix(1.0, rel, 0.55), vec3(0.6)), shirt * vLook.a);
    a *= min(1.0, 0.5 / max(dot(a, LM), 1e-3));
  } else if (vTress.a > 0.0) a = pplScalp(a, vRest, uSkull, uSkinRef, vTress);
  diffuseColor.rgb = a;
  diffuseColor.rgb *= mix(1.0, vTan, vMapUv.x < 0.5 ? 1.0 - texture2D(uMask, vMapUv).r : 1.0);
}`;

const uT = { value: 0 };

export class Crowd {
  readonly group = new THREE.Group();
  readonly folk: Folk[] = [];
  readonly spots: Spot[] = [];
  ready = false;
  /** 0..1: how many of them there may be (a slow computer gets fewer) */
  much = 1;
  private bodies: Body[] = [];
  private men: number[] = [];
  private women: number[] = [];
  private workers: number[] = [];
  private t = 0;
  private spawnT = 0;
  private spotT = 0;
  private cells = new Map<string, Spot[]>();
  private r = Math.random;
  private first = true;
  private lastX = 1e9;
  private lastZ = 1e9;

  constructor(private map: CityMap, private people: PeopleKit, scene: THREE.Scene, private world: CollisionWorld, private ground: (x: number, z: number) => number) {
    this.group.name = 'crowd';
    scene.add(this.group);
  }

  /** put the spots in (world/life.ts): looked up by 40 m squares */
  place(spots: Spot[]) {
    for (const s of spots) {
      s.i = this.spots.length;
      this.spots.push(s);
      const k = `${Math.floor(s.x / 40)},${Math.floor(s.z / 40)}`;
      let l = this.cells.get(k);
      if (!l) this.cells.set(k, (l = []));
      l.push(s);
    }
  }

  // ------------------------------------------------------------------- making the bodies
  /** bake everybody, a little at a time behind the game */
  async build(frame: () => Promise<void>, near?: THREE.Vector3) {
    const order: string[] = [];
    if (LITE) for (let i = 0; i < MEN.length; i++) order.push(MEN[i], ...(WOMEN[i] ? [WOMEN[i]] : []), ...(WORKERS[i - 2] ? [WORKERS[i - 2]] : []));
    // (whoever lives round here first, in a new order every time and men and women by turns, then the rest of the town)
    else {
      const local = near ? CAST[this.map.zoneAt(near.x, near.z)] : undefined;
      const mixed = (l: string[]) => {
        const q = [...new Set(l)].map((n) => ({ n, k: this.r() })).sort((a, b) => a.k - b.k).map((x) => x.n), w = q.filter(isWoman), m = q.filter((n) => !isWoman(n)), out: string[] = [];
        while (w.length || m.length) out.push(...w.splice(0, 1), ...m.splice(0, 1));
        return out;
      };
      order.push(...new Set([...mixed(local?.day ?? []), ...EVERYBODY]));
    }
    // (the officers' body before anybody: a policeman in shorts fools nobody)
    if (!this.people.avatars.has('Pilot_Male_03')) { const av = await loadAvatar('Pilot_Male_03').catch(() => null); if (av) this.people.avatars.set('Pilot_Male_03', av); }
    // (the next few are already on their way down while this one is made ready)
    const coming = new Map<string, Promise<RbAvatar | null>>(), fetchOne = (n: string) => { if (!this.people.avatars.has(n) && !coming.has(n)) coming.set(n, loadAvatar(n).catch(() => null)); };
    for (const [at, name] of order.entries()) {
      for (const n of order.slice(at, at + (LITE ? 1 : 5))) fetchOne(n);
      // (one that will not come down is left out: the street does without)
      const av = this.people.avatars.get(name) ?? (await (coming.get(name) ?? null));
      if (!av) continue;
      this.people.avatars.set(name, av);
      const [s1, s2, h1, h2] = await Promise.all((['skin', 'skin2', 'hair', 'hair2'] as const).map((p) => litePeople(name, p)));
      await frame();
      const i = this.bodies.length;
      this.bodies.push(await this.bake(name, av, [s1, s2, h1, h2], frame));
      if (/^Sports_Male/.test(name)) this.swim.push(i);
      this.byName.set(name, i);
      (WORKERS.includes(name) || BUILDERS.includes(name) ? this.workers : !isWoman(name) ? this.men : this.women).push(i);
      this.recast();
      // (the street fills as they come)
      if (this.men.length && this.women.length && (LITE || this.bodies.length >= 6)) this.ready = true;
    }
  }

  private seen = new WeakSet<Folk>();
  /** somebody new has arrived: the stand-ins nobody can see (too many of one body to draw, or out of view) become
   *  whoever belongs there */
  private recast() {
    if (LITE || this.bodies.length < 3) return;
    const n = new Map<number, number>(), fair = Math.max(3, (this.folk.length / this.bodies.length) * 1.6);
    for (const f of this.folk) {
      const k = (n.get(f.body) ?? 0) + 1;
      n.set(f.body, k);
      // (too many of one person about, or two of them in sight of each other)
      if (this.seen.has(f) || f.fear > 0 || (k <= fair && !this.folk.some((o) => o !== f && o.body === f.body && Math.hypot(o.x - f.x, o.z - f.z) < 25))) continue;
      const g = this.someone(f.spot?.who, !!f.spot && f.x > 640 && f.x < 735 && Math.abs(f.z) < 560 && f.spot.clip !== 'work', f.x, f.z);
      if (g.body === f.body) continue;
      f.body = g.body;
      f.wear = undefined;
      f.dyed = f.spot?.tint !== undefined ? f.dyed : g.dyed;
      if (f.spot?.tint === undefined) f.tint = g.tint;
    }
  }

  private async bake(name: string, av: RbAvatar, idx: (THREE.BufferAttribute | null)[], frame: () => Promise<void>): Promise<Body> {
    const p = new Person(this.people, { female: av.meta.female, body: name, tone: 0.5, hair: 'none', hairColor: 0, top: 'tshirt', topColor: 0xffffff, bottom: 'none', bottomColor: 0 });
    p.lively = false;
    const nb = p.skeleton.bones.length, rows: Float32Array[] = [], clips: Body['clips'] = new Map();
    for (const c of CLIPS) {
      const clip = p.clip(c);
      if (!clip) continue;
      const n = Math.max(2, Math.round(Math.min(LONGEST, clip.duration) * FPS)), dt = Math.min(LONGEST, clip.duration) / n, cut = clip.duration > LONGEST;
      p.play(c, { fade: 0, offset: 0 });
      const at: Float32Array[] = [];
      for (let k = 0; k < n + (cut ? BLEND : 0); k++) {
        p.update(k ? dt : 1e-4);
        p.skeleton.update();
        const m = p.skeleton.boneMatrices!, o = new Float32Array(nb * 12);
        for (let b = 0; b < nb; b++) for (let q = 0; q < 12; q++) o[b * 12 + q] = m[b * 16 + (q % 4) * 4 + Math.floor(q / 4)];
        at.push(o);
      }
      // a long clip cut short: its first frames come in over what would have followed the last
      if (cut) for (let k = 0; k < BLEND; k++) for (let q = 0; q < at[k].length; q++) at[k][q] += (at[n + k][q] - at[k][q]) * (1 - k / BLEND);
      clips.set(c, { row: rows.length, n, rate: 1 / dt });
      rows.push(...at.slice(0, n));
      if (clips.size % 2 === 0) await frame();
    }
    const w = nb * 3, data = new Uint16Array(w * rows.length * 4);
    rows.forEach((r, y) => { for (let q = 0; q < r.length; q++) data[y * w * 4 + q] = THREE.DataUtils.toHalfFloat(r[q]); });
    const bones = new THREE.DataTexture(data, w, rows.length, THREE.RGBAFormat, THREE.HalfFloatType);
    bones.needsUpdate = true;
    const asset = p.asset;
    p.root.traverse((o) => void ((o as THREE.Mesh).material as THREE.Material)?.dispose?.());
    // ---- geometry: two bones a vertex
    const geo = (src: THREE.BufferGeometry, index: THREE.BufferAttribute | null, anim: THREE.InstancedBufferAttribute, look: THREE.InstancedBufferAttribute, legs: THREE.InstancedBufferAttribute, tress: THREE.InstancedBufferAttribute) => {
      const g = new THREE.BufferGeometry(), si = src.getAttribute('skinIndex'), sw = src.getAttribute('skinWeight'), n = si.count;
      const cache = src.userData as { b?: THREE.BufferAttribute; w?: THREE.BufferAttribute; s?: THREE.BufferAttribute };
      if (!cache.b) {
        const B = new Uint8Array(n * 2), W = new Uint8Array(n * 2), S = new Uint8Array(n * 2), part = src.getAttribute('aPart');
        for (let i = 0; i < n; i++) {
          let a = 0, b = 1;
          if (sw.getComponent(i, b) > sw.getComponent(i, a)) [a, b] = [b, a];
          for (let c = 2; c < 4; c++) if (sw.getComponent(i, c) > sw.getComponent(i, a)) (b = a), (a = c);
          else if (sw.getComponent(i, c) > sw.getComponent(i, b)) b = c;
          const t = sw.getComponent(i, a) + sw.getComponent(i, b) || 1;
          B[i * 2] = si.getComponent(i, a);
          B[i * 2 + 1] = si.getComponent(i, b);
          W[i * 2] = Math.round((sw.getComponent(i, a) / t) * 255);
          W[i * 2 + 1] = 255 - W[i * 2];
          const q = part ? part.getX(i) : 0;
          S[i * 2] = q > 0.5 && q < 4.5 ? 255 : 0;
          S[i * 2 + 1] = q > 5.5 && q < 7.5 ? 255 : 0;
        }
        cache.b = new THREE.BufferAttribute(B, 2);
        cache.w = new THREE.BufferAttribute(W, 2, true);
        cache.s = new THREE.BufferAttribute(S, 2, true);
      }
      for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, src.getAttribute(k));
      g.setAttribute('aBone', cache.b);
      g.setAttribute('aWgt', cache.w!);
      g.setAttribute('aShirt', cache.s!);
      g.setAttribute('iAnim', anim);
      g.setAttribute('iLook', look);
      g.setAttribute('iLegs', legs);
      g.setAttribute('iHair', tress);
      // (somebody given another head has other vertices: the short list is not for them)
      g.setIndex(index && +index.name === src.getAttribute('position').count ? index : src.index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.4);
      return g;
    };
    const cap = LITE ? 14 : 26;
    const at = () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    const b: Body = { name, clips, near: [], far: [], anim: at(), look: at(), animF: at(), lookF: at(), legs: at(), legsF: at(), hair: at(), hairF: at(), n: 0, nf: 0 };
    const u = { uHem: { value: UNTUCKED.has(name) ? 1 : 0 }, uSkinRef: { value: asset.skinRef }, uWaist: { value: asset.lm.waistY - 0.08 }, uSkull: { value: new THREE.Vector3(0, (asset.lm.pos.Head ?? asset.lm.pos.neck_01).y + 0.085, (asset.lm.pos.Head ?? asset.lm.pos.neck_01).z + 0.01) }, tBones: { value: bones }, uCrowdT: uT, uMask: { value: asset.body.mask }, uShirtMean: { value: new THREE.Color().fromArray(asset.body.meta.shirt) } };
    const skin = crowdMaterial(u, asset.body.map, LITE ? null : asset.body.normal, false), hair = asset.hair && asset.head.hairMap ? crowdMaterial(u, asset.head.hairMap, null, true) : null;
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, far: boolean) => {
      const q = new THREE.InstancedMesh(g, m, cap);
      q.count = 0;
      q.frustumCulled = false;
      q.castShadow = !far;
      q.receiveShadow = true;
      q.customDepthMaterial = m.userData.depth as THREE.Material;
      (far ? b.far : b.near).push(q);
      noFarShadow(q);
      this.group.add(q);
    };
    mesh(geo(asset.geometry, idx[0], b.anim, b.look, b.legs, b.hair), skin, false);
    mesh(geo(asset.geometry, idx[1], b.animF, b.lookF, b.legsF, b.hairF), skin, true);
    if (hair) mesh(geo(asset.hair!, idx[2], b.anim, b.look, b.legs, b.hair), hair, false), mesh(geo(asset.hair!, idx[3], b.animF, b.lookF, b.legsF, b.hairF), hair, true);
    return b;
  }

  // ------------------------------------------------------------------- who is about
  private blank(body: number): Folk {
    return { x: 0, y: 0, z: 0, h: 0, body, tint: SHIRTS[Math.floor(this.r() * SHIRTS.length)], dyed: this.r() < 0.62 ? 0.55 + this.r() * 0.4 : 0, size: 0.94 + this.r() * 0.1, seed: 0.001 + this.r(), clip: 'idle', phase: this.r(), rate: 1, spot: null, edge: 0, side: 1, dir: 1, s: 0, off: 0.55, speed: 1.2, pause: 0, goal: null, with: null, fear: 0, fx: 0, fz: 0, gone: false };
  }
  /** (two of the men have come dressed for the sea: on the sand they are most of them, in town never) */
  private swim: number[] = [];
  private dyes = new Map<number, THREE.Color>();
  private byName = new Map<string, number>();
  private hour = 12;
  /** somebody for this place, and not the double of anyone a stone's throw away (if the cast here stretches to it) */
  private someone(who?: Spot['who'], beach = false, x = 0, z = 0) {
    let best = this.anyone(who, beach, x, z), far = -1;
    for (let k = 0, f = best; k < 7; k++, f = this.anyone(who, beach, x, z)) {
      let d = 60;
      for (const o of this.folk) if (o.body === f.body) d = Math.min(d, Math.hypot(o.x - x, o.z - z));
      if (d > far) (far = d), (best = f);
      if (d >= 60) break;
    }
    return best;
  }
  private anyone(who?: Spot['who'], beach = false, x = 0, z = 0) {
    if (!LITE) {
      // whoever belongs here (cast.ts)
      const have = (n: string) => this.byName.has(n), pick = (l: string[]) => { const q = l.filter(have); return q.length ? q[Math.floor(this.r() * q.length)] : null; };
      let name: string | null = null, dye = -1;
      if (who === 'worker') name = pick(BUILDERS);
      else if (beach && (x > 718 || this.r() < 0.72)) name = pick((who ?? (this.r() < 0.5 ? 'man' : 'woman')) === 'man' ? BEACHED.men : BEACHED.women);
      if (!name) {
        const w = who === 'worker' ? null : whoIsHere(this.map.zoneAt(x, z), this.hour, have, this.r, who);
        if (w) (name = w.name), (dye = w.dye);
      }
      if (name) {
        const f = this.blank(this.byName.get(name)!);
        if (PLAIN.has(name)) f.dyed = 0;
        else if (dye >= 0) f.tint = this.dyes.get(dye) ?? (this.dyes.set(dye, new THREE.Color(dye)), this.dyes.get(dye)!);
        return f;
      }
    }
    const man = who === 'man' || (who !== 'woman' && who !== 'worker' && this.r() < 0.5);
    if (man && this.swim.length) {
      const l = beach && this.r() < 0.7 ? this.swim : this.men.filter((b) => !this.swim.includes(b));
      if (l.length) return this.blank(l[Math.floor(this.r() * l.length)]);
    }
    const of = who === 'worker' && this.workers.length ? this.workers : man ? this.men : this.women;
    return this.blank(of[Math.floor(this.r() * of.length)]);
  }
  bodyName(f: Folk) {
    return this.bodies[f.body].name;
  }

  walkPoint(edge: number, side: number, s: number, off: number) {
    const e = this.map.edges[edge], rd = this.map.roads[e.road], a = this.map.nodes[e.a], o = (rd.width / 2 + rd.walk * off) * side;
    return { x: a.x + e.dx * s - e.dz * o, z: a.z + e.dz * s + e.dx * o };
  }

  /** how busy the pavements are here, at this hour: 0..1 */
  static busy(zone: string, hour: number) {
    const day = THREE.MathUtils.smoothstep(hour, 6, 10) * (1 - THREE.MathUtils.smoothstep(hour, 19, 23)), late = hour > 18 || hour < 3 ? 1 : 0;
    const [d, n] = ({ deco: [1, 1], island: [0.75, 0.6], downtown: [1, 0.35], calle: [1, 0.85], suburb: [0.42, 0.14], grove: [0.5, 0.2], estate: [0.2, 0.06], port: [0.35, 0.1], airport: [0.8, 0.5], key: [0.6, 0.35], swamp: [0.08, 0.02], glades: [0.04, 0.01] } as Record<string, [number, number]>)[zone] ?? [0.3, 0.1];
    return Math.max(d * day, n * late, 0.05 * d);
  }

  private walker(P: THREE.Vector3, hour: number, anywhere: boolean) {
    const m = this.map, R = LITE ? 75 : 112, cand = m.edgesNear(P.x, P.z, R);
    if (!cand.length) return;
    for (let k = 0; k < 8; k++) {
      const e = cand[Math.floor(this.r() * cand.length)], rd = m.roads[e.road];
      if (rd.bridge && this.r() < 0.85) continue;
      const s = 7 + this.r() * Math.max(1, e.len - 14), side = this.r() < 0.5 ? 1 : -1, off = 0.28 + this.r() * 0.5, p = this.walkPoint(e.id, side, s, off), d = Math.hypot(p.x - P.x, p.z - P.z);
      if (d > R || (!anywhere && d < R * 0.55) || (anywhere && d < 6)) continue;
      if (this.r() > Crowd.busy(m.zoneAt(p.x, p.z), hour) || !m.isLand(p.x, p.z)) continue;
      const zone = m.zoneAt(p.x, p.z), f = this.someone(undefined, false, p.x, p.z), jogs = this.r() < 0.06;
      Object.assign(f, { x: p.x, z: p.z, y: 0.15, edge: e.id, side, dir: this.r() < 0.5 ? 1 : -1, s, off, speed: jogs ? 2.6 : 1.05 + this.r() * 0.5, clip: jogs ? 'jog' : 'walk' });
      f.h = Math.atan2(e.dx * f.dir, e.dz * f.dir);
      this.folk.push(f);
      // two (or three) of them out together
      if (!jogs) for (let q = this.r() < (CAST[zone]?.company ?? 0.4) ? (this.r() < 0.25 ? 2 : 1) : 0; q > 0; q--) {
        let g = this.someone(undefined, false, p.x, p.z);
        for (let k2 = 0; k2 < 6 && (g.body === f.body || this.folk[this.folk.length - 1].body === g.body); k2++) g = this.someone(undefined, false, p.x, p.z); // (nobody walks out with themselves)
        Object.assign(g, { x: p.x, z: p.z, y: 0.15, with: f, off: q * 0.62 * (off > 0.5 ? -1 : 1), speed: f.speed, clip: 'walk', h: f.h });
        this.folk.push(g);
      }
      return;
    }
  }

  private atSpot(s: Spot) {
    const f = this.someone(s.who, s.x > 612 && s.x < 735 && Math.abs(s.z) < 560 && s.clip !== 'work', s.x, s.z);
    Object.assign(f, { x: s.x, y: s.y, z: s.z, h: s.h, spot: s, clip: s.clip, rate: 0.9 + this.r() * 0.2 });
    if (s.to) (f.speed = s.pace ?? 1.2), (f.clip = f.speed > 2 ? 'jog' : 'walk'), (f.s = this.r());
    if (s.tint !== undefined) (f.tint = new THREE.Color(s.tint)), (f.dyed = 0.92);
    s.taken = f;
    this.folk.push(f);
    return f;
  }

  private open(s: Spot, hour: number) {
    if (!s.hours) return true;
    const [a, b] = s.hours;
    return a < b ? hour >= a && hour < b : hour >= a || hour < b;
  }

  drop(f: Folk) {
    const i = this.folk.indexOf(f);
    if (i >= 0) this.folk.splice(i, 1);
    f.gone = true;
    if (f.spot?.taken === f) f.spot.taken = null;
  }
  /** their place is empty for a while (they ran, or worse) */
  vacate(s: Spot, secs = 90) {
    s.empty = this.t + secs;
    s.taken = null;
  }

  // ------------------------------------------------------------------- trouble
  scare(x: number, z: number, r: number) {
    for (const f of this.folk) {
      const d = Math.hypot(f.x - x, f.z - z);
      if (d > r) continue;
      if (f.spot) this.vacate(f.spot), (f.spot = null), (f.y = this.floor(f.x, f.z));
      f.with = null;
      f.fear = 7 + this.r() * 6;
      const l = d || 1;
      f.fx = (f.x - x) / l;
      f.fz = (f.z - z) / l;
      f.clip = 'run';
      f.goal = null;
    }
  }
  /** everybody a line passes close to, nearest first */
  along(o: THREE.Vector3, d: THREE.Vector3, range: number, wide = 1.1): Folk[] {
    const hit: [number, Folk][] = [];
    for (const f of this.folk) {
      const x = f.x - o.x, y = f.y + 1 - o.y, z = f.z - o.z, t = x * d.x + y * d.y + z * d.z;
      if (t < 0 || t > range) continue;
      if (Math.hypot(x - d.x * t, (y - d.y * t) * 0.7, z - d.z * t) < wide) hit.push([t, f]);
    }
    return hit.sort((a, b) => a[0] - b[0]).map((h) => h[1]);
  }
  near(x: number, z: number, r: number): Folk[] {
    return this.folk.filter((f) => Math.hypot(f.x - x, f.z - z) < r);
  }

  private floor(x: number, z: number) {
    return Math.max(this.ground(x, z), 0.15);
  }

  // ------------------------------------------------------------------- every frame
  update(dt: number, P: THREE.Vector3, hour: number, cam: THREE.Camera, high: boolean) {
    this.t += dt;
    uT.value = this.t % 600;
    this.hour = hour;
    if (!this.ready) return;
    const want = high ? 0 : Math.round(MAX * this.much);
    // ---- places near here, and who is at them
    this.spotT -= dt;
    // (somewhere else altogether: whoever is left behind goes, and the street here fills at once)
    if (Math.hypot(P.x - this.lastX, P.z - this.lastZ) > 90) {
      this.first = true;
      this.spotT = 0;
      for (let i = this.folk.length - 1; i >= 0; i--) {
        const f = this.folk[i], at = f.spot;
        if (Math.hypot(f.x - P.x, f.z - P.z) < 40) continue;
        this.drop(f);
        if (at) at.empty = 0;
      }
      this.lastX = P.x;
      this.lastZ = P.z;
    }
    if (this.spotT <= 0) {
      this.spotT = 0.6;
      const c = Math.ceil(RANGE / 40), cx = Math.floor(P.x / 40), cz = Math.floor(P.z / 40);
      let atSpots = this.folk.reduce((a, f) => a + (f.spot && Math.hypot(f.x - P.x, f.z - P.z) < RANGE ? 1 : 0), 0);
      this.lastX = P.x;
      this.lastZ = P.z;
      const free: [number, Spot][] = [];
      for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) for (const s of this.cells.get(`${cx + i},${cz + j}`) ?? []) {
        if (s.taken || (s.empty ?? 0) > this.t || !this.open(s, hour)) continue;
        const d = Math.hypot(s.x - P.x, s.z - P.z);
        // (nobody appears in front of you)
        if (d < RANGE && (this.first || d > 30)) free.push([d, s]);
      }
      free.sort((a, b) => a[0] - b[0]);
      for (const [, s] of free) {
        if (atSpots >= want * 0.62) break;
        this.atSpot(s);
        atSpots++;
      }
      // the folk on foot fill what's left
      if (this.first) {
        for (let k = 0; k < want * 2 && this.folk.length < want; k++) this.walker(P, hour, true);
      }
      this.first = false;
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.folk.length < want) {
      this.spawnT = 0.06;
      this.walker(P, hour, false);
    }
    for (const b of this.bodies) b.n = b.nf = 0;
    const e = cam.matrixWorld.elements, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, fl = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / fl, fz = -e[10] / fl;
    for (let i = this.folk.length - 1; i >= 0; i--) {
      const f = this.folk[i], d = Math.hypot(f.x - P.x, f.z - P.z);
      if (d > (f.spot ? RANGE * 1.1 : LITE ? 90 : 130) || f.gone || this.folk.length > want + 25) {
        this.drop(f);
        continue;
      }
      if (f.fear > 0) this.flee(f, dt);
      else if (f.spot) {
        if (f.spot.to) this.pace(f, f.spot, dt);
      } else this.walk(f, dt);
      // ---- drawn, if they are in front of the camera
      const vx = f.x - cx, vz = f.z - cz, vd = Math.hypot(vx, vz);
      this.seen.delete(f);
      if (vd > 6 && (vx * fx + vz * fz < vd * 0.3 || vd > RANGE)) continue;
      const b = this.bodies[f.body], cl = b.clips.get(f.clip) ?? b.clips.get('idle')!, far = vd + Math.abs(cy - f.y) * 0.5 > (LITE ? 26 : 46);
      const k = far ? b.nf : b.n, mesh = far ? b.far : b.near, cap = mesh[0].instanceMatrix.count;
      if (k >= cap) continue;
      if (vd < 38) this.seen.add(f);
      const w = (f.wear ??= wearOf(f.seed, PLAIN.has(b.name), HATS.has(b.name)));
      const M = mesh[0].instanceMatrix.array as Float32Array, o = k * 16, c = Math.cos(f.h) * f.size, s = Math.sin(f.h) * f.size;
      if (f.spot?.lie) {
        // on their back: head away from where they'd face
        M.set([c, 0, -s, 0, -s, 0, -c, 0, 0, f.size, 0, 0, f.x + s * 0.9, f.y + 0.11, f.z + c * 0.9, 1], o);
      } else M.set([c * w.girth, 0, -s * w.girth, 0, 0, f.size, 0, 0, s, 0, c, 0, f.x, f.y, f.z, 1], o);
      const sp = f.clip === 'walk' ? f.speed / 1.05 : f.clip === 'jog' ? f.speed / 2.4 : f.clip === 'run' ? 1.4 : f.rate;
      (far ? b.animF : b.anim).setXYZW(k, cl.row, cl.n, f.phase, cl.rate * Math.round(sp * 8) / 8);
      (far ? b.lookF : b.look).setXYZW(k, f.tint.r, f.tint.g, f.tint.b, f.dyed);
      (far ? b.legsF : b.legs).setXYZW(k, w.legs.x, w.legs.y, w.legs.z, w.legs.w);
      // (hair's share is whole tenths, how tanned they are rides on top: one number less to send)
      (far ? b.hairF : b.hair).setXYZW(k, w.hair.x, w.hair.y, w.hair.z, w.hair.w > 0 ? 2 + w.skin : w.skin);
      if (far) b.nf++;
      else b.n++;
    }
    const send = (a: THREE.BufferAttribute, n: number) => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n);
      a.needsUpdate = true;
    };
    for (const b of this.bodies) for (const [list, n, an, lk, lg, hr] of [[b.near, b.n, b.anim, b.look, b.legs, b.hair], [b.far, b.nf, b.animF, b.lookF, b.legsF, b.hairF]] as const) {
      for (const m of list) {
        if (m !== list[0] && n) (m.instanceMatrix.array as Float32Array).set((list[0].instanceMatrix.array as Float32Array).subarray(0, n * 16));
        m.count = n;
        if (n) send(m.instanceMatrix, n * 16);
      }
      if (n) send(an, n * 4), send(lk, n * 4), send(lg, n * 4), send(hr, n * 4);
    }
  }

  private flee(f: Folk, dt: number) {
    f.fear -= dt;
    f.x += f.fx * 5.2 * dt;
    f.z += f.fz * 5.2 * dt;
    const hit = this.world.pushCircle(f.x, f.z, 0.35, f.y + 0.2);
    if (hit) {
      f.x += hit.dx;
      f.z += hit.dz;
      // along the wall
      const k = f.fx * hit.nx + f.fz * hit.nz;
      f.fx -= hit.nx * k * 1.1;
      f.fz -= hit.nz * k * 1.1;
      const l = Math.hypot(f.fx, f.fz) || 1;
      f.fx /= l;
      f.fz /= l;
    }
    f.h = Math.atan2(f.fx, f.fz);
    f.y += (this.floor(f.x, f.z) - f.y) * Math.min(1, dt * 12);
    if (f.fear <= 0) this.resnap(f);
  }

  /** back onto the nearest pavement */
  resnap(f: Folk) {
    let best = Infinity;
    for (const e of this.map.edgesNear(f.x, f.z, 70)) {
      const a = this.map.nodes[e.a], s = THREE.MathUtils.clamp((f.x - a.x) * e.dx + (f.z - a.z) * e.dz, 8, Math.max(8, e.len - 8));
      for (const side of [1, -1]) {
        const p = this.walkPoint(e.id, side, s, 0.55), d = Math.hypot(p.x - f.x, p.z - f.z);
        if (d < best) (best = d), (f.edge = e.id), (f.side = side), (f.s = s), (f.goal = p);
      }
    }
    if (best === Infinity) f.gone = true;
    f.with = null;
    f.off = 0.55;
    f.clip = f.speed > 2 ? 'jog' : 'walk';
  }

  private pace(f: Folk, s: Spot, dt: number) {
    const T = s.to!, L = Math.hypot(T.x - s.x, T.z - s.z) || 1;
    f.s += (f.dir * f.speed * dt) / L;
    if (f.s > 1) (f.s = 1), (f.dir = -1);
    if (f.s < 0) (f.s = 0), (f.dir = 1);
    f.x = s.x + (T.x - s.x) * f.s;
    f.z = s.z + (T.z - s.z) * f.s;
    this.turn(f, Math.atan2((T.x - s.x) * f.dir, (T.z - s.z) * f.dir), dt);
    f.y = this.floor(f.x, f.z) < 0.16 ? Math.max(this.ground(f.x, f.z), s.y) : this.floor(f.x, f.z);
  }
  private turn(f: Folk, to: number, dt: number) {
    const d = Math.atan2(Math.sin(to - f.h), Math.cos(to - f.h));
    f.h += d * Math.min(1, dt * 7);
  }

  private walk(f: Folk, dt: number) {
    if (f.with) {
      // shoulder to shoulder with a friend
      const q = f.with;
      if (q.gone || q.fear > 0 || !this.folk.includes(q)) return void (f.with = null, this.resnap(f));
      f.x = q.x + Math.cos(q.h) * f.off;
      f.z = q.z - Math.sin(q.h) * f.off;
      f.y = q.y;
      f.h = q.h + (q.clip === 'talk' ? (f.off > 0 ? -1.3 : 1.3) : 0);
      f.clip = q.clip === 'talk' ? 'listen' : q.clip;
      f.speed = q.speed;
      return;
    }
    if (f.pause > 0) {
      f.pause -= dt;
      if (f.pause <= 0) f.clip = 'walk';
      return;
    }
    const e = this.map.edges[f.edge], rd = this.map.roads[e.road];
    let tx: number, tz: number;
    if (f.goal) {
      tx = f.goal.x - f.x;
      tz = f.goal.z - f.z;
      const l = Math.hypot(tx, tz);
      if (l < 0.5) return void (f.goal = null);
      const k = Math.min(1, (f.speed * dt) / l);
      f.x += tx * k;
      f.z += tz * k;
      this.turn(f, Math.atan2(tx, tz), dt);
      // (over the crossing: down off the kerb and up again)
      const mid = rd.width / 2, a = this.map.nodes[e.a], lat = Math.abs((f.x - a.x) * -e.dz + (f.z - a.z) * e.dx);
      f.y += ((lat < mid ? 0.02 : 0.15) - f.y) * Math.min(1, dt * 9);
      return;
    }
    f.s += f.dir * f.speed * dt;
    const pad = rd.width / 2 + rd.walk + 1;
    if (f.s > e.len - pad || f.s < pad) {
      const node = this.map.nodes[f.s > e.len / 2 ? e.b : e.a], ne = this.map.edges[node.edges[Math.floor(this.r() * node.edges.length)]], nd = ne.a === node.id ? 1 : -1, nr = this.map.roads[ne.road], np = nr.width / 2 + nr.walk + 1.5, ns = nd > 0 ? np : ne.len - np;
      const p1 = this.walkPoint(ne.id, 1, ns, f.off), p2 = this.walkPoint(ne.id, -1, ns, f.off);
      let side = Math.hypot(p1.x - f.x, p1.z - f.z) < Math.hypot(p2.x - f.x, p2.z - f.z) ? 1 : -1;
      if (this.r() < 0.25) side = -side;
      Object.assign(f, { edge: ne.id, side, dir: nd, s: ns, goal: side > 0 ? p1 : p2 });
      if (this.r() < 0.16) (f.pause = 2 + this.r() * 6), (f.clip = this.r() < 0.5 ? 'talk' : 'idle');
      return;
    }
    const p = this.walkPoint(f.edge, f.side, f.s, f.off);
    f.x += (p.x - f.x) * Math.min(1, dt * 4);
    f.z += (p.z - f.z) * Math.min(1, dt * 4);
    f.y = 0.15;
    this.turn(f, Math.atan2(e.dx * f.dir, e.dz * f.dir), dt);
    if (f.clip === 'walk' && this.r() < dt * 0.012) (f.pause = 3 + this.r() * 7), (f.clip = this.r() < 0.55 ? 'talk' : 'idle');
  }

  static readonly NEAR = NEAR;
  static readonly FAR = FAR;
  /** an empty place in the crowd for somebody real who has been left behind (peds.ts) */
  take(name: string, tint: THREE.Color, dyed: number, size: number): Folk | null {
    const body = this.bodies.findIndex((b) => b.name === name);
    if (body < 0 || !this.ready) return null;
    const f = this.blank(body);
    f.tint = tint.clone();
    f.dyed = dyed;
    f.size = size;
    this.folk.push(f);
    return f;
  }
}

// --------------------------------------------------------------------------------------- how they are drawn
type U = Record<string, THREE.IUniform>;
/** (these normal maps keep how rough the surface is in blue: the third axis has to be worked out) */
const CROWD_N = THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = vec3(cNS.xy * 2.0 - 1.0, 0.0);\nmapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy)));');
function crowdMaterial(u: U, map: THREE.Texture, normalMap: THREE.Texture | null, hair: boolean): THREE.Material {
  const pose = (sh: { vertexShader: string; uniforms: U }) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_VS}\nattribute vec4 iLook, iLegs, iHair;\nattribute vec2 aShirt;\nvarying vec4 vLook, vLegs, vTress;\nvarying vec2 vShirt;\nvarying float vTan;\nvarying vec3 vRest;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 cP = cPose();\nobjectNormal = mat3(cP) * objectNormal;')
      .replace('#include <begin_vertex>', `${'#include <begin_vertex>'}\nvLook = iLook; vShirt = aShirt; vLegs = iLegs; vTan = iHair.a > 1.5 ? iHair.a - 2.0 : iHair.a; vTress = vec4(iHair.rgb, iHair.a > 1.5 ? 0.9 : 0.0); vRest = position;\ntransformed = (cP * vec4(transformed, 1.0)).xyz;`);
  };
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: hair ? 0.88 : 0.78, metalness: 0, ...(hair ? { alphaTest: 0.45, side: THREE.DoubleSide, envMapIntensity: 0.5 } : {}) });
  m.name = 'crowd';
  m.onBeforeCompile = (sh) => {
    pose(sh);
    if (!hair)
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'vec4 cNS = texture2D(normalMap, vMapUv);\nfloat cSkin = vMapUv.x < 0.5 ? 1.0 - texture2D(uMask, vMapUv).r : 1.0;\nfloat roughnessFactor = mix(0.88, 0.5, cNS.b);')
        .replace('#include <lights_fragment_end>', SKIN_LIGHT('cSkin'));
    if (!hair) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uMask;\nuniform vec3 uShirtMean;\nuniform float uWaist, uHem;\nuniform vec3 uSkull, uSkinRef;\nvarying vec4 vLook, vLegs, vTress;\nvarying vec2 vShirt;\nvarying float vTan;\nvarying vec3 vRest;\n${NOISE_GLSL}`)
        // (the close-up work reads the colour map: after it is declared)
        .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${CLOSE_PARS}`)
        .replace('#include <normal_fragment_maps>', `${CROWD_N}\nif (vViewPosition.z < 12.0) {\n  float pH; vec2 pO = pplClose(vRest, length(fwidth(vRest)), cSkin, 1.0 - cSkin, pH);\n  diffuseColor.rgb *= pO.x;\n  roughnessFactor = clamp(roughnessFactor + pO.y, 0.2, 1.0);\n  normal = pplBump(-vViewPosition, normal, pH);\n}`)
       .replace('#include <map_fragment>', `#include <map_fragment>\n${DYE.replace('PMAP', 'map')}`);
    else
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nvarying vec4 vTress;\nvarying vec3 vRest;\nuniform vec3 uSkull;\n${NOISE_GLSL}\n${CLOSE_PARS}`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = pplRound(normal, vRest, uSkull, -vViewPosition);')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = pplHair(diffuseColor.rgb, map, vMapUv, vTress, length(fwidth(vViewPosition)));');
  };
  m.customProgramCacheKey = () => 'sw-crowd8' + (hair ? 'h' : 's');
  // (their shadow walks too)
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(hair ? { map, alphaTest: 0.45 } : {}) });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SKIN_VS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (cPose() * vec4(transformed, 1.0)).xyz;');
  };
  d.customProgramCacheKey = () => 'sw-crowd-d' + (hair ? 'h' : 's');
  m.userData.depth = d;
  m.userData.twin = () =>
    new THREE.ShaderMaterial({
      uniforms: { ...L, ...u, uTime: shared.uTime, tMap: { value: map } },
      side: hair ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: `${L_GLSL}
${SKIN_VS}
attribute vec4 iLook, iLegs, iHair; attribute vec2 aShirt; varying vec3 vRest;
varying vec4 vLook, vLegs, vTress; varying vec2 vShirt; varying float vTan; varying vec2 vMapUv; varying vec3 vLit; varying float vD;
${SHADOW_GLSL}
void main() {
  mat4 cP = cPose();
  vMapUv = uv; vRest = position; vLook = iLook; vShirt = aShirt; vLegs = iLegs; vTan = iHair.a > 1.5 ? iHair.a - 2.0 : iHair.a; vTress = vec4(iHair.rgb, iHair.a > 1.5 ? 0.9 : 0.0);
  vec4 w = modelMatrix * instanceMatrix * (cP * vec4(position, 1.0));
  vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * mat3(cP) * normal);
  vLit = uSun * ${hair ? '(abs(dot(n, uSunDir)) * 0.8 + 0.1)' : 'max(dot(n, uSunDir), 0.0)'} * liteSun(w.xyz) + mix(uDown, uUp, n.y * 0.5 + 0.5);
  vD = distance(w.xyz, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragmentShader: `${L_GLSL}
uniform sampler2D tMap, uMask; uniform vec3 uShirtMean; uniform float uWaist, uHem; uniform vec3 uSkull, uSkinRef; varying vec3 vRest;
varying vec4 vLook, vLegs, vTress; varying vec2 vShirt; varying float vTan; varying vec2 vMapUv; varying vec3 vLit; varying float vD;
${NOISE_GLSL}
${CLOSE_PARS}
void main() {
  vec4 diffuseColor = texture2D(tMap, vMapUv);
  ${hair ? 'if (diffuseColor.a < 0.45) discard;\n  diffuseColor.rgb = pplHair(diffuseColor.rgb, tMap, vMapUv, vTress, 1.0);' : DYE.replace('PMAP', 'tMap')}
  float f = vD * uHazeD;
  gl_FragColor = vec4(mix(uHaze, diffuseColor.rgb * vLit, exp(-f * f)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
  return m;
}
