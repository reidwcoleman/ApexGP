import type { Ctx } from '../ctx';
import { loadBx, ROOT, type Bx } from '../bx';
import { Blinds, Net, Zones } from './net';
/** What traffic and crowd share: the road and pavement network, the districts, the table of things, and the rough picture of the houses that says what is hidden from the eye. Loaded once. */
export interface Life { net: Net; zones: Zones; things: Record<string, Float32Array>; blinds: Blinds; map: any; /** may something come or go at this place without being seen doing it? */ hidden(x: number, y: number, z: number, far?: number): boolean }
let job: Promise<Life> | null = null;
export function loadLife(c: Ctx): Promise<Life> {
  return job ??= (async () => {
    const [n, t, b, map] = await Promise.all([loadBx('geo/net.binz'), loadBx('geo/things.binz'), loadBx('geo/buildings.binz'), fetch(ROOT + 'geo/map.json').then((r) => r.json())]) as [Bx, Bx, Bx, any], B = map.bounds, blinds = new Blinds(b, B[0], B[1], B[2], B[3]), cam = c.camera;
    { /* the yards and shops of the Keys have cars of their own (blender/props/keys.py) */ const k = (await loadBx('props/keys.binz').catch(() => null))?.a.parked as Float32Array | undefined; if (k) { const o = t.a.parked as Float32Array, j = new Float32Array(o.length + k.length); j.set(o); j.set(k, o.length); (t.a as any).parked = j; } }
    return { net: new Net(n), zones: new Zones(map.zones), things: t.a as any, blinds, map, hidden(x, y, z, far = 430) {
      const e = cam.matrixWorld.elements, ex = e[12], ey = e[13], ez = e[14], dx = x - ex, dy = y + 1 - ey, dz = z - ez, d = Math.hypot(dx, dy, dz); if (d > far) return true; if (d < 28) return false;
      // outside the picture (with a wide margin, the player looks about quickly)
      const fwd = -(dx * e[8] + dy * e[9] + dz * e[10]), side = Math.abs(dx * e[0] + dy * e[1] + dz * e[2]), up = Math.abs(dx * e[4] + dy * e[5] + dz * e[6]), k = Math.tan(cam.fov * Math.PI / 360) * 1.15; if (d > 55 && (fwd < 0 || side > fwd * k * cam.aspect + 6 || up > fwd * k + 8)) return true;
      return blinds.hides(ex, ez, Math.max(1, ey - y), x, z);
    } };
  })();
}
