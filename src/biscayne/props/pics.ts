import * as THREE from 'three/webgpu';
import { ROOT } from '../bx';
import { pause, turn } from '../packs';
/** The pictures of the props. Each lies on the chip at its full size from the start, but begins with a small copy of itself (props/s/*, made by blender/props/first_models.py; leaves and far trees: with their own small levels, leafm and farm). The real ones follow after the first frame, a piece a frame, into the same texture.
 *  A picture goes from the file to the chip without passing through the page's memory: unpacked beside the main thread, then copied by the graphics process */
const bits = async (f: string, o: ImageBitmapOptions = {}, cut?: [number, number, number, number]) => { const r = await fetch(ROOT + 'props/' + f); if (!r.ok) throw new Error(`${r.status} ${f}`); const b = await r.blob(), q: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...o }; return cut ? createImageBitmap(b, ...cut, q) : createImageBitmap(b, q); };
export interface Pic { tex: THREE.Texture; file: string[]; /** the hand-made small levels: file, the level it begins with */ own?: [string, number]; across: number; down: number; layers: number; w: number; h: number }
export class Pics {
  private be: any; private dev: GPUDevice; constructor(private r: THREE.WebGPURenderer) { this.be = r.backend; this.dev = this.be.device; }
  private gpu(t: THREE.Texture) { return this.be.get(t).texture as GPUTexture; }
  private put(p: Pic, im: ImageBitmap, level: number, x: number, y: number, layer: number) { this.dev.queue.copyExternalImageToTexture({ source: im, origin: [x, y] }, { texture: this.gpu(p.tex), mipLevel: level, origin: [0, 0, layer], premultipliedAlpha: false }, [Math.max(1, p.w >> level), Math.max(1, p.h >> level)]); }
  /** room on the chip, nothing in it yet. Layers = pieces of one sheet (across x down) or one file each */
  make(file: string[], w: number, h: number, srgb: boolean, o: { across?: number; down?: number; flat?: boolean; own?: [string, number] } = {}): Pic {
    const across = o.across ?? 1, down = o.down ?? 1, layers = file.length * across * down, t = (o.flat ? new THREE.Texture({ width: w, height: h } as any) : new THREE.DataArrayTexture(null as any, w, h, layers)) as THREE.Texture; t.flipY = false; t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = o.flat ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = o.flat ? 8 : across > 1 ? 4 : 2; t.name = 'props ' + file[0];
    (t as any).isRenderTargetTexture = true; /* (three then makes the texture and leaves its filling to whoever asked for it) */ this.r.initTexture(t); return { tex: t, file, own: o.own, across, down, layers, w, h };
  }
  private cells(p: Pic, im: ImageBitmap, first = 0) { for (let j = 0; j < p.down; j++) for (let i = 0; i < p.across; i++) this.put(p, im, 0, i * p.w, j * p.h, first + j * p.across + i); }
  /** from the copy of half the size */
  async small(p: Pic) { const im = await bits('s/' + p.file[0], { resizeWidth: p.w * p.across, resizeHeight: p.h * p.down, resizeQuality: 'low' }); this.cells(p, im); im.close(); this.be.generateMipmaps(p.tex); }
  /** the hand-made small levels; `up`: how many of the levels above are filled with the largest of them for the time being */
  async levels(p: Pic, up = 0, im?: ImageBitmap) { const [file, first] = p.own!, own = !im; im ??= await bits(file); const n = p.layers, W = Math.max(1, p.w >> first), H = Math.max(1, p.h >> first);
    if (up) await Promise.all(Array.from({ length: n }, async (_, a) => { for (let l = first - 1; l >= first - up; l--) { const b = await createImageBitmap(im!, a * W, 0, W, H, { resizeWidth: p.w >> l, resizeHeight: p.h >> l, resizeQuality: 'low', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); this.put(p, b, l, 0, 0, a); b.close(); } }));
    let y = 0; for (let l = first; l < this.gpu(p.tex).mipLevelCount; l++) { const h = Math.max(1, p.h >> l); if (y + h > im.height) break; for (let a = 0; a < n; a++) this.put(p, im, l, a * W, y, a); y += h; } if (own) im.close(); }
  /** the real one, over the small one */
  async real(p: Pic) { const own = p.own ? await bits(p.own[0]) : undefined; for (const [k, f] of p.file.entries()) { const im = await bits(f); await turn(); this.cells(p, im, k); im.close(); } await turn(); this.be.generateMipmaps(p.tex); if (own) { await this.levels(p, 0, own); own.close(); } await pause(); }
}
