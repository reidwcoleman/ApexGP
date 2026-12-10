import * as THREE from 'three';
import { makeKitMaterial, makeCarGlass } from './kitMaterial';
import { WHITE, type Scans } from '../assets/kit';
import type { Sky } from '../world/sky';
import type { Pipeline } from './post';

/**
 * The big shaders, built while the city is still downloading. Each stand-in here has the same switches as something
 * the game draws (world/city.ts, world/parked.ts, entities/vehicle.ts), so the renderer finds the finished program when
 * the real thing turns up. A switch that differs only means that one is built later, as before: check with
 * `swBoot.programs` (what was left to build) after changing a material or adding a light.
 */
export function warmShaders(pipe: Pipeline, sky: Sky, scans: Scans) {
  const stage = new THREE.Scene();
  // the same lights as the game (render/fx.ts's flash, game.ts's headlight): their number is part of every shader
  stage.add(new THREE.PointLight(0xffffff, 0), new THREE.SpotLight(0xffffff, 0));
  const tri = new THREE.BufferGeometry();
  const attr = (n: string, size: number) => tri.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * size), size));
  attr('position', 3);
  attr('normal', 4);
  attr('uv', 2);
  attr('uv1', 2);
  attr('color', 4);
  attr('aMat', 4);
  attr('iTint', 3);
  const tex = { albedo: scans.albedo, normal: scans.normal };
  const ao = WHITE.clone();
  const put = (mat: THREE.Material, inst: boolean, side: THREE.Side = THREE.FrontSide) => {
    mat.side = side;
    stage.add(inst ? new THREE.InstancedMesh(tri, mat, 1) : new THREE.Mesh(tri, mat));
  };
  put(makeKitMaterial(tex), false);
  put(makeKitMaterial(tex), true);
  put(makeKitMaterial(tex), true, THREE.DoubleSide);
  put(makeKitMaterial({ ...tex, ao }), true);
  put(makeKitMaterial({ ...tex, ao }), true, THREE.DoubleSide);
  put(makeKitMaterial({ ...tex, ao }), false);
  put(makeKitMaterial({ ...tex, ao, instanced: true, grime: true }), true);
  put(makeKitMaterial({ ...tex, instanced: true, grime: true }), true);
  put(makeKitMaterial({ ...tex, ao, physical: true, car: true, instanced: true }), true);
  put(makeKitMaterial({ ...tex, physical: true, car: true, instanced: true }), true);
  put(makeKitMaterial({ ...tex, ao, physical: true, car: true }), false);
  put(makeKitMaterial({ ...tex, physical: true, car: true }), false);
  put(makeCarGlass(), true);
  put(makeCarGlass(), false);
  sky.prime(stage);
  pipe.compile(stage);
  return stage; // (held on to until the game has compiled its own: a program goes when its last material does)
}
