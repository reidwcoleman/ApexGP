import type { Ctx } from '../ctx';
/** What one can use on foot: doors that open, a bed, a fridge, a counter. `ctx.sys.player.use.add(...)` / `.door(...)` (or `import { use } from '../play/use'`, also before the player exists). The nearest one in reach before the walker shows its words lower right ("E  Open the door"); E (pad X, touch button) does it */
export interface Thing {
  id: string; /** where it is (world; y = the floor before it) */ x: number; y: number; z: number; /** how near one must stand (m), 1.5 when missing */ reach?: number;
  /** the words beside the key; null = not now */ text(): string | null; go(): void;
  /** also from the car (a counter to drive up to) */ car?: boolean;
}
export interface Door {
  id: string; /** the hinge on the floor */ x: number; y: number; z: number; /** from the hinge to the other edge when shut */ yaw: number; /** width, height, metres */ w: number; h?: number;
  /** which way it swings, + = yaw grows; how far, rad */ way?: 1 | -1; far?: number; /** once a frame while it moves: draw it at this angle (rad, sign included) */ turn(angle: number): void;
  /** words: [open, shut] */ text?: [string, string]; /** shut and stays shut: what is said then */ locked?: () => string | null; /** closes by itself when nobody is near */ self?: boolean; /** sound: a light screen door, a wooden one, a sliding one */ sort?: 'screen' | 'wood' | 'slide';
}
interface Leaf extends Door { a: number; to: number; k: number; solid: boolean }
class Use {
  things = new Map<string, Thing>(); doors = new Map<string, Leaf>(); /** what is in reach now */ here: Thing | null = null; private c: Ctx | null = null;
  add(t: Thing) { this.things.set(t.id, t); } remove(id: string) { this.things.delete(id); const d = this.doors.get(id); if (d) { this.c?.solids.remove('door:' + id); this.doors.delete(id); } }
  door(d: Door) { const l: Leaf = { ...d, a: 0, to: 0, k: 0, solid: false }; this.doors.set(d.id, l); const s = Math.sin(d.yaw), c = Math.cos(d.yaw); this.add({ id: d.id, x: d.x + s * d.w * .55, y: d.y, z: d.z + c * d.w * .55, reach: 1.55, text: () => (l.to ? d.text?.[1] ?? 'Close the door' : d.text?.[0] ?? 'Open the door'), go: () => { const no = !l.to && l.locked?.(); if (no) this.c?.sys.player?.say({ title: no, kind: 'info' }); else this.swing(d.id, !l.to); } }); }
  /** opens or shuts a door from outside (an errand, a guest) */
  swing(id: string, open: boolean) { const l = this.doors.get(id); if (!l || !!l.to === open) return; l.to = open ? 1 : 0; this.c?.emit('door', { x: l.x, y: l.y + 1, z: l.z, open, sort: l.sort ?? 'wood' }); }
  /** the shut leaf is a wall; a leaf that swings gives way */
  private wall(l: Leaf, on: boolean) { if (l.solid === on || !this.c) return; l.solid = on; if (!on) this.c.solids.remove('door:' + l.id); else { const s = Math.sin(l.yaw) * l.w, c = Math.cos(l.yaw) * l.w; this.c.solids.addWalls('door:' + l.id, new Float32Array([l.x, l.z, l.x + s, l.z + c, l.y - .05, l.y + (l.h ?? 2.05)])); } }
  /** once a frame; `w` = the walker, null in the car */
  update(c: Ctx, dt: number, w: { x: number; y: number; z: number; yaw: number } | null, at: { x: number; y: number; z: number; yaw: number; speed: number }) {
    this.c = c; for (const l of this.doors.values()) { if (l.self && l.to && Math.hypot(at.x - l.x, at.z - l.z) > 3.2) this.swing(l.id, false); if (l.a !== l.to) { l.k = Math.min(4.2, l.k + dt * 14); l.a = l.to > l.a ? Math.min(l.to, l.a + dt * l.k / 2.2) : Math.max(l.to, l.a - dt * l.k / 1.8); const e = l.a * l.a * (3 - 2 * l.a); l.turn(e * (l.far ?? 1.75) * (l.way ?? 1)); if (l.a === l.to) l.k = 0; } this.wall(l, l.a < .12); }
    let best: Thing | null = null, score = 9; for (const t of this.things.values()) { const dx = t.x - at.x, dz = t.z - at.z, d = Math.hypot(dx, dz), r = t.reach ?? 1.5; if (d > (w ? r : r + 3) || Math.abs(t.y - at.y) > 1.3 || !w && (!t.car || at.speed > 2) || !t.text()) continue; const s = d - (w && d > .35 ? .7 * (dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw)) / d : 0); if (s < score) { score = s; best = t; } } this.here = best;
  }
}
export const use = new Use();
