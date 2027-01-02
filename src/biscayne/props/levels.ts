import type * as THREE from 'three/webgpu';
import { ROOT } from '../bx';
/** The smaller levels of the leaf pictures and of the far trees, made by hand (tools/biscayne/blender/props/leafmips.py) over the ones the chip has averaged: those melt leaves, the dark between them and the holes into one flat tone.
 *  The picture is unpacked beside the main thread and handed to the chip as it is, no canvas in between (which would turn clear dots black). Without WebGPU the averaged ones stay. `first` = the level the file begins with, `across` = layers side by side, each level under the one before.
 *  Returns true when they are in. */
export async function levels(r: THREE.WebGPURenderer, tex: THREE.Texture, file: string, first: number, across: number): Promise<boolean> {
  const be = r.backend as any, dev = be.device as GPUDevice | undefined; if (!dev) return false; const q = await fetch(ROOT + 'props/' + file); if (!q.ok) return false;
  const im = await createImageBitmap(await q.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); for (let i = 0; i < 600 && !be.get(tex).texture; i++) await new Promise((ok) => setTimeout(ok, 50));
  const to = be.get(tex).texture as GPUTexture | undefined; if (!to || to.width === 1) return false; let y = 0;
  for (let l = first; l < to.mipLevelCount; l++) { const w = Math.max(1, to.width >> l), h = Math.max(1, to.height >> l); if (y + h > im.height) break; for (let a = 0; a < across; a++) dev.queue.copyExternalImageToTexture({ source: im, origin: [a * (to.width >> first), y] }, { texture: to, mipLevel: l, origin: [0, 0, a], premultipliedAlpha: false }, [w, h]); y += h; }
  im.close(); return true;
}
