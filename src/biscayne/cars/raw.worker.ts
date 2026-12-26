import { parseBx, unzip } from '../bx';
import { raw } from './raw';
self.onmessage = async (e: MessageEvent) => { const { id, buf } = e.data; try { const f = parseBx(await unzip(new Response(buf))), out: Record<string, any> = {}, move: ArrayBuffer[] = []; for (const [k, info] of Object.entries<any>(f.meta.meshes)) { const r = out[k] = raw(f.a, k, info); for (const x of [r.P, r.N, r.u, r.c, r.D, r.i]) move.push(x.buffer as ArrayBuffer); } (self as any).postMessage({ id, meta: f.meta, out }, move); } catch (err) { (self as any).postMessage({ id, bad: String(err) }); } };
