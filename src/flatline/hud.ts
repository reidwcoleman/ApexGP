import './hud.css';
import { BOOSTS, GUNS, PERKS, PULSE, type GunId, type PerkId } from './kit.ts';
import { CONTRACTS, PAINTS, type Progress } from './progress.ts';
import type { Sim } from './sim.ts';

/** Everything written on the glass: the heart, the gun, what was just done, and the menus. The heart's own trace is the one
 *  drawing in it, used again wherever it fits. */
export const saved = { get: (k: string, d: string) => { try { return localStorage.getItem('flatline.' + k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem('flatline.' + k, v); } catch { /* a private window */ } } };
export type Layout = 'mouse' | 'trackpad' | 'pad';
export interface Options { tier: number; sens: number; vol: number; music: number; fov: number; layout: 'mouse' | 'trackpad'; hard: number }
export interface Asks { play(): void; resume(): void; again(): void; menu(): void; onward(): void; pick(i: number): void; set(k: keyof Options, v: number | string): void; wear(k: 'gun' | 'paint', v: string): void }
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** one beat of a heart as its trace draws it, u 0..1 */
export function trace(u: number) {
  const g = (c: number, w: number, h: number) => h * Math.exp(-(((u - c) / w) ** 2));
  return g(0.2, 0.03, 0.12) + g(0.315, 0.0095, -0.16) + g(0.34, 0.0105, 1) + g(0.368, 0.0115, -0.3) + g(0.56, 0.05, 0.22);
}
export function still(c: HTMLCanvasElement, color: string, beats: number, w: number, h: number) {
  const k = Math.min(2, devicePixelRatio); c.width = w * k; c.height = h * k;
  const x = c.getContext('2d')!; x.scale(k, k); x.strokeStyle = color; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath();
  for (let i = 0; i <= w; i++) { const y = h * 0.74 - trace(((i / w) * beats) % 1) * h * 0.66; i ? x.lineTo(i, y) : x.moveTo(i, y); }
  x.stroke();
}
export const KEYS: Record<Layout, [string, string][]> = {
  mouse: [['W A S D', 'Run'], ['Space', 'Jump, again in the air, or off a wall'], ['Shift', 'Dash. Rounds pass through you'], ['E', 'Hook. Walls pull you, people come to you'], ['F', 'Kick, or finish anybody glowing blue'], ['C', 'Slide'], ['Q', 'Bullet time'], ['G', 'Grenade'], ['R', 'Reload'], ['1-7, wheel', 'Guns'], ['Right click', 'Aim']],
  trackpad: [['W A S D', 'Run'], ['Space', 'Shoot (so does a click)'], ['E', 'Jump, again in the air, or off a wall'], ['Shift', 'Dash. Rounds pass through you'], ['Z', 'Hook. Walls pull you, people come to you'], ['F', 'Kick, or finish anybody glowing blue'], ['C', 'Slide'], ['Q', 'Bullet time'], ['G', 'Grenade'], ['X', 'Aim, and stop aiming'], ['Arrows', 'Look round']],
  pad: [['Sticks', 'Run and look'], ['A', 'Jump'], ['LB', 'Dash'], ['RB', 'Hook. Walls pull you, people come to you'], ['Right stick in', 'Kick, or finish anybody glowing blue'], ['B', 'Slide'], ['Y', 'Bullet time'], ['LT RT', 'Aim and shoot'], ['X', 'Reload'], ['D-pad', 'Guns, grenade']],
};
const key = (l: Layout, what: string) => { const m: Record<string, [string, string, string]> = { jump: ['Space', 'E', 'A'], dash: ['Shift', 'Shift', 'LB'], slide: ['C', 'C', 'B'], kick: ['F', 'F', 'R3'], slow: ['Q', 'Q', 'Y'], hook: ['E', 'Z', 'RB'] }; return `<kbd>${m[what][l === 'mouse' ? 0 : l === 'trackpad' ? 1 : 2]}</kbd>`; };

export class Hud {
  private readonly root = document.getElementById('ui')!;
  private readonly q = <T extends Element = HTMLElement>(s: string) => this.root.querySelector(s) as T;
  private readonly hud: HTMLElement; private readonly screen: HTMLElement; private readonly pickEl: HTMLElement;
  private readonly ecg: CanvasRenderingContext2D; private readonly line: Float32Array;
  private readonly el: Record<string, HTMLElement>;
  private head = 0; private beat = 0; private last: Record<string, unknown> = {};
  layout: Layout = 'mouse';
  /** a beat of the heart, as it happens */ onBeat: (k: number) => void = () => {};
  constructor(private readonly asks: Asks, private readonly prog: Progress) {
    this.root.innerHTML = `<div class="hud" hidden>
      <div class="top"><div><b data-e="wave"></b><span data-e="left"></span></div><div><b data-e="score">0</b><span>Score</span></div></div>
      <div class="boss" data-e="boss" hidden><span data-e="bossn"></span><div class="bar"><i data-e="bossk"></i></div></div>
      <div class="cross" data-e="cross"><i class="h"></i><i class="h"></i><i class="v"></i><i class="v"></i><i class="d"></i></div>
      <div class="grab" data-e="grab"><i></i><i></i></div>
      <div class="fin" data-e="fin" hidden></div>
      <div class="ups" data-e="ups"></div>
      <div class="toast" data-e="toast"></div>
      <svg class="mark" data-e="mark" viewBox="0 0 32 32"><path d="M4 4l7 7M28 4l-7 7M4 28l7-7M28 28l-7-7"/></svg>
      ${[0, 1, 2].map(() => '<svg class="from" viewBox="0 0 260 260"><path d="M98 18a118 118 0 0 1 64 0"/></svg>').join('')}
      <div class="said" data-e="said"></div>
      <div class="tell" data-e="tell"></div>
      <div class="tip" data-e="tip" style="opacity:0"></div>
      <div class="stop" data-e="stop" hidden><b data-e="stopn"></b><span>Your heart has stopped. Kill someone.</span><svg preserveAspectRatio="none" viewBox="0 0 100 4"><line data-e="stopl" x1="0" y1="2" x2="100" y2="2"/></svg></div>
      <div class="heart" data-e="heart"><canvas></canvas><div class="row"><b data-e="beats">100</b><span class="pulse" data-e="pulse"></span><span class="x" data-e="x"></span></div><div class="bar"><i data-e="heartk"></i></div></div>
      <div class="gun"><div class="name" data-e="gun"></div><b data-e="mag"></b><span class="of" data-e="spare"></span><div class="kit"><div>Bullet time<span class="meter"><i data-e="rage"></i></span></div><div>Dash<u data-e="dash"></u></div><div>Grenades<u data-e="nades"></u></div></div></div>
    </div><div class="pick" hidden></div><div class="menu" hidden></div>`;
    this.hud = this.q('.hud'); this.screen = this.q('.menu'); this.pickEl = this.q('.pick');
    this.el = Object.fromEntries([...this.root.querySelectorAll<HTMLElement>('[data-e]')].map((e) => [e.dataset.e!, e]));
    const c = this.q<HTMLCanvasElement>('.heart canvas'), k = Math.min(2, devicePixelRatio);
    c.width = 344 * k; c.height = 72 * k; this.ecg = c.getContext('2d')!; this.ecg.scale(k, k); this.line = new Float32Array(344);
  }
  private put(k: string, v: string | number, how: (e: HTMLElement) => void) { if (this.last[k] === v) return; this.last[k] = v; how(this.el[k] ?? this.hud); }
  private text(k: string, v: string | number) { this.put(k, v, (e) => (e.textContent = String(v))); }
  private wide(k: string, v: number) { const r = Math.round(Math.max(0, Math.min(1, v)) * 200) / 200; this.put(k, r, (e) => (e.style.transform = `scaleX(${r})`)); }

  show(on: boolean) { this.hud.hidden = !on; if (on) { this.screen.hidden = true; this.last = {}; } }
  update(dt: number, s: Sim, spread: number, fov: number) {
    const p = s.p, g = p.guns[p.held]!, low = p.heart < 30, rank = Math.floor(s.pulse);
    this.text('beats', Math.ceil(p.heart)); this.wide('heartk', p.heart / p.max);
    this.put('low', String(low), () => this.hud.classList.toggle('low', low));
    this.text('pulse', PULSE[rank]); this.text('x', rank ? `+${rank * 7}% beats, x${1 + rank * 0.25} score` : 'Kill with style to raise it');
    this.text('wave', `Wave ${s.wave + 1}`); this.text('left', s.phase === 'fight' ? `${s.left} left` : 'Clear'); this.text('score', s.score.toLocaleString('en-US'));
    this.text('gun', GUNS[p.held].name); this.text('mag', p.reload > 0 ? '--' : p.over > 0 ? '\u221e' : g.mag); this.put('out', String(g.mag <= 3), () => this.el.mag.classList.toggle('out', g.mag <= 3)); this.text('spare', g.spare === Infinity ? '' : g.spare); this.put('blade', String(p.held === 'katana'), () => (this.el.mag.style.visibility = p.held === 'katana' ? 'hidden' : ''));
    this.wide('rage', p.rage / 100);
    this.put('dash', `${p.dashes}/${p.dashMax}`, (e) => (e.innerHTML = Array.from({ length: p.dashMax }, (_, i) => `<s class="${i < p.dashes ? 'on' : ''}"></s>`).join('')));
    this.put('nades', p.nades, (e) => (e.innerHTML = Array.from({ length: Math.max(2, p.nades) }, (_, i) => `<s class="${i < p.nades ? 'on' : ''}"></s>`).join('')));
    const boss = (s.ship && s.ship.dead < 0 ? s.ship : null) ?? s.foes.find((f) => f.kind === 'broker'); this.put('boss', String(!!boss), (e) => (e.hidden = !boss)); if (boss) { this.text('bossn', boss === s.ship ? 'The gunship' : 'The Broker'); this.wide('bossk', boss.hp / boss.max); }
    // power-ups, for as long as they last; and what the hook would take hold of
    const ups = ([['overdose', p.over], ['livewire', p.wire]] as const).filter(([, t]) => t > 0); this.put('ups', ups.map(([k, t]) => k + Math.ceil(t * 10)).join(), (e) => (e.innerHTML = ups.map(([k, t]) => `<div>${BOOSTS[k].name}<div class="bar"><i style="transform:scaleX(${t / BOOSTS[k].secs})"></i></div></div>`).join('')));
    if ((this.look_ = (this.look_ + 1) % 5) === 0) this.put('grab', s.hookable, (e) => (e.className = 'grab g' + s.hookable));
    this.put('stop', String(p.arrest > 0), (e) => (e.hidden = p.arrest <= 0));
    if (p.arrest > 0) { this.text('stopn', p.arrest.toFixed(1)); this.el.stopl.setAttribute('x2', String(p.arrest * 20)); }
    // the sights: as wide as the next round may go
    const gap = Math.round(5 + Math.tan(spread) / Math.tan((fov * Math.PI) / 360) * innerHeight / 2), shut = p.aiming > 0.6;
    this.put('cross', `${gap}${shut}`, (e) => { const i = e.children as unknown as HTMLElement[]; i[0].style.left = `${-gap - 8}px`; i[1].style.left = `${gap}px`; i[2].style.top = `${-gap - 8}px`; i[3].style.top = `${gap}px`; for (let k = 0; k < 4; k++) i[k].style.opacity = shut ? '0' : '1'; i[4].style.opacity = shut && p.held !== 'dmr' ? '0' : '1'; });
    // the trace, drawn over the old one from left to right
    const bpm = 58 + s.pulse * 23 + (low ? 34 : 0), n = Math.max(1, Math.round(dt * 150)), was = this.beat;
    for (let i = 0; i < n; i++) { this.beat += (dt / n) * (bpm / 60) * (s.phase === 'pick' ? 0.4 : 1); this.head = (this.head + 1) % 344; this.line[this.head] = p.arrest > 0 || !p.alive ? (Math.random() - 0.5) * 0.02 : trace(this.beat % 1) * (0.72 + s.pulse * 0.055); }
    if (Math.floor(was - 0.32) !== Math.floor(this.beat - 0.32) && p.alive && p.arrest <= 0) this.onBeat(low ? 1 : 0.2);
    const x = this.ecg; x.clearRect(0, 0, 344, 72); x.lineWidth = 2.5; x.lineJoin = 'round'; x.strokeStyle = low || rank >= 4 ? '#ff3345' : '#f3ebe4';
    for (const [a, b] of [[0, this.head], [this.head + 12, 343]]) { if (b <= a) continue; x.beginPath(); for (let i = a; i <= b; i++) { const y = 54 - this.line[i] * 48; i === a ? x.moveTo(i, y) : x.lineTo(i, y); } x.globalAlpha = a ? 0.35 : 1; x.stroke(); }
    x.globalAlpha = 1; x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(this.head, 54 - this.line[this.head] * 48, 3.5, 0, 7); x.fill();
  }
  private look_ = 0;
  /** over somebody ready to be finished: where on the screen */
  fin(x: number | null, y = 0) { const e = this.el.fin; if (e.hidden !== (x === null)) { e.hidden = x === null; e.innerHTML = key(this.layout, 'kick'); } if (x !== null) e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`; }
  toast(big: string, small: string) { this.el.toast.innerHTML = `<b>${esc(big)}</b><span>${esc(small)}</span>`; this.el.toast.classList.remove('in'); void this.el.toast.offsetWidth; this.el.toast.classList.add('in'); }
  private froms = 0;
  hurt(angle: number) { const e = this.root.querySelectorAll<SVGElement>('.from')[this.froms++ % 3]; e.style.transform = `rotate(${angle}rad)`; e.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 900 }); }
  mark(dead: boolean, head: boolean) { const e = this.el.mark; e.classList.toggle('dead', dead || head); e.animate([{ opacity: 1, transform: `scale(${dead ? 1.5 : 1.1})` }, { opacity: 0, transform: 'scale(.8)' }], { duration: dead ? 320 : 150 }); }
  say(tags: string[], beats: number, score: number) {
    const e = this.el.said; while (e.children.length > 1) e.firstChild!.remove();
    for (const [i, t] of [`<div class="beats">+${Math.max(1, Math.round(beats))} ${beats < 1.5 ? 'beat' : 'beats'}</div>`, ...tags.slice(0, 3).map((t) => `<div>${esc(t)}</div>`)].entries()) { if (!i && beats < 1) continue; e.insertAdjacentHTML('beforeend', t); const n = e.lastElementChild!; setTimeout(() => n.remove(), 1500); }
    void score;
  }
  tell(big: string, small = '') { const e = this.el.tell; e.innerHTML = `<b>${esc(big)}</b><span>${esc(small)}</span>`; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); }
  private tipT = 0;
  tip(html: string, secs = 5) { this.el.tip.innerHTML = html; this.el.tip.style.opacity = '1'; clearTimeout(this.tipT); this.tipT = window.setTimeout(() => (this.el.tip.style.opacity = '0'), secs * 1000); }
  hint(n: number) { const l = this.layout; const t = ['Your heart is running out. <b>Every kill</b> gives some back.', `${key(l, 'hook')} to hook. A wall pulls you to it, a person comes to you`, `Glowing blue means ready: ${key(l, 'kick')} to finish them, and shock whoever is near`, `${key(l, 'dash')} to dash through their fire`, `${key(l, 'kick')} to kick. The edge of the roof is right there`, `${key(l, 'slide')} to slide, ${key(l, 'jump')} twice to jump again`, `${key(l, 'slow')} for bullet time, when the bar is up`, 'Walk over a gun to take it']; if (t[n]) this.tip(t[n], 4.6); }

  pick(offer: PerkId[], has: (p: PerkId) => number, on: number) {
    this.pickEl.hidden = !offer.length;
    this.el.tell.classList.remove('in'); this.el.tell.innerHTML = '';
    if (!offer.length) return;
    if (this.pickEl.dataset.o !== offer.join()) {
      this.pickEl.dataset.o = offer.join();
      this.pickEl.innerHTML = `<h2>Pick one</h2><p>${this.layout === 'pad' ? 'D-pad to choose, A to take it' : 'Press 1, 2 or 3, or move and click'}</p><div class="cards">${offer.map((o, i) => `<button data-i="${i}"><em>${i + 1}${PERKS[o].max > 1 && has(o) ? `, you have ${has(o)}` : ''}</em><b>${PERKS[o].name}</b><span>${PERKS[o].line}</span></button>`).join('')}</div>`;
      this.pickEl.querySelectorAll('button').forEach((b, i) => (b.onclick = () => this.asks.pick(i)));
    }
    this.pickEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === on));
  }
  private seg(k: keyof Options, now: number | string, of: [string, number | string][]) { return `<div class="seg" data-k="${k}" role="group">${of.map(([t, v]) => `<button data-v="${v}" class="${String(v) === String(now) ? 'on' : ''}" aria-pressed="${String(v) === String(now)}">${t}</button>`).join('')}</div>`; }
  private wire(o: Options, again: () => void) {
    this.screen.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => (b.onclick = () => { const k = (b.parentElement as HTMLElement).dataset.k as keyof Options, v = b.dataset.v!; this.asks.set(k, k === 'layout' ? v : Number(v)); (o as unknown as Record<string, unknown>)[k] = k === 'layout' ? v : Number(v); again(); }));
    this.screen.querySelectorAll<HTMLInputElement>('input').forEach((r) => (r.oninput = () => this.asks.set(r.dataset.k as keyof Options, Number(r.value))));
    const c = this.screen.querySelector<HTMLCanvasElement>('.trace'); if (c) still(c, '#ff3345', 2, 376, 56);
    this.screen.querySelectorAll<HTMLButtonElement>('[data-do]').forEach((b) => (b.onclick = () => { const d = b.dataset.do as 'play' | 'resume' | 'again' | 'menu' | 'onward' | 'options' | 'keys' | 'back' | 'jobs'; if (d === 'jobs') this.jobs(o, again); else if (d === 'options') this.options(o, again); else if (d === 'keys') this.keys(o, again); else if (d === 'back') again(); else this.asks[d](); }));
  }
  private put_(html: string) { this.screen.innerHTML = `<div>${html}</div>`; this.screen.hidden = false; this.screen.scrollTop = 0; }
  menu(o: Options, best: number, wave: number) {
    this.show(false); this.pickEl.hidden = true;
    this.put_(`<h1>Flatline</h1><canvas class="trace"></canvas><p class="lead">You have been poisoned, and your heart is stopping. Only a kill keeps it beating. Ten waves, a gunship and one bad man stand between you and the antidote.</p>
      ${this.seg('hard', o.hard, [['Easy', 0], ['Normal', 1], ['Hard', 2]])}<div class="stack"><button class="go" data-do="play">Play</button><button class="plain" data-do="jobs">Contracts, ${this.prog.done.size} of ${CONTRACTS.length}</button><button class="plain" data-do="keys">Controls</button><button class="plain" data-do="options">Settings</button></div>${best ? `<div class="best">Best score ${best.toLocaleString('en-US')}, wave ${wave}</div>` : ''}`);
    this.wire(o, () => this.menu(o, best, wave));
  }
  private options(o: Options, back: () => void) {
    const go = () => this.options(o, back), r = (k: keyof Options, a: number, b: number, st: number) => `<input id="o-${k}" type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${o[k]}">`;
    this.put_(`<h2>Settings</h2><div class="set"><label>Picture</label>${this.seg('tier', o.tier, [['Fast', 0], ['Good', 1], ['Best', 2]])}<label>Controls</label>${this.seg('layout', o.layout, [['Mouse', 'mouse'], ['Trackpad', 'trackpad']])}<label for="o-sens">Look speed</label>${r('sens', 0.2, 3, 0.05)}<label for="o-fov">Wide view</label>${r('fov', 85, 120, 1)}<label for="o-vol">Sound</label>${r('vol', 0, 1, 0.05)}<label for="o-music">Music</label>${r('music', 0, 1, 0.05)}</div><div class="stack"><button class="go" data-do="back">Done</button></div>`);
    this.wire(o, go); this.screen.querySelector<HTMLButtonElement>('[data-do=back]')!.onclick = back;
    this.screen.querySelectorAll<HTMLInputElement>('input').forEach((i) => i.addEventListener('input', () => ((o as unknown as Record<string, number>)[i.dataset.k!] = Number(i.value))));
  }
  private keys(o: Options, back: () => void) {
    this.put_(`<h2>Controls</h2>${this.seg('layout', o.layout, [['Mouse', 'mouse'], ['Trackpad', 'trackpad']])}<div class="keys">${KEYS[this.layout === 'pad' ? 'pad' : o.layout].map(([k, w]) => `<div><kbd>${k}</kbd></div><span>${w}</span>`).join('')}</div><div class="stack"><button class="go" data-do="back">Done</button></div>`);
    this.wire(o, () => this.keys(o, back)); this.screen.querySelector<HTMLButtonElement>('[data-do=back]')!.onclick = back;
  }
  /** the contracts, and what doing them has opened */
  private jobs(o: Options, back: () => void) {
    const P = this.prog, now = P.now().map((c) => c.id), pick = (k: 'gun' | 'paint', all: string[], on: string, name: (v: string) => string) => (all.length > 1 ? `<h3>${k === 'gun' ? 'Start with' : 'Gun finish'}</h3><div class="picks" data-w="${k}">${all.map((v) => `<button data-v="${v}" class="${v === on ? 'on' : ''}" aria-pressed="${v === on}">${name(v)}</button>`).join('')}</div>` : '');
    this.put_(`<h2>Contracts</h2><p class="lead" style="margin:0">Each is done in a single run, and opens something for good.</p>${pick('gun', P.guns(), P.gun, (v) => GUNS[v as GunId].name)}${pick('paint', P.paints(), P.paint, (v) => PAINTS[v].name)}<div class="stack"><button class="go" data-do="back">Done</button></div><div class="jobs">${[...CONTRACTS].sort((a, b) => +P.done.has(a.id) - +P.done.has(b.id)).map((c) => `<div class="${P.done.has(c.id) ? 'done' : now.includes(c.id) ? 'now' : ''}"><b>${c.name}</b><span>${c.line}</span><em>${P.done.has(c.id) ? 'Done. ' : ''}${c.says}</em></div>`).join('')}</div>`);
    this.wire(o, () => this.jobs(o, back)); this.screen.querySelector<HTMLButtonElement>('[data-do=back]')!.onclick = back;
    this.screen.querySelectorAll<HTMLButtonElement>('.picks button').forEach((b) => (b.onclick = () => { this.asks.wear((b.parentElement as HTMLElement).dataset.w as 'gun', b.dataset.v!); this.jobs(o, back); }));
  }
  /** the ones being worked on, and how far this run got */
  private near(s: Sim) { const l = this.prog.now(); return l.length ? `<div class="near">${l.map((c) => { const n = Math.min(c.of, c.got(s.tally)); return `<div><span>${c.line}</span><em>${n} of ${c.of}</em><div class="bar"><i style="transform:scaleX(${n / c.of})"></i></div></div>`; }).join('')}</div>` : ''; }
  pause(o: Options) {
    this.put_(`<h2>Paused</h2><p class="lead">Your heart is holding.</p><div class="stack"><button class="go" data-do="resume">Keep going</button><button class="plain" data-do="keys">Controls</button><button class="plain" data-do="options">Settings</button><button class="plain" data-do="menu">Give up</button></div>`);
    this.wire(o, () => this.pause(o));
  }
  private stats(s: Sim) { const v: [string, string][] = [[s.score.toLocaleString('en-US'), 'Score'], [String(s.wave + 1), 'Wave'], [String(s.kills), 'Kills'], [`${s.kills ? Math.round((s.heads / s.kills) * 100) : 0}%`, 'Headshots'], [`${s.fired ? Math.min(100, Math.round((s.hits / s.fired) * 100)) : 0}%`, 'Shots on target'], [PULSE[s.best], 'Best pulse']]; return `<div class="stats">${v.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>`; }
  over(o: Options, s: Sim, record: boolean) {
    this.show(false); this.pickEl.hidden = true;
    this.put_(`<h2>Time of death,<br>wave ${s.wave + 1}</h2><p class="lead" style="margin:0">${record ? 'Your best run yet.' : s.wave < 2 ? 'Keep moving. Standing still is what kills you.' : s.heads / Math.max(1, s.kills) < 0.2 ? 'Headshots give back a third more. Aim high.' : s.tally.shocks < 3 ? 'Finish the ones glowing blue. It gives back the most of all.' : 'So close to a pulse.'}</p>${this.stats(s)}${this.near(s)}<div class="stack" style="margin:0"><button class="go" data-do="again">Go again</button><button class="plain" data-do="menu">Menu</button></div>`);
    this.wire(o, () => this.over(o, s, record));
  }
  won(o: Options, s: Sim) {
    this.show(false);
    this.put_(`<h2>You got the antidote</h2><p class="lead" style="margin:0">Your heart is your own again. The bar is still open, though.</p>${this.stats(s)}<div class="stack" style="margin:0"><button class="go" data-do="onward">Stay for overtime</button><button class="plain" data-do="menu">Walk away</button></div>`);
    this.wire(o, () => this.won(o, s));
  }
}
