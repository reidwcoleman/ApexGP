/**
 * Static collision: oriented boxes in a uniform grid. Circles (people, cars as a chain of
 * circles) are pushed out of them; rays (bullets, camera) are cast against them.
 */

export interface Box {
  /** centre, half extents, yaw (about +Y), height (from y0) */
  x: number;
  z: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
  y0: number;
  h: number;
  /** what it is: a building, a prop (breakable props get knocked over) */
  kind: 'building' | 'prop' | 'soft' | 'breakable' | 'wall' | 'car';
  ref?: unknown;
  alive: boolean;
}

const CELL = 24;

export class CollisionWorld {
  readonly boxes: Box[] = [];
  private grid = new Map<number, Box[]>();

  private key(ix: number, iz: number) {
    return (ix + 4096) * 8192 + (iz + 4096);
  }

  add(x: number, z: number, hx: number, hz: number, yaw: number, h: number, kind: Box['kind'] = 'building', y0 = 0, ref?: unknown): Box {
    const b: Box = { x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), y0, h, kind, ref, alive: true };
    this.boxes.push(b);
    const r = Math.hypot(hx, hz);
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = this.key(i, j);
        let l = this.grid.get(k);
        if (!l) this.grid.set(k, (l = []));
        l.push(b);
      }
    return b;
  }

  /** boxes near a point (within r) */
  near(x: number, z: number, r: number, out: Box[] = []): Box[] {
    out.length = 0;
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const l = this.grid.get(this.key(i, j));
        if (l) for (const b of l) if (b.alive && !out.includes(b)) out.push(b);
      }
    return out;
  }

  private tmp: Box[] = [];
  /**
   * Push a circle (x, z, radius) at height y out of every box it overlaps. Returns the push
   * (dx, dz) and the normal of the deepest contact, or null.
   */
  pushCircle(x: number, z: number, r: number, y: number, skip?: (b: Box) => boolean): { dx: number; dz: number; nx: number; nz: number; box: Box } | null {
    const list = this.near(x, z, r + 2, this.tmp);
    let px = 0, pz = 0, best: Box | null = null, bnx = 0, bnz = 0, bd = 0;
    for (const b of list) {
      if (y > b.y0 + b.h || y + 1.6 < b.y0) continue;
      if (skip && skip(b)) continue;
      // to box local
      const lx = (x + px - b.x) * b.c - (z + pz - b.z) * b.s;
      const lz = (x + px - b.x) * b.s + (z + pz - b.z) * b.c;
      const cx = Math.max(-b.hx, Math.min(b.hx, lx));
      const cz = Math.max(-b.hz, Math.min(b.hz, lz));
      let dx = lx - cx, dz = lz - cz;
      let d = Math.hypot(dx, dz);
      let nx: number, nz: number, pen: number;
      if (d < 1e-6) {
        // centre inside: push out along the shallowest axis
        const ex = b.hx - Math.abs(lx), ez = b.hz - Math.abs(lz);
        if (ex < ez) {
          nx = Math.sign(lx) || 1;
          nz = 0;
          pen = ex + r;
        } else {
          nx = 0;
          nz = Math.sign(lz) || 1;
          pen = ez + r;
        }
      } else {
        if (d >= r) continue;
        nx = dx / d;
        nz = dz / d;
        pen = r - d;
      }
      // back to world
      const wx = nx * b.c + nz * b.s;
      const wz = -nx * b.s + nz * b.c;
      px += wx * pen;
      pz += wz * pen;
      if (pen > bd) {
        bd = pen;
        best = b;
        bnx = wx;
        bnz = wz;
      }
      void dx;
      void dz;
      void d;
    }
    if (!best) return null;
    return { dx: px, dz: pz, nx: bnx, nz: bnz, box: best };
  }

  /** a ray in the xz plane with a height; returns the distance to the first box hit, or Infinity */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number, skip?: (b: Box) => boolean): { t: number; box: Box | null; nx: number; nz: number } {
    let best = maxD, hit: Box | null = null, hnx = 0, hnz = 0;
    const steps = Math.ceil(maxD / CELL) + 1;
    const seen = new Set<Box>();
    for (let k = 0; k <= steps; k++) {
      const t0 = Math.min(maxD, k * CELL);
      const list = this.near(ox + dx * t0, oz + dz * t0, CELL, this.tmp);
      for (const b of list) {
        if (seen.has(b)) continue;
        seen.add(b);
        if (skip && skip(b)) continue;
        // slab test in box local
        const lx = (ox - b.x) * b.c - (oz - b.z) * b.s;
        const lz = (ox - b.x) * b.s + (oz - b.z) * b.c;
        const ldx = dx * b.c - dz * b.s;
        const ldz = dx * b.s + dz * b.c;
        let tmin = 0, tmax = best, nx = 0, nz = 0;
        const axes: [number, number, number, number, number][] = [[lx, ldx, b.hx, 1, 0], [lz, ldz, b.hz, 0, 1]];
        let ok = true;
        for (const [o, d, h, ax, az] of axes) {
          if (Math.abs(d) < 1e-9) {
            if (o < -h || o > h) ok = false;
            continue;
          }
          let t1 = (-h - o) / d, t2 = (h - o) / d;
          let sgn = -1;
          if (t1 > t2) {
            [t1, t2] = [t2, t1];
            sgn = 1;
          }
          if (t1 > tmin) {
            tmin = t1;
            nx = ax * sgn;
            nz = az * sgn;
          }
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) ok = false;
        }
        if (!ok) continue;
        const y = oy + dy * tmin;
        if (y < b.y0 || y > b.y0 + b.h) continue;
        if (tmin < best) {
          best = tmin;
          hit = b;
          hnx = nx * b.c + nz * b.s;
          hnz = -nx * b.s + nz * b.c;
        }
      }
      if (hit && best < t0) break;
    }
    return { t: hit ? best : Infinity, box: hit, nx: hnx, nz: hnz };
  }
}

export interface Contact {
  /** from B towards A */
  nx: number;
  nz: number;
  depth: number;
  x: number;
  z: number;
}

/** two turned rectangles (centre, yaw, half width, half length) overlapping: the way out, how far, and where they touch */
export function boxContact(ax: number, az: number, ayaw: number, aw: number, al: number, bx: number, bz: number, byaw: number, bw: number, bl: number): Contact | null {
  const as = Math.sin(ayaw), ac = Math.cos(ayaw), bs = Math.sin(byaw), bc = Math.cos(byaw);
  const dx = ax - bx, dz = az - bz;
  let depth = Infinity, nx = 0, nz = 0;
  // the four face directions: along and across each car
  for (const [ux, uz] of [[as, ac], [ac, -as], [bs, bc], [bc, -bs]]) {
    const d = dx * ux + dz * uz;
    const ra = al * Math.abs(as * ux + ac * uz) + aw * Math.abs(ac * ux - as * uz);
    const rb = bl * Math.abs(bs * ux + bc * uz) + bw * Math.abs(bc * ux - bs * uz);
    const o = ra + rb - Math.abs(d);
    if (o <= 0) return null;
    if (o < depth) {
      depth = o;
      const sg = d < 0 ? -1 : 1;
      nx = ux * sg;
      nz = uz * sg;
    }
  }
  // where: the corners of each inside the other
  let sx = 0, sz = 0, n = 0;
  const corners = (x: number, z: number, s: number, c: number, w: number, l: number, ox: number, oz: number, os: number, oc: number, ow: number, ol: number) => {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const px = x + s * l * i + c * w * j, pz = z + c * l * i - s * w * j;
        const qx = px - ox, qz = pz - oz;
        if (Math.abs(qx * os + qz * oc) <= ol + 0.02 && Math.abs(qx * oc - qz * os) <= ow + 0.02) {
          sx += px;
          sz += pz;
          n++;
        }
      }
  };
  corners(ax, az, as, ac, aw, al, bx, bz, bs, bc, bw, bl);
  corners(bx, bz, bs, bc, bw, bl, ax, az, as, ac, aw, al);
  if (!n) {
    sx = (ax + bx) / 2;
    sz = (az + bz) / 2;
    n = 1;
  }
  return { nx, nz, depth, x: sx / n, z: sz / n };
}
