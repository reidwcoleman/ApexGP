import { COLORS, GUNS, HATS, LEVELS, MODES, CREWS, PATTERNS, PERKS, PLAIN, PRIMARIES, REWARD, SAYINGS, SKINNED, SKINS, TEAMS, goals, price, skinOf, type GunId, type Level, type Look, type ModeId, type Perk, type Rules, type Crew } from './data.ts';
import { MAPS, MAP_IDS, type MapId } from './maps.ts';
import type { Actor, Match } from './match.ts';
import type { OpenLobby } from '../boost/lobbies.ts';
import { url } from './kit.ts';
import type { Party } from './net.ts';
/** The menus and what is written over the picture while playing. */
export interface Prefs { name: string; look: Look; gun: GunId; map: MapId | 'any'; mode: ModeId; level: Level; /** how good this player is, as far as the bots can tell */ skill: number; crew: Crew; online: boolean; sens: number; fov: number; vol: number; music: number; tier: number; invert: boolean; cracked: number; best: number; coins: number; own: string[]; day: number; done: number[]; /** what has been done so far: shots, hits, times cracked, and eggs with each gun */ st: Record<string, number> }
export type Tab = 'home' | 'profile' | 'shop' | 'settings';
type Shelf = 'guns' | 'hats' | 'emblems' | 'shells';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LOGO = `<h1 class="logo" aria-label="Sunny Side Down"><span>Sunny</span><span>Side</span><span class="dn">D<i></i>wn</span></h1>`;
const CRUMB = '<svg class="cr" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13c-1-5 4-9 9-9 4 0 8 3 7 8-.4 5-4 8-9 8-4 0-6.500-3-7-7z" fill="#e0a13c" stroke="#16335a" stroke-width="1.500"/><circle cx="9" cy="11" r="1.700" fill="#a8661c"/><circle cx="14" cy="9" r="1.300" fill="#a8661c"/><circle cx="13.500" cy="15" r="1.600" fill="#a8661c"/></svg>';
const icon = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC = {
  home: icon('M12 3 2 12h3v8h5v-6h4v6h5v-8h3z'), profile: icon('M12 3c3 0 5 3.500 5 7s-2 5-5 5-5-1.500-5-5 2-7 5-7zM3 21c0-3.500 4-5 9-5s9 1.500 9 5z'), shop: icon('M2 3h3l1 3h16l-3 9H8L4.500 5H2zM8 17a2 2 0 1 0 .1 0zM17 17a2 2 0 1 0 .1 0z'), settings: icon('M10 2h4l.6 3 2.400 1 2.600-1.700 2.700 2.800L20.500 9.600l1 2.400-1 2.400 1.800 2.500-2.700 2.800L17 18l-2.400 1-.6 3h-4l-.6-3L7 18l-2.600 1.700-2.700-2.800 1.800-2.500-1-2.400 1-2.400L1.700 7.100l2.700-2.800L7 6l2.400-1zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z'),
  games: icon('M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z'), leave: icon('M3 3h10v4h-3V6H6v12h4v-1h3v4H3zM14 7l7 5-7 5v-3H9v-4h5z'), eye: icon('M12 5c5 0 9 4 10 7-1 3-5 7-10 7S3 15 2 12c1-3 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'), flag: icon('M4 2h2v20H4zM7 4h13l-3 4 3 4H7z'), link: icon('M8 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM17 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM1 20c0-4 3-6 7-6s7 2 7 6zM16.500 20c0-2.500-.6-4.300-1.700-5.700 4-.9 8 1 8 5.700z'), full: icon('M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z'), keys: icon('M2 6h20v12H2zM5 9v2h2V9zm4 0v2h2V9zm4 0v2h2V9zm4 0v2h2V9zM7 13v2h10v-2z'), rules: icon('M4 5h9v3H4zM16 4h3v5h-3zM4 11h3v3H4zM9 10h3v5H9zM14 11h6v3h-6zM4 17h9v3H4zM16 16h3v5h-3z'), play: icon('M5 3l16 9-16 9z'),
};
const FRIED = 'M60 8c22-4 34 10 38 26 3 12 16 18 13 38-3 21-22 22-33 32-12 11-32 12-45 0C22 94 8 90 7 70 6 54 16 48 20 34 25 18 40 11 60 8z';
export const HOW: Record<string, string> = { jam: 'Jam Session', chilli: 'chilli', spoon: 'wooden spoon', fall: 'a long drop' };
export const how = (h: string) => GUNS[h as GunId]?.name ?? HOW[h] ?? h;
/** what each of them does to an egg */
const DID: Record<string, string> = { spudder: 'mashed', mill: 'peppered', popper: 'popped', skewer: 'skewered', corker: 'corked', triple: 'toasted', jam: 'jammed', jammer: 'jammed', snapper: 'snapped', chilli: 'burned', spoon: 'spooned' };
export interface Acts { /** true when it is theirs now */ buy(v: string): boolean; /** put on without paying, to see how it looks */ wear(l: Look | null, gun?: GunId): void; paints(g: GunId): Record<string, string>; play(): void; /** a party: friends who stay together */ party(): void; regroup(): void; join(c: string): void; set(p: Partial<Prefs>): void; click(): void; resume(): void; quit(): void; open(v: boolean): void; full(): void; side(): void; watch(): void; say(n: number): void; rules(r: Rules): void }
export interface Room { code: string; link: string; host: boolean; open: boolean }
const RULES: [string, keyof Rules, number, number, number][] = [['Gravity', 'pull', 0.25, 1.5, 0.25], ['Damage', 'dmg', 0.25, 3, 0.25], ['Healing', 'heal', 0, 4, 0.5]];
export class Ui {
  readonly root = document.getElementById('ui')!; tab: Tab = 'home'; note = ''; lobbies: OpenLobby[] = []; shots: Partial<Record<GunId, string>> = {}; busy = false; private pop_: '' | 'modes' | 'friends' | 'rules' = ''; private shelf: Shelf = 'guns'; /** the gun on the shop's bench: the sidearm can be painted too */ bench: GunId = 'spudder'; private trying: { what: string; name: string; cost: number; look: Look; gun?: GunId } | null = null; rules: Rules = { ...PLAIN }; private readonly p: Prefs; private readonly a: Acts; private readonly q = new Map<string, HTMLElement>(); private readonly last = new Map<string, string>();
  readonly menu: HTMLElement; readonly hud: HTMLElement; /** what one sees between lives, and when stopping for a moment */ readonly card: HTMLElement; private view: 'main' | 'settings' | 'keys' | 'rules' = 'main'; private why = '';
  /** how things stand in the match, for the card */
  state: () => { dead: boolean; solo: boolean; room: Room | null; rules: Rules; mine: boolean; party: boolean; team: number; map: string; mode: string } = () => ({ dead: false, solo: true, room: null, rules: PLAIN, mine: false, party: false, team: -1, map: '', mode: '' });
  /** the party one is waiting in, if any */
  party: () => { code: string; link: string; host: boolean; ready: boolean; p: Party } | null = () => null;
  /** what is being tried on */
  get trial() { return this.trying?.look; }
  constructor(p: Prefs, a: Acts) {
    this.p = p; this.a = a; this.bench = p.gun;
    this.root.innerHTML = `<section id="menu" hidden></section><section id="hud" hidden>
      <div id="scope"><div class="lens"></div></div><div id="hurt"></div><div id="dirs"></div><div id="marks"></div>
      <div id="cross"><i></i><i></i><i></i><i></i><b></b></div><div id="hold" hidden><i id="hb"></i></div><div id="tick"><i></i><i></i><i></i><i></i></div>
      <ol id="list"></ol><div id="best"><b id="bs">x0</b><span>best<br>streak</span></div>
      <div id="top"><div class="team t0"><span id="s0">0</span></div><small id="goal"></small><div class="team t1"><span id="s1">0</span></div></div>
      <div id="purse">${CRUMB}<b id="coins">0</b></div><div id="net"><span>FPS<b id="fps">60</b></span><span id="pg">Ping<b id="ping"></b></span></div><ol id="feed"></ol><div id="call" role="status"></div><div id="kill" role="status"></div><div id="pop"></div>
      <div id="life"><svg viewBox="0 0 120 120" aria-hidden="true"><path d="${FRIED}" class="sh"/><path d="${FRIED}" class="wh" id="white"/><circle cx="60" cy="60" r="29" class="rg"/><circle cx="60" cy="60" r="29" class="rn" id="ringed"/><circle cx="60" cy="60" r="23" class="yk"/></svg><span id="hp">100</span></div><div id="perks"></div>
      <div id="ammo"><div class="ch" id="chil"></div><b id="mag"></b><span id="spare"></span></div>
      <ol id="log"></ol><p id="hint"><b>I</b> Invite a friend<br><b>T</b> Say something</p><div id="say" hidden><h3>Say</h3>${SAYINGS.map((t, i) => `<button data-do="say:${i}"><kbd>${i + 1}</kbd>${t}</button>`).join('')}</div><p id="watching" hidden></p>
      </section><section id="card" hidden></section>`;
    const $ = (i: string) => this.root.querySelector<HTMLElement>(`#${i}`)!;
    this.menu = $('menu'); this.hud = $('hud'); this.card = $('card');
    for (const e of this.root.querySelectorAll<HTMLElement>('[id]')) this.q.set(e.id, e);
    // (a picture the server fumbled is asked for again; 'error' does not bubble, so it is caught on the way down)
    this.root.addEventListener('error', (e) => { const i = e.target as HTMLImageElement, n = +(i.dataset?.again ?? 0); if (i.tagName !== 'IMG' || !i.getAttribute('src') || n >= 3) return; i.dataset.again = String(n + 1); setTimeout(() => (i.src = `${i.src.split('?')[0]}?again=${n + 1}`), 400 * (n + 1)); }, true);
    this.root.addEventListener('click', (e) => this.press(e)); this.root.addEventListener('input', (e) => this.typed(e));
    this.root.addEventListener('keydown', (e) => { const t = e.target as HTMLElement; if (e.key === 'Enter' && t.id === 'code') this.go(); if (t.tagName === 'INPUT' || !this.menu.hidden) e.stopPropagation(); });
    setInterval(() => { const c = this.root.querySelectorAll('.left'); if (c.length) { const t = this.left(); c.forEach((q) => (q.textContent = t)); } }, 1000);
  }
  $(i: string) { return this.q.get(i)!; }
  put(i: string, t: string) { if (this.last.get(i) !== t) { this.last.set(i, t); this.$(i).textContent = t; } }
  html(i: string, t: string) { if (this.last.get(i) !== t) { this.last.set(i, t); this.$(i).innerHTML = t; } }
  /** until the goals change */
  private left() { const d = new Date(), s = 86400 - (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()), z = (n: number) => String(Math.floor(n)).padStart(2, '0'); return `${z(s / 3600)}:${z((s / 60) % 60)}:${z(s % 60)}`; }
  private go() { const c = (this.root.querySelector('#code') as HTMLInputElement | null)?.value.trim() ?? ''; if (/^[a-z0-9]{4}$/i.test(c)) { this.pop_ = ''; this.a.join(c.toUpperCase()); } else { this.note = 'A room code is four letters or numbers.'; this.draw(); } }
  private press(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b) { if (this.pop_ && !(e.target as HTMLElement).closest('.pop')) { this.pop_ = ''; this.draw(); } return; }
    this.a.click(); const [w, v = ''] = b.dataset.do!.split(':'), rest = b.dataset.do!.slice(w.length + 1);
    if (w === 'tab') { this.tab = v as Tab; this.bench = this.p.gun; this.note = ''; this.pop_ = ''; this.drop(); this.draw(); this.a.set({}); }
    else if (w === 'pop') { this.pop_ = this.pop_ === v ? '' : (v as 'modes'); this.note = ''; this.draw(); }
    else if (w === 'shelf') { this.shelf = v as Shelf; this.drop(); this.draw(); }
    else if (w === 'mode') this.set({ mode: v as ModeId }); else if (w === 'map') this.set({ map: v as MapId }); else if (w === 'level') this.set({ level: v as Level }); else if (w === 'gun') { this.drop(); this.bench = v as GunId; if (PRIMARIES.includes(this.bench)) this.set({ gun: this.bench }); else this.draw(); }
    else if (w === 'step') { const n = MAP_IDS.indexOf(this.p.map as MapId), l = MAP_IDS.length; this.set({ map: MAP_IDS[(n < 0 ? (+v > 0 ? 0 : l - 1) : n + +v + l) % l] }); }
    else if (w === 'crew') this.set({ crew: v as Crew }); else if (w === 'party') { this.pop_ = ''; this.a.party(); } else if (w === 'regroup') this.a.regroup(); else if (w === 'online') this.set({ online: v === '1' });
    else if (w === 'look') { const [k, ...r] = rest.split('='); this.pick({ ...this.p.look, [k]: r.join('=') }, r.join('=')); }
    else if (w === 'skin') { const g = this.bench, i = SKINNED.indexOf(g); this.pick({ ...this.p.look, skins: [...this.p.look.skins].map((q, n) => (n === i ? v : q)).join('') }, v === 'a' ? '' : `${g}:${v}`); }
    else if (w === 'buy') { const t = this.trying; if (t && this.a.buy(t.what)) { this.trying = null; this.set({ look: t.look }); } else this.draw(); }
    else if (w === 'play') { this.pop_ = ''; this.drop(); this.a.play(); } else if (w === 'go') this.go(); else if (w === 'join') { this.pop_ = ''; this.a.join(v); } else if (w === 'resume') this.a.resume(); else if (w === 'quit') this.a.quit(); else if (w === 'full') this.a.full();
    else if (w === 'side') this.a.side(); else if (w === 'watch') this.a.watch(); else if (w === 'say') this.a.say(+v); else if (w === 'view') { this.view = this.view === v ? 'main' : (v as 'keys'); this.show(); }
    else if (w === 'may') { const r = this.menu.hidden ? { ...this.state().rules } : this.rules, bit = 1 << +v; if (r.guns !== bit) r.guns ^= bit; if (this.menu.hidden) { this.a.rules(r); this.show(); } else { this.rules = r; this.draw(); } }
    else if (w === 'plain') { if (this.menu.hidden) { this.a.rules({ ...PLAIN }); this.show(); } else { this.rules = { ...PLAIN }; this.draw(); } }
    else if (w === 'tier') { this.a.set({ tier: +v }); location.reload(); } else if (w === 'invert') { this.a.set({ invert: !this.p.invert }); b.setAttribute('aria-checked', String(this.p.invert)); }
    else if (w === 'public') { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); this.a.open(on); }
    else if (w === 'copy') { void navigator.clipboard?.writeText(b.dataset.text ?? '').then(() => { const t = b.innerHTML; b.textContent = 'Copied'; setTimeout(() => (b.innerHTML = t), 1500); }); }
  }
  /** what is one's own is put on; anything else is only tried, with its price */
  private pick(look: Look, what: string) {
    const k = what.split(':'), s = k.length > 1 ? SKINS[k[1]] : null, l = [...HATS, ...COLORS, ...PATTERNS].find((q) => q[1] === what), cost = s ? price(s.tier) : l ? price(l[2]) : 0; this.note = '';
    if (!cost || this.p.own.includes(what)) { this.trying = null; this.a.wear(null); this.set({ look }); return; }
    this.trying = { what, name: s ? `${s.name} ${GUNS[k[0] as GunId].name}` : l![0], cost, look }; this.a.wear(look); this.draw();
  }
  private drop() { if (this.trying) { this.trying = null; this.a.wear(null); } }
  private typed(e: Event) {
    const i = e.target as HTMLInputElement; if (i.id === 'name') { this.a.set({ name: i.value.slice(0, 14) }); return; } if (i.type !== 'range') return;
    if (i.dataset.rule) { const k = i.dataset.rule as keyof Rules; if (this.menu.hidden) this.a.rules({ ...this.state().rules, [k]: +i.value }); else this.rules[k] = +i.value; } else this.a.set({ [i.name]: +i.value } as Partial<Prefs>);
    const o = i.parentElement!.querySelector('output'); if (o) o.textContent = i.dataset.rule ? `x${i.value}` : i.dataset.pc ? `${Math.round(+i.value * 100)}%` : i.value;
  }
  private set(o: Partial<Prefs>) { this.a.set(o); if (!this.menu.hidden) this.draw(); if (!this.card.hidden) this.show(); }
  private guns(sel: GunId) { return `<div class="guns">${PRIMARIES.map((g, i) => `<button class="gun" data-do="gun:${g}" aria-pressed="${sel === g}" title="${GUNS[g].name}: ${GUNS[g].line}" aria-label="${GUNS[g].name}" ${this.menu.hidden && !(this.state().rules.guns & (1 << i)) ? 'disabled' : ''}><kbd>${i + 1}</kbd><img src="${this.shots[g] ?? ''}" alt=""></button>`).join('')}</div>`; }
  private sliders() {
    const p = this.p, r = (n: string, k: keyof Prefs, a: number, b: number, s: number, pc = false) => `<label class="sl"><span>${n}</span><input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${p[k] as number}" ${pc ? 'data-pc="1"' : ''}><output>${pc ? `${Math.round(+(p[k] as number) * 100)}%` : p[k]}</output></label>`;
    return `<div class="sls">${r('Mouse speed', 'sens', 0.2, 3, 0.05)}${r('Field of view', 'fov', 65, 100, 1)}${r('Sound', 'vol', 0, 1, 0.05, true)}${r('Music', 'music', 0, 1, 0.05, true)}</div><div class="line"><span>Picture</span><div class="seg">${['Light', 'Good', 'Best'].map((n, i) => `<button data-do="tier:${i}" aria-pressed="${p.tier === i}">${n}</button>`).join('')}</div></div><button class="sw" role="switch" aria-checked="${p.invert}" data-do="invert"><i></i>Look up with the mouse down</button>`;
  }
  private keys() { const k = (key: string, t: string, c = '') => `<span class="key ${c}"><b>${key}</b><small>${t}</small></span>`; return `<div class="board"><div>${k('Q', 'Chilli')}${k('W', 'Forward')}${k('E', 'Swap gun')}${k('R', 'Reload')}</div><div>${k('A', 'Left')}${k('S', 'Back')}${k('D', 'Right')}${k('F', 'Spoon')}</div><div>${k('Shift', 'Aim', 'w')}${k('Space', 'Jump', 'x')}${k('T', 'Say')}</div></div><ul class="tips"><li>Hit the middle of an egg: it hurts more than twice as much as the edge.</li><li>Stand still to shoot straight, most of all with the Long Skewer.</li><li>Hold Q to throw a chilli farther. Walk at a ladder to climb it.</li><li>Every five in a row without cracking brings a reward: ${PERKS.map((q, i) => `${q.name} at ${5 + i * 5}`).join(', ')}.</li></ul>`; }
  private ruled(r: Rules) { return `<div class="sls">${RULES.map(([n, k, a, b, s]) => `<label class="sl"><span>${n}</span><input type="range" data-rule="${k}" min="${a}" max="${b}" step="${s}" value="${r[k]}"><output>x${r[k]}</output></label>`).join('')}</div><div class="may">${PRIMARIES.map((g, i) => `<button data-do="may:${i}" aria-pressed="${!!(r.guns & (1 << i))}" aria-label="${GUNS[g].name}" title="${GUNS[g].name}"><img src="${this.shots[g] ?? ''}" alt=""></button>`).join('')}</div>`; }
  private today() { const p = this.p; return `<div class="box today"><h3>Challenges<time class="left">${this.left()}</time></h3><ul class="goals">${goals(p.day).map((q, i) => { const n = Math.min(p.done[i], q.n), d = p.done[i] >= q.n; return `<li class="${d ? 'done' : ''}"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l5.600 11.500 12.400 1.800-9 8.800 2.100 12.400L20 30.700 8.900 36.500 11 24.100 2 15.300l12.400-1.800z"/>${d ? '<path class="ok" d="M13 20l5 5 9-10"/>' : ''}</svg><span>${q.text}</span><i><u style="width:${(100 * n) / q.n}%"></u></i><b>${n}/${q.n}</b><em>${CRUMB}${REWARD}</em></li>`; }).join('')}</ul></div>`; }
  private shop() {
    const p = this.p, look = this.trying?.look ?? p.look, tile = (d: string, name: string, cost: number, own: boolean, on: boolean, pic: string) => `<button data-do="${d}" aria-pressed="${on}" class="${own ? '' : cost > p.coins ? 'dear' : 'sale'}">${pic}<span>${name}</span>${own ? '' : `<em>${CRUMB}${cost}</em>`}</button>`;
    const row = (k: keyof Look, l: [string, string, number][], pic: (v: string, n: string) => string) => `<div class="tiles">${l.map(([n, v, lv]) => tile(`look:${k}=${v}`, n, price(lv), !price(lv) || p.own.includes(v), look[k] === v, pic(v, n))).join('')}</div>`, dot = (c: string) => `<i class="egg" style="background:${c}"></i>`;
    let body = '';
    if (this.shelf === 'guns') { const g = this.bench, paints = this.a.paints(g), now = skinOf(look, g) || 'a'; body = `<div class="pick">${SKINNED.map((q) => `<button data-do="gun:${q}" aria-pressed="${g === q}" aria-label="${GUNS[q].name}" title="${GUNS[q].name}"><img src="${this.shots[q] ?? ''}" alt=""></button>`).join('')}</div><h4>${GUNS[g].name}</h4><div class="tiles two">${tile('skin:a', 'As it came', 0, true, now === 'a', `<img src="${paints.a}" alt="">`)}${Object.entries(SKINS).map(([k, s]) => tile(`skin:${k}`, s.name, price(s.tier), p.own.includes(`${g}:${k}`), now === k, `<img src="${paints[k]}" alt="">`)).join('')}</div>`; }
    else if (this.shelf === 'hats') body = row('hat', HATS, (v) => (this.hats[v] ? `<img src="${this.hats[v]}" alt="">` : dot('transparent')));
    else if (this.shelf === 'emblems') body = row('pattern', PATTERNS.filter((q) => q[1].startsWith('s_') || q[1] === 'plain'), (v) => (this.hats[v] ? `<img src="${this.hats[v]}" alt="">` : dot('#f3dcc0')));
    else body = `<h4>Shell</h4>${row('color', COLORS, (v) => dot(v))}<h4>Pattern</h4>${row('pattern', PATTERNS.filter((q) => !q[1].startsWith('s_')), (v) => (this.hats[v] ? `<img src="${this.hats[v]}" alt="">` : dot('#f3dcc0')))}`;
    const t = this.trying;
    return `<div class="shelves">${([['guns', 'Guns'], ['hats', 'Hats'], ['emblems', 'Emblems'], ['shells', 'Shells']] as [Shelf, string][]).map(([k, n]) => `<button data-do="shelf:${k}" aria-pressed="${this.shelf === k}">${n}</button>`).join('')}</div><div class="shelf">${body}</div><div class="till">${t ? `<span>${esc(t.name)}</span>${t.cost > p.coins ? `<b class="short">${CRUMB}${t.cost - p.coins} more needed</b>` : `<button class="big go" data-do="buy">Buy for ${CRUMB}${t.cost}</button>`}` : '<span>Click anything to try it on</span>'}</div>`;
  }
  hats: Record<string, string> = {};
  private profile() {
    const p = this.p, S = p.st, n = (k: string) => S[k] ?? 0, big = (v: string, t: string) => `<div><b>${v}</b><span>${t}</span></div>`, most = Math.max(1, ...SKINNED.map((g) => n(g)));
    return `<h3>${esc(p.name)}</h3><div class="stats">${big(String(p.cracked), 'eggs cracked')}${big(String(n('out')), 'times cracked')}${big((p.cracked / Math.max(1, n('out'))).toFixed(2), 'ratio')}${big(`x${p.best}`, 'best streak')}${big(`${n('shot') ? Math.min(100, Math.round((100 * n('hit')) / n('shot'))) : 0}%`, 'shots that hit')}${big(String(n('mid')), 'through the middle')}</div><h4>With each gun</h4><ul class="bars">${SKINNED.map((g) => `<li><img src="${this.shots[g] ?? ''}" alt=""><span>${GUNS[g].name}</span><i><u style="width:${(100 * n(g)) / most}%"></u></i><b>${n(g)}</b></li>`).join('')}</ul>`;
  }
  draw() {
    const p = this.p, at = this.menu.querySelector('.shelf, .panel')?.scrollTop ?? 0, key = this.tab + this.shelf, same = this.menu.dataset.tab === key, home = this.tab === 'home', g = GUNS[p.gun];
    if (document.activeElement?.id === 'name' && same) return;
    const tabs: [Tab, string][] = [['home', 'Home'], ['profile', 'Profile'], ['shop', 'Shop'], ['settings', 'Settings']], L = this.lobbies, n = L.reduce((k, l) => k + l.players, 0);
    const panel = this.tab === 'shop' ? `<div class="box panel shop"><h3>Shop</h3>${this.shop()}</div>` : this.tab === 'profile' ? `<div class="box panel">${this.profile()}</div>` : this.tab === 'settings' ? `<div class="box panel"><h3>Settings</h3>${this.sliders()}<h3>How to play</h3>${this.keys()}</div>` : '';
    const seg = `<div class="seg"><button data-do="online:1" aria-pressed="${p.online}">Anyone online</button><button data-do="online:0" aria-pressed="${!p.online}">Only bots</button></div>`, bots = `<div class="seg">${(Object.keys(LEVELS) as Level[]).map((l) => `<button data-do="level:${l}" aria-pressed="${p.level === l}">${LEVELS[l].name}</button>`).join('')}</div>`, modes = `<div class="modes">${Object.values(MODES).map((m) => `<button data-do="mode:${m.id}" aria-pressed="${p.mode === m.id}"><b>${m.name}</b><small>${m.line}</small></button>`).join('')}</div>`, m = p.map === 'any' ? null : MAPS[p.map];
    const pop = this.pop_ === 'modes' ? `<div class="box pop"><h3>Game mode</h3>${modes}<h3>Map</h3><div class="maps"><button class="any" data-do="map:any" aria-pressed="${p.map === 'any'}"><b>Surprise me</b></button>${MAP_IDS.map((q) => `<button data-do="map:${q}" aria-pressed="${p.map === q}"><img src="${url(`map_${q}.webp`)}" alt=""><b>${MAPS[q].name}</b></button>`).join('')}</div><div class="pair"><div><h3>Who with</h3>${seg}</div><div><h3>Bots</h3>${bots}</div></div></div>`
      : this.pop_ === 'friends' ? `<div class="box pop friends"><h3>Play with friends</h3><button class="x" data-do="pop:" aria-label="Close">&times;</button><div class="ways"><div><b>Start a party</b><p>You get a code and a link to send. Everyone gathers here, you choose what to play, and you all stay together for as many matches as you like.</p><button class="big go" data-do="party">Start a party</button></div><div><b>Join a friend</b><p>Ask them for the four letters of their party, or just open the link they send.</p><div class="row"><input id="code" maxlength="4" autocomplete="off" spellcheck="false" placeholder="Code" aria-label="Party code"><button class="big" data-do="go">Join</button></div></div></div></div>`
      : this.pop_ === 'rules' ? `<div class="box pop"><h3>Match rules</h3><button class="x" data-do="pop:" aria-label="Close">&times;</button>${this.ruled(this.rules)}<button class="big pale" data-do="plain">Back to normal</button></div>` : '';
    const P = home ? this.party() : null;
    this.menu.dataset.tab = key;
    this.menu.innerHTML = `<div class="side">${LOGO}<input id="name" maxlength="14" value="${esc(p.name)}" autocomplete="off" spellcheck="false" aria-label="Your name"><nav>${tabs.map(([t, k]) => `<button data-do="tab:${t}" aria-pressed="${this.tab === t}">${IC[t]}${k}</button>`).join('')}<a href="play.html?pick=1">${IC.games}All games</a></nav></div>
      <div class="wallet"><span>${CRUMB}<b>${p.coins}</b></span><button data-do="pop:friends" aria-label="Play with friends" title="Play with friends">${IC.link}</button><button data-do="tab:settings" aria-label="Settings" title="Settings">${IC.settings}</button><button data-do="full" aria-label="Full screen" title="Full screen">${IC.full}</button></div>
      ${panel || (P ? this.gathered(P, bots) : `<div class="right">${this.today()}<div class="box open"><h3>Open matches</h3>${L.length ? `<div class="rooms">${L.slice(0, 4).map((l) => `<button data-do="join:${esc(l.code)}">${MAPS[l.map as MapId] ? `<img src="${url(`map_${l.map}.webp`)}" alt="">` : ''}<b>${esc(l.name)}</b><small>${esc(MODES[l.mode as ModeId]?.name ?? '')}</small><span>${l.players}/${l.max}</span></button>`).join('')}</div>` : '<p class="tip">None yet. Press Play and yours opens for everyone.</p>'}</div></div>`)}
      ${this.note ? `<p class="note" role="alert">${esc(this.note)}</p>` : ''}
      <div class="foot ${home ? '' : 'aside'} ${P ? 'host' : ''}"><p class="about"><b>${g.name}</b>${g.line}</p>${this.guns(p.gun)}<div class="go">${P ? `<button class="big pale" data-do="quit">Leave party</button><button class="big play" data-do="play" ${P.host ? '' : 'disabled'}>${P.host ? `${IC.play}Start` : 'Waiting'}</button>${MODES[P.p.mode].teams ? `<button class="big side${1 - (P.p.pals[P.p.me]?.side ?? 0)}" data-do="side">${IC.flag}Go ${TEAMS[1 - (P.p.pals[P.p.me]?.side ?? 0)].name}</button>` : `<button class="big blue" data-do="copy" data-text="${esc(P.link)}">${IC.link}Copy link</button>`}` : `<button class="big blue" data-do="pop:friends">${IC.link}Play with friends</button><button class="big play" data-do="play">${this.busy ? 'Joining' : `${IC.play}Play`}</button><button class="big pale mode" data-do="pop:modes" aria-expanded="${this.pop_ === 'modes'}"><small>Game mode</small>${MODES[p.mode].name}</button>`}</div>${n ? `<p class="crowd">${n} playing right now</p>` : ''}</div>${pop ? `<div class="veil"></div>${pop}` : ''}`;
    if (same) { const q = this.menu.querySelector('.shelf, .panel'); if (q) q.scrollTop = at; }
  }
  /** the party: how to get in, who has, and what is next */
  private gathered(P: NonNullable<ReturnType<Ui['party']>>, bots: string) {
    const q = P.p, m = q.map === 'any' ? null : MAPS[q.map], M = MODES[q.mode], H = P.host, open = 8 - q.pals.length, dot = (c: string) => `<i class="egg" style="background:${c}"></i>`;
    return `<div class="right party"><div class="box"><h3>Your party<small>${q.pals.length} of 8</small></h3>${P.ready ? `<div class="code"><p><b>${P.code}</b></p><button class="big go" data-do="copy" data-text="${esc(P.link)}">Copy link</button></div>` : '<p class="tip">Getting a code</p>'}
      <ul class="pals">${q.pals.map((k, i) => `<li>${dot(M.teams ? TEAMS[k.side].color : k.look.color)}<span>${esc(k.name)}</span>${i === 0 ? '<em>host</em>' : i === q.me ? '<em>you</em>' : ''}</li>`).join('')}${open ? `<li class="free">${open} ${open === 1 ? 'place' : 'places'} left</li>` : ''}</ul></div>
      <div class="box next"><h3>Next up</h3><div class="scene">${m ? `<img src="${url(`map_${m.id}.webp`)}" alt="">` : ''}<b>${m ? m.name : 'Surprise map'}</b>${H ? '<button data-do="step:-1" aria-label="Map before">&lsaquo;</button><button data-do="step:1" aria-label="Next map">&rsaquo;</button>' : ''}</div>${H ? `<div class="four">${Object.values(MODES).map((k) => `<button data-do="mode:${k.id}" aria-pressed="${q.mode === k.id}">${k.name}</button>`).join('')}</div><div class="seg bots">${(Object.keys(CREWS) as Crew[]).map((k) => `<button data-do="crew:${k}" aria-pressed="${q.crew === k}">${CREWS[k].name}</button>`).join('')}</div>${q.crew === 'none' ? '' : bots}<button class="link" data-do="pop:rules">${IC.rules}Match rules</button>` : `<p class="tip"><b>${M.name}</b> ${CREWS[q.crew].n ? '' : ', no bots'}<br>${esc(q.pals[0]?.name ?? 'The host')} starts the match.</p>`}</div></div>`;
  }
  /** who did it, for the next time the card is up */
  because(by: string, w: string, far: number) { this.why = by ? `<b>${esc(by)}</b> ${DID[w] ?? 'cracked'} you<small>${esc(how(w))}${far > 1 ? `, from ${Math.round(far)}m` : ''}</small>` : w === 'fall' ? '<b>You fell a long way</b>' : '<b>That was your own doing</b>'; this.view = 'main'; }
  /** between lives, or stopped for a moment: the day's challenges, the guns, Play, and everything else round the edge */
  show() {
    const S = this.state(), p = this.p, g = GUNS[p.gun], b = (d: string, i: string, t: string, on = false) => `<button data-do="${d}" aria-pressed="${on}">${i}${t}</button>`, R = S.room;
    const side = `<nav>${S.party ? b('regroup', IC.link, 'New match') : ''}${b('quit', IC.leave, S.party ? 'End the party' : 'Leave')}${b('view:keys', IC.keys, 'How to play', this.view === 'keys')}${b('view:settings', IC.settings, 'Settings', this.view === 'settings')}${S.mine ? b('view:rules', IC.rules, 'Match rules', this.view === 'rules') : ''}${b('full', IC.full, 'Full screen')}</nav>`;
    const main = this.view === 'settings' ? `<div class="box one"><h3>Settings</h3>${this.sliders()}</div>` : this.view === 'keys' ? `<div class="box one"><h3>How to play</h3>${this.keys()}</div>` : this.view === 'rules' ? `<div class="box one"><h3>Match rules</h3>${this.ruled(S.rules)}<button class="big pale" data-do="plain">Back to normal</button></div>` : this.today();
    const share = R ? `<div class="box room"><h3>Friends</h3><p>Code <b>${R.code}</b></p><button class="big pale" data-do="copy" data-text="${esc(R.link)}">Copy the link</button>${R.host ? `<button class="sw" role="switch" aria-checked="${R.open}" data-do="public"><i></i>Anyone can join</button>` : ''}</div>` : '';
    this.card.innerHTML = `<div class="side">${LOGO}${side}</div><div class="mid"><div class="why">${S.dead ? this.why : S.solo ? '<b>Paused</b>' : '<b>The match goes on</b>'}</div><div class="cols">${main}<div class="col"><div class="box arm"><h3>Change your gun?</h3>${this.guns(p.gun)}<p class="about"><b>${g.name}</b>${g.line}</p></div><button class="big play" data-do="resume" id="back">${IC.play}Play</button>${S.team >= 0 || S.dead ? `<div class="row">${S.team >= 0 ? `<button class="big side${1 - S.team}" data-do="side">${IC.flag}Join ${TEAMS[1 - S.team].name}</button>` : ''}${S.dead ? `<button class="big blue" data-do="watch">${IC.eye}Watch</button>` : ''}</div>` : ''}</div></div></div><div class="edge"><div class="box where"><h3>${S.map}</h3><p>${S.mode}</p></div>${share}</div>`;
    this.card.hidden = false;
  }
  hide() { this.card.hidden = true; this.view = 'main'; }
  /** seconds until one may go back in */
  wait(s: number) { const b = this.card.querySelector<HTMLButtonElement>('#back'); if (!b) return; const t = s > 0 ? `Play in ${s}` : 'Play'; if (b.textContent !== t) { b.innerHTML = s > 0 ? t : `${IC.play}Play`; b.disabled = s > 0; } }
  /** everyone in the match, best streak first */
  names(m: Match, me: Actor) {
    const l = m.best(), row = (a: Actor) => `<li class="${a === me ? 'me' : ''} ${m.teams ? `t${a.team}` : ''} ${a.state === 'out' ? 'gone' : ''}"><span>${esc(a.name)}</span>${!a.bot && a !== me ? '<i title="A real person"></i>' : ''}<b>${a.streak}</b></li>`;
    this.html('list', (m.teams ? [me.team, 1 - me.team].flatMap((t) => l.filter((a) => a.team === t)) : l).map(row).join(''));
  }
  /** what is said, and who comes and goes */
  log(who: string, t: string, col = '') { const l = document.createElement('li'); l.innerHTML = who ? `<b style="color:${col}">${esc(who)}:</b> ${esc(t)}` : `<b>${esc(t)}</b>`; const f = this.$('log'); f.append(l); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => l.classList.add('old'), 9000); }
  feed(a: string, w: string, b: string, ca: string, cb: string, mine: boolean, far = 0) { const l = document.createElement('li'); if (mine) l.className = 'mine'; l.innerHTML = a ? `<b style="color:${ca}">${esc(a)}</b> ${DID[w] ?? 'cracked'} <b style="color:${cb}">${esc(b)}</b>${far > 1 ? ` <small>${Math.round(far)}m</small>` : ''}` : `<b style="color:${cb}">${esc(b)}</b> ${w === 'fall' ? 'fell off' : 'went too far'}`; const f = this.$('feed'); f.append(l); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => l.remove(), 7000); }
  private callT = 0; private killT = 0;
  call(t: string, s = '', secs = 2.2) { const c = this.$('call'); c.innerHTML = `<strong>${esc(t)}</strong>${s ? `<span>${esc(s)}</span>` : ''}`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); clearTimeout(this.callT); this.callT = window.setTimeout(() => c.classList.remove('on'), secs * 1000); }
  kill(name: string, extra: string) { const c = this.$('kill'); c.innerHTML = `You cracked<strong>${esc(name)}</strong><span>${esc(extra)}</span>`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); clearTimeout(this.killT); this.killT = window.setTimeout(() => c.classList.remove('on'), 1900); }
  perk(w: Perk, streak: number) { const q = PERKS.find((k) => k.id === w)!; this.call(`x${streak} streak! ${q.name}`, q.line, 2.8); }
  pop(t: string) { const l = document.createElement('div'); l.textContent = t; const p = this.$('pop'); p.append(l); while (p.children.length > 3) p.firstChild!.remove(); setTimeout(() => l.remove(), 1500); }
  hit(mid: boolean, crack: boolean) { const t = this.$('tick'); t.className = ''; void t.offsetWidth; t.className = crack ? 'on crack' : mid ? 'on mid' : 'on'; }
  dir(a: number) { const d = document.createElement('i'); d.style.transform = `rotate(${a}rad)`; this.$('dirs').append(d); setTimeout(() => d.remove(), 900); const h = this.$('hurt'); h.className = ''; void h.offsetWidth; h.className = 'on'; }
  private marks = new Map<string, HTMLElement>();
  mark(id: string, on: boolean, x = 0, y = 0, text = '', cls = '') { let m = this.marks.get(id); if (!on) { if (m) m.hidden = true; return; } if (!m) { m = document.createElement('div'); m.innerHTML = '<i></i><span></span>'; this.$('marks').append(m); this.marks.set(id, m); } m.hidden = false; m.className = `mk ${cls}`; m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const s = m.lastChild as HTMLElement; if (s.textContent !== text) s.textContent = text; }
  unmark() { for (const m of this.marks.values()) m.hidden = true; }
}
