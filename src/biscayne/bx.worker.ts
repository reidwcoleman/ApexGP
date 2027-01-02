import { parseBx, unzip } from './bx';
/** Unpacking beside the page (loadBx in bx.ts). Arrays that share one buffer go over together */
self.onmessage = async (e: MessageEvent) => { const { id, buf } = e.data; try { const o = parseBx(await unzip(new Response(buf))); (self as any).postMessage({ id, o }, [...new Set(Object.values(o.a).map((x) => x.buffer))]); } catch (err) { (self as any).postMessage({ id, bad: String(err) }); } };
