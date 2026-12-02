// Far Afield: distances, scoring, seeded randomness and the pool picker.

export interface Spot {
  id: number | string; // a Commons page id, or a Panoramax picture id (a UUID)
  lat: number;
  lng: number;
  url: string; // 3840 px equirectangular JPEG on upload.wikimedia.org (CORS open)
  page: string; // the Commons file page (credit link)
  artist: string;
  license: string;
  country: string;
  region: RegionId;
  place?: string; // the Commons "Panoramics in <place>" category, when there is one
  cc: string; // the country's name in the outline data (countries.ts)
  w?: 1; // has a walk file (walk/<id>.json)
}

/** Where a photo is from: Wikimedia Commons (Mapillary imports) or Panoramax. */
export const isPanoramax = (url: string) => url.includes('/images/') && !url.includes('wikimedia.org');
/** A smaller copy of a photo, for thumbnails: Commons makes any width; Panoramax has a 500 px thumb. */
export function thumbOf(url: string, w: 330 | 500) {
  return isPanoramax(url) ? url.replace('/images/', '/derivates/').replace(/\.jpg$/, '/thumb.jpg') : url.replace('/3840px-', `/${w}px-`);
}

export type RegionId = 'europe' | 'asia' | 'americas' | 'africa' | 'oceania';
export type ModeId = 'world' | RegionId | 'daily' | 'duel' | 'streak';

export const REGIONS: Record<RegionId, { name: string; blurb: string; scaleKm: number; box: [number, number, number, number] }> = {
  europe: { name: 'Europe', blurb: 'Cobbles, roundabouts and church spires', scaleKm: 420, box: [35, -11, 66, 40] },
  asia: { name: 'Asia', blurb: 'Megacities, rice terraces and steppe', scaleKm: 1000, box: [-9, 60, 52, 145] },
  americas: { name: 'The Americas', blurb: 'From the prairies to Patagonia', scaleKm: 1100, box: [-54, -124, 58, -36] },
  africa: { name: 'Africa', blurb: 'Red earth, bright markets, long roads', scaleKm: 750, box: [-34, -17, 36, 51] },
  oceania: { name: 'Oceania', blurb: 'Outback, islands and the far south', scaleKm: 650, box: [-46, 112, -6, 178] },
};
export const WORLD_SCALE_KM = 1490;

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371.0088, r = Math.PI / 180;
  const dLat = (bLat - aLat) * r, dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 5000 for a pin within ~50 m, then an exponential fall-off sized to the play area. */
export function scoreFor(km: number, scaleKm: number): number {
  if (km < 0.05) return 5000;
  return Math.round(5000 * Math.exp(-km / scaleKm));
}

export function fmtKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

export function fmtCoord(lat: number, lng: number): string {
  const a = Math.abs(lat).toFixed(3) + '° ' + (lat >= 0 ? 'N' : 'S');
  const b = Math.abs(lng).toFixed(3) + '° ' + (lng >= 0 ? 'E' : 'W');
  return `${a}, ${b}`;
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
export function hashStr(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Five spots for a game: distinct countries where the pool allows, spread apart, and (outside the
 * daily) not ones this player saw in their last few games.
 */
export function pickRounds(pool: Spot[], n: number, rand: () => number, avoid: Set<number | string>): Spot[] {
  const fresh = pool.filter((s) => !avoid.has(s.id));
  const src = fresh.length >= n * 4 ? fresh : pool;
  const order = src.map((s) => [rand(), s] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const out: Spot[] = [];
  const used = new Set<string>();
  for (const minKm of [400, 120, 0]) {
    for (const s of order) {
      if (out.length >= n) break;
      if (out.includes(s)) continue;
      if (minKm > 0 && used.has(s.country)) continue;
      if (out.some((o) => distanceKm(o.lat, o.lng, s.lat, s.lng) < minKm)) continue;
      out.push(s); used.add(s.country);
    }
  }
  return out.slice(0, n);
}

// ---------------------------------------------------------------- duels

export interface Rival { id: string; name: string; blurb: string; color: string; medianKm: number; nailChance: number; thinkSecs: [number, number] }
/** The ladder: each one guesses from the real spot plus an error drawn around their median miss. */
export const RIVALS: Rival[] = [
  { id: 'pip', name: 'Pip', blurb: 'Has a backpack. Not sure which way is up on a map', color: '#3aa76d', medianKm: 2600, nailChance: 0.04, thinkSecs: [40, 70] },
  { id: 'marta', name: 'Marta', blurb: 'Gap year, nine countries, strong opinions about bollards', color: '#2f7fe0', medianKm: 1300, nailChance: 0.1, thinkSecs: [30, 60] },
  { id: 'kofi', name: 'Kofi', blurb: 'Reads road lines like other people read books', color: '#e08a2f', medianKm: 650, nailChance: 0.18, thinkSecs: [25, 50] },
  { id: 'yuki', name: 'Yuki', blurb: 'Knows every country by its utility poles', color: '#d6456a', medianKm: 320, nailChance: 0.28, thinkSecs: [18, 40] },
  { id: 'atlas', name: 'The Atlas', blurb: 'Has been everywhere. Twice. Guesses fast', color: '#7b4bd6', medianKm: 140, nailChance: 0.4, thinkSecs: [12, 28] },
];
export const DUEL_HP = 6000;
/** damage multiplier for round n (0-based): ×1 for four rounds, then the stakes climb by ½ a round */
export const duelMult = (n: number) => 1 + Math.max(0, n - 3) * 0.5;

/** Where a rival puts their pin for a spot. */
export function rivalGuess(r: Rival, lat: number, lng: number, rand = Math.random): { lat: number; lng: number } {
  const g = () => { let u = 0, v = 0; while (u === 0) u = rand(); while (v === 0) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const km = rand() < r.nailChance ? 5 + rand() * 60 : r.medianKm * Math.exp(g() * 0.8);
  const brg = rand() * Math.PI * 2, d = Math.min(km, 15000) / 6371;
  const p1 = (lat * Math.PI) / 180, l1 = (lng * Math.PI) / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(brg));
  const l2 = l1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: (p2 * 180) / Math.PI, lng: ((((l2 * 180) / Math.PI + 540) % 360) - 180) };
}

// ---------------------------------------------------------------- explorer level

/** XP is every point ever scored. Level n needs 2500·n·(n+1)/2 in total. */
export function levelOf(xp: number) {
  let n = 1;
  while (xp >= 2500 * n * (n + 1) / 2) n++;
  const lo = 2500 * (n - 1) * n / 2, hi = 2500 * n * (n + 1) / 2;
  return { level: n, into: xp - lo, need: hi - lo, title: TITLES[Math.min(TITLES.length - 1, Math.floor((n - 1) / 3))] };
}
const TITLES = ['Day Tripper', 'Backpacker', 'Wanderer', 'Road Reader', 'Pathfinder', 'Navigator', 'Globetrotter', 'Cartographer', 'Living Atlas'];
