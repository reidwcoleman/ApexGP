import { Batch, SEEN, SHADE, FARSHADE } from '../render/batch';
import * as THREE from 'three';
import { noFarShadow } from './sky';
import { shareGeometry, type Kit, type KitObject } from '../assets/kit';
import { makeKitMaterial } from '../render/kitMaterial';
import { buildMap, roadNet, type CityMap, type Lot, SEA_Y } from './map';
import { CollisionWorld, type Box } from '../physics/collide';
import type { LooseProps } from './loose';
import { LITE } from '../lite/lite';

/**
 * Builds Coral Bay from the map and the Blender kits: the ground (roads with painted
 * markings, kerbs and sidewalks, medians, plazas, lawns, sand, docks, seawalls, causeway decks
 * on piers) in the kit vertex format so it shares the kit material, then every building and
 * prop as chunked InstancedMeshes, with their colliders in the collision world.
 */

export interface Textures {
  albedo: THREE.DataArrayTexture;
  normal: THREE.DataArrayTexture;
  /** the cars' own textures */
  cars?: Textures;
  /** the imported street furniture's (kit 'sets') */
  sets?: Textures;
}

/** builds geometry in the kit vertex format */
export class GeoBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  mat: number[] = [];
  idx: number[] = [];
  constructor(private layers: string[]) {}
  layer(name: string) {
    const i = this.layers.indexOf(name);
    return i < 0 ? 0 : i;
  }
  /** a quad (CCW seen from the normal side); uv from world xz / tile (or given) */
  quad(p: number[][], layer: string, tile: number, color: [number, number, number] = [1, 1, 1], rough = 1, uvs?: number[][], flags = 0, metal = 0) {
    const base = this.pos.length / 3;
    const a = p[0], b = p[1], c = p[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const L = this.layer(layer);
    for (let k = 0; k < 4; k++) {
      const q = p[k];
      this.pos.push(q[0], q[1], q[2]);
      this.nrm.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0);
      if (uvs) this.uv.push(uvs[k][0], uvs[k][1]);
      else if (Math.abs(ny) > 0.7) this.uv.push(q[0] / tile, q[2] / tile);
      else if (Math.abs(nx) > Math.abs(nz)) this.uv.push(q[2] / tile, q[1] / tile);
      else this.uv.push(q[0] / tile, q[1] / tile);
      const c8 = (v: number) => Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, v), 1 / 2.2) * 255)));
      this.col.push(c8(color[0]), c8(color[1]), c8(color[2]), c8(rough));
      this.mat.push(L, Math.round(metal * 255), flags, 0);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  /** horizontal rectangle at height y (normal up) */
  rect(x0: number, z0: number, x1: number, z1: number, y: number, layer: string, tile: number, color?: [number, number, number], rough = 1) {
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], layer, tile, color, rough);
  }
  /** a box (sides + top) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, layer: string, tile: number, color?: [number, number, number], rough = 1, bottom = false) {
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], layer, tile, color, rough);
    this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], layer, tile, color, rough);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], layer, tile, color, rough);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], layer, tile, color, rough);
    this.rect(x0, z0, x1, z1, y1, layer, tile, color, rough);
    if (bottom) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], layer, tile, color, rough);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nrm), 4, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(this.uv.length), 2, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.mat), 4, false));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// (road paint is never white-white: a worn, dusty off-white and a dull amber)
const WHITE: [number, number, number] = [0.68, 0.68, 0.65];
const YELLOW: [number, number, number] = [0.78, 0.56, 0.12];

export interface PlacedInstance {
  type: string;
  /** what it is drawn by: a block of its own kind, or the street pieces' one draw */
  mesh: THREE.InstancedMesh | Batch;
  index: number;
  x: number;
  z: number;
  rot: number;
  /** its collider (knocked: not alive) */
  box?: Box;
  /** where it stood, while it is off its spot */
  stood?: THREE.Matrix4;
}

/** the view is tested this many degrees wider all round, and every thing this many metres fatter, than it really is:
 *  it is tested again once the view turns 5 degrees or moves this far */
const MARGIN = 9;
const MOVE = 3;

/** street furniture a car, a blast or a bullet storm sends flying (besides what the kit marks breakable) */
/** the imported street pieces, all in one draw (the full renderer): each one's place, size, how far off it changes to its
 *  light version and how far off it goes */
interface Pieces {
  batch: Batch;
  hi: Int16Array;
  lo: Int16Array;
  /** x, y, z, radius (< 0: knocked off its spot), near range, far range */
  at: Float32Array;
  small: Uint8Array;
}

const KNOCKABLE = new Set(['bench', 'bollard', 'lounger', 'umbrella_a', 'umbrella_b']);

export class City {
  readonly map: CityMap;
  readonly group = new THREE.Group();
  readonly collide = new CollisionWorld();
  readonly materials: THREE.Material[] = [];
  /** (the full renderer) the ground and its paint: one piece each, drawn whatever the view */
  private always: THREE.Object3D[] = [];
  /** instanced chunks, with their visibility range */
  private chunks: { mesh: THREE.Object3D; cx: number; cz: number; range: number; near?: number }[] = [];
  /** light positions (street lamps) for the night pools */
  readonly lamps: THREE.Vector3[] = [];
  /** signal lamp positions per junction: [node id] -> world positions of the heads + their axis */
  readonly signals: { node: number; x: number; z: number; rot: number }[] = [];

  constructor(readonly kits: { buildings: Kit; props: Kit; lod?: Kit }, readonly tex: Textures) {
    const foot: Record<string, { min: THREE.Vector3; max: THREE.Vector3 }> = {};
    for (const [n, o] of kits.buildings.objects) foot[n] = { min: o.min, max: o.max };
    this.map = buildMap(foot);
    this.group.name = 'city';
    this.buildGround();
    this.buildBuildings();
    this.buildProps();
  }

  // ------------------------------------------------------------------------------- ground
  private buildGround() {
    const m = this.map;
    const layers = this.kits.buildings.layers;
    const g = new GeoBuilder(layers);
    const marks = new GeoBuilder(layers);
    const Y = 0.0;
    const KERB = 0.15;
    // land: tiles by zone (none under the ponds and the apron, which draw their own)
    const holes = m.rects.filter((q) => q.kind === 'pond' || q.kind === 'apron');
    for (const r of m.rects) {
      if (r.kind === 'land' || r.kind === 'swamp') {
        const tile = (x: number, z: number, step: number) => {
            const x1 = Math.min(r.x1, x + step), z1 = Math.min(r.z1, z + step);
            const mx = (x + x1) / 2, mz = (z + z1) / 2;
            // (a tile the water's edge runs through is laid in quarters, down to 10 m)
            if (step > 10 && holes.some((q) => q.kind === 'pond' && x < q.x1 && x1 > q.x0 && z < q.z1 && z1 > q.z0 && !(x >= q.x0 && x1 <= q.x1 && z >= q.z0 && z1 <= q.z1))) {
              for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (x + (a * step) / 2 < r.x1 && z + (b * step) / 2 < r.z1) tile(x + (a * step) / 2, z + (b * step) / 2, step / 2);
              return;
            }
            if (holes.some((q) => mx > q.x0 && mx < q.x1 && mz > q.z0 && mz < q.z1)) return;
            const zone = m.zoneAt(mx, mz);
            const kind = r.kind === 'swamp' ? 'grass' : zone === 'downtown' || zone === 'port' || zone === 'airport' ? 'plaza' : zone === 'deco' ? 'pavers' : 'grass';
            const glades = zone === 'glades';
            if (kind === 'grass') g.rect(x, z, x1, z1, Y - 0.02, 'leafy_grass', 5, glades ? [0.5, 0.68, 0.3] : r.kind === 'swamp' ? [0.56, 0.76, 0.4] : [0.58, 0.84, 0.4]);
            else if (kind === 'plaza') g.rect(x, z, x1, z1, Y - 0.02, 'concrete_floor_01', 4, [0.95, 0.95, 0.93]);
            else g.rect(x, z, x1, z1, Y - 0.02, 'concrete_pavers_02', 3, [1, 0.97, 0.94]);
        };
        for (let x = r.x0; x < r.x1; x += 40) for (let z = r.z0; z < r.z1; z += 40) tile(x, z, 40);
        // seawall around the land edge (down to the seabed)
        this.seawall(g, r.x0, r.z0, r.x1, r.z1);
      } else if (r.kind === 'park') {
        g.rect(r.x0, r.z0, r.x1, r.z1, Y + 0.01, 'leafy_grass', 5, [0.6, 0.82, 0.42]);
        // a promenade path down the middle of the park
        g.rect(r.x0 + 10, r.z0, r.x0 + 16, r.z1, Y + 0.03, 'herringbone_pavement', 3, [1, 0.92, 0.85]);
      } else if (r.kind === 'sand') {
        // a sloped beach down into the surf (along x or z)
        const steps = 22;
        const alongX = r.slope?.axis !== 'z';
        const a0 = alongX ? r.x0 : r.z0, a1 = (alongX ? r.x1 : r.z1) + 20;
        const b0 = alongX ? r.z0 : r.x0, b1 = alongX ? r.z1 : r.x1;
        for (let k = 0; k < steps; k++) {
          const ua = a0 + ((a1 - a0) * k) / steps, ub = a0 + ((a1 - a0) * (k + 1)) / steps;
          const ya = alongX ? m.heightAt(ua, (b0 + b1) / 2) : m.heightAt((b0 + b1) / 2, ua);
          const yb = alongX ? m.heightAt(ub, (b0 + b1) / 2) : m.heightAt((b0 + b1) / 2, ub);
          for (let v = b0; v < b1; v += 60) {
            const v1 = Math.min(b1, v + 60);
            const q = alongX ? [[ua, ya, v1], [ub, yb, v1], [ub, yb, v], [ua, ya, v]] : [[v, ya, ua], [v1, ya, ua], [v1, yb, ub], [v, yb, ub]];
            g.quad(orientUp(q), 'coast_sand_01', 4, [1.08, 1.0, 0.86], 1);
          }
        }
      } else if (r.kind === 'lot') {
        this.lot(g, marks, r);
      } else if (r.kind === 'green') {
        g.rect(r.x0, r.z0, r.x1, r.z1, Y + 0.01, 'leafy_grass', 5, [0.58, 0.84, 0.4]);
        // paths crossing the lawn
        const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
        const pw = r.use ? 1.1 : 2;
        g.rect(cx - pw, r.z0, cx + pw, r.z1, Y + 0.03, 'herringbone_pavement', 3, [1, 0.92, 0.85]);
        g.rect(r.x0, cz - pw, r.x1, cz + pw, Y + 0.035, 'herringbone_pavement', 3, [1, 0.92, 0.85]);
      } else if (r.kind === 'pond') {
        // muddy banks shelving into dark water
        const sides: [number[], number[], number[]][] = [
          [[r.x0, r.z0], [r.x1, r.z0], [0, 0, 1]],
          [[r.x1, r.z0], [r.x1, r.z1], [-1, 0, 0]],
          [[r.x1, r.z1], [r.x0, r.z1], [0, 0, -1]],
          [[r.x0, r.z1], [r.x0, r.z0], [1, 0, 0]],
        ];
        for (const [pa, pb, n] of sides) {
          const ix = n[0] * 7, iz = n[2] * 7;
          const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
          for (let sgm = 0; sgm < L - 0.1; sgm += 10) {
            const t0 = sgm / L, t1 = Math.min(1, (sgm + 10) / L);
            const ax = pa[0] + (pb[0] - pa[0]) * t0, az = pa[1] + (pb[1] - pa[1]) * t0;
            const bx = pa[0] + (pb[0] - pa[0]) * t1, bz = pa[1] + (pb[1] - pa[1]) * t1;
            // only where the land is outside (not where this pond runs on into the next rect)
            if (!m.isLand((ax + bx) / 2 - n[0] * 2, (az + bz) / 2 - n[2] * 2)) continue;
            g.quad(orientUp([[ax, 0.0, az], [bx, 0.0, bz], [bx + ix, -2.2, bz + iz], [ax + ix, -2.2, az + iz]]), 'coast_sand_01', 4, [0.36, 0.33, 0.25], 1);
          }
        }
      } else if (r.kind === 'apron') {
        this.apron(g, marks, r);
      } else if (r.kind === 'dock') {
        g.box(r.x0, -0.2, r.z0, r.x1, 0.25, r.z1, 'brown_planks_05', 2.5, [0.9, 0.85, 0.8]);
        for (let x = r.x0 + 1; x < r.x1; x += 4)
          for (const z of [r.z0 + 0.3, r.z1 - 0.3]) g.box(x - 0.15, -3, z - 0.15, x + 0.15, 0.6, z + 0.15, 'brown_planks_05', 2, [0.6, 0.55, 0.5]);
        this.collide.add((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2, 0, 0.25, 'wall', -3);
      }
    }
    // roads: carriageway, sidewalks between junctions, corner pads, markings, medians
    const nodeWidths = new Map<number, { v: number; h: number }>();
    for (const n of m.nodes) {
      let v = 0, h = 0;
      for (const id of n.roads) {
        const rd = m.roads[id];
        if (rd.slant) continue;
        if (rd.x0 === rd.x1) v = Math.max(v, rd.width / 2 + rd.walk);
        else h = Math.max(h, rd.width / 2 + rd.walk);
      }
      nodeWidths.set(n.id, { v, h });
    }
    const slants = m.roads.filter((rd) => rd.slant);
    const cutNet = roadNet(slants, 1), cutBy = (x: number, z: number, more = 0.1) => cutNet.any(x, z, more);
    for (const rd of m.roads) {
      if (rd.slant) continue;
      const vert = rd.x0 === rd.x1;
      const hw = rd.width / 2;
      const y = rd.bridge ? 0.02 : 0.02;
      if (vert) g.rect(rd.x0 - hw, rd.z0 - hw, rd.x0 + hw, rd.z1 + hw, y, 'asphalt_02', 7, [0.82, 0.82, 0.84], 1);
      else g.rect(rd.x0 - hw, rd.z0 - hw, rd.x1 + hw, rd.z0 + hw, y, 'asphalt_02', 7, [0.82, 0.82, 0.84], 1);
      if (rd.bridge) this.bridge(g, rd);
    }
    for (const e of m.edges) {
      const rd = m.roads[e.road];
      if (rd.slant) continue;
      const a = m.nodes[e.a], b = m.nodes[e.b];
      const vert = rd.x0 === rd.x1;
      const hw = rd.width / 2;
      const wa = nodeWidths.get(a.id)!, wb = nodeWidths.get(b.id)!;
      // how far the crossing road reaches into this edge at each end
      const ca = vert ? (a.roads.length > 1 ? wa.h : 0) : a.roads.length > 1 ? wa.v : 0;
      const cb = vert ? (b.roads.length > 1 ? wb.h : 0) : b.roads.length > 1 ? wb.v : 0;
      const s0 = ca, s1 = e.len - cb;
      if (s1 <= s0 + 0.5) continue;
      // sidewalks (raised, kerb faces), both sides
      for (const side of [-1, 1]) {
        if (rd.bridge) continue;
        if (rd.name === 'Seawall Avenue' && side > 0) {
          // the promenade side: a wider walk at grade with the park
        }
        const o0 = hw, o1 = hw + rd.walk;
        const P = (s: number, o: number, yy: number) => (vert ? [a.x + side * o, yy, a.z + e.dz * s] : [a.x + e.dx * s, yy, a.z + side * o]);
        const tile = 2.4;
        // (an avenue at an angle comes through here: the pavement in the pieces it leaves)
        const open = (s: number) => [o0, (o0 + o1) / 2, o1].every((o) => { const q = P(s, o, 0); return !cutBy(q[0], q[2]); });
        const runs: [number, number][] = [];
        if (!slants.length || (open(s0) && open(s1) && open(s0 + 4) && open(s1 - 4))) runs.push([s0, s1]);
        else for (let s = s0, from = -1; ; s += 0.5) {
          const on = s < s1 && open(s);
          if (on && from < 0) from = s;
          if (!on && from >= 0) { if (s - from > 0.6) runs.push([from, Math.min(s, s1)]); from = -1; }
          if (s >= s1) break;
        }
        for (const [s0, s1] of runs) {
        const top = [P(s0, o0, KERB), P(s1, o0, KERB), P(s1, o1, KERB), P(s0, o1, KERB)];
        g.quad(orientUp(top), 'concrete_pavement', tile, [1, 1, 0.98], 1);
        const kf = [P(s0, o0, 0), P(s1, o0, 0), P(s1, o0, KERB), P(s0, o0, KERB)];
        g.quad(orientTo(kf, vert ? [-side, 0, 0] : [0, 0, -side]), 'concrete_wall_008', 1.5, [0.95, 0.95, 0.95], 1);
        // end faces at the junctions
        g.quad(orientTo([P(s0, o0, 0), P(s0, o1, 0), P(s0, o1, KERB), P(s0, o0, KERB)], vert ? [0, 0, -e.dz] : [-e.dx, 0, 0]), 'concrete_wall_008', 1.5);
        g.quad(orientTo([P(s1, o0, 0), P(s1, o1, 0), P(s1, o1, KERB), P(s1, o0, KERB)], vert ? [0, 0, e.dz] : [e.dx, 0, 0]), 'concrete_wall_008', 1.5);
        }
      }
      // markings
      const mk = (s: number, sEnd: number, o: number, w: number, col: [number, number, number]) => {
        const p0 = vert ? [a.x + o - w / 2, a.z + e.dz * s] : [a.x + e.dx * s, a.z + o - w / 2];
        const p1 = vert ? [a.x + o + w / 2, a.z + e.dz * sEnd] : [a.x + e.dx * sEnd, a.z + o + w / 2];
        const x0 = Math.min(p0[0], p1[0]), x1 = Math.max(p0[0], p1[0]), z0 = Math.min(p0[1], p1[1]), z1 = Math.max(p0[1], p1[1]);
        marks.rect(x0, z0, x1, z1, 0.035, 'flat', 1, col, 0.55);
      };
      const m0 = s0 + 3.5, m1 = s1 - 3.5;
      if (m1 > m0) {
        if (rd.median > 0) {
          // a raised median with grass
          const mw = rd.median / 2;
          const P0 = vert ? [a.x - mw, a.z + e.dz * (m0 + 2)] : [a.x + e.dx * (m0 + 2), a.z - mw];
          const P1 = vert ? [a.x + mw, a.z + e.dz * (m1 - 2)] : [a.x + e.dx * (m1 - 2), a.z + mw];
          const x0 = Math.min(P0[0], P1[0]), x1 = Math.max(P0[0], P1[0]), z0 = Math.min(P0[1], P1[1]), z1 = Math.max(P0[1], P1[1]);
          g.box(x0, 0, z0, x1, KERB + 0.05, z1, 'concrete_wall_008', 1.5, [0.95, 0.95, 0.95]);
          g.rect(x0 + 0.25, z0 + 0.25, x1 - 0.25, z1 - 0.25, KERB + 0.06, 'leafy_grass', 4, [0.95, 1, 0.85]);
          this.collide.add((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, 0, 0.2, 'wall');
          for (const sd of [-1, 1]) mk(m0, m1, sd * (mw + 0.3), 0.15, YELLOW);
        } else {
          // double yellow centre line
          mk(m0, m1, -0.12, 0.12, YELLOW);
          mk(m0, m1, 0.12, 0.12, YELLOW);
        }
        // lane dashes and edge lines
        for (const side of [-1, 1]) {
          const inner = rd.median / 2;
          for (let l = 1; l < rd.lanes; l++) {
            const o = side * (inner + l * 3.4);
            for (let s = m0; s + 3 < m1; s += 12) mk(s, s + 3, o, 0.14, WHITE);
          }
          if (rd.park) {
            // the lane edge, and bay ticks in the parking lane
            mk(m0, m1, side * (hw - rd.park - 0.05), 0.12, WHITE);
            for (let s = m0 + 6; s < m1 - 6; s += 6.4) mk(s, s + 0.12, side * (hw - rd.park / 2 - 0.1), rd.park - 0.4, WHITE);
          } else mk(m0, m1, side * (hw - 0.35), 0.14, WHITE);
        }
        // stop lines + crosswalks at signalled ends
        for (const [node, sgn, sEdge] of [[a, 1, s0], [b, -1, s1]] as const) {
          if (node.roads.length < 2) continue;
          // crosswalk zebra across the full width, just outside the junction
          const cs = sEdge + sgn * 0.5;
          for (let o = -hw + 0.6; o < hw - 0.6; o += 1.2) mk(Math.min(cs, cs + sgn * 3), Math.max(cs, cs + sgn * 3), o, 0.6, WHITE);
          // stop line on the approach (traffic drives on the right: approach lanes are side +1 for a->b)
          if (node.signal) {
            const so = sEdge + sgn * 4.2;
            const sideIn = sgn > 0 ? -1 : 1; // lanes entering this node
            const dirSide = vert ? (e.dz > 0 ? 1 : -1) : e.dx > 0 ? -1 : 1;
            const o0 = (rd.median / 2) * sideIn * dirSide, o1 = hw * sideIn * dirSide;
            mk(Math.min(so, so + sgn * 0.45), Math.max(so, so + sgn * 0.45), (o0 + o1) / 2, Math.abs(o1 - o0), WHITE);
          }
        }
      }
      // sidewalk colliders keep cars off them a little (low kerb: only stops slow cars) - none, kerbs are mounted
    }
    // corner pads at every junction quadrant
    for (const n of m.nodes) {
      const w = nodeWidths.get(n.id)!;
      if (n.roads.length < 2) continue;
      let vr = 0, hr = 0;
      for (const id of n.roads) {
        const rd = m.roads[id];
        if (rd.slant) continue;
        if (rd.x0 === rd.x1) vr = Math.max(vr, rd.width / 2);
        else hr = Math.max(hr, rd.width / 2);
      }
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const xa = n.x + sx * vr, xb = n.x + sx * w.v;
          const za = n.z + sz * hr, zb = n.z + sz * w.h;
          if (m.roads.some((rd) => rd.bridge && n.roads.includes(rd.id))) continue;
          const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);
          if (x1 - x0 < 0.3 || z1 - z0 < 0.3) continue;
          if (!m.isLand((x0 + x1) / 2, (z0 + z1) / 2)) continue;
          if (cutBy((x0 + x1) / 2, (z0 + z1) / 2, 2)) continue;
          g.box(x0, 0, z0, x1, KERB, z1, 'concrete_pavement', 2.4, [1, 1, 0.98]);
        }
    }
    this.offGrid(g, marks, KERB);
    this.powerLines();
    const geo = g.geometry();
    const mmatOf = () => {
      const mmat = makeKitMaterial({ albedo: this.tex.albedo, normal: this.tex.normal });
      mmat.userData.ground = true;
      mmat.polygonOffset = true;
      mmat.polygonOffsetFactor = -2;
      mmat.polygonOffsetUnits = -2;
      this.materials.push(mmat);
      return mmat;
    };
    const mat = makeKitMaterial({ albedo: this.tex.albedo, normal: this.tex.normal, grime: false });
    mat.userData.ground = true;
    this.materials.push(mat);
    if (LITE) {
      // in tiles, so only the streets in front of you are drawn
      for (const [q, m2, name, range] of [[geo, mat, 'ground', 3000], [marks.geometry(), mmatOf(), 'markings', 480]] as const)
        for (const t of tiles(q, name === 'ground' ? 560 : 420)) {
          const m = new THREE.Mesh(t.geo, m2);
          m.name = name;
          // after everything that stands on it, so what they hide is never worked out; its paint straight after
          m.renderOrder = name === 'ground' ? 8 : 9;
          this.group.add(m);
          this.chunks.push({ mesh: m, cx: t.x, cz: t.z, range });
        }
      return;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = 'ground';
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.always.push(mesh);
    const mmat = mmatOf();
    const mm = new THREE.Mesh(marks.geometry(), mmat);
    mm.receiveShadow = true;
    mm.name = 'markings';
    mm.frustumCulled = false;
    this.group.add(mm);
    this.always.push(mm);
  }

  beachY(x: number) {
    // flat sand to x=665, then sloping into the sea
    const t = Math.max(0, x - 665);
    return 0.02 - Math.min(t, 52) * 0.0177 - Math.max(0, t - 52) * 0.075; // (as map.heightAt)
  }

  /** ground height: the sand slopes, the ramps rise, the rest is flat (-6 in the water) */
  groundY(x: number, z: number) {
    const base = this.map.heightAt(x, z);
    const r = this.rampAt(x, z);
    return r ? Math.max(base, r.y) : base;
  }

  /** the stunt ramp under (x, z), with its height there and the slope's direction */
  rampAt(x: number, z: number): { y: number; ramp: import('./map').Ramp; t: number } | null {
    for (const rp of this.map.ramps) {
      const dx = x - rp.x, dz = z - rp.z;
      if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue;
      const fx = Math.sin(rp.rot), fz = Math.cos(rp.rot);
      const along = dx * fx + dz * fz, lat = dx * fz - dz * fx;
      if (Math.abs(lat) > rp.w / 2 || Math.abs(along) > rp.len / 2) continue;
      const t = along / rp.len + 0.5;
      return { y: Math.max(0, this.map.heightAt(rp.x, rp.z)) + rp.h * t, ramp: rp, t };
    }
    return null;
  }

  /** the airport: concrete apron, the runway with its markings, a taxiway */
  private apron(g: GeoBuilder, marks: GeoBuilder, r: { x0: number; z0: number; x1: number; z1: number }) {
    g.rect(r.x0, r.z0, r.x1, r.z1, -0.02, 'concrete_pavement', 5, [0.66, 0.73, 0.84]);
    const RZ = -1567.5, RW = 22.5, rx0 = -660, rx1 = 125;
    marks.rect(rx0, RZ - RW, rx1, RZ + RW, 0.005, 'asphalt_02', 9, [0.26, 0.26, 0.28], 1);
    const W: [number, number, number] = [0.95, 0.95, 0.93];
    const Yl: [number, number, number] = [0.95, 0.72, 0.12];
    // centre line dashes, edge lines, threshold piano keys and the aiming blocks
    for (let x = rx0 + 60; x < rx1 - 60; x += 50) marks.rect(x, RZ - 0.45, x + 30, RZ + 0.45, 0.03, 'flat', 1, W, 0.5);
    for (const sd of [-1, 1]) marks.rect(rx0, RZ + sd * (RW - 1.2) - 0.45, rx1, RZ + sd * (RW - 1.2) + 0.45, 0.03, 'flat', 1, W, 0.5);
    for (const [x, d] of [[rx0 + 8, 1], [rx1 - 8, -1]] as const) {
      for (let k = -7; k <= 7; k++) {
        if (k === 0) continue;
        const z = RZ + k * 2.7;
        marks.rect(Math.min(x, x + d * 30), z - 0.9, Math.max(x, x + d * 30), z + 0.9, 0.03, 'flat', 1, W, 0.5);
      }
      const ax = x + d * 150;
      for (const sd of [-1, 1]) marks.rect(Math.min(ax, ax + d * 45), RZ + sd * 9 - 4, Math.max(ax, ax + d * 45), RZ + sd * 9 + 4, 0.03, 'flat', 1, W, 0.5);
    }
    // the taxiway (yellow centre line) and the stand lead-in lines
    marks.rect(rx0 + 20, -1440.3, rx1 - 20, -1439.7, 0.03, 'flat', 1, Yl, 0.5);
    for (const x of [-330, -250, -170]) marks.rect(x - 0.3, -1440, x + 0.3, -1290, 0.03, 'flat', 1, Yl, 0.5);
  }

  private seawall(g: GeoBuilder, x0: number, z0: number, x1: number, z1: number) {
    const m = this.map;
    const depth = -4;
    const sides: [number[], number[], number[]][] = [
      [[x0, z0], [x1, z0], [0, 0, -1]],
      [[x1, z0], [x1, z1], [1, 0, 0]],
      [[x1, z1], [x0, z1], [0, 0, 1]],
      [[x0, z1], [x0, z0], [-1, 0, 0]],
    ];
    for (const [p, q, n] of sides) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const step = 20;
      for (let s = 0; s < L; s += step) {
        const t0 = s / L, t1 = Math.min(1, (s + step) / L);
        const ax = p[0] + (q[0] - p[0]) * t0, az = p[1] + (q[1] - p[1]) * t0;
        const bx = p[0] + (q[0] - p[0]) * t1, bz = p[1] + (q[1] - p[1]) * t1;
        // only where water is outside
        const mx = (ax + bx) / 2 + n[0] * 2, mz = (az + bz) / 2 + n[2] * 2;
        if (m.isLand(mx, mz)) continue;
        g.quad(orientTo([[ax, depth, az], [bx, depth, bz], [bx, 0.0, bz], [ax, 0.0, az]], n), 'concrete_wall_008', 3, [0.85, 0.85, 0.82]);
        // a coping on top
        const ox = n[0] * 0.5, oz = n[2] * 0.5;
        g.box(Math.min(ax, bx + ox, ax + ox), 0, Math.min(az, bz + oz, az + oz), Math.max(ax, bx + ox, bx), 0.5, Math.max(az, bz + oz, bz), 'concrete_wall_008', 2, [0.9, 0.9, 0.88]);
        const cx = (ax + bx) / 2 + ox / 2, cz = (az + bz) / 2 + oz / 2;
        this.collide.add(cx, cz, Math.abs(bx - ax) / 2 + Math.abs(ox) / 2, Math.abs(bz - az) / 2 + Math.abs(oz) / 2, 0, 0.5, 'wall', -1);
      }
    }
  }

  /** the middle of a block (world/blocks.ts): parking, a court, a pool, a garden */
  private lot(g: GeoBuilder, marks: GeoBuilder, r: CityMap['rects'][number]) {
    const { x0, z0, x1, z1, use } = r, w = x1 - x0, d = z1 - z0, A = w > d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = Math.max(w, d), W = Math.min(w, d);
    /** a rectangle in the lot's own measure: u along its length, v across */
    const R = (b: GeoBuilder, u0: number, v0: number, u1: number, v1: number, y: number, layer: string, tile: number, c: [number, number, number], rough = 1) =>
      A ? b.rect(cx + u0, cz + v0, cx + u1, cz + v1, y, layer, tile, c, rough) : b.rect(cx + v0, cz + u0, cx + v1, cz + u1, y, layer, tile, c, rough);
    const line = (u0: number, v0: number, u1: number, v1: number, c: [number, number, number] = [0.86, 0.86, 0.83]) => R(marks, u0, v0, u1, v1, 0.034, 'flat', 1, c, 0.6);
    const frame = (u0: number, v0: number, u1: number, v1: number, t = 0.06) => (line(u0, v0, u1, v0 + t), line(u0, v1 - t, u1, v1), line(u0, v0, u0 + t, v1), line(u1 - t, v0, u1, v1));
    const hu = L / 2, hv = W / 2;
    if (use === 'parking') {
      R(g, -hu, -hv, hu, hv, 0.02, 'asphalt_02', 6, [0.95, 0.95, 0.95]);
      for (const s of [-1, 1]) for (let u = -hu + 2; u < hu - 1.8; u += 2.8) line(u - 0.05, s > 0 ? hv - 5.2 : -hv + 0.3, u + 0.05, s > 0 ? hv - 0.3 : -hv + 5.2);
    } else if (use === 'court') {
      R(g, -hu, -hv, hu, hv, 0.02, 'concrete_floor_01', 5, [0.5, 0.2, 0.15]);
      R(g, -hu + 1.2, -hv + 1.2, hu - 1.2, hv - 1.2, 0.027, 'concrete_floor_01', 5, [0.1, 0.32, 0.36]);
      frame(-hu + 1.2, -hv + 1.2, hu - 1.2, hv - 1.2);
      line(-0.03, -hv + 1.2, 0.03, hv - 1.2);
      for (const s of [-1, 1]) frame(s > 0 ? hu - 7 : -hu + 1.2, -2.45, s > 0 ? hu - 1.2 : -hu + 7, 2.45);
      for (let k = 0; k < 20; k++) { const a = (k / 20) * 6.2832; line(Math.cos(a) * 1.8 - 0.2, Math.sin(a) * 1.8 - 0.03, Math.cos(a) * 1.8 + 0.2, Math.sin(a) * 1.8 + 0.03); }
    } else if (use === 'pitch') {
      R(g, -hu, -hv, hu, hv, 0.02, 'leafy_grass', 3, [0.34, 0.62, 0.26]);
      frame(-hu + 1, -hv + 1, hu - 1, hv - 1, 0.1);
      line(-0.05, -hv + 1, 0.05, hv - 1);
      for (const s of [-1, 1]) {
        frame(s > 0 ? hu - 7 : -hu + 1, -5, s > 0 ? hu - 1 : -hu + 7, 5, 0.1);
        // the goal: two posts and a bar
        const u = s * (hu - 0.9), bar = (a: number, b: number, y0: number, y1: number) => (A ? g.box(cx + u - 0.05, y0, cz + a, cx + u + 0.05, y1, cz + b, 'flat', 1, [0.9, 0.9, 0.9]) : g.box(cx + a, y0, cz + u - 0.05, cx + b, y1, cz + u + 0.05, 'flat', 1, [0.9, 0.9, 0.9]));
        bar(-2.5, -2.4, 0, 2); bar(2.4, 2.5, 0, 2); bar(-2.5, 2.5, 1.95, 2.05);
      }
    } else if (use === 'pool') {
      R(g, -hu, -hv, hu, hv, 0.02, 'terrazzo_tiles', 3, [0.98, 0.95, 0.9]);
      const pu = hu - 4.4, pv = hv - 4.2;
      for (const [a, b, c, e] of [[-pu - 0.4, -pv - 0.4, pu + 0.4, -pv], [-pu - 0.4, pv, pu + 0.4, pv + 0.4], [-pu - 0.4, -pv, -pu, pv], [pu, -pv, pu + 0.4, pv]]) {
        if (A) g.box(cx + a, 0, cz + b, cx + c, 0.13, cz + e, 'concrete_floor_01', 2, [1, 0.99, 0.96]);
        else g.box(cx + b, 0, cz + a, cx + e, 0.13, cz + c, 'concrete_floor_01', 2, [1, 0.99, 0.96]);
      }
      R(g, -pu, -pv, pu, pv, 0.075, 'flat', 1.2, [0.05, 0.42, 0.52], 0.04);
      for (let v = -pv + 1.6; v < pv - 1; v += 2) R(marks, -pu + 0.8, v - 0.09, pu - 0.8, v + 0.09, 0.08, 'flat', 1, [0.02, 0.2, 0.3], 0.05);
    } else if (use === 'garden') {
      R(g, -hu, -hv, hu, hv, 0.015, 'gravel_concrete_03', 3, [0.95, 0.9, 0.8]);
      for (let u = -hu + 2.4; u < hu - 2; u += 3.2) for (const s of [-1, 1]) {
        const v = s * W * 0.25, e = W * 0.19, b = (a0: number, b0: number, a1: number, b1: number, h: number, layer: string, c: [number, number, number]) => (A ? g.box(cx + a0, 0, cz + b0, cx + a1, h, cz + b1, layer, 2, c) : g.box(cx + b0, 0, cz + a0, cx + b1, h, cz + a1, layer, 2, c));
        b(u - 0.85, v - e, u + 0.85, v + e, 0.3, 'brown_planks_05', [0.62, 0.48, 0.36]);
        R(g, u - 0.77, v - e + 0.08, u + 0.77, v + e - 0.08, 0.306, 'gravel_concrete_03', 2, [0.2, 0.13, 0.09]);
      }
    } else {
      R(g, -hu, -hv, hu, hv, 0.02, 'concrete_pavers_02', 3, [0.92, 0.84, 0.76]);
    }
  }

  /** the power lines: four wires from crossarm to crossarm, each with its sag */
  private powerLines() {
    if (!this.map.wires.length) return;
    const pos: number[] = [], N = 7;
    for (const w of this.map.wires)
      for (const [o, y] of [[-1.05, 9.86], [-0.55, 9.86], [0.55, 9.86], [1.05, 9.86], [-0.6, 8.6]]) {
        const L = Math.hypot(w.x1 - w.x0, w.z1 - w.z0), sag = (y > 9 ? 0.0009 : 0.0013) * L * L, at = (t: number) => [w.x0 + (w.x1 - w.x0) * t + w.ax * o, y - sag * 4 * t * (1 - t), w.z0 + (w.z1 - w.z0) * t + w.az * o];
        for (let i = 0; i < N; i++) pos.push(...at(i / N), ...at((i + 1) / N));
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0.72 }));
    lines.name = 'wires';
    lines.frustumCulled = false;
    this.group.add(lines);
    this.always.push(lines as unknown as THREE.Mesh);
  }

  /** the streets that leave the grid (avenues at an angle, curves), the squares they cut, the land with a shape of its own */
  private offGrid(g: GeoBuilder, marks: GeoBuilder, KERB: number) {
    const m = this.map, grid = m.roads.filter((rd) => !rd.slant);
    const names = [...new Set(m.roads.filter((rd) => rd.slant).map((rd) => rd.name))], onGrid = roadNet(grid, 8).any;
    /** a band following a line of points between two offsets from it, in short pieces, left out where `skip` says */
    const band = (pts: [number, number][], o0: number, o1: number, y: number, put: (q: number[][]) => void, skip?: (x: number, z: number) => boolean, y1 = y, step = 2, dash = 0) => {
      const n = pts.length, nor = pts.map((_, i) => {
        // (square to the line at a bend: half way between the two pieces, lengthened so the width holds)
        const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(n - 1, i + 1)];
        const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(u[0], u[1]) || 1, lv = Math.hypot(v[0], v[1]) || 1;
        const p = i ? [u[0] / lu, u[1] / lu] : [v[0] / lv, v[1] / lv], q = i < n - 1 ? [v[0] / lv, v[1] / lv] : p;
        let nx = p[1] + q[1], nz = -(p[0] + q[0]);
        const l = Math.hypot(nx, nz) || 1;
        nx /= l; nz /= l;
        const k = 1 / Math.max(0.5, nx * p[1] - nz * p[0]);
        return [nx * k, nz * k];
      });
      for (let i = 0; i + 1 < n; i++) {
        const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]), k = Math.max(1, Math.round(L / step));
        const at = (t: number, o: number, h: number) => {
          const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
          return [x + (nor[i][0] + (nor[i + 1][0] - nor[i][0]) * t) * o, h, z + (nor[i][1] + (nor[i + 1][1] - nor[i][1]) * t) * o];
        };
        for (let q = 0; q < k; q++) {
          if (dash && q % dash) continue;
          const t0 = q / k, t1 = (q + 1) / k, mid = at((t0 + t1) / 2, (o0 + o1) / 2, y);
          if (skip?.(mid[0], mid[2])) continue;
          put([at(t0, o0, y), at(t1, o0, y), at(t1, o1, y1), at(t0, o1, y1)]);
        }
      }
    };
    for (const p of m.plazas) {
      // a round of pavers under the crossing, darker at its rim
      const N = 48;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, at = (r: number, t: number) => [p.x + Math.cos(t) * r, 0.008, p.z + Math.sin(t) * r];
        g.quad(orientUp([at(p.r - 1.2, a), at(p.r - 1.2, b), at(0.01, b), at(0.01, a)]), 'herringbone_pavement', 3, [1.9, 1.62, 1.4]);
        g.quad(orientUp([at(p.r, a), at(p.r, b), at(p.r - 1.2, b), at(p.r - 1.2, a)]), 'concrete_pavement', 2.4, [0.72, 0.6, 0.52]);
      }
    }
    for (const q of m.shores) {
      const c = q.pts.map(([x, z]) => new THREE.Vector2(x, z));
      for (const t of THREE.ShapeUtils.triangulateShape(c, [])) {
        const [a, b, d] = t.map((i) => [q.pts[i][0], 0.004, q.pts[i][1]]);
        const up = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]) > 0;
        g.quad(up ? [a, b, d, d] : [a, d, b, b], 'leafy_grass', 5, [0.58, 0.84, 0.4]);
      }
      // its sea wall, and a promenade just inside it
      for (let i = 0; i < q.pts.length; i++) {
        const [ax, az] = q.pts[i], [bx, bz] = q.pts[(i + 1) % q.pts.length], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.2) continue;
        const dx = (bx - ax) / L, dz = (bz - az) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const s = m.isLand(mx + dz * 1.5, mz - dx * 1.5) ? -1 : 1, nx = dz * s, nz = -dx * s;
        if (m.isLand(mx + nx * 1.5, mz + nz * 1.5)) continue;
        g.quad(orientTo([[ax, -4, az], [bx, -4, bz], [bx, 0.5, bz], [ax, 0.5, az]], [nx, 0, nz]), 'concrete_wall_008', 3, [0.85, 0.85, 0.82]);
        const ix = -nx * 0.5, iz = -nz * 0.5;
        g.quad(orientTo([[ax + ix, 0, az + iz], [bx + ix, 0, bz + iz], [bx + ix, 0.5, bz + iz], [ax + ix, 0.5, az + iz]], [-nx, 0, -nz]), 'concrete_wall_008', 2, [0.9, 0.9, 0.88]);
        g.quad(orientUp([[ax, 0.5, az], [bx, 0.5, bz], [bx + ix, 0.5, bz + iz], [ax + ix, 0.5, az + iz]]), 'concrete_wall_008', 2, [0.95, 0.95, 0.92]);
        this.collide.add(mx + ix / 2, mz + iz / 2, L / 2, 0.25, Math.atan2(-dz, dx), 0.5, 'wall', -1);
      }
      const edge = q.pts.filter(([x]) => x > 166), sgn = edge.length > 1 && edge[edge.length - 1][1] > edge[0][1] ? -1 : 1;
      band(edge, sgn * 1.2, sgn * 6.2, 0.02, (p) => g.quad(orientUp(p), 'herringbone_pavement', 3, [1, 0.92, 0.85]), undefined, 0.02, 3);
    }
    for (const name of names) {
      const part = m.roads.filter((rd) => rd.name === name && rd.slant), rd = part[0], hw = rd.width / 2;
      const pts: [number, number][] = [[rd.x0, rd.z0], ...part.map((q) => [q.x1, q.z1] as [number, number])];
      band(pts, -hw, hw, 0.026, (p) => g.quad(orientUp(p), 'asphalt_02', 7, [0.82, 0.82, 0.84]), undefined, 0.026, 4);
      for (const s of [-1, 1]) {
        band(pts, s * hw, s * (hw + rd.walk), KERB - 0.004, (p) => g.quad(orientUp(p), 'concrete_pavement', 2.4, [1, 1, 0.98]), (x, z) => onGrid(x, z, 0.3), KERB - 0.004, 1);
        // the kerb's face, and the drop at the back of the pavement
        band(pts, s * hw, s * hw, 0, (p) => g.quad(orientTo(p, [-(p[1][2] - p[0][2]) * s, 0, (p[1][0] - p[0][0]) * s]), 'concrete_wall_008', 1.5, [0.95, 0.95, 0.95]), (x, z) => onGrid(x, z, 0.3), KERB - 0.004, 1);
        band(pts, s * (hw + rd.walk), s * (hw + rd.walk), 0, (p) => g.quad(orientTo(p, [(p[1][2] - p[0][2]) * s, 0, -(p[1][0] - p[0][0]) * s]), 'concrete_wall_008', 1.5, [0.95, 0.95, 0.95]), (x, z) => onGrid(x, z, 0.3), KERB - 0.004, 1);
        const line = (o: number, w: number, col: [number, number, number]) => band(pts, o - w / 2, o + w / 2, 0.036, (p) => marks.quad(orientUp(p), 'flat', 1, col, 0.55), (x, z) => onGrid(x, z, 8), 0.036, 2);
        line(s * (hw - 0.35), 0.14, WHITE);
        line(s * 0.12, 0.12, YELLOW);
      }
    }
  }

  private bridge(g: GeoBuilder, rd: { x0: number; x1: number; z0: number; z1: number; width: number; walk: number }) {
    if (rd.x0 === rd.x1) {
      // a north-south bridge: build it along x, then turn the new vertices a quarter
      const from = g.pos.length;
      this.bridge(g, { x0: rd.z0, x1: rd.z1, z0: rd.x0, z1: rd.x0, width: rd.width, walk: rd.walk, swap: true } as never);
      for (let i = from; i < g.pos.length; i += 3) {
        const a = g.pos[i], c = g.pos[i + 2];
        g.pos[i] = c;
        g.pos[i + 2] = a;
      }
      // swapping x and z mirrors the triangles: flip their winding and the normals
      for (let i = from / 3 * 4; i < g.nrm.length; i += 4) {
        const nx = g.nrm[i], nz = g.nrm[i + 2];
        g.nrm[i] = nz;
        g.nrm[i + 2] = nx;
      }
      const first = g.idx.length - (g.pos.length - from) / 3 / 4 * 6;
      for (let i = first; i < g.idx.length; i += 3) {
        const t = g.idx[i + 1];
        g.idx[i + 1] = g.idx[i + 2];
        g.idx[i + 2] = t;
      }
      return;
    }
    const swap = (rd as { swap?: boolean }).swap;
    const hw = rd.width / 2 + rd.walk;
    const z = rd.z0;
    const xa = rd.x0, xb = rd.x1;
    // deck slab edges and underside
    g.quad(orientTo([[xa, -1.2, z - hw], [xb, -1.2, z - hw], [xb, 0.02, z - hw], [xa, 0.02, z - hw]], [0, 0, -1]), 'concrete_wall_008', 3, [0.9, 0.9, 0.88]);
    g.quad(orientTo([[xa, -1.2, z + hw], [xb, -1.2, z + hw], [xb, 0.02, z + hw], [xa, 0.02, z + hw]], [0, 0, 1]), 'concrete_wall_008', 3, [0.9, 0.9, 0.88]);
    g.quad([[xa, -1.2, z - hw], [xb, -1.2, z - hw], [xb, -1.2, z + hw], [xa, -1.2, z + hw]], 'concrete_wall_008', 3, [0.7, 0.7, 0.68]);
    // walkways and parapets
    for (const s of [-1, 1]) {
      const w0 = z + s * (rd.width / 2), w1 = z + s * hw;
      g.box(xa, 0, Math.min(w0, w1), xb, 0.2, Math.max(w0, w1), 'concrete_pavement', 2.4);
      const p0 = z + s * (hw - 0.35), p1 = z + s * hw;
      g.box(xa, 0.2, Math.min(p0, p1), xb, 1.15, Math.max(p0, p1), 'concrete_wall_008', 2, [0.95, 0.95, 0.93]);
      if (swap) this.collide.add((p0 + p1) / 2, (xa + xb) / 2, 0.2, (xb - xa) / 2, 0, 1.15, 'wall');
      else this.collide.add((xa + xb) / 2, (p0 + p1) / 2, (xb - xa) / 2, 0.2, 0, 1.15, 'wall');
    }
    // piers
    for (let x = xa + 15; x < xb - 5; x += 30) {
      for (const s of [-0.6, 0.6]) {
        g.box(x - 0.9, -7, z + s * hw - 0.9, x + 0.9, -1.2, z + s * hw + 0.9, 'concrete_wall_008', 3, [0.85, 0.85, 0.83]);
      }
      g.box(x - 1.1, -1.8, z - hw, x + 1.1, -1.2, z + hw, 'concrete_wall_008', 3, [0.85, 0.85, 0.83]);
    }
  }

  // ------------------------------------------------------------------------------- buildings
  private buildBuildings() {
    const byType = new Map<string, Lot[]>();
    for (const l of this.map.lots) {
      if (!this.kits.buildings.objects.has(l.type)) continue;
      let a = byType.get(l.type);
      if (!a) byType.set(l.type, (a = []));
      a.push(l);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (const [type, lots] of byType) {
      const ko = this.kits.buildings.objects.get(type)!;
      const lko = this.kits.lod?.objects.get(type + '_lod');
      const tall = ko.max.y > 40;
      const mat = makeKitMaterial({ albedo: this.tex.albedo, normal: this.tex.normal, ao: ko.ao, instanced: true, grime: true });
      this.materials.push(mat);
      const lmat = lko ? makeKitMaterial({ albedo: this.tex.albedo, normal: this.tex.normal, ao: lko.ao, instanced: true, grime: true }) : null;
      if (lmat) this.materials.push(lmat);
      // chunk by 260 m cells (bigger for the light renderer, which picks each building's version by itself: fewer draws)
      const cell = LITE ? 420 : 260;
      const cells = new Map<string, Lot[]>();
      for (const l of lots) {
        const k = `${Math.floor(l.x / cell)},${Math.floor(l.z / cell)}`;
        let a = cells.get(k);
        if (!a) cells.set(k, (a = []));
        a.push(l);
      }
      for (const [, cl] of cells) {
        const im = new THREE.InstancedMesh(ko.geometry, mat, cl.length);
        const tint = new Float32Array(cl.length * 3);
        let cx = 0, cz = 0;
        cl.forEach((l, i) => {
          // the lot's centre is the footprint centre; the kit origin may sit off it
          const ox = (ko.min.x + ko.max.x) / 2, oz = (ko.min.z + ko.max.z) / 2;
          const c = Math.cos(l.rot), sn = Math.sin(l.rot);
          p.set(l.x - (ox * c + oz * sn), 0, l.z - (-ox * sn + oz * c));
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.rot);
          m4.compose(p, q, s);
          im.setMatrixAt(i, m4);
          tint[i * 3] = l.tint[0];
          tint[i * 3 + 1] = l.tint[1];
          tint[i * 3 + 2] = l.tint[2];
          cx += l.x;
          cz += l.z;
          this.addColliders(ko, p.x, p.z, l.rot, 'building');
        });
        im.geometry = LITE ? shareGeometry(ko) : ko.geometry.clone();
        im.geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 3));
        im.castShadow = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        im.name = type;
        this.group.add(im);
        const ccx = cx / cl.length, ccz = cz / cl.length;
        if (lko && lmat) {
          // the far version: same placements, light geometry
          const lm = new THREE.InstancedMesh(lko.geometry.clone(), lmat, cl.length);
          for (let k = 0; k < cl.length; k++) {
            im.getMatrixAt(k, m4);
            lm.setMatrixAt(k, m4);
          }
          lm.geometry.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint.slice(), 3)); // (its own copy: each version's list is packed apart)
          lm.castShadow = true;
          lm.receiveShadow = true;
          lm.computeBoundingSphere();
          lm.name = type + '_lod';
          this.group.add(lm);
          // towers swap early: their fine mullions are shader-drawn in the far version
          this.lodPairs.push({ hi: im, lo: lm, cx: ccx, cz: ccz, r: LITE ? 70 : tall ? 170 : 230, range: tall ? (LITE ? 2600 : 5000) : LITE ? 520 : 1300 });
        } else this.chunks.push({ mesh: im, cx: ccx, cz: ccz, range: tall ? 5000 : LITE ? 520 : 900 });
      }
    }
  }

  private addColliders(ko: KitObject, x: number, z: number, rot: number, kind: 'building' | 'prop' | 'soft' | 'breakable', ref?: unknown) {
    if (!ko.colliders) return;
    const c = Math.cos(rot), s = Math.sin(rot);
    for (const [bx, by, w, d, r, h] of ko.colliders) {
      // Blender (x, y) -> game local (x, -y)
      const lx = bx, lz = -by;
      const wx = x + lx * c + lz * s;
      const wz = z - lx * s + lz * c;
      const b = this.collide.add(wx, wz, w / 2, d / 2, rot + r, h, kind, 0, ref);
      if (ref && kind === 'breakable') (ref as PlacedInstance).box ??= b;
    }
  }

  // ------------------------------------------------------------------------------- props
  readonly breakables: PlacedInstance[] = [];
  private buildProps() {
    const byType = new Map<string, typeof this.map.props>();
    for (const pp of this.map.props) {
      if (!this.kits.props.objects.has(pp.type)) continue;
      let a = byType.get(pp.type);
      if (!a) byType.set(pp.type, (a = []));
      a.push(pp);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    if (!LITE) this.buildPieces(byType);
    for (const [type, list] of byType) {
      const ko = this.kits.props.objects.get(type)!;
      if (!LITE && this.batched(type)) continue;
      const tx = ko.set ? this.tex.sets! : this.tex;
      const mat = makeKitMaterial({ albedo: tx.albedo, normal: tx.normal, ao: ko.ao, instanced: false, grime: false, tex: ko.set });
      mat.side = ko.two ? THREE.DoubleSide : type.startsWith('palm') || type.startsWith('shrub') || type.startsWith('seagrape') || type === 'umbrella_a' || type === 'umbrella_b' ? THREE.DoubleSide : THREE.FrontSide;
      this.materials.push(mat);
      const big = type.startsWith('palm') || type === 'seagrape' || type === 'streetlight' || type === 'signal' || type === 'lifeguard' || type.startsWith('jet') || type === 'lighthouse' || type.startsWith('container') || type === 'ramp_a' || type.startsWith('boat') || (!!ko.set && ko.max.y - ko.min.y > 6);
      const floats = /^(boat|yacht|sailboat|cruise|fisher|rowboat)/.test(type);
      const lko = this.kits.props.objects.get(type + '_lod');
      const cell = big ? (lko ? (LITE ? 300 : 120) : LITE ? 280 : 200) : 120;
      const cells = new Map<string, typeof list>();
      for (const l of list) {
        const k = `${Math.floor(l.x / cell)},${Math.floor(l.z / cell)}`;
        let a = cells.get(k);
        if (!a) cells.set(k, (a = []));
        a.push(l);
      }
      for (const [, cl] of cells) {
        const im = new THREE.InstancedMesh(ko.geometry, mat, cl.length);
        let cx = 0, cz = 0;
        cl.forEach((l, i) => {
          // boats float at sea level; beach props sit on the sloped sand
          const gy = this.map.heightAt(l.x, l.z);
          const y = floats ? SEA_Y + 0.05 + (l.y ?? 0) : (gy < -2 ? 0 : Math.min(0, gy)) + (l.y ?? 0);
          p.set(l.x, y, l.z);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.rot);
          const k = l.scale ?? 1;
          sc.set(k, k, k);
          m4.compose(p, q, sc);
          im.setMatrixAt(i, m4);
          cx += l.x;
          cz += l.z;
          const brk = ko.breakable || KNOCKABLE.has(type);
          const kind = brk ? 'breakable' : ko.soft ? 'soft' : 'prop';
          const inst: PlacedInstance = { type, mesh: im, index: i, x: l.x, z: l.z, rot: l.rot };
          if (brk) this.breakables.push(inst);
          if (!l.y || floats) this.addColliders(ko, l.x, l.z, l.rot, kind, inst);
          if (type === 'streetlight' && ko.light) {
            const [lx, ly, lz] = ko.light[0];
            // kit light is in game-local coords already (x, y, z)
            const c = Math.cos(l.rot), s = Math.sin(l.rot);
            this.lamps.push(new THREE.Vector3(l.x + lx * c + lz * s, y + ly, l.z - lx * s + lz * c));
          }
          if (type === 'signal') this.signals.push({ node: -1, x: l.x, z: l.z, rot: l.rot });
        });
        im.castShadow = type !== 'umbrella_a' && type !== 'umbrella_b' ? true : true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        im.name = type;
        this.group.add(im);
        const small = ['streetlight', 'signal', 'bench', 'trash', 'hydrant', 'newsbox', 'bollard', 'busstop', 'umbrella_a', 'umbrella_b', 'lounger', 'shrub', 'ramp_a', 'flamingo', 'planter', 'meter', 'mailbox', 'signpost', 'cafe', 'cone', 'bikerack', 'potpalm'].includes(type);
        if (small || (ko.set && !big)) noFarShadow(im);
        if (lko) {
          const lm = new THREE.InstancedMesh(lko.geometry, mat, cl.length);
          for (let k = 0; k < cl.length; k++) {
            im.getMatrixAt(k, m4);
            lm.setMatrixAt(k, m4);
          }
          lm.castShadow = true;
          lm.receiveShadow = true;
          lm.computeBoundingSphere();
          lm.name = type + '_lod';
          this.group.add(lm);
          if (small || (ko.set && !big)) noFarShadow(lm);
          // (the imported pieces: small ones change over, and go, nearer)
          const R = ko.max.clone().sub(ko.min).length();
          this.lodPairs.push({ hi: im, lo: lm, cx: cx / cl.length, cz: cz / cl.length, r: LITE ? 26 : ko.set ? Math.min(420, 78 + R * 5) : 150, range: LITE ? 330 : ko.set ? Math.min(3500, 150 + R * 45) : 900 });
        } else this.chunks.push({ mesh: im, cx: cx / cl.length, cz: cz / cl.length, range: type.startsWith('jet') || type === 'lighthouse' ? (LITE ? 900 : 1800) : big ? (LITE ? 260 : 850) : LITE ? 90 : 220 });
      }
    }
  }

  /**
   * the skyline as a texture: per 6 m cell, the tallest building's height (alpha, metres) and a
   * rough facade colour (rgb), for cheap reflections of the city in the water
   */
  heightField(cell = 6): { tex: THREE.DataTexture; x0: number; z0: number; w: number; h: number } {
    const b = this.map.bounds;
    const W = Math.ceil((b.x1 - b.x0) / cell), H = Math.ceil((b.z1 - b.z0) / cell);
    const d = new Uint8Array(W * H * 4);
    for (const l of this.map.lots) {
      const ko = this.kits.buildings.objects.get(l.type);
      if (!ko) continue;
      const hgt = Math.min(255, ko.max.y);
      const glassy = l.type.startsWith('tower') || l.type.startsWith('condo');
      // glass towers are marked by r = 0 (they mirror the sky); the rest carry their paint
      const c = glassy ? [0, 0.5, 0.56] : [Math.max(0.05, l.tint[0] * 0.8), l.tint[1] * 0.78, l.tint[2] * 0.74];
      for (let x = l.x - l.hw; x <= l.x + l.hw; x += cell * 0.5)
        for (let z = l.z - l.hd; z <= l.z + l.hd; z += cell * 0.5) {
          const i = Math.floor((x - b.x0) / cell), j = Math.floor((z - b.z0) / cell);
          if (i < 0 || j < 0 || i >= W || j >= H) continue;
          const k = (j * W + i) * 4;
          if (d[k + 3] >= hgt) continue;
          d[k] = c[0] * 255;
          d[k + 1] = c[1] * 255;
          d[k + 2] = c[2] * 255;
          d[k + 3] = hgt;
        }
    }
    const tex = new THREE.DataTexture(d, W, H);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return { tex, x0: b.x0, z0: b.z0, w: W * cell, h: H * cell };
  }

  /** one draw for those seen from both sides, one for the rest */
  private pieceSets: Pieces[] = [];
  /** the imported pieces, and the palms, shrubs and boats (nothing baked of their own, so they can share a draw) */
  private batched(type: string) {
    return !!this.kits.props.objects.get(type)?.set || /^(palm|seagrape|shrub|boat_|oak|flametree|hedgerow|fence_|utilpole|bins)/.test(type);
  }
  private buildPieces(byType: Map<string, typeof this.map.props>) {
    const objs = this.kits.props.objects, kind = (t: string) => (objs.get(t)!.set ? (objs.get(t)!.two ? 1 : 0) : /^(boat|fence_|utilpole|bins)/.test(t) ? 2 : 3);
    const types = [...byType.keys()].filter((t) => this.batched(t));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const sort of [0, 1, 2, 3]) {
      const two = sort % 2 === 1, set = sort < 2, tx = set ? this.tex.sets! : this.tex;
      const mine = types.filter((t) => kind(t) === sort);
      if (!mine.length) continue;
      const geos: THREE.BufferGeometry[] = [], ids = new Map<string, [number, number]>();
      for (const t of mine) {
        const lo = objs.get(t + '_lod');
        geos.push(objs.get(t)!.geometry);
        if (lo) geos.push(lo.geometry);
        ids.set(t, [geos.length - (lo ? 2 : 1), geos.length - 1]);
      }
      const n = mine.reduce((a, t) => a + byType.get(t)!.length, 0);
      const mat = makeKitMaterial({ albedo: tx.albedo, normal: tx.normal, tex: set, batch: true });
      if (two) mat.side = THREE.DoubleSide;
      this.materials.push(mat);
      const batch = new Batch(n, geos, mat), P: Pieces = { batch, hi: new Int16Array(n), lo: new Int16Array(n), at: new Float32Array(n * 6), small: new Uint8Array(n) };
      batch.name = 'pieces';
      let k = 0;
      for (const type of mine) {
        const ko = objs.get(type)!, floats = /^(boat|yacht|sailboat|cruise|fisher|rowboat)/.test(type), size = ko.max.clone().sub(ko.min), R = size.length(), big = size.y > 6 || type === 'seagrape' || type.startsWith('boat');
        const brk = ko.breakable || KNOCKABLE.has(type), kind = brk ? 'breakable' : ko.soft ? 'soft' : 'prop';
        for (const l of byType.get(type)!) {
          const gy = this.map.heightAt(l.x, l.z), y = floats ? SEA_Y + 0.05 + (l.y ?? 0) : (gy < -2 ? 0 : Math.min(0, gy)) + (l.y ?? 0), f = l.scale ?? 1;
          m4.compose(p.set(l.x, y, l.z), q.setFromAxisAngle(Y, l.rot), sc.setScalar(f));
          m4.toArray(batch.mat4, k * 16);
          [P.hi[k], P.lo[k]] = ids.get(type)!;
          const c = ko.min.clone().add(ko.max).multiplyScalar(0.5).applyMatrix4(m4);
          P.at.set([c.x, c.y, c.z, (R / 2) * f, set ? Math.min(420, 46 + R * 4.5) : /^(oak|flametree)/.test(type) ? 30 : type === 'hedgerow' ? 30 : 120, set ? Math.min(3500, 120 + R * 42) : big ? 900 : 240], k * 6);
          P.small[k] = big ? 0 : 1;
          const inst: PlacedInstance = { type, mesh: batch, index: k, x: l.x, z: l.z, rot: l.rot };
          if (brk) this.breakables.push(inst);
          if (!l.y || floats) this.addColliders(ko, l.x, l.z, l.rot, kind, inst);
          k++;
        }
      }
      batch.tint.fill(1);
      batch.n = n;
      batch.moved();
      batch.tinted();
      this.pieceSets.push(P);
      this.group.add(batch);
    }
  }
  private loneMats: THREE.Material[] = [];
  /** one of them on its own: the model, and the same material outside the batch */
  pieceMesh(inst: PlacedInstance): { geometry: THREE.BufferGeometry; material: THREE.Material } | null {
    const ko = this.kits.props.objects.get(inst.type);
    if (!(inst.mesh instanceof Batch) || !ko) return null;
    const k = (ko.set ? 0 : 2) + (ko.two || (!ko.set && !/^(boat|fence_|utilpole|bins)/.test(inst.type)) ? 1 : 0), tx = ko.set ? this.tex.sets! : this.tex;
    if (!this.loneMats[k]) {
      const m = makeKitMaterial({ albedo: tx.albedo, normal: tx.normal, tex: !!ko.set });
      if (k % 2) m.side = THREE.DoubleSide;
      this.loneMats[k] = m;
    }
    return { geometry: ko.geometry, material: this.loneMats[k] };
  }
  /** which of them are drawn, in which version, and whose shadows fall in view (with the rest of the view test) */
  private cullPieces(cam: THREE.Vector3) {
    for (const P of this.pieceSets) {
      const { at, hi, lo, small, batch } = P, n = batch.n;
      for (let i = 0; i < n; i++) {
        const k = i * 6, r = at[k + 3], dx = at[k] - cam.x, dz = at[k + 2] - cam.z, d = Math.hypot(dx, dz);
        if (r < 0 || d > at[k + 5] || !this.test(at[k], at[k + 1], at[k + 2], r)) {
          batch.show[i] = 0;
          continue;
        }
        batch.geo[i] = d < at[k + 4] ? hi[i] : lo[i];
        // (a small thing's shadow, a street away, is a speck)
        batch.show[i] = small[i] ? (d < 75 ? SEEN | SHADE : SEEN) : SEEN | SHADE | FARSHADE;
      }
    }
  }

  /** the flying street furniture (world/loose.ts), set up by the game */
  loose: LooseProps | null = null;
  /** a breakable prop knocked off its spot with velocity `v`: it flies (loose.ts) and is put back up later */
  knock(inst: PlacedInstance, v?: THREE.Vector3) {
    if (inst.stood) return;
    if (inst.box) inst.box.alive = false;
    const m4 = new THREE.Matrix4();
    this.matrixOf(inst.mesh, inst.index, m4);
    inst.stood = m4.clone();
    const vel = v ?? new THREE.Vector3((Math.random() - 0.5) * 3, 4, (Math.random() - 0.5) * 3);
    if (this.loose) this.loose.launch(inst, vel, (i) => this.unknock(i), inst.stood);
    this.setMatrix(inst.mesh, inst.index, m4.makeScale(0, 0, 0));
  }
  /** back on its spot */
  unknock(inst: PlacedInstance) {
    if (!inst.stood) return;
    this.setMatrix(inst.mesh, inst.index, inst.stood);
    inst.stood = undefined;
    if (inst.box) inst.box.alive = true;
  }

  // ------------------------------------------------------------------------------- what is in view
  /**
   * Every building and prop is tested against the view (and, by day, the shadow it throws into the view) each frame:
   * an instanced block in sight as a whole is drawn whole, one out of sight not at all, and of one at the edge of the
   * screen only the houses and trees that can be seen are drawn (their placements packed to the front). Nothing is
   * loaded or unloaded: it is all on the graphics card already, so turning round shows it the same frame.
   */
  private culls = new Map<THREE.InstancedMesh, Cull>();
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  /** off while the end of the world throws the city about */
  cullOn = true;
  /** instances drawn / in range, last frame (for the debug line) */
  readonly cullStats = { drawn: 0, total: 0 };
  /** a sphere in view (as of the last cull) */
  inView(x: number, y: number, z: number, r: number) {
    return this.frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(x, y, z), r));
  }
  /** the instance's placement as built (whatever order it is drawn in) */
  matrixOf(mesh: THREE.InstancedMesh | Batch, i: number, out: THREE.Matrix4) {
    if (mesh instanceof Batch) return out.fromArray(mesh.mat4, i * 16);
    const c = this.culls.get(mesh);
    return c ? out.fromArray(c.all, i * 16) : (mesh.getMatrixAt(i, out), out);
  }
  setMatrix(mesh: THREE.InstancedMesh | Batch, i: number, m: THREE.Matrix4) {
    if (mesh instanceof Batch) {
      const P = this.pieceSets.find((q) => q.batch === mesh)!, gone = m.elements[0] === 0 && m.elements[10] === 0 && m.elements[8] === 0, r = Math.abs(P.at[i * 6 + 3]);
      m.toArray(mesh.mat4, i * 16);
      mesh.moved();
      P.at[i * 6 + 3] = gone ? -r : r;
      this.cullDirty = true;
      return;
    }
    const c = this.culls.get(mesh);
    if (c) {
      m.toArray(c.all, i * 16);
      c.sph[i * 4 + 3] = m.elements[0] === 0 ? -1 : c.r0 * Math.hypot(m.elements[0], m.elements[1], m.elements[2]);
      c.nv = -1;
      this.cullDirty = true;
    } else {
      mesh.setMatrixAt(i, m);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private track(mesh: THREE.InstancedMesh): Cull {
    let c = this.culls.get(mesh);
    const n = mesh.count;
    const live = mesh.instanceMatrix.array as Float32Array;
    const tint = mesh.geometry.attributes.iTint as THREE.InstancedBufferAttribute | undefined;
    if (!c) {
      const g = mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      c = { all: new Float32Array(live.length), tint: tint ? new Float32Array(tint.array.length) : undefined, n: 0, sph: new Float32Array((live.length / 16) * 4), vis: new Int32Array(live.length / 16), nv: -1, r0: g.boundingSphere!.radius, c0: g.boundingSphere!.center.clone() };
      this.culls.set(mesh, c);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    c.n = n;
    c.all.set(live.subarray(0, n * 16));
    if (tint && c.tint) c.tint.set((tint.array as Float32Array).subarray(0, n * 3));
    const e = c.all, s = c.sph, o = c.c0;
    for (let i = 0; i < n; i++) {
      const k = i * 16;
      const sx = Math.hypot(e[k], e[k + 1], e[k + 2]);
      s[i * 4] = e[k] * o.x + e[k + 4] * o.y + e[k + 8] * o.z + e[k + 12];
      s[i * 4 + 1] = e[k + 1] * o.x + e[k + 5] * o.y + e[k + 9] * o.z + e[k + 13];
      s[i * 4 + 2] = e[k + 2] * o.x + e[k + 6] * o.y + e[k + 10] * o.z + e[k + 14];
      s[i * 4 + 3] = sx === 0 ? -1 : c.r0 * sx;
    }
    c.nv = -1;
    return c;
  }
  /**
   * After update(): which instances of the blocks in range are drawn. `sun` (pointing at the sun) widens the test by
   * each thing's shadow, so a tower behind you still darkens the street in front.
   */
  cull(camera: THREE.Camera, sun: THREE.Vector3 | null) {
    const st = this.cullStats;
    st.drawn = st.total = 0;
    if (!this.cullOn) return;
    camera.updateMatrixWorld();
    // (worked out again only when the view has turned a few degrees or moved a few metres: the test is made with a
    // wider view and fatter things than really there, so nothing at the edge is missed in between)
    const e = camera.matrixWorld.elements, cam = this.lastCam, pc = camera as THREE.PerspectiveCamera;
    const fx = -e[8], fy = -e[9], fz = -e[10];
    const turned = fx * cam.fx + fy * cam.fy + fz * cam.fz < Math.cos((5 * Math.PI) / 180);
    const moved = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z) > MOVE;
    if (!this.cullDirty && !turned && !moved && pc.fov === cam.fov && pc.aspect === cam.aspect && (!sun || Math.abs(sun.y - cam.sun) < 0.01)) {
      st.drawn = cam.drawn;
      st.total = cam.total;
      return;
    }
    this.cullDirty = false;
    this.cullTick++;
    Object.assign(cam, { fx, fy, fz, x: e[12], y: e[13], z: e[14], fov: pc.fov, aspect: pc.aspect, sun: sun?.y ?? 0 });
    const wide = this.wide;
    wide.copy(pc as THREE.PerspectiveCamera);
    wide.fov = Math.min(150, pc.fov + 2 * MARGIN);
    // (the sides widen by the same angle as top and bottom)
    const hw = Math.tan(((pc.fov / 2) * Math.PI) / 180) * pc.aspect, h2 = Math.tan(((wide.fov / 2) * Math.PI) / 180);
    wide.aspect = Math.tan(Math.atan(hw) + (MARGIN * Math.PI) / 180) / h2;
    wide.near = 0.1;
    wide.updateProjectionMatrix();
    this.pv.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const P = this.frustum.planes;
    // the shadow's run along the ground per metre of height (long at sunset, none at night)
    const lit = !!sun && sun.y > 0.01;
    const sx = lit ? Math.max(-8, Math.min(8, -sun!.x / sun!.y)) : 0, sz = lit ? Math.max(-8, Math.min(8, -sun!.z / sun!.y)) : 0;
    const run = Math.hypot(sx, sz);
    this.sweep = { lit, sx, sz, run };
    // one sphere (x, y, z, r) and the far end of its shadow, as one sphere round both: in view at all?
    const inView = (this.test = (x: number, y: number, z: number, r: number): number => {
      let cx = x, cy = y, cz = z, R = r + MOVE;
      if (lit && y + r > 0) {
        const h = y + r, half = (h * run) / 2;
        cx = x + (sx * h) / 2;
        cy = y / 2;
        cz = z + (sz * h) / 2;
        R = Math.max(r, Math.hypot(half, h / 2) + r * 0.5) + MOVE;
      }
      let inside = 1;
      for (let k = 0; k < 6; k++) {
        const p = P[k], d = p.normal.x * cx + p.normal.y * cy + p.normal.z * cz + p.constant;
        if (d < -R) return 0;
        if (d < R) inside = 2;
      }
      // 1: wholly inside, 2: crossing an edge
      return inside;
    });
    const look = (m: THREE.Object3D) => {
      if (!(m as THREE.InstancedMesh).isInstancedMesh) return;
      // (in range is what counts: a block hidden last time as out of view is looked at again)
      if (!LITE && !this.group.userData.still && m.userData.inRange !== undefined) m.visible = m.userData.inRange;
      if (!m.visible) return;
      const mesh = m as THREE.InstancedMesh;
      const c = this.culls.get(mesh) ?? this.track(mesh);
      if (c.n === 0) return;
      const live = mesh.instanceMatrix.array as Float32Array;
      const b = mesh.boundingSphere!;
      st.total += c.n;
      const whole = inView(b.center.x, b.center.y, b.center.z, b.radius);
      let nv = 0;
      const vis = c.vis;
      if (whole === 0) {
        mesh.visible = false;
        mesh.userData.culled = true;
        return;
      }
      mesh.userData.culled = false;
      if (whole === 1) {
        for (let i = 0; i < c.n; i++) vis[i] = i;
        nv = c.n;
        // (unchanged since last frame: nothing to send)
        if (c.nv === c.n && c.whole) {
          st.drawn += nv;
          return;
        }
        c.whole = true;
      } else {
        c.whole = false;
        const s = c.sph;
        let same = c.nv >= 0;
        let k = 0;
        for (let i = 0; i < c.n; i++) {
          if (s[i * 4 + 3] < 0) continue;
          if (inView(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3])) {
            if (same && (k >= c.nv || vis[k] !== i)) same = false;
            vis[k++] = i;
          }
        }
        nv = k;
        if (same && nv === c.nv) {
          st.drawn += nv;
          mesh.visible = nv > 0;
          mesh.userData.culled = nv === 0;
          return;
        }
      }
      // pack the ones in view to the front
      const tint = mesh.geometry.attributes.iTint as THREE.InstancedBufferAttribute | undefined;
      const ta = tint?.array as Float32Array | undefined;
      for (let j = 0; j < nv; j++) {
        const i = vis[j];
        if (i !== j || !c.whole || c.nv !== c.n) {
          copy(c.all, i * 16, live, j * 16, 16);
          if (ta && c.tint) copy(c.tint, i * 3, ta, j * 3, 3);
        }
      }
      c.nv = nv;
      mesh.count = nv;
      mesh.visible = nv > 0;
      mesh.userData.culled = nv === 0;
      st.drawn += nv;
      if (nv) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, nv * 16);
        mesh.instanceMatrix.needsUpdate = true;
        if (tint) {
          tint.clearUpdateRanges();
          tint.addUpdateRange(0, nv * 3);
          tint.needsUpdate = true;
        }
      }
    };
    const still = !!this.group.userData.still;
    if (LITE || still) {
      const shown: THREE.Object3D[] = [];
      for (const m of this.cands) {
        m.visible = true;
        look(m);
        if (m.visible) shown.push(m);
      }
      if (!LITE) {
        this.cullPieces(camera.position);
        shown.push(...this.always);
        for (const p of this.pieceSets) shown.push(p.batch);
      }
      if (still) this.group.children = shown;
    } else {
      this.cullPieces(camera.position);
      for (const m of this.group.children) look(m);
    }
    this.lastCam.drawn = st.drawn;
    this.lastCam.total = st.total;
    for (const f of this.alsoCull) f();
  }
  /** set when something must be tested again at once: a block came into range, the near/far versions were re-sorted, an
   *  instance was moved */
  private cullDirty = true;
  /** goes up each time the view is tested again (grass and the like follow it) */
  cullTick = 0;
  private lastCam = { fx: 0, fy: 0, fz: 0, x: 1e9, y: 0, z: 0, fov: 0, aspect: 0, sun: 0, drawn: 0, total: 0 };
  private wide = new THREE.PerspectiveCamera();
  private sweep = { lit: false, sx: 0, sz: 0, run: 0 };
  private test: (x: number, y: number, z: number, r: number) => number = () => 1;
  /** a sphere, or the shadow it throws, in view this frame (after cull()) */
  visible(x: number, y: number, z: number, r: number) {
    return !this.cullOn || this.test(x, y, z, r) > 0;
  }
  /** others that pick what to draw by the view, run right after the city's own (the parked cars) */
  readonly alsoCull: (() => void)[] = [];

  private lodPairs: { hi: THREE.Object3D; lo: THREE.Object3D; cx: number; cz: number; r: number; range: number; sort?: { all: Float32Array; tint?: Float32Array; n: number; key: string; near: Uint8Array; sphHi: Float32Array; sphLo: Float32Array } }[] = [];
  /** (the light renderer) what throws a shadow on the street: the far versions of the buildings and trees */
  casters(): { mesh: THREE.InstancedMesh; x: number; z: number; r: number }[] {
    return this.lodPairs.map((p) => {
      const m = p.lo as THREE.InstancedMesh, b = m.boundingSphere!;
      // (all of them, whichever version each is drawn in: `sort` moves the drawn ones about)
      const whole = new THREE.InstancedMesh(m.geometry, undefined, m.count);
      whole.instanceMatrix = new THREE.InstancedBufferAttribute((m.instanceMatrix.array as Float32Array).slice(), 16);
      return { mesh: whole, x: b.center.x, z: b.center.z, r: b.radius };
    });
  }
  /** (the light renderer) every house and tree picks its version by its own distance, not its block's: near ones are
   *  moved to the front of the full mesh, the rest to the far one, whenever you have moved a few metres */
  private sorted = { x: 1e9, z: 1e9 };
  private sortedY = 0;
  private sort(cam: THREE.Vector3) {
    if (Math.abs(cam.x - this.sorted.x) + Math.abs(cam.z - this.sorted.z) < 6) return;
    this.sorted.x = cam.x;
    this.sorted.z = cam.z;
    const seen: THREE.Object3D[] = [];
    for (const c of this.chunks) if ((c.mesh.visible = Math.hypot(c.cx - cam.x, c.cz - cam.z) < c.range)) seen.push(c.mesh);
    for (const p of this.lodPairs) {
      const hi = p.hi as THREE.InstancedMesh, lo = p.lo as THREE.InstancedMesh;
      const b = lo.boundingSphere!;
      const away = Math.hypot(b.center.x - cam.x, b.center.z - cam.z) - b.radius;
      hi.visible = lo.visible = away < p.range;
      if (!lo.visible) continue;
      const s = (p.sort ??= this.sortList(hi, lo));
      let key = '';
      const near = s.near;
      for (let i = 0; i < s.n; i++) {
        near[i] = away < p.r && Math.hypot(s.all[i * 16 + 12] - cam.x, s.all[i * 16 + 14] - cam.z) < p.r ? 1 : 0;
        key += near[i] ? '1' : '0';
      }
      const H = this.culls.get(hi)!, F = this.culls.get(lo)!;
      if (key !== s.key) {
        // each version's whole list, straight into what cull() packs from (it sends them up)
        s.key = key;
        let nh = 0, nl = 0;
        for (let i = 0; i < s.n; i++) {
          const nr = near[i] === 1, c = nr ? H : F, k = nr ? nh++ : nl++, sph = nr ? s.sphHi : s.sphLo;
          copy(s.all, i * 16, c.all, k * 16, 16);
          copy(sph, i * 4, c.sph, k * 4, 4);
          if (s.tint && c.tint) copy(s.tint, i * 3, c.tint, k * 3, 3);
        }
        H.n = nh;
        F.n = nl;
        H.nv = F.nv = -1;
        hi.count = nh;
        lo.count = nl;
      }
      if ((hi.visible = H.n > 0)) seen.push(hi);
      if ((lo.visible = F.n > 0)) seen.push(lo);
    }
    // (the renderer goes through every child every frame, hidden or not: 2400 of them. It is given the ones in range,
    // and cull() keeps of those the ones in view)
    this.cands = seen;
    this.cullDirty = true;
    if (this.group.userData.still) this.group.children = seen;
  }
  private cands: THREE.Object3D[] = [];
  /** a near/far pair's whole list, worked out once: placements, tints, each one's bounding sphere in either version */
  private sortList(hi: THREE.InstancedMesh, lo: THREE.InstancedMesh) {
    const H = this.track(hi), F = this.track(lo);
    const all = (lo.instanceMatrix.array as Float32Array).slice(0, lo.count * 16), n = lo.count;
    const sphOf = (c: Cull) => {
      const out = new Float32Array(n * 4), o = c.c0;
      for (let i = 0; i < n; i++) {
        const k = i * 16, sx = Math.hypot(all[k], all[k + 1], all[k + 2]);
        out[i * 4] = all[k] * o.x + all[k + 4] * o.y + all[k + 8] * o.z + all[k + 12];
        out[i * 4 + 1] = all[k + 1] * o.x + all[k + 5] * o.y + all[k + 9] * o.z + all[k + 13];
        out[i * 4 + 2] = all[k + 2] * o.x + all[k + 6] * o.y + all[k + 10] * o.z + all[k + 14];
        out[i * 4 + 3] = sx === 0 ? -1 : c.r0 * sx;
      }
      return out;
    };
    const tint = ((lo.geometry.attributes.iTint as THREE.BufferAttribute)?.array as Float32Array)?.slice(0, n * 3);
    return { all, tint, n, key: '', near: new Uint8Array(n), sphHi: sphOf(H), sphLo: sphOf(F) };
  }
  /** a packed block back to its whole list, in the order it was built */
  private unpack(m: THREE.InstancedMesh) {
    const c = this.culls.get(m);
    if (!c || c.nv === c.n) return;
    (m.instanceMatrix.array as Float32Array).set(c.all.subarray(0, c.n * 16));
    const t = m.geometry.attributes.iTint as THREE.BufferAttribute | undefined;
    if (t && c.tint) (t.array as Float32Array).set(c.tint.subarray(0, c.n * 3));
    m.count = c.n;
    c.nv = -1;
  }
  /** nothing in the city moves: its matrices are worked out once */
  settle() {
    // (each near/far pair's list and bounding spheres, made now rather than the first time it comes into range)
    if (LITE) for (const p of this.lodPairs) p.sort ??= this.sortList(p.hi as THREE.InstancedMesh, p.lo as THREE.InstancedMesh);
    this.sorted.x = 1e9;
    this.group.updateMatrixWorld(true);
    this.group.userData.still = true;
    // (and the renderer needn't ask again)
    this.group.updateMatrixWorld = () => undefined;
  }
  /** everything is back where it stood (pieces()): drawn the quick way again */
  again() {
    this.cullOn = true;
    for (const c of this.culls.values()) (c.nv = -1), (c.whole = false);
    this.cullDirty = true;
    this.settle();
  }
  /** every drawn piece of the city with its centre (the end of the world moves them about) */
  pieces(): { obj: THREE.Object3D; cx: number; cz: number }[] {
    // (things are about to move: everything drawn whole, culling off)
    this.cullOn = false;
    for (const m of this.culls.keys()) {
      m.userData.culled = false;
      this.unpack(m);
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.needsUpdate = true;
      const t = m.geometry.attributes.iTint as THREE.BufferAttribute | undefined;
      if (t) {
        t.clearUpdateRanges();
        t.needsUpdate = true;
      }
    }
    if (this.group.userData.still) {
      // everything back, and free to move
      this.group.userData.still = false;
      this.group.children = [...this.always, ...this.chunks.map((c) => c.mesh), ...this.lodPairs.flatMap((p) => [p.hi, p.lo]), ...this.pieceSets.map((p) => p.batch)];
      delete (this.group as { updateMatrixWorld?: unknown }).updateMatrixWorld;
      for (const p of this.pieceSets) p.batch.matrixAutoUpdate = true, p.batch.show.fill(SEEN);
    }
    // (not the ground, which the light renderer has in tiles)
    return [...this.chunks.filter((c) => c.mesh.name !== 'ground' && c.mesh.name !== 'markings').map((c) => ({ obj: c.mesh, cx: c.cx, cz: c.cz })), ...this.lodPairs.flatMap((p) => [{ obj: p.hi, cx: p.cx, cz: p.cz }, { obj: p.lo, cx: p.cx, cz: p.cz }]), ...this.pieceSets.map((p) => ({ obj: p.batch as THREE.Object3D, cx: 0, cz: 0 }))];
  }
  /** chunk visibility and detail by distance from the camera */
  update(cam: THREE.Vector3) {
    if (LITE) {
      this.sort(cam);
      return;
    }
    if (this.group.userData.still) {
      // (the renderer walks through every child of the city several times a frame, hidden or not: thousands of them. It
      // is given the ones in range, and cull() keeps of those the ones in view)
      if (Math.abs(cam.x - this.sorted.x) + Math.abs(cam.z - this.sorted.z) + Math.abs(cam.y - this.sortedY) < 5) return;
      this.sorted.x = cam.x;
      this.sorted.z = cam.z;
      this.sortedY = cam.y;
      const seen: THREE.Object3D[] = [];
      for (const c of this.chunks) if (Math.hypot(c.cx - cam.x, c.cz - cam.z) < c.range) seen.push(c.mesh);
      for (const p of this.lodPairs) {
        const d = Math.hypot(p.cx - cam.x, p.cz - cam.z) - Math.min(120, cam.y * 0.5);
        if (d < p.r) seen.push(p.hi);
        else if (d < p.range) seen.push(p.lo);
      }
      this.cands = seen;
      this.cullDirty = true;
      return;
    }
    // (in range or not; cull() then keeps of these the ones in view. A block coming into range is tested at once)
    const set = (m: THREE.Object3D, v: boolean) => {
      if (m.userData.inRange !== v) {
        m.userData.inRange = v;
        this.cullDirty = true;
      }
      m.visible = v && !m.userData.culled;
    };
    for (const c of this.chunks) set(c.mesh, Math.hypot(c.cx - cam.x, c.cz - cam.z) < c.range);
    for (const p of this.lodPairs) {
      const d = Math.hypot(p.cx - cam.x, p.cz - cam.z) - Math.min(120, cam.y * 0.5);
      set(p.hi, d < p.r);
      set(p.lo, d >= p.r && d < p.range);
    }
  }
}

/** n floats from a[i] to b[j] (no subarray objects: this runs for thousands of instances) */
function copy(a: Float32Array, i: number, b: Float32Array, j: number, n: number) {
  for (let k = 0; k < n; k++) b[j + k] = a[i + k];
}

/** one instanced block's whole list of placements, kept while it is drawn packed */
interface Cull {
  all: Float32Array;
  tint?: Float32Array;
  n: number;
  /** each instance's bounding sphere (x, y, z, r; r < 0: hidden) */
  sph: Float32Array;
  /** the instances drawn last frame, in order */
  vis: Int32Array;
  nv: number;
  whole?: boolean;
  r0: number;
  c0: THREE.Vector3;
}

/** a flat mesh cut into square tiles: the same vertices, an index each */
function tiles(g: THREE.BufferGeometry, size: number): { geo: THREE.BufferGeometry; x: number; z: number }[] {
  const P = g.attributes.position.array, I = g.index!.array, by = new Map<string, number[]>();
  for (let t = 0; t < I.length; t += 3) {
    const k = `${Math.floor((P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3 / size)},${Math.floor((P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3 / size)}`;
    let a = by.get(k);
    if (!a) by.set(k, (a = []));
    a.push(I[t], I[t + 1], I[t + 2]);
  }
  return [...by.values()].map((ix) => {
    // (laid from the bottom up: drawn from the top down, the lawn under a road costs nothing)
    for (let a = 0, b = ix.length - 3; a < b; a += 3, b -= 3) for (let k = 0; k < 3; k++) [ix[a + k], ix[b + k]] = [ix[b + k], ix[a + k]];
    const geo = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3();
    for (const [n, a] of Object.entries(g.attributes)) geo.setAttribute(n, a);
    geo.setIndex(new THREE.BufferAttribute(g.attributes.position.count > 65535 ? Uint32Array.from(ix) : Uint16Array.from(ix), 1));
    for (const i of ix) box.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
    geo.boundingBox = box;
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return { geo, x: geo.boundingSphere.center.x, z: geo.boundingSphere.center.z };
  });
}

/** order 4 points so the quad faces up */
function orientUp(p: number[][]) {
  return orientTo(p, [0, 1, 0]);
}
function orientTo(p: number[][], n: number[]) {
  const a = p[0], b = p[1], c = p[2];
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * n[0] + ny * n[1] + nz * n[2] < 0) return [p[3], p[2], p[1], p[0]];
  return p;
}

export { SEA_Y };
