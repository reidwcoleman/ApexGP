import { BIRD, HATCH, HELI, START } from './level.ts';
import type { Kind } from './kit.ts';
import { NOSE, own, type Foe, type Own, type Sim } from './sim.ts';
import type { V3 } from './space.ts';

/**
 * Getting off the ship, in ten parts. Each says where you are to go, who is in the way, when more of them come, and when it
 * is over. Falling puts you back to the start of the part you are in.
 */
type Post = [Kind, number, number, number, number?];
interface Wave { /** when they come: so many seconds in, or so many down, or past a line (z) */ after?: number; down?: number; past?: number; foes: Post[]; calm?: boolean; walks?: [number, number, number][][]; hold?: number }
export interface Stage { id: string; task: string; say: string[]; at: V3 & { yaw: number }; mark: (s: Sim) => V3 | null; waves: Wave[]; done: (m: Mission, s: Sim) => boolean; enter?: (m: Mission, s: Sim) => void; step?: (m: Mission, s: Sim, dt: number) => void }
const v = (x: number, y: number, z: number): V3 => ({ x, y, z }), to = (x: number, y: number, z: number, yaw: number) => ({ x, y, z, yaw }), AFT = Math.PI, H = HATCH;
/** what the voice in your ear says */
export const SAY: Record<string, string> = {
  wake: 'Kestrel, this is Sparrow. Your tracker just came back on. They have you in a container, in the forward hold.', guard: 'One guard, and his back is to you. Get close and do it quietly.', gun: 'Good. Take his pistol. The only way up is at the forward end of the hold.', loud: 'They know you are out. Keep moving.',
  deck: 'There is your daylight. You are on the Meridian Star, four hundred miles from land. Their helicopter is on the stern. That is your way home.', rifle: 'Weapons case by the door. You will want the rifle.', cargo: 'Work your way aft through the containers. Watch the ones on top.', yard: 'More of them coming over the second hatch. Use the drums.',
  crane: 'Snipers on the bridge wings. They own that whole deck. There is a long rifle up on the crane.', wings: 'Six of them up there. Take your time. Breathe, then shoot.', clear: 'Wings are clear. Get inside the house and climb.', inside: 'Close quarters now. Check your corners.', climb: 'Outside stairs, starboard side. They go all the way to the bridge.',
  door: 'The captain is behind that door. Put a charge on it.', breach: 'Go, go, go!', console: 'The helicopter is clamped to the deck. Release it from the console.', scuttle: 'Kestrel, that was the hull. He has blown the bottom out of her. She is going down. Run!', run: 'Out the back of the bridge, past the funnel. Move!',
  pad: 'Get that engine started. It needs forty-five seconds to spin up. Hold them off.', half: 'Halfway there. Stay on that deck!', ready: 'She is ready to fly. Get in, get in!', away: 'Kestrel is airborne. Welcome home.',
};
export const STAGES: Stage[] = [
  { id: 'cell', task: 'Get behind the guard', say: ['wake', 'guard'], at: START, mark: (s) => s.foes[0] ?? null, waves: [{ foes: [['rifle', -9, -12, -57.0, 0]], calm: true }], done: (m) => m.down >= 1,
    step: (m, s) => { const f = s.foes[0]; if (f && s.t < 3) f.gun = 'pistol'; } },
  { id: 'hold', task: 'Find a way out of the hold', say: ['gun'], at: to(-9, -12, -56, 0), mark: () => v(0, -4.9, -69.6), done: (_, s) => s.p.y > -6.6 && s.p.z < -68.3,
    waves: [{ foes: [['rifle', -2, -12, -60, AFT], ['rifle', 7.6, -12, -52, 0], ['rusher', 3, -12, -66, AFT], ['rifle', 6, -6, -67, AFT]], calm: true, walks: [[[-2, -12, -60], [-2, -12, -66]], [[8, -12, -45], [8, -12, -56]], [], [[6, -6, -67], [-8, -6, -67]]] }, { past: -58, foes: [['rifle', -6, -6, -67], ['rusher', 10, -12, -47]] }] },
  { id: 'foredeck', task: 'Clear the foredeck', say: ['deck', 'rifle'], at: to(0, -6, -69, 0), mark: (s) => (s.p.y < -0.5 ? v(4.1, 1.2, -70.9) : nearest(s)), done: (m, s) => m.sent && s.foes.length === 0, enter: (m) => { m.hold = true; },
    step: (m, s) => { if (m.hold && s.p.y > -0.4) { m.hold = false; m.t = 0; } },
    waves: [{ after: 0.1, foes: [['rifle', 8, 0, -76.4, -1.2], ['rifle', 12.6, 0, -68, 3.1]], calm: true }, { down: 1, foes: [['rifle', 1, 2.6, -81], ['rifle', -9, 0, -76]] }, { down: 3, foes: [['rifle', 12, 0, -67], ['rifle', -8, H, -66], ['rusher', -13, 0, -62]] }] },
  { id: 'cargo', task: 'Fight your way aft', say: ['cargo'], at: to(6.8, 0, -73.6, AFT), mark: () => v(-3, 1, -39), done: (_, s) => s.p.z > -42.5,
    waves: [{ foes: [['rifle', -7.5, H, -52], ['rifle', 7.5, H, -57, 0], ['rifle', -2, H, -55], ['rifle', 13, 0, -46], ['rifle', 2.5, H + 2.6, -60]] }, { past: -60, foes: [['rusher', -5, H, -46], ['rusher', 5, H, -43], ['rifle', -13, 0, -44.5]] }, { down: 5, foes: [['breacher', 2.5, H, -44], ['rifle', -4, 0, -38]] }] },
  { id: 'yard', task: 'Cross the second hatch', say: ['yard'], at: to(-4, 0, -38.4, AFT), mark: () => v(4.8, 1, -9.5), done: (_, s) => s.p.z > -9.8,
    waves: [{ foes: [['rifle', -2, H, -26], ['rifle', 3, H, -24], ['rifle', -8, H, -23], ['heavy', 0, H, -20], ['rifle', 7.5, H, -29]] }, { past: -31, foes: [['rusher', -13, 0, -12], ['rusher', 13, 0, -21], ['rifle', -3, H, -12], ['rifle', 2.5, H + 2.6, -20]] }, { down: 6, foes: [['breacher', 5, H, -12], ['rifle', -7.5, H, -12], ['rifle', 2, 0, -8.8]] }] },
  { id: 'crane', task: 'Get the long rifle and clear the bridge wings', say: ['crane'], at: to(6.3, 0, -9.6, AFT), mark: (s) => (s.p.y < 7 && !s.p.guns.some((g) => g.id === 'sniper') ? v(2.6, 8.4, -9.6) : far(s)), done: (m) => m.down >= m.need, enter: (m) => { m.need = 6; },
    step: (m, s) => { if (!m.told && s.p.guns.some((g) => g.id === 'sniper')) { m.told = true; s.ev.push({ e: 'say', id: 'wings' }); } },
    waves: [{ foes: [['sniper', 14, 9, 13, 0], ['sniper', -14, 9, 13, 0], ['sniper', 12, 6, 14, 0], ['rifle', -4, 0, 10.9]] }, { down: 2, foes: [['sniper', 13, 3, 13, 0], ['rifle', 5, 0, 10.7], ['sniper', -13, 6, 13, 0]] }, { down: 4, foes: [['rifle', -13, 3, 14, 0], ['sniper', 13, 9, 14, 0]] }] },
  { id: 'house', task: 'Get inside and climb to the bridge', say: ['clear', 'inside'], at: to(7.6, 0, -6.2, AFT), mark: (s) => (s.p.y > 7.5 ? v(12, 10, 15.3) : s.p.y > 5.9 ? v(13.2, 10.2, 16.4) : s.p.y > 2.4 ? (s.p.x > 11.4 ? v(13.2, 7.3, 21.2) : v(12.3, 4.2, 14.9)) : s.p.z > 12 ? v(9.9, 4.2, 31.5) : v(4.6, 1.2, 13.4)), done: (_, s) => s.p.y > 8.8 && s.p.z < 17.5 && s.p.x > 11,
    waves: [{ past: 2, foes: [['rifle', -6, 0, 20], ['breacher', 0, 0, 20.9], ['rifle', 4, 0, 27]] }, { past: 14, foes: [['rifle', -8, 0, 26.2], ['rusher', -2, 0, 30], ['breacher', 9, 0, 31.5]] }, { past: 26, foes: [['rifle', 4.4, 3, 20], ['rusher', -4, 3, 26], ['rifle', 8, 3, 23]] }, { down: 6, foes: [['rifle', -4, 3, 20], ['breacher', 8, 3, 17], ['rifle', 13, 3, 29]] }, { down: 9, foes: [['rifle', 12, 6, 24], ['rifle', 12, 6, 15]] }],
    step: (m, s) => { if (!m.told && s.p.y > 2.6) { m.told = true; s.ev.push({ e: 'say', id: 'climb' }); } } },
  { id: 'bridge', task: 'Take the bridge', say: ['door'], at: to(13.4, 9, 16.2, 1.5), mark: (s) => (s.s.gates[0].on ? v(11.2, 10.2, 15.3) : s.foes.length ? nearest(s) : v(0, 10.2, 13.6)), waves: [], done: (m) => m.pulled, enter: (m) => { m.need = 99; },
    step: (m, s, dt) => { if (m.fuse > 0 && (m.fuse -= dt) <= 0) m.breach(s); if (m.open && !m.told && !s.foes.length) { m.told = true; s.ev.push({ e: 'say', id: 'console' }); } } },
  { id: 'run', task: 'Get to the helicopter before she goes down', say: ['scuttle', 'run'], at: to(0, 9, 19.5, AFT), mark: (s) => (s.p.z < 22.6 ? v(-4, 10, 22.6) : s.p.y > 6.6 ? v(6.2, 7.2, 38.4) : s.p.z < 48 ? v(0, 7.2, 48.5) : v(0, 7.4, 58)), done: (_, s) => s.p.z > 56.5 && s.p.y > 5.5,
    waves: [{ after: 1.5, foes: [['rusher', -2, 9, 29], ['rifle', 6, 9, 32.6]] }, { past: 27, foes: [['rifle', -5, 6, 43], ['rusher', 5, 6, 44], ['rifle', 0, 6, 46.6]] }, { past: 39, foes: [['breacher', 1, 6, 55], ['rifle', -4, 6, 62], ['rifle', 5, 6, 61]] }] },
  { id: 'pad', task: 'Start the helicopter', say: ['pad'], at: to(0, 6, 54, AFT), mark: (s) => (s.mission.spool <= 0 || s.mission.spool >= 1 ? v(NOSE.x, NOSE.y + 0.4, NOSE.z) : null), waves: [], done: (m) => m.away, enter: (m) => { m.hold = true; },
    step: (m, s, dt) => m.spin(s, dt) },
];
/** who comes while the engine warms, and when */
const PAD: Wave[] = [{ after: 1, foes: [['rifle', 1, 6, 50], ['rusher', -1, 6, 49]] }, { after: 7, foes: [['rifle', 12, 0, 84], ['rusher', -12, 0, 84], ['rifle', 0, 6, 46]] }, { after: 16, foes: [['breacher', 12, 0, 84], ['rifle', -12, 0, 84], ['rusher', 0, 6, 48]] }, { after: 25, foes: [['heavy', 0, 6, 47], ['rusher', 12, 0, 84], ['rifle', 2, 6, 45]] }, { after: 34, foes: [['rusher', -12, 0, 84], ['rusher', 12, 0, 84], ['rifle', 0, 6, 47], ['breacher', -2, 6, 46]] }];
const nearest = (s: Sim): V3 | null => { let b: Foe | null = null, l = 1e9; for (const f of s.foes) { const d = Math.hypot(f.x - s.p.x, f.z - s.p.z); if (d < l) { l = d; b = f; } } return b && { x: b.x, y: b.y + 2.1, z: b.z }; };
const far = (s: Sim): V3 | null => { const f = s.foes.find((q) => q.kind === 'sniper') ?? s.foes[0]; return f ? { x: f.x, y: f.y + 2.2, z: f.z } : null; };
export const SPOOL = 45;

export class Mission {
  n = 0; t = 0; down = 0; need = 0; told = false; hold = false; pulled = false; open = false; fuse = 0; away = false; /** how warm the engine is, 0..1 */ spool = 0; /** seconds left above water; -1 before it matters */ clock = -1; /** how far over she is, 0..1 */ sunk = 0;
  sent = false; private gone: boolean[] = []; private kept: { guns: Own[]; slot: number; nades: number; cases: boolean[]; ammo: number[]; score: number; kills: number; clock: number; gates: boolean[]; drums: boolean[] } | null = null; private halfway = false; private rumble = 4;
  private readonly s: Sim;
  constructor(s: Sim) { this.s = s; }
  get stage() { return STAGES[this.n]; }
  get last() { return this.n === STAGES.length - 1; }
  private waves(): Wave[] { return this.last ? (this.spool > 0 ? PAD : []) : this.stage.waves; }
  begin(n: number, fresh = true) {
    const s = this.s, p = s.p; this.n = n; this.t = this.down = this.need = this.fuse = 0; this.told = this.hold = this.pulled = this.away = this.sent = this.halfway = false; this.gone = this.waves().map(() => false); this.spool = 0;
    // (nobody goes on with empty hands)
    if (n >= 2 && !p.guns.length) { p.guns.push(own('pistol')); p.slot = 0; }
    if (n === 0) { this.clock = -1; this.sunk = 0; this.open = false; } if (n < 8) { this.clock = -1; this.sunk = 0; }
    if (fresh) this.kept = { guns: p.guns.map((g) => ({ ...g })), slot: p.slot, nades: Math.max(2, p.nades), cases: [...s.cases], ammo: [...s.ammo], score: s.score, kills: s.kills, clock: this.clock, gates: s.s.gates.map((g) => g.on), drums: s.s.drums.map((d) => d.on) };
    // (whoever was left behind, far off and out of sight, is let go: nobody has to go back for them)
    if (fresh && n) { const e = s.eye(); s.foes = s.foes.filter((f) => Math.hypot(f.x - p.x, f.z - p.z) < 26 && Math.abs(f.y - p.y) < 2.5 || s.s.clear(e, { x: f.x, y: f.y + 1.4, z: f.z })); }
    this.stage.enter?.(this, s); s.ev.push({ e: 'stage', n, task: this.stage.task }); for (const q of this.stage.say) s.ev.push({ e: 'say', id: q }); if (n && fresh) s.ev.push({ e: 'check' });
  }
  /** start at a later part, with what one would have by then */
  skip(n: number) { const s = this.s, kit: Own[][] = [[], [own('pistol')], [own('pistol')], [own('pistol'), own('ar', 'dot')], [own('pistol'), own('ar', 'dot')], [own('smg', 'holo'), own('ar', 'dot')], [own('smg', 'holo'), own('ar', 'dot')], [own('smg', 'holo'), own('ar', 'dot')], [own('smg', 'holo'), own('ar', 'dot')], [own('smg', 'holo'), own('ar', 'prism')]]; s.spawnPlayer(STAGES[n].at, kit[n].map((g) => ({ ...g }))); if (n >= 8) { this.clock = s.h.clock - 20 * (n - 8); s.s.open('bridge'); s.s.open('aft'); } const c = this.clock; this.begin(n); this.clock = c; if (this.kept) this.kept.clock = c; }
  restore() {
    const s = this.s, k = this.kept!, at = STAGES[this.n].at; if (this.n && !k.guns.length) k.guns.push(own('pistol')); s.spawnPlayer(at, k.guns.map((g) => ({ ...g, mag: Math.max(g.mag, 1), spare: Math.max(g.spare, 60) }))); s.p.slot = k.slot; s.p.nades = k.nades; s.cases = [...k.cases]; s.ammo = k.ammo.map((a) => Math.max(a, 1)); s.score = k.score; s.kills = k.kills; s.s.gates.forEach((g, i) => (g.on = k.gates[i])); s.s.drums.forEach((d, i) => { d.on = k.drums[i]; s.drumHp[i] = 45; }); const c = k.clock; this.begin(this.n, false); this.open = this.n > 7; if (this.n >= 8) this.clock = Math.max(c, 95); s.ev.push({ e: 'check' });
  }
  killed(f: Foe) { this.down++; void f; }
  private send(w: Wave) { const s = this.s; s.ways.aim(s.p); w.foes.forEach(([k, x, y, z, yaw], i) => { const W = s.ways, near = W.around({ x, y, z }, 5, 1).sort((p, q) => Math.hypot(W.at[p].x - x, W.at[p].z - z) + (W.far[p] > 1e8 ? 50 : 0) - Math.hypot(W.at[q].x - x, W.at[q].z - z) - (W.far[q] > 1e8 ? 50 : 0)), a = near.length ? W.at[near[0]] : { x, y, z }, f = s.foe(k, a.x, a.y, a.z, yaw ?? Math.atan2(-(s.p.x - x), -(s.p.z - z)), w.calm ? 'calm' : 'fight'); const r = w.walks?.[i]; if (r?.length) { f.walk = r.map((q) => ({ x: q[0], y: q[1], z: q[2] })); f.cool = 2; } if (k === 'sniper') { f.post = { x: a.x, y: a.y, z: a.z }; f.roam = 2; f.r = 0.28; } }); }
  step(dt: number) {
    const s = this.s; if (s.phase !== 'play') return; this.t += dt; this.stage.step?.(this, s, dt);
    if (!this.hold || this.last) { const W = this.waves(); if (this.gone.length !== W.length) this.gone = W.map(() => false); W.forEach((w, i) => { if (this.gone[i]) return; const before = i === 0 || this.gone[i - 1]; if (!before) return; const clear = s.foes.length === 0 && i > 0 && !this.last && w.past === undefined && this.n !== 5; if ((w.after === undefined && w.down === undefined && w.past === undefined) || (w.after !== undefined && this.t >= w.after) || (w.down !== undefined && this.down >= w.down) || (w.past !== undefined && this.past(w.past)) || clear) { if (s.foes.length > 9 && i) return; this.gone[i] = true; this.send(w); } }); this.sent = this.gone.every(Boolean); }
    if (this.clock > 0) {
      this.clock -= dt; this.sunk = Math.min(1, 1 - this.clock / s.h.clock); if ((this.rumble -= dt) < 0) { this.rumble = 5 + s.rnd() * 9; s.ev.push({ e: 'rumble', k: 0.3 + this.sunk * 0.6, at: { x: (s.rnd() - 0.5) * 22, y: 3, z: s.p.z - 25 - s.rnd() * 50 } }); }
      if (this.clock <= 0) { this.clock = 0; s.die('She went down with you aboard'); }
    }
    if (this.stage.done(this, s)) { if (this.last) { s.phase = 'won'; s.ev.push({ e: 'won' }); } else this.begin(this.n + 1); }
  }
  /** has the player got past a line? (the hold is fought towards the bow, the rest towards the stern; indoors it goes by how far in) */
  private past(z: number) { const p = this.s.p; return this.n === 1 ? p.z < z || p.y > -7 : this.n === 6 && z === 26 ? p.y > 1.2 : p.z > z; }
  breach(s: Sim) {
    this.open = true; s.s.open('bridge'); s.ev.push({ e: 'breach' }, { e: 'open', id: 'bridge' }, { e: 'say', id: 'breach' }); s.slowT = 3.6; s.pace = 0.5; const was = this.down;
    for (const [k, x, z] of [['captain', -1, 18.6], ['rifle', 6, 17.4], ['rusher', 3.6, 20.4], ['rifle', -4.6, 16.4], ['breacher', 8.6, 18.4], ['rifle', -7.6, 20.8]] as [Kind, number, number][]) { const f = s.foe(k, x, 9, z, -Math.PI / 2); f.stag = 0.5; f.cool = 1.15 + s.rnd() * 0.8; f.think = 1.4 + s.rnd(); } this.down = was;
  }
  /** what can be worked by hand in this part */
  uses(): { id: string; at: V3; r: number; text: string; hold: number; go: () => void }[] {
    const s = this.s, out: { id: string; at: V3; r: number; text: string; hold: number; go: () => void }[] = [];
    if (this.n === 7 && s.s.gates[0].on && this.fuse <= 0) out.push({ id: 'charge', at: v(11.1, 10.2, 15.3), r: 2.3, text: 'Hold to set the charge', hold: 0.9, go: () => { this.fuse = 1.9; s.ev.push({ e: 'got', what: 'charge' }); } });
    if (this.n === 7 && this.open && !s.foes.length && !this.pulled) out.push({ id: 'console', at: v(0, 10.2, 13.5), r: 2.6, text: 'Hold to release the helicopter', hold: 1.2, go: () => { this.pulled = true; s.s.open('aft'); this.clock = s.h.clock; s.ev.push({ e: 'scuttle' }, { e: 'open', id: 'aft' }); } });
    if (this.last && this.spool <= 0) out.push({ id: 'start', at: NOSE, r: 2.6, text: 'Hold to start the engine', hold: 1.1, go: () => { this.spool = 0.0001; this.t = 0; this.gone = PAD.map(() => false); this.clock = Math.max(this.clock, 70); s.ev.push({ e: 'engine' }, { e: 'say', id: 'pad' }, { e: 'stage', n: this.n, task: 'Hold the deck while the engine warms up' }); } });
    if (this.last && this.spool >= 1 && !this.away) out.push({ id: 'board', at: NOSE, r: 2.8, text: 'Hold to get in', hold: 0.7, go: () => { this.away = true; } });
    return out;
  }
  spin(s: Sim, dt: number) { if (this.spool <= 0 || this.spool >= 1) return; this.spool = Math.min(1, this.spool + dt / SPOOL); if (!this.halfway && this.spool > 0.5) { this.halfway = true; s.ev.push({ e: 'say', id: 'half' }); } if (this.spool >= 1) { s.ev.push({ e: 'say', id: 'ready' }, { e: 'stage', n: this.n, task: 'Get in the helicopter' }); this.clock = Math.max(this.clock, 30); } }
}
void BIRD; void HELI;
