/**
 * Who lives where. Every part of Coral Bay has its own people: who is on the street (by day, and after dark), the
 * colours they like, and how often they are out in twos and threes. Bodies are the Rocketbox people
 * (public/models/rocketbox); a name listed twice is seen twice as often. Anybody can turn up anywhere: one in six
 * is simply somebody from another part of town.
 */

export interface Cast {
  day: string[];
  night?: string[];
  /** shirt colours (people whose clothes are a uniform or a suit keep their own: PLAIN below) */
  dye: number[];
  /** 0..1: how often somebody is out with somebody else */
  company: number;
}

const OFFICE = ['Business_Female_01', 'Business_Female_02', 'Business_Male_02', 'Business_Male_05', 'Business_Male_06', 'Business_Male_07'];
const YOUNG = ['Female_Adult_03', 'Female_Adult_08', 'Female_Adult_17', 'Male_Adult_04', 'Male_Adult_09', 'Male_Adult_12', 'Male_Adult_17', 'Male_Adult_16'];
const ELDERS = ['Male_Adult_03', 'Male_Adult_13', 'Male_Adult_14', 'Male_Adult_02'];
const OUT = ['Female_Party_02', 'Female_Party_02', 'Female_Adult_03', 'Female_Adult_13', 'Business_Male_06', 'Male_Adult_08', 'Male_Adult_12', 'Male_Adult_04', 'Male_Adult_09'];
const FAMILY = ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_05', 'Female_Adult_17', 'Male_Adult_01', 'Male_Adult_02', 'Male_Adult_08', 'Male_Adult_13'];

const CANDY = [0xf4a7b9, 0x7fc8c4, 0xffffff, 0xffd23f, 0xff8a3d, 0xff5d8f, 0x8fd3ff, 0xc6f27b];
const SUN = [0xffffff, 0xf3e3c3, 0xd8262f, 0x1f6f4a, 0xffc21a, 0x2457c5, 0xe07a1f, 0xf0ede6];
const CITY = [0xe9e7e2, 0x1d2a3a, 0x111214, 0x8a8f96, 0x5a6b7a, 0xffffff];
const PLAINC = [0x3a7d44, 0x2457c5, 0xe9e7e2, 0x8a6a4a, 0xb7b2a4, 0x6b1f22, 0x1d2a3a, 0xf3e3c3];
const DARK = [0x111214, 0x6c5ce7, 0xff5d8f, 0xffffff, 0x0f9ba8, 0x8a2be2, 0xd8262f];

export const CAST: Record<string, Cast> = {
  // the strip: visitors and the people who dress for them
  deco: { day: [...YOUNG, 'Male_Adult_01', 'Female_Adult_01', 'Sports_Male_04', 'Sports_Female_02'], night: OUT, dye: CANDY, company: 0.55 },
  island: { day: [...FAMILY, 'Female_Adult_08', 'Sports_Female_02', 'Sports_Male_04', 'Male_Adult_15'], night: OUT, dye: CANDY, company: 0.45 },
  // offices by day; the ones who clean, guard and cook in them after that
  downtown: { day: [...OFFICE, ...OFFICE, 'Delivery_Male_01', 'Security_Male_01', 'Female_Adult_06', 'Male_Adult_17'], night: ['Security_Male_01', 'Business_Male_06', 'Chef_Female_01', 'Male_Adult_12', 'Female_Adult_13', 'Business_Female_01'], dye: CITY, company: 0.25 },
  // three generations on one pavement
  calle: { day: [...ELDERS, ...ELDERS, ...FAMILY, 'Female_Party_02', 'Wood_Male_01', 'Male_Adult_15', 'Male_Adult_04', 'Male_Adult_12', 'Chef_Female_01'], night: [...OUT, ...ELDERS, 'Female_Adult_17'], dye: SUN, company: 0.6 },
  suburb: { day: [...FAMILY, 'Gardener_Male_01', 'Female_Adult_06', 'Male_Adult_15', 'Medical_Female_01'], dye: PLAINC, company: 0.4 },
  grove: { day: [...FAMILY, 'Female_Adult_06', 'Male_Adult_04', 'Male_Adult_17', 'Wood_Male_01', 'Sports_Female_02', 'Medical_Female_01', 'Male_Adult_15'], dye: SUN, company: 0.5 },
  estate: { day: ['Business_Female_02', 'Male_Adult_03', 'Female_Adult_13', 'Gardener_Male_01', 'Sports_Male_04', 'Sports_Female_02'], dye: CITY, company: 0.3 },
  port: { day: ['Construction_Male_03', 'Construction_Male_07', 'Construction_Female_01', 'Wood_Male_01', 'Delivery_Male_01', 'Wood_Male_01'], night: ['Security_Male_01', 'Wood_Male_01', 'Construction_Male_03'], dye: PLAINC, company: 0.3 },
  airport: { day: [...FAMILY, ...OFFICE, 'Pilot_Female_02', 'Female_Adult_06', 'Security_Male_01', 'Male_Adult_17'], dye: CITY, company: 0.5 },
  key: { day: [...FAMILY, 'Wood_Male_01', 'Male_Adult_14', 'Female_Adult_17'], dye: CANDY, company: 0.45 },
  glades: { day: ['Wood_Male_01', 'Delivery_Male_01', 'Male_Adult_05', 'Male_Adult_14'], dye: PLAINC, company: 0.2 },
};
/** on the sand */
export const BEACHED = { men: ['Sports_Male_01', 'Sports_Male_01', 'Male_Adult_01', 'Sports_Male_04'], women: ['Sports_Female_01', 'Sports_Female_01', 'Sports_Female_02', 'Female_Adult_17'] };
export const BUILDERS = ['Construction_Male_03', 'Construction_Male_07', 'Construction_Female_01'];
/** their clothes are never dyed */
export const PLAIN = new Set([...OFFICE, ...BUILDERS, 'Chef_Female_01', 'Medical_Female_01', 'Security_Male_01', 'Sports_Male_01', 'Sports_Female_01', 'Gardener_Male_01', 'Delivery_Male_01', 'Pilot_Female_02', 'Female_Adult_06', 'Female_Party_02', 'Male_Adult_03', 'Male_Adult_13', 'Male_Adult_15']);
/** whose hair can be another colour: dark, and all of it hair (the fair ones, the caps and scarves keep what they have) */
const DYES = new Set(['Business_Female_01', 'Female_Adult_02', 'Female_Adult_03', 'Female_Adult_05', 'Female_Adult_08', 'Male_Adult_01', 'Male_Adult_05', 'Male_Adult_07', 'Male_Adult_08', 'Male_Adult_09', 'Male_Adult_10', 'Sports_Female_02']);
export const HATS = { has: (n: string) => !DYES.has(n) };
/** everybody the streets need, the ones seen most first */
export const EVERYBODY = [...new Set([...CAST.deco.day, ...CAST.calle.day, ...OFFICE, ...OUT, ...BEACHED.men, ...BEACHED.women, ...BUILDERS, ...Object.values(CAST).flatMap((c) => [...c.day, ...(c.night ?? [])])])];
export const isWoman = (n: string) => n.includes('Female');

/** who this is, here, now */
export function whoIsHere(zone: string, hour: number, have: (n: string) => boolean, r: () => number, sex?: 'man' | 'woman'): { name: string; dye: number } | null {
  const dark = hour >= 20 || hour < 5, keys = Object.keys(CAST);
  const c = CAST[r() < 0.17 ? keys[Math.floor(r() * keys.length)] : zone] ?? CAST.suburb;
  const here = CAST[zone] ?? c, list = (dark && c.night ? c.night : c.day).filter((n) => have(n) && (!sex || isWoman(n) === (sex === 'woman')));
  if (!list.length) return null;
  return { name: list[Math.floor(r() * list.length)], dye: here.dye[Math.floor(r() * here.dye.length)] };
}
