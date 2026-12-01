// Far Afield: country outlines (public/farafield/countries.json, written by tools/farafield/build.mjs),
// fetched only when Country Streak needs them. Rings arrive packed as steps in tenths of a degree.
export interface Country { name: string; cc: string; rings: number[][][]; box: [number, number, number, number] }

let loading: Promise<Country[]> | null = null;
export function loadCountries(): Promise<Country[]> {
  loading ??= fetch(`${import.meta.env.BASE_URL}farafield/countries.json`)
    .then((r) => r.json())
    .then((raw: { name: string; cc: string; rings: number[][] }[]) =>
      raw.map((c) => {
        let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
        const rings = c.rings.map((flat) => {
          const ring: number[][] = [];
          let x = 0, y = 0;
          for (let i = 0; i < flat.length; i += 2) {
            x += flat[i]; y += flat[i + 1];
            const p = [x / 10, y / 10];
            ring.push(p);
            if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
          }
          return ring;
        });
        return { name: c.name, cc: c.cc, rings, box: [x0, y0, x1, y1] as [number, number, number, number] };
      }),
    );
  loading.catch(() => { loading = null; });
  return loading;
}

function inRing(lng: number, lat: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The country a point falls in (even-odd over all its rings, so holes and enclaves work). */
export function countryAt(list: Country[], lat: number, lng: number): Country | null {
  for (const c of list) {
    const [x0, y0, x1, y1] = c.box;
    if (lng < x0 || lng > x1 || lat < y0 || lat > y1) continue;
    let n = 0;
    for (const r of c.rings) if (inRing(lng, lat, r)) n++;
    if (n % 2 === 1) return c;
  }
  // a pin just off a coast counts for the nearest country within ~30 km
  let best: Country | null = null, bd = 0.3;
  for (const c of list) {
    const [x0, y0, x1, y1] = c.box;
    if (lng < x0 - bd || lng > x1 + bd || lat < y0 - bd || lat > y1 + bd) continue;
    for (const r of c.rings)
      for (const [x, y] of r) {
        const d = Math.hypot((x - lng) * Math.cos((lat * Math.PI) / 180), y - lat);
        if (d < bd) { bd = d; best = c; }
      }
  }
  return best;
}
