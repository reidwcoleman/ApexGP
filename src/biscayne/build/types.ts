/** Shared by the generator (web worker or Node), the materials and the system. No three.js in here. */
export const TYPE = { deco_hotel: 0, med_revival: 1, mimo: 2, walkup: 3, shopfront: 4, house: 5, villa: 6, condo_tower: 7, glass_tower: 8, hotel_slab: 9, garage: 10, warehouse: 11, civic: 12, roof_canopy: 13, kiosk: 14, arena: 15, construction: 16, /** of a villa's grounds: a thin house, see gardenWall() */ garden_wall: 17, /** the Keys, see keys_look.ts */ stilt_house: 18, trailer: 19, marina_shed: 20 } as const;
/** layers of the surface arrays a<k>.webp / n<k>.webp (tools/biscayne/facade/textures.py) */
export const LAYER = { stucco: 0, plaster: 1, concrete: 2, stone: 3, brick: 4, tile: 5, shutter: 6, terrazzo: 7, gravel: 8, membrane: 9, wood: 10, coral: 11, plain: 12, ribs: 13, paving: 14, grille: 15, /** rough hand-thrown plaster, glass blocks, cast reliefs (tools/biscayne/facade/low_textures.py) */ rough: 16, glassblock: 17, relief: 18 } as const;
/** metres one picture covers, by layer */
export const METRES = [2.6, 3.2, 3.6, 2.2, 2.4, 2.4, 1.6, 1.8, 2.2, 5, 1.6, 2.6, 1.5, 2.2, 2.6, .8, 2.4, .8, 1];
/** pictures of the interior atlas (tools/biscayne/facade/rooms.py) */
export const ROOM = { living: 0, dining: 1, bed: 2, bed2: 3, kitchen: 4, office: 5, meeting: 6, cubes: 7, boutique: 8, souvenir: 9, cafe: 10, bar: 11, market: 12, lobby: 13, gallery: 14, parking: 15 } as const;
/** how the far shader paints a wall */
export const FACE = { blank: 0, punched: 1, ribbon: 2, curtain: 3, balcony: 4, garage: 5, shop: 6, roof: 7, /** punched, the first and the last window go round the corner / only the first / only the last */ corner: 8, cornerA: 9, cornerB: 10 } as const;
/** cells of 64 m for the near fronts, counted from here so that they fit in a byte */
export const CELL = 64, CELL0: [number, number] = [-4864, -2880], CELLS: [number, number] = [160, 176]; // (to z 8384: the Keys lie south of the city)
export const cellOf = (x: number, z: number): [number, number] => [Math.max(0, Math.min(CELLS[0] - 1, Math.floor((x - CELL0[0]) / CELL))), Math.max(0, Math.min(CELLS[1] - 1, Math.floor((z - CELL0[1]) / CELL)))];
export type RGB = [number, number, number];
/** paint: layer, colour (sRGB 0..255), glow at night 0..255, polish 0..255 (0 = as scanned) */
export interface Paint { l: number; c: RGB; e?: number; g?: number }
export interface Building { i: number; /** x0,z0,x1,z1.. world metres, counter-clockwise from above */ p: number[]; base: number; h: number; floors: number; type: number; seed: number; zone: number; roof: RGB; front: number[]; gap: number[]; /** top of a lower house standing against the wall */ low?: number[]; /** outlines of what stands on its roof */ up?: number[][]; name?: string; /** cell */ cell: [number, number]; cx: number; cz: number }
export interface MeshData { /** x0,y0,z0,x1,y1,z1 */ box: number[]; pos: Float32Array; nrm: Int8Array; col: Uint8Array; uv: Int16Array; dat: Uint8Array; ext?: Uint8Array; cell?: Uint8Array; idx: Uint32Array; /** pieces: start, count, house, wall nx, nz, distance (see Buf.mark) and their boxes */ parts: Float64Array; boxes: Float32Array }
/** a lamp for ctx.lamps: x,y,z, r,g,b, power (candela), reach, then the way out of the wall (0,0 = shines all round: neon colours its own wall) */
export type LampRow = [number, number, number, number, number, number, number, number, number, number];
export interface Piece { solid: MeshData | null; glass: MeshData | null; sign: MeshData | null; /** clear glass rails */ rail: MeshData | null; lamps: LampRow[]; posts: number[]; /** what hangs over the pavement (fronts.ts `hang`) */ over: number[]; /** doors people use, rows of 6 (fronts.ts `way`) */ doors: number[]; ms: number }
export const rng = (s: number) => { let a = (s * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
