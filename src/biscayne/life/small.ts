import { SPECS, type CarSpec, type FleetType } from '../cars/api';
/** What drives in the lanes with the cars and is no car: bicycles, and the golf carts of the Keys. The traffic treats them like the rest (life/drive.ts), only slower and at the right edge; they are drawn as gear with somebody on it (life/riders.ts). No three.js in here */
export type SmallType = 'bicycle' | 'golfcart';
export const SMALL: Record<SmallType, CarSpec> = {
  bicycle: { ...SPECS.scooter, id: 'bicycle', name: 'Bicycle', length: 1.8, width: .64, height: 1.75, wheelbase: 1.08, ahead: .08, mass: 95, wheelR: [.335, .335], topSpeed: 8 } as CarSpec,
  golfcart: { ...SPECS.compact, id: 'golfcart', name: 'Golf cart', length: 2.62, width: 1.2, height: 1.93, wheelbase: 1.67, track: [1, 1], ahead: -.02, mass: 560, wheelR: [.23, .23], topSpeed: 11 } as CarSpec,
};
export const isSmall = (t: string): t is SmallType => t === 'bicycle' || t === 'golfcart';
export const specOf = (t: FleetType): CarSpec => (isSmall(t) ? SMALL[t as SmallType] : SPECS[t]);
/** how fast they go at most, m/s */ export const PACE: Record<SmallType, number> = { bicycle: 5.3, golfcart: 8.5 };
