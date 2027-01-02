import * as THREE from 'three';
import type { ArenaView, LightSlot } from './arena.ts';
import { FRONT, lightFor, mapFor, MAPS, TIME_IDS, TIMES, type MapId, type MapLook, type SkyPlan, type TimeLook, type WeatherId } from './looks.ts';
import { fetchSky, mixSky, skyHere } from './skies.ts';
import type { Stage } from './stage.ts';
import { FAR_DIR } from './surround.ts';

/**
 * The light moving through a match: the sun on its way across the sky, dusk coming down and the floodlights coming
 * up, a front of weather rolling over (a SkyPlan, looks.ts).
 *
 * Everything that makes an arena's light is a number in a uniform. Each light the plan passes through is set once,
 * the ordinary way, and its numbers read back; from then on the match's light is so much of one and so much of
 * another, written straight into those uniforms. No program changes and nothing is built, so it costs next to
 * nothing a frame. The sun is the exception: it has a place as well as a colour. Between two lights with the same
 * sun it travels; between the sun and the floodlights one goes down and out before the other comes up.
 */

type V3a = [number, number, number];
interface Shot { look: TimeLook; rest: Float32Array; sun: Float32Array; dir: V3a; sunAt: V3a; far: V3a }

const size = (s: LightSlot): number => ('get' in s ? 1 : typeof s.value === 'number' ? 1 : (s.value as THREE.Color).isColor ? 3 : (s.value as THREE.Vector4).isVector4 ? 4 : 3);
function read(slots: LightSlot[], out: Float32Array): void {
  let i = 0;
  for (const s of slots) {
    if ('get' in s) out[i++] = s.get();
    else if (typeof s.value === 'number') out[i++] = s.value;
    else {
      (s.value as THREE.Vector3).toArray(out as unknown as number[], i);
      i += size(s);
    }
  }
}
function write(slots: LightSlot[], a: Float32Array): void {
  let i = 0;
  for (const s of slots) {
    if ('get' in s) s.set(a[i++]);
    else if (typeof s.value === 'number') s.value = a[i++];
    else {
      (s.value as THREE.Vector3).fromArray(a as unknown as number[], i);
      i += size(s);
    }
  }
}
const ss = THREE.MathUtils.smoothstep;
const mixV = (a: V3a, b: V3a, k: number): V3a => {
  const v: V3a = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** the same way round, `k` as high (never under `least`) */
const sunk = (a: V3a, k: number, least: number): V3a => {
  const y = Math.max(least, a[1] * k), h = Math.hypot(a[0], a[2]) || 1, r = Math.sqrt(1 - y * y) / h;
  return [a[0] * r, y, a[2] * r];
};

export class Daylight {
  on = false;
  /** how far through the plan it is (0…1), and how far over the front has come */
  p = 0;
  front = 0;
  plan: SkyPlan | null = null;
  private rest: LightSlot[] = [];
  private sun: LightSlot[] = [];
  private shots: Shot[] = [];
  private cross = false;
  private a = new Float32Array(0);
  private b = new Float32Array(0);
  private at = new THREE.Vector3();

  constructor(private stage: Stage, private arena: ArenaView, private extra: LightSlot[]) {}

  /** the lights a plan passes through: [t0 w0, t1 w0, t0 w1, t1 w1] */
  private static looks(id: MapId, plan: SkyPlan): { map: MapLook; looks: TimeLook[] } {
    const m = MAPS[id];
    const of = (t: SkyPlan['t0'], w: WeatherId) => lightFor(TIMES[t], m, w);
    return { map: mapFor(m, plan.w0), looks: [of(plan.t0, plan.w0), of(plan.t1, plan.w0), of(plan.t0, plan.w1), of(plan.t1, plan.w1)] };
  }
  /** are the photographs it needs here? (asks for them if they aren't) */
  static ready(id: MapId, plan: SkyPlan): boolean {
    let ok = true;
    for (const l of Daylight.looks(id, plan).looks) {
      if (skyHere(l)) continue;
      ok = false;
      void fetchSky(l.sky!.id);
    }
    return ok;
  }

  /** read the plan's lights (`dress` sets one the ordinary way, the game's own numbers too) and start at p */
  begin(id: MapId, plan: SkyPlan, p: number, dress: (t: TimeLook, m: MapLook) => void): void {
    const { map, looks } = Daylight.looks(id, plan);
    const s = this.stage.light(), a = this.arena.light;
    this.rest = [...s.rest, ...a.rest, ...this.extra];
    this.sun = [...s.sun, ...a.sun];
    const n = this.rest.reduce((q, x) => q + size(x), 0), k = this.sun.reduce((q, x) => q + size(x), 0);
    this.a = new Float32Array(n);
    this.b = new Float32Array(k);
    const made = new Map<string, Shot>();
    const key = (t: TimeLook) => t.id + (t.wx ?? '');
    // (the one it starts in last, so what's only on or off is as it is there)
    for (const look of [...looks].reverse()) {
      if (made.has(key(look))) continue;
      dress(look, map);
      const shot: Shot = { look, rest: new Float32Array(n), sun: new Float32Array(k), dir: [...look.keyDir], sunAt: [...(look.sunAt ?? look.keyDir)], far: FAR_DIR.value.toArray() as V3a };
      read(this.rest, shot.rest);
      read(this.sun, shot.sun);
      made.set(key(look), shot);
    }
    this.shots = looks.map((l) => made.get(key(l))!);
    if (this.shots[0].look !== looks[0]) dress(looks[0], map);
    this.cross = (plan.t0 === 'night') !== (plan.t1 === 'night');
    this.plan = plan;
    this.on = true;
    this.set(p);
  }

  stop(): void {
    this.on = false;
    this.plan = null;
    this.stage.rolling = false;
  }

  /** the light at p (0 the first kickoff … 1 the last second) */
  set(p: number): void {
    const plan = this.plan;
    if (!this.on || !plan) return;
    this.p = p;
    const g = plan.t0 === plan.t1 ? 0 : p;
    const f = (this.front = plan.w0 === plan.w1 ? 0 : ss(p, plan.at, plan.at + FRONT));
    const S = this.shots;
    const w = [(1 - g) * (1 - f), g * (1 - f), (1 - g) * f, g * f];
    // the sun's own: gone before the floodlights are up, or the other way about
    const k0 = this.cross ? 1 - ss(g, 0, 0.62) : 1 - g, k1 = this.cross ? ss(g, 0.38, 1) : g;
    const ws = [k0 * (1 - f), k1 * (1 - f), k0 * f, k1 * f];
    this.a.fill(0);
    this.b.fill(0);
    for (let i = 0; i < 4; i++) {
      if (w[i] > 0) for (let n = 0, r = S[i].rest; n < r.length; n++) this.a[n] += r[n] * w[i];
      if (ws[i] > 0) for (let n = 0, r = S[i].sun; n < r.length; n++) this.b[n] += r[n] * ws[i];
    }
    write(this.rest, this.a);
    write(this.sun, this.b);
    // where the light comes from, and where the sun's seen
    const A = S[0], B = S[1];
    let dir: V3a, far: V3a, sun: V3a;
    if (this.cross) {
      const set = plan.t1 === 'night';
      // (down behind the stands by half way, or up from behind them)
      const el = set ? 1 - ss(g, 0, 0.55) * 1.35 : 1 - (1 - ss(g, 0.45, 1)) * 1.35;
      const first = g < 0.5;
      const q = first ? A : B;
      const day = (first && set) || (!first && !set);
      dir = day ? sunk(q.dir, el, 0.1) : q.dir;
      far = day ? sunk(q.far, el, 0.1) : q.far;
      sun = set ? mixV(sunk(A.sunAt, el, -0.05), B.sunAt, ss(g, 0.72, 1)) : mixV(A.sunAt, sunk(B.sunAt, el, -0.05), ss(g, 0, 0.28));
    } else {
      dir = mixV(A.dir, B.dir, g);
      far = mixV(A.far, B.far, g);
      sun = mixV(A.sunAt, B.sunAt, g);
    }
    this.at.set(...sun);
    FAR_DIR.value.set(...far);
    // the sky: each time's photograph gives way to the next's over the middle of the match
    const s = ss(g, 0.28, 0.72);
    const wp = [(1 - s) * (1 - f), s * (1 - f), (1 - s) * f, s * f];
    mixSky(S.map((q, i) => ({ look: q.look, w: wp[i] })), this.at);
    // (Chromebook mode's kept sky: drawn a little before it's first seen)
    const drawn = (i: number) => !S[i].look.sky;
    this.stage.rolling = drawn(0) !== drawn(1) && (drawn(1) ? g > 0.18 : g < 0.8) || drawn(0) && plan.t0 !== plan.t1 || drawn(0) && f > 0 && f < 1;
    const look = this.look(w);
    const i0 = TIME_IDS.indexOf(plan.t0) + 1;
    this.stage.relight(look, dir, this.at, S.map((q, i) => [q.look, w[i]] as [TimeLook, number]), i0 + g);
    // (how dark the shadows the trees and the stands throw on the ground: none under cloud or after dark)
    const sh = (i: number) => (S[i].look.day > 0.25 && S[i].look.disc > 0 ? 1 : 0);
    this.arena.relight(dir, Math.min(1, sh(0) * ws[0] + sh(1) * ws[1] + sh(2) * ws[2] + sh(3) * ws[3]), look);
  }

  /** the light as a TimeLook, for what asks the stage how things look */
  private look(w: number[]): TimeLook {
    const S = this.shots;
    const top = S[w.indexOf(Math.max(...w))].look;
    const out = { ...top } as unknown as Record<string, unknown>;
    for (const [k, v] of Object.entries(top)) {
      if (typeof v === 'number') out[k] = S.reduce((q, s, i) => q + (s.look as unknown as Record<string, number>)[k] * w[i], 0);
      else if (Array.isArray(v) && k !== 'keyDir' && k !== 'sunAt') out[k] = v.map((_, n) => S.reduce((q, s, i) => q + (s.look as unknown as Record<string, number[]>)[k][n] * w[i], 0));
    }
    out.floods = S.reduce((q, s, i) => q + (s.look.floods ? w[i] : 0), 0) > 0.5;
    return out as unknown as TimeLook;
  }
}
