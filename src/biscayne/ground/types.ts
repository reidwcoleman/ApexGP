/** What the worker hands to the frame. MAP = dots along a tile's distance maps, T = metres of a tile, REACH / LANE = how far the maps look (m) */
export const MAP = 512, T = 256, REACH = 6, LANE = 2.6;
/** one drawable piece: corners local to the tile; `nk` = normal (snorm) with the KIND in w; `road` = metres across and along the street */
export interface Piece { pos: Float32Array; idx: Uint32Array | Uint16Array; nk?: Int8Array; road?: Float32Array; col?: Uint8Array; uv?: Float32Array; info?: Uint8Array; ball: [number, number, number, number] }
export interface TileOut { road?: Piece; hard?: Piece; soft?: Piece; paint?: Piece; decals?: Piece; shade?: Piece; ground: { pos: Float32Array; idx: Uint32Array; kind: Uint8Array; start: Uint32Array; list: Uint32Array }; ms: number }
export interface MapsOut { /** half floats: metres to the road's edge (+ = on the road), metres to the middle of the nearest lane */ a: Uint16Array; /** distance hard/soft, braking, direction of the street, turning lane */ b: Uint8Array; ms: number }
/** drawn like KIND.curb but not a kerb: parapets, columns, walls */ export const WALL = 16;
/** the Keys: where the ground is cut through (no kerbs there): crushed rock and marl */ export const BROKEN = 15;
