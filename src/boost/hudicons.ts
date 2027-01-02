/**
 * The little pictures beside what happens in a match (a shot, a save, a goal…): shapes (`f`) with lines over them
 * (`l`), coloured by the page. All drawn here, in a box 64 wide.
 */
const f = (d: string) => `<path class="f" d="${d}"/>`;
const l = (d: string) => `<path class="l" d="${d}"/>`;
const n = (v: number) => v.toFixed(1);
const at = (x: number, y: number, r: number, a: number) => `${n(x + Math.sin(a) * r)} ${n(y - Math.cos(a) * r)}`;
const disc = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
/** a football: its middle patch, the seams out from it */
const ball = (x: number, y: number, r: number): string => {
  const A = [0, 1, 2, 3, 4].map((k) => (k * Math.PI * 2) / 5 + 0.25);
  const seams = A.map((a) => `M${at(x, y, r * 0.36, a)}L${at(x, y, r * 0.66, a)}M${at(x, y, r * 0.97, a - 0.34)}L${at(x, y, r * 0.66, a)}L${at(x, y, r * 0.97, a + 0.34)}`).join('');
  return f(disc(x, y, r)) + l(disc(x, y, r)) + l(`M${A.map((a) => at(x, y, r * 0.36, a)).join('L')}z${seams}`);
};
const star = (x: number, y: number, R: number, r: number, k: number, a0 = 0) => `M${Array.from({ length: k * 2 }, (_, i) => at(x, y, i % 2 ? r : R, a0 + (i * Math.PI) / k)).join('L')}z`;
const both = (d: string) => f(d) + l(d);
/** an open hand, fingers up, turned by `deg` */
const hand = (x: number, y: number, deg: number, k = 1): string =>
  `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${k})">${both('M-9 16C-13 10-16 3-19-2c-1.6-3 2.2-5.6 4.6-3L-9 1V-17c0-4 5.4-4 5.4 0v10V-21c0-4 5.4-4 5.4 0V-7V-19c0-4 5.4-4 5.4 0V-5V-13c0-3.800 5-3.800 5 0V4c0 6-2 9-4 12z')}${l('M-3.600-7V0M1.800-7V0M7.200-5V1')}</g>`;
const wing = (s: number) => both(`M${32 + s * 15} 30C${32 + s * 20} 18 ${32 + s * 27} 15 ${32 + s * 31} 15C${32 + s * 31} 20 ${32 + s * 29} 23 ${32 + s * 27} 25C${32 + s * 28} 29 ${32 + s * 26} 31 ${32 + s * 23} 32C${32 + s * 23} 36 ${32 + s * 20} 38 ${32 + s * 15} 38z`);
const halo = (y: number, rx: number) => `<ellipse class="f ring" cx="32" cy="${y}" rx="${rx}" ry="${n(rx * 0.27)}"/>`;
const chev = (x: number, y: number, s: number) => f(`M${x - 5 * s} ${y - 11}h${6 * s}l${8 * s} 11l${-8 * s} 11h${-6 * s}l${8 * s}-11z`);

const ICONS: Record<string, string> = {
  'Shot on goal': both('M25 45C17 38 12 30 9 21c4 3 6 4 8 5C12 18 8 11 6 3c8 4 13 9 17 14c0-4-1-7-2-10c8 5 14 11 19 19C52 30 57 36 57 44z') + ball(41, 43, 16.5),
  Goal: both(star(32, 32, 30, 19.5, 11)) + ball(32, 32, 15),
  Save: halo(9, 15) + ball(32, 39, 20),
  'Epic save': halo(9, 11) + wing(-1) + wing(1) + ball(32, 35, 15.5),
  Assist: hand(38, 35, 24, 1.12) + hand(26, 36, -12, 1.18),
  Demolition: both(disc(27, 39, 20)) + both('M36 19l9 9l4-4l-9-9z') + `<path class="l thick" d="M45 18C46 9 52 7 56 12"/>` + f(star(57, 17, 7.5, 3, 8)) + l('M15 36c1-5 4-8 9-10'),
  'Clear ball': both('M6 20l13-5l9 19l15 3c9 2 15 6 16 12l-37 7c-6 1-9-2-10-7z') + l('M24 53l35-7M30 36l-5 5M35 38l-4 5') + ball(47, 18, 13.5),
  'Center ball': chev(10, 32, 1) + chev(54, 32, -1) + ball(32, 32, 13),
  'Aerial goal': f('M32 38l15 11v7L32 45L17 56v-7z') + f('M32 50l11 8v5l-11-8l-11 8v-5z') + ball(32, 20, 16),
  'Long goal': f('M2 23h22v4H2zM8 31h16v4H8zM0 39h24v4H0z') + ball(43, 33, 17),
  'Bicycle goal': both('M32 3a29 29 0 1 1-27 19l7 2.500A21.500 21.500 0 1 0 32 10.500V17L19 7L32-3z') + ball(32, 32, 13),
  'Backwards goal': both('M58 54V30C58 15 48 8 36 8H20V0L4 13l16 13v-9h15c8 0 14 4 14 13v24z') + ball(25, 46, 14),
  'Turtle goal': both('M8 36C10 18 22 10 33 10s21 8 23 26z') + both('M52 30c6-4 11-1 11 4s-5 6-11 4z') + both('M14 38h10v9c-4 3-8 1-10-2zM40 38h10v7c-2 3-6 5-10 2z') + l('M20 36L26 22h12l6 14M26 22l-7-5M38 22l7-5'),
  'Overtime goal': both('M26 0h12v6H26z') + both(disc(32, 36, 25)) + l('M32 20v16l11 7M32 14v3M32 55v3M10 36h3M51 36h3'),
  'Hat trick': both('M17 10c10-4 20-4 30 0l-3 32H20z') + both('M4 44c8-4 14-4 16-4h24c2 0 8 0 16 4c-6 10-50 10-56 0z') + l('M19 32h26'),
  Playmaker: f('M8 46a9 9 0 1 0 .1 0zM8 50') + `<path class="l thick" d="M17 46C30 44 22 20 42 18"/>` + both('M38 7l20 9l-17 13z') + l('M44 42l12 12M56 42L44 54'),
  Savior: both('M32 2l24 8v18c0 16-10 27-24 34C18 55 8 44 8 28V10z') + ball(32, 29, 14),
  Extermination: both('M32 4C16 4 7 14 7 28c0 8 3 13 9 16v12h32V44c6-3 9-8 9-16C57 14 48 4 32 4z') + `<path class="h" d="${disc(21, 29, 6.5)}${disc(43, 29, 6.5)}M32 36l4 7h-8z"/>` + l('M25 56v-7M32 56v-7M39 56v-7'),
  'High five': hand(32, 38, 0, 1.3) + `<path class="l thick" d="M8 12l6 6M56 12l-6 6M4 30h7M60 30h-7"/>`,
  'Low five': hand(32, 26, 180, 1.3) + `<path class="l thick" d="M8 52l6-6M56 52l-6-6M4 34h7M60 34h-7"/>`,
  'Perfect hit': `<circle class="f ring" cx="32" cy="32" r="26"/>` + ball(32, 32, 16),
};
const MVP = both(star(32, 34, 28, 12, 5));

/** the picture for something that happened, as SVG (the goal's own, if it has none) */
export const statIcon = (what: string): string => `<svg class="ic" viewBox="-2 -4 68 70" aria-hidden="true">${what === 'MVP' ? MVP : (ICONS[what] ?? ICONS.Goal)}</svg>`;
export const STAT_ICONS = Object.keys(ICONS);
