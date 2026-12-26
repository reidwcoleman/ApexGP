import { loadBx, ROOT } from '../bx';
import type { Ctx } from '../ctx';
import { Net } from './net';
/** The map as the player's part needs it: streets, places, districts, water, lanes. Loads the ground for the physics by itself when the ground part is missing */
export interface Street { name: string; cls: number; pts: [number, number][] }
export interface Place { id: string; name: string; x: number; z: number; y: number; yaw: number; zone: string }
export interface City { bounds: number[]; streets: Street[]; zones: { id: string; name: string; poly: [number, number][]; box: number[] }[]; places: Place[]; tiles: Set<string>; net: Net; water: { ring: [number, number][]; hole: boolean }[]; zone(x: number, z: number): { id: string; name: string } | null; street(x: number, z: number, y: number, yaw: number): string; known(x: number, z: number): boolean }
const inside = (p: [number, number][], x: number, z: number) => { let k = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) k = !k; return k; };
export async function loadCity(): Promise<City> {
  const json = (f: string) => fetch(ROOT + f).then((r) => r.json()), [m, w, n] = await Promise.all([json('geo/map.json'), json('geo/water.json'), loadBx('geo/net.binz')]);
  const net = new Net(n.a as any, n.meta.streets ?? m.streets.map((s: Street) => s.name), n.meta.loops), tiles = new Set<string>(m.tiles.map((t: number[]) => t.join('_')));
  const zones = m.zones.map((z: any) => { const X = z.poly.map((p: number[]) => p[0]), Z = z.poly.map((p: number[]) => p[1]); return { ...z, box: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)] }; });
  const water = (w.polys as any[]).flatMap((r: any) => Array.isArray(r?.[0]?.[0]) ? r.map((q: any, i: number) => ({ ring: q, hole: i > 0 })) : [{ ring: r.ring ?? r.pts ?? r, hole: !!r.hole }]);
  return { bounds: m.bounds, streets: m.streets, zones, places: m.places, tiles, net, water, known: (x, z) => tiles.has(`${Math.floor(x / 256)}_${Math.floor(z / 256)}`),
    zone(x, z) { for (const q of zones) if (x > q.box[0] && x < q.box[2] && z > q.box[1] && z < q.box[3] && inside(q.poly, x, z)) return q; return null; },
    street(x, z, y, yaw) { const h = net.near(x, z, y, yaw, 24, (l) => net.a.kind[l] === 0 && !!net.name(l)); return h && h.d < 14 && Math.abs(h.y - y) < 4 ? net.name(h.lane).replace(/^I (?=\d)/, 'I-') : ''; } };
}
/** the ground part's stand-in: feeds ctx.ground around the player so that cars have something to stand on (drawn by ?only=_geo or _engine_ground) */
export class Tiles {
  private asked = new Map<string, Promise<void>>(); constructor(private c: Ctx, private city: City) { void loadBx('geo/walls.binz').then(({ a }) => { c.solids.addWalls('geo:walls', a.walls as Float32Array); c.solids.addPosts('geo:posts', a.posts as Float32Array); }); }
  around(x: number, z: number, r = 1): Promise<unknown> { const w: Promise<void>[] = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const ix = Math.floor(x / 256) + i, iz = Math.floor(z / 256) + j, k = `${ix}_${iz}`; if (!this.city.tiles.has(k)) continue; let p = this.asked.get(k); if (!p) { p = this.c.ground.loaded(ix * 256 + 1, iz * 256 + 1) ? Promise.resolve() : loadBx(`geo/g_${k}.binz`).then(({ a }) => { const p = (a.pos as Float32Array).slice(); for (let v = 0; v < p.length; v += 3) { p[v] += ix * 256; p[v + 2] += iz * 256; } (this.c.ground as any).add(k, ix * 256, iz * 256, 256, p, a.idx, a.kind); }); this.asked.set(k, p); } w.push(p); } return Promise.all(w); }
}
