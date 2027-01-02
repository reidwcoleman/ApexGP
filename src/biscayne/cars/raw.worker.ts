import { parseBx, unzip } from '../bx';
import { carveBody, type Plan, type Run } from './carve.raw';
import { detailData } from './detail.raw';
import { raw } from './raw';
self.onmessage = async (e: MessageEvent) => { const { id, buf, cut, detail } = e.data; const say = (o: object, move: ArrayBuffer[]) => (self as any).postMessage({ id, ...o }, move); try {
  /* the tile of small surface detail (detail.ts) */ if (detail) { const d = detailData(); return say({ d }, [d.buffer as ArrayBuffer]); }
  /* a body made fit to be crushed (hero.ts) */ if (cut) { const { flat, ix, runs, scale, plan } = cut as { flat: any; ix: Uint16Array; runs: Run[]; scale: number; plan: Plan }, o = carveBody(flat, ix, runs, scale, plan); return say({ o, runs }, [o.ix.buffer as ArrayBuffer, ...Object.values(o.at).map((a) => a.array.buffer)]); }
  const f = parseBx(await unzip(new Response(buf))), out: Record<string, any> = {}, move: ArrayBuffer[] = []; for (const [k, info] of Object.entries<any>(f.meta.meshes)) { const r = out[k] = raw(f.a, k, info); for (const x of [r.P, r.N, r.u, r.c, r.D, r.i]) move.push(x.buffer as ArrayBuffer); } say({ meta: f.meta, out }, move); } catch (err) { say({ bad: String(err) }, []); } };
