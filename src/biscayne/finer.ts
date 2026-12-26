import type * as THREE from 'three/webgpu';
import { ROOT } from './bx';
import { afterwards, pause, small } from './packs';
/** Surfaces (ground, walls, paintings) begin with a small copy of their picture; the real one follows while one drives: unpacked and made smaller step by step in a worker, written to the chip a strip a frame, so that no frame is late for it */
export interface Fine { tex: THREE.DataArrayTexture; layer: number; /** under ROOT */ file: string; planes?: boolean; /** colours not multiplied by alpha */ raw?: boolean }
/** the picture to begin with, or the real one if there is no small copy */
export async function begin(file: string): Promise<Blob> { return (await small())?.get(file) ?? (await fetch(ROOT + file)).blob(); }
let w: Worker | null = null, next = 0; const wait = new Map<number, (o: any) => void>();
const levels = (m: object) => new Promise<{ out?: Uint8Array[]; bad?: string }>((ok) => { if (!w) { w = new Worker(new URL('./finer.worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { wait.get(e.data.id)?.(e.data); wait.delete(e.data.id); }; } const id = ++next; wait.set(id, ok); w.postMessage({ ...m, id }); });
export function finer(r: THREE.WebGPURenderer, list: Fine[]) {
  for (const f of list) afterwards(async () => {
    if (!(await small())?.get(f.file)) return; const { width, height, data } = f.tex.image as unknown as { width: number; height: number; data: Uint8Array }, blob = await (await fetch(ROOT + f.file)).blob(), { out, bad } = await levels({ blob, w: width, h: height, srgb: f.tex.colorSpace === 'srgb', planes: !!f.planes, raw: !!f.raw }); if (!out) { console.warn('finer:', f.file, bad); return; }
    const be = r.backend as any, dev = be.device as GPUDevice | undefined, to = dev && (be.get(f.tex).texture as GPUTexture | undefined); if (!dev || !to) { data.set(out[0], f.layer * width * height * 4); f.tex.needsUpdate = true; return; }
    /* the smallest first: what is far away changes before what is near */ for (let l = Math.min(out.length, to.mipLevelCount) - 1; l >= 0; l--) { const W = Math.max(1, width >> l), H = Math.max(1, height >> l), strips = l === 0 ? 4 : 1; for (let k = 0; k < strips; k++) { const y = Math.floor(H * k / strips), h = Math.floor(H * (k + 1) / strips) - y; dev.queue.writeTexture({ texture: to, mipLevel: l, origin: [0, y, f.layer] }, out[l] as any, { offset: y * W * 4, bytesPerRow: W * 4, rowsPerImage: H }, [W, h, 1]); if (l < 2) await pause(); } }
  });
}
