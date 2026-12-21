/** Kitefall: waves, cheers and dances. Six are motion clips; the rest are steps worked out here, beat by beat. The first sixteen are everybody's; the others come up the season's pass. */
export interface Emote { id: string; name: string; /** a dance: it has a tune */ tune?: number[] }
export const EMOTES: Emote[] = [
  { id: 'wave', name: 'Wave' }, { id: 'dance', name: 'Quay Shuffle', tune: [0, 4, 7, 4, 9, 7, 4, 2] }, { id: 'cheer3', name: 'Cheer' }, { id: 'clap', name: 'Clap' },
  { id: 'cheer4', name: 'Hurrah' }, { id: 'cheer5', name: 'Fist Pump' },
  { id: 'd:windmill', name: 'Windmill', tune: [0, 7, 4, 7, 9, 7, 4, 7] }, { id: 'd:hornpipe', name: 'Hornpipe', tune: [0, 2, 4, 7, 9, 7, 4, 2] },
  { id: 'd:reel', name: 'Kite Reel', tune: [7, 9, 7, 4, 2, 4, 0, 4] }, { id: 'd:lighthouse', name: 'Lighthouse', tune: [0, 0, 7, 7, 9, 9, 7, 4] },
  { id: 'd:swab', name: 'Swab the Deck', tune: [0, 0, 4, 0, 7, 0, 4, 2] }, { id: 'd:tide', name: 'Tide Roll', tune: [0, 4, 9, 12, 9, 4, 7, 2] },
  { id: 'd:gull', name: 'Gull Strut', tune: [4, 4, 7, 4, 0, 0, 2, 4] }, { id: 'd:star', name: 'Star Burst', tune: [0, 4, 7, 12, 7, 12, 14, 12] },
  { id: 'd:bow', name: 'Take a Bow' }, { id: 'd:stomp', name: 'Shanty Stomp', tune: [0, 0, 7, 0, 5, 0, 7, 9] },
  { id: 'd:jig', name: 'Deckhand Jig', tune: [0, 4, 7, 9, 7, 4, 2, 4] }, { id: 'd:salute', name: 'Salute' },
  { id: 'd:crab', name: 'Crab Scuttle', tune: [0, 3, 0, 3, 5, 3, 0, 7] }, { id: 'd:anchor', name: 'Weigh Anchor', tune: [0, 0, 5, 5, 7, 7, 5, 4] },
  { id: 'd:spyglass', name: 'Spyglass' }, { id: 'd:sidestep', name: 'Gangway Step', tune: [0, 4, 7, 4, 5, 9, 12, 9] },
  { id: 'd:row', name: 'Pull Together', tune: [0, 2, 4, 5, 7, 5, 4, 2] }, { id: 'd:flex', name: 'Strongarm' },
  { id: 'd:kite', name: 'Fly a Kite', tune: [7, 12, 9, 12, 7, 4, 7, 9] }, { id: 'd:bell', name: 'Ring the Bell', tune: [12, 0, 12, 0, 7, 0, 12, 7] },
  { id: 'd:shiver', name: 'Shiver' }, { id: 'd:laugh', name: 'Belly Laugh' },
  { id: 'd:clockwork', name: 'Clockwork', tune: [0, 0, 12, 0, 7, 7, 12, 0] }, { id: 'd:shrug', name: 'Shrug' },
  { id: 'd:twirl', name: 'Maypole Twirl', tune: [0, 4, 7, 12, 16, 12, 7, 4] },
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
  // hands on hips, and the feet doing all of it
  'd:jig': (t) => { const b = t * BEAT, a = b * PI; return { hop: abs(sin(a * 2)) * 0.13, twist: 0.3 * sin(a), sway: 0.05 * sin(a), hR: [0.27, -0.2, 0.02], hL: [0.27, -0.2, 0.02], eL: 0.75, eR: 0.75, fL: [0.06, max(0, sin(a)) * 0.3, max(0, sin(a)) * 0.22 - max(0, sin(a * 2 + 1)) * 0.1], fR: [0.06, max(0, -sin(a)) * 0.3, max(0, -sin(a)) * 0.22], nod: -0.06 + 0.05 * sin(a * 2) }; },
  // heels together, hand to the brow, and hold it
  'd:salute': (t) => { const c = (t % 3) / 3, u = ease(Math.min(1, c * 5)) * (1 - ease(max(0, Math.min(1, (c - 0.78) * 5)))); return { hop: c < 0.08 ? sin(c * PI / 0.08) * 0.05 : 0, lean: -0.03 * u, hR: [0.25 - 0.1 * u, -0.45 + 1.09 * u, 0.02 + 0.13 * u], hL: [0.22, -0.46, 0], eR: 0.85 * u, eL: -0.3, fL: [-0.05 * u, 0, 0], fR: [-0.05 * u, 0, 0], nod: -0.06 * u }; },
  // low and sideways, claws going
  'd:crab': (t) => { const b = t * BEAT, a = b * PI, sn = pulse(b * 2); return { bob: 0.27 + 0.03 * sin(a * 2), sway: 0.24 * sin(a * 0.5), bend: 0.1, hR: [0.5, 0.34 + 0.1 * sn, 0.12], hL: [0.5, 0.34 + 0.1 * (1 - sn), 0.12], eR: 0.3 + 0.5 * sn, eL: 0.3 + 0.5 * (1 - sn), fL: [0.2 + 0.07 * sin(a), max(0, sin(a * 2)) * 0.09, 0], fR: [0.2 - 0.07 * sin(a), max(0, -sin(a * 2)) * 0.09, 0], nod: 0.08 * sin(a) }; },
  // hand over hand on a rope that comes up heavy
  'd:anchor': (t) => { const b = t * BEAT, a = b * PI; return { bob: 0.13 + 0.07 * cos(a * 2), bend: 0.24 + 0.1 * cos(a * 2), hR: [0.08, 0.12 + 0.4 * sin(a), 0.3], hL: [0.08, 0.12 - 0.4 * sin(a), 0.3], eR: -0.1, eL: -0.1, fL: [0.13, 0, 0.1], fR: [0.13, 0, -0.1], nod: -0.14, twist: 0.08 * sin(a) }; },
  // one eye shut, and all the way along the skyline
  'd:spyglass': (t) => { const a = t * 0.9, s2 = sin(a); return { twist: 0.75 * s2, lean: 0.08, bend: 0.1, bob: 0.03, hR: [0.03, 0.6, 0.26], hL: [0.05, 0.56, 0.4], eR: 0.55, eL: 0.2, fL: [0.1, 0, 0.05], fR: [0.1, 0, -0.05], nod: -0.04 + 0.04 * sin(a * 3) }; },
  // step, together, clap; step, together, clap
  'd:sidestep': (t) => { const b = t * BEAT, a = b * PI, cl = pulse(b * 0.5 + 0.25); return { sway: 0.26 * sin(a * 0.5), bob: 0.05 + 0.05 * abs(sin(a)), twist: 0.14 * sin(a * 0.5), hR: [0.34 - 0.3 * cl, 0.16 + 0.12 * cl, 0.26], hL: [0.34 - 0.3 * cl, 0.16 + 0.12 * cl, 0.26], eR: 0.2, eL: 0.2, fL: [0.1 * max(0, -sin(a * 0.5)), max(0, sin(a)) * 0.1, 0], fR: [0.1 * max(0, sin(a * 0.5)), max(0, -sin(a)) * 0.1, 0], nod: 0.08 * sin(a) }; },
  // sat on nothing, pulling an oar that isn't there
  'd:row': (t) => { const b = t * BEAT * 0.5, a = b * PI * 2, u = sin(a); return { bob: 0.3, bend: 0.3 + 0.32 * u, lean: 0, hR: [0.2, -0.02 + 0.06 * cos(a), 0.3 + 0.22 * u], hL: [0.2, -0.02 + 0.06 * cos(a), 0.3 + 0.22 * u], eR: 0.25, eL: 0.25, fL: [0.1, 0, 0.24], fR: [0.1, 0, 0.24], nod: -0.2 * u }; },
  // look at these
  'd:flex': (t) => { const b = t * BEAT * 0.5, a = b * PI, u = ease(abs(sin(a))); return { twist: 0.4 * sin(a), bob: 0.05 + 0.05 * u, lean: 0.06 * sin(a), hR: [0.36 + 0.06 * u, 0.4 + 0.1 * u, 0.02], hL: [0.36 + 0.06 * u, 0.4 + 0.1 * u, 0.02], eR: 0.9, eL: 0.9, fL: [0.14, 0, 0], fR: [0.14, 0, 0], nod: -0.1 * u, roll: 0.08 * sin(a) }; },
  // head back, line in both hands, giving it a tug when the wind drops
  'd:kite': (t) => { const b = t * BEAT, a = b * PI, tug = pulse(b * 0.5); return { nod: -0.4, lean: -0.1, sway: 0.1 * sin(a * 0.5), bob: 0.03 + 0.06 * tug, hR: [0.16, 0.5 - 0.16 * tug, 0.3 - 0.08 * tug], hL: [0.04, 0.34 - 0.16 * tug, 0.33 - 0.08 * tug], eR: 0.1, eL: 0.1, fL: [0.05, max(0, sin(a * 0.5)) * 0.06, 0.08], fR: [0.05, max(0, -sin(a * 0.5)) * 0.06, -0.08] }; },
  // both hands on the rope: up on your toes, and down with it
  'd:bell': (t) => { const b = t * BEAT * 0.5, pull = pulse(b), up = pulse(b + 0.5); return { bob: 0.2 * pull, hop: 0.1 * up, bend: 0.14 * pull, hR: [0.05, 0.78 - 0.62 * pull, 0.2], hL: [0.05, 0.64 - 0.62 * pull, 0.22], eR: 0.1, eL: 0.1, fL: [0.09, 0, 0], fR: [0.09, 0, 0], nod: -0.25 + 0.4 * pull }; },
  // whose idea was the north shore
  'd:shiver': (t) => { const q = sin(t * 38) * 0.012, a = t * 2.2; return { sway: q, bob: 0.09 + 0.02 * sin(a), bend: 0.16, twist: q * 2, hR: [-0.13, 0.04, 0.23], hL: [-0.13, 0.1, 0.2], eR: 0.1, eL: 0.1, fL: [0.03, max(0, sin(a * 2)) * 0.05, 0], fR: [0.03, max(0, -sin(a * 2)) * 0.05, 0], nod: 0.16 + q * 3, hop: abs(sin(a * 2)) * 0.02 }; },
  // holding it in with both hands, and it isn't staying in
  'd:laugh': (t) => { const a = t * 9, u = abs(sin(a)), w = sin(t * 1.4); return { bend: -0.14 + 0.26 * (0.5 + 0.5 * w), bob: 0.04 + 0.05 * u, lean: 0.03 * sin(a * 0.5), hR: [-0.03, -0.14 + 0.03 * u, 0.25], hL: [-0.07, -0.22 + 0.03 * u, 0.23], eR: 0.35, eL: 0.35, fL: [0.11, 0, 0], fR: [0.11, 0, 0], nod: -0.32 + 0.3 * (0.5 + 0.5 * w) + 0.05 * u }; },
  // wound up and let go: every move stops dead before the next begins
  'd:clockwork': (t) => { const b = t * BEAT, n = Math.floor(b) % 4, f = ease(Math.min(1, (b % 1) * 4)), P = [[0.3, 0.5, 0.1, 0.3, -0.3, 0.2, 0.4], [0.3, -0.3, 0.2, 0.3, 0.5, 0.1, -0.4], [0.6, 0.1, 0.05, 0.1, 0.2, 0.35, 0], [0.1, 0.2, 0.35, 0.6, 0.1, 0.05, 0]], p = P[n], o = P[(n + 3) % 4], m = (i: number) => o[i] + (p[i] - o[i]) * f; return { bob: 0.04 * (1 - f), twist: m(6), hR: [m(0), m(1), m(2)], hL: [m(3), m(4), m(5)], eR: 0.6, eL: 0.6, fL: [0.1, 0, 0], fR: [0.1, 0, 0], nod: n % 2 ? 0.12 * f : -0.12 * f, roll: n < 2 ? 0.1 * f : -0.1 * f }; },
  // don't ask me
  'd:shrug': (t) => { const c = (t % 2.6) / 2.6, u = ease(Math.min(1, c * 4)) * (1 - ease(max(0, Math.min(1, (c - 0.7) * 4)))); return { bob: -0.02 * u, roll: 0.14 * u, hR: [0.3 + 0.22 * u, -0.4 + 0.42 * u, 0.06 + 0.1 * u], hL: [0.3 + 0.22 * u, -0.4 + 0.42 * u, 0.06 + 0.1 * u], eR: -0.5 * u, eL: -0.5 * u, fL: [0.06, 0, 0], fR: [0.06, 0, 0], nod: 0.06 * u, lean: 0.05 * u }; },
  // one hand up for the ribbon, and round the pole you go
  'd:twirl': (t) => { const b = t * BEAT, a = b * PI; return { spin: t * 3.4, hop: abs(sin(a)) * 0.09, bob: 0.03, lean: 0.08, hR: [0.16, 0.74 + 0.04 * sin(a * 2), 0.04], hL: [0.6, 0.08 + 0.06 * sin(a * 2), 0.04], eR: 0.1, eL: 0.2, fL: [0.03, max(0, sin(a)) * 0.14, 0], fR: [0.03, max(0, -sin(a)) * 0.14, 0], nod: -0.12 }; },
};
