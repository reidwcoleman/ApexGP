import * as THREE from 'three';

/**
 * The traffic's cars. They are modelled in Blender (tools/splitline/blender/cars.py: a sedan, a hatchback,
 * an SUV, a pickup, a minivan, a coupe and an estate, each at three levels of detail, with ray-traced
 * ambient occlusion in the vertex colours) and shipped as public/splitline/cars/cars.bin + cars.json.
 * This file reads them, and holds the paints they come in and the materials they are drawn with.
 *
 * A car is five materials: paint (tinted per car), glass, and matte, metal and lamp parts coloured per
 * vertex. Frame: +z forward, y up, the origin on the road under the car's middle.
 */

/** [type, colour name, paint, metallic, how common] */
export const FLEET: [string, string, number, boolean, number][] = [
  ['sedan', 'silver', 0xa9adb1, true, 3], ['sedan', 'black', 0x0b0c0e, true, 3], ['sedan', 'white', 0xe7e8e6, false, 3], ['sedan', 'blue', 0x1c3a66, true, 1.5],
  ['suv', 'black', 0x0d0e10, true, 2.5], ['suv', 'white', 0xe9e9e6, false, 2.5], ['suv', 'slate', 0x4a5158, true, 1.8], ['suv', 'red', 0x7a1418, true, 0.9],
  ['pickup', 'white', 0xe6e6e2, false, 2], ['pickup', 'black', 0x101113, true, 1.4], ['pickup', 'red', 0x8a1a1c, false, 0.8],
  ['hatch', 'grey', 0x6d7276, true, 1.6], ['hatch', 'red', 0x9a1c1f, false, 0.9], ['hatch', 'white', 0xe8e8e5, false, 1.5], ['hatch', 'navy', 0x16233f, true, 1.1],
  ['wagon', 'graphite', 0x33373b, true, 1.2], ['van', 'white', 0xe4e5e2, false, 1.5], ['van', 'silver', 0x9da2a6, true, 0.9],
  ['semi', 'white', 0xe6e6e2, false, 1], ['semi', 'red', 0x8c1616, false, 0.6], ['semi', 'blue', 0x17335c, true, 0.6], ['semi', 'black', 0x0e0f11, true, 0.4],
  ['coupe', 'black', 0x0a0b0d, true, 0.8], ['coupe', 'red', 0xa01518, false, 0.6], ['coupe', 'silver', 0xb1b5b9, true, 0.8],
];

export interface CarPart { geo: THREE.BufferGeometry; kind: string }
export interface CarModel { L: number; W: number; H: number; lods: CarPart[][] }
interface PartRec { kind: string; v: number; i: number; off: number; ioff: number; i32: boolean; bin?: number }

/**
 * fetch and unpack the cars (16 bytes a vertex: position int16 x3 + pad, normal int8 x3 + pad, colour sRGB uint8 x3 + pad).
 * Four levels of detail in two files: the close-up level alone in the first, which `lean` (Chromebook mode)
 * never fetches; its place in `lods` is then taken by the next level.
 */
export async function loadCars(base: string, lean = false): Promise<Record<string, CarModel>> {
  const man = await (fetch(`${base}splitline/cars/cars.json`).then((r) => r.json()) as Promise<{ scale: number; files: string[]; types: Record<string, { L: number; W: number; H: number; scale?: number; lods: PartRec[][] }> }>);
  const bins = await Promise.all(man.files.map((f, i) => (lean && i === 0 ? null : fetch(`${base}splitline/cars/${f}`).then((r) => r.arrayBuffer()))));
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const out: Record<string, CarModel> = {};
  for (const [name, T] of Object.entries(man.types)) {
    out[name] = {
      L: T.L, W: T.W, H: T.H,
      lods: T.lods.filter((parts) => bins[parts[0].bin ?? 0]).map((parts) => parts.map((p) => {
        const bin = bins[p.bin ?? 0]!;
        const dv = new DataView(bin, p.off, p.v * 16);
        const pos = new Float32Array(p.v * 3), nor = new Float32Array(p.v * 3), col = new Float32Array(p.v * 3);
        for (let i = 0; i < p.v; i++) {
          const o = i * 16;
          for (let k = 0; k < 3; k++) {
            pos[i * 3 + k] = dv.getInt16(o + k * 2, true) / (T.scale ?? man.scale);
            nor[i * 3 + k] = dv.getInt8(o + 8 + k) / 127;
            col[i * 3 + k] = lin[dv.getUint8(o + 12 + k)];
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.setIndex(new THREE.BufferAttribute(p.i32 ? new Uint32Array(bin.slice(p.ioff, p.ioff + p.i * 4)) : new Uint16Array(bin.slice(p.ioff, p.ioff + p.i * 2)), 1));
        return { geo, kind: p.kind };
      })),
    };
  }
  return out;
}

// ------------------------------------------------------------------ materials

const LAMP = /* glsl */ `
{
  vec3 e = totalEmissiveRadiance;
  float red = step(e.g, e.r * 0.12);
  float amber = (1.0 - red) * step(e.g, e.r * 0.6) * step(e.b, e.g * 0.5);
  float white = (1.0 - red) * (1.0 - amber);
  float rear = step(vLocal.z, 0.0);
  float sideL = step(0.0, vLocal.x);
  float sig = mix(vLamp.z, vLamp.y, sideL) * uBlink;
  float k = red * (1.1 * vLamp.w * uLampK + vLamp.x * 5.0 + 0.05)
          + amber * (0.04 + sig * 5.0)
          + white * mix(vLamp.w * uHeadK * 2.2 + 0.05, 0.04, rear);
  totalEmissiveRadiance = e * k;
}`;

type U = { [k: string]: THREE.IUniform };

/**
 * mark a car's door mirrors (the vertices standing outside the body's own width, at window height): aMir is
 * +1 / -1 for the two sides. A car whose mirror the bike has taken off draws those vertices folded away.
 */
export function flagMirrors(geo: THREE.BufferGeometry, W: number) {
  const p = geo.getAttribute('position'), a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (Math.abs(x) > W / 2 + 0.03 && y > 0.75 && y < 1.6) a[i] = Math.sign(x); }
  geo.setAttribute('aMir', new THREE.BufferAttribute(a, 1));
  return geo;
}
const MIRROR_PARS = 'attribute float aMir; attribute vec2 aGone;';
const MIRROR_VERT = '\nif ((aMir > 0.5 && aGone.x > 0.5) || (aMir < -0.5 && aGone.y > 0.5)) transformed = vec3(0.0, 0.7, 0.0);';

const KIND: Record<string, number> = { paint: 0, glass: 1, matte: 2, metal: 3, lamp: 4 };
const GLASS = new THREE.Color(0x0a0d10);
/**
 * A level's parts as ONE geometry, each vertex carrying what it is made of (aKind), for carOneMaterial:
 * a car drawn with one call instead of five. Far down the road, and at every distance in Chromebook
 * mode, the calls cost more than the difference shows.
 */
export function mergeCar(parts: CarPart[]): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.geo.getAttribute('position').count; ni += p.geo.index!.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), kind = new Float32Array(nv);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const p of parts) {
    const g = p.geo, n = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array as Float32Array, vo * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, vo * 3);
    const c = g.getAttribute('color').array as Float32Array;
    if (p.kind === 'glass') for (let i = 0; i < n; i++) { col[(vo + i) * 3] = c[i * 3] * GLASS.r; col[(vo + i) * 3 + 1] = c[i * 3 + 1] * GLASS.g; col[(vo + i) * 3 + 2] = c[i * 3 + 2] * GLASS.b; }
    else col.set(c, vo * 3);
    kind.fill(KIND[p.kind] ?? 2, vo, vo + n);
    const gi = g.index!.array;
    for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
    vo += n; io += gi.length;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

let one: THREE.MeshStandardMaterial | null = null;
/** the whole car in one material: paint (tinted per car by aTint), glass, trim, metal and lamps told apart per vertex */
export function carOneMaterial(u: U): THREE.Material {
  if (one) return one;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.3, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = u.uBlink; sh.uniforms.uLampK = u.uLampK; sh.uniforms.uHeadK = u.uHeadK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + MIRROR_PARS + '\nattribute vec4 aLamp; attribute float aKind; attribute vec3 aTint; varying vec4 vLamp; varying vec3 vLocal; varying vec3 vRMK;')
      .replace('#include <color_vertex>', `#include <color_vertex>
vColor.rgb *= mix(vec3(1.0), aTint, step(aKind, 0.5));
// roughness, metalness, lamp
vRMK = aKind < 0.5 ? vec3(0.35, 0.3, 0.0) : aKind < 1.5 ? vec3(0.1, 0.6, 0.0) : aKind < 2.5 ? vec3(0.8, 0.0, 0.0) : aKind < 3.5 ? vec3(0.3, 0.8, 0.0) : vec3(0.1, 0.55, 1.0);`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp; vLocal = position;' + MIRROR_VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBlink; uniform float uLampK; uniform float uHeadK; varying vec4 vLamp; varying vec3 vLocal; varying vec3 vRMK;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float lowK = smoothstep(0.1, 0.6, vLocal.y);
diffuseColor.rgb *= mix(vec3(0.6, 0.56, 0.5), vec3(1.0), lowK);
vec3 lampCol = diffuseColor.rgb * vRMK.z;
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.33))), diffuseColor.rgb, 0.75) * 0.45, vRMK.z);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(min(1.0, vRMK.x + 0.3), vRMK.x, lowK);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRMK.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = lampCol;\n' + LAMP);
  };
  m.customProgramCacheKey = () => 'veh-one';
  one = m;
  return m;
}
const shared = new Map<string, THREE.Material>();
/** the material for a group of parts, shared by every car (the paint takes each car's own colour per instance) */
export function carMaterial(kind: string, lod: number, u: U): THREE.Material {
  const far = lod > 1;
  const key = `${kind}${far ? 's' : ''}`;
  const have = shared.get(key);
  if (have) return have;
  let m: THREE.MeshStandardMaterial;
  switch (kind) {
    case 'paint':
      m = far ? new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.3, roughness: 0.35 })
        : new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.32, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.1 });
      break;
    case 'glass':
      m = far ? new THREE.MeshStandardMaterial({ color: 0x0a0d10, vertexColors: true, metalness: 0.6, roughness: 0.1 })
        : new THREE.MeshPhysicalMaterial({ color: 0x07090b, vertexColors: true, metalness: 0.25, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 });
      break;
    case 'metal': m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.8, roughness: 0.3 }); break;
    // (a lamp unlit is a glossy lens over a reflector: it shows the sky, not a flat colour)
    case 'lamp': m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.1, metalness: 0.55, emissive: 0xffffff, emissiveIntensity: 1 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8 }); break;
  }
  const lamp = kind === 'lamp', body = kind === 'paint' || kind === 'matte';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = u.uBlink; sh.uniforms.uLampK = u.uLampK; sh.uniforms.uHeadK = u.uHeadK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + MIRROR_PARS + '\nattribute vec4 aLamp; varying vec4 vLamp; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp; vLocal = position;' + MIRROR_VERT);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBlink; uniform float uLampK; uniform float uHeadK; varying vec4 vLamp; varying vec3 vLocal;');
    if (body) {
      // road film low on the body, and the dark under the car
      f = f
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat lowK = smoothstep(0.1, 0.6, vLocal.y);\ndiffuseColor.rgb *= mix(vec3(0.6, 0.56, 0.5), vec3(1.0), lowK);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(min(1.0, roughnessFactor + 0.3), roughnessFactor, lowK);');
    }
    // a lamp glows in its own colour (painted per vertex); its lens is a dark tint of it
    if (lamp) f = f
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lampCol = diffuseColor.rgb;\ndiffuseColor.rgb = mix(vec3(dot(lampCol, vec3(0.33))), lampCol, 0.75) * 0.45;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = lampCol;\n' + LAMP);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `veh-${kind}-${far ? 's' : 'p'}`;
  shared.set(key, m);
  return m;
}
