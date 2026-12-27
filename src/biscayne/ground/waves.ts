import * as THREE from 'three/webgpu';
import { aside } from '../pics';
import { FRAMES, SIZE } from './wavedata';
/** A patch of wind-blown water that tiles in space and in time: slopes (r = along x, g = along z), their squares (b, for the roughness of water too far to see its waves) and height (a).
 *  FRAMES pictures; the longest waves are a third of the tile, the shortest a 48th. Made at the start (a quarter of a second), nothing to download */
export { FRAMES, RANGE, SIZE } from './wavedata';
export async function waveTexture(): Promise<THREE.DataArrayTexture> {
  const [data] = await aside('waves'), N = SIZE;
  const t = new THREE.DataArrayTexture(data as any, N, N, FRAMES); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t;
}
