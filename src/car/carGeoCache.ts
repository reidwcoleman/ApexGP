import * as THREE from 'three';
import type { CarGeoLevel } from './carGeometry.ts';

/**
 * The car's three detail levels as one buffer, for the between-visits cache (pixelCache keepData):
 * building them is ~0.3–0.4 s of mesh generation on an M1 at every boot, and the result is the same
 * for a given build. A JSON header (the levels' shape, with each geometry as a reference into a table:
 * attributes, index, groups) then the typed arrays end to end, 8-byte aligned. Geometries referenced
 * twice come back as one object, as they were built.
 */

type ArrCtor = { new (b: ArrayBuffer, o: number, n: number): ArrayLike<number> & { byteLength: number; buffer: ArrayBufferLike; byteOffset: number }; BYTES_PER_ELEMENT: number };
const TYPES: Record<string, ArrCtor> = {
  Float32Array: Float32Array as unknown as ArrCtor,
  Uint32Array: Uint32Array as unknown as ArrCtor,
  Uint16Array: Uint16Array as unknown as ArrCtor,
  Uint8Array: Uint8Array as unknown as ArrCtor,
  Int16Array: Int16Array as unknown as ArrCtor,
  Int8Array: Int8Array as unknown as ArrCtor,
  Int32Array: Int32Array as unknown as ArrCtor,
  Float64Array: Float64Array as unknown as ArrCtor,
};
type ArrRef = { t: string; o: number; n: number };
type GeoRef = { a: { name: string; s: number; z: boolean; d: ArrRef }[]; i: ArrRef | null; g: { start: number; count: number; materialIndex?: number }[] };

/** null if something in the levels isn't a plain geometry this can carry (then nothing is stored) */
export function packCarGeo(levels: CarGeoLevel[]): ArrayBuffer | null {
  const geos: GeoRef[] = [];
  const ids = new Map<THREE.BufferGeometry, number>();
  const chunks: ArrayBufferView[] = [];
  let bytes = 0;
  const arr = (v: ArrayBufferView & { length: number }): ArrRef | null => {
    const t = v.constructor.name;
    if (!TYPES[t]) return null;
    bytes = (bytes + 7) & ~7;
    const ref = { t, o: bytes, n: v.length };
    chunks.push(v);
    (v as unknown as { __o: number }).__o = bytes;
    bytes += v.byteLength;
    return ref;
  };
  let ok = true;
  const geo = (g: THREE.BufferGeometry): number => {
    const have = ids.get(g);
    if (have !== undefined) return have;
    if (Object.keys(g.morphAttributes).length) ok = false;
    const a: GeoRef['a'] = [];
    for (const [name, at] of Object.entries(g.attributes)) {
      const b = at as THREE.BufferAttribute;
      if (!b.isBufferAttribute) {
        ok = false;
        continue;
      }
      const d = arr(b.array as unknown as ArrayBufferView & { length: number });
      if (!d) ok = false;
      else a.push({ name, s: b.itemSize, z: b.normalized, d });
    }
    const i = g.index ? arr(g.index.array as unknown as ArrayBufferView & { length: number }) : null;
    if (g.index && !i) ok = false;
    geos.push({ a, i, g: g.groups.map((x) => ({ ...x })) });
    ids.set(g, geos.length - 1);
    return geos.length - 1;
  };
  const walk = (v: unknown): unknown => {
    if (v === null || v === undefined || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v ?? null;
    if ((v as THREE.BufferGeometry).isBufferGeometry) return { $g: geo(v as THREE.BufferGeometry) };
    if (Array.isArray(v)) return v.map(walk);
    if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = walk(x);
      return o;
    }
    ok = false;
    return null;
  };
  const shape = levels.map(walk);
  if (!ok) return null;
  const head = new TextEncoder().encode(JSON.stringify({ shape, geos }));
  const base = (4 + head.length + 7) & ~7;
  const out = new ArrayBuffer(base + bytes);
  new Uint32Array(out, 0, 1)[0] = head.length;
  new Uint8Array(out, 4, head.length).set(head);
  const u8 = new Uint8Array(out);
  for (const c of chunks) {
    u8.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), base + (c as unknown as { __o: number }).__o);
    delete (c as unknown as { __o?: number }).__o;
  }
  return out;
}

/** the levels back from packCarGeo's buffer (null if it doesn't read) */
export function unpackCarGeo(buf: ArrayBuffer): CarGeoLevel[] | null {
  try {
    const n = new Uint32Array(buf, 0, 1)[0];
    const { shape, geos } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { shape: unknown[]; geos: GeoRef[] };
    const base = (4 + n + 7) & ~7;
    const arr = (r: ArrRef) => {
      const C = TYPES[r.t];
      // (a copy: each attribute owns its array, as when built)
      return new C(buf.slice(base + r.o, base + r.o + r.n * C.BYTES_PER_ELEMENT), 0, r.n);
    };
    const made = geos.map((gr) => {
      const g = new THREE.BufferGeometry();
      for (const a of gr.a) g.setAttribute(a.name, new THREE.BufferAttribute(arr(a.d) as unknown as THREE.TypedArray, a.s, a.z));
      if (gr.i) g.setIndex(new THREE.BufferAttribute(arr(gr.i) as unknown as THREE.TypedArray, 1));
      for (const x of gr.g) g.addGroup(x.start, x.count, x.materialIndex);
      return g;
    });
    const walk = (v: unknown): unknown => {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) return v.map(walk);
      const o = v as Record<string, unknown>;
      if (typeof o.$g === 'number') return made[o.$g];
      const r: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(o)) r[k] = walk(x);
      return r;
    };
    return shape.map(walk) as CarGeoLevel[];
  } catch {
    return null;
  }
}
