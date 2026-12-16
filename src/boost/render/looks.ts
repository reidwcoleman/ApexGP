/**
 * Arenas and times of day. A match picks one of each; every combination works. The arena decides the
 * dressing around the same pitch (stands, roof, floodlights, what stands beyond the bowl, the grass);
 * the time decides the light (sun or floodlights, sky, fog, the image light, bloom).
 *
 * Colours are linear. Directions are in three's frame (y up); the sim's +y end (orange) is three's −z.
 */

export type TimeId = 'morning' | 'day' | 'sunset' | 'night';
export type MapId = 'apex' | 'alpine' | 'harbor' | 'meadow' | 'canyon' | 'reef';
export type WeatherId = 'clear' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow' | 'blizzard';
/** what a player picks: a weather, or a fresh roll of the dice every match */
export type WeatherPick = WeatherId | 'random';

export interface TimeLook {
  id: TimeId;
  name: string;
  /** 1 sunlit … 0 floodlit: every arena shader blends its day and night dressing by this */
  day: number;
  /** the floodlights are on (lamps blaze, beams in the haze) */
  floods: boolean;
  /** the key light (the sun, or the light rings at night): direction it comes from */
  keyDir: [number, number, number];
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
}

export interface MapLook {
  id: MapId;
  name: string;
  blurb: string;
  /** the canopy over the upper tier */
  roof: boolean;
  /** the stands: two tiers, or one low bank (the hills show over it) */
  tiers: 1 | 2;
  /** floodlights on the roof ring, or four masts at the corners */
  lights: 'ring' | 'masts';
  surround: 'none' | 'mountains' | 'city' | 'hills' | 'canyon' | 'ocean';
  /** how the arena itself is dressed: pitch, walls, glass, seats */
  theme: ArenaTheme;
  /** snow on the roof, the concourse and the tops of things */
  snow: number;
  /** the concourse and the backs of the stands (day colour) */
  concourse: number;
}

type C3 = [number, number, number];

/** an arena's own palette (linear colours, as lit by day; the shaders darken them for night) */
export interface ArenaTheme {
  /** the pitch's two mowing colours */
  pitchA: C3;
  pitchB: C3;
  /** how it's mown: 0 bands, 1 checks, 2 diamonds, 3 rings, 4 synthetic hex turf */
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
    keyDir: n3(0.85, 0.36, 0.35),
    keyCol: [1.0, 0.86, 0.68],
    keyI: 2.5,
    hemiSky: [0.62, 0.74, 0.95],
    hemiGround: [0.3, 0.36, 0.22],
    hemiI: 0.6,
    fillCol: [0.6, 0.72, 1.0],
    fillI: 0.45,
    fog: [0.66, 0.72, 0.8],
    fogDensity: 0.00024,
    envI: 0.6,
    bloom: 0.62,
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
    keyDir: n3(0.25, 1, 0.35),
    keyCol: [1.0, 0.94, 0.86],
    keyI: 2.7,
    hemiSky: [0.66, 0.78, 1.0],
    hemiGround: [0.25, 0.33, 0.17],
    hemiI: 0.55,
    fillCol: [0.62, 0.74, 1.0],
    fillI: 0.55,
    fog: [0.66, 0.76, 0.87],
    fogDensity: 0.00016,
    envI: 0.6,
    bloom: 0.55,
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
    keyI: 2.6,
    hemiSky: [0.55, 0.48, 0.68],
    hemiGround: [0.22, 0.18, 0.14],
    hemiI: 0.6,
    fillCol: [0.55, 0.62, 1.0],
    fillI: 0.6,
    fog: [0.62, 0.45, 0.42],
    fogDensity: 0.00036,
    envI: 0.65,
    bloom: 0.85,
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
  apex: {
    id: 'apex',
    name: 'Apex Stadium',
    blurb: 'The home bowl: two tiers under a canopy',
    roof: true,
    tiers: 2,
    lights: 'ring',
    surround: 'none',
    snow: 0,
    concourse: 0x2a2e36,
    theme: {
      pitchA: [0.07, 0.25, 0.05],
      pitchB: [0.04, 0.15, 0.03],
      pattern: 0,
      line: [0.92, 0.95, 1.0],
      lineGlow: 0.05,
      wall: [0.06, 0.065, 0.08],
      glass: [0.06, 0.075, 0.1],
      seat: [0.07, 0.075, 0.09],
      frost: 0,
      trim: [0.75, 0.77, 0.8],
      css: 'linear-gradient(160deg,#16306b 0%,#1d5a2a 55%,#0f2e14 100%)',
    },
  },
  alpine: {
    id: 'alpine',
    name: 'Frostpeak',
    blurb: 'Open to the sky, snow peaks all round',
    roof: false,
    tiers: 2,
    lights: 'masts',
    surround: 'mountains',
    snow: 1,
    concourse: 0x8a9098,
    theme: {
      pitchA: [0.085, 0.255, 0.07],
      pitchB: [0.055, 0.18, 0.052],
      pattern: 2,
      line: [0.85, 0.95, 1.1],
      lineGlow: 0.25,
      wall: [0.42, 0.47, 0.54],
      glass: [0.07, 0.1, 0.14],
      seat: [0.3, 0.36, 0.45],
      frost: 1,
      trim: [0.9, 0.92, 0.95],
      css: 'linear-gradient(160deg,#cfe3f5 0%,#7fa4c4 40%,#1d4d3c 100%)',
    },
  },
  harbor: {
    id: 'harbor',
    name: 'Neon Harbor',
    blurb: 'Neon turf on the waterfront, downtown over the roof',
    roof: true,
    tiers: 2,
    lights: 'ring',
    surround: 'city',
    snow: 0,
    concourse: 0x24262c,
    theme: {
      pitchA: [0.022, 0.045, 0.085],
      pitchB: [0.016, 0.032, 0.065],
      pattern: 4,
      line: [0.25, 0.95, 1.25],
      lineGlow: 1,
      wall: [0.035, 0.025, 0.07],
      glass: [0.07, 0.035, 0.12],
      seat: [0.05, 0.03, 0.09],
      frost: 0,
      trim: [0.18, 0.18, 0.24],
      css: 'linear-gradient(160deg,#2a0b4d 0%,#0b2a5c 50%,#06c2d9 100%)',
    },
  },
  meadow: {
    id: 'meadow',
    name: 'Greenvale Park',
    blurb: 'One low bank of seats, hills and woods beyond',
    roof: false,
    tiers: 1,
    lights: 'masts',
    surround: 'hills',
    snow: 0,
    concourse: 0x3a3d33,
    theme: {
      pitchA: [0.15, 0.34, 0.045],
      pitchB: [0.1, 0.26, 0.035],
      pattern: 1,
      line: [1.0, 0.97, 0.88],
      lineGlow: 0,
      wall: [0.14, 0.1, 0.065],
      glass: [0.06, 0.085, 0.07],
      seat: [0.05, 0.13, 0.06],
      frost: 0,
      trim: [0.62, 0.55, 0.44],
      css: 'linear-gradient(160deg,#8cc8f0 0%,#5f9a3a 50%,#2f5a1c 100%)',
    },
  },
  canyon: {
    id: 'canyon',
    name: 'Sunspire Canyon',
    blurb: 'A sandstone bowl among the red mesas',
    roof: false,
    tiers: 1,
    lights: 'masts',
    surround: 'canyon',
    snow: 0,
    concourse: 0x6b4a33,
    theme: {
      pitchA: [0.18, 0.26, 0.05],
      pitchB: [0.115, 0.165, 0.032],
      pattern: 3,
      line: [1.0, 0.93, 0.8],
      lineGlow: 0,
      wall: [0.32, 0.14, 0.07],
      glass: [0.1, 0.07, 0.05],
      seat: [0.3, 0.12, 0.05],
      frost: 0,
      trim: [0.72, 0.55, 0.38],
      css: 'linear-gradient(160deg,#f2b267 0%,#c2582a 45%,#5a2412 100%)',
    },
  },
  reef: {
    id: 'reef',
    name: 'Coral Deep',
    blurb: 'A glass bowl on the sea floor, reefs and fish all round',
    roof: false,
    tiers: 1,
    lights: 'masts',
    surround: 'ocean',
    snow: 0,
    concourse: 0x1c4450,
    theme: {
      pitchA: [0.075, 0.27, 0.1],
      pitchB: [0.045, 0.175, 0.075],
      pattern: 3,
      line: [0.45, 1.05, 1.15],
      lineGlow: 0.65,
      wall: [0.03, 0.13, 0.17],
      glass: [0.03, 0.12, 0.15],
      seat: [0.02, 0.2, 0.24],
      frost: 0,
      trim: [0.55, 0.8, 0.85],
      css: 'linear-gradient(180deg,#7ff0ff 0%,#0f86a8 38%,#04304a 100%)',
    },
  },
};

type C3m = [number, number, number];
const mix3 = (a: C3m, b: C3m, k: number): C3m => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** the light an arena actually gets at a time: on the sea floor the sun comes down steep through the
 * waves, the red is gone, and everything fades into deep blue-green water; elsewhere the time as is */
export function lookFor(t: TimeLook, map: MapLook): TimeLook {
  if (map.theme.frost > 0.5) return snowy(t);
  if (map.surround !== 'ocean') return t;
  const d = t.day;
  const warm = t.id === 'sunset' ? 0.35 : t.id === 'morning' ? 0.12 : 0;
  const fog = mix3(mix3([0.004, 0.025, 0.05], [0.03, 0.27, 0.36], d), [0.25, 0.2, 0.2], warm * 0.3);
  // (refracted at the surface: the light comes down steeper than the sun stands)
  const kd = n3(t.keyDir[0] * 0.35, Math.max(0.6, t.keyDir[1]) + 0.6, t.keyDir[2] * 0.35);
  const lit = d > 0.25;
  return {
    ...t,
    keyDir: t.floods && !lit ? t.keyDir : kd,
    keyCol: lit ? mix3([0.72, 0.97, 1.0], [1.0, 0.8, 0.6], warm) : mix3(t.keyCol, [0.75, 0.95, 1.0], 0.4),
    keyI: lit ? t.keyI * 1.0 : t.keyI,
    hemiSky: mix3([0.08, 0.3, 0.42], [0.3, 0.78, 0.92], d),
    hemiGround: [0.04, 0.16, 0.14],
    hemiI: t.hemiI * 1.15,
    fillCol: [0.35, 0.85, 0.95],
    fillI: t.fillI * 0.9,
    fog,
    fogDensity: lit ? 0.003 : 0.0042,
    envI: t.envI * 1.05,
    bloom: t.bloom + 0.25,
    bloomThreshold: t.bloomThreshold - 0.06,
    // the sky dome becomes the water: the surface's bright window overhead, the blue all round
    zenith: mix3(mix3([0.03, 0.1, 0.18], [0.75, 1.25, 1.3], d), [1.2, 0.85, 0.6], warm),
    horizon: fog,
    glow: [0, 0, 0],
    sunCol: mix3(lit ? [0.9, 1.0, 0.95] : [0.25, 0.35, 0.5], t.sunCol, warm),
    disc: lit ? 1 : 0.2,
    cloud: 0,
    stars: 0,
  };
}

/** Frostpeak: every time of day with snow coming down. Thicker cloud with the sun breaking through it,
 * the air full of snow (the peaks fade into it), the light softer and bounced up off the white ground,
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
 * Frostpeak always snows: rain there is heavy snow, a thunderstorm a blizzard with thunder. Under the
 * sea there's no weather.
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
export const PICK_IDS: WeatherPick[] = ['random', ...WEATHER_IDS];
export const asWeather = (v: unknown): WeatherId => (WEATHER_IDS.includes(v as WeatherId) ? (v as WeatherId) : 'clear');
export const asPick = (v: unknown): WeatherPick => (v === 'random' ? 'random' : asWeather(v));

/** how often each weather comes up on a random roll (fair weather most, the wild ones now and then),
 * per arena: the canyon's desert hardly ever sees snow */
const ODDS: Record<WeatherId, number> = { clear: 30, cloudy: 18, fog: 9, rain: 16, storm: 10, snow: 10, blizzard: 7 };
export function rollWeather(map?: MapId, rnd = Math.random): WeatherId {
  const w = WEATHER_IDS.map((id) => ODDS[id] * (map === 'canyon' && (id === 'snow' || id === 'blizzard' || id === 'fog') ? 0.25 : 1) * (map === 'alpine' && (id === 'snow' || id === 'blizzard') ? 2 : 1));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return WEATHER_IDS[i];
  return 'clear';
}

/** the weather an arena actually gets (none under the sea) */
export function weatherFor(map: MapLook, w: WeatherId): WeatherId {
  return map.surround === 'ocean' ? 'clear' : w;
}
export const snowing = (w: WeatherId | undefined) => w === 'snow' || w === 'blizzard';
export const raining = (w: WeatherId | undefined) => w === 'rain' || w === 'storm';

/** the arena dressed for the weather: under snow, the pitch, the aisles and the roof go white */
export function mapFor(map: MapLook, w: WeatherId): MapLook {
  if (!snowing(weatherFor(map, w)) || map.theme.frost > 0.5) return map;
  return { ...map, snow: 1, theme: { ...map.theme, frost: 1 } };
}

/** the light for a time, an arena and the weather */
export function lightFor(t: TimeLook, map: MapLook, w: WeatherId): TimeLook {
  const wx = weatherFor(map, w);
  const base = lookFor(t, mapFor(map, wx));
  const frosty = map.theme.frost > 0.5;
  if (wx === 'clear' || wx === 'snow') return { ...base, wx };
  if (wx === 'cloudy') return overcast(base, 0);
  if (wx === 'fog') return foggy(base, false);
  if (wx === 'blizzard') return foggy(overcast(base, 0.6), true);
  // (Frostpeak: its rain is heavy snow under a grey sky, its storm a blizzard with thunder)
  if (frosty) return wx === 'storm' ? { ...foggy(overcast(base, 0.7), true), wx } : { ...overcast(base, 0.4), wx };
  return rainy(base, wx === 'storm');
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
    hemiI: t.hemiI * (lit ? 1.55 - g * 0.15 : 1.05),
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
    hemiI: t.hemiI * (lit ? 1.45 : 1.1),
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
    keyI: lit ? t.keyI * (storm ? 0.28 : 0.45) : t.keyI * (storm ? 0.88 : 0.95),
    hemiSky: grey(t.hemiSky, lit ? [0.62, 0.68, 0.78] : [0.3, 0.36, 0.5], 0.75),
    hemiGround: grey(t.hemiGround, [0.16, 0.19, 0.2], 0.6),
    hemiI: t.hemiI * (lit ? (storm ? 1.0 : 1.35) : 1.05),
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
export const asMap = (v: unknown): MapId => (MAP_IDS.includes(v as MapId) ? (v as MapId) : 'apex');
export const asTime = (v: unknown): TimeId => (TIME_IDS.includes(v as TimeId) ? (v as TimeId) : 'day');
