import { City, transfers } from './city';
/** Builds meshes off the main thread. In: { data } once, then { id, job: 'near'|'relief'|'walls', i, j }. Out: { id, out } */
let city: City | null = null;
self.onmessage = (e: MessageEvent) => { const m = e.data; if (m.data) { city = new City(m.data); return; } const out = m.job === 'near' ? city!.near(m.i, m.j) : m.job === 'relief' ? city!.relief(m.i, m.j) : city!.walls(m.i, m.j); (self as any).postMessage({ id: m.id, out }, transfers(out)); };
