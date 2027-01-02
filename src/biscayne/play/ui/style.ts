import '@fontsource/barlow-condensed/latin-700.css'; /* (not for the screens: the banners behind the aeroplanes are written in it, props/fliers.ts) */
import { sheet } from './skin';
/** What lies under every screen: the box of the page, the black between two places, the frame of the instruments. Colours and typefaces: skin.ts; the parts of the full screens: kit.ts; every screen brings its own rules */
const CSS = `
#ui{font:400 16px/1.35 var(--text);color:var(--white);-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none;overflow:hidden} #ui *{box-sizing:border-box}
#ui button,#ui input{font:inherit;color:inherit} #ui button{background:none;border:0;padding:0;cursor:pointer;text-align:left;touch-action:manipulation} #ui a:focus-visible,#ui button:focus-visible{outline:2px solid #ff94c4;outline-offset:3px}
.bb-black{position:absolute;inset:0;background:#0a090d;opacity:0;pointer-events:none;z-index:25}
.bb-hud{position:absolute;inset:0;transition:opacity .3s} .bb-hud.off{opacity:0} .bb-hud,.bb-hud *{pointer-events:none}
@media (prefers-reduced-motion:reduce){#ui *{transition-duration:.01s!important}}
`;
export function style() { sheet('style', CSS); }
/** a small way to make elements */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '', into?: Element): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; into?.append(e); return e; }
export const speedText = (v: number, u: 'mph' | 'kmh') => `${Math.round(v * (u === 'mph' ? 2.23694 : 3.6))} ${u === 'mph' ? 'mph' : 'km/h'}`;
export const clock = (h: number) => { const m = Math.round(h * 60) % 1440, a = Math.floor(m / 60); return `${(a + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${a < 12 ? 'AM' : 'PM'}`; };
