import { ROOT } from '../bx';
import type { Ctx } from '../ctx';
import { meter } from '../packs';
import { inKeys } from './save';
import { sheet } from './ui/skin';
import { kit, MARK } from './ui/kit';
import { style } from './ui/style';
/** The first thing seen: a dark page, the mark lit by a light that runs round it, then large prints of the city that drift slowly, somebody standing before each (pictures of this game turned into prints by tools/biscayne/ui/poster.py). sys/hud.ts takes it away when the city is on the screen */
const WEIGHT: Record<string, number> = { ground: 3, water: .5, buildings: 2.5, props: 1.5, cars: 2, people: 3, traffic: .3, crowd: .3, player: 1, audio: .1, hud: .3 }, /** so many programs the graphics chip needs for the first picture (count them with tools/biscayne/programs.mjs): on a first visit they take longest of all */ PROGRAMS = 108;
const SAY: [string, string][] = [['ground', 'Laying the streets'], ['buildings', 'Raising the towers'], ['props', 'Planting the palms'], ['cars', 'Parking the cars'], ['people', 'Waking the city'], ['hud', 'Starting the engine']];
/** picture, where the person stands (share of the width), which way the band leans */ const PRINTS: [string, number, number][] = [['l1', .62, 1], ['l2', .665, -1], ['l3', .64, 1]], EACH = 6500;
const CSS = `
.bb-load{position:absolute;inset:0;background:#2c2a40;z-index:40;overflow:hidden;pointer-events:auto;color:#fff;font:300 calc(25 * var(--u))/1.3 var(--text);transition:opacity .55s linear} .bb-load.off{opacity:0;pointer-events:none}
.bb-load .mk{position:absolute;left:50%;top:50%;width:calc(150 * var(--u));transform:translate(-50%,-50%);transition:opacity .45s linear} .bb-load .mk .g-mark{width:100%;height:auto;overflow:visible} .bb-load .mk .g-mark path{stroke:#fff;animation:l-in 1.500s cubic-bezier(.3,.6,.3,1) both} .bb-load .mk .glow{position:absolute;inset:0;animation:l-glow 2.600s ease-in-out infinite} .bb-load .mk .glow .g-mark path{stroke:url(#bb-pink);stroke-width:6;filter:blur(5px);animation:none} .bb-load.pics .mk{opacity:0}
@keyframes l-in{from{stroke-dasharray:0 900;opacity:.2}to{stroke-dasharray:900 0;opacity:1}} @keyframes l-glow{0%,100%{opacity:.16}50%{opacity:1}}
.bb-load figure{position:absolute;inset:0;margin:0;opacity:0;transition:opacity .5s linear} .bb-load figure.on{opacity:1} .bb-load .band{position:absolute;inset:7.600% 0 8.200%;overflow:hidden;background:#4b3f66} .bb-load .a .band{clip-path:polygon(0 0,100% 4.500%,100% 100%,0 96.500%)} .bb-load .b .band{clip-path:polygon(0 4.500%,100% 0,100% 96.500%,0 100%)}
.bb-load img{position:absolute;display:block} .bb-load .band img{left:-4%;top:-4%;width:108%;height:108%;object-fit:cover;object-position:50% 60%} .bb-load .who{height:112%;top:2.500%;width:auto;transform:translateX(-50%)} .bb-load .on .band img{animation:l-far 9s linear both} .bb-load .on .who{animation:l-near 9s linear both} .bb-load .b.on .band img{animation-direction:reverse} .bb-load .b.on .who{animation-name:l-near2}
@keyframes l-far{from{transform:translateX(-1.300%) scale(1.02)}to{transform:translateX(1.300%) scale(1.045)}} @keyframes l-near{from{transform:translateX(-46%)}to{transform:translateX(-57%) scale(1.018)}} @keyframes l-near2{from{transform:translateX(-57%)}to{transform:translateX(-46%) scale(1.018)}}
.bb-load .in{position:absolute;right:calc(38 * var(--u));bottom:calc(25 * var(--u));display:flex;align-items:center;gap:calc(20 * var(--u))} .bb-load p{margin:0;color:rgba(255,255,255,.8)} .bb-load-bar{width:calc(190 * var(--u));height:max(2px,calc(3 * var(--u)));background:rgba(255,255,255,.2)} .bb-load-bar i{display:block;height:100%;background:#ff94c4;transform-origin:0 50%;transform:scaleX(0);transition:transform .35s ease-out}
@media (max-aspect-ratio:1/1){.bb-load .who{height:92%;top:20%}} @media (prefers-reduced-motion:reduce){.bb-load img,.bb-load .glow{animation:none!important}}
`;
const KEYS: [string, string][] = [['ground', 'Letting the tide in'], ['buildings', 'Straightening the porches'], ['props', 'Planting the mangroves'], ['cars', 'Talking to the truck'], ['people', 'Waking the neighbors'], ['hud', 'Looking for the key']];
export function start(c: Ctx) {
  const keys = inKeys(c.q), SAID = keys ? KEYS : SAY;
  style(); const ui = document.getElementById('ui')!; kit(ui); sheet('loading', CSS); const el = document.createElement('div'); el.className = 'bb-load'; el.setAttribute('role', 'status'); el.innerHTML = `<div class="mk"><div class="glow">${MARK}</div>${MARK}</div><div class="in"><p>${keys ? 'Key Largo, Florida' : 'Opening Miami'}</p><div class="bb-load-bar"><i></i></div></div>`; ui.append(el);
  const bar = el.querySelector<HTMLElement>('.bb-load-bar i')!, p = el.querySelector('p')!; let most = 0, parts = 0; const all = Object.values(WEIGHT).reduce((a, b) => a + b, 0), show = (k: number) => { if (k <= most) return; most = k; bar.style.transform = `scaleX(${most.toFixed(3)})`; };
  // one print after the other, the next only fetched when it is its turn; a short wait sees none but the mark
  const gone = () => !el.isConnected || el.classList.contains('off'), t0 = performance.now(), print = async (i: number): Promise<void> => {
    const [k, x, lean] = PRINTS[i % PRINTS.length], f = document.createElement('figure'); f.className = lean > 0 ? 'a' : 'b'; f.innerHTML = `<div class="band"><img alt="" src="${ROOT}ui/${k}.webp"></div><img class="who" alt="" src="${ROOT}ui/${k}_p.webp" style="left:${x * 100}%">`; const ims = [...f.querySelectorAll('img')]; const ok = await Promise.all(ims.map((m) => m.decode())).then(() => true, () => false); if (!ok || gone()) return; if (!i) await new Promise((r) => setTimeout(r, Math.max(0, 1900 - (performance.now() - t0)))); if (gone() || most > .97) return;
    const old = el.querySelector('figure.on'); if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 700); await new Promise((r) => setTimeout(r, 480)); } el.insertBefore(f, el.querySelector('.in')); el.classList.add('pics'); f.getBoundingClientRect(); f.classList.add('on'); setTimeout(() => { if (!gone()) void print(i + 1); }, EACH); }; void print(0);
  c.on('progress', (g: Record<string, number>) => { let sum = 0; for (const [k, w] of Object.entries(WEIGHT)) sum += w * (g['part:' + k] ? 1 : Math.min(.95, g[k] ?? 0)); parts = sum; const now = SAID.find(([k]) => !g['part:' + k]); if (now && p.textContent !== now[1]) p.textContent = now[1]; mix(); });
  /** what has come over the line, byte for byte; what has been made of it; the programs that are there */ const mix = () => { const s = c.sys.engine?.soon, made = s ? Math.min(1, (s.asked - s.pending - s.waiting) / PROGRAMS) : 1; show(.99 * (.28 * Math.min(1, meter.got / meter.want) + .34 * parts / all + .38 * made)); };
  const watch = setInterval(() => { mix(); if (!el.isConnected || document.body.dataset.ready) { show(1); clearInterval(watch); return; } if (parts > all - .01) p.textContent = 'Switching on the light'; }, 60);
  (c.sys as any).loading = el;
}
