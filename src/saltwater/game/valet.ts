import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';
import { dress, stockMods } from '../entities/mods';
import type { OwnedCar } from './wallet';

/**
 * The cars you own: bought on the phone, brought to the kerb beside you whenever you ask, and kept. One of each can be
 * out at a time; asking again brings a fresh one round (whatever happened to the last).
 */
export class Valet {
  /** the ones that are out, by their place in the list */
  private out = new Map<OwnedCar, Vehicle>();

  constructor(private g: Game) {}

  isOut(c: OwnedCar) {
    const v = this.out.get(c);
    return !!v && v.health > 0 && v.sinking <= 0 && (v === this.g.inCar || this.g.parked.includes(v));
  }

  /** somewhere at the side of the road near (x, z) with nothing in it */
  private space(x: number, z: number): { x: number; z: number; yaw: number } | null {
    const g = this.g, m = g.d.city.map, all = g.allVehicles;
    let best: { x: number; z: number; yaw: number } | null = null, bd = Infinity;
    for (const e of m.edgesNear(x, z, 260)) {
      const rd = m.roads[e.road], a = m.nodes[e.a];
      if (rd.bridge) continue;
      const s0 = (x - a.x) * e.dx + (z - a.z) * e.dz, off = rd.width / 2 - 1.25;
      for (const side of [1, -1])
        for (let k = -4; k <= 4; k++) {
          const s = s0 + k * 5.5;
          if (s < 13 || s > e.len - 13) continue;
          // (the near side of the road first; nose with the traffic)
          const px = a.x + e.dx * s - e.dz * off * side, pz = a.z + e.dz * s + e.dx * off * side;
          const d = Math.hypot(px - x, pz - z);
          if (d >= bd || d < 2.6) continue;
          if (g.kerbside.nearest(px, pz, 3.6) || all.some((v) => Math.hypot(v.pos.x - px, v.pos.z - pz) < 5.6)) continue;
          bd = d;
          best = { x: px, z: pz, yaw: Math.atan2(e.dx * side, e.dz * side) };
        }
    }
    return best;
  }

  /** bring one round; what to tell them, or null if it can't be done here */
  bring(c: OwnedCar): string | null {
    const g = this.g, home = g.homes.inside ? g.homes.place(g.homes.inside.id) : null;
    const P = home ? home.door : g.player.pos;
    const at = this.space(P.x, P.z);
    if (!at) return null;
    const old = this.out.get(c);
    if (old && old === g.inCar) return 'You’re in it.';
    if (old && g.parked.includes(old)) g.removeCar(old);
    const v = g.spawnCar(c.type, at.x, at.z, at.yaw, c.paint);
    if (c.mods) dress(v, { ...stockMods(), ...c.mods });
    v.handbrake = true;
    v.hazards = true;
    setTimeout(() => (v.hazards = false), 6000);
    this.out.set(c, v);
    if (!home) g.extras.waypoint = Math.hypot(at.x - P.x, at.z - P.z) > 30 ? { x: at.x, z: at.z } : g.extras.waypoint;
    return home ? 'It’s at the kerb outside.' : `It’s at the kerb, ${Math.max(1, Math.round(Math.hypot(at.x - P.x, at.z - P.z)))} metres away.`;
  }

  private seen = 0;
  /** what the garage (V) did to one of yours stays done */
  update(dt: number) {
    if ((this.seen -= dt) > 0) return;
    this.seen = 2;
    for (const [c, v] of this.out)
      if (v.mods && JSON.stringify(v.mods) !== JSON.stringify(c.mods)) {
        c.mods = { ...v.mods };
        c.paint = v.paint.getHex();
        this.g.wallet.save();
      }
  }

  sold(c: OwnedCar) {
    const v = this.out.get(c);
    if (v && v !== this.g.inCar && this.g.parked.includes(v)) this.g.removeCar(v);
    this.out.delete(c);
  }
}
