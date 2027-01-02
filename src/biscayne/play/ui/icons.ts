/** The icons of all screens, drawn for this game on a field of 24 x 24. `icon('map')` gives an <svg> for the page (takes the colour of the text and 1em of its size), `stamp(...)` a small finished canvas for maps.
 *  A shape is filled (even-odd: what lies inside is a hole); with a third entry it is a line of that width */
type Shape = [d: string] | [d: string, line: number];
const L = 1.8, A = 2.6;
const SET = {
  map: [['M3.5 6.2 9 4v13.8L3.5 20zM9 4l6 2.2V20l-6-2.2M15 6.2 20.5 4v13.8L15 20', L]],
  camera: [['M3.5 8.2h4L9 5.5h6l1.500 2.700h4v10.800h-17z', L], ['M12 10a3.400 3.400 0 1 0 .01 0z', L]],
  settings: [['M6 3.500v4M6 12v8.500M12 3.500v9M12 17v3.500M18 3.500v2.500M18 10.500v10', L], ['M6 7.500a2.200 2.200 0 1 0 .01 0zM12 12.500a2.200 2.200 0 1 0 .01 0zM18 6a2.200 2.200 0 1 0 .01 0z', L]],
  help: [['M12 3a9 9 0 1 0 .01 0z', L], ['M9.400 9.700c.2-3.400 5.400-3.200 5.300-.2-.1 2-2.600 2-2.600 4.200', L], ['M12.100 15.700a1.150 1.150 0 1 0 .01 0z']],
  garage: [['M3 20.500V9.200L12 4l9 5.200v11.300h-3.200V11.600H6.200v8.900zM8 13.300h8v1.900H8zM8 17h8v1.900H8z']],
  phone: [['M7 2.800h10v18.400H7z', L], ['M10.300 18.300h3.400', L]],
  radio: [['M3.500 9h17v11h-17zM7 9 17 4', L], ['M8.500 11.700a2.700 2.700 0 1 0 .01 0z', L], ['M14.500 12.600h3.600M14.500 16.200h3.600', L]],
  music: [['M9 17.600V5.500l10-2v11.600', 2], ['M6.600 15a2.800 2.500 0 1 0 .01 0zM16.600 12.600a2.800 2.500 0 1 0 .01 0z']],
  car: [['M6.300 5.200h11.400l2.100 5.300 1.700 1.700v6.900h-3.300v-1.900H5.800v1.900H2.500v-6.900l1.700-1.700zM7.700 7.100l-1.300 3.500h11.200l-1.300-3.500zM6.300 12.700a1.400 1.400 0 1 0 .01 0zM17.700 12.700a1.400 1.400 0 1 0 .01 0z']],
  fuel: [['M4.500 3.500h9.500v8h1.300c1 0 1.700.7 1.700 1.700v4.200a1 1 0 0 0 2 0V10L16.500 7.500 17.800 6.200l3 3.100v8.100a2.800 2.800 0 0 1-5.600 0v-4.100H14v7.200H4.500zM6.500 5.500v4.200h5.500V5.500z']],
  engine: [['M8.500 4.800h7v1.900h-2.500v1.700h3.300l1.900 2.100h1.300V9h2.500v8.500h-2.500v-1.700h-1.500l-2.100 3.200H8.600l-2.400-2.500H4.700v-2.400H3.300v2.100H1.400V9.600h1.900v2.100h1.400V8.400h6.300V6.700H8.500z']],
  tyre: [['M12 2.800a9.200 9.200 0 1 0 .01 0zM12 7a5 5 0 1 1-.01 0z'], ['M12 9.800a2.200 2.200 0 1 0 .01 0z']],
  police: [['M12 2.500l2.300 1.700 2.900-.5 3 3-1.400 2.800.7 5.500c-1.200 3-4.200 5.200-7.500 6.500-3.300-1.300-6.300-3.500-7.500-6.500l.7-5.500-1.400-2.800 3-3 2.900.5zM12 7.300l-1.300 2.900-3.100.3 2.300 2.100-.7 3.100 2.800-1.600 2.800 1.600-.7-3.100 2.300-2.100-3.100-.3z']],
  pin: [['M12 2a7.400 7.400 0 0 0-7.400 7.400C4.600 14.600 12 22 12 22s7.400-7.400 7.400-12.600A7.400 7.400 0 0 0 12 2zM12 6.500a2.900 2.900 0 1 1-.01 0z']],
  known: [['M12 3a4 4 0 0 0-4 4c0 3 4 7.300 4 7.300S16 10 16 7a4 4 0 0 0-4-4zM12 5.500a1.500 1.500 0 1 1-.01 0z'], ['M8 14.200c-2.800.4-4.600 1.300-4.600 2.500 0 1.900 3.900 3.300 8.600 3.300s8.600-1.400 8.600-3.300c0-1.200-1.800-2.100-4.600-2.500', L]],
  home: [['M12 3 2.300 11.300l1.500 1.700L5 12v8.500h5V14.500h4v6h5V12l1.200 1 1.500-1.700z']],
  race: [['M4 2.500h2.200V21.500H4zM7.200 3.500H20.500V14H7.200zM7.200 3.500v3.500h3.300V3.500zM13.800 3.500v3.500h3.400V3.500zM10.500 7v3.500h3.300V7zM17.200 7v3.500h3.300V7zM7.200 10.500V14h3.300v-3.500zM13.800 10.500V14h3.400v-3.500z']],
  person: [['M12 3a4.200 4.200 0 1 0 .01 0zM4 21c0-5 3-7.800 8-7.800s8 2.800 8 7.800z']],
  hail: [['M10 3.200a3.300 3.300 0 1 0 .01 0zM3.500 21c0-6.200 1.700-10 6.200-10.300h2.200L17.600 4l2.400 1.900-4.900 6.400c.7 2.500 1 5.300 1 8.700z']],
  weather: [['M7.200 19.500a4.700 4.700 0 0 1-.5-9.350A6 6 0 0 1 18.200 11.500a4 4 0 0 1-.7 8z', L]],
  sun: [['M12 7.500a4.500 4.500 0 1 0 .01 0z', L], ['M12 1.800v2.400M12 19.800v2.400M1.800 12h2.400M19.800 12h2.400M4.800 4.800l1.700 1.700M17.500 17.500l1.700 1.700M4.800 19.200l1.700-1.700M17.500 6.500l1.700-1.700', L]],
  clock: [['M12 3a9 9 0 1 0 .01 0z', L], ['M12 7v5.300l3.600 2.200', L]],
  star: [['M12 1.800l2.900 7 7.500.6-5.700 4.900 1.800 7.300L12 17.700l-6.500 3.900 1.800-7.300-5.700-4.900 7.500-.6z']],
  lock: [['M7 10V7.500a5 5 0 0 1 10 0V10', 2.200], ['M4.800 10h14.400v11H4.800zM12 13a1.700 1.700 0 0 0-.8 3.200v2h1.600v-2A1.700 1.700 0 0 0 12 13z']],
  speedcam: [['M3 6h11.500v9H3zM15.500 8.500 21 5.500v10l-5.500-3zM6 16.200h5V21H6zM8.700 8a2.500 2.500 0 1 0 .01 0z']],
  place: [['M12 2.500 14.700 8l6.100.9-4.400 4.300 1 6.100L12 16.400l-5.400 2.900 1-6.100L3.200 8.900 9.300 8z', L]],
  photo: [['M3 7h4.300L9 4.500h6L16.700 7H21v12.500H3zM12 9a4 4 0 1 0 .01 0z']],
  wallet: [['M3 6h15.500v3H12.700a2.200 2.200 0 0 0-2.200 2.200v2.600A2.200 2.200 0 0 0 12.700 16h5.800v3H3zM12.700 10.500H21v4h-8.300z']],
  trophy: [['M7 3h10v2.200h4c.2 4.300-1.500 6.900-4.700 7.300-.7 1.400-1.700 2.300-3 2.700v2.600h3.500V21H7.200v-3.200h3.500v-2.600c-1.300-.4-2.300-1.300-3-2.700C4.500 12.100 2.800 9.500 3 5.200h4zM4.900 7c.2 1.700.9 2.900 2.200 3.400V7zM19.100 7h-2.200v3.400c1.300-.5 2-1.700 2.200-3.400z']],
  wrench: [['M20.700 6.700l-3.500 3.500-3.400-.9-.8-3.300 3.500-3.500a6 6 0 0 0-7.600 7.700L2.700 16.400a2.700 2.700 0 0 0 0 3.800l1.100 1.100a2.700 2.700 0 0 0 3.800 0l6.200-6.200a6 6 0 0 0 6.900-8.400z']],
  bolt: [['M14 2 4.500 13.500H11L9.500 22 19.500 9.700H13z']],
  light: [['M10.500 5.500C15 5.500 21 7 21 12s-6 6.500-10.500 6.500z', L], ['M7 6.500 2.500 7.800M7 10.200l-4.500 1M7 13.800l-4.500 1M7 17.500l-4.500 1.200', L]],
  message: [['M3 4h18v12.500H9.500L5 21v-4.500H3z', L]],
  check: [['M4.500 12.500l5 5 10-11', A]],
  cross: [['M6 6l12 12M18 6 6 18', A]],
  wedge: [['M12 2.500 19.500 21 12 16.800 4.500 21z']],
  // ---- the arrows of the turn card
  left: [['M18.500 20.500V11.500a3 3 0 0 0-3-3H7', A], ['M9.200 3.200 9.200 13.800 1.800 8.500z']],
  right: [['M5.500 20.500V11.500a3 3 0 0 1 3-3H17', A], ['M14.800 3.200 14.800 13.800 22.200 8.500z']],
  keepleft: [['M15.500 21V15.500L8 7.500', A], ['M5 3.700 13 4.800 6.100 11.500z']],
  keepright: [['M8.500 21V15.500L16 7.500', A], ['M19 3.700 11 4.800 17.900 11.500z']],
  straight: [['M12 21V8', A], ['M6.700 9.500 17.300 9.500 12 2z']],
  uturn: [['M18 21V9.500a5.300 5.300 0 0 0-10.600 0V14', A], ['M2.200 13 12.600 13 7.400 20.300z']],
  arrive: [['M12 2a7.400 7.400 0 0 0-7.400 7.400C4.600 14.600 12 22 12 22s7.400-7.400 7.400-12.600A7.400 7.400 0 0 0 12 2zM12 6.500a2.900 2.900 0 1 1-.01 0z']],
} satisfies Record<string, Shape[]>;
export type IconName = keyof typeof SET;
export const ICONS = Object.keys(SET) as IconName[];
/** markup for the page: as high as the letters beside it, in their colour */
export const icon = (n: IconName, cls = '') => `<svg class="g-icon ${cls}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" aria-hidden="true">${(SET[n] as Shape[]).map(([d, w]) => (w ? `<path d="${d}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`)).join('')}</svg>`;
/** draws it into a canvas: its field of 24 becomes `size`, middle at x, y */
export function paint(g: CanvasRenderingContext2D, n: IconName, x: number, y: number, size: number, colour: string) { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.fillStyle = g.strokeStyle = colour; g.lineCap = g.lineJoin = 'round'; for (const [d, w] of SET[n] as Shape[]) { const p = new Path2D(d); if (w) { g.lineWidth = w; g.stroke(p); } else g.fill(p, 'evenodd'); } g.restore(); }
/** What an icon on a map stands on: a round or square chip with a black rim, or nothing (a pin) */
export interface Chip { icon: IconName; ground?: string; ink?: string; shape?: 'round' | 'square' | 'bare'; /** black rim round a bare one */ rim?: string }
const kept = new Map<string, HTMLCanvasElement>();
/** a finished picture of it, `size` dots high (the rim comes on top), kept for the next time */
export function stamp(c: Chip, size: number): HTMLCanvasElement {
  const k = `${c.icon}|${c.ground}|${c.ink}|${c.shape}|${size}`, had = kept.get(k); if (had) return had; const pad = Math.ceil(size * .1) + 1, n = Math.ceil(size) + pad * 2, cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d')!, m = n / 2, r = size / 2;
  if (c.shape === 'bare') { g.save(); g.translate(m - r, m - r); g.scale(size / 24, size / 24); g.strokeStyle = c.rim ?? '#0b0b0d'; g.lineJoin = 'round'; for (const [d, w] of SET[c.icon] as Shape[]) { g.lineWidth = (w ?? 0) + 3; g.stroke(new Path2D(d)); } g.restore(); paint(g, c.icon, m, m, size, c.ground ?? '#fff'); }
  else { g.beginPath(); if (c.shape === 'round') g.arc(m, m, r, 0, 7); else g.roundRect(m - r, m - r, size, size, size * .22); g.fillStyle = c.ground ?? '#e9e9ef'; g.fill(); g.lineWidth = Math.max(1, size * .075); g.strokeStyle = '#0b0b0d'; g.stroke(); paint(g, c.icon, m, m, size * .74, c.ink ?? '#0b0b0d'); }
  if (kept.size > 90) kept.clear(); kept.set(k, cv); return cv;
}
