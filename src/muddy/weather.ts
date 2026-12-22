// Muddy Sunday: the sky does what it likes. A game has a few fronts (what blows in, and when); each one builds and
// passes over half a minute or so, and the light goes as the afternoon does. No DOM: the match runs it too.
import type { Sky } from './match.ts';
export interface Front { /** how far through the game, 0–1 */ at: number; to: Sky; wind: number }
export type Clock = 'day' | 'dusk' | 'night';
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** the same numbers every time for the same seed, so the forecast is the game's real weather */
export const seeded = (n: number) => { let s = (Math.imul(n + 11, 2654435761) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
/** `late`: 0 early autumn … 1 the last weeks, when rain turns to snow */
export function fronts(r: () => number, late: number, first?: Sky): Front[] {
  const wild = (): Sky => { const q = r(); return q < 0.62 ? (r() < late ? 'snow' : 'rain') : q < 0.82 ? 'fog' : r() < late ? 'snow' : 'rain'; }, wind = () => Math.round((r() * 2 - 1) * (r() < 0.35 ? 14 : 7));
  const out: Front[] = [{ at: 0, to: first ?? (r() < 0.55 ? 'clear' : wild()), wind: wind() }]; let at = 0.12 + r() * 0.2;
  while (at < 0.9 && out.length < 5) { const was = out[out.length - 1].to; out.push({ at, to: was === 'clear' ? wild() : r() < 0.7 ? 'clear' : wild(), wind: wind() }); at += 0.17 + r() * 0.24; }
  return out.filter((f, i) => !i || f.to !== out[i - 1].to || Math.abs(f.wind - out[i - 1].wind) > 5);
}
export const NAMES: Record<Sky, string> = { clear: 'Clear', rain: 'Rain', snow: 'Snow', fog: 'Fog' };
const COMES: Record<Sky, string[]> = { clear: ['The sky is clearing', 'It is easing off'], rain: ['Here comes the rain', 'Dark clouds over the mill'], snow: ['It is starting to snow', 'Snow blowing in off the hills'], fog: ['Fog is rolling in off the river'] };
export class Weather {
  rain = 0; snow = 0; fog = 0; wind = 0; /** snow lying on the ground, water in it */ cover = 0; damp = 0; i = 0; list: Front[];
  constructor(list: Front[]) { this.list = list; const f = list[0]; this.rain = f.to === 'rain' ? 0.8 : 0; this.snow = f.to === 'snow' ? 0.8 : 0; this.fog = f.to === 'fog' ? 0.85 : 0; this.wind = f.wind; this.cover = this.snow ? 1 : 0; this.damp = this.rain ? 0.8 : 0; }
  get now(): Sky { return this.list[this.i].to; }
  /** what it feels like, for choosing the colours of the sky */
  get look(): Sky { return this.snow > 0.3 ? 'snow' : this.rain > 0.3 ? 'rain' : this.fog > 0.35 ? 'fog' : 'clear'; }
  /** how slippery everything is, 0–1 */
  get wet() { return clamp(this.rain + this.snow * 0.55); }
  /** `far` is how much of the game has gone. Says something when the weather turns */
  step(dt: number, far: number): string | null {
    let said: string | null = null; const n = this.list[this.i + 1];
    if (n && far >= n.at) { const was = this.now; this.i++; if (n.to !== was) { const c = COMES[n.to]; said = n.to === 'rain' && Math.abs(n.wind) >= 8 ? 'A storm is rolling in' : c[(this.i + this.list.length) % c.length]; } else said = Math.abs(n.wind) > 7 ? 'The wind is getting up' : 'The wind has dropped'; }
    const f = this.list[this.i], go = (v: number, t: number, s: number) => (v < t ? Math.min(t, v + dt / s) : Math.max(t, v - dt / s));
    this.rain = go(this.rain, f.to === 'rain' ? 1 : 0, 16); this.snow = go(this.snow, f.to === 'snow' ? 1 : 0, 16); this.fog = go(this.fog, f.to === 'fog' ? 1 : 0, 18); this.wind += (f.wind - this.wind) * Math.min(1, dt / 9);
    this.cover = go(this.cover, this.snow > 0.3 ? 1 : 0, this.snow > 0.3 ? 38 : this.rain > 0.3 ? 34 : 110); this.damp = go(this.damp, this.rain > 0.25 ? 1 : 0, this.rain > 0.25 ? 20 : 80); return said;
  }
}
/** 0 afternoon, 1 sunset, 2 night: the light at a point in the game */
export const light = (start: Clock, far: number) => (start === 'day' ? far * 1.5 : start === 'dusk' ? 0.8 + far * 1.2 : 2);
