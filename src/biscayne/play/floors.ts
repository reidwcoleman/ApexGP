import { KIND, type Ground, type Hit } from '../ctx';
/** Places to walk on that are not in the map's ground: floors of rooms, porches, docks, stairs, ramps. One list for everybody (`import { floors } from '../play/floors'`, or `ctx.sys.player.floors`): `ctx.ground.at` answers with them too, so that people,
 *  dogs, ragdolls and wheels stand on a dock like on a street. They are only felt, never drawn. Walls and railings go to `ctx.solids.addWalls` as everywhere.
 *  Where nothing lies near (the whole city) the question costs one comparison */
export interface Floor {
  /** a rectangle: its middle (world metres), its yaw (0 = its length runs south), width across and length along */ x?: number; z?: number; yaw?: number; w?: number; d?: number;
  /** or any outline: [[x, z], ...] world metres */ pts?: [number, number][];
  /** height over the sea; with `y1` it climbs along its length from y (back edge) to y1 (front edge, where yaw points) */ y: number; y1?: number;
  /** climbs in so many steps (they are walked as a slope, a foot never hangs over the edge) */ steps?: number;
  /** KIND of the surface (the sound of steps); wood when missing */ kind?: number;
  /** a room: the camera comes nearer, it sounds like a room */ inside?: boolean;
  /** nobody walks on it (a ceiling, a roof): only the camera stays below it */ lid?: boolean;
}
interface Put extends Floor { box: [number, number, number, number]; s: number; c: number; key: string; nx: number; ny: number; nz: number }
const C = 16, ck = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
class Floors {
  private groups = new Map<string, Put[]>(); private grid = new Map<number, Put[]>(); private B = [1e9, 1e9, -1e9, -1e9]; count = 0;
  /** all floors of one thing under one name; the same name again replaces them */
  add(key: string, list: Floor[]) {
    this.remove(key); const l = list.map((f): Put => { const s = Math.sin(f.yaw ?? 0), c = Math.cos(f.yaw ?? 0), w = (f.w ?? 1) / 2, d = (f.d ?? 1) / 2, k = f.pts ?? [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [f.x! + a * c + b * s, f.z! - a * s + b * c]), X = k.map((p) => p[0]), Z = k.map((p) => p[1]), g = f.y1 === undefined ? 0 : (f.y1 - f.y) / (f.d ?? 1), n = 1 / Math.hypot(g, 1); return { ...f, key, s, c, box: [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)], nx: -g * s * n, ny: n, nz: -g * c * n }; });
    this.groups.set(key, l); for (const f of l) { const b = f.box; for (let i = Math.floor(b[0] / C); i <= Math.floor(b[2] / C); i++) for (let j = Math.floor(b[1] / C); j <= Math.floor(b[3] / C); j++) { const h = ck(i, j), q = this.grid.get(h); q ? q.push(f) : this.grid.set(h, [f]); } } this.size();
  }
  remove(key: string) { const g = this.groups.get(key); if (!g) return; this.groups.delete(key); for (const [h, l] of this.grid) { const m = l.filter((f) => f.key !== key); if (m.length !== l.length) m.length ? this.grid.set(h, m) : this.grid.delete(h); } this.size(); }
  private size() { const B = this.B = [1e9, 1e9, -1e9, -1e9]; this.count = 0; for (const l of this.groups.values()) for (const f of l) { this.count++; B[0] = Math.min(B[0], f.box[0]); B[1] = Math.min(B[1], f.box[1]); B[2] = Math.max(B[2], f.box[2]); B[3] = Math.max(B[3], f.box[3]); } }
  /** height of this floor there, NaN beside it */
  private over(f: Put, x: number, z: number): number {
    const b = f.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return NaN;
    if (f.pts) { let k = false; const p = f.pts; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) k = !k; return k ? f.y : NaN; }
    const dx = x - f.x!, dz = z - f.z!, a = dx * f.c - dz * f.s, e = dx * f.s + dz * f.c; if (Math.abs(a) > (f.w ?? 1) / 2 || Math.abs(e) > (f.d ?? 1) / 2) return NaN; return f.y1 === undefined ? f.y : f.y + (f.y1 - f.y) * (e / (f.d ?? 1) + .5);
  }
  /** the floor one stands on at height `near` (the topmost one when it is left out), like Ground.at */
  at(x: number, z: number, near?: number): (Hit & { floor: Floor }) | null {
    const B = this.B; if (x < B[0] || x > B[2] || z < B[1] || z > B[3]) return null; const l = this.grid.get(ck(Math.floor(x / C), Math.floor(z / C))); if (!l) return null; let best: Put | null = null, by = 0, score = 1e9; const top = near === undefined ? 1e9 : near + 1.2;
    for (const f of l) { if (f.lid) continue; const y = this.over(f, x, z); if (y !== y) continue; const sc = near === undefined ? -y : y > top ? 1e6 + y - top : top - y; if (sc < score) { score = sc; best = f; by = y; } } return best && { y: by, nx: best.nx, ny: best.ny, nz: best.nz, kind: best.kind ?? KIND.wood, floor: best };
  }
  /** the lowest floor or lid above y (99 = open sky) */
  above(x: number, z: number, y: number): number { const B = this.B; if (x < B[0] || x > B[2] || z < B[1] || z > B[3]) return 99; let o = 99; for (const f of this.grid.get(ck(Math.floor(x / C), Math.floor(z / C))) ?? []) { const h = this.over(f, x, z); if (h > y && h < o) o = h; } return o; }
  /** in a room? */ inside(x: number, z: number, y: number): boolean { const h = this.at(x, z, y - .6); return !!h?.floor.inside && Math.abs(h.y - y) < 1.4; }
}
export const floors = new Floors();
/** the ground answers with floors as well: whatever lies higher below the asker's knees */
export function withFloors<T extends Ground>(g: T): T {
  const plain = g.at.bind(g); g.at = (x, z, near) => { const f = floors.at(x, z, near), h = plain(x, z, near); if (!f) return h; if (!h) return f; if (near === undefined) return f.y > h.y ? f : h; const top = near + 1.2, s = (y: number) => (y > top ? 1e6 + y - top : top - y); return s(f.y) <= s(h.y) ? f : h; }; return g;
}
