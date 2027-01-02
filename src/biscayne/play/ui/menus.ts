import type { Ctx } from '../../ctx';
import { GaragePage } from './garage';
import { fingers, hand, ICON, KEYS, kit, PAD, Prompts, relabel, screen, type Nav, type Page } from './kit';
import { Pause, TitlePage, type Entry } from './pause';
import { PhotoPage } from './photo';
import { hear, listen } from './progress';
import { SettingsPage } from './settings';
import { el } from './style';
import { sheet } from './skin';
/** The full screens: title, pause, settings, garage, photo studio, help, "are you sure" (map, brief and progress: bigmap.ts). This file only decides who is up and hands every press to that page:
 *  keyboard, gamepad and the prompts one can click all speak the same few words (`Nav`, kit.ts) */
const CSS = `
.h-list{position:absolute;left:calc(33 * var(--u));top:calc(177 * var(--u));width:calc(480 * var(--u))} #ui .h-list button{display:flex;align-items:center;width:100%;height:calc(72 * var(--u));padding:0 calc(17 * var(--u));font-size:calc(30 * var(--u))} .h-list button::after{content:'';position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,rgba(255,255,255,.28),transparent 96%)}
.h-text{position:absolute;left:max(calc(700 * var(--u)),44vw);right:calc(60 * var(--u));top:calc(188 * var(--u));max-width:calc(860 * var(--u))} .h-text .g-line{margin:calc(14 * var(--u)) 0 calc(30 * var(--u))} .h-text p{margin:0 0 calc(24 * var(--u));line-height:1.36} .h-text b{font-weight:500;color:#ffb4d5} .h-text a{color:inherit}
.bb-white{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:30}
@media (max-width:820px){.h-list{width:auto;right:calc(33 * var(--u))}.h-text{left:calc(35 * var(--u));top:calc(700 * var(--u))}}
`;
const HELP: [string, string[]][] = [
  ['Driving', ['W goes, S brakes and reverses, A and D steer, Space is the handbrake. On a gamepad the triggers go and brake.', 'Brake before the bend, not in it. If the car slides, steer where you want to go and ease off.', '<b>R</b> puts you back on the road with a mended car.']],
  ['On foot', ['<b>F</b> gets you out of the car and into it. WASD walks, Shift runs, Space climbs over low things and out of the water, <b>Z</b> strolls. Click once and the mouse turns the view; Escape gives it back.', '<b>E</b> uses what is before you: doors, the bed, the fridge, people who want to talk.', 'The car stays where you left it: a white sign on the map. The phone brings it, under Garage.']],
  ['Money and cars', ['The truck is yours. The other cars stand in the <b>Garage</b> with their prices. Errands, lifts, odd jobs, the purse of a sprint and pictures of the photo spots pay for them.', 'Sleep in your bed to choose the hour. The game is kept all the time.']],
  ['Cameras', ['<b>C</b> goes to the next view: near, medium and far behind the car, first person, windshield, hood, bumper and cinematic.', 'Hold <b>C</b> to jump into first person and back.', 'Hold the mouse button and move to look around. <b>V</b> looks back.']],
  ['Map and route', ['<b>M</b> opens the map. Put the ring on a place and set it as your destination: a line on the minimap leads you there and a card tells you every turn.', '<b>Drive there now</b> puts you there at once.', 'Dark parts of the map are districts where you have not been yet.']],
  ['Lifts', ['People who wave at the kerb need a lift. Stop beside them.', 'Some are in a hurry, some want a show, some want a quiet ride. The happier they are, the more they pay.']],
  ['Phone and radio', ['Tap the <b>up arrow</b> (up on the pad), or <b>P</b>, to take out your phone: arrows, Enter and Backspace move in it, WASD keeps driving. Maps, lifts, garage, camera, weather and messages are on it.', 'Tap <b>N</b> for the next station. Hold it to choose one, and to switch lamps, gearbox and handling.']],
  ['Street sprints', ['Drive to a flag on the map and press Enter. Get to the other end as fast as you can, any way you like.', 'Your best run drives with you as a ghost.']],
  ['Photo studio', ['<b>K</b> stops the world and lets the camera fly. Set the lens, the light and the weather, then take the picture. It is saved to your computer.', 'Eight photo spots are marked on the map.']],
  ['About', ['Biscayne is drawn from open data of the real Miami.', 'Map data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>. All sources stand under <a href="biscayne-credits.html" target="_blank" rel="noopener">Credits</a>.']],
];
class HelpPage implements Page {
  root; private list; private text; private at = 0; constructor(into: Element, private back: () => void) { this.root = screen('g-orchid2', into); const w = el('div', 'g-in', '', this.root); el('div', 's-title g-h', 'Help', w); this.list = el('div', 'h-list', '', w); this.text = el('div', 'h-text', '', w); HELP.forEach(([t], i) => { const b = el('button', 'g-bar', `<span>${t}</span>`, this.list); b.tabIndex = -1; b.onpointermove = b.onclick = () => { if (this.at !== i) this.go(i); }; }); new Prompts(w, (k) => this.nav(k)).set([['Back', 'back']]); this.go(0); }
  private go(i: number) { this.at = (i + HELP.length) % HELP.length; [...this.list.children].forEach((b, k) => b.classList.toggle('at', k === this.at)); const [t, l] = HELP[this.at]; this.text.innerHTML = `<div class="g-h">${t}</div><div class="g-line"></div>${l.map((q) => `<p>${q}</p>`).join('')}`; }
  nav(k: Nav) { if (k === 'up') this.go(this.at - 1); else if (k === 'down') this.go(this.at + 1); else if (k === 'back') this.back(); }
}
/** a question before something that cannot be taken back */
class Sure implements Page {
  root; private box; private at = 1; private yes: () => void = () => {}; up = false; constructor(into: Element) { this.root = screen('g-sure', into); this.box = el('div', 'box', '', this.root); }
  ask(t: string, text: string, yes: string, f: () => void) { this.yes = f; this.up = true; this.at = 1; this.box.innerHTML = '<div class="g-h"></div><p></p>'; this.box.children[0].textContent = t; this.box.children[1].textContent = text; this.root.setAttribute('role', 'alertdialog'); [yes, 'No, go back'].forEach((w, i) => { const b = el('button', 'g-bar', '<span></span>', this.box); b.firstElementChild!.textContent = w; b.onpointermove = () => { if (this.at !== i) { this.at = i; this.show(); } }; b.onclick = () => { this.at = i; this.nav('ok'); }; }); this.root.classList.add('on'); (this.root as any).inert = false; this.show(); }
  private show() { this.box.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('at', i === this.at); if (i === this.at) b.focus({ preventScroll: true }); }); }
  private close() { this.up = false; this.root.classList.remove('on'); (this.root as any).inert = true; }
  nav(k: Nav) { if (k === 'up' || k === 'down') { this.at = 1 - this.at; this.show(); } else if (k === 'back') this.close(); else if (k === 'ok') { this.close(); if (this.at === 0) this.yes(); } }
}
export class Menus {
  title; pause; set; gar; photo; help; sure; private white; private helpFrom: 'title' | 'pause' | null = null; private was = ''; private held = new Map<Nav, number>(); private fresh = true; private n = 0;
  constructor(private c: Ctx, private p: any, into: Element) {
    kit(into); sheet('menus', CSS); listen(p); const go = (s: string) => () => p.open(s), hub = (tab: number) => () => { p.bigmap?.start(tab, 'pause'); p.open('map'); }, E = (name: string, icon: string, go: () => void): Entry => ({ name, icon, go });
    this.title = new TitlePage(c, p, into, [E('Drive', ICON.drive, go('drive')), E('Garage', ICON.garage, go('garage')), E('Settings', ICON.settings, go('settings')), E('Help', ICON.help, () => this.showHelp('title'))]);
    this.pause = new Pause(c, p, into, [E('Map', ICON.map, hub(0)), E('Progress', ICON.progress, hub(2)), E('Garage', ICON.garage, go('garage')), E('Help', ICON.help, () => this.showHelp('pause')), E('Photo Studio', ICON.photo, go('photo')), E('Settings', ICON.settings, go('settings'))], () => this.extra(), () => p.open('drive'), go('photo'));
    this.set = new SettingsPage(c, p, into, (a, b, d, f) => this.sure.ask(a, b, d, f)); this.gar = new GaragePage(p, into, () => p.back()); this.photo = new PhotoPage(c, p, into, () => void this.shoot(), () => p.open('drive')); this.help = new HelpPage(into, () => this.showHelp(null)); this.sure = new Sure(into); this.white = el('div', 'bb-white', '', into);
    const take = p.keys.pressed.bind(p.keys); // full screens take their keys before the game does; whatever they do not know goes on to it
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || !this.page) return; relabel(false, into); const page = this.page, own = page.keys?.[e.code], k = own ?? KEYS[e.code]; if (e.target instanceof HTMLAnchorElement && k === 'ok') return; if (!k) { if (own === undefined && e.code === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); page.nav(e.shiftKey ? 'prev' : 'next'); } return; } e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && !['up', 'down', 'left', 'right'].includes(k)) return; page.nav(k); take(); /* (the same press must not also count for the drive that has just begun) */ }, { capture: true });
    // presses that mean something while driving must not leak into a page (a gamepad's shoulder is the map key there and a tab here)
    p.keys.pressed = () => { const l = take(); if (p.screen === 'drive') return l; const pad = hand.pad; return l.filter((a: string) => a === 'back' ? (this.page?.nav('back'), false) : !(pad && (a === 'map' || a === 'photo')) || a === 'map' && p.screen === 'drive'); };
    addEventListener('pointerdown', (e) => fingers(e.pointerType === 'touch', into), { capture: true }); c.on('screen', ({ screen }: any) => { this.show(screen); }); c.on('play:flash', () => this.flash(.5));
  }
  /** what can be done about the drive, on the right of the pause */
  private extra(): [string, () => void][] {
    const { p } = this, l: [string, () => void][] = [['Drive on', () => p.open('drive')]], run = p.fun.run; if (run) l.push(['Start the sprint again', () => p.sprint(run.s)], ['Give up the sprint', () => { p.fun.stop(); p.route = null; p.open('drive'); }]); else l.push(['Back on the road', () => { p.open('drive'); p.reset(); }]); for (const [t, go] of p.story?.skippable ?? []) l.push([t, () => this.sure.ask(`${t}?`, 'The people get what they wanted without you. You can go everywhere all the same.', 'Yes, skip it', () => { go(); p.open('drive'); })]); if (p.route && !run && !p.rides?.ride) l.push(['Remove destination', () => { p.setRoute(null); this.pause.begin(false); }]);
    l.push(['Leave to title', () => this.sure.ask('Leave to title?', run || p.rides?.ride ? 'What you are doing now is lost. Everything else is kept.' : 'Your progress is kept.', 'Leave', () => p.black(async () => { p.fun.stop(); if (p.home.decide()) await p.put(...p.home.drive()); else { const q = p.city.places[0]; await p.put(q.x, q.z, q.yaw, q.y); } p.open('title'); p.title.start(true); }))]); return l;
  }
  private showHelp(from: 'title' | 'pause' | null) { const back = this.helpFrom; this.helpFrom = from; this.up(this.help, !!from); this.up(from === 'title' || back === 'title' ? this.title : this.pause, !from); }
  private up(q: { root: HTMLElement }, on: boolean) { q.root.classList.toggle('on', on); (q.root as any).inert = !on; }
  private get page(): Page | null { const s = this.p.screen; if (this.sure.up) return this.sure; if (this.helpFrom) return this.help; return s === 'title' ? this.title : s === 'pause' ? this.pause : s === 'settings' ? this.set : s === 'garage' ? this.gar : s === 'photo' ? this.photo : s === 'map' ? this.p.bigmap ?? null : null; }
  show(s: string) {
    const was = this.was; if (s === was) return; this.was = s; this.fresh = true; if (this.helpFrom) { this.helpFrom = null; this.up(this.help, false); } for (const [k, e] of [['title', this.title], ['pause', this.pause], ['settings', this.set], ['garage', this.gar], ['photo', this.photo]] as [string, { root: HTMLElement }][]) this.up(e, k === s);
    this.since = performance.now(); this.c.sys.covered = false; if (s === 'pause') this.pause.begin(was === 'drive' || was === ''); else if (s === 'settings') this.set.begin(); else if (s === 'garage') this.gar.begin(); else if (s === 'photo') this.photo.begin(); if (s === 'drive' || s === 'title') this.p.bigmap?.start(0, 'drive');
  }
  /** pause, settings, map and progress hide the city: once they are up it need not be drawn, and the map moves smoothly */ private since = 0;
  update() {
    const p = this.p; if (!this.c.sys.covered && (p.screen === 'pause' || p.screen === 'settings' || p.screen === 'map') && !p.fade && performance.now() - this.since > 900) this.c.sys.covered = true; else if (this.c.sys.covered && p.fade) this.c.sys.covered = false; if (++this.n % 20 === 0) hear(p); const page = this.page, g = p.keys.pad as Gamepad | null; if (!page) { this.held.clear(); this.fresh = true; return; } if (p.screen !== 'map') page.update?.(1 / 60); if (!g) return;
    /* sticks and buttons: once when pressed, directions again and again while held. What was held when the page came up counts only after it was let go */ const now = performance.now(), on = new Set<Nav>(); for (const [b, k] of PAD) if (g.buttons[b]?.pressed) on.add(k); if (p.screen !== 'map' && p.screen !== 'photo') { const [x, y] = [g.axes[0], g.axes[1]]; if (y < -.6) on.add('up'); if (y > .6) on.add('down'); if (x < -.6) on.add('left'); if (x > .6) on.add('right'); } if (on.size) relabel(true, document.getElementById('ui')!);
    if (this.fresh) { this.fresh = false; for (const k of on) this.held.set(k, 1e15); } for (const k of [...this.held.keys()]) if (!on.has(k)) this.held.delete(k); for (const k of on) { const t = this.held.get(k); if (t === undefined) { this.held.set(k, now + 380); page.nav(k); if (this.page !== page) return; } else if (now > t && ['up', 'down', 'left', 'right'].includes(k)) { this.held.set(k, now + 95); page.nav(k); } }
  }
  flash(k = 1) { const w = this.white; w.style.transition = 'none'; w.style.opacity = String(k); requestAnimationFrame(() => requestAnimationFrame(() => { w.style.transition = 'opacity .45s'; w.style.opacity = '0'; })); }
  /** the canvas can only be read in the same frame it was drawn: this runs right after the drawing loop */
  async shoot() { const cv = this.c.renderer.domElement, out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height; await new Promise<void>((r) => requestAnimationFrame(() => { out.getContext('2d')!.drawImage(cv, 0, 0); r(); })); const b = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/jpeg', .95)); this.flash(.9); this.p.fun.photo(this.p.sim.x, this.p.sim.z); this.c.emit('play:shutter'); if (!b) return; (this as any).lastShot = b; this.c.emit('play:photo', { blob: b }); /* the phone keeps today's pictures */ const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `biscayne ${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
}
