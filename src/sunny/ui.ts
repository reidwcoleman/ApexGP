import { BOOTS, CHILLI, COLORS, GUNS, HATS, LEVELS, MODES, PATTERNS, PRIMARIES, REWARD, TEAMS, goals, need, price, type GunId, type Level, type Look, type ModeId } from './data.ts';
import { MAPS, MAP_IDS, type MapId } from './maps.ts';
import type { Actor, Match } from './match.ts';
import type { OpenLobby } from '../boost/lobbies.ts';
import { url } from './kit.ts';
/** The menus and what is written over the picture while playing. */
export interface Prefs { name: string; look: Look; gun: GunId; map: MapId; mode: ModeId; level: Level; lv: number; xp: number; sens: number; fov: number; vol: number; music: number; tier: number; invert: boolean; hold: boolean; wins: number; cracked: number; coins: number; own: string[]; day: number; done: number[] }
export type Tab = 'play' | 'guns' | 'closet' | 'friends';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const LOGO = `<h1 class="logo" aria-label="Sunny Side Down"><span>Sunny</span><span>Side</span><span class="dn">D<i></i>wn</span></h1>`;
const CRUMB = '<svg class="cr" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13c-1-5 4-9 9-9 4 0 8 3 7 8-.4 5-4 8-9 8-4 0-6.500-3-7-7z" fill="#e0a13c"/><circle cx="9" cy="11" r="1.700" fill="#a8661c"/><circle cx="14" cy="9" r="1.300" fill="#a8661c"/><circle cx="13.500" cy="15" r="1.600" fill="#a8661c"/></svg>';
const EGG = 'M50 4C27 4 10 40 10 72c0 27 17 44 40 44s40-17 40-44C90 40 73 4 50 4z';
export const HOW: Record<string, string> = { jam: 'Jam Session', chilli: 'Chilli', spoon: 'Wooden spoon', fall: 'a long drop', time: 'the clock' };
export const how = (h: string) => GUNS[h as GunId]?.name ?? HOW[h] ?? h;
export interface Acts { /** true when it is theirs now */ buy(v: string): boolean; play(): void; host(): void; join(c: string): void; set(p: Partial<Prefs>): void; click(): void; resume(): void; quit(): void; again(): void; open(v: boolean): void; full(): void }
export class Ui {
  readonly root = document.getElementById('ui')!; readonly menu: HTMLElement; readonly hud: HTMLElement; readonly pause: HTMLElement; readonly end: HTMLElement; readonly out: HTMLElement; tab: Tab = 'play'; shots: Partial<Record<GunId, string>> = {}; lobbies: OpenLobby[] = []; online = -1; note = ''; private readonly p: Prefs; private readonly a: Acts; private readonly q = new Map<string, HTMLElement>(); private last = new Map<string, string>();
  constructor(p: Prefs, a: Acts) {
    this.p = p; this.a = a;
    this.root.innerHTML = `<section id="menu" hidden></section><section id="hud" hidden>
      <div id="scope"><div class="lens"></div></div><div id="hurt"></div><div id="dirs"></div><div id="marks"></div>
      <div id="cross"><i></i><i></i><i></i><i></i><b></b></div><div id="hold" hidden><i id="hb"></i></div><div id="tick"><i></i><i></i><i></i><i></i></div>
      <div id="top"><div class="team t0"><span id="s0">0</span></div><div class="mid"><strong id="clock">0:00</strong><small id="goal"></small></div><div class="team t1"><span id="s1">0</span></div></div>
      <ol id="feed"></ol><div id="call" role="status"></div><div id="pop"></div>
      <div id="life"><svg viewBox="0 0 100 120" aria-hidden="true"><defs><clipPath id="ec"><path d="${EGG}"/></clipPath></defs><path d="${EGG}" class="bg"/><g clip-path="url(#ec)"><rect id="hpf" x="0" y="0" width="100" height="120"/></g><path d="M22 50l12 9-7 12 14 8-5 13M78 36L64 47l8 11-14 7" class="ck" id="hck"/><path d="${EGG}" class="ln"/></svg><span id="hp">100</span></div>
      <div id="ammo"><div class="gn" id="gname"></div><div class="nm"><b id="mag"></b><span id="spare"></span></div><div class="ch" id="chil"></div></div>
      <div id="run" hidden><strong>Your shell is gone. Run to a nest!</strong><div class="tb"><i id="rt"></i></div></div><div id="ping"></div>
      </section><section id="out" hidden></section><section id="board" hidden></section><section id="pause" hidden></section><section id="end" hidden></section>`;
    const $ = (i: string) => this.root.querySelector<HTMLElement>(`#${i}`)!;
    this.menu = $('menu'); this.hud = $('hud'); this.pause = $('pause'); this.end = $('end'); this.out = $('out');
    for (const e of this.root.querySelectorAll<HTMLElement>('[id]')) this.q.set(e.id, e);
    // (a picture the server fumbled is asked for again; 'error' does not bubble, so it is caught on the way down)
    this.root.addEventListener('error', (e) => { const i = e.target as HTMLImageElement, n = +(i.dataset?.again ?? 0); if (i.tagName !== 'IMG' || !i.getAttribute('src') || n >= 3) return; i.dataset.again = String(n + 1); setTimeout(() => (i.src = `${i.src.split('?')[0]}?again=${n + 1}`), 400 * (n + 1)); }, true);
    this.root.addEventListener('click', (e) => this.press(e)); this.root.addEventListener('input', (e) => this.typed(e)); this.root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).id === 'code') this.go(); e.stopPropagation(); });
  }
  $(i: string) { return this.q.get(i)!; }
  put(i: string, t: string) { if (this.last.get(i) !== t) { this.last.set(i, t); this.$(i).textContent = t; } }
  private go() { const c = (this.root.querySelector('#code') as HTMLInputElement | null)?.value.trim() ?? ''; if (/^[a-z0-9]{4}$/i.test(c)) this.a.join(c.toUpperCase()); else { this.note = 'A room code is four letters or numbers.'; this.draw(); } }
  private press(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
    this.a.click(); const [w, v = ''] = b.dataset.do!.split(':');
    if (w === 'tab') { this.tab = v as Tab; this.note = ''; this.draw(); this.a.set({}); }
    else if (w === 'mode') this.set({ mode: v as ModeId }); else if (w === 'map') this.set({ map: v as MapId }); else if (w === 'level') this.set({ level: v as Level }); else if (w === 'gun') this.set({ gun: v as GunId });
    else if (w === 'look') { const [k, ...r] = v.split('='); if (!this.a.buy(r.join('='))) return this.draw(); this.set({ look: { ...this.p.look, [k]: r.join('=') } }); }
    else if (w === 'play') this.a.play(); else if (w === 'host') this.a.host(); else if (w === 'go') this.go(); else if (w === 'join') this.a.join(v); else if (w === 'resume') this.a.resume(); else if (w === 'quit') this.a.quit(); else if (w === 'again') this.a.again(); else if (w === 'full') this.a.full();
    else if (w === 'tier') { this.a.set({ tier: +v }); location.reload(); } else if (w === 'invert') { this.a.set({ invert: !this.p.invert }); b.setAttribute('aria-checked', String(this.p.invert)); }
    else if (w === 'public') { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); this.a.open(on); }
    else if (w === 'copy') { void navigator.clipboard?.writeText(b.dataset.text ?? '').then(() => (b.textContent = 'Copied')); }
  }
  private typed(e: Event) { const i = e.target as HTMLInputElement; if (i.id === 'name') this.a.set({ name: i.value.slice(0, 14) }); else if (i.type === 'range') { this.a.set({ [i.name]: +i.value } as Partial<Prefs>); const o = i.parentElement!.querySelector('output'); if (o) o.textContent = i.dataset.pc ? `${Math.round(+i.value * 100)}%` : i.value; } }
  private set(o: Partial<Prefs>) { this.a.set(o); if (!this.menu.hidden) this.draw(); if (!this.out.hidden) this.picks(); }
  private guns(sel: GunId) { return PRIMARIES.map((g, i) => `<button class="gun" data-do="gun:${g}" aria-pressed="${sel === g}"><kbd>${i + 1}</kbd><img src="${this.shots[g] ?? ''}" alt=""><b>${GUNS[g].name}</b><small>${GUNS[g].kind}</small></button>`).join(''); }
  draw() {
    const p = this.p, tabs: [Tab, string][] = [['play', 'Play'], ['guns', 'Guns'], ['closet', 'Shop'], ['friends', 'Friends']], at = this.menu.querySelector('.panel')?.scrollTop ?? 0, same = this.menu.dataset.tab === this.tab;
    const meter = (n: string, v: number) => `<div class="mt"><span>${n}</span><i><b style="width:${Math.round(Math.max(0.06, Math.min(1, v)) * 100)}%"></b></i></div>`, g = GUNS[p.gun];
    const opts = (t: string, k: keyof Look, l: [string, string, number][], sw: (v: string) => string) => `<h3>${t}</h3><div class="opts ${k}">${l.map(([n, v, lv]) => { const no = price(lv) > 0 && !p.own.includes(v); return `<button data-do="look:${k}=${v}" aria-pressed="${p.look[k] === v}" class="${no ? (price(lv) > p.coins ? 'dear' : 'sale') : ''}" title="${n}${no ? `, ${price(lv)} crumbs` : ''}">${sw(v)}<span>${n}</span>${no ? `<em>${CRUMB}${price(lv)}</em>` : ''}</button>`; }).join('')}</div>`;
    const body = this.tab === 'play'
      ? `<h3>Game</h3><div class="modes">${Object.values(MODES).map((m) => `<button data-do="mode:${m.id}" aria-pressed="${p.mode === m.id}"><b>${m.name}</b><small>${m.line}</small></button>`).join('')}</div><h3>Place</h3><div class="maps">${MAP_IDS.map((m) => `<button data-do="map:${m}" aria-pressed="${p.map === m}"><img src="${url(`map_${m}.webp`)}" alt=""><b>${MAPS[m].name}</b></button>`).join('')}</div><h3>Bots</h3><div class="seg">${(Object.keys(LEVELS) as Level[]).map((l) => `<button data-do="level:${l}" aria-pressed="${p.level === l}">${LEVELS[l].name}</button>`).join('')}</div>`
      : this.tab === 'guns' ? `<div class="guns">${this.guns(p.gun)}</div><div class="about"><p>${g.line}</p>${meter('Punch', (g.dmg * g.pellets) / 105)}${meter('Speed', g.rpm / 950)}${meter('Reach', g.lob ? 0.5 : g.fade / 80)}${meter('Rounds', g.mag / 42)}</div><p class="tip">You also carry a Snapper sidearm, ${CHILLI.carry} chillies to throw and a wooden spoon.</p>`
      : this.tab === 'closet' ? opts('Hat', 'hat', HATS, () => '') + opts('Shell', 'color', COLORS, (v) => `<i style="background:${v}"></i>`) + opts('Pattern', 'pattern', PATTERNS, () => '') + opts('Boots', 'boots', BOOTS, (v) => `<i style="background:${v}"></i>`)
      : `<h3>Play together</h3><p class="tip">Open a room and give your friends the code. Bots fill the empty places, and anyone can join halfway through.</p><button class="big alt" data-do="host">Open a room</button><h3>Join a room</h3><div class="row"><input id="code" maxlength="4" autocomplete="off" spellcheck="false" placeholder="Code" aria-label="Room code"><button class="big small" data-do="go">Join</button></div><h3>Public rooms</h3><div class="rooms">${this.lobbies.length ? this.lobbies.map((l) => `<button data-do="join:${esc(l.code)}"><b>${esc(l.name)}</b><small>${esc(l.mode)}, ${esc(l.map)}</small><span>${l.players} of ${l.max}</span></button>`).join('') : '<p class="tip">Nobody has a public room open right now.</p>'}</div>`;
    this.menu.dataset.tab = this.tab;
    this.menu.innerHTML = `<div class="left">${LOGO}<nav>${tabs.map(([t, n]) => `<button data-do="tab:${t}" aria-pressed="${this.tab === t}">${n}</button>`).join('')}</nav><div class="panel">${body}</div>${this.note ? `<p class="note" role="alert">${esc(this.note)}</p>` : ''}<button class="big play" data-do="play">Play</button></div>
      <div class="who"><label><span>Your name</span><input id="name" maxlength="14" value="${esc(p.name)}" autocomplete="off" spellcheck="false"></label><div class="lv"><b>Level ${p.lv}</b><i><u style="width:${(100 * p.xp) / need(p.lv)}%"></u></i></div><p class="purse">${CRUMB}<b>${p.coins}</b> crumbs</p><h3>Today</h3><ul class="goals">${goals(p.day).map((g, i) => `<li class="${p.done[i] >= g.n ? 'done' : ''}"><span>${g.text}</span><b>${p.done[i] >= g.n ? 'Done' : `${p.done[i]} of ${g.n}`}</b></li>`).join('')}</ul><p class="each">${REWARD} crumbs each</p></div>
      <a class="back" href="play.html?pick=1">All games</a><p class="keys"><kbd>WASD</kbd> move <kbd>Space</kbd> jump <kbd>Shift</kbd> aim <kbd>R</kbd> reload <kbd>E</kbd> swap <kbd>Q</kbd> hold to throw <kbd>F</kbd> spoon</p>`;
    if (same) this.menu.querySelector('.panel')!.scrollTop = at;
  }
  /** what a player who is out picks from */
  picks(by = '', w = '') { if (by || w) this.out.dataset.why = by ? `${by} cracked you with ${/^(the|a) /.test(w) ? w : `the ${w}`}` : `Undone by ${w}`; this.out.innerHTML = `<h2>${esc(this.out.dataset.why ?? '')}</h2><p id="back"></p><div class="guns">${this.guns(this.p.gun)}</div>`; }
  paused(room: { code: string; link: string; host: boolean; open: boolean } | null, solo: boolean) {
    const p = this.p, r = (n: string, k: keyof Prefs, a: number, b: number, s: number, pc = false) => `<label class="sl"><span>${n}</span><input type="range" name="${k}" min="${a}" max="${b}" step="${s}" value="${p[k]}" ${pc ? 'data-pc="1"' : ''}><output>${pc ? `${Math.round(+p[k] * 100)}%` : p[k]}</output></label>`;
    this.pause.innerHTML = `<div class="card"><h2>${solo ? 'Paused' : 'Still running'}</h2>${room ? `<div class="room"><span>Room code</span><b>${room.code}</b><button data-do="copy" data-text="${esc(room.link)}">Copy the link</button>${room.host ? `<button class="sw" role="switch" aria-checked="${room.open}" data-do="public"><i></i>Anyone can join</button>` : ''}</div>` : ''}<button class="big" data-do="resume">Back to it</button><div class="sls">${r('Mouse speed', 'sens', 0.2, 3, 0.05)}${r('Field of view', 'fov', 65, 100, 1)}${r('Sound', 'vol', 0, 1, 0.05, true)}${r('Music', 'music', 0, 1, 0.05, true)}</div><div class="line"><span>Picture</span><div class="seg">${['Light', 'Good', 'Best'].map((n, i) => `<button data-do="tier:${i}" aria-pressed="${p.tier === i}">${n}</button>`).join('')}</div></div><button class="sw" role="switch" aria-checked="${p.invert}" data-do="invert"><i></i>Look up with the mouse down</button><div class="row"><button class="big alt" data-do="full">Full screen</button><button class="big alt" data-do="quit">Leave</button></div></div>`;
  }
  private rows(m: Match, me: Actor) { const l = m.best(), row = (a: Actor) => `<tr class="${a === me ? 'me' : ''} ${m.teams ? `t${a.team}` : ''}"><td>${esc(a.name)}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.score}</td></tr>`, head = (n: string) => `<tr><th>${n}</th><th>Cracked</th><th>Lost</th><th>Points</th></tr>`; return m.teams ? `<div class="two">${[0, 1].map((t) => `<table class="t${t}">${head(TEAMS[t].name)}${l.filter((a) => a.team === t).sort((a, b) => b.score - a.score).map(row).join('')}</table>`).join('')}</div>` : `<table>${head('Egg')}${l.map(row).join('')}</table>`; }
  board(m: Match | null, me: Actor | null) { const b = this.$('board'); if (!m || !me) { b.hidden = true; return; } b.hidden = false; b.innerHTML = `<div class="card">${this.rows(m, me)}</div>`; }
  over(m: Match, me: Actor, gain: number, crumbs: number, guest: boolean) {
    const t = m.teams ? (m.won < 0 ? 'A draw' : m.won === me.team ? 'Your basket wins!' : `${TEAMS[m.won].name} wins`) : m.won === me.id ? 'Top egg!' : `${m.actors[m.won]?.name ?? 'Somebody'} is top egg`;
    this.end.innerHTML = `<div class="card"><h2>${esc(t)}</h2>${m.teams ? `<p class="fin"><b class="t0">${Math.floor(m.team[0])}</b><b class="t1">${Math.floor(m.team[1])}</b></p>` : ''}${this.rows(m, me)}<div class="lv"><b>Level ${this.p.lv}</b><i><u style="width:${(100 * this.p.xp) / need(this.p.lv)}%"></u></i><span>+${gain} points</span></div><p class="got">${CRUMB}You earned ${crumbs} crumbs</p><div class="row">${guest ? '<p class="tip" id="nxt">The host is setting up the next match.</p>' : '<button class="big" data-do="again">Next match <span id="nxt"></span></button>'}<button class="big alt" data-do="quit">Menu</button></div></div>`;
  }
  feed(a: string, w: string, b: string, ca: string, cb: string, mine: boolean) { const l = document.createElement('li'); if (mine) l.className = 'mine'; l.innerHTML = `${a ? `<b style="color:${ca}">${esc(a)}</b>` : ''}<span>${esc(w)}</span><b style="color:${cb}">${esc(b)}</b>`; const f = this.$('feed'); f.append(l); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => l.remove(), 5500); }
  private callT = 0;
  call(t: string, s = '', secs = 2.2) { const c = this.$('call'); c.innerHTML = `<strong>${esc(t)}</strong>${s ? `<span>${esc(s)}</span>` : ''}`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); clearTimeout(this.callT); this.callT = window.setTimeout(() => c.classList.remove('on'), secs * 1000); }
  pop(t: string) { const l = document.createElement('div'); l.textContent = t; const p = this.$('pop'); p.append(l); while (p.children.length > 4) p.firstChild!.remove(); setTimeout(() => l.remove(), 1500); }
  hit(crown: boolean, crack: boolean) { const t = this.$('tick'); t.className = ''; void t.offsetWidth; t.className = crack ? 'on crack' : crown ? 'on crown' : 'on'; }
  dir(a: number) { const d = document.createElement('i'); d.style.transform = `rotate(${a}rad)`; this.$('dirs').append(d); setTimeout(() => d.remove(), 900); const h = this.$('hurt'); h.className = ''; void h.offsetWidth; h.className = 'on'; }
  private marks = new Map<string, HTMLElement>();
  mark(id: string, on: boolean, x = 0, y = 0, text = '', cls = '') { let m = this.marks.get(id); if (!on) { if (m) m.hidden = true; return; } if (!m) { m = document.createElement('div'); m.innerHTML = '<i></i><span></span>'; this.$('marks').append(m); this.marks.set(id, m); } m.hidden = false; m.className = `mk ${cls}`; m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const s = m.lastChild as HTMLElement; if (s.textContent !== text) s.textContent = text; }
}
