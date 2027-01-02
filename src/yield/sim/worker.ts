import { Host } from './host.ts'
let H: Host, k = 0; const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
onmessage = (e: MessageEvent) => {
  const m = e.data; switch (m.t) {
    case 'boot': { H = new Host(m.defs); H.spawn(m.kind, 'you', H.home.x, H.home.z, H.home.yaw, 0, m.col); const h = H.place.h.slice(), s = H.place.s.slice(); post({ t: 'ready', h, s, place: { ...H.place, h: null, s: null } }, [h.buffer, s.buffer]); break }
    case 'go': { Object.assign(H.input, m.input); H.rate = m.rate; const g = m.grab, c = g && H.cars[g.car]; H.w.grab = c ? { body: c.b, node: g.node, x: g.x, y: g.y, z: g.z } : null; const F = H.advance(m.dt), ev = H.events(); post({ t: 'frame', F, ev, roster: H.cars.map(q => q.e), sheet: k++ % 12 === 0 || ev.length ? H.sheet() : null }, [F.buffer]); break }
    case 'call': { (H as any)[m.f](...m.a); post({ t: 'done', n: m.n }); break }
    case 'set': { Object.assign(H.w, m.o); for (const b of H.w.bodies) if (b.kind === 'car') b.asleep = false; break }
  }
}
