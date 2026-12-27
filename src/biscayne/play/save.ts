import type { Quality } from '../ctx';
import type { HeroId } from '../cars/api';
import type { Choice } from '../gfx/weather';
/** Everything the game remembers, in localStorage 'biscayne.v1' */
export type ViewName = 'chase' | 'far' | 'hood' | 'bumper' | 'cockpit' | 'film';
/** auto = Miami decides (gfx/weather.ts): mostly fine, clouds that build, showers and storms that come and go */ export type Weather = Choice;
export interface Settings {
  quality: Quality; units: 'mph' | 'kmh'; handling: 'grip' | 'drift'; /** 1 full help .. 0 none */ help: number; manual: boolean; damage: boolean; /** people can be killed and bleed: on, less of it, or as it was before */ blood: 'on' | 'less' | 'off'; camera: ViewName; shake: number; mouse: boolean;
  volume: number; music: number; /** 0 off, 1.. station */ radio: number; hour: number; /** the day goes by by itself */ moving: boolean; weather: Weather; hud: boolean;
}
export interface Saved {
  settings: Settings; car: HeroId; paint: Partial<Record<HeroId, string>>; /** landmarks found */ seen: Record<string, 1>; /** speed cameras: best m/s */ cams: Record<string, number>;
  /** sprints: best time in s and the way it was driven (x, y, z, yaw every quarter second) */ sprints: Record<string, { t: number; car: HeroId; g: number[] }>; photos: Record<string, 1>; /** lifts given, what they brought, how many were perfect */ rides: { n: number; money: number; perfect: number };
  best: { drift: number; chain: number; top: number; misses: number }; metres: number; last?: { x: number; y: number; z: number; yaw: number }; /** how often a drive was begun (the key hints stop coming) */ intro?: number;
}
const KEY = 'biscayne.v1';
const fresh = (): Saved => ({ settings: { quality: 'high', units: 'mph', handling: 'grip', help: 1, manual: false, damage: true, blood: 'on', camera: 'chase', shake: 1, mouse: true, volume: .8, music: .35, radio: 0, hour: 17.15, moving: true, weather: 'auto', hud: true }, car: 'fulgor', paint: {}, seen: {}, cams: {}, sprints: {}, photos: {}, rides: { n: 0, money: 0, perfect: 0 }, best: { drift: 0, chain: 0, top: 0, misses: 0 }, metres: 0 });
function read(): Saved { const f = fresh(); try { const o = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (o && typeof o === 'object') return { ...f, ...o, settings: { ...f.settings, ...o.settings }, best: { ...f.best, ...o.best }, rides: { ...f.rides, ...o.rides } }; } catch { /* unreadable: start again */ } return f; }
export const saved: Saved = read();
let t: any = 0; const write = () => { t = 0; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* full or forbidden: the game goes on */ } };
/** call after any change; writes at most once a second */
export const keep = () => { if (!t) t = setTimeout(write, 800); };
if (typeof addEventListener === 'function') addEventListener('pagehide', write);
