// Topside: the tower. A course is a column of one-way platforms (jump up through them, land on top), in
// sections ("stages") that each end in a summit: a full-width floor that also works as a checkpoint,
// since you can't fall through it. Everything that moves (sliding platforms, blinking blocks, lasers,
// wind) is a pure function of race time, so every player sees the same tower without syncing it.
// Coordinates: x right, y DOWN (the ground is y = 0, the top is far negative), 1 m = 20 px.

export type Kind = 'solid' | 'move' | 'crumble' | 'bounce' | 'ice' | 'belt' | 'blink' | 'cloud';

export interface Plat {
  id: number;
  x: number; // left edge at rest
  y: number; // top surface
  w: number;
  kind: Kind;
  sec: number;
  /** moving: amplitude (px), period (s), phase */
  ax?: number; per?: number; ph?: number;
  /** conveyor speed, px/s (+ = right) */
  belt?: number;
  /** blinking: seconds on, seconds off */
  on?: number; off?: number;
  /** on the guaranteed route (bots follow these) */
  path?: boolean;
  /** a summit floor (full width) */
  floor?: boolean;
}

export interface Laser { x: number; y: number; w: number; on: number; off: number; ph: number; sec: number }
export interface Section { name: string; theme: number; y0: number; y1: number }
export interface Course {
  seed: number;
  W: number;
  plats: Plat[];
  lasers: Laser[];
  sections: Section[];
  /** route platforms, bottom to top */
  path: Plat[];
  /** y of the top floor (the finish) */
  topY: number;
  /** where the finish flag stands */
  flagX: number;
}

export const W = 960;
export const PX_PER_M = 20;
export const LENGTHS = { short: 3, long: 6, marathon: 12 } as const;
export type Length = keyof typeof LENGTHS;

export interface Theme {
  name: string;
  /** sky top / sky bottom */
  sky: [string, string];
  /** platform base / top lip / dark edge */
  plat: [string, string, string];
  weights: Partial<Record<Kind, number>>;
  lasers?: number;
  wind?: number;
}

export const THEMES: Theme[] = [
  { name: 'Base Camp', sky: ['#5fb3f0', '#c7ecff'], plat: ['#9a6a3c', '#6fcf4a', '#5a3b1e'], weights: { solid: 8, move: 1, crumble: 1 } },
  { name: 'Scaffold', sky: ['#f0a35f', '#ffe2b8'], plat: ['#e8a628', '#ffd25e', '#7a4f0b'], weights: { solid: 5, crumble: 3, belt: 3, move: 2 } },
  { name: 'Cloudline', sky: ['#5aa8f0', '#ffe8f6'], plat: ['#eef4ff', '#ffffff', '#7f9cc9'], weights: { cloud: 5, bounce: 2, move: 3, crumble: 1 } },
  { name: 'Frostbite', sky: ['#3f7fbf', '#d8f3ff'], plat: ['#9fe3ff', '#f2fdff', '#3f88b0'], weights: { ice: 6, move: 2, crumble: 2, solid: 1 } },
  { name: 'Neon Heights', sky: ['#1a0b3d', '#5a1a7a'], plat: ['#221640', '#ff3df2', '#0a0618'], weights: { solid: 4, blink: 4, move: 2, belt: 1 }, lasers: 0.4 },
  { name: 'Stormcap', sky: ['#202838', '#56607a'], plat: ['#4a4f5c', '#ffd23f', '#1e2129'], weights: { solid: 4, crumble: 3, move: 2, blink: 2, ice: 1 }, lasers: 0.2, wind: 520 },
];

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** platforms you can stand on as long as you like (lasers only go above these) */
const calm = (k: Kind) => k === 'solid' || k === 'ice' || k === 'belt' || k === 'cloud';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function pick(r: () => number, weights: Partial<Record<Kind, number>>): Kind {
  const e = Object.entries(weights) as [Kind, number][];
  let s = e.reduce((a, [, w]) => a + w, 0) * r();
  for (const [k, w] of e) if ((s -= w) <= 0) return k;
  return e[0][0];
}

export function makeCourse(seed: number, length: Length = 'long'): Course {
  const r = rng(seed);
  const n: number = LENGTHS[length];
  const plats: Plat[] = [];
  const lasers: Laser[] = [];
  const sections: Section[] = [];
  const path: Plat[] = [];
  let id = 0;
  const add = (p: Omit<Plat, 'id'>) => { const q = { ...p, id: id++ } as Plat; plats.push(q); return q; };

  // the ground
  const ground = add({ x: 0, y: 0, w: W, kind: 'solid', sec: 0, floor: true, path: true });
  path.push(ground);
  let y = 0;
  let prev = { cx: W / 2, w: 220 };
  let afterBounce = false;

  for (let s = 0; s < n; s++) {
    const theme = s % THEMES.length;
    const T = THEMES[theme];
    // difficulty climbs through the tower; a marathon's second lap is harder again
    const diff = clamp(n === 1 ? 0.3 : s / Math.max(1, n - 1) * (n > 6 ? 1 : 0.9) + (s >= THEMES.length ? 0.1 : 0), 0, 1);
    const y0 = y;
    const rows = Math.round(lerp(12, 17, diff) + r() * 2);
    for (let row = 0; row < rows; row++) {
      let dy = lerp(86, 112, diff) + r() * 12;
      if (afterBounce) dy = 230 + r() * 60;
      y -= dy;
      let kind: Kind = row < 2 && s === 0 ? 'solid' : pick(r, T.weights);
      // no bounce pad straight after another, nor as the last row before a summit
      if (kind === 'bounce' && (afterBounce || row >= rows - 2)) kind = theme === 2 ? 'cloud' : 'solid';
      afterBounce = kind === 'bounce';
      let w = lerp(190, 96, diff) * (0.8 + r() * 0.45);
      if (kind === 'bounce') w = 86;
      if (kind === 'move') w *= 0.85;
      // the next route platform: a short hop left or right from the last one (an overlap when it's easy)
      const gapMax = lerp(20, 88, diff);
      // straight off a crumbling platform there's no time to walk: the next one is close
      const lastKind = path[path.length - 1].kind;
      const gap = lastKind === 'crumble' ? -Math.min(w, prev.w) * (0.15 + 0.3 * r()) : lerp(-Math.min(w, prev.w) * 0.45, gapMax, r());
      let dir = r() < 0.5 ? -1 : 1;
      let cx = prev.cx + dir * ((w + prev.w) / 2 + gap);
      if (cx - w / 2 < 24 || cx + w / 2 > W - 24) { dir = -dir; cx = prev.cx + dir * ((w + prev.w) / 2 + gap); }
      cx = clamp(cx, w / 2 + 24, W - w / 2 - 24);
      const p: Omit<Plat, 'id'> = { x: cx - w / 2, y, w, kind, sec: s, path: true };
      if (kind === 'move') { p.ax = lerp(40, 80, diff) * (0.7 + r() * 0.3); p.per = lerp(4.2, 2.8, diff) + r(); p.ph = r() * Math.PI * 2; }
      if (kind === 'belt') p.belt = (r() < 0.5 ? -1 : 1) * lerp(70, 140, diff);
      if (kind === 'blink') {
        p.on = lerp(2.4, 1.6, diff); p.off = lerp(0.9, 1.3, diff);
        // blinking platforms in a row blink as a wave, so there's always a way up
        const last = path[path.length - 1];
        p.ph = last.kind === 'blink' ? last.ph! - 0.55 : r() * 3;
      }
      path.push(add(p));
      prev = { cx, w };

      // other platforms on the same row: side routes, resting spots and traps
      if (r() < lerp(0.65, 0.4, diff)) {
        const w2 = lerp(150, 80, diff) * (0.8 + r() * 0.4);
        const side = cx > W / 2 ? -1 : 1;
        const cx2 = clamp(cx + side * (240 + r() * 260), w2 / 2 + 24, W - w2 / 2 - 24);
        if (Math.abs(cx2 - cx) > (w + w2) / 2 + 60) {
          let k2 = pick(r, T.weights);
          if (k2 === 'bounce') k2 = 'crumble';
          const q: Omit<Plat, 'id'> = { x: cx2 - w2 / 2, y: y + (r() - 0.5) * 30, w: w2, kind: k2, sec: s };
          if (k2 === 'move') { q.ax = 60; q.per = 3.5 + r(); q.ph = r() * 6; }
          if (k2 === 'belt') q.belt = (r() < 0.5 ? -1 : 1) * 100;
          if (k2 === 'blink') { q.on = 2; q.off = 1.2; q.ph = r() * 3; }
          add(q);
        }
      }
      // lasers across part of the gap above this row, switching on and off
      if (T.lasers && row > 1 && row < rows - 1 && !afterBounce && calm(kind) && calm(path[path.length - 2].kind) && r() < T.lasers) {
        const lw = 160 + r() * 260;
        const lx = clamp(cx - lw / 2 + (r() - 0.5) * 200, 24, W - 24 - lw);
        lasers.push({ x: lx, y: y - 55 - r() * 12, w: lw, on: lerp(1.3, 1.8, diff), off: lerp(1.8, 1.4, diff), ph: r() * 4, sec: s });
      }
    }
    // the summit
    y -= afterBounce ? 240 : 112;
    afterBounce = false;
    const floor = add({ x: 0, y, w: W, kind: 'solid', sec: s, floor: true, path: true });
    path.push(floor);
    sections.push({ name: T.name, theme, y0, y1: y });
    prev = { cx: clamp(prev.cx, 200, W - 200), w: 300 };
  }
  return { seed, W, plats, lasers, sections, path, topY: y, flagX: W / 2 };
}

// ---- what the tower looks like at time t ---------------------------------------------------------

export function platX(p: Plat, t: number): number {
  return p.ax ? p.x + p.ax * Math.sin((t / p.per!) * Math.PI * 2 + p.ph!) : p.x;
}
export function platVx(p: Plat, t: number): number {
  return p.ax ? p.ax * Math.cos((t / p.per!) * Math.PI * 2 + p.ph!) * ((Math.PI * 2) / p.per!) : 0;
}
/** 1 = solid, 0 = gone; blinking platforms fade in their last half second */
export function blinkState(p: Plat, t: number): { solid: boolean; warn: number } {
  if (p.kind !== 'blink') return { solid: true, warn: 0 };
  const cyc = p.on! + p.off!;
  const u = (((t + p.ph!) % cyc) + cyc) % cyc;
  if (u < p.on!) return { solid: true, warn: Math.max(0, 1 - (p.on! - u) / 0.6) };
  return { solid: false, warn: 0 };
}
export function laserOn(l: Laser, t: number): { on: boolean; warn: number } {
  const cyc = l.on + l.off;
  const u = (((t + l.ph) % cyc) + cyc) % cyc;
  if (u < l.on) return { on: true, warn: 0 };
  return { on: false, warn: Math.max(0, 1 - (cyc - u) / 0.5) };
}
/** sideways push (px/s²) of the storm's gusts at height y */
export function windAt(c: Course, y: number, t: number): number {
  for (const s of c.sections) {
    if (y <= s.y0 && y > s.y1) {
      const f = THEMES[s.theme].wind;
      if (!f) return 0;
      const g = Math.sin(t * 0.9 + s.y0 * 0.001) * 0.7 + Math.sin(t * 2.3) * 0.3;
      return f * g;
    }
  }
  return 0;
}
export function sectionAt(c: Course, y: number): number {
  for (let i = 0; i < c.sections.length; i++) if (y > c.sections[i].y1 - 1) return i;
  return c.sections.length - 1;
}
export const metres = (y: number) => Math.max(0, Math.round(-y / PX_PER_M));
