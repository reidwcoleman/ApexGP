import * as THREE from 'three/webgpu';
/** Prints and weaves for shirts, dresses, shorts, drawn in made.ts (nobody's logo, nobody's design): red = how much of the first ink, green = of the second. They tile. */
export const PRINT = { none: 0, breton: 1, pin: 2, gingham: 3, palm: 4, hibiscus: 5, dots: 6, madras: 7, guayabera: 8, tiedye: 9, ditsy: 10, zigzag: 11, shells: 12, wide: 13, /** a football shirt: one picture over the whole garment */ jersey: 18, jersey2: 19 } as const;
const N = 512, L = 20;
/** the texture round the picture that was drawn in a worker */ export function patterns(out: Uint8Array): THREE.Texture {
  const t = new THREE.DataArrayTexture(out, N, N, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.generateMipmaps = true; t.needsUpdate = true; return t; }
