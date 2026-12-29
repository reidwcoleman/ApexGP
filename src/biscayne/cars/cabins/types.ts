import type * as THREE from 'three/webgpu';
import type { Ctx } from '../../ctx';
import type { CarSpec, CarState } from '../api';
import type { Glow } from '../trim';
/** What the surfaces look like is one matter for all cabins (cars/trim.ts, by material number). A file whose meta says `tinted: 1` brings its own colours: every leather, suede, cloth, stitch with tint a > .5 has the tint's colour (sRGB), the rest the trim of `fit`; leather then has no seams or lozenges drawn by the shader: stitches are pieces of `stitch`.
 *  `cloth` with uv is belt webbing (u across 0..1, v = metres along / 2), without uv knit or carpet. meta.tilt = lean of the steering wheel (rad, else .3665). The hands find the rim of the mesh `wheel` by themselves; meta may name what they reach for in the cabin's frame: `horn`, `paddle` (right one, in the wheel's own frame), `selector`, `radio`, pedals `gas` and `brake` [x, y, z] (middle of the plate) */
/** One car's own cabin. The model comes from tools/biscayne/blender/cars/cabins/<id>.py; what moves, glows or is painted live is here */
export interface Fit { at: [number, number, number]; wide: number; mirror: [number, number, number] | null; /** the inner mirror on the real car, for looks from outside; `mirror` hangs from the raised roof of the first person */ hung: [number, number, number]; /** first person: where the eye goes from where the head of the driver is (m), and how much higher the front edge of the roof stands than on the real car: through a lens the slot of a supercar's windscreen looks far lower than it does to two eyes that move */ seat: [number, number, number]; roof: number; trim: number; second: number; stitch: number; hue: string }
/** what a painter of a screen gets: the canvas turned and cut so that 0..w, 0..h is its panel */
export interface Paint { g: CanvasRenderingContext2D; w: number; h: number; ctx: Ctx; spec: CarSpec; st: CarState; /** smoothed */ rpm: number; /** mph, smoothed */ mph: number; info: { street: string; song: string; heading: number }; hue: string; /** the moving map in a box (streets round the car, car pointing up) */ map(x: number, y: number, w: number, h: number, look?: { ground?: string; road?: string; big?: string; car?: string; scale?: number }): void }
export interface Cabin {
  /** file under public/biscayne/ with the meshes fix, seats, wheel, mirror, lo, wheello and any others (`extra` gets them) */ path: string; fit: Fit;
  /** where the side windows end below, from front to back: [z, x, y]. A dark lining hangs from there, so that nobody sees the road between door card and door */ sill: [number, number, number][];
  /** the driver's cluster and the middle screen; left out = the common ones (dials.ts) */ cluster?(p: Paint): void; middle?(p: Paint): void;
  /** pieces of this car alone: paddles, pointers, lit strips, a lever. `mesh(name)` = a mesh of the file in the cabin's material, not yet hung anywhere; `near` is only drawn for the driver or close by; `wheel` turns with the steering wheel. Returns what to do each frame */
  extra?(o: { near: THREE.Group; wheel: THREE.Group; mesh(name: string, look?: 0 | 1 | 2): THREE.Mesh; /** somebody looks out of this car (the body's roof is then raised by fit.roof) */ inside(): boolean; ctx: Ctx; spec: CarSpec; /** the light in this cabin, for a material of one's own (`cabinLight` in trim.ts) */ light: Glow; /** what the file says beside its meshes */ meta: any }): ((dt: number, st: CarState) => void) | void;
  /** see `Glow.room` (trim.ts): a cabin whose windows stand elsewhere than in a low car */ room?: Glow['room'];
  /** 0..1 of the cabin's own shade taken away, for a cab that is glass all round */ lift?: number;
}
