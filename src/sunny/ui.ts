import { COLORS, GUNS, HATS, LEVELS, MODES, PATTERNS, PERKS, PRIMARIES, REWARD, goals, price, type GunId, type Level, type Look, type ModeId, type Perk } from './data.ts';
import { MAPS, MAP_IDS, type MapId } from './maps.ts';
import type { Actor, Match } from './match.ts';
import type { OpenLobby } from '../boost/lobbies.ts';
import { url } from './kit.ts';
/** The menus and what is written over the picture while playing. */
export interface Prefs { name: string; look: Look; gun: GunId; map: MapId | 'any'; mode: ModeId; level: Level; online: boolean; sens: number; fov: number; vol: number; music: number; tier: number; invert: boolean; cracked: number; best: number; coins: number; own: string[]; day: number; done: number[] }
export type Tab = 'home' | 'shop' | 'friends' | 'settings';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LOGO = `<h1 class="logo" aria-label="Sunny Side Down"><span>Sunny</span><span>Side</span><span class="dn">D<i></i>wn</span></h1>`;
const CRUMB = '<svg class="cr" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13c-1-5 4-9 9-9 4 0 8 3 7 8-.4 5-4 8-9 8-4 0-6.500-3-7-7z" fill="#e0a13c"/><circle cx="9" cy="11" r="1.700" fill="#a8661c"/><circle cx="14" cy="9" r="1.300" fill="#a8661c"/><circle cx="13.500" cy="15" r="1.600" fill="#a8661c"/></svg>';
const FRIED = 'M60 8c22-4 34 10 38 26 3 12 16 18 13 38-3 21-22 22-33 32-12 11-32 12-45 0C22 94 8 90 7 70 6 54 16 48 20 34 25 18 40 11 60 8z';
export const HOW: Record<string, string> = { jam: 'Jam Session', chilli: 'chilli', spoon: 'wooden spoon', fall: 'a long drop' };
export const how = (h: string) => GUNS[h as GunId]?.name ?? HOW[h] ?? h;
/** what each of them does to an egg */
const DID: Record<string, string> = { spudder: 'mashed', mill: 'peppered', popper: 'popped', skewer: 'skewered', corker: 'corked', triple: 'toasted', jam: 'jammed', jammer: 'jammed', snapper: 'snapped', chilli: 'burned', spoon: 'spooned' };
export interface Acts { /** true when it is theirs now */ buy(v: string): boolean; play(): void; host(): void; join(c: string): void; set(p: Partial<Prefs>): void; click(): void; resume(): void; quit(): void; open(v: boolean): void; full(): void }
export class Ui {
  readonly root = document.getElementById('ui')!; tab: Tab = 'home'; note = ''; lobbies: OpenLobby[] = []; shots: Partial<Record<GunId, string>> = {}; busy = false; private modes = false; private readonly p: Prefs; private readonly a: Acts; private readonly q = new Map<string, HTMLElement>(); private readonly last = new Map<string, string>();
  readonly menu: HTMLElement; readonly hud: HTMLElement; readonly pause: HTMLElement; readonly out: HTMLElement;
  constructor(p: Prefs, a: Acts) {
    this.p = p; this.a = a;
    this.root.innerHTML = `<section id="menu" hidden></section><section id="hud" hidden>
      <div id="scope"><div class="lens"></div></div><div id="hurt"></div><div id="dirs"></div><div id="marks"></div>
      <div id="cross"><i></i><i></i><i></i><i></i></div><div id="hold" hidden><i id="hb"></i></div><div id="tick"><i></i><i></i><i></i><i></i></div>
      <ol id="list"></ol><div id="best"><b id="bs">x0</b><span>best<br>streak</span></div>
      <div id="top"><div class="team t0"><span id="s0">0</span></div><small id="goal"></small><div class="team t1"><span id="s1">0</span></div></div>
      <div id="purse">${CRUMB}<b id="coins">0</b><small id="ping"></small></div><ol id="feed"></ol><div id="call" role="status"></div><div id="kill" role="status"></div><div id="pop"></div>
      <div id="life"><svg viewBox="0 0 120 120" aria-hidden="true"><path d="${FRIED}" class="sh"/><path d="${FRIED}" class="wh" id="white"/><circle cx="60" cy="60" r="27" class="yk"/><circle cx="51" cy="50" r="5" class="gl"/></svg><span id="hp">100</span></div><div id="perks"></div>
      <div id="ammo"><div class="ch" id="chil"></div><b id="mag"></b><span id="spare"></span></div>
      </section><section id="out" hidden></section><section id="pause" hidden></section>`;
    const $ = (i: string) => this.root.querySelector<HTMLElement>(`#${i}`)!;
    this.menu = $('menu'); this.hud = $('hud'); this.pause = $('pause'); this.out = $('out');
    for (const e of this.root.querySelectorAll<HTMLElement>('[id]')) this.q.set(e.id, e);
    // (a picture the server fumbled is asked for again; 'error' does not bubble, so it is caught on the way down)
    this.root.addEventListener('error', (e) => { const i = e.target as HTMLImageElement, n = +(i.dataset?.again ?? 0); if (i.tagName !== 'IMG' || !i.getAttribute('src') || n >= 3) return; i.dataset.again = String(n + 1); setTimeout(() => (i.src = `${i.src.split('?')[0]}?again=${n + 1}`), 400 * (n + 1)); }, true);
    this.root.addEventListener('click', (e) => this.press(e)); this.root.addEventListener('input', (e) => this.typed(e)); this.root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).id === 'code') this.go(); e.stopPropagation(); });
  }
  $(i: string) { return this.q.get(i)!; }
  put(i: string, t: string) { if (this.last.get(i) !== t) { this.last.set(i, t); this.$(i).textContent = t; } }
  html(i: string, t: string) { if (this.last.get(i) !== t) { this.last.set(i, t); this.$(i).innerHTML = t; } }
  private go() { const c = (this.root.querySelector('#code') as HTMLInputElement | null)?.value.trim() ?? ''; if (/^[a-z0-9]{4}$/i.test(c)) this.a.join(c.toUpperCase()); else { this.note = 'A room code is four letters or numbers.'; this.draw(); } }
  private press(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b) { if (this.modes && !(e.target as HTMLElement).closest('.pop')) { this.modes = false; this.draw(); } return; }
    this.a.click(); const [w, v = ''] = b.dataset.do!.split(':');
    if (w === 'tab') { this.tab = v as Tab; this.note = ''; this.modes = false; this.draw(); this.a.set({}); }
    else if (w === 'modes') { this.modes = !this.modes; this.draw(); }
    else if (w === 'mode') this.set({ mode: v as ModeId }); else if (w === 'map') this.set({ map: v as MapId }); else if (w === 'level') this.set({ level: v as Level }); else if (w === 'gun') this.set({ gun: v as GunId });
    else if (w === 'online') this.set({ online: v === '1' });
    else if (w === 'look') { const [k, ...r] = v.split('='); if (!this.a.buy(r.join('='))) return this.draw(); this.set({ look: { ...this.p.look, [k]: r.join('=') } }); }
    else if (w === 'play') { this.modes = false; this.a.play(); } else if (w === 'host') this.a.host(); else if (w === 'go') this.go(); else if (w === 'join') this.a.join(v); else if (w === 'resume') this.a.resume(); else if (w === 'quit') this.a.quit(); else if (w === 'full') this.a.full();
    else if (w === 'tier') { this.a.set({ tier: +v }); location.reload(); } else if (w === 'invert') { this.a.set({ invert: !this.p.invert }); b.setAttribute('aria-checked', String(this.p.invert)); }
    else if (w === 'public') { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); this.a.open(on); }
    else if (w === 'copy') { void navigator.clipboard?.writeText(b.dataset.text ?? '').then(() => (b.textContent = 'Copied')); }
  }
  private typed(e: Event) { const i = e.target as HTMLInputElement; if (i.id === 'name') this.a.set({ name: i.value.slice(0, 14) }); else if (i.type === 'range') { this.a.set({ [i.name]: +i.value } as Partial<Prefs>); const o = i.parentElement!.querySelector('output'); if (o) o.textContent = i.dataset.pc ? `${Math.round(+i.value * 100)}%` : i.value; } }
  private set(o: Partial<Prefs>) { this.a.set(o); if (!this.menu.hidden) this.draw(); if (!this.out.hidden) this.picks(); if (!this.pause.hidden && o.gun) for (const g of this.pause.querySelectorAll('.gun')) g.setAttribute('aria-pressed', String((g as HTMLElement).dataset.do === `gun:${o.gun}`)); }
  private guns(sel: GunId) { return `<div class="guns">${PRIMARIES.map((g, i) => `<button class="gun" data-do="gun:${g}" aria-pressed="${sel === g}" title="${GUNS[g].name}: ${GUNS[g].line}" aria-label="${GUNS[g].name}"><kbd>${i + 1}</kbd><img src="${this.shots[g] ?? ''}" alt=""></button>`).join('')}</div>`; }
  private sliders() {
    const p = this.p, r = (n: string, k: keyof Prefs, a: number, b: number, s: number, pc = false) => `<label class="sl"><span>${n}</span><input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${p[k]}" ${pc ? 'data-pc="1"' : ''}><output>${pc ? `${Math.round(+p[k] * 100)}%` : p[k]}</output></label>`;
    return `<div class="sls">${r('Mouse speed', 'sens', 0.2, 3, 0.05)}${r('Field of view', 'fov', 65, 100, 1)}${r('Sound', 'vol', 0, 1, 0.05, true)}${r('Music', 'music', 0, 1, 0.05, true)}</div><div class="line"><span>Picture</span><div class="seg">${['Light', 'Good', 'Best'].map((n, i) => `<button data-do="tier:${i}" aria-pressed="${p.tier === i}">${n}</button>`).join('')}</div></div><button class="sw" role="switch" aria-checked="${p.invert}" data-do="invert"><i></i>Look up with the mouse down</button>`;
  }
  draw() {
    const p = this.p, tabs: [Tab, string][] = [['home', 'Home'], ['shop', 'Shop'], ['friends', 'Friends'], ['settings', 'Settings']], at = this.menu.querySelector('.panel')?.scrollTop ?? 0, same = this.menu.dataset.tab === this.tab, home = this.tab === 'home', g = GUNS[p.gun], live = document.activeElement?.id === 'name';
    if (live && same) return;
    const opts = (t: string, k: keyof Look, l: [string, string, number][], sw: (v: string) => string) => `<h3>${t}</h3><div class="opts ${k}">${l.map(([n, v, lv]) => { const no = price(lv) > 0 && !p.own.includes(v); return `<button data-do="look:${k}=${v}" aria-pressed="${p.look[k] === v}" class="${no ? (price(lv) > p.coins ? 'dear' : 'sale') : ''}" title="${n}${no ? `, ${price(lv)} crumbs` : ''}">${sw(v)}<span>${n}</span>${no ? `<em>${CRUMB}${price(lv)}</em>` : ''}</button>`; }).join('')}</div>`;
    const plain = PATTERNS.filter((q) => !q[1].startsWith('s_') || q[1] === 'plain'), stamps = PATTERNS.filter((q) => q[1].startsWith('s_'));
    const body = this.tab === 'shop' ? opts('Hats', 'hat', HATS, () => '') + opts('Emblems', 'pattern', stamps, () => '') + opts('Patterns', 'pattern', plain, () => '') + opts('Shells', 'color', COLORS, (v) => `<i style="background:${v}"></i>`)
      : this.tab === 'friends' ? `<h3>Play with friends</h3><p class="tip">Open a room and send them the code. Bots fill the empty places, and anyone can join halfway through.</p><button class="big alt" data-do="host">Open a room</button><h3>Join a room</h3><div class="row"><input id="code" maxlength="4" autocomplete="off" spellcheck="false" placeholder="Code" aria-label="Room code"><button class="big small" data-do="go">Join</button></div><h3>Open right now</h3><div class="rooms">${this.lobbies.length ? this.lobbies.map((l) => `<button data-do="join:${esc(l.code)}"><b>${esc(l.name)}</b><small>${esc(MODES[l.mode as ModeId]?.name ?? '')}, ${esc(MAPS[l.map as MapId]?.name ?? '')}</small><span>${l.players} of ${l.max}</span></button>`).join('') : '<p class="tip">Nobody has a match open. Press Play and yours will be the first.</p>'}</div>`
      : this.tab === 'settings' ? `<h3>Settings</h3>${this.sliders()}<button class="big alt" data-do="full">Full screen</button><h3>Controls</h3><p class="keys"><kbd>WASD</kbd><span>move, and climb ladders</span><kbd>Space</kbd><span>jump</span><kbd>Left click</kbd><span>shoot</span><kbd>Shift</kbd><span>aim (or right click)</span><kbd>R</kbd><span>reload</span><kbd>E</kbd><span>swap guns</span><kbd>Q</kbd><span>throw a chilli, hold for farther</span><kbd>F</kbd><span>wooden spoon</span></p>` : '';
    const pop = this.modes ? `<div class="pop"><h3>Game mode</h3><div class="modes">${Object.values(MODES).map((m) => `<button data-do="mode:${m.id}" aria-pressed="${p.mode === m.id}"><b>${m.name}</b><small>${m.line}</small></button>`).join('')}</div><h3>Map</h3><div class="maps"><button class="any" data-do="map:any" aria-pressed="${p.map === 'any'}"><b>Surprise me</b></button>${MAP_IDS.map((m) => `<button data-do="map:${m}" aria-pressed="${p.map === m}"><img src="${url(`map_${m}.webp`)}" alt=""><b>${MAPS[m].name}</b></button>`).join('')}</div><h3>Who with</h3><div class="seg"><button data-do="online:1" aria-pressed="${p.online}">Anyone online</button><button data-do="online:0" aria-pressed="${!p.online}">Only bots</button></div><h3>Bots</h3><div class="seg">${(Object.keys(LEVELS) as Level[]).map((l) => `<button data-do="level:${l}" aria-pressed="${p.level === l}">${LEVELS[l].name}</button>`).join('')}</div></div>` : '';
    this.menu.dataset.tab = this.tab; const n = this.lobbies.reduce((k, l) => k + l.players, 0);
    this.menu.innerHTML = `<div class="side">${LOGO}<input id="name" maxlength="14" value="${esc(p.name)}" autocomplete="off" spellcheck="false" aria-label="Your name"><nav>${tabs.map(([t, k]) => `<button data-do="tab:${t}" aria-pressed="${this.tab === t}">${k}</button>`).join('')}<a href="play.html?pick=1">All games</a></nav></div>
      <div class="wallet">${CRUMB}<b>${p.coins}</b></div>${body ? `<div class="panel">${body}</div>` : `<div class="today"><h3>Today</h3><ul class="goals">${goals(p.day).map((q, i) => `<li class="${p.done[i] >= q.n ? 'done' : ''}"><span>${q.text}</span><i><u style="width:${(100 * Math.min(p.done[i], q.n)) / q.n}%"></u></i><b>${p.done[i] >= q.n ? 'Done' : `${p.done[i]}/${q.n}`}</b></li>`).join('')}</ul><p class="each">${CRUMB}${REWARD} each</p></div>`}
      ${this.note ? `<p class="note" role="alert">${esc(this.note)}</p>` : ''}
      <div class="foot ${home ? '' : 'aside'}"><p class="about"><b>${g.name}</b>${g.line}</p>${this.guns(p.gun)}<div class="go"><button class="big alt" data-do="tab:friends">Play with friends</button><button class="big play" data-do="play">${this.busy ? 'Joining' : 'Play'}</button><button class="big mode" data-do="modes" aria-expanded="${this.modes}"><small>Game mode</small>${MODES[p.mode].name}</button></div>${n ? `<p class="crowd">${n} playing right now</p>` : ''}</div>${pop}`;
    if (same && this.menu.querySelector('.panel')) this.menu.querySelector('.panel')!.scrollTop = at;
  }
  /** what one who is out sees, and picks from */
  picks(by = '', w = '', far = 0) {
    if (by || w) this.out.dataset.why = by ? `<b>${esc(by)}</b> ${DID[w] ?? 'cracked'} you<small>${esc(how(w))}${far > 1 ? `, from ${Math.round(far)} away` : ''}</small>` : '<b>You fell a long way</b>';
    this.out.innerHTML = `<div class="why">${this.out.dataset.why ?? ''}</div><div class="again"><p class="about"><b>${GUNS[this.p.gun].name}</b>${GUNS[this.p.gun].line}</p>${this.guns(this.p.gun)}<p id="back"></p></div>`;
  }
  paused(room: { code: string; link: string; host: boolean; open: boolean } | null, solo: boolean) {
    this.pause.innerHTML = `<div class="card"><h2>${solo ? 'Paused' : 'The match goes on'}</h2>${this.guns(this.p.gun)}${room ? `<div class="room"><span>Room code</span><b>${room.code}</b><button data-do="copy" data-text="${esc(room.link)}">Copy the link</button>${room.host ? `<button class="sw" role="switch" aria-checked="${room.open}" data-do="public"><i></i>Anyone can join</button>` : ''}</div>` : ''}<button class="big" data-do="resume">Back to it</button>${this.sliders()}<div class="row"><button class="big alt" data-do="full">Full screen</button><button class="big alt" data-do="quit">Leave</button></div></div>`;
  }
  /** everyone in the match, best streak first */
  names(m: Match, me: Actor) {
    const l = m.best(), row = (a: Actor) => `<li class="${a === me ? 'me' : ''} ${m.teams ? `t${a.team}` : ''} ${a.state === 'out' ? 'gone' : ''}"><span>${esc(a.name)}</span><b>${a.streak}</b></li>`;
    this.html('list', (m.teams ? [me.team, 1 - me.team].flatMap((t) => l.filter((a) => a.team === t)) : l).map(row).join(''));
  }
  feed(a: string, w: string, b: string, ca: string, cb: string, mine: boolean) { const l = document.createElement('li'); if (mine) l.className = 'mine'; l.innerHTML = a ? `<b style="color:${ca}">${esc(a)}</b> ${DID[w] ?? 'cracked'} <b style="color:${cb}">${esc(b)}</b>` : `<b style="color:${cb}">${esc(b)}</b> ${w === 'fall' ? 'fell off' : 'went too far'}`; const f = this.$('feed'); f.append(l); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => l.remove(), 7000); }
  private callT = 0; private killT = 0;
  call(t: string, s = '', secs = 2.2) { const c = this.$('call'); c.innerHTML = `<strong>${esc(t)}</strong>${s ? `<span>${esc(s)}</span>` : ''}`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); clearTimeout(this.callT); this.callT = window.setTimeout(() => c.classList.remove('on'), secs * 1000); }
  kill(name: string, extra: string) { const c = this.$('kill'); c.innerHTML = `You cracked<strong>${esc(name)}</strong><span>${esc(extra)}</span>`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); clearTimeout(this.killT); this.killT = window.setTimeout(() => c.classList.remove('on'), 1900); }
  perk(w: Perk, streak: number) { const q = PERKS.find((k) => k.id === w)!; this.call(`x${streak} streak! ${q.name}`, q.line, 2.8); }
  pop(t: string) { const l = document.createElement('div'); l.textContent = t; const p = this.$('pop'); p.append(l); while (p.children.length > 3) p.firstChild!.remove(); setTimeout(() => l.remove(), 1500); }
  hit(crown: boolean, crack: boolean) { const t = this.$('tick'); t.className = ''; void t.offsetWidth; t.className = crack ? 'on crack' : crown ? 'on crown' : 'on'; }
  dir(a: number) { const d = document.createElement('i'); d.style.transform = `rotate(${a}rad)`; this.$('dirs').append(d); setTimeout(() => d.remove(), 900); const h = this.$('hurt'); h.className = ''; void h.offsetWidth; h.className = 'on'; }
  private marks = new Map<string, HTMLElement>();
  mark(id: string, on: boolean, x = 0, y = 0, text = '', cls = '') { let m = this.marks.get(id); if (!on) { if (m) m.hidden = true; return; } if (!m) { m = document.createElement('div'); m.innerHTML = '<i></i><span></span>'; this.$('marks').append(m); this.marks.set(id, m); } m.hidden = false; m.className = `mk ${cls}`; m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const s = m.lastChild as HTMLElement; if (s.textContent !== text) s.textContent = text; }
  unmark() { for (const m of this.marks.values()) m.hidden = true; }
}
