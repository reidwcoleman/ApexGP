import '@fontsource/lexend/latin-300.css'; import '@fontsource/lexend/latin-400.css'; import '@fontsource/lexend/latin-500.css'; import '@fontsource/lexend/latin-600.css';
import '@fontsource/big-shoulders-display/latin-600.css'; import '@fontsource/big-shoulders-display/latin-700.css'; import '@fontsource/big-shoulders-display/latin-800.css'; import '@fontsource/big-shoulders-display/latin-900.css';
/** What all screens share: typefaces, colours, one unit of size, the chip of a key. Every screen adds its own rules with `sheet()` from its own file.
 *  Sizes are written for a picture 1920 x 1080 and scale with its height: `calc(33 * var(--u))` = 33 dots there. */
const BASE = `
#ui{--u:max(.62px,min(100vh / 1080,100vw / 1500));--text:'Lexend',system-ui,sans-serif;--head:'Big Shoulders Display','Barlow Condensed',sans-serif;
 --white:#f9f9f9;--black:#111;--night:#1e212a;--panel:#312e41;--glass:rgba(30,33,42,.92);--mint:#14f0d4;--day-mint:#62eccb;--pink:#ff8fc0;--rose:#f06ba8;--hot:#e8374a;--gold:#ffb020;--green:#3fc66b;--plum0:#41254b;--plum1:#5d3766;--plum2:#894784;--plum3:#b565a7;--hair2:rgba(249,249,249,.18);--dim2:rgba(249,249,249,.62)}
.g-head{font:700 calc(30 * var(--u))/1.05 var(--head);letter-spacing:.03em;text-transform:uppercase}
.g-key{display:inline-flex;align-items:center;justify-content:center;min-width:calc(28 * var(--u));height:calc(28 * var(--u));padding:0 calc(7 * var(--u));border-radius:calc(14 * var(--u));background:var(--white);color:var(--black);font:600 calc(16 * var(--u))/1 var(--text);box-shadow:0 0 0 calc(2 * var(--u)) var(--black)}
.g-pick{background:linear-gradient(100deg,#fff 0,#f4f4f5 52%,rgba(255,255,255,.35) 100%);color:var(--black);box-shadow:inset 0 0 0 1px rgba(255,255,255,.75)}
`;
let node: HTMLStyleElement | null = null; const have = new Set<string>();
/** adds the rules of one screen, once */
export function sheet(name: string, css: string) { if (!node) { node = document.createElement('style'); node.id = 'bb-skin'; document.head.append(node); node.textContent = BASE; } if (have.has(name)) return; have.add(name); node.textContent += css; }
/** a key or button before what it does, as at the lower right of every screen */
export const key = (k: string) => `<span class="g-key">${k}</span>`;
