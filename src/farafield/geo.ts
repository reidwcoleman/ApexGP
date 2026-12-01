// Far Afield: distances, scoring, seeded randomness and the pool picker.

export interface Spot {
  id: number;
  lat: number;
  lng: number;
  url: string; // 3840 px equirectangular JPEG on upload.wikimedia.org (CORS open)
  page: string; // the Commons file page (credit link)
  artist: string;
  license: string;
  country: string;
  region: RegionId;
  place?: string; // the Commons "Panoramics in <place>" category, when there is one
}

export type RegionId = 'europe' | 'asia' | 'americas' | 'africa' | 'oceania';
export type ModeId = 'world' | RegionId | 'daily';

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
export function pickRounds(pool: Spot[], n: number, rand: () => number, avoid: Set<number>): Spot[] {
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
