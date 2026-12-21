import * as THREE from 'three';
import { build } from './building.ts';
import { Light, COUNT } from './light.ts';
import { Space } from './space.ts';

/** The light, worked out off to one side. It keeps its own copy of the building and is told of every blow to it. */
export type Blow = { panel: number; u: number; v: number; r: number; layers: number; seed: number };

const s = new Space(build());
const l = new Light(s);
let ready = false;
const queue: Blow[] = [];

const send = () => {
  l.gather(4);
  const h = new Uint16Array(COUNT * 12);
  for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, l.sh[i]));
  (postMessage as (m: unknown, t: Transferable[]) => void)(h, [h.buffer]);
};
const work = () => {
  if (!ready || !queue.length) return;
  for (const b of queue.splice(0)) {
    const p = s.b.panels.all[b.panel];
    p.blow(b.u, b.v, b.r, b.layers, b.seed);
    const c = p.point(b.u, b.v), e = 2.6 + b.r;
    l.trace({ x: c.x - e, y: c.y - e, z: c.z - e }, { x: c.x + e, y: c.y + e, z: c.z + e });
  }
  send();
};
onmessage = (e: MessageEvent<Blow[] | 'reset'>) => {
  if (e.data === 'reset') {
    // a new round: every wall whole again, everything looked at afresh
    const f = build();
    s.b.panels.all.forEach((p, k) => {
      const q = f.panels.all[k];
      p.low.set(q.low);
      p.high.set(q.high);
      p.studs.forEach((d, n) => d.cells.set(q.studs[n].cells));
    });
    queue.length = 0;
    l.trace();
    send();
    return;
  }
  queue.push(...e.data);
  // (blows that come together are worked out together)
  setTimeout(work, 60);
};
l.trace();
ready = true;
work();
