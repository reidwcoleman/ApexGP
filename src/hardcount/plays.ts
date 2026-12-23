import type { DPos, OPos } from './teams.ts';
/** The playbook. Yards: x to the right of the ball, z behind (-) or beyond (+) the line, always as the offence sees it. */
export interface Form { n: string; at: Record<OPos, [number, number]> }
const LINE = { C: [0, -0.7], LG: [-1.35, -0.95], RG: [1.35, -0.95], LT: [-2.7, -1.2], RT: [2.7, -1.2] } as Record<string, [number, number]>;
const f = (n: string, o: Partial<Record<OPos, [number, number]>>): Form => ({ n, at: { ...LINE, ...o } as Form['at'] });
export const FORM = {
  spread: f('Spread', { QB: [0, -5], RB: [1.7, -5.1], X: [-18, -0.7], Z: [18, -1.3], SL: [-9, -1.4], TE: [8, -1.4] }), trips: f('Trips right', { QB: [0, -5], RB: [-1.7, -5.1], X: [-17, -0.7], Z: [19, -0.8], SL: [13, -1.5], TE: [7, -1.5] }),
  ace: f('Pistol ace', { QB: [0, -4], RB: [0, -7], X: [-17, -0.7], Z: [17, -1.3], SL: [-7, -1.4], TE: [4.1, -1.0] }), heavy: f('Pistol tight', { QB: [0, -4], RB: [0, -7.2], X: [-13, -0.7], Z: [5.6, -1.5], SL: [-4.2, -1.3], TE: [4.1, -1.0] }), empty: f('Empty', { QB: [0, -5], RB: [-5.5, -1.4], X: [-19, -0.7], Z: [19, -0.7], SL: [-11, -1.4], TE: [9, -1.4] }),
  punt: f('Punt', { QB: [0, -14], RB: [1.2, -6], X: [-16, -0.7], Z: [16, -0.7], SL: [-4.1, -1.2], TE: [4.1, -1.2] }), kick: f('Kick', { QB: [0, -7], RB: [-5.2, -1.9], X: [5.4, -1.9], Z: [6.4, -2.2], SL: [-4.1, -1.3], TE: [4.1, -1.3] }),
};
/** a route: points from where he lines up, x outward (+) or inward (-); then he keeps going, sits down facing the passer, or blocks */
export interface Route { p: [number, number][]; end: 'go' | 'sit' | 'block'; wait?: number; n: string }
const R = (n: string, p: [number, number][], end: Route['end'] = 'go', wait = 0): Route => ({ n, p, end, wait });
const go = R('Go', [[0.6, 8], [1.2, 40]]), slant = R('Slant', [[0, 2.6], [-9, 9.5]]), flat = R('Flat', [[2, 1], [11, 3]]), curl = R('Curl', [[0, 11.5], [-1.2, 9.6]], 'sit'), out = R('Out', [[0, 9.5], [12, 10]]), inn = R('Dig', [[0, 11.5], [-18, 12.4]]), post = R('Post', [[0, 11], [-9, 34]]), corner = R('Corner', [[0, 10], [11, 26]]), hitch = R('Hitch', [[0, 6], [-0.4, 4.8]], 'sit'), cross = R('Cross', [[-1, 4], [-26, 8.5]]), drag = R('Drag', [[-1, 2.2], [-20, 4]]), seam = R('Seam', [[0, 9], [-0.6, 40]]), stick = R('Stick', [[0, 5.6], [0.8, 5.2]], 'sit'), swing = R('Swing', [[4, -0.4], [11, 1.6]]), wheel = R('Wheel', [[7, 1], [10, 5], [10.5, 34]]), check = R('Check', [[0.5, 3.4], [0.2, 5.6]], 'sit', 1.0), pass = R('Block', [], 'block'), screen = R('Screen', [[1.5, 0.6], [6.5, 0.4]], 'sit', 0.55), comeback = R('Comeback', [[0, 15], [3, 12.4]], 'sit'), whip = R('Whip', [[-2.4, 4.6], [6, 5.6]]);
export interface Play { id: string; n: string; kind: 'pass' | 'run' | 'punt' | 'fg' | 'kickoff' | 'kneel' | 'spike'; form: keyof typeof FORM; r?: Partial<Record<OPos, Route>>; first?: OPos[]; hole?: number; aim?: number; pull?: OPos[]; fake?: boolean; tag: 'Short' | 'Medium' | 'Deep' | 'Inside run' | 'Outside run' | 'Kick' | 'Clock'; qb?: boolean; note: string }
const P = (id: string, n: string, form: keyof typeof FORM, tag: Play['tag'], first: OPos[], r: Play['r'], note: string, fake = false): Play => ({ id, n, kind: 'pass', form, r, first, tag, note, fake });
export const PLAYS: Play[] = [
  P('slants', 'Slant and flat', 'spread', 'Short', ['X', 'SL', 'Z', 'TE', 'RB'], { X: slant, SL: flat, Z: slant, TE: flat, RB: check }, 'Quick. Throw it as he breaks in.'),
  P('stick', 'Stick', 'trips', 'Short', ['TE', 'SL', 'Z', 'X', 'RB'], { TE: stick, SL: flat, Z: go, X: slant, RB: check }, 'Tight end turns around at five yards.'),
  P('mesh', 'Mesh', 'spread', 'Short', ['SL', 'TE', 'RB', 'X', 'Z'], { SL: drag, TE: drag, X: corner, Z: curl, RB: wheel }, 'Two crossers rub off their men.'),
  P('curls', 'Curls', 'ace', 'Medium', ['X', 'Z', 'SL', 'TE', 'RB'], { X: curl, Z: curl, SL: flat, TE: seam, RB: check }, 'Outside men stop and come back to you.'),
  P('smash', 'Smash', 'spread', 'Medium', ['SL', 'X', 'TE', 'Z', 'RB'], { X: hitch, SL: corner, Z: hitch, TE: corner, RB: check }, 'Corner over a hitch. Read the cornerback.'),
  P('cross', 'Dig and cross', 'trips', 'Medium', ['SL', 'TE', 'X', 'Z', 'RB'], { X: inn, SL: cross, TE: out, Z: post, RB: check }, 'Hit the crosser on the run.'),
  P('verts', 'Four verticals', 'spread', 'Deep', ['SL', 'TE', 'X', 'Z', 'RB'], { X: go, Z: go, SL: seam, TE: seam, RB: check }, 'Everybody goes deep. You need time.'),
  P('postw', 'Post and wheel', 'trips', 'Deep', ['X', 'SL', 'Z', 'TE', 'RB'], { X: post, Z: comeback, SL: corner, TE: drag, RB: wheel }, 'The post opens if the safety bites.'),
  P('pashot', 'Play action deep', 'heavy', 'Deep', ['X', 'Z', 'TE', 'SL', 'RB'], { X: post, Z: cross, TE: corner, SL: flat, RB: pass }, 'Fake the run, then look long.', true),
  P('screen', 'Back screen', 'ace', 'Short', ['RB', 'X', 'Z', 'SL', 'TE'], { RB: screen, X: go, Z: go, SL: drag, TE: pass }, 'Let them rush, dump it over the top.'),
  P('empty', 'Quick outs', 'empty', 'Short', ['SL', 'TE', 'X', 'Z', 'RB'], { X: hitch, Z: hitch, SL: whip, TE: out, RB: drag }, 'Five out, nobody back to help you.'),
  { id: 'iz', n: 'Inside zone', kind: 'run', form: 'ace', hole: 0.8, aim: 3, tag: 'Inside run', note: 'Press the line, then cut to daylight.' }, { id: 'izl', n: 'Zone weak', kind: 'run', form: 'spread', hole: -1.4, aim: -4, tag: 'Inside run', note: 'Away from the tight end.' },
  { id: 'power', n: 'Power', kind: 'run', form: 'heavy', hole: 3.4, aim: 5, pull: ['LG'], tag: 'Inside run', note: 'The left guard pulls and leads.' }, { id: 'oz', n: 'Stretch', kind: 'run', form: 'heavy', hole: 5.6, aim: 11, tag: 'Outside run', note: 'Race for the edge, cut up when it opens.' },
  { id: 'toss', n: 'Counter', kind: 'run', form: 'heavy', hole: -3.6, aim: -6, pull: ['RG', 'TE'], tag: 'Outside run', note: 'Two men pull to the left.' }, { id: 'draw', n: 'Draw', kind: 'run', form: 'spread', hole: 0, aim: 0, fake: true, tag: 'Inside run', note: 'Looks like a pass until it is not.' }, { id: 'sneak', n: 'Quarterback sneak', kind: 'run', form: 'heavy', hole: 0.7, aim: 0.8, qb: true, tag: 'Inside run', note: 'For a yard.' },
  { id: 'fg', n: 'Field goal', kind: 'fg', form: 'kick', tag: 'Kick', note: 'Three points.' }, { id: 'punt', n: 'Punt', kind: 'punt', form: 'punt', tag: 'Kick', note: 'Give it back, far away.' }, { id: 'kneel', n: 'Kneel', kind: 'kneel', form: 'ace', tag: 'Clock', note: 'Run the clock down.' }, { id: 'spike', n: 'Spike', kind: 'spike', form: 'spread', tag: 'Clock', note: 'Stop the clock.' },
];
export type Job = { t: 'rush'; x: number } | { t: 'man'; on: OPos; off?: number } | { t: 'zone'; x: number; z: number; w: number } | { t: 'spy' };
export interface Call { id: string; n: string; at: Partial<Record<DPos, [number, number]>>; j: Record<DPos, Job>; note: string; tag: 'Man' | 'Zone' | 'Blitz' }
const DL = { LE: [3.6, 0.9], DT: [1.0, 0.85], NT: [-1.3, 0.85], RE: [-3.6, 0.9] } as Partial<Record<DPos, [number, number]>>, RUSH = { LE: { t: 'rush', x: 3.4 }, DT: { t: 'rush', x: 1 }, NT: { t: 'rush', x: -1 }, RE: { t: 'rush', x: -3.4 } } as Record<string, Job>;
const m = (on: OPos, off?: number): Job => ({ t: 'man', on, off }), z = (x: number, zz: number, w = 7): Job => ({ t: 'zone', x, z: zz, w });
const C = (id: string, n: string, tag: Call['tag'], at: Call['at'], j: Partial<Record<DPos, Job>>, note: string): Call => ({ id, n, tag, at: { ...DL, ...at }, j: { ...RUSH, ...j } as Call['j'], note });
export const CALLS: Call[] = [
  C('man1', 'Cover 1 man', 'Man', { MLB: [-0.8, 4.6], WLB: [3.4, 4.4], FS: [0, 13.5], SS: [6, 7.5] }, { CB1: m('X', 5), CB2: m('Z', 5), NB: m('SL', 4), SS: m('TE', 5), WLB: m('RB', 4), MLB: z(0, 7, 6), FS: z(0, 19, 14) }, 'A man on every receiver, one safety deep.'),
  C('cov2', 'Cover 2', 'Zone', { MLB: [0, 4.8], WLB: [4.2, 4.6], FS: [-9, 13.5], SS: [9, 13.5] }, { CB1: z(-18, 6, 6), CB2: z(18, 6, 6), NB: z(-9, 9, 6), MLB: z(0, 10, 6), WLB: z(9, 9, 6), FS: z(-12, 19, 11), SS: z(12, 19, 11) }, 'Two deep, five under. Soft down the middle.'),
  C('cov3', 'Cover 3', 'Zone', { MLB: [-1, 4.7], WLB: [3.6, 4.6], FS: [0, 14], SS: [8, 7] }, { CB1: z(-17, 17, 9), CB2: z(17, 17, 9), FS: z(0, 19, 11), SS: z(14, 6, 6), NB: z(-14, 6, 6), MLB: z(-5, 8.5, 6), WLB: z(5, 8.5, 6) }, 'Three deep. Safe against the long ball.'),
  C('cov4', 'Quarters', 'Zone', { MLB: [0, 5], WLB: [4.5, 5], FS: [-6, 12], SS: [6, 12] }, { CB1: z(-19, 18, 8), CB2: z(19, 18, 8), FS: z(-7, 17, 8), SS: z(7, 17, 8), NB: z(-11, 6, 7), MLB: z(0, 8, 7), WLB: z(11, 6, 7) }, 'Four deep. For third and long.'),
  C('blitz', 'Linebacker blitz', 'Blitz', { MLB: [1.6, 2.6], WLB: [-2.4, 2.8], FS: [0, 12.5], SS: [6, 6] }, { CB1: m('X', 4), CB2: m('Z', 4), NB: m('SL', 3), SS: m('TE', 4), MLB: { t: 'rush', x: 0.2 }, WLB: { t: 'rush', x: -2.2 }, FS: z(0, 16, 14) }, 'Six come. Get there or get burned.'),
  C('edge', 'Nickel blitz', 'Blitz', { MLB: [0, 4.6], WLB: [3.6, 4.4], NB: [-6, 2.4], FS: [-5, 10.5], SS: [6, 8] }, { CB1: m('X', 5), CB2: m('Z', 5), NB: { t: 'rush', x: -5.6 }, FS: m('SL', 7), SS: m('TE', 5), WLB: m('RB', 4), MLB: z(0, 9, 8) }, 'The extra back comes off the edge.'),
  C('stack', 'Stack the box', 'Man', { MLB: [-1.8, 3.4], WLB: [1.8, 3.4], SS: [5.2, 3.6], NB: [-5.2, 3.2], FS: [0, 9.5] }, { CB1: m('X', 4), CB2: m('Z', 4), NB: m('SL', 3), SS: m('TE', 3), WLB: m('RB', 3), MLB: { t: 'spy' }, FS: z(0, 13, 14) }, 'Eight near the line to stop the run.'),
];
