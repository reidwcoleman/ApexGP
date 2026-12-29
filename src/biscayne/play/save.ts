import type { Quality } from '../ctx';
import type { HeroId } from '../cars/api';
import type { Choice } from '../gfx/weather';
/** Everything the game remembers, in localStorage 'biscayne.v1' */
export type ViewName = 'near' | 'chase' | 'far' | 'hood' | 'windscreen' | 'cockpit' | 'bumper' | 'film';
/** views from within the cabin: the eye is behind the car's own windscreen, the cabin's fine model is drawn */ export const inCar = (v: ViewName) => v === 'cockpit' || v === 'windscreen';
/** always, when it helps (driving, a route, police, or on the call key), never */ export type When = 'on' | 'dynamic' | 'off';
/** auto = Miami decides (gfx/weather.ts): mostly fine, clouds that build, showers and storms that come and go */ export type Weather = Choice;
export interface Settings {
  quality: Quality; units: 'mph' | 'kmh'; handling: 'grip' | 'drift'; /** 1 full help .. 0 none */ help: number; manual: boolean; damage: boolean; /** people can be killed and bleed: on, less of it, or as it was before */ blood: 'on' | 'less' | 'off'; camera: ViewName; shake: number; mouse: boolean;
  volume: number; music: number; /** 0 off, 1.. station */ radio: number; hour: number; /** the day goes by by itself */ moving: boolean; weather: Weather; hud: boolean;
  /** camera: height behind the car low, medium, high; how fast it comes round and settles, 0..10; seconds/3 it waits after a look aside, 0..10; lens in the driver's seat, degrees up and down; the car's head movement 0..1.5 is `shake` */ /** on foot: speed of the view, up and down changed */ aim: number; aimFlip: boolean; camHeight: 0 | 1 | 2; followH: number; followV: number; followDelay: number; seatFov: number;
  /** what is on the glass */ minimap: When; compass: When; speedo: boolean; streetNames: boolean; turns: boolean; gpsRoute: boolean; money: boolean; stars: boolean; carName: boolean;
}
export interface Saved {
  settings: Settings; car: HeroId; paint: Partial<Record<HeroId, string>>; /** landmarks found */ seen: Record<string, 1>; /** speed cameras: best m/s */ cams: Record<string, number>;
  /** sprints: best time in s and the way it was driven (x, y, z, yaw every quarter second) */ sprints: Record<string, { t: number; car: HeroId; g: number[] }>; photos: Record<string, 1>; /** lifts given, what they brought, how many were perfect */ rides: { n: number; money: number; perfect: number };
  best: { drift: number; chain: number; top: number; misses: number }; metres: number; last?: { x: number; y: number; z: number; yaw: number }; /** how often a drive was begun (the key hints stop coming) */ intro?: number; /** districts one has been to: lit on the map */ zones?: Record<string, 1>; /** the map lies flat */ flat?: 1;
  /** dollars in his pocket (rides.money = what lifts have ever brought) */ money: number; /** cars he has paid for; the truck is always his */ owned: string[]; /** clothes he wears (play/home.ts) */ outfit?: number; /** the lamps at night as he left them: 0 off, 1 or nothing on */ lamps?: number; /** where he lives now: the next game begins there */ base?: 'keys' | 'city';
  /** the first chapter (play/story.ts): begun once, which errand, what is done, over */ story: { begun?: 1; step: number; done: Record<string, 1>; over?: 1; jobs?: number }; /** what stands in the house */ house?: Record<string, 1>;
}
const KEY = 'biscayne.v1';
const fresh = (): Saved => ({ settings: { quality: 'high', units: 'mph', handling: 'grip', help: 1, manual: false, damage: true, blood: 'on', camera: 'chase', shake: 1, mouse: true, volume: .8, music: .35, radio: 0, hour: 17.15, moving: true, weather: 'auto', hud: true, aim: 1, aimFlip: false, camHeight: 1, followH: 7, followV: 7, followDelay: 2, seatFov: 58, minimap: 'on', compass: 'dynamic', speedo: true, streetNames: true, turns: true, gpsRoute: true, money: true, stars: true, carName: true }, car: 'fulgor', paint: {}, seen: {}, cams: {}, sprints: {}, photos: {}, rides: { n: 0, money: 0, perfect: 0 }, best: { drift: 0, chain: 0, top: 0, misses: 0 }, metres: 0, money: 0, owned: [], story: { step: 0, done: {} } });
/** what "restore" in the settings goes back to */ export const defaults = (): Settings => fresh().settings;
function read(): Saved { const f = fresh(); try { const o = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (o && typeof o === 'object') return { ...f, ...o, settings: { ...f.settings, ...o.settings }, best: { ...f.best, ...o.best }, rides: { ...f.rides, ...o.rides }, /* (saves from before the house in the Keys: what he had earned is in his pocket) */ money: o.money ?? o.rides?.money ?? 0, owned: o.owned ?? [], story: { ...f.story, ...o.story } }; } catch { /* unreadable: start again */ } return f; }
export const saved: Saved = read();
let t: any = 0; const write = () => { t = 0; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* full or forbidden: the game goes on */ } };
/** call after any change; writes at most once a second */
export const keep = () => { if (!t) t = setTimeout(write, 800); };
if (typeof addEventListener === 'function') addEventListener('pagehide', write);
/** money in and out; false = he cannot pay that */
export const earn = (n: number) => { saved.money = Math.max(0, Math.round(saved.money + n)); keep(); }, pay = (n: number): boolean => { if (saved.money < n) return false; earn(-n); return true; };
/** what the dealer asks. The first chapter brings $3,500 in some twenty minutes, a good lift $400 to $900 in three (play/rides.ts), a sprint won $600 to $1,500: the first car after half an hour or a little more, all three after some hours */
export const PRICE: Partial<Record<string, number>> = { brisa: 7500, marea: 24000, fulgor: 52000 };
export const owns = (id: string) => !PRICE[id] || saved.owned.includes(id);
/** the lot in Key Largo (docs/biscayne/KEYS.md): where the drive ends */ export const LOT = { x: -2920, y: 1.3, z: 5778, yaw: .62 };
/** does the game begin in the Keys? Addresses for tests (?drive=1, ?place=, ?at=, ?only=) begin where they always did, unless they say ?start=keys */
export const inKeys = (q: URLSearchParams) => q.get('start') === 'keys' || q.get('start') !== 'city' && !q.has('drive') && !q.has('place') && !q.has('at') && !q.has('only') && !q.has('cam') && q.get('auto') !== '1' && (!saved.story.begun || saved.base !== 'city');
