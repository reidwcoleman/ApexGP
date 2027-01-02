import type * as THREE from 'three/webgpu';
import { ROOT } from './bx';
import { afterwards, small, turn } from './packs';
/** Surfaces (ground, walls, paintings) begin with a small copy of their picture; the real one follows while one drives: unpacked and made smaller step by step in a worker, written to the chip a strip a frame, so that no frame is late for it */
export interface Fine { tex: THREE.DataArrayTexture; layer: number; /** under ROOT */ file: string; planes?: boolean; /** colours not multiplied by alpha */ raw?: boolean }
/** the picture to begin with, or the real one if there is no small copy */
export async function begin(file: string): Promise<Blob> { return (await small())?.get(file) ?? (await fetch(ROOT + file)).blob(); }
/** a picture of its own (no array): `make` is called with the small copy, `anew` later with the real one. The texture is let go in between, since its size changes */
export async function grow(tex: THREE.Texture, file: string, rank: number): Promise<void> { const bmp = async (b: Blob) => (await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })) as any; tex.image = await bmp(await begin(file)); tex.needsUpdate = true; if ((await small())?.get(file)) afterwards(async () => { const b = await bmp(await (await fetch(ROOT + file)).blob()); await turn(); tex.dispose(); tex.image = b; tex.needsUpdate = true; }, rank); }
const team: Worker[] = []; let next = 0; const wait = new Map<number, (o: any) => void>();
const levels = (m: object) => new Promise<{ out?: Uint8Array[]; bad?: string }>((ok) => { const id = ++next; let w = team[id % 2]; if (!w) { w = team[id % 2] = new Worker(new URL('./finer.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); }; } wait.set(id, ok); w.postMessage({ ...m, id }); });
/** `rank`: when it is its turn (packs.ts), the first of the list first */ export function finer(r: THREE.WebGPURenderer, list: Fine[], rank = 10) {
  for (const [q, f] of list.entries()) afterwards(async () => {
    if (!(await small())?.get(f.file)) return; const { width, height, data } = f.tex.image as unknown as { width: number; height: number; data: Uint8Array }, blob = await (await fetch(ROOT + f.file)).blob(), { out, bad } = await levels({ blob, w: width, h: height, srgb: f.tex.colorSpace === 'srgb', planes: !!f.planes, raw: !!f.raw }); if (!out) { console.warn('finer:', f.file, bad); return; }
    const be = r.backend as any, dev = be.device as GPUDevice | undefined, to = dev && (be.get(f.tex).texture as GPUTexture | undefined); if (!dev || !to) { data.set(out[0], f.layer * width * height * 4); f.tex.needsUpdate = true; return; }
    /* the smallest first: what is far away changes before what is near */ for (let l = Math.min(out.length, to.mipLevelCount) - 1; l >= 0; l--) { const W = Math.max(1, width >> l), H = Math.max(1, height >> l), strips = Math.ceil(W * H / 5e5); for (let k = 0; k < strips; k++) { const y = Math.floor(H * k / strips), h = Math.floor(H * (k + 1) / strips) - y; dev.queue.writeTexture({ texture: to, mipLevel: l, origin: [0, y, f.layer] }, out[l] as any, { offset: y * W * 4, bytesPerRow: W * 4, rowsPerImage: H }, [W, h, 1]); if (l < 2) await turn(); } }
  }, rank + q);
}
