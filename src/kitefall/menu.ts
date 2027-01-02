import { el, esc } from './hud.ts';
import { prefs, savePrefs, type Game } from './game.ts';
import type { Actor } from './match.ts';
import { DISCOVER, FEATS, KITES, PASS, RARE, SEASON, TRAILS, levelOf, type Reward } from './progress.ts';
import { FIRST, OUTFITS, skinOf } from './cast.ts';
import { EMOTES } from './emotes.ts';
import { TIERS } from './arms.ts';
import { POIS } from './island.ts';
import { inviteLink } from '../core/invite';
import { GROUPS, bind, key, standard, title, type Do } from './keys.ts';

/**
 * Everything that isn't the match itself: the lobby and its pages (play, locker, pass, quests, career), choosing a mode, gathering friends, settings,
 * and the end of a match. One yellow button to a page, and it's always the way on.
 */
type Tab = Game['view'];
type Shelf = 'skin' | 'style' | 'emote' | 'kite' | 'trail';
const TABS: [Tab, string][] = [['play', 'Play'], ['locker', 'Locker'], ['pass', 'Season pass'], ['quests', 'Quests'], ['career', 'Career']];
const hex = (c: number) => c.toString(16).padStart(6, '0');
const I = {
  lock: '<svg class="lk" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.700 7V5a3.300 3.300 0 0 1 6.600 0v2" stroke="currentColor" stroke-width="2" fill="none"/><rect x="2.800" y="6.800" width="10.400" height="7.700" rx="1.800" fill="currentColor"/></svg>',
  tick: '<svg class="tk" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.500 6.500 12 13 4.500" stroke="currentColor" stroke-width="2.800" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.500v11M2.500 8h11" stroke="currentColor" stroke-width="3.200"/></svg>',
  menu: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.500 5.500h13M3.500 10h13M3.500 14.500h13" stroke="currentColor" stroke-width="2.600"/></svg>',
  back: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.500 3.500 6 10l6.500 6.500" stroke="currentColor" stroke-width="3" fill="none"/></svg>',
  next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.500 3.500 14 10l-6.500 6.500" stroke="currentColor" stroke-width="3" fill="none"/></svg>',
  skin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8.500 3 4 5.500 2 10l3.500 1.500L7 10v11h10V10l1.500 1.500L22 10l-2-4.500L15.500 3a3.600 3.600 0 0 1-7 0z"/></svg>',
  style: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.500C12 2.500 5 10 5 15a7 7 0 0 0 14 0c0-5-7-12.500-7-12.500zm0 16.500a4 4 0 0 1-4-4h2.200a1.800 1.800 0 0 0 1.800 1.800z"/></svg>',
  emote: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="4" r="2.600" fill="currentColor"/><path d="M12.500 8.500v6m0-5 6-3.500m-6 3.500L7 13m5.500 1.500L17 21m-4.500-6.500L8 21" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" fill="none"/></svg>',
  kite: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M1.500 12C4 6.500 8 4.500 12 4.500S20 6.500 22.500 12c-3-1.600-5.500-1.600-7 0-1-1-2.300-1.500-3.500-1.500S9.500 11 8.500 12c-1.500-1.600-4-1.600-7 0z"/><path d="m8.500 12 2.500 7h2l2.500-7" stroke="currentColor" stroke-width="1.600" fill="none"/></svg>',
  trail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20C6 12 10 9 20 4M8 21c2-5 5-7.500 12-11M14 21.500c1-2.500 3-4 6-5.500" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" fill="none"/></svg>',
  xp: '<span class="xpb">XP</span>',
};
const SHELF: [Shelf, string, keyof typeof I][] = [['skin', 'Characters', 'skin'], ['style', 'Styles', 'style'], ['emote', 'Emotes', 'emote'], ['kite', 'Gliders', 'kite'], ['trail', 'Trails', 'trail']];
const ART = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'kitefall/art/';
const ord = (n: number) => ['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0];
const num = (n: number) => Math.round(n).toLocaleString('en-US');
const time = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const bar = (k: number, cls = '') => `<div class="bar ${cls}"><i style="transform:scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})"></i></div>`;
/** a level, in its ring */
const ring = (n: number, k: number) => `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="4"/><circle cx="24" cy="24" r="20" fill="none" stroke="#ffee1f" stroke-width="4" stroke-dasharray="${(k * 125.7).toFixed(1)} 126" transform="rotate(-90 24 24)"/></svg><span><small>LVL</small>${n}</span>`;

export class Menu {
  private g: Game;
  private root: HTMLElement;
  private pg: Record<Tab, HTMLElement>;
  private nav: HTMLElement;
  private me: HTMLElement;
  private hints: HTMLElement;
  private tag!: HTMLElement;
  private plus: HTMLButtonElement[] = [];
  private news!: HTMLElement;
  private deck!: HTMLElement;
  private lvl!: HTMLElement;
  private panel: HTMLElement | null = null;
  private tab: Tab = 'play';
  private shelf: Shelf = 'skin';
  /** the sculpt whose styles are on show */
  private sculpt = 'juno';
  /** a skin being tried on, not worn */
  private tried = '';
  private page = -1;
  private pick = 0;
  private slide = 0;
  private slideT = 0;
  private list: 'daily' | 'career' | 'places' = 'daily';

  constructor(g: Game, _faces: Record<string, string>) {
    this.g = g;
    this.root = el('div', 'menu', '<div class="shade"></div>', g.hud.root);
    const top = el('header', 'top', '', this.root);
    const back = el('a', 'ico home', I.back, top);
    back.setAttribute('href', 'play.html');
    back.setAttribute('aria-label', 'All games');
    back.title = 'All games';
    el('span', 'cap', 'Q', top);
    this.nav = el('nav', 'nav', '', top);
    for (const [t, n] of TABS) this.btn(this.nav, '', `${n}<i hidden></i>`, () => this.go(t)).dataset.t = t;
    el('span', 'cap', 'E', top);
    const r = el('div', 'r', '', top);
    const set = this.btn(r, 'ico', I.menu, () => this.settings(() => {}, 'Done'));
    set.setAttribute('aria-label', 'Settings');
    set.title = 'Settings';
    this.me = this.btn(r, 'face', '', () => this.go('career'));
    this.pg = Object.fromEntries(TABS.map(([t]) => [t, el('section', 'pg ' + t, '', this.root)])) as Record<Tab, HTMLElement>;
    const p = this.pg.play;
    this.news = el('div', 'news', '', p);
    this.deck = el('div', 'deck', '', p);
    this.tag = el('div', 'nametag', '', p);
    for (let n = 0; n < 2; n++) { const b = this.btn(p, 'plus', I.plus, () => this.friends()); b.setAttribute('aria-label', 'Invite a friend'); this.plus.push(b); }
    this.lvl = this.btn(p, 'lvl', '', () => this.go('pass'));
    this.hints = el('div', 'hints', '', this.root);
    const id = skinOf(prefs.skin).id;
    if (!g.prog.has('skin', prefs.skin) || !g.cast.ids.includes(id)) (prefs.skin = 'juno'), savePrefs();
    this.sculpt = skinOf(prefs.skin).id;
    addEventListener('keydown', (e) => {
      if (this.root.hidden || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (this.panel) { if (e.code === 'Escape' && !this.stop) this.shut?.(); return; }
      const at = TABS.findIndex(([t]) => t === this.tab);
      if (e.code === 'KeyQ' || e.code === 'KeyE') g.snd.play('ui'), this.go(TABS[(at + (e.code === 'KeyE' ? 1 : TABS.length - 1)) % TABS.length][0]);
      else if (e.code === 'KeyB') this.g.greet(1);
      else if (e.code === 'KeyL' && g.net && this.tab === 'play') g.snd.play('ui'), g.leave();
      else if (this.tab === 'pass' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) this.step(e.code === 'ArrowRight' ? 1 : -1);
    });
    // whoever's in the locker can be turned round by dragging them
    let drag: number | null = null;
    g.r.domElement.addEventListener('pointerdown', (e) => { if (!this.root.hidden && !this.panel && g.view !== 'play') drag = e.clientX; });
    addEventListener('pointermove', (e) => { if (drag !== null) (g.turned += (e.clientX - drag) * 0.011), (drag = e.clientX); });
    addEventListener('pointerup', () => (drag = null));
    this.draw();
    this.go('play');
  }
  private btn(to: HTMLElement, cls: string, html: string, f: () => void): HTMLButtonElement {
    const b = el<HTMLButtonElement>('button', cls, html, to);
    b.type = 'button';
    b.onclick = () => (this.g.snd.play('ui'), f());
    return b;
  }
  /** turn to a page of the lobby */
  go(t: Tab) {
    const was = this.tab, g = this.g;
    this.tab = g.view = t;
    g.turned = 0;
    if (was !== t) g.preview('waiting', 0);
    for (const k of Object.keys(this.pg) as Tab[]) this.pg[k].hidden = k !== t;
    this.root.dataset.t = t;
    // (whatever was being tried on goes back on its peg)
    if (this.tried) (this.tried = ''), g.setStand(prefs.skin);
    if (was === 'locker' && t !== 'locker') for (const k of ['skin', 'kite', 'trail', 'emote'] as const) g.prog.seen(k);
    if (was !== t) this.page = -1;
    this.turn();
    // (the page comes in from the side it lies on)
    const e = this.pg[t], from = TABS.findIndex(([q]) => q === was), to = TABS.findIndex(([q]) => q === t);
    if (was !== t) e.animate?.([{ opacity: 0, transform: `translateX(${to > from ? 1.6 : -1.6}em)` }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  /** write out whichever page is up */
  private turn() {
    const t = this.tab;
    if (t === 'locker') this.locker(); else if (t === 'pass') this.pass(); else if (t === 'quests') this.quests(); else if (t === 'career') this.career(); else this.draw();
    this.marks();
  }
  /** the last of the sculpts have come: draw whoever was missing */
  arrived() { this.g.picsAhead(); if (!this.root.hidden) this.turn(); }
  /** a picture that was asked for has been drawn */
  drawn(k: string, u: string) { for (const i of document.querySelectorAll<HTMLImageElement>(`img[data-pic="${k}"]`)) i.src = u; }
  /** where on the screen the top of their head is, and the two pads beside them */
  spots(head: [number, number], pads: [number, number][]) {
    if (this.tab !== 'play') return;
    const put = (e: HTMLElement, [x, y]: [number, number]) => { const t = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; if (e.style.transform !== t) e.style.transform = t; };
    put(this.tag, head);
    const crew = this.g.net ? this.g.net.crew.length - 1 : 0;
    this.plus.forEach((b, n) => { const gone = n < crew || !!this.panel; if (b.hidden !== gone) b.hidden = gone; put(b, pads[n]); });
    // the cards at the top left take turns
    if (!this.panel && !this.g.net && performance.now() - this.slideT > 8000) (this.slide = (this.slide + 1) % 3), this.cards();
  }
  /** a dot on whatever has something new behind it, who you are, and the keys that work here */
  private marks() {
    const g = this.g, l = g.prog.level, fresh = g.prog.s.fresh.length > 0, left = g.prog.errands().some((e) => !e.done);
    this.nav.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.t === this.tab;
      b.classList.toggle('on', on), b.setAttribute('aria-current', on ? 'page' : 'false');
      (b.querySelector('i') as HTMLElement).hidden = on || !(b.dataset.t === 'locker' ? fresh : b.dataset.t === 'quests' && left);
    });
    this.me.innerHTML = `<img src="${g.face(prefs.skin)}" alt=""><b>${l.level}</b>`;
    this.me.setAttribute('aria-label', `${prefs.name || 'Player'}, level ${l.level}. Open career`);
    this.hints.innerHTML = '';
    const h = (k: string, t: string, f: () => void) => this.btn(this.hints, '', `<span class="key">${k}</span>${t}`, f);
    if (this.tab === 'play') h('1', 'Wave', () => g.greet(0)), h('B', 'Emote', () => g.greet(1)), g.net ? h('L', 'Leave squad', () => g.leave()) : 0;
    else el('span', '', '<span class="key">Drag</span>Turn around', this.hints), h('Q', 'Back', () => this.go(TABS[Math.max(0, TABS.findIndex(([t]) => t === this.tab) - 1)][0]));
  }
  private wear(skin: string) {
    prefs.skin = skin;
    prefs.shuffle = false;
    savePrefs();
    this.tried = '';
    this.g.setStand(skin);
    this.g.net?.hello();
  }
  private seg(label: string, opts: [string, unknown][], now: unknown, set: (v: never) => void, note = ''): HTMLElement {
    const w = el('div', 'set1', `<label>${label}${note ? `<small>${note}</small>` : ''}</label>`), s = el('div', 'seg', '', w);
    for (const [n, v] of opts) {
      const b = this.btn(s, v === now ? 'on' : '', n, () => {
        set(v as never);
        savePrefs();
        s.querySelectorAll('button').forEach((q) => (q.classList.toggle('on', q === b), q.setAttribute('aria-pressed', String(q === b))));
      });
      b.setAttribute('aria-pressed', String(v === now));
    }
    return w;
  }
  // ------------------------------------------------------------------------------- what things look like, and how rare they are
  private tierOf(r: Reward): number {
    if (r.kind === 'skin') { const q = skinOf(r.id); return q.outfit.id ? q.outfit.tier : RARE.includes(r.id) || r.id === 'rex' ? 4 : FIRST.includes(r.id) ? 2 : 3; }
    if (r.kind === 'emote') return PASS.some((p) => p.kind === 'emote' && p.id === r.id) ? 2 : 1;
    const q = (r.kind === 'kite' ? KITES : TRAILS)[+r.id];
    return q?.pass ? 3 : q.at >= 27 ? 4 : q.at >= 9 ? 2 : q.at > 1 ? 1 : 0;
  }
  /** what a prize looks like on a card */
  art(r: Reward): string {
    if (r.kind === 'skin') return this.still('face:' + r.id, '');
    if (r.kind === 'trail') {
      const c = TRAILS[+r.id].c, css = (q: number[]) => `rgb(${q.map((v) => Math.round(255 * Math.min(1, v / Math.max(...q)) ** 0.6)).join(' ')})`, a = c.length ? c : [[1, 1, 1]], id = 't' + r.id;
      return `<svg class="swoosh${c.length ? '' : ' none'}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0">${a.map((q, n) => `<stop offset="${a.length < 2 ? 0 : n / (a.length - 1)}" stop-color="${css(q)}"/>`).join('')}<stop offset="1" stop-color="${a.length < 2 ? '#fff' : css(a[a.length - 1])}"/></linearGradient></defs><path d="M7 57C12 33 26 19 58 7 42 24 34 32 30 55 26 44 20 44 7 57Z" fill="url(#${id})"/><path d="M36 58c1-14 8-26 21-36-3 14-8 26-21 36Z" fill="url(#${id})" opacity=".65"/></svg>`;
    }
    return this.still(r.kind === 'emote' ? r.id : this.wing(+r.id), 'pic');
  }
  /** a picture that may not have been drawn yet: it's put in when it has */
  private still(k: string, cls: string, alt = '') { return `<img class="${cls}" data-pic="${k}" src="${this.g.pic(k) || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='}" alt="${alt}">`; }
  private wing(n: number) { const k = KITES[n], c = k.c[0] ? k.c : this.g.cast.meta(prefs.skin).kite; return `kite:${n}:${hex(c[0])}:${hex(c[1])}`; }
  private kindOf = (r: Reward) => (r.kind === 'skin' ? (r.id.includes('~') ? 'Style' : 'Character') : r.kind === 'emote' ? 'Emote' : r.kind === 'kite' ? 'Glider' : 'Trail');
  /** where something comes from, for whoever hasn't got it, and how far along they are */
  private how(kind: Reward['kind'], id: string): { t: string; k?: [number, number] } {
    const p = this.g.prog, t = PASS.find((r) => r.kind === kind && r.id === id);
    if (t) return { t: `Reach tier ${t.tier} of the season pass`, k: [p.pass.tier, t.tier!] };
    const f = FEATS.find((q) => kind === 'skin' && q.skin === id);
    if (f) return { t: f.t, k: [Math.min(f.n, Math.floor(p.s.life[f.k] ?? 0)), f.n] };
    if (kind === 'skin') return { t: RARE.includes(id) || /~(gilt|night)$/.test(id) ? 'Win a match, or beat a boss' : 'Find it in a chest or supply drop' };
    const q = (kind === 'kite' ? KITES : TRAILS)[+id];
    return q ? { t: `Reach level ${q.at}`, k: [p.level.level, q.at] } : { t: '' };
  }
  private tag2 = (tier: number, kind: string) => `<span class="rar r${tier}">${TIERS[tier].name}</span><span class="knd">${kind}</span>`;
  // ------------------------------------------------------------------------------- play
  /** the corner of the lobby that says how to start, and who's coming */
  draw() {
    const g = this.g, n = g.net, d = this.deck, l = g.prog.level;
    d.innerHTML = '';
    this.tag.innerHTML = `<span class="lv">${l.level}</span><b>${esc(prefs.name || 'Player')}</b>${n ? `<em>${n.host ? 'Host' : 'Ready'}</em>` : ''}`;
    this.lvl.innerHTML = ring(l.level, l.into / l.need);
    this.lvl.setAttribute('aria-label', `Level ${l.level}. Open the season pass`);
    (this.root.querySelector('.home') as HTMLElement).hidden = !!n;
    this.cards();
    const crowd = g.crowd(), size = ['Solo', 'Duo', 'Squad'][prefs.mode] ?? 'Solo';
    if (n && !n.crew.length) {
      el('h2', '', 'Joining', d);
      el('p', 'wait', esc(n.status || 'Looking for the squad'), d);
      this.btn(d, 'b2', 'Back to the lobby', () => g.leave());
      return this.marks();
    }
    el('h2', '', prefs.bare && (!n || n.host) ? 'No build' : 'Battle royale', d);
    if (n && !n.host) {
      el('p', 'wait', n.status ? esc(n.status) : n.opts.together ? 'You are all on one team.' : 'Everyone for themselves.', d);
      const w = this.btn(d, 'b1', 'Waiting for host', () => {});
      w.disabled = true;
      return this.marks();
    }
    const m = this.btn(d, 'b2 mode', `<span>${n ? (prefs.together ? 'One team' : 'Free for all') : size}<small>${crowd ? crowd + ' players' : 'Just us'}</small></span><em>Change</em>`, () => this.modes());
    m.setAttribute('aria-label', 'Change mode, team size and players');
    if (n?.status) el('p', 'wait', esc(n.status), d);
    this.btn(d, n ? 'b1 long' : 'b1', n ? 'Start match' : 'Play', () => (g.snd.start(), n ? n.launch() : g.solo()));
    if (!n) this.btn(d, 'b3', 'Play with friends', () => (g.snd.start(), this.friends()));
    this.marks();
  }
  /** the top left: what's new, or the squad */
  private cards() {
    const g = this.g, n = g.net, w = this.news, p = g.prog;
    this.slideT = performance.now();
    w.innerHTML = '';
    w.classList.toggle('squad', !!n);
    if (n) {
      if (!n.code) return;
      el('div', 'hd', `<b>Squad</b><span>${n.crew.length} of 8</span>`, w);
      const c = el('div', 'code', [...n.code].map((q) => `<span>${q}</span>`).join(''), w);
      c.setAttribute('aria-label', 'Squad code ' + n.code);
      if (n.host) {
        const b = this.btn(w, 'b2', 'Copy invite link', () => {
          const url = inviteLink({ join: n.code }), done = () => ((b.textContent = 'Link copied'), setTimeout(() => (b.textContent = 'Copy invite link'), 2400));
          const by = () => { const t = el<HTMLTextAreaElement>('textarea', '', '', document.body); t.value = url; t.select(); try { document.execCommand('copy'); done(); } catch { window.prompt('Invite link', url); } t.remove(); };
          navigator.clipboard?.writeText ? navigator.clipboard.writeText(url).then(done, by) : by();
        });
      }
      const l = el('ul', '', '', w);
      for (const q of n.crew) el('li', '', `<img src="${g.face(q.skin)}" alt=""><b>${esc(q.name)}</b>${q.id === 1 ? '<em>Host</em>' : q.id === n.you ? '<em>You</em>' : ''}`, l);
      if (n.crew.length < 2) el('li', 'none', `<i>${I.plus}</i><b>Waiting for friends</b>`, l);
      return;
    }
    const e = p.errands(), done = e.filter((q) => q.done).length;
    const S: [string, string, string, () => void][] = [['season', `Season ${SEASON.n}`, SEASON.name, () => this.go('pass')], ['quests', `${done} of ${e.length} done`, 'Daily quests', () => this.go('quests')], ['cast', `${g.cast.ids.filter((q) => p.has('skin', q)).length} of ${g.cast.ids.length} unlocked`, 'New characters', () => this.go('locker')]];
    const [im, a, t, f] = S[this.slide], c = this.btn(w, 'card', `<img src="${ART}${im}.webp" alt=""><span><small>${a}</small><b>${t}</b></span>`, f);
    c.setAttribute('aria-label', `${t}. ${a}`);
    const dots = el('div', 'dots', '', w);
    S.forEach((q, k) => this.btn(dots, k === this.slide ? 'on' : '', '', () => ((this.slide = k), this.cards())).setAttribute('aria-label', q[2]));
  }
  private shut: (() => void) | null = null;
  /** a page laid over everything: its name at the top, its way out at the bottom right */
  private sheet(cls: string, name: string, done: () => void): [HTMLElement, HTMLElement] {
    this.close();
    const p = (this.panel = el('div', 'panel ' + cls, '', this.g.hud.root)), b = el('div', 'in', `<h2>${name}</h2>`, p), f = el('div', 'acts', '', p);
    this.shut = done;
    p.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
    return [b, f];
  }
  /** what kind of match */
  private modes() {
    const g = this.g, n = g.net, leave = () => (this.close(), this.draw(), n?.hello()), [b, f] = this.sheet('modes', 'Choose a mode', leave), row = el('div', 'tiles', '', b);
    const tile = (im: string, t: string, line: string, on: boolean, act: () => void) => { const q = this.btn(row, on ? 'on' : '', `<img src="${ART}${im}.webp" alt=""><span><b>${t}</b><small>${line}</small></span>${on ? `<i>${I.tick}</i>` : ''}`, act); q.setAttribute('aria-pressed', String(on)); };
    const set = (v: boolean) => ((prefs.bare = v), savePrefs(), this.modes());
    tile('royale', 'Battle royale', 'Loot, build and be the last one standing', !prefs.bare, () => set(false));
    tile('nobuild', 'No build', 'The same island with building turned off', prefs.bare, () => set(true));
    const o = el('div', 'sets', '', b);
    if (n) o.append(this.seg('Friends are', [['On my team', 1], ['Against me', 0]], prefs.together ? 1 : 0, (v: number) => ((prefs.together = !!v), n.hello())));
    else o.append(this.seg('Team size', [['Solo', 0], ['Duo', 1], ['Squad', 2]], prefs.mode, (v) => (prefs.mode = v)));
    const all = n ? [0, 40, 60, 100] : [40, 60, 100];
    o.append(this.seg('Players', all.map((q) => [q ? String(q) : 'Just us', q]), all.includes(g.crowd()) ? g.crowd() : 100, (v) => (prefs.ferry = v)));
    o.append(this.seg('Bots play like', [['Beginners', 0], ['Regulars', 1], ['Experts', 2], ['A mix', 3]], prefs.level, (v) => (prefs.level = v)));
    this.btn(f, 'b1', 'Done', leave).focus({ preventScroll: true });
  }
  private naming(o: HTMLElement) {
    const w = el('div', 'set1', '<label>Your name</label>', o), nm = el<HTMLInputElement>('input', '', '', w);
    nm.value = prefs.name;
    nm.maxLength = 14;
    nm.placeholder = 'Player';
    nm.setAttribute('aria-label', 'Your name');
    nm.spellcheck = false;
    nm.oninput = () => ((prefs.name = nm.value.trim()), savePrefs());
    nm.onchange = () => (this.g.net?.hello(), this.tab === 'play' && !this.panel && this.draw());
  }
  /** start a squad, or join one */
  private friends() {
    const g = this.g, [b, f] = this.sheet('friends', 'Play with friends', () => this.close()), two = el('div', 'two', '', b);
    const a = el('div', 'box', '<h3>Start a squad</h3><p>You get a link and a four-letter code to send. Up to eight of you, on any computers.</p>', two);
    this.btn(a, 'b1', 'Create a squad', () => (this.close(), g.host()));
    const c = el('div', 'box', '<h3>Join a squad</h3><p>Type the code your friend sent you.</p>', two), i = el<HTMLInputElement>('input', 'big', '', c);
    i.placeholder = 'CODE';
    i.maxLength = 4;
    i.spellcheck = false;
    i.setAttribute('aria-label', 'Squad code');
    const join = () => { if (i.value.trim().length === 4) this.close(), g.join(i.value.trim().toUpperCase()); else i.focus(); };
    const j = this.btn(c, 'b2', 'Join', join);
    i.oninput = () => j.classList.toggle('go', i.value.trim().length === 4);
    // (a handler that returns false blocks the key, so this one returns nothing)
    i.onkeydown = (e) => { if (e.key === 'Enter') join(); else if (e.key === 'Escape') this.close(); };
    this.naming(b);
    this.btn(f, 'b2', 'Back', () => this.close());
    i.focus();
  }
  // ------------------------------------------------------------------------------- the locker
  private locker() {
    const g = this.g, p = g.prog, pg = this.pg.locker, at = pg.querySelector('.grid')?.scrollTop ?? 0;
    pg.innerHTML = '';
    const rail = el('div', 'rail', '', pg), main = el('div', 'main', '', pg), info = el('div', 'info', '', pg);
    const styled = FIRST.includes(this.sculpt), fresh = (k: Shelf) => p.s.fresh.some((q) => (k === 'style' ? /^skin:.*~/.test(q) : k === 'skin' ? /^skin:[^~]*$/.test(q) : q.startsWith(k + ':')));
    for (const [k, n, i] of SHELF) this.btn(rail, k === this.shelf ? 'on' : '', `${I[i]}<span>${n}</span>${fresh(k) ? '<i></i>' : ''}`, () => { if (this.tried) (this.tried = ''), g.setStand(prefs.skin); this.sculpt = skinOf(prefs.skin).id; this.shelf = k; this.locker(); });
    const own = (k: Reward['kind'], ids: string[]) => ids.filter((q) => p.has(k, q)).length;
    const head = (n: string, have: number, of: number) => { const h = el('div', 'hd', `<h2>${n}</h2><span>${have} of ${of}</span>`, main); return h; };
    /** the words beside them: what it is, how rare, and how to get it or that it's on */
    const tell = (r: Reward, name: string, line: string, has: boolean, state: string) => {
      const t = this.tierOf(r), h = has ? null : this.how(r.kind, r.id);
      info.innerHTML = `<p>${this.tag2(t, this.kindOf(r))}</p><h3>${esc(name)}</h3>${line ? `<p class="ln">${esc(line)}</p>` : ''}${h ? `<div class="locked">${I.lock}Locked</div><p class="ln">${h.t}</p>${h.k ? `<div class="pr">${bar(h.k[0] / h.k[1])}<b>${h.k[0]}<small>/${h.k[1]}</small></b></div>` : ''}` : `<div class="state">${I.tick}${state}</div>`}`;
    };
    const tiles = el('div', 'grid', '');
    const tile = (r: Reward, name: string, has: boolean, on: boolean, isNew: boolean, click: () => void) => {
      const b = this.btn(tiles, `tile r${this.tierOf(r)} ${r.kind}${has ? '' : ' no'}${on ? ' on' : ''}`, `${this.art(r)}${has ? '' : I.lock}${isNew ? '<u>New</u>' : ''}<span>${esc(name)}</span>`, click);
      b.setAttribute('aria-label', `${name}, ${TIERS[this.tierOf(r)].name}${has ? '' : ', locked'}${on ? ', equipped' : ''}`);
      return b;
    };
    const look = this.tried || prefs.skin;
    if (this.shelf === 'skin') {
      const h = head('Character', own('skin', g.cast.ids), g.cast.ids.length), s = this.btn(h, 'tog' + (prefs.shuffle ? ' on' : ''), '<i></i>Shuffle', () => { prefs.shuffle = !prefs.shuffle; savePrefs(); if (prefs.shuffle) g.roll(), (this.tried = ''), (this.sculpt = skinOf(prefs.skin).id), g.setStand(prefs.skin), g.net?.hello(); this.locker(); });
      s.setAttribute('aria-pressed', String(!!prefs.shuffle));
      s.title = 'Somebody different each match';
      const ids = [...g.cast.ids].sort((a, b) => +p.has('skin', b) - +p.has('skin', a));
      for (const id of ids) {
        const has = p.has('skin', id), m = g.cast.meta(id);
        tile({ kind: 'skin', id }, m.name, has, id === skinOf(look).id, p.s.fresh.includes('skin:' + id), () => {
          this.sculpt = id;
          if (has) { if (skinOf(prefs.skin).id !== id) this.wear(id); else if (this.tried) (this.tried = ''), g.setStand(prefs.skin); this.locker(); }
          // (somebody not yet won can still be tried on, once their sculpt has come down the wire)
          else void g.cast.load(id).then(() => { if (this.tab !== 'locker' || this.sculpt !== id) return; (this.tried = id), g.setStand(id); this.locker(); });
        });
      }
      const m = g.cast.meta(look), has = p.has('skin', look);
      tell({ kind: 'skin', id: skinOf(look).id }, m.name, m.title, has, look === prefs.skin ? 'Equipped' : 'Unlocked');
    } else if (this.shelf === 'style') {
      const L = styled ? OUTFITS.map((o) => (o.id ? `${this.sculpt}~${o.id}` : this.sculpt)) : [this.sculpt];
      head(g.cast.meta(this.sculpt).name.split(' ')[0] + "'s styles", own('skin', L), L.length);
      for (const skin of L) {
        const o = skinOf(skin).outfit, has = p.has('skin', skin);
        tile({ kind: 'skin', id: skin }, o.id ? o.name : 'Original', has, skin === look, p.s.fresh.includes('skin:' + skin), () => { if (has) this.wear(skin); else (this.tried = skin), g.setStand(skin); this.locker(); });
      }
      if (!styled) el('p', 'none', 'This character comes in one style. The first eight characters have eight each.', main);
      const o = skinOf(look).outfit;
      tell({ kind: 'skin', id: look }, o.id ? o.name : 'Original', g.cast.meta(look).name, p.has('skin', look), look === prefs.skin ? 'Equipped' : 'Unlocked');
    } else if (this.shelf === 'emote') {
      head('Emotes', g.dances.length, EMOTES.length);
      const first = EMOTES[0];
      const show = (e: (typeof EMOTES)[number]) => tell({ kind: 'emote', id: e.id }, e.name, e.tune ? 'Comes with its own tune' : '', p.has('emote', e.id), `On your wheel. Hold ${key('emote')} in a match`);
      for (const e of [...EMOTES].sort((a, b) => +p.has('emote', b.id) - +p.has('emote', a.id))) {
        const b = tile({ kind: 'emote', id: e.id }, e.name, p.has('emote', e.id), false, p.s.fresh.includes('emote:' + e.id), () => { g.preview(e.id, 9); show(e); tiles.querySelectorAll('.on').forEach((q) => q.classList.remove('on')); b.classList.add('on'); });
      }
      show(first);
    } else {
      const kite = this.shelf === 'kite', kind = kite ? 'kite' : 'trail', L = kite ? KITES : TRAILS, now = kite ? p.s.kite : p.s.trail;
      head(kite ? 'Gliders' : 'Trails', own(kind, L.map((_, n) => String(n))), L.length);
      const line = kite ? 'What you come down on' : 'What your glider leaves behind it';
      L.forEach((k, n) => {
        const has = p.has(kind, String(n)), b = tile({ kind, id: String(n) }, k.name, has, n === now, p.s.fresh.includes(`${kind}:${n}`), () => {
          if (!has) { tiles.querySelectorAll('.look').forEach((q) => q.classList.remove('look')); b.classList.add('look'); return tell({ kind, id: String(n) }, k.name, line, false, ''); }
          if (kite) p.s.kite = n; else p.s.trail = n;
          p.save(); g.net?.hello(); this.locker();
        });
      });
      tell({ kind, id: String(now) }, L[now]?.name ?? '', line, true, 'Equipped');
    }
    main.insertBefore(tiles, main.querySelector('.none'));
    tiles.scrollTop = at;
  }
  // ------------------------------------------------------------------------------- the pass
  private step(d: number) { const n = Math.ceil(PASS.length / 7), q = Math.max(0, Math.min(n - 1, this.page + d)); if (q === this.page) return; this.g.snd.play('ui'); this.page = q; this.pick = q * 7 + (d > 0 ? 0 : 6); this.pass(); }
  private pass() {
    const g = this.g, p = g.prog, ps = p.pass, pg = this.pg.pass, pages = Math.ceil(PASS.length / 7);
    if (this.page < 0) (this.pick = Math.min(PASS.length - 1, ps.tier)), (this.page = Math.floor(this.pick / 7));
    this.pick = Math.min(PASS.length - 1, this.pick);
    const r = PASS[this.pick], got = r.tier! <= ps.tier;
    pg.innerHTML = '';
    // whoever's prize it is puts it on, or dances it
    const look = r.kind === 'skin' ? r.id : prefs.skin;
    const wear = () => { if (this.tab !== 'pass' || PASS[this.pick] !== r) return; this.tried = look === prefs.skin ? '' : look; g.setStand(look); if (r.kind === 'emote') g.preview(r.id, 30); else g.preview('waiting', 0); };
    if (g.cast.has(look)) wear(); else void g.cast.load(skinOf(look).id).then(wear);
    const o = r.kind === 'skin' ? g.cast.meta(r.id) : null;
    el('div', 'head', `<p class="eye">Season ${SEASON.n}</p><h2>${SEASON.name}</h2><p>${this.tag2(this.tierOf(r), this.kindOf(r))}</p><h3>${esc(g.nameOf(r).replace(/, Own colours$/, ''))}</h3>${o ? `<p class="ln">${esc(o.title)}</p>` : ''}`, pg);
    const s = el('div', 'stat', `<div class="tr"><b>Tier ${ps.tier}</b><span>of ${SEASON.tiers}</span></div>${bar(ps.into / ps.need, 'y')}<p class="ln">${ps.tier < SEASON.tiers ? `${num(ps.need - ps.into)} XP to tier ${ps.tier + 1}` : 'Every tier reached'}</p>`, pg);
    if (got) {
      el('div', 'locked ok', `${I.tick}Unlocked`, s);
      const on = r.kind === 'skin' ? prefs.skin === r.id : r.kind === 'kite' ? p.s.kite === +r.id : r.kind === 'trail' ? p.s.trail === +r.id : true;
      if (r.kind !== 'emote') { const b = this.btn(s, 'b1', on ? 'Equipped' : 'Equip', () => { if (r.kind === 'skin') this.wear(r.id); else { if (r.kind === 'kite') p.s.kite = +r.id; else p.s.trail = +r.id; p.save(); g.net?.hello(); } this.pass(); }); b.disabled = on; }
    } else {
      el('div', 'locked', `${I.lock}Locked`, s);
      el('p', 'ln', `Reach tier ${r.tier} to unlock this. Everything here is won by playing, and nothing is for sale.`, s);
      this.btn(s, 'b2', 'Play to unlock', () => this.go('play'));
    }
    const row = el('div', 'strip', '', pg);
    PASS.slice(this.page * 7, this.page * 7 + 7).forEach((q, n) => {
      const k = this.page * 7 + n, have = q.tier! <= ps.tier, b = this.btn(row, `tile r${this.tierOf(q)} ${q.kind}${have ? '' : ' no'}${k === this.pick ? ' on' : ''}`, `${this.art(q)}${have ? `<i>${I.tick}</i>` : I.lock}<b>${q.tier}</b>`, () => ((this.pick = k), this.pass()));
      b.setAttribute('aria-label', `Tier ${q.tier}: ${g.nameOf(q)}, ${this.kindOf(q)}${have ? ', unlocked' : ', locked'}`);
    });
    const f = el('div', 'pager', '', pg), a = this.btn(f, 'ico', I.back, () => this.step(-1)), t = el('span', '', `${this.page + 1} / ${pages}`, f), z = this.btn(f, 'ico', I.next, () => this.step(1));
    a.disabled = this.page === 0, z.disabled = this.page === pages - 1;
    a.setAttribute('aria-label', 'Earlier rewards'), z.setAttribute('aria-label', 'Later rewards');
    void t;
  }
  // ------------------------------------------------------------------------------- quests
  private quests() {
    const g = this.g, p = g.prog, pg = this.pg.quests, been = p.s.realms ?? [], day = p.errands();
    pg.innerHTML = '';
    const rail = el('div', 'rail', '', pg), main = el('div', 'main', '', pg);
    const L: [typeof this.list, string, string][] = [['daily', 'Daily', `${day.filter((q) => q.done).length}/${day.length}`], ['career', 'Milestones', `${FEATS.filter((f) => p.has('skin', f.skin)).length}/${FEATS.length}`], ['places', 'Places', `${been.length}/${POIS.length}`]];
    for (const [k, n, c] of L) this.btn(rail, k === this.list ? 'on' : '', `<span>${n}</span><small>${c}</small>`, () => ((this.list = k), this.quests()));
    const head = (n: string, line: string) => el('div', 'hd', `<h2>${n}</h2><span>${line}</span>`, main), to = new Date();
    to.setHours(24, 0, 0, 0);
    const q = el('div', 'qs', '');
    if (this.list === 'daily') {
      const h = Math.max(1, Math.round((+to - Date.now()) / 3.6e6));
      head('Daily quests', `New ones in ${h} hour${h > 1 ? 's' : ''}`);
      day.forEach((e, n) => el('div', `quest c${n}${e.done ? ' done' : ''}`, `<div><h3>${e.t}</h3><div class="pr">${bar(e.did / e.n)}<b>${e.done ? 'Done' : `${num(e.did)}<small>/${num(e.n)}</small>`}</b></div></div><em>${e.done ? I.tick : I.xp}<span>${num(e.xp)}</span></em>`, q));
    } else if (this.list === 'career') {
      head('Milestones', 'Each one unlocks a skin');
      for (const f of FEATS) { const have = p.has('skin', f.skin), n = Math.min(f.n, Math.floor(p.s.life[f.k] ?? 0)); el('div', `quest feat r${this.tierOf({ kind: 'skin', id: f.skin })}${have ? ' done' : ''}`, `<div><h3>${f.t}</h3><div class="pr">${bar(n / f.n)}<b>${have ? 'Done' : `${num(n)}<small>/${num(f.n)}</small>`}</b></div></div>${this.still('face:' + f.skin, '', esc(g.nameOf({ kind: 'skin', id: f.skin })))}`, q); }
    } else {
      head('Places', `+${DISCOVER} XP for each first visit`);
      q.classList.add('pl');
      for (const o of [...POIS].sort((a, b) => a.name.localeCompare(b.name))) { const have = been.includes(o.id); el('div', 'place' + (have ? ' done' : ''), `${have ? I.tick : '<i></i>'}<b>${esc(o.name)}</b>`, q); }
    }
    main.append(q);
  }
  // ------------------------------------------------------------------------------- career
  private career() {
    const g = this.g, p = g.prog, s = p.s, l = p.level, pg = this.pg.career, games = s.life.match ?? s.games, wins = s.life.win ?? s.wins, outs = s.life.home ?? s.homes;
    pg.innerHTML = '';
    const main = el('div', 'main', '', pg), m = g.cast.meta(prefs.skin);
    const h = el('div', 'who1', `<div class="lvl">${ring(l.level, l.into / l.need)}</div>`, main), w = el('div', '', '', h);
    this.naming(w);
    el('p', 'ln', `${esc(m.name)} · ${num(l.need - l.into)} XP to level ${l.level + 1}`, w);
    const S: [string, string][] = [['Wins', num(wins)], ['Matches', num(games)], ['Win rate', games ? Math.round((wins / games) * 100) + '%' : '0%'], ['Eliminations', num(outs)], ['Per match', games ? (outs / games).toFixed(1) : '0'], ['Top 10 finishes', num(s.life.top10 ?? 0)], ['Damage', num(s.life.dealt ?? 0)], ['Headshots', num(s.life.head ?? 0)], ['Chests opened', num(s.life.chest ?? 0)], ['Pieces built', num(s.life.build ?? 0)], ['Places found', `${(s.realms ?? []).length}/${POIS.length}`], ['Bosses beaten', num(s.life.captain ?? 0)]];
    el('div', 'stats', S.map(([n, v], k) => `<div class="${k < 1 ? 'big' : ''}"><b>${v}</b><span>${n}</span></div>`).join(''), main);
  }
  show(on: boolean) {
    this.root.hidden = !on;
    this.close();
    if (on) this.draw(), this.go('play');
  }
  private stop: (() => void) | null = null;
  close() {
    this.stop?.();
    this.panel?.remove();
    this.panel = null;
    this.shut = null;
  }
  // ------------------------------------------------------------------------------- settings
  private leaf: 'game' | 'keys' | 'sound' = 'game';
  private settings(done: () => void, label: string, leave = false) {
    const g = this.g, out = () => (this.close(), this.tab === 'play' && !this.root.hidden && this.draw(), done()), [b, f] = this.sheet('settings', leave ? 'Paused' : 'Settings', out);
    const nav = el('div', 'nav', '', b), body = el('div', 'body', '', b);
    const turn = (k: typeof this.leaf) => {
      this.stop?.();
      this.leaf = k;
      nav.querySelectorAll('button').forEach((q) => q.classList.toggle('on', q.dataset.k === k));
      body.innerHTML = '';
      body.className = 'body ' + k;
      const range = (n: string, v: number, lo: number, hi: number, set: (v: number) => void) => {
        const w = el('div', 'set1', `<label>${n}</label>`, body), c = el('div', 'rng', '', w), r = el<HTMLInputElement>('input', '', '', c), t = el('b', '', '', c), say = () => { t.textContent = hi === 1 ? Math.round(+r.value * 100) + '%' : (+r.value).toFixed(2); r.style.setProperty('--k', String((+r.value - lo) / (hi - lo))); };
        Object.assign(r, { type: 'range', min: String(lo), max: String(hi), step: '0.01' });
        r.value = String(v);
        r.setAttribute('aria-label', n);
        r.oninput = () => (set(+r.value), savePrefs(), say());
        say();
      };
      const yes: [string, unknown][] = [['Off', false], ['On', true]];
      if (k === 'game') {
        this.naming(body);
        range('Mouse speed', prefs.sens, 0.2, 3, (v) => (prefs.sens = v));
        range('Scope speed', prefs.scope, 0.2, 3, (v) => (prefs.scope = v));
        body.append(this.seg('Full screen while playing', yes, prefs.full, (v: boolean) => ((prefs.full = v), !v && document.fullscreenElement && void document.exitFullscreen())));
        body.append(this.seg('Show keys while playing', yes, prefs.guide, (v) => (prefs.guide = v)));
        body.append(this.seg('Confirm edit on release', yes, prefs.relEdit, (v) => (prefs.relEdit = v), 'An edit goes through when you let go of the mouse'));
        body.append(this.seg('One-press edits', yes, prefs.easyEdit, (v) => (prefs.easyEdit = v), 'The edit key cuts the tile you are looking at'));
      } else if (k === 'sound') {
        range('Sound', prefs.sfx, 0, 1, (v) => ((prefs.sfx = g.snd.vol.sfx = v), g.snd.levels()));
        range('Music', prefs.music, 0, 1, (v) => ((prefs.music = g.snd.vol.music = v), g.snd.levels()));
      } else this.keyPage(body);
    };
    for (const [k, n] of [['game', 'Game'], ['keys', 'Controls'], ['sound', 'Audio']] as const) this.btn(nav, '', n, () => turn(k)).dataset.k = k;
    turn(this.leaf);
    if (leave) this.btn(f, 'b3', 'Leave match', () => (this.close(), g.quit()));
    this.btn(f, 'b1', label, out).focus({ preventScroll: true });
  }
  private keyPage(body: HTMLElement) {
    const g = this.g, top = el('div', 'krow', '<p>Click a key to change it.</p>', body), ks = el('div', 'keys', '', body);
    const list = (ask: Do | '' = '') => {
      ks.innerHTML = '';
      for (const [n, l] of GROUPS) {
        const c = el('div', 'grp', `<h3>${n}</h3>`, ks);
        for (const d of l) {
          if (typeof d !== 'string') { el('div', '', `<span>${d[0]}</span><span class="key">${d[1]}</span>`, c); continue; }
          const w = el('div', '', `<span>${title(d)}</span>`, c), q = this.btn(w, ask === d ? 'key ask' : 'key', ask === d ? 'Press a key' : key(d), () => wait(d));
          q.dataset.d = d;
          q.setAttribute('aria-label', `${title(d)}: ${key(d)}. Press to change`);
        }
      }
    };
    const wait = (d: Do) => {
      this.stop?.();
      list(d);
      const on = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.stop?.();
        if (e.code && e.code !== 'Escape' && !/^(Meta|OS|F\d)/.test(e.code)) bind(d, e.code), g.hud.rekey(), g.snd.play('ui');
        list();
        (ks.querySelector(`[data-d="${d}"]`) as HTMLElement | null)?.focus();
      };
      addEventListener('keydown', on, true);
      this.stop = () => (removeEventListener('keydown', on, true), (this.stop = null));
    };
    list();
    this.btn(top, 'b3', 'Reset to standard', () => (this.stop?.(), standard(), g.hud.rekey(), list()));
  }
  pause(on: boolean) {
    if (on) this.settings(() => this.g.pause(false), 'Resume', true);
    else this.close();
  }
  // ------------------------------------------------------------------------------- how it ended
  end(me: Actor, of: number, won: boolean, online: boolean) {
    this.close();
    // (whoever it was about stands to the right, clear of the numbers)
    this.g.cam.setViewOffset(innerWidth, innerHeight, -0.2 * innerWidth, 0, innerWidth, innerHeight);
    const g = this.g, L = g.prog, lv = L.level, was = levelOf(Math.max(0, Math.floor(L.s.xp - L.got))), ps = L.pass, p = (this.panel = el('div', 'end' + (won ? ' won1' : ''), '', g.hud.root));
    const t = el('div', 'place', `<span>#${won ? 1 : me.place}</span>`, p), tt = el('div', '', '', t);
    el('h2', '', won ? 'Victory!' : `${me.place}${ord(me.place)} place`, tt);
    el('p', '', won ? (g.m && g.m.size > 1 ? 'Your squad is the last one standing' : 'You are the last one standing') : `Out of ${of} ${g.m && g.m.size > 1 ? 'teams' : 'players'}`, tt);
    const c = el('div', 'sum', '', p);
    el('div', 'st', [['Eliminations', num(me.kills)], ['Damage', num(me.dealt)], ['Survived', time(g.m?.t ?? 0)]].map(([n, v]) => `<div><span>${n}</span><b>${v}</b></div>`).join(''), c);
    const x = el('div', 'gain', `<div class="tr"><b>Level ${lv.level}</b><em>+${num(L.got)} XP</em></div><div class="bar y"><i></i></div><div class="tr"><b>Pass tier ${ps.tier}</b></div>${bar(ps.into / ps.need)}`, c), got = [...KITES, ...TRAILS].filter((k) => k.at > was.level && k.at <= lv.level);
    const i = x.querySelector('i') as HTMLElement;
    i.style.transform = `scaleX(${lv.level > was.level ? 0 : was.into / was.need})`;
    requestAnimationFrame(() => requestAnimationFrame(() => (i.style.transform = `scaleX(${lv.into / lv.need})`)));
    if (lv.level > was.level) el('p', 'new', `Level up${got.length ? `. New: ${got.map((k) => k.name).join(', ')}` : '!'}`, x);
    if (g.won.length) el('div', 'prizes', g.won.slice(-5).map((q) => `<div class="tile r${this.tierOf(q)} ${q.kind}">${this.art(q)}<span>${esc(g.nameOf(q).replace(/, Own colours$/, ''))}</span></div>`).join(''), c);
    const f = el('div', 'acts', '', p);
    if (!online) this.btn(f, 'b2', 'Back to lobby', () => (this.close(), g.quit()));
    this.btn(f, 'b1', online ? 'Back to lobby' : 'Play again', () => (this.close(), online ? g.quit() : g.solo()));
  }
}
