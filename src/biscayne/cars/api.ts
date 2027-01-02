import type * as THREE from 'three/webgpu';
/** CARS: what other parts may use. Reach it as `ctx.sys.cars` (sys/cars.ts): `make(id, opts) -> CarView`, `fleet: Fleet`, and the tables here.
 *
 *  A car's own frame: origin ON THE ROAD, midway between the axles; +z = nose, +y = up, +x = the car's LEFT (driver's side).
 *  yaw like everywhere (0 = nose to the south, + turns toward +x). Turning order YXZ, three.js signs:
 *  pitch + = nose DOWN, roll + = leans to its RIGHT (left side rises), steer + = to the LEFT. All radians, metres. */

export type HeroId = 'fulgor' | 'marea' | 'brisa' | 'mule';
export type FleetType = 'sedan' | 'saloon' | 'compact' | 'coupe' | 'convertible' | 'suv' | 'crossover' | 'cuv' | 'cuv2' | 'cuv3' | 'electric' | 'bigsuv' | 'offroad' | 'pickup' | 'taxi' | 'police' | 'van' | 'stepvan' | 'boxtruck' | 'bus' | 'classic50' | 'classic59' | 'classic70' | 'classic80' | 'muscle' | 'scooter' | 'motorbike';
export type EngineKind = 'v12' | 'v8tt' | 'v8' | 'mule' | 'v6' | 'i4' | 'diesel' | 'electric' | 'bike';

/** lamp bits, for CarState.lights and FleetHandle.set. Turn bits may stay set: the car blinks by itself (1.5 Hz) */
export const LIGHT = { drl: 1, low: 2, high: 4, brake: 8, left: 16, right: 32, reverse: 64, siren: 128, cabin: 256 } as const;

export interface CarSpec {
  id: string; name: string; maker: string; kind: 'hero' | 'fleet';
  /** outside size, metres */ length: number; width: number; height: number;
  /** axle to axle; the origin is midway */ wheelbase: number; /** wheel centre to wheel centre, front / rear */ track: [number, number]; /** tyre radius front / rear */ wheelR: [number, number]; tyreW: [number, number];
  /** centre of the body box ahead of the origin (+z) */ ahead: number;
  /** kg, share of it on the front axle, height of the centre of mass */ mass: number; front: number; cg: number;
  /** kW at rpm, Nm at rpm */ power: [number, number]; torque: [number, number]; idle: number; redline: number;
  /** m/s */ topSpeed: number; gears: number[]; final: number; drive: 'rwd' | 'awd' | 'fwd'; engine: EngineKind;
  /** drag coefficient x area, downforce coefficient x area */ cda: number; cla: number; /** tyre grip, dry */ grip: number;
  /** driver's eyes in the car's frame [x, y, z] */ eye: [number, number, number];
  /** where things are, own frame: headlamps, tail lamps, exhaust tips */ lamps?: { head: [number, number, number][]; tail: [number, number, number][] }; exhaust?: [number, number, number][];
}

/* gear ratios, long to short */
const G7 = [3.91, 2.44, 1.81, 1.46, 1.19, .97, .84], G8 = [5.0, 3.2, 2.14, 1.72, 1.31, 1, .82, .64], G7D = [3.08, 2.19, 1.63, 1.29, 1.03, .84, .69], G6 = [4.15, 2.37, 1.56, 1.16, .86, .69];
const hero = (s: Partial<CarSpec> & { id: string; name: string; maker: string }): CarSpec => ({ kind: 'hero', length: 4.7, width: 2.0, height: 1.16, wheelbase: 2.7, track: [1.68, 1.64], wheelR: [.345, .36], tyreW: [.255, .345], ahead: 0, mass: 1600, front: .43, cg: .45, power: [540, 8200], torque: [720, 6500], idle: 950, redline: 8500, topSpeed: 95, gears: G7, final: 3.4, drive: 'awd', engine: 'v12', cda: .72, cla: 1.1, grip: 1.25, eye: [.36, 1.02, -.12], ...s });
const road = (id: string, s: Partial<CarSpec>): CarSpec => ({ id, name: id, maker: '', kind: 'fleet', length: 4.7, width: 1.84, height: 1.46, wheelbase: 2.8, track: [1.58, 1.58], wheelR: [.33, .33], tyreW: [.215, .215], ahead: 0, mass: 1550, front: .58, cg: .55, power: [140, 6000], torque: [250, 4000], idle: 750, redline: 6500, topSpeed: 55, gears: G6, final: 3.7, drive: 'fwd', engine: 'i4', cda: .68, cla: 0, grip: .95, eye: [.38, 1.2, .05], ...s });

/** sizes are MEASURED on the finished models (tools/biscayne/blender/cars), the rest chosen to fit the class */
export const SPECS: Record<HeroId | FleetType, CarSpec> = {
  fulgor: hero({ id: 'fulgor', name: 'Fulgor V12', maker: 'Alcione', length: 4.87, width: 2.169, height: 1.128, wheelbase: 2.805, track: [1.776, 1.782], wheelR: [0.336, 0.368], tyreW: [0.315, 0.368], ahead: 0.162, eye: [0.385, 0.975, -0.21] }),
  marea: hero({ id: 'marea', name: 'Marea 8T', maker: 'Corvina', length: 4.53, width: 2.081, height: 1.207, wheelbase: 2.668, track: [1.67, 1.603], wheelR: [0.348, 0.348], tyreW: [0.255, 0.261], ahead: 0.144, eye: [0.365, 1.037, -0.13], mass: 1450, front: .42, power: [530, 7800], torque: [770, 5000], idle: 850, redline: 8200, topSpeed: 94, gears: G7D, final: 4.3, drive: 'rwd', engine: 'v8tt', cda: .66, cla: .9 }),
  brisa: hero({ id: 'brisa', name: 'Brisa GT', maker: 'Halcyon', length: 4.6, width: 1.846, height: 1.155, wheelbase: 2.905, track: [1.548, 1.598], wheelR: [0.323, 0.342], tyreW: [0.262, 0.31], ahead: -0.005, eye: [0.34, 1.007, -0.2], mass: 1750, front: .5, cg: .48, power: [450, 6500], torque: [700, 2500], idle: 750, redline: 7200, topSpeed: 88, gears: G8, final: 2.9, drive: 'rwd', engine: 'v8', cda: .72, cla: .3 }),
  /** the car one starts with: a half-ton of 1970, its V8 tired. Three on the column, driven as an automatic */
  mule: hero({ id: 'mule', name: 'Mule 1989', maker: 'Drayton', length: 5.40, width: 2.00, height: 1.79, wheelbase: 3.36, track: [1.65, 1.62], wheelR: [.365, .365], tyreW: [.235, .235], ahead: -.16, eye: [.39, 1.50, .05], mass: 1860, front: .57, cg: .70, power: [132, 4200], torque: [370, 2200], idle: 620, redline: 4700, topSpeed: 41, gears: [2.95, 1.62, 1], final: 3.73, drive: 'rwd', engine: 'mule', cda: 1.56, cla: 0, grip: .84, exhaust: [[-.875, .343, -2.142]] }),
  sedan: road('sedan', { length: 4.93, width: 2.124, height: 1.438, wheelbase: 2.852, track: [1.606, 1.606], wheelR: [0.33, 0.33], tyreW: [0.229, 0.229], ahead: -0.017, eye: [0.38, 1.13, -0.05], mass: 1500 }),
  saloon: road('saloon', { length: 4.899, width: 2.158, height: 1.457, wheelbase: 2.882, track: [1.613, 1.613], wheelR: [0.331, 0.331], tyreW: [0.255, 0.255], ahead: -0.141, eye: [0.38, 1.14, -0.12], mass: 1850, drive: 'rwd', engine: 'v6', power: [225, 5500], torque: [370, 3500] }),
  compact: road('compact', { length: 4.6, width: 2.038, height: 1.478, wheelbase: 2.684, track: [1.458, 1.459], wheelR: [0.337, 0.337], tyreW: [0.267, 0.267], ahead: -0.059, eye: [0.36, 1.17, -.04], mass: 1320, power: [85, 5200], torque: [165, 2600] }),
  coupe: road('coupe', { length: 4.489, width: 2.153, height: 1.241, wheelbase: 2.709, track: [1.587, 1.587], wheelR: [0.359, 0.359], tyreW: [0.285, 0.285], ahead: 0.018, eye: [0.37, 0.98, -0.45], mass: 1540, drive: 'rwd', engine: 'v8', power: [340, 6000], torque: [630, 4600], topSpeed: 80, cda: .6 }),
  convertible: road('convertible', { length: 5.3, width: 2.069, height: 1.455, wheelbase: 3.122, track: [1.629, 1.629], wheelR: [0.368, 0.368], tyreW: [0.254, 0.254], ahead: -0.206, eye: [0.42, 1.18, -0.1], mass: 1950, drive: 'rwd', engine: 'v8', power: [140, 4000], cda: .95, topSpeed: 45 }),
  suv: road('suv', { length: 4.93, width: 2.237, height: 1.789, wheelbase: 2.968, track: [1.663, 1.663], wheelR: [0.382, 0.382], tyreW: [0.321, 0.321], ahead: -0.107, eye: [.37, 1.46, -.15], mass: 2300, cg: .7, engine: 'v8', drive: 'awd', power: [390, 5600], torque: [650, 2000], cda: .95, topSpeed: 70 }),
  cuv: road('cuv', { length: 4.65, width: 2.1, height: 1.70, wheelbase: 2.74, track: [1.572, 1.572], wheelR: [.366, .366], tyreW: [.245, .245], ahead: .01, eye: [.37, 1.33, -.07], mass: 1550, cg: .66, power: [125, 5600], torque: [275, 2000], cda: .82 }),
  cuv2: road('cuv2', { length: 4.53, width: 2.08, height: 1.65, wheelbase: 2.67, track: [1.542, 1.542], wheelR: [.357, .357], tyreW: [.251, .251], ahead: .0, eye: [.38, 1.33, .03], mass: 1600, cg: .66, power: [130, 6000], torque: [265, 1500], cda: .82 }),
  cuv3: road('cuv3', { length: 4.5, width: 2.1, height: 1.67, wheelbase: 2.66, track: [1.546, 1.546], wheelR: [.361, .361], tyreW: [.245, .245], ahead: .0, eye: [.37, 1.33, -.1], mass: 1650, cg: .66, power: [135, 5000], torque: [300, 1700], cda: .82 }),
  electric: road('electric', { length: 4.69, width: 2.09, height: 1.44, wheelbase: 2.952, track: [1.606, 1.606], wheelR: [.367, .367], tyreW: [.25, .25], ahead: .0, eye: [.38, 1.12, -.05], mass: 1840, cg: .46, engine: 'electric', drive: 'awd', power: [240, 6000], torque: [490, 500], cda: .52 }),
  crossover: road('crossover', { length: 5.05, width: 2.243, height: 1.752, wheelbase: 3.0, track: [1.653, 1.653], wheelR: [0.394, 0.394], tyreW: [0.28, 0.28], ahead: -0.058, eye: [0.4, 1.38, -.04], mass: 2100, cg: .72, engine: 'v6', drive: 'awd', power: [245, 5500], torque: [440, 2900], cda: .92 }),
  bigsuv: road('bigsuv', { length: 4.92, width: 2.159, height: 1.758, wheelbase: 2.926, track: [1.668, 1.743], wheelR: [0.399, 0.399], tyreW: [0.297, 0.297], ahead: -0.074, eye: [.39, 1.40, -.12], mass: 2300, cg: .72, engine: 'v8', drive: 'awd', power: [285, 5250], torque: [600, 1800], cda: .95 }),
  offroad: road('offroad', { length: 4.2, width: 1.611, height: 1.796, wheelbase: 2.427, track: [1.806, 1.806], wheelR: [0.418, 0.418], tyreW: [0.34, 0.34], ahead: -0.074, eye: [.31, 1.54, -.52], mass: 1850, cg: .85, engine: 'v6', drive: 'awd', power: [210, 6350], cda: 1.3, topSpeed: 47 }),
  pickup: road('pickup', { length: 5.84, width: 2.004, height: 2.0, wheelbase: 3.602, track: [1.688, 1.688], wheelR: [0.437, 0.437], tyreW: [0.30, 0.30], ahead: -0.070, eye: [.44, 1.62, .45], mass: 2700, cg: .88, engine: 'v8', drive: 'awd', power: [300, 5600], torque: [580, 4000], cda: 1.35 }),
  taxi: road('taxi', { length: 4.93, width: 2.124, height: 1.61, wheelbase: 2.852, track: [1.606, 1.606], wheelR: [0.33, 0.33], tyreW: [0.229, 0.229], ahead: -0.017, eye: [0.38, 1.13, -0.05], mass: 1560, cda: .74 }),
  police: road('police', { length: 4.93, width: 2.17, height: 1.844, wheelbase: 2.828, track: [1.622, 1.622], wheelR: [0.378, 0.378], tyreW: [0.253, 0.253], ahead: 0.031, eye: [.38, 1.37, -.07], mass: 2050, cg: .7, drive: 'awd', engine: 'v6', power: [240, 6000], torque: [475, 3000], cda: .95, topSpeed: 62 }),
  van: road('van', { length: 5.41, width: 2.25, height: 2.431, wheelbase: 3.249, track: [1.944, 1.944], wheelR: [0.379, 0.379], tyreW: [0.275, 0.275], ahead: -0.044, eye: [0.56, 1.78, 0.78], mass: 2600, cg: .95, engine: 'diesel', drive: 'fwd', power: [120, 3800], torque: [360, 1600], redline: 4600, cda: 1.6, topSpeed: 42 }),
  stepvan: road('stepvan', { length: 6.9, width: 2.226, height: 2.294, wheelbase: 4.117, track: [1.616, 1.617], wheelR: [0.349, 0.349], tyreW: [0.34, 0.264], ahead: -0.635, eye: [0.5, 1.75, 1.35], mass: 4800, cg: 1.25, engine: 'diesel', drive: 'rwd', power: [130, 2600], torque: [600, 1400], redline: 3200, cda: 3.6, topSpeed: 31 }),
  boxtruck: road('boxtruck', { length: 5.851, width: 2.26, height: 3.212, wheelbase: 3.249, track: [1.944, 1.944], wheelR: [0.379, 0.379], tyreW: [0.275, 0.275], ahead: -0.265, eye: [0.56, 1.78, 0.78], mass: 4600, cg: 1.3, engine: 'diesel', drive: 'fwd', power: [130, 3200], torque: [500, 1600], redline: 4200, cda: 3.8, topSpeed: 33 }),
  bus: road('bus', { length: 12.1, width: 2.612, height: 3.104, wheelbase: 6.152, track: [2.364, 2.142], wheelR: [0.462, 0.462], tyreW: [0.207, 0.429], ahead: -0.173, eye: [0.73, 1.75, 4.45], mass: 12500, cg: 1.25, engine: 'diesel', drive: 'rwd', power: [210, 2200], torque: [1200, 1300], redline: 2500, cda: 4.6, topSpeed: 27 }),
  classic50: road('classic50', { length: 5.479, width: 1.993, height: 1.473, wheelbase: 3.178, track: [1.56, 1.56], wheelR: [0.362, 0.362], tyreW: [0.25, 0.25], ahead: -0.234, eye: [0.42, 1.16, -0.1], mass: 1900, drive: 'rwd', engine: 'v8', power: [220, 4400], cda: 1.0 }),
  classic59: road('classic59', { length: 5.72, width: 1.943, height: 1.441, wheelbase: 3.308, track: [1.574, 1.569], wheelR: [0.368, 0.372], tyreW: [0.238, 0.238], ahead: -0.336, eye: [0.42, 1.12, -0.05], mass: 2250, drive: 'rwd', engine: 'v8', power: [240, 4800], cda: 1.05 }),
  classic70: road('classic70', { length: 5.28, width: 1.992, height: 1.455, wheelbase: 2.974, track: [1.641, 1.64], wheelR: [0.335, 0.335], tyreW: [0.317, 0.225], ahead: -0.093, eye: [0.4, 1.08, -0.2], mass: 1650, drive: 'rwd', engine: 'v8', power: [185, 4600], cda: .95 }),
  classic80: road('classic80', { length: 5.61, width: 1.935, height: 1.453, wheelbase: 3.136, track: [1.53, 1.601], wheelR: [0.356, 0.356], tyreW: [0.238, 0.238], ahead: -0.244, eye: [0.42, 1.12, -0.05], mass: 1900, drive: 'rwd', engine: 'v8', power: [104, 3800], cda: .95 }),
  muscle: road('muscle', { length: 4.859, width: 1.949, height: 1.242, wheelbase: 2.833, track: [1.585, 1.585], wheelR: [0.332, 0.332], tyreW: [0.269, 0.269], ahead: -0.044, eye: [0.38, 1.02, -0.35], mass: 1700, drive: 'rwd', engine: 'v8', power: [317, 5000], torque: [664, 3200], topSpeed: 65, cda: .95 }),
  scooter: road('scooter', { length: 1.77, width: 0.6, height: 1.563, wheelbase: 1.208, track: [0, 0], wheelR: [0.224, 0.224], tyreW: [0.115, 0.115], ahead: -0.057, eye: [0, 1.5, 0], mass: 185, engine: 'bike', power: [7, 7500], torque: [10, 6000], redline: 8500, topSpeed: 24, cda: .6, drive: 'rwd' }),
  motorbike: road('motorbike', { length: 2.07, width: 0.6, height: 1.514, wheelbase: 1.477, track: [0, 0], wheelR: [0.282, 0.311], tyreW: [0.115, 0.19], ahead: -0.014, eye: [0, 1.4, 0], mass: 270, engine: 'bike', power: [110, 11000], torque: [100, 8500], redline: 13000, topSpeed: 75, cda: .55, drive: 'rwd' }),
};

/** the paints on offer for the player's cars; id -> look. Fleet cars take any colour number */
export type PaintKind = 'solid' | 'metallic' | 'pearl' | 'matt' | 'chrome';
export interface Paint { name: string; /** sRGB hex */ base: number; /** colour the edges drift to */ edge?: number; kind: PaintKind; /** strength of the sparkle 0..1 */ flake?: number }
export const PAINTS: Record<string, Paint> = {
  bianco: { name: 'Bianco Perla', base: 0xe9e7e0, edge: 0xd9dcec, kind: 'pearl', flake: .35 }, giallo: { name: 'Giallo Sole', base: 0xf2b400, edge: 0xf07a00, kind: 'pearl', flake: .3 }, verde: { name: 'Verde Lima', base: 0x57b800, edge: 0xb8c800, kind: 'pearl', flake: .4 },
  arancio: { name: 'Arancio Atlante', base: 0xe64a00, edge: 0xb01800, kind: 'pearl', flake: .45 }, blu: { name: 'Blu Elettrico', base: 0x0046c8, edge: 0x1b0f7a, kind: 'metallic', flake: .7 }, rosa: { name: 'Rosa Flamingo', base: 0xec3f8c, edge: 0x9f1fb0, kind: 'pearl', flake: .45 },
  nero: { name: 'Nero Notte', base: 0x07070a, edge: 0x10131c, kind: 'metallic', flake: .55 }, grigio: { name: 'Grigio Opaco', base: 0x50545a, kind: 'matt', flake: .2 }, rosso: { name: 'Rosso Corsa', base: 0xb80a08, edge: 0x6a0010, kind: 'solid' }, celeste: { name: 'Celeste Ocean', base: 0x58b8cc, edge: 0x2d7fb8, kind: 'solid' },
  laguna: { name: 'Laguna 1970', base: 0x39797a, kind: 'solid' }, harbour: { name: 'Harbour Blue', base: 0x41586d, kind: 'solid' }, argento: { name: 'Argento', base: 0xa9adb2, edge: 0x7d848e, kind: 'metallic', flake: .8 }, viola: { name: 'Viola Notte', base: 0x3f0f78, edge: 0x0a2a8a, kind: 'metallic', flake: .8 }, acqua: { name: 'Acqua Deco', base: 0x19b6a6, edge: 0x0a6fa0, kind: 'metallic', flake: .5 },
};

/** How one gets into each of the player's cars, all in the car's own frame, for the driver's side (+x); the passenger's is its mirror. `CarView.set({ doors: [k, 0] })` opens: 0 shut .. 1 wide. The rear picture, damage and glass go with it.
 *  hinge = a point of it, axis = turned about (right-handed) by `open` radians; handle = where the hand takes it when shut; stand = where he stands to open it; sill = height of the step in; seat = his hip point on the seat; roof = lowest edge his head passes under */
export interface DoorSpec { hinge: [number, number, number]; axis: [number, number, number]; open: number; handle: [number, number, number]; stand: [number, number]; sill: number; seat: [number, number, number]; roof: number; /** seconds it takes to swing */ time: number; /** what belongs to it, where the file does not say so: [z from, z to, lowest y, |x| from which on below the belt, and above it] */ cut?: [number, number, number, number, number] }
export const DOORS: Record<HeroId, DoorSpec> = {
  mule: { hinge: [.93, .8, .93], axis: [0, -1, 0], open: 1.12, handle: [.99, 1.04, -.06], stand: [1.55, -.2], sill: .48, seat: [.40, .86, .02], roof: 1.68, time: .9 },
  fulgor: { hinge: [.86, .62, 1.02], axis: [1, 0, 0], open: 1.02, handle: [1.0, .62, -.35], stand: [1.62, -.30], sill: .34, seat: [.385, .38, .02], roof: 1.03, time: 1.5, cut: [-.60, 1.10, .27, .80, .60] },
  marea: { hinge: [.80, .60, .98], axis: [.62, -.70, .35], open: 1.02, handle: [.98, .66, -.45], stand: [1.62, -.30], sill: .32, seat: [.365, .42, .06], roof: 1.10, time: 1.3, cut: [-.55, 1.02, .26, .76, .56] },
  brisa: { hinge: [.86, .60, .98], axis: [0, -1, 0], open: 1.05, handle: [.92, .72, -.50], stand: [1.55, -.45], sill: .34, seat: [.34, .40, .0], roof: 1.06, time: 1.1, cut: [-.70, 1.00, .26, .72, .56] },
};
/** everything about the player's car at this moment; `set` may be given only what changed */
export interface CarState {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number;
  /** the body on its springs, on top of the above: metres up, radians */ heave: number; bodyPitch: number; bodyRoll: number;
  /** front left, front right, rear left, rear right: turned angle (rad, grows going forward), road-wheel steer (rad), wheel centre up from its rest place (m) */ spin: ArrayLike<number>; steer: ArrayLike<number>; susp: ArrayLike<number>; /** 1 = this tyre is down */ flat?: ArrayLike<number>;
  /** the hand wheel, rad, + = left */ hand: number;
  /** LIGHT bits */ lights: number; /** 0..1 */ brake: number; /** glowing discs 0..1 */ heat: number;
  speed: number; rpm: number; /** -1 R, 0 N, 1.. */ gear: number; throttle: number;
  dirt: number; /** doors 0 shut .. 1 open [left, right] */ doors: ArrayLike<number>; /** 0 down .. 1 up */ wing: number; /** 0 off, 1 slow, 2 fast */ wipers: number;
}
export interface CarOpts { /** a key of PAINTS, or your own */ paint?: string | Paint; plate?: string; /** a person at the wheel seen from outside (default true) */ driver?: boolean; /** another car like it for the garage or a street: cheaper */ still?: boolean }
/** one top-quality car */
export interface CarView {
  id: HeroId; spec: CarSpec; /** in the scene already; hide with .visible */ group: THREE.Group; state: CarState;
  set(s: Partial<CarState>): void;
  /** a blow at a WORLD point, going in the WORLD direction (unit), speed of the blow m/s: dents, scratches, broken lamps and glass, parts that come off (see damage.ts). v as if against a wall: between cars each takes `shareOf` of it. Gives back how many metres gave way */ hit(x: number, y: number, z: number, dx: number, dy: number, dz: number, v: number, what?: 'wall' | 'post' | 'car' | 'prop', /** paint of the other car */ tint?: THREE.Color): number;
  /** something slides along it: long scratches. k 0..1 */ scrape(x: number, y: number, z: number, dx: number, dz: number, k: number, tint?: THREE.Color): void; /** a person strikes it at this world point, (nx, ny, nz) = the way the skin gives, v m/s straight in: a dent in the sheet, a cobweb in the windscreen */ thump?(x: number, y: number, z: number, nx: number, ny: number, nz: number, v: number, /** run down head on: the marks of a whole body */ whole?: boolean): void; readonly paintColor: THREE.Color;
  /** 0 new .. 1 wreck */ readonly damage: number; repair(): void;
  /** true = first person: cabin at full detail with driver's arms, no driver's head in the way */ inside(on: boolean): void;
  /** world place of the driver's eyes now */ eye(out: THREE.Vector3): THREE.Vector3;
  repaint(p: string | Paint): void; /** text on the centre screen (street, song) */ screen(d: { street?: string; song?: string; heading?: number }): void;
  remove(): void;
}
export interface FleetOpts { /** sRGB hex; a likely colour is chosen from `seed` when missing */ paint?: number; seed?: number; /** somebody inside (default: true unless parked) */ driver?: boolean; parked?: boolean; dirt?: number; /** where it will stand: no other of its sort nearby then has the same colour */ at?: [number, number] }
export interface FleetHandle {
  readonly type: FleetType; readonly spec: CarSpec;
  /** once a frame while it moves; a parked car needs it once. y = the road under it; steer = front wheels; wheelAngle = turned angle of the wheels (rad); lights = LIGHT bits */
  set(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, steer: number, wheelAngle: number, lights: number): void;
  /** the body on its springs (rad), optional */ lean(pitch: number, roll: number): void;
  /** a blow at a world point like CarView.hit; all blows add up */ hit(x: number, y: number, z: number, dx: number, dy: number, dz: number, v: number, what?: 'wall' | 'post' | 'car' | 'prop', tint?: THREE.Color): number;
  scrape(x: number, y: number, z: number, dx: number, dz: number, k: number, tint?: THREE.Color): void; /** see CarView.thump */ thump(x: number, y: number, z: number, nx: number, ny: number, nz: number, v: number, whole?: boolean): void; readonly paintColor: THREE.Color; /** 0 new .. 1 wreck */ readonly damage: number;
  remove(): void;
}
export interface Fleet { add(type: FleetType, o?: FleetOpts): FleetHandle; readonly count: number; /** how often each sort is seen on Miami's streets: pick(random 0..1, parked?, zone?) */ pick(r: number, parked?: boolean, zone?: string): FleetType; /** t, or another sort when one like it already stands or drives near (x, z): rare cars 75 m apart, common ones 42 m; `fits` says which sorts have room there */ vary(t: FleetType, x: number, z: number, r: number, parked?: boolean, zone?: string, fits?: (t: FleetType) => boolean): FleetType }
export interface CarsApi { make(id: HeroId, o?: CarOpts): CarView; fleet: Fleet; SPECS: typeof SPECS; PAINTS: typeof PAINTS; LIGHT: typeof LIGHT; heroes: HeroId[] }
