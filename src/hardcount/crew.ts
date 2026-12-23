import { Body } from './body.ts';
import { clamp } from './m.ts';
import type { Match } from './match.ts';
import type { Motion } from './motion.ts';
/** The officials: five of them, on their real spots, running with the play, out of everybody's way, and signalling what was called. */
const YD = 0.9144, SIDE = 24.384, GOAL = 45.72;
export class Crew {
  men: Body[]; sig = ''; t = 0; near = 0;
  constructor(mo: Motion, first: number, n: number) { const h = [1.84, 1.79, 1.81, 1.86, 1.8]; this.men = h.slice(0, n).map((k, i) => { const b = new Body(first + i, { h: k, m: 84, spd: 7.4, acc: 6.5, agi: 1, str: 1, skin: [0.1, 0.8, 0.3, 0.6, 0.05][i] }, mo); b.animate(1 / 60); return b; }); }
  /** where each belongs before the snap: referee, both wings, back judge, umpire */
  private spots(m: Match): number[][] { const d = m.d, l = m.los; return [[m.bx + 6.5, l - d * 11.5], [-SIDE - 0.5, l + d * 0.3], [SIDE + 0.5, l + d * 0.3], [m.bx - 3, clamp(l * d + 21 * YD, -99, GOAL + 9) * d], [m.bx - 6, l - d * 10]]; }
  step(m: Match, dt: number) {
    const S = this.spots(m), b = m.sim.ball, c = m.by, bx = c ? c.x : b.p[0], bz = c ? c.z : b.p[2], d = m.d; this.t += dt; if (m.phase === 'set' || m.phase === 'huddle') this.sig = '';
    for (const e of m.ev) { if (e.k === 'td' || (e.k === 'fg')) { this.sig = 'up'; this.t = 0; } else if (e.k === 'miss') { this.sig = 'no'; this.t = 0; } else if (e.k === 'first') { this.sig = 'first'; this.t = 0; } else if (e.k === 'whistle' && m.result.kind === 'inc') { this.sig = 'no'; this.t = 0; } else if (e.k === 'whistle') { let l = 1e9; this.men.forEach((o, i) => { const q = Math.hypot(o.x - bx, o.z - bz); if (q < l) { l = q; this.near = i; } }); } }
    this.men.forEach((o, i) => {
      let [x, z] = S[i]; const live = m.phase === 'live', dead = m.phase === 'dead'; o.look = [bx, 1.1, bz];
      if (live || dead) { if (i === 0) { z = bz - d * (dead ? 6 : 11); x = clamp(bx * 0.6 + 6, -18, 18); } else if (i < 3) { z = bz + d * 1.5; } else if (i === 3) { z = clamp(Math.max(m.los * d + 21 * YD, bz * d + 9), -99, GOAL + 9) * d; x = bx * 0.7 - 4; } else { z = m.los - d * 4 + (bz - m.los) * 0.6; x = bx * 0.5 - 7; } if (dead && i === this.near && m.t > 0.35) { x = bx + Math.sign(o.x - bx || 1) * 1.7; z = bz; } }
      const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz); if (m.phase === 'set' && l > 13) { o.put(x, z, d > 0 ? 0 : Math.PI); o.animate(1 / 60); return; } const v = Math.min(live ? 7.2 : dead ? 5 : 3.2, l * 1.6); o.wx = l > 0.35 ? (dx / l) * v : 0; o.wz = l > 0.35 ? (dz / l) * v : 0;
      // out of the way of whoever's coming
      for (const a of m.sim.ath) { const ax = o.x - a.x - a.vx * 0.35, az = o.z - a.z - a.vz * 0.35, q = Math.hypot(ax, az); if (q < 2.4) { const k = ((2.4 - q) / 2.4) * 8; o.wx += (ax / (q || 1)) * k; o.wz += (az / (q || 1)) * k; } }
      o.face = Math.hypot(o.wx, o.wz) < 4.6 ? Math.atan2(bx - o.x, bz - o.z) : null; o.move(dt);
      // signals
      const s = dead && this.t > 0.25 && this.t < 3.6 ? this.sig : '', cs = Math.cos(o.yaw), sn = Math.sin(o.yaw), at = (h: number[], x: number, y: number, z: number) => { h[0] = o.x + (x * cs + z * sn) * o.sc; h[1] = y * o.sc; h[2] = o.z + (-x * sn + z * cs) * o.sc; }; o.hlT = o.hrT = 0;
      if (s === 'up' && i !== 4) { at(o.hl, 0.2, 2.2, 0.03); at(o.hr, -0.2, 2.2, 0.03); o.hlT = o.hrT = 1; } else if (s === 'no' && (i === this.near || i === 0)) { const w = 0.34 * Math.sin(this.t * 7.5); at(o.hl, 0.3 + w, 1.0, 0.32); at(o.hr, -0.3 - w, 1.03, 0.36); o.hlT = o.hrT = 1; } else if (s === 'first' && i === 0) { o.face = d > 0 ? 0 : Math.PI; at(o.hr, -0.2, 1.42, 0.72); o.hrT = 1; }
      o.animate(dt);
    });
  }
}
