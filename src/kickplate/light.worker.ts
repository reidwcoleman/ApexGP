import * as THREE from 'three';
import { build, type PlanId } from './building.ts';
import { Light, COUNT } from './light.ts';
import { Space } from './space.ts';

/** The light, worked out off to one side. It keeps its own copy of the building and is told of every blow to it. */
export type Blow = { panel: number; u: number; v: number; r: number; layers: number; seed: number };
/** a building to work on ({ plan }), blows to it, or 'reset': whole again. What comes back is marked with the building it is for */
export type Told = Blow[] | 'reset' | { plan: PlanId; low?: boolean };

let id: PlanId = 'tannery', s!: Space, l: Light | null = null, dirty = false;
const queue: Blow[] = [];

const send = () => {
  l!.gather(4);
  const h = new Uint16Array(COUNT * 12);
  for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(Math.min(60000, l!.sh[i]));
  (postMessage as (m: unknown, t: Transferable[]) => void)({ plan: id, h }, [h.buffer]);
};
/** a machine with two slow cores needs the other one for the game: it is told of new light twice a second at most */
let rest = 60, set = false;
const work = () => {
  set = false;
  if (!queue.length) return;
  // (nothing is looked at until something has been broken: the light of the whole building ships with the game)
  if (!l) { l = new Light(s); l.trace(); }
  dirty = true;
  for (const b of queue.splice(0)) {
    const p = s.b.panels.all[b.panel];
    p.blow(b.u, b.v, b.r, b.layers, b.seed);
    const c = p.point(b.u, b.v), e = 2.6 + b.r;
    l.trace({ x: c.x - e, y: c.y - e, z: c.z - e }, { x: c.x + e, y: c.y + e, z: c.z + e });
  }
  send();
};
onmessage = (e: MessageEvent<Told>) => {
  if (e.data !== 'reset' && !Array.isArray(e.data)) {
    id = e.data.plan;
    if (e.data.low) rest = 480;
    s = new Space(build(id));
    l = null;
    dirty = false;
    queue.length = 0;
    // (got ready while everyone is still at the menu)
    setTimeout(() => { if (!l) { l = new Light(s); l.trace(); } }, 1500);
    return;
  }
  if (e.data === 'reset') {
    // a new round: every wall whole again, everything looked at afresh (the page has the first light by it already)
    queue.length = 0;
    if (!dirty) return;
    dirty = false;
    const f = build(id);
    s.b.panels.all.forEach((p, k) => {
      const q = f.panels.all[k];
      p.low.set(q.low);
      p.high.set(q.high);
      p.studs.forEach((d, n) => d.cells.set(q.studs[n].cells));
    });
    l?.trace();
    return;
  }
  queue.push(...e.data);
  // (blows that come together are worked out together)
  if (!set) { set = true; setTimeout(work, rest); }
};
