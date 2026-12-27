import type { Ctx } from '../ctx';
import { KIND } from '../ctx';
import { hanging } from '../play/over';
import type { Folk } from './folk';
/** What rain does to people. The first drops: they look up. Then everybody at his own time: who sits, chats or waits in the open gets up; who has an umbrella opens it (folk.ts carry); the others run under the nearest awning and stand there, look out, take the phone out, until it lets up. Bathers and sunbathers leave the beach, all of them when there is thunder; guests stay under the parasols while it only drizzles, in a downpour half of them move in under the front.
 *  `step` is asked in every thought of a person; true = it has said what he does now */
interface Dry { x: number; z: number; /** toward the street */ yaw: number; in: boolean; t: number; stay: number }
const BEACH = /towel|sand|water|lounger|guard/, OPEN = /bench|talk|phone|photo|lean|queue|party|stopwait/;
export class Shelter {
  private at = new WeakMap<Folk, { t: number; look: number; dry: Dry | null; no: number }>(); private slots: { x: number; z: number; p: Folk }[] = []; waiting = 0;
  constructor(private c: Ctx) {}
  /** a free place under cloth near him, with a clear way there */
  private find(p: Folk, f: any): Dry | null {
    const G = this.c.ground; this.slots = this.slots.filter((s) => !s.p.dead && this.at.get(s.p)?.dry); let best: Dry | null = null, bd = 15; for (const v of hanging(this.c, p.x, p.z, 14)) { if (v.melts || v.y0 < p.y + 1.9 || v.y0 > p.y + 6 || v.b < .35 || v.a < .6) continue;
      for (let k = 0; k < 4; k++) { const u = (p.r() * 2 - 1) * (v.a - .35), w = -v.b + .32 + p.r() * Math.max(0, v.b * 1.25 - .3), x = v.x + v.ux * u - v.uz * w, z = v.z + v.uz * u + v.ux * w, d = Math.hypot(x - p.x, z - p.z); if (d > bd || this.slots.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < .36)) continue; const g = G.at(x, z, p.y + .3); if (!g || Math.abs(g.y - p.y) > .5 || g.kind === KIND.asphalt || f.spots.blocked(x, z, .26, g.y) || f.wallBetween(p.x, p.z, x, z, p.y)) continue; bd = d; best = { x, z, yaw: Math.atan2(-v.uz, v.ux) + (p.r() - .5) * .9, in: false, t: 0, stay: 2 + p.r() * 12 }; } } if (best) this.slots.push({ x: best.x, z: best.z, p }); return best;
  }
  private rise(p: Folk, f: any) { if (!p.spot) { for (const m of p.mates) m.lead = null; p.mates = []; return; } if (f.busySpots.get(p.spot.seed) === p) f.busySpots.delete(p.spot.seed); p.spot = null; p.edge = -1; p.v_.look(null); p.v_.play('idle', .7); f.arms(p, null); p.v_.hold(null); }
  step(p: Folk, dt: number, f: any): boolean {
    const e = this.c.env, k = Math.max(e.rain, e.storm > .55 ? .3 : 0); let s = this.at.get(p); if (k < .03 && !s) return false; if (!s) this.at.set(p, s = { t: 0, look: 0, dry: null, no: 0 }); if (p.corpse || p.board || p.helper || p.vigil || p.round || p.anger) return false; if (p.mode === 'flee') { s.dry = null; return false; }
    // it is over: a moment more, then on
    if (k < .05) { s.t = Math.max(0, s.t - dt * 2); if (s.dry) { s.dry.stay -= dt; if (s.dry.stay < 0) { s.dry = null; this.waiting--; p.v_.play('idle', .5); f.arms(p, null); p.v_.hold(null); f.backToWay(p); return true; } } else if (!s.t) this.at.delete(p); }
    else { s.t += dt * (.5 + k * 1.6); if (s.look === 0) { s.look = 1; if (p.r() < .55 && p.d < 60) { p.v_.look(p.x + Math.sin(p.yaw) * 2, p.y + 6, p.z + Math.cos(p.yaw) * 2); s.look = 1.4 + p.r(); } } else if (s.look > 1) { s.look -= dt; if (s.look <= 1) p.v_.look(null); } }
    if (s.dry) { const q = s.dry, d = Math.hypot(q.x - p.x, q.z - p.z); q.t += dt; if (!q.in) { p.mode = 'stand'; p.t = 0; p.gx = 1e9; p.aim = Math.atan2(q.x - p.x, q.z - p.z); p.want = Math.min(p.pace * (k > .4 ? 2.1 : 1.4), .4 + d * 1.6); f.avoid(p, dt); if (d < .32 || q.t > 14 && d < 1.2) { q.in = true; this.waiting++; const r = p.r(); p.v_.play(r < .35 ? 'arms_crossed' : r < .6 ? 'wait' : r < .8 ? 'idle2' : 'idle', .6, { loop: true }); if (r > .55 && r < .85) { p.v_.hold('phone'); f.arms(p, 'phone_text'); p.busyArms = true; } } else if (q.t > 14) { s.dry = null; s.no = 20; f.backToWay(p); } return true; }
      p.mode = 'stand'; p.t = 0; p.gx = 1e9; p.want = 0; p.aim = q.yaw; return true; }
    if (k < .1 || (s.no -= dt) > 0 || p.umb || p.ride || p.jog && k < .5) return false; const patience = 1.2 + (p.seed % 17) * .42; if (s.t < patience) return false;
    const sp = p.spot?.kind ?? (p.mode === 'walk' && (p.kind === KIND.sand || p.kind === KIND.wetsand) && !p.lead && k > .3 ? 'sand' : ''), umb = p.seed % 100 < 58 && !p.dog;
    if (BEACH.test(sp)) { this.rise(p, f); const far = 26 + p.r() * 30; p.pace = 1.7 + p.r() * (k > .4 ? 1.6 : .6); p.mode = 'go'; p.t = 0; p.gx = p.x - 9; p.gz = p.z + (p.r() - .5) * 4; p.way = [[p.x - far * .6, p.z + (p.r() - .5) * 9], [p.x - far, p.z + (p.r() - .5) * 14]]; s.no = 30; return true; }
    if (sp === 'cafe') { if (k < .55 || p.seed % 2) { s.no = 9; return false; } } else if (sp && !OPEN.test(sp)) return false; if (!sp && (umb || p.mode !== 'walk' || p.lead)) { s.no = 3; return false; }
    if (umb && sp !== 'cafe') { this.rise(p, f); f.backToWay(p); s.no = 4; return true; }
    s.dry = this.find(p, f); if (!s.dry) { s.no = 5 + p.r() * 4; if (sp && sp !== 'cafe') { this.rise(p, f); f.backToWay(p); return true; } return false; } this.rise(p, f); p.lead = null; for (const m of p.mates) m.lead = null; p.mates = []; return true;
  }
}
