/**
 * Arenas and times of day. Seven arenas, the same pitch, walls and goals in all of them (the real game's
 * measurements, sim/arena.ts): the park, Neo Tokyo, Miami Keys, Jade Falls in the jungle, Mist Temple on its lake at sundown, Sunstone Coliseum in its garden by the sea, Coral Deep under the sea. The arena decides everything round the pitch and
 * how the pitch is dressed; the time decides the light (sun or floodlights, sky, fog, the image light,
 * bloom). It's always night in Neo Tokyo; it never snows in the jungle or on the island; under the sea there's one light and no weather.
 *
 * Colours are linear. Directions are in three's frame (y up); the sim's +y end (orange) is three's −z.
 */

import { underSky, type SkyPick } from './skies.ts';

export type TimeId = 'morning' | 'day' | 'sunset' | 'night';
export type MapId = 'park' | 'tokyo' | 'miami' | 'temple' | 'coliseum' | 'jungle' | 'reef';
export type WeatherId = 'clear' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow' | 'blizzard';
/** what a player picks: a weather, or a fresh roll of the dice every match */
export type WeatherPick = WeatherId | 'random' | 'dynamic';
/** a time of day as it's picked: one of them, a different one each match, or the light moving on through the match */
export type TimePick = TimeId | 'random' | 'dynamic';

export interface TimeLook {
  id: TimeId;
  name: string;
  /** 1 sunlit … 0 floodlit: every arena shader blends its day and night dressing by this */
  day: number;
  /** the floodlights are on (lamps blaze, beams in the haze) */
  floods: boolean;
  /** the key light (the sun, or the light rings at night): direction it comes from */
  keyDir: [number, number, number];
  /** where the sun is seen in the sky, if the light isn't to come from quite so low */
  sunAt?: [number, number, number];
  keyCol: [number, number, number];
  keyI: number;
  hemiSky: [number, number, number];
  hemiGround: [number, number, number];
  hemiI: number;
  fillCol: [number, number, number];
  fillI: number;
  fog: [number, number, number];
  fogDensity: number;
  envI: number;
  bloom: number;
  bloomThreshold: number;
  // the sky
  zenith: [number, number, number];
  horizon: [number, number, number];
  /** a band of colour just over the horizon (dawn, dusk, a city's glow) */
  glow: [number, number, number];
  sunCol: [number, number, number];
  /** the sun disc's brightness (0 = none) */
  disc: number;
  /** cloud cover 0…1 and the clouds' lit and shaded colours */
  cloud: number;
  cloudLit: [number, number, number];
  cloudShade: [number, number, number];
  stars: number;
  /** the weather it's been made over for (none: clear) */
  wx?: WeatherId;
  /** the photograph over it (none: a drawn sky) */
  sky?: SkyPick;
}

export interface MapLook {
  id: MapId;
  name: string;
  blurb: string;
  /** the one time of day it's ever (unset: whichever is picked) */
  always?: TimeId;
  /** what the pickers say instead of the times of day, and of the weathers (where there's no weather at all) */
  hours?: string;
  still?: string;
  /** too warm for snow: it falls as rain */
  warm?: boolean;
  /** 1 under the sea: its own sky, ground and air (see places.ts) */
  place?: 1;
  /** a seal of its own at the centre spot, in place of our name */
  seal?: 1;
  /** a neon city by night */
  city?: 1;
  /** the deck mirrors what stands round it */
  mirror?: boolean;
  /** how the arena itself is dressed: pitch, walls, glass, seats */
  theme: ArenaTheme;
  /** snow lying on everything (0…1: the weather's) */
  snow: number;
}

type C3 = [number, number, number];

/** an arena's own palette (linear colours, as lit by day; the shaders darken them for night) */
export interface ArenaTheme {
  /** the pitch's two mowing colours */
  pitchA: C3;
  pitchB: C3;
  /** how it's mown: 0 the coliseum's tartan (and its paths), 1 checks (with the park's painted markings), 2 diamonds (with the jungle's), 3 the temple's (its own: lanes, a key pattern round the middle), 4 swells (with the island's); 5: no
   * grass at all, the city's tarmac deck; 6 the drowned temple's tiles */
  pattern: number;
  /** the painted lines, and how much they glow (0 paint … 1 neon) */
  line: C3;
  lineGlow: number;
  /** the padded walls of the ramps */
  wall: C3;
  /** the glass tint */
  glass: C3;
  /** the seats */
  seat: C3;
  /** frost on the pitch's edges and snow in the aisles */
  frost: number;
  /** structure: roof, goal housings, frames */
  trim: C3;
  /** the swatch the menus show for it (css) */
  css: string;
}

const n3 = (x: number, y: number, z: number): [number, number, number] => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

export const TIMES: Record<TimeId, TimeLook> = {
  // low sun from the east over the blue end: long shadows, a cool haze, warm light
  morning: {
    id: 'morning',
    name: 'Morning',
    day: 0.9,
    floods: false,
    keyDir: n3(0.85, 0.3, 0.35),
    keyCol: [1.0, 0.86, 0.68],
    keyI: 3.2,
    hemiSky: [0.62, 0.74, 0.95],
    hemiGround: [0.3, 0.36, 0.22],
    hemiI: 0.36,
    fillCol: [0.6, 0.72, 1.0],
    fillI: 0.14,
    fog: [0.66, 0.72, 0.8],
    fogDensity: 0.00024,
    envI: 1.0,
    bloom: 0.5,
    bloomThreshold: 0.9,
    zenith: [0.13, 0.32, 0.8],
    horizon: [0.78, 0.8, 0.84],
    glow: [1.0, 0.78, 0.55],
    sunCol: [1.0, 0.82, 0.6],
    disc: 34,
    cloud: 0.42,
    cloudLit: [1.08, 0.96, 0.86],
    cloudShade: [0.55, 0.6, 0.72],
    stars: 0,
  },
  // a high summer sun, fair-weather cumulus
  day: {
    id: 'day',
    name: 'Afternoon',
    day: 1,
    floods: false,
    keyDir: n3(0.44, 1, 0.56),
    keyCol: [1.0, 0.94, 0.86],
    keyI: 3.5,
    hemiSky: [0.66, 0.78, 1.0],
    hemiGround: [0.25, 0.33, 0.17],
    hemiI: 0.3,
    fillCol: [0.62, 0.74, 1.0],
    fillI: 0.12,
    fog: [0.66, 0.76, 0.87],
    fogDensity: 0.00016,
    envI: 0.78,
    bloom: 0.42,
    bloomThreshold: 0.92,
    zenith: [0.09, 0.29, 0.86],
    horizon: [0.6, 0.76, 0.95],
    glow: [0.75, 0.82, 0.92],
    sunCol: [1.0, 0.92, 0.78],
    disc: 40,
    cloud: 0.62,
    cloudLit: [1.05, 1.04, 1.0],
    cloudShade: [0.62, 0.66, 0.74],
    stars: 0,
  },
  // the sun just over the orange end: gold light, a pink and violet sky, the floodlights coming on
  sunset: {
    id: 'sunset',
    name: 'Sunset',
    day: 0.55,
    floods: true,
    keyDir: n3(-0.15, 0.17, -1),
    keyCol: [1.0, 0.58, 0.3],
    keyI: 3.3,
    hemiSky: [0.55, 0.48, 0.68],
    hemiGround: [0.22, 0.18, 0.14],
    hemiI: 0.6,
    fillCol: [0.55, 0.62, 1.0],
    fillI: 0.25,
    fog: [0.62, 0.45, 0.42],
    fogDensity: 0.00036,
    envI: 1.1,
    bloom: 0.6,
    bloomThreshold: 0.85,
    zenith: [0.11, 0.09, 0.38],
    horizon: [1.0, 0.5, 0.36],
    glow: [1.0, 0.36, 0.3],
    sunCol: [1.0, 0.55, 0.25],
    disc: 26,
    cloud: 0.48,
    cloudLit: [1.45, 0.62, 0.5],
    cloudShade: [0.32, 0.24, 0.36],
    stars: 0.15,
  },
  // floodlit night under a deep sky
  night: {
    id: 'night',
    name: 'Night',
    day: 0,
    floods: true,
    keyDir: n3(0.25, 1, 0.35),
    keyCol: [0.95, 0.96, 1.0],
    keyI: 2.6,
    hemiSky: [0.56, 0.7, 1.0],
    hemiGround: [0.11, 0.23, 0.09],
    hemiI: 0.55,
    fillCol: [1.0, 0.88, 0.77],
    fillI: 0.7,
    fog: [0.04, 0.07, 0.16],
    fogDensity: 0.0009,
    envI: 0.75,
    bloom: 1.15,
    bloomThreshold: 0.78,
    zenith: [0.006, 0.012, 0.05],
    horizon: [0.06, 0.1, 0.25],
    glow: [0.25, 0.22, 0.35],
    sunCol: [0, 0, 0],
    disc: 0,
    cloud: 0.25,
    cloudLit: [0.1, 0.11, 0.16],
    cloudShade: [0.03, 0.035, 0.06],
    stars: 1,
  },
};

export const MAPS: Record<MapId, MapLook> = {
  park: {
    id: 'park',
    name: 'Poplar Park',
    blurb: 'Painted turf in the open air, tall poplars, the city and the mountains beyond',
    snow: 0,
    theme: {
      pitchA: [0.082, 0.235, 0.05],
      pitchB: [0.05, 0.155, 0.034],
      pattern: 1,
      line: [0.95, 0.96, 0.93],
      lineGlow: 0,
      wall: [0.46, 0.46, 0.45],
      glass: [0.08, 0.1, 0.12],
      seat: [0.1, 0.13, 0.16],
      frost: 0,
      trim: [0.72, 0.76, 0.76],
      css: '#6fb2d8 url(./boost/map_park.webp) center / cover',
    },
  },
  tokyo: {
    id: 'tokyo',
    name: 'Neo Tokyo',
    blurb: 'A wet black deck under the towers: neon, holograms, always night',
    always: 'night',
    hours: 'Always night here',
    city: 1,
    mirror: true,
    snow: 0,
    theme: {
      pitchA: [0.036, 0.039, 0.052],
      pitchB: [0.055, 0.058, 0.078],
      pattern: 5,
      line: [0.75, 0.9, 1.15],
      lineGlow: 0.85,
      wall: [0.15, 0.155, 0.18],
      glass: [0.04, 0.035, 0.09],
      seat: [0.05, 0.03, 0.09],
      frost: 0,
      trim: [0.16, 0.17, 0.24],
      css: '#2a0b4d url(./boost/map_tokyo.webp) center / cover',
    },
  },
  miami: {
    id: 'miami',
    name: 'Miami Keys',
    blurb: 'A sunny island in turquoise water: a marina, stilt houses, palms and a long bridge',
    warm: true,
    snow: 0,
    theme: {
      pitchA: [0.086, 0.242, 0.04],
      pitchB: [0.052, 0.168, 0.03],
      pattern: 4,
      line: [0.96, 0.95, 0.9],
      lineGlow: 0,
      wall: [0.54, 0.52, 0.46],
      glass: [0.05, 0.13, 0.14],
      seat: [0.05, 0.2, 0.22],
      frost: 0,
      trim: [0.74, 0.77, 0.73],
      css: '#39b7c4 url(./boost/map_miami.webp) center / cover',
    },
  },
  temple: {
    id: 'temple',
    name: 'Mist Temple',
    blurb: 'A stone island on a dark lake: pagodas, a gorge of waterfalls, peaks standing in pink mist',
    always: 'sunset',
    hours: 'Always sundown here',
    seal: 1,
    still: 'Still air: only the mist moves',
    snow: 0,
    theme: {
      pitchA: [0.066, 0.215, 0.15],
      pitchB: [0.05, 0.168, 0.128],
      pattern: 3,
      line: [0.9, 0.74, 0.92],
      lineGlow: 0.06,
      wall: [0.33, 0.285, 0.34],
      glass: [0.1, 0.06, 0.13],
      seat: [0.12, 0.08, 0.14],
      frost: 0,
      trim: [0.42, 0.34, 0.42],
      css: '#a3568f url(./boost/map_temple.webp) center / cover',
    },
  },
  coliseum: {
    id: 'coliseum',
    name: 'Sunstone Coliseum',
    blurb: 'A garden by the sea: tiers of arches under striped sails, red domes, fountains, stone paths across the grass',
    seal: 1,
    snow: 0,
    theme: {
      // (the second the pale one: the cut's own sheen falls on it)
      pitchA: [0.017, 0.08, 0.024],
      pitchB: [0.034, 0.138, 0.032],
      pattern: 0,
      line: [0.95, 0.92, 0.84],
      lineGlow: 0,
      wall: [0.95, 0.8, 0.63],
      glass: [0.06, 0.11, 0.15],
      seat: [0.2, 0.18, 0.16],
      frost: 0,
      trim: [0.74, 0.68, 0.58],
      css: '#7fb4d8 url(./boost/map_coliseum.webp) center / cover',
    },
  },
  jungle: {
    id: 'jungle',
    name: 'Jade Falls',
    blurb: 'A lost temple city in the rainforest: three waterfalls, giant trees, macaws overhead',
    warm: true,
    snow: 0,
    theme: {
      pitchA: [0.062, 0.205, 0.036],
      pitchB: [0.036, 0.132, 0.026],
      pattern: 2,
      line: [0.95, 0.95, 0.88],
      lineGlow: 0,
      wall: [0.34, 0.35, 0.28],
      glass: [0.05, 0.1, 0.075],
      seat: [0.13, 0.11, 0.06],
      frost: 0,
      trim: [0.5, 0.43, 0.28],
      css: '#1f5a3a url(./boost/map_jungle.webp) center / cover',
    },
  },
  reef: {
    id: 'reef',
    name: 'Coral Deep',
    blurb: 'A drowned temple city on the sea floor: whales, coral, light from far above',
    always: 'day',
    hours: 'One light, far above',
    still: 'No weather down here',
    place: 1,
    snow: 0,
    theme: {
      pitchA: [0.215, 0.178, 0.125],
      pitchB: [0.15, 0.13, 0.1],
      pattern: 6,
      line: [0.95, 0.97, 0.9],
      lineGlow: 0.3,
      wall: [0.33, 0.35, 0.34],
      glass: [0.02, 0.12, 0.15],
      seat: [0.1, 0.16, 0.16],
      frost: 0,
      trim: [0.5, 0.62, 0.56],
      css: '#04495c url(./boost/map_reef.webp) center / cover',
    },
  },
};

type C3m = [number, number, number];
const mix3 = (a: C3m, b: C3m, k: number): C3m => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** the time of day an arena is really played at (the city: night, whatever's picked) */
export const timeFor = (map: MapLook, t: TimeLook): TimeLook => (map.always ? TIMES[map.always] : t);

/** the light an arena actually gets at a time: over the city the night sky is violet with its glow,
 * low cloud lit from underneath, the air thick with it */
export function lookFor(t: TimeLook, map: MapLook): TimeLook {
  if (map.id === 'tokyo') {
    const c: TimeLook = {
      ...t,
      keyCol: [0.84, 0.88, 1.0],
      keyI: 2.3,
      hemiSky: [0.5, 0.45, 1.0],
      hemiGround: [0.32, 0.12, 0.3],
      hemiI: 0.7,
      fillCol: [1.0, 0.5, 0.85],
      fillI: 0.7,
      fog: [0.034, 0.024, 0.085],
      fogDensity: 0.0012,
      envI: 0.85,
      bloom: 0.95,
      bloomThreshold: 0.82,
      zenith: [0.006, 0.008, 0.036],
      horizon: [0.1, 0.042, 0.19],
      glow: [0.42, 0.12, 0.42],
      cloud: 0.55,
      cloudLit: [0.17, 0.07, 0.22],
      cloudShade: [0.018, 0.014, 0.046],
      stars: 0.22,
    };
    if (map.theme.frost <= 0.5) return c;
    return { ...c, hemiSky: [0.55, 0.55, 1.0], hemiI: 0.62, fog: [0.07, 0.06, 0.15], fogDensity: 0.0026, cloud: 0.7, stars: 0 };
  }
  if (map.id === 'miami') {
    // sea air: a deep clear blue over a pale bright horizon, high white cloud, light thrown back up off the sand; at
    // sundown pink and violet over gold
    const lit = t.day > 0.7, dusk = t.id === 'sunset';
    return {
      ...t,
      keyDir: t.id === 'day' ? n3(-0.56, 0.72, -0.5) : t.id === 'morning' ? n3(0.8, 0.42, -0.4) : t.keyDir,
      keyCol: t.id === 'day' ? [1.0, 0.95, 0.85] : t.keyCol,
      keyI: t.keyI * (lit ? 1.08 : 1),
      hemiGround: mix3(t.hemiGround, lit ? [0.44, 0.42, 0.32] : dusk ? [0.4, 0.26, 0.24] : [0.12, 0.18, 0.2], 0.55),
      zenith: t.id === 'day' ? [0.045, 0.235, 0.82] : dusk ? [0.13, 0.08, 0.42] : t.zenith,
      horizon: lit ? mix3(t.horizon, [0.66, 0.85, 0.95], 0.6) : dusk ? [1.0, 0.44, 0.4] : t.horizon,
      glow: dusk ? [1.0, 0.3, 0.42] : t.glow,
      fog: lit ? mix3(t.fog, [0.62, 0.8, 0.89], 0.65) : dusk ? [0.74, 0.44, 0.46] : t.fog,
      cloud: t.id === 'day' ? 0.52 : t.cloud,
      cloudLit: dusk ? [1.5, 0.56, 0.56] : t.cloudLit,
      cloudShade: dusk ? [0.36, 0.2, 0.4] : t.cloudShade,
    };
  }
  if (map.id === 'jungle') {
    // the same sky through warm wet air: mist in the distance, the light bounced up green off the leaves
    const mist = mix3(t.fog, t.day > 0.7 ? [0.62, 0.74, 0.66] : t.day > 0.25 ? [0.74, 0.5, 0.36] : [0.03, 0.1, 0.11], 0.6);
    return {
      ...t,
      keyDir: t.id === 'day' ? n3(-0.56, 0.86, 0.46) : t.id === 'morning' ? n3(-0.85, 0.42, 0.4) : t.keyDir,
      keyI: t.keyI * 1.04,
      hemiGround: mix3(t.hemiGround, t.day > 0.25 ? [0.2, 0.33, 0.1] : [0.08, 0.3, 0.2], 0.6),
      fog: mist,
      fogDensity: t.fogDensity * 1.25,
      horizon: mix3(t.horizon, mist, 0.35),
      cloud: Math.min(1, t.cloud * 1.08),
    };
  }
  if (map.id === 'coliseum') {
    // the sun over the stands' blue shoulder: it falls full on the villa and the paths, and the seats look out of the shade
    const lit = t.day > 0.7, dusk = t.id === 'sunset';
    return {
      ...t,
      keyDir: t.id === 'day' ? n3(-0.5, 0.74, 0.44) : t.id === 'morning' ? n3(-0.74, 0.4, 0.5) : dusk ? n3(-0.5, 0.2, 0.86) : t.keyDir,
      keyCol: t.id === 'day' ? [1.0, 0.88, 0.7] : t.keyCol,
      keyI: t.keyI,
      hemiSky: lit ? [0.58, 0.74, 1.05] : t.hemiSky,
      hemiGround: mix3(t.hemiGround, lit ? [0.5, 0.4, 0.32] : dusk ? [0.42, 0.24, 0.2] : [0.14, 0.15, 0.2], 0.6),
      hemiI: t.hemiI * (lit ? 1.25 : 1),
      zenith: t.id === 'day' ? [0.05, 0.22, 0.74] : t.zenith,
      horizon: lit ? mix3(t.horizon, [0.62, 0.84, 0.98], 0.6) : t.horizon,
      fog: lit ? mix3(t.fog, [0.5, 0.74, 0.95], 0.75) : t.fog,
    };
  }
  if (map.id === 'temple') {
    // the sun nearly down over the open side: coral on everything that faces it, violet on all that doesn't
    return {
      ...t,
      name: 'Sundown',
      day: 0.5,
      keyDir: n3(0.98, 0.2, 0.03),
      sunAt: n3(0.998, 0.045, 0.035),
      keyCol: [1.0, 0.38, 0.38],
      keyI: 2.1,
      hemiSky: [0.56, 0.42, 1.0],
      hemiGround: [0.42, 0.17, 0.42],
      hemiI: 0.84,
      fillCol: [0.55, 0.35, 1.0],
      fillI: 0.6,
      fog: [0.42, 0.19, 0.4],
      fogDensity: 0.0003,
      envI: 1.0,
      bloom: 0.75,
      bloomThreshold: 0.82,
      zenith: [0.13, 0.05, 0.3],
      horizon: [0.95, 0.36, 0.45],
      glow: [1.0, 0.3, 0.36],
      sunCol: [1.0, 0.56, 0.5],
      disc: 3,
      cloudLit: [1.2, 0.4, 0.45],
      cloudShade: [0.3, 0.14, 0.36],
      stars: 0,
    };
  }
  if (map.id === 'reef') {
    // light come down through the sea: cool, soft, blue-green, the far things gone into it
    return {
      ...t,
      name: 'Deep water',
      day: 0.6,
      floods: true,
      keyDir: n3(0.22, 1, 0.25),
      keyCol: [0.9, 0.98, 1.0],
      keyI: 2.4,
      hemiSky: [0.3, 0.6, 0.86],
      hemiGround: [0.2, 0.32, 0.26],
      hemiI: 0.75,
      fillCol: [0.5, 0.9, 1.0],
      fillI: 0.5,
      fog: [0.004, 0.066, 0.125],
      fogDensity: 0.0014,
      envI: 0.6,
      bloom: 0.75,
      bloomThreshold: 0.86,
      zenith: [0.03, 0.33, 0.5],
      horizon: [0.004, 0.066, 0.125],
      glow: [0, 0, 0],
      sunCol: [0.6, 1.0, 1.0],
      disc: 0,
      cloud: 0,
      stars: 0,
    };
  }
  if (map.theme.frost > 0.5) return snowy(t);
  return t;
}

/** every time of day with snow coming down. Thicker cloud with the sun breaking through it,
 * the air full of snow (the mountains fade into it), the light softer and bounced up off the white ground,
 * and each time its own colour on the snow: pink-gold at dawn, bright silver by day, rose and amber at
 * dusk, deep blue under the floodlights at night */
function snowy(t: TimeLook): TimeLook {
  const by: Record<TimeId, Partial<TimeLook>> = {
    morning: {
      keyCol: [1.0, 0.8, 0.7],
      keyI: 2.2,
      hemiSky: [0.66, 0.72, 0.95],
      hemiGround: [0.62, 0.6, 0.66],
      hemiI: 0.8,
      fog: [0.76, 0.74, 0.84],
      fogDensity: 0.0024,
      zenith: [0.2, 0.3, 0.66],
      horizon: [0.9, 0.82, 0.86],
      glow: [1.0, 0.7, 0.62],
      disc: 10,
      cloud: 0.7,
      cloudLit: [1.15, 0.95, 0.92],
      cloudShade: [0.55, 0.56, 0.7],
    },
    day: {
      keyCol: [1.0, 0.97, 0.94],
      keyI: 2.15,
      hemiSky: [0.7, 0.8, 1.0],
      hemiGround: [0.6, 0.64, 0.7],
      hemiI: 0.85,
      fog: [0.78, 0.83, 0.91],
      fogDensity: 0.0022,
      zenith: [0.17, 0.34, 0.7],
      horizon: [0.8, 0.86, 0.95],
      glow: [0.85, 0.9, 0.98],
      disc: 12,
      cloud: 0.74,
      cloudLit: [1.08, 1.1, 1.14],
      cloudShade: [0.58, 0.63, 0.74],
    },
    sunset: {
      keyI: 2.3,
      hemiSky: [0.6, 0.5, 0.72],
      hemiGround: [0.5, 0.4, 0.46],
      hemiI: 0.75,
      fog: [0.66, 0.5, 0.56],
      fogDensity: 0.0022,
      cloud: 0.66,
      disc: 14,
    },
    night: {
      hemiSky: [0.5, 0.62, 1.0],
      hemiGround: [0.22, 0.26, 0.36],
      hemiI: 0.62,
      fog: [0.07, 0.1, 0.19],
      fogDensity: 0.0026,
      cloud: 0.6,
      cloudLit: [0.14, 0.16, 0.24],
      cloudShade: [0.04, 0.05, 0.09],
      stars: 0.35,
    },
  };
  return { ...t, ...by[t.id], envI: t.envI * 1.1 };
}

/**
 * Weather, over any arena and time.
 * - Cloudy: an even grey-white deck, the sun gone, soft light and no hard shadows; dry.
 * - Fog: the air itself thick and white (grey at night): the far stands fade out, the sun a pale disc
 *   through it, the floodlights' beams standing out solid in it.
 * - Rain: a grey deck, soft light, the floodlights on, the air thick with it and the pitch soaked,
 *   puddled and shining, spray off every wheel.
 * - A thunderstorm: all that heavier, near dark, wind-driven, with lightning.
 * - Snow: the arena under snow (the pitch, the aisles, the roof) with it coming down.
 * - A blizzard: snow driven sideways on a gale, a white-out over the far end.
 * In Neo Tokyo the rain is the city's own: every light in it twice, once in the wet.
 */
export const WEATHERS: Record<WeatherId, { id: WeatherId; name: string; blurb: string }> = {
  clear: { id: 'clear', name: 'Clear', blurb: 'The arena as it is' },
  cloudy: { id: 'cloudy', name: 'Cloudy', blurb: 'Overcast: soft, even light and no shadows' },
  fog: { id: 'fog', name: 'Fog', blurb: 'Thick fog: the far end fades out, the floodlights cut beams through it' },
  rain: { id: 'rain', name: 'Rain', blurb: 'A soaked, shining pitch under grey skies' },
  storm: { id: 'storm', name: 'Storm', blurb: 'A thunderstorm: driving rain, near dark, lightning' },
  snow: { id: 'snow', name: 'Snow', blurb: 'Snow on the pitch and coming down' },
  blizzard: { id: 'blizzard', name: 'Blizzard', blurb: 'Snow on a gale, driven sideways: a white-out' },
};
export const WEATHER_IDS = Object.keys(WEATHERS) as WeatherId[];
export const PICK_IDS: WeatherPick[] = ['dynamic', 'random', ...WEATHER_IDS];
export const asWeather = (v: unknown): WeatherId => (WEATHER_IDS.includes(v as WeatherId) ? (v as WeatherId) : 'clear');
export const asPick = (v: unknown): WeatherPick => (v === 'random' || v === 'dynamic' ? v : asWeather(v));

/** how often each weather comes up on a random roll: fair weather most, the wild ones now and then;
 * the park sees more sun, the city more rain */
const ODDS: Partial<Record<MapId, Record<WeatherId, number>>> = {
  park: { clear: 46, cloudy: 14, fog: 6, rain: 12, storm: 8, snow: 9, blizzard: 5 },
  tokyo: { clear: 42, cloudy: 6, fog: 7, rain: 26, storm: 9, snow: 8, blizzard: 2 },
  miami: { clear: 64, cloudy: 9, fog: 3, rain: 14, storm: 10, snow: 0, blizzard: 0 },
  jungle: { clear: 46, cloudy: 8, fog: 12, rain: 22, storm: 12, snow: 0, blizzard: 0 },
};
export function rollWeather(map: MapId = 'park', rnd = Math.random): WeatherId {
  const odds = ODDS[map];
  if (!odds) return 'clear';
  let r = rnd() * WEATHER_IDS.reduce((a, id) => a + odds[id], 0);
  for (const id of WEATHER_IDS) if ((r -= odds[id]) < 0) return id;
  return 'clear';
}

export const snowing = (w: WeatherId | undefined) => w === 'snow' || w === 'blizzard';
export const raining = (w: WeatherId | undefined) => w === 'rain' || w === 'storm';

/** a weather as it falls on an arena (none under the sea; in the jungle's heat and the island's, snow is rain) */
export const weatherIn = (map: MapLook, w: WeatherId): WeatherId => (map.still ? 'clear' : map.warm && snowing(w) ? (w === 'snow' ? 'rain' : 'storm') : w);

/** the arena dressed for the weather: under snow, the pitch and everything round it go white */
export function mapFor(map: MapLook, w: WeatherId): MapLook {
  return snowing(w) ? { ...map, snow: 1, theme: { ...map.theme, frost: 1 } } : map;
}

/** the light for a time, an arena and the weather */
export function lightFor(t: TimeLook, map: MapLook, w: WeatherId): TimeLook {
  return underSky(litBy(t, map, w), map);
}
function litBy(t: TimeLook, map: MapLook, w: WeatherId): TimeLook {
  const base = lookFor(timeFor(map, t), mapFor(map, w));
  if (w === 'clear' || w === 'snow') return { ...base, wx: w };
  const l = w === 'cloudy' ? overcast(base, 0) : w === 'fog' ? foggy(base, false) : w === 'blizzard' ? foggy(overcast(base, 0.6), true) : rainy(base, w === 'storm');
  if (!map.city) return l;
  // (the city lights its own weather: the cloud, the fog and the rain glow violet with it)
  const thick = w === 'fog' ? 0.0075 : w === 'blizzard' ? 0.007 : w === 'storm' ? 0.0036 : w === 'rain' ? 0.0024 : 0.0016;
  return { ...l, fog: mix3(base.fog, [0.09, 0.075, 0.17], w === 'fog' || w === 'blizzard' ? 0.8 : 0.25), fogDensity: thick, zenith: mix3(l.zenith, [0.03, 0.018, 0.07], 0.7), horizon: mix3(l.horizon, base.horizon, 0.7), cloudLit: [0.15, 0.075, 0.2], cloudShade: [0.025, 0.018, 0.055], glow: base.glow };
}

/** an overcast sky (g: how heavy, 0 a high white deck … 1 low and grey): the sun gone, the light soft
 * and even from the whole sky, no hard shadows */
function overcast(t: TimeLook, g: number): TimeLook {
  const lit = t.day > 0.25;
  const deck: C3m = lit ? mix3([0.72, 0.75, 0.8], [0.46, 0.49, 0.54], g) : mix3([0.07, 0.08, 0.1], [0.05, 0.055, 0.07], g);
  return {
    ...t,
    wx: 'cloudy',
    day: t.day * (0.92 - g * 0.1),
    floods: t.floods || t.day < 0.95 || g > 0.5,
    keyCol: mix3(t.keyCol, [0.9, 0.93, 1.0], 0.6),
    keyI: lit ? t.keyI * (0.42 - g * 0.12) : t.keyI,
    hemiSky: mix3(t.hemiSky, lit ? [0.78, 0.8, 0.84] : [0.3, 0.34, 0.45], 0.6),
    hemiI: t.hemiI * (lit ? 2.6 - g * 0.2 : 1.05),
    fillCol: mix3(t.fillCol, [0.8, 0.84, 0.95], 0.5),
    fillI: t.fillI * (lit ? 0.9 : 1),
    fog: lit ? mix3(t.fog, [0.66, 0.69, 0.73], 0.7) : t.fog,
    fogDensity: Math.max(t.fogDensity * 1.4, 0.0005),
    envI: t.envI * (lit ? 0.82 : 0.95),
    zenith: deck,
    horizon: mix3(deck, lit ? [0.8, 0.82, 0.85] : [0.1, 0.11, 0.14], 0.5),
    glow: mix3(t.glow, deck, 0.75),
    sunCol: mix3(t.sunCol, [0.85, 0.88, 0.95], 0.6),
    disc: 0,
    cloud: 1,
    cloudLit: lit ? mix3([0.9, 0.92, 0.96], [0.62, 0.65, 0.7], g) : mix3([0.13, 0.14, 0.18], [0.09, 0.1, 0.13], g),
    cloudShade: lit ? mix3([0.56, 0.6, 0.66], [0.34, 0.37, 0.42], g) : [0.03, 0.035, 0.045],
    stars: 0,
  };
}

/** fog (or a blizzard's white-out): the air thick and pale, the far end of the bowl fading out, the
 * sun (if it's up) a soft pale disc; at night the floodlights glare in it */
function foggy(t: TimeLook, blizzard: boolean): TimeLook {
  const lit = t.day > 0.25;
  // (at night the air glows with the floodlights it's full of)
  const air: C3m = lit ? (blizzard ? [0.74, 0.78, 0.84] : mix3([0.74, 0.76, 0.78], t.fog, 0.25)) : blizzard ? [0.16, 0.18, 0.22] : [0.19, 0.2, 0.215];
  return {
    ...t,
    wx: blizzard ? 'blizzard' : 'fog',
    day: t.day * 0.9,
    floods: true,
    keyCol: mix3(t.keyCol, [0.92, 0.94, 1.0], 0.5),
    keyI: lit ? t.keyI * (blizzard ? 0.36 : 0.55) : t.keyI * 0.92,
    hemiSky: mix3(t.hemiSky, lit ? air : [0.32, 0.35, 0.42], 0.7),
    hemiI: t.hemiI * (lit ? 2.3 : 1.1),
    fillI: t.fillI * 0.85,
    fog: air,
    // (thick, but the far end of the pitch still there to aim at)
    fogDensity: blizzard ? 0.0092 : lit ? 0.0082 : 0.0105,
    envI: t.envI * (lit ? 0.75 : 0.9),
    bloom: t.bloom + (lit ? 0.08 : 0.35),
    bloomThreshold: t.bloomThreshold - (lit ? 0.02 : 0.1),
    zenith: mix3(t.zenith, air, blizzard ? 0.82 : 0.7),
    horizon: air,
    glow: mix3(t.glow, air, 0.85),
    sunCol: mix3(t.sunCol, [1, 0.97, 0.9], 0.4),
    // (the sun seen through it: a pale, soft-edged disc, no glare)
    disc: lit && !blizzard ? Math.min(t.disc, 6) : 0,
    cloud: blizzard ? 1 : 0.15,
    cloudLit: mix3(t.cloudLit, air, 0.8),
    cloudShade: mix3(t.cloudShade, air, 0.75),
    stars: 0,
  };
}

/** rain (or a storm): the sun gone behind a low grey deck, the light flat and soft from the whole
 * sky, the floodlights on even by day, the far stands lost in the murk */
function rainy(t: TimeLook, storm: boolean): TimeLook {
  const d = t.day;
  const s = storm ? 1 : 0;
  const lit = d > 0.25;
  // (how much of the day's light gets through: a storm by day is a dusk)
  const k = storm ? 0.5 : 0.72;
  const grey = (c: C3m, g: C3m, a: number): C3m => mix3(c, g, a);
  const deck: C3m = lit ? mix3([0.52, 0.56, 0.62], [0.2, 0.22, 0.27], s) : mix3([0.06, 0.07, 0.09], [0.035, 0.04, 0.055], s);
  return {
    ...t,
    wx: storm ? 'storm' : 'rain',
    day: d * (storm ? 0.6 : 0.82),
    floods: true,
    keyCol: grey(t.keyCol, [0.82, 0.88, 1.0], 0.7),
    keyI: lit ? t.keyI * (storm ? 0.36 : 0.4) : t.keyI * (storm ? 0.88 : 0.95),
    hemiSky: grey(t.hemiSky, lit ? [0.62, 0.68, 0.78] : [0.3, 0.36, 0.5], 0.75),
    hemiGround: grey(t.hemiGround, [0.16, 0.19, 0.2], 0.6),
    hemiI: t.hemiI * (lit ? (storm ? 3.1 : 2.7) : 1.05),
    fillCol: grey(t.fillCol, [0.7, 0.78, 1.0], 0.5),
    fillI: t.fillI * (lit ? k * 1.2 : 1),
    fog: lit ? mix3([0.46, 0.5, 0.55], [0.17, 0.19, 0.23], s) : mix3([0.05, 0.06, 0.08], [0.03, 0.035, 0.05], s),
    // (the far stands through sheets of rain: properly murky, more so in a storm)
    fogDensity: Math.max(t.fogDensity, storm ? 0.0058 : 0.004),
    envI: t.envI * (lit ? k + 0.15 : 0.9),
    bloom: t.bloom + (storm ? 0.3 : 0.2),
    bloomThreshold: t.bloomThreshold - (lit ? 0.04 : 0.08),
    zenith: deck,
    horizon: mix3(deck, lit ? [0.62, 0.66, 0.7] : [0.1, 0.11, 0.14], 0.5),
    glow: mix3(t.glow, deck, 0.8),
    sunCol: mix3(t.sunCol, [0.7, 0.75, 0.85], 0.6),
    disc: 0,
    cloud: 1,
    cloudLit: lit ? mix3([0.7, 0.73, 0.78], [0.36, 0.38, 0.44], s) : mix3([0.12, 0.13, 0.17], [0.07, 0.075, 0.1], s),
    cloudShade: lit ? mix3([0.36, 0.39, 0.44], [0.1, 0.11, 0.14], s) : mix3([0.03, 0.035, 0.045], [0.015, 0.018, 0.025], s),
    stars: 0,
  };
}

export const MAP_IDS = Object.keys(MAPS) as MapId[];
export const TIME_IDS = Object.keys(TIMES) as TimeId[];
// (the castle under its cherry trees stood where the temple does: whoever had picked it gets this)
export const asMap = (v: unknown): MapId => (v === 'sakura' ? 'temple' : MAP_IDS.includes(v as MapId) ? (v as MapId) : 'park');
export const asTime = (v: unknown): TimeId => (TIME_IDS.includes(v as TimeId) ? (v as TimeId) : 'day');
export const TIME_PICKS: TimePick[] = ['dynamic', 'random', ...TIME_IDS];
export const asTimePick = (v: unknown): TimePick => (v === 'random' || v === 'dynamic' ? v : asTime(v));

/**
 * A match's sky from its first kickoff to its last second: the time it starts at and the one it ends at, the
 * weather it starts in and the one that comes over (from `at`, a share of the match, on). Rolled once a match, by
 * the host when it's online, and followed by the match clock, so everyone in it is under the same sky.
 */
export interface SkyPlan { t0: TimeId; t1: TimeId; w0: WeatherId; w1: WeatherId; at: number }
/** how long a change of weather takes, as a share of the match */
export const FRONT = 0.14;
const STARTS: [TimeId, number][] = [['morning', 28], ['day', 30], ['sunset', 28], ['night', 14]];
export const nextTime = (t: TimeId): TimeId => TIME_IDS[(TIME_IDS.indexOf(t) + 1) % TIME_IDS.length];
export function rollPlan(map: MapId, time: TimePick, weather: WeatherPick, rnd = Math.random, from?: TimeId, under?: WeatherId): SkyPlan {
  const m = MAPS[map];
  let t0: TimeId = time === 'random' || time === 'dynamic' ? (from ?? 'day') : time;
  if (!from && (time === 'random' || time === 'dynamic')) {
    let r = rnd() * 100;
    for (const [id, w] of STARTS) if ((r -= w) < 0) { t0 = id; break; }
  }
  if (m.always) t0 = m.always;
  const t1 = time === 'dynamic' && !m.always ? nextTime(t0) : t0;
  const w0 = weatherIn(m, weather === 'random' || weather === 'dynamic' ? (under ?? rollWeather(map, rnd)) : weather);
  let w1 = w0;
  if (weather === 'dynamic' && !m.still) {
    // (snow on the ground stays on the ground: it can only blow up into a blizzard, or a blizzard blow itself out)
    if (snowing(w0)) w1 = rnd() < 0.5 ? (w0 === 'snow' ? 'blizzard' : 'snow') : w0;
    else if (rnd() < 0.72) for (let k = 0; k < 12 && (w1 === w0 || snowing(w1)); k++) w1 = weatherIn(m, rollWeather(map, rnd));
    if (snowing(w1) !== snowing(w0)) w1 = w0;
  }
  // (kept clear of the middle of the match, where one time's sky gives way to the next's)
  return { t0, t1, w0, w1, at: rnd() < 0.55 ? 0.1 : 0.74 };
}
export const planMoves = (p: SkyPlan) => p.t0 !== p.t1 || p.w0 !== p.w1;
export function asPlan(v: unknown): SkyPlan | null {
  const p = v as SkyPlan | null | undefined;
  return p && TIME_IDS.includes(p.t0) && TIME_IDS.includes(p.t1) && WEATHER_IDS.includes(p.w0) && WEATHER_IDS.includes(p.w1) ? { t0: p.t0, t1: p.t1, w0: p.w0, w1: p.w1, at: Math.max(0, Math.min(0.86, Number(p.at) || 0)) } : null;
}
