// The arena's sizes against the real game's published ones (RLBot's "useful game values"): node --experimental-transform-types tools/boost/measures.mjs
// Every arena is this one pitch in other dress: what an arena may change is checked last.
import { readFileSync } from 'node:fs';
const A = await import('../../src/boost/sim/arena.ts'), { SHAPE } = await import('../../src/boost/sim/shape.ts');
let bad = 0;
const is = (what, got, want, tol = 0.5) => { const ok = Math.abs(got - want) <= tol; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'BAD '} ${what.padEnd(34)} ${(+got.toFixed(2) + '').padStart(8)}   published ${want}`); };
/** the free distance falls to nothing here: a surface */
const hit = (f, a, b) => { for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } return a; };
is('side wall x (surface found)', hit((x) => A.sdf(x, 700, 1000), 0, 6000), 4096);
is('back wall y (surface found)', hit((y) => A.sdf(1900, y, 1000), 0, 7000), 5120);
is('ceiling z (surface found)', hit((z) => A.sdf(0, 0, z), 500, 4000), 2048);
// (out through the middle of a corner's panel)
is('corner planes meet the axes at', hit((t) => A.sdf(t * 3584 / 8064, t * 4480 / 8064, 1000), 4000, 12000), 8064);
is('side wall length', 2 * (SHAPE.CORNER - SHAPE.X), 7936); is('back wall length', 2 * (SHAPE.CORNER - SHAPE.Y), 5888);
is('corner wall length', (SHAPE.X + SHAPE.Y - SHAPE.CORNER) * Math.SQRT2, 1629.174, 0.05);
is('goal height', SHAPE.GOAL_H, 642.775, 3); is('goal centre to post', SHAPE.GOAL_W, 892.755, 3.5); is('goal depth', SHAPE.GOAL_Y1 - SHAPE.Y, 880);
is('side ramp radius', SHAPE.R_SIDE, 256);
const pads = A.PADS, real = [[0, -4240], [-1792, -4184], [1792, -4184], [-3072, -4096], [3072, -4096], [-940, -3308], [940, -3308], [0, -2816], [-3584, -2484], [3584, -2484], [-1788, -2300], [1788, -2300], [-2048, -1036], [0, -1024], [2048, -1036], [-3584, 0], [-1024, 0], [1024, 0], [3584, 0]];
const all = [...real, ...real.filter((p) => p[1]).map(([x, y]) => [x, -y])];
is('boost pads', pads.length, 34, 0); is('big ones', pads.filter((p) => p.big).length, 6, 0);
is('furthest any pad is from its place', Math.max(...all.map(([x, y]) => Math.min(...pads.map((p) => Math.hypot(p.x - x, p.y - y))))), 0, 4);
// (nothing in the physics asks which arena it is)
import { readdirSync } from 'node:fs';
const who = readdirSync('src/boost/sim').filter((f) => f.endsWith('.ts') && /MapId|render\/looks/.test(readFileSync('src/boost/sim/' + f, 'utf8')));
console.log(who.length ? `BAD  the physics knows of arenas: ${who}` : 'ok   the physics is the same in every arena');
console.log(bad || who.length ? 'FAIL' : 'ALL AS PUBLISHED'); process.exit(bad || who.length ? 1 : 0);
