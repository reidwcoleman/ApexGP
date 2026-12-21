/** Kitefall: waves, cheers and dances. Six are motion clips; ten are steps worked out here, beat by beat. */
export interface Emote { id: string; name: string; /** a dance: it has a tune */ tune?: number[] }
export const EMOTES: Emote[] = [
  { id: 'wave', name: 'Wave' }, { id: 'dance', name: 'Quay Shuffle', tune: [0, 4, 7, 4, 9, 7, 4, 2] }, { id: 'cheer3', name: 'Cheer' }, { id: 'clap', name: 'Clap' },
  { id: 'cheer4', name: 'Hurrah' }, { id: 'cheer5', name: 'Fist Pump' },
  { id: 'd:windmill', name: 'Windmill', tune: [0, 7, 4, 7, 9, 7, 4, 7] }, { id: 'd:hornpipe', name: 'Hornpipe', tune: [0, 2, 4, 7, 9, 7, 4, 2] },
  { id: 'd:reel', name: 'Kite Reel', tune: [7, 9, 7, 4, 2, 4, 0, 4] }, { id: 'd:lighthouse', name: 'Lighthouse', tune: [0, 0, 7, 7, 9, 9, 7, 4] },
  { id: 'd:swab', name: 'Swab the Deck', tune: [0, 0, 4, 0, 7, 0, 4, 2] }, { id: 'd:tide', name: 'Tide Roll', tune: [0, 4, 9, 12, 9, 4, 7, 2] },
  { id: 'd:gull', name: 'Gull Strut', tune: [4, 4, 7, 4, 0, 0, 2, 4] }, { id: 'd:star', name: 'Star Burst', tune: [0, 4, 7, 12, 7, 12, 14, 12] },
  { id: 'd:bow', name: 'Take a Bow' }, { id: 'd:stomp', name: 'Shanty Stomp', tune: [0, 0, 7, 0, 5, 0, 7, 9] },
];
export const EMOTE_IDS = EMOTES.map((e) => e.id);
/** what a winner might do */
export const VICTORY = ['cheer4', 'd:star', 'cheer3', 'd:windmill', 'd:bow'];
/** beats a second */
export const BEAT = 2.1;

/** where everything is at one moment of a dance. Hands are from the middle of the chest, feet from where they'd stand: [out to their own side, up, forward] */
export interface Step {
  bob?: number; hop?: number; sway?: number; spin?: number;
  twist?: number; lean?: number; bend?: number; nod?: number; roll?: number;
  hL: number[]; hR: number[]; fL?: number[]; fR?: number[];
  /** how high the elbows ride: -1 tucked down, 1 lifted */
  eL?: number; eR?: number;
}
const { sin, cos, abs, max, PI } = Math;
const ease = (v: number) => v * v * (3 - 2 * v), pulse = (b: number) => max(0, sin(b * PI * 2)) ** 2;
export const DANCES: Record<string, (t: number) => Step> = {
  // arms going round like sails, one up as the other comes down
  'd:windmill': (t) => { const b = t * BEAT, a = b * PI; return { bob: 0.04 + 0.04 * abs(sin(a)), sway: 0.07 * sin(a), lean: 0.1 * sin(a), hR: [0.22 + 0.5 * abs(cos(a)), 0.56 * sin(a), 0.16], hL: [0.22 + 0.5 * abs(cos(a)), -0.56 * sin(a), 0.16], eL: 0, eR: 0, fL: [0, max(0, sin(a)) * 0.12, 0], fR: [0, max(0, -sin(a)) * 0.12, 0] }; },
  // arms folded, heels flying
  'd:hornpipe': (t) => { const b = t * BEAT, a = b * PI; return { hop: abs(sin(a * 2)) * 0.1, twist: 0.22 * sin(a), hR: [-0.1, -0.1, 0.25], hL: [-0.16, -0.02, 0.21], eL: 0.5, eR: 0.5, fL: [0.02, max(0, sin(a)) * 0.26, max(0, sin(a)) * 0.34], fR: [0.02, max(0, -sin(a)) * 0.26, max(0, -sin(a)) * 0.34], nod: -0.08 }; },
  // both hands on a line that isn't there, hauling it side to side
  'd:reel': (t) => { const b = t * BEAT, a = b * PI; return { bob: 0.05 + 0.03 * cos(a * 2), sway: 0.13 * sin(a), lean: -0.2 * sin(a), hR: [0.24 + 0.26 * sin(a), 0.6 + 0.06 * cos(a * 2), 0.08], hL: [0.24 - 0.26 * sin(a), 0.6 + 0.06 * cos(a * 2), 0.08], eL: -0.2, eR: -0.2, fL: [0.06 * max(0, -sin(a)), max(0, -cos(a)) * 0.07, 0], fR: [0.06 * max(0, sin(a)), max(0, cos(a)) * 0.07, 0], nod: 0.12 }; },
  // round and round, one arm out for the beam
  'd:lighthouse': (t) => { const b = t * BEAT, a = b * PI; return { spin: t * 1.9, bob: 0.03 + 0.03 * abs(sin(a * 2)), hR: [0.72, 0.12 + 0.07 * sin(a * 2), 0.06], hL: [0.25, -0.42, 0.04], eR: 0.2, eL: -0.2, fL: [0, max(0, sin(a * 2)) * 0.07, 0], fR: [0, max(0, -sin(a * 2)) * 0.07, 0], nod: -0.05 }; },
  // down low, two hands on the mop
  'd:swab': (t) => { const b = t * BEAT, a = b * PI; return { bob: 0.3 + 0.05 * sin(a * 2), bend: 0.5, twist: 0.25 * sin(a), hR: [0.13, -0.3, 0.38 + 0.2 * sin(a * 2)], hL: [0.13, -0.42, 0.3 + 0.2 * sin(a * 2)], fL: [0.12, 0, 0.06], fR: [0.12, 0, -0.06], nod: -0.3 }; },
  // a wave that starts at the knees and leaves by the fingertips
  'd:tide': (t) => { const b = t * BEAT, a = b * PI * 0.5; return { bob: 0.08 + 0.07 * sin(a * 2), sway: 0.1 * sin(a), roll: 0.24 * sin(a * 2 - 0.9), bend: 0.12 * sin(a * 2), hR: [0.5 + 0.08 * sin(a * 2), 0.06 + 0.28 * sin(a * 2 - 1.6), 0.18], hL: [0.5 + 0.08 * sin(a * 2), 0.06 + 0.28 * sin(a * 2 - 2.6), 0.18], eL: 0.1 + 0.5 * sin(a * 2 - 1), eR: 0.1 + 0.5 * sin(a * 2 - 2), nod: 0.1 * sin(a * 2 - 2) }; },
  // elbows out, head going, very pleased with itself
  'd:gull': (t) => { const b = t * BEAT, a = b * PI; return { bob: 0.1 * abs(sin(a * 2)), hop: 0, bend: 0.16, hR: [0.2, 0.0, 0.1], hL: [0.2, 0.0, 0.1], eR: 0.9 * sin(a * 4), eL: 0.9 * sin(a * 4), nod: -0.25 * sin(a * 2), fL: [0.03, max(0, sin(a)) * 0.13, max(0, sin(a)) * 0.14], fR: [0.03, max(0, -sin(a)) * 0.13, max(0, -sin(a)) * 0.14], twist: 0.12 * sin(a) }; },
  // up, out, and again
  'd:star': (t) => { const b = t * BEAT, u = ease(abs(sin(b * PI))), h = pulse(b * 0.5 + 0.1) ; return { hop: u * 0.26, bob: (1 - u) * 0.1, hR: [0.24 + 0.42 * u, -0.48 + 1.16 * u, 0.05], hL: [0.24 + 0.42 * u, -0.48 + 1.16 * u, 0.05], eL: 0.2, eR: 0.2, fL: [0.26 * u, 0, 0], fR: [0.26 * u, 0, 0], nod: -0.1 * u + h * 0 }; },
  // thank you, thank you
  'd:bow': (t) => { const c = (t % 3.4) / 3.4, u = ease(Math.min(1, c * 3.2)) * (1 - ease(max(0, Math.min(1, (c - 0.62) * 3.4)))); return { bend: 0.95 * u, bob: 0.05 * u, hR: [-0.08 - 0.05 * u, -0.12 - 0.1 * u, 0.26], hL: [0.3 + 0.36 * u, -0.34 + 0.2 * u, -0.1 - 0.2 * u], eR: 0.3, eL: 0.1, nod: 0.3 * u, fR: [0, 0, -0.14 * u], fL: [0, 0, 0.06 * u] }; },
  // boots on the boards, hands over the head on the beat
  'd:stomp': (t) => { const b = t * BEAT, a = b * PI, cl = 1 - pulse(b); return { bob: 0.06 + 0.07 * pulse(b + 0.5), twist: 0.2 * sin(a), hR: [0.03 + 0.24 * cl, 0.6, 0.12], hL: [0.03 + 0.24 * cl, 0.6, 0.12], eL: 0.3, eR: 0.3, fL: [0.04, max(0, sin(a)) ** 0.5 * 0.24, 0], fR: [0.04, max(0, -sin(a)) ** 0.5 * 0.24, 0], nod: 0.1 * sin(a * 2) }; },
};
