import { PAINTS, SPECS, type HeroId } from '../../cars/api';
import { saved } from '../save';
import { Prompts, screen, Tabs, type Nav, type Page } from './kit';
import { el, speedText } from './style';
import { sheet } from './skin';
/** The garage: the car on its deck in the bay is the picture (play/garage.ts); here is what it is called, what it can do, and its paint */
const CSS = `
.g-gar{pointer-events:none} .g-gar.on .p-panel,.g-gar.on .g-prompts,.g-gar.on .g-tabs{pointer-events:auto} .g-gar .p-panel{width:calc(620 * var(--u));background:linear-gradient(90deg,rgba(38,34,52,.93),rgba(40,36,54,.84) 62%,rgba(42,38,56,.0))}
.r-in{position:absolute;left:calc(33 * var(--u));top:calc(168 * var(--u));bottom:calc(34 * var(--u));width:calc(480 * var(--u));overflow:hidden auto;scrollbar-width:none} .r-in .mk{font-size:calc(27 * var(--u));color:rgba(249,249,249,.7)} .r-in h2{margin:calc(2 * var(--u)) 0 calc(22 * var(--u));font:800 calc(92 * var(--u))/.88 var(--head);letter-spacing:.004em;text-transform:uppercase}
.r-in dl{margin:0 0 calc(30 * var(--u));font-size:calc(26 * var(--u))} .r-in dl div{display:flex;justify-content:space-between;align-items:center;height:calc(50 * var(--u));position:relative} .r-in dl div::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,rgba(255,255,255,.28),transparent)} .r-in dt{color:rgba(249,249,249,.68)} .r-in dd{margin:0;font-weight:400;font-variant-numeric:tabular-nums}
.r-in .pt{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:calc(18 * var(--u))} .r-in .pt span:last-child{font-size:calc(26 * var(--u))} .r-sw{display:grid;grid-template-columns:repeat(8,1fr);gap:calc(10 * var(--u))} #ui .r-sw button{height:calc(50 * var(--u));transform:skewX(-7deg);box-shadow:inset 0 0 0 1px rgba(255,255,255,.22);position:relative} #ui .r-sw button.at{outline:calc(3 * var(--u)) solid #fff;outline-offset:calc(2 * var(--u))} #ui .r-sw button.my::after{content:'';position:absolute;right:0;top:0;border:calc(8 * var(--u)) solid;border-color:#fff #fff transparent transparent}
@media (max-width:700px){.g-gar .p-panel{width:58vw}.r-in{width:calc(58vw - 50 * var(--u))}.r-in h2{font-size:calc(66 * var(--u))}.r-sw{grid-template-columns:repeat(6,1fr)}}
`;
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0'), IDS = (Object.keys(SPECS) as HeroId[]).filter((k) => SPECS[k].kind === 'hero'), COLS = 8;
/** seconds from rest to 60 mph as measured by drive_test.mjs */ const T: Record<string, [number, string]> = { fulgor: [2.6, 'All four wheels'], marea: [2.7, 'Rear wheels'], brisa: [3.5, 'Rear wheels'] }, E: Record<string, string> = { v12: 'V12', v8tt: 'Twin-turbo V8', v8: 'V8' };
export class GaragePage implements Page {
  root; private tabs; private box; private at = 0; private keysOf = Object.keys(PAINTS); private sw: HTMLElement[] = []; private label!: HTMLElement; private prompts;
  constructor(private p: any, into: Element, private back: () => void) {
    sheet('garage', CSS); this.root = screen('g-gar', into); const w = el('div', 'g-in', '', this.root); w.style.cssText = 'position:absolute;inset:0'; const P = el('div', 'p-panel', '', w); el('div', 's-title g-h', 'Garage', w); this.box = el('div', 'r-in', '', P); this.tabs = new Tabs(w, IDS.map((k) => SPECS[k].name), (i) => { p.setCar(IDS[i]); this.show(); }); this.prompts = new Prompts(w, (k) => this.nav(k));
  }
  /** the car that is asked for: it may still be on its way */ private want(): HeroId { return this.p.wish || this.p.id; }
  private now() { const id = this.want(); return saved.paint[id] ?? ({ fulgor: 'arancio', marea: 'blu', brisa: 'celeste' } as any)[id]; }
  begin() { this.tabs.set(Math.max(0, IDS.indexOf(this.want()))); this.show(); }
  /** the car can also be changed from elsewhere */ update() { if (this.want() !== IDS[this.tabs.at]) this.begin(); }
  private show() {
    const id = IDS[this.tabs.at], s = SPECS[id], u = saved.settings.units, B = this.box, [t, d] = T[id] ?? [3, s.drive]; B.innerHTML = '<div class="mk"></div><h2></h2><dl></dl><div class="pt"><span class="g-h">Paint</span><span></span></div><div class="r-sw"></div>'; B.children[0].textContent = s.maker; B.children[1].textContent = s.name; const rows = [['Engine', E[s.engine] ?? s.engine], ['Power', `${Math.round(s.power[0] * 1.341)} hp`], ['Drive', d], [u === 'mph' ? '0 to 60 mph' : '0 to 100 km/h', `${(t + (u === 'mph' ? 0 : .1)).toFixed(1)} s`], ['Top speed', speedText(s.topSpeed, u)], ['Weight', u === 'mph' ? `${(Math.round(s.mass * 2.2046 / 10) * 10).toLocaleString('en-US')} lb` : `${s.mass.toLocaleString('en-US')} kg`]]; B.children[2].innerHTML = rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
    this.label = B.children[3].lastElementChild as HTMLElement; this.sw = this.keysOf.map((k, i) => { const c = PAINTS[k], b = el('button', '', '', B.children[4]), e = hex(c.edge ?? c.base), m = hex(c.base); b.tabIndex = -1; b.setAttribute('aria-label', c.name); b.style.background = c.kind === 'matt' ? m : `linear-gradient(104deg,rgba(255,255,255,.62) 0 9%,rgba(255,255,255,.12) 10% 22%,transparent 23%),linear-gradient(100deg,${m} 40%,${e})`; b.onpointerenter = () => { this.at = i; this.mark(); }; b.onclick = () => { this.at = i; this.paint(); }; return b; }); this.at = Math.max(0, this.keysOf.indexOf(this.now())); this.mark();
  }
  private mark() { const n = this.now(); this.sw.forEach((b, i) => { b.classList.toggle('at', i === this.at); b.classList.toggle('my', this.keysOf[i] === n); }); this.label.textContent = PAINTS[this.keysOf[this.at]]?.name ?? ''; this.prompts.set(this.keysOf[this.at] === n ? [['Drive this car', 'ok'], ['Back', 'back']] : [['Paint it', 'ok'], ['Drive this car', 'x'], ['Back', 'back']]); }
  private paint() { this.p.setCar(IDS[this.tabs.at], this.keysOf[this.at]); this.mark(); }
  nav(k: Nav) { const n = this.keysOf.length; if (k === 'prev') this.tabs.move(-1); else if (k === 'next') this.tabs.move(1); else if (k === 'left' || k === 'right') { this.at = (this.at + (k === 'left' ? -1 : 1) + n) % n; this.mark(); } else if (k === 'up' || k === 'down') { const q = this.at + (k === 'up' ? -COLS : COLS); if (q >= 0 && q < n) { this.at = q; this.mark(); } } else if (k === 'ok' && this.keysOf[this.at] !== this.now()) this.paint(); else if (k === 'ok' || k === 'x') this.p.open('drive'); else if (k === 'back') this.back(); }
}
