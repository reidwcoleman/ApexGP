import type { Ctx } from '../../ctx';
/** The stars: what the police of this city really do about the driver, nothing made up.
 *  Two things bring a police car with its blue light: wild driving (red lights, far too fast, crashes: `wild` in sys/traffic.ts above 1 sends a patrol), and somebody who lies dead in the street (life/rescue.ts sends one to him). As long as one is out because of the driver there are stars:
 *    1 wild driving · 2 somebody was run over, or a car was rammed hard three times · 3 somebody died · 4 three died, or an officer · 5 six died, or two officers.
 *  They stand still while a police car or an officer sees the car (130 m, nothing between), blink when none does, and are gone when nobody has seen it for a while: 9 s for one star, 5 s more for each other. */
export class Wanted {
  level = 0; /** 0..1: how near the driver is to a patrol being sent */ heat = 0; /** a police car or an officer sees the car now */ sees = false; /** seconds since that was so */ lost = 0; /** where they look for him */ zone: { x: number; z: number; r: number } | null = null; /** police cars that are out: id -> place */ cars = new Map<number, { x: number; z: number; y: number; t: number }>(); /** what they know about him */ car = false;
  private did = { ram: 0, hurt: 0, dead: 0, cop: 0, any: 0 }; private t = 0; private look = 0; private corpses = -1; private fell = -9; private gone = new WeakSet<object>();
  constructor(private c: Ctx, private p: any, private say: (text: string, icon: 'police') => void) {
    const me = (e: any) => e.by === 1e6; c.on('crash', (e) => { if (me(e) && e.v > 3) { this.did.any = this.t; if (e.what === 'car' && e.v > 6) this.did.ram++; } }); c.on('red_run', () => { this.did.any = this.t; });
    c.on('play:person', (e) => { this.did.any = this.t; if (e.v >= 5) { this.did.hurt++; this.fell = this.t; } }); c.on('siren', (e) => { if (e.on) { if (this.level === 0) { /* (others also run people over: a car on its way to them is no concern of the driver) */ if (!((c.sys.traffic?.wild ?? 0) > .8 || this.did.dead || this.did.cop)) return; this.begin(); } this.cars.set(e.car, { x: e.x, y: e.y, z: e.z, t: this.t }); } else this.cars.delete(e.car); });
  }
  private begin() { const s = this.p.sim; this.lost = 0; this.zone = { x: s.x, z: s.z, r: 90 }; this.level = this.stars(); if (this.level) this.say('Police called', 'police'); }
  private stars() { const d = this.did; return d.dead >= 6 || d.cop > 1 ? 5 : d.dead >= 3 || d.cop ? 4 : d.dead ? 3 : d.hurt || d.ram > 2 ? 2 : 1; }
  /** nothing between them */
  private free(x: number, y: number, z: number): boolean { const s = this.p.here ?? this.p.sim, dx = s.x - x, dz = s.z - z, L = Math.hypot(dx, dz) || 1; let ok = true; for (let d = 0; d < L && ok; d += 24) this.c.solids.near(x + dx * Math.min(1, (d + 12) / L), z + dz * Math.min(1, (d + 12) / L), 15, (x0, z0, x1, z1, y0, y1) => { if (y1 < Math.max(y, s.y) + 1.6 || y0 > y + 2) return; const ux = x1 - x0, uz = z1 - z0, det = dx * uz - dz * ux; if (Math.abs(det) < 1e-6) return; const t = ((x0 - x) * uz - (z0 - z) * ux) / det, r = ((x0 - x) * dz - (z0 - z) * dx) / det; if (t > .02 && t < .98 && r > 0 && r < 1) ok = false; }, () => {}); return ok; }
  update(dt: number) {
    this.t += dt; if ((this.look -= dt) > 0) { if (this.level) this.lost = this.sees ? 0 : this.lost + dt; return; } this.look = .3; const c = this.c, s = this.p.sim, T = c.sys.traffic, F = c.sys.crowd?.folks; this.heat = Math.min(1, T?.wild ?? 0);
    // who has died since, and was it the driver's doing (he struck somebody a moment ago)
    const n = F?.corpses?.length ?? 0; if (this.corpses >= 0 && n > this.corpses && this.t - this.fell < 1.6) this.did.dead += n - this.corpses; this.corpses = n; const cops = F?.rescue?.cops as { x: number; y: number; z: number; dead?: boolean; state: string }[] | undefined; for (const v of cops ?? []) if (v.dead && !this.gone.has(v)) { this.gone.add(v); if (this.t - this.fell < 3) this.did.cop++; }
    if (!this.level) { if (this.t - this.did.any > 45 && !this.cars.size) this.did = { ram: 0, hurt: 0, dead: 0, cop: 0, any: this.t }; return; }
    this.level = Math.max(this.level, this.stars()); this.sees = false; const eye = (x: number, y: number, z: number) => { if (!this.sees && Math.abs(y - s.y) < 14 && Math.hypot(x - s.x, z - s.z) < 130 && this.free(x, y, z)) this.sees = true; }; for (const [k, q] of this.cars) { if (this.t - q.t > 1.5) this.cars.delete(k); else eye(q.x, q.y, q.z); } if (this.did.hurt || this.did.dead) for (const v of cops ?? []) if (v.state === 'up') eye(v.x, v.y + 1, v.z);
    if (this.sees) { this.lost = 0; this.car = true; this.zone = { x: s.x, z: s.z, r: 60 }; } else if (this.zone) this.zone.r = Math.min(210, this.zone.r + 4); if (this.lost > 9 + (this.level - 1) * 5) { this.level = 0; this.zone = null; this.car = this.sees = false; this.lost = 0; this.did = { ram: 0, hurt: 0, dead: 0, cop: 0, any: this.t }; }
  }
}
