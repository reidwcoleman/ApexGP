import './hud.css';
import { GADS, gadsFor, GUNS, PEOPLE, person, type Gad, type GunId } from './arms.ts';
import { PLANS, type PlanId } from './building.ts';
import { HELP, type Kind } from './ctl.ts';
import { BOOSTS, MODES, WAVES, type Actor, type Boost, type Match, type Mode, type Phase, type WORTH } from './match.ts';
import { FINISHES, type Progress } from './progress.ts';

const $ = <T extends HTMLElement>(html: string) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as T; };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const clock = (s: number) => `${Math.floor(Math.max(0, Math.ceil(s)) / 60)}:${String(Math.max(0, Math.ceil(s)) % 60).padStart(2, '0')}`;
export const saved = { get: (k: string, d: string) => { try { return localStorage.getItem('kickplate.' + k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem('kickplate.' + k, v); } catch { /* private window */ } } };

export interface Picks { name: string; in: string; hold: string; inGun: GunId; holdGun: GunId; inGad: Gad; holdGad: Gad; skill: number; size: number; mode: Mode }
export const picks = (): Picks => {
  const p = { name: '', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', inGad: 'stun', holdGad: 'barb', skill: 0.5, size: 5, mode: 'siege' } as Picks;
  try { Object.assign(p, JSON.parse(saved.get('picks', '{}'))); } catch { /* as they are */ }
  // (somebody they picked who has gone, or changed sides, since)
  if (person(p.in).side !== 'in') p.in = 'dace';
  if (person(p.hold).side !== 'hold') p.hold = 'mott';
  if (!MODES.some((m) => m.id === p.mode)) p.mode = 'siege';
  if (GADS[p.inGad]?.side !== 'in') p.inGad = 'stun';
  if (GADS[p.holdGad]?.side !== 'hold') p.holdGad = 'barb';
  return p;
};
const PAID: Record<keyof typeof WORTH, string> = { kill: 'Finished', down: 'Down', head: 'To the head', assist: 'Helped', raise: 'Got up', set: 'Drill set', smash: 'Drill smashed', steel: 'Steel up', board: 'Boarded', spot: 'Spotted', found: 'Safes found', gadget: 'Gadget broken', wall: 'Through the wall', kick: 'Put a boot through it', streak: 'On a run', wave: 'Wave held', boost: 'Power-up' };
const TOOL: Record<string, string> = { ram: 'Ram', cutter: 'Frame charge', eye: 'Camera', gas: 'Smoke', lance: 'Lance', pulse: 'Reader', cover: 'Steel cover', snag: 'Trip wire', patch: 'Patch', jam: 'Jammer', trap: 'Door trap' };

/** what the buttons are called on whatever they are playing with */
const by = () => ({ mouse: { use: 'F', tool: 'T', knife: 'V', go: 'Enter' }, trackpad: { use: 'F', tool: 'Q', knife: 'H', go: 'Enter' }, touch: { use: 'Hand', tool: 'Tool', knife: 'the fist', go: '' }, pad: { use: 'X', tool: 'LB', knife: 'R3', go: '' } })[(document.getElementById('ui')!.dataset.by ?? 'mouse') as Kind];

export interface Look { tier: number; sens: number; vol: number; kind: Kind; layout: 'mouse' | 'trackpad'; help: boolean; map: PlanId; set: (k: 'tier' | 'sens' | 'vol' | 'help', v: number) => void; setLayout: (l: 'mouse' | 'trackpad') => void; setMap: (id: PlanId) => Promise<void>; paint: (id: string) => void }

export class Hud {
  readonly root = document.getElementById('ui')!;
  readonly hud = $(`<div class="hud" hidden>
    <div class="top"><div class="team a"></div><div class="mid"><b class="clock"></b><span class="score"></span></div><div class="team b"></div></div>
    <div class="room"></div><div class="task"></div><div class="feed"></div>
    <div class="cross"><i></i><i></i><i></i><i></i><u></u></div><div class="dot"></div><div class="mark"></div><div class="dirs"></div>
    <div class="paid"></div><div class="white"></div><div class="screen" hidden><b></b><span></span><em></em></div><div class="news"></div><div class="board" hidden></div>
    <div class="use" hidden><span></span><i><b></b></i></div>
    <div class="run"></div><div class="boosts"></div><div class="hp"><b></b><i><u></u></i><span class="who"></span></div>
    <div class="gun"><div class="kit"></div><b></b><span></span><em></em></div>
    <div class="card" hidden></div><div class="call"></div><div class="hurt"></div><div class="scope" hidden></div><div class="pins"></div>
  </div>`);
  readonly menu = $('<div class="menu"></div>');
  /** (each looked up once, and kept) */
  private readonly had = new Map<string, HTMLElement>();
  private readonly q = <T extends HTMLElement = HTMLElement>(s: string) => { let e = this.had.get(s); if (!e) this.had.set(s, (e = this.hud.querySelector<T>(s)!)); return e as T; };
  /** what is written is looked at ten times a second, which is as fast as anybody reads; what moves, every frame */
  private readT = 0;
  private markT = 0; private callT = 0; private hurtK = 0;

  constructor() { this.root.append(this.hud, this.menu); }

  update(dt: number, m: Match, me: Actor, use: { label: string; key: string; k: number } | null, view: { aim: number; spread: number }, watching: string, keys: { gad: string; tool: string; feed: string; off: boolean; board: boolean }) {
    const floor = me.alive && me.down > 0;
    if ((this.readT -= dt) <= 0) { this.readT = 0.1; this.write(m, me, watching, keys, floor); }
    const u = this.q('.use');
    u.hidden = !use;
    if (use) { const t = `<kbd>${use.key}</kbd> ${use.label}`; if (u.dataset.t !== t) { u.dataset.t = t; u.firstElementChild!.innerHTML = t; } (u.querySelector('b') as HTMLElement).style.transform = `scaleX(${use.k})`; u.classList.toggle('on', use.k > 0); }
    const x = this.q('.cross');
    x.style.opacity = me.alive && !watching && !keys.off && !floor && m.phase !== 'ready' ? String(Math.max(0, 1 - view.aim * 1.6)) : '0';
    x.style.setProperty('--g', `${(5 + view.spread * innerHeight * 0.62).toFixed(1)}px`);
    this.q('.dot').style.opacity = me.alive && !watching && !keys.off && !floor && me.reload <= 0 && ['carbine', 'smg'].includes(me.guns[me.held]) && view.aim > 0.8 ? '1' : '0';
    this.q('.scope').hidden = !(me.alive && !watching && !keys.off && !floor && me.guns[me.held] === 'dmr' && view.aim > 0.82);
    this.markT -= dt; this.callT -= dt;
    if (this.runT > 0 && (this.runT -= dt) <= 0) this.q('.run').className = 'run';
    this.hurtK = Math.max(0, this.hurtK - dt * 1.2);
    this.q('.mark').style.opacity = String(Math.max(0, Math.min(1, this.markT * 6)));
    this.q('.call').classList.toggle('on', this.callT > 0);
    this.q('.hurt').style.opacity = String(Math.min(0.9, this.hurtK + (me.alive && me.hp < 40 && !keys.off ? (floor ? 0.55 : 0.25) + 0.08 * Math.sin(performance.now() / 260) : 0)));
  }
  private write(m: Match, me: Actor, watching: string, keys: { gad: string; tool: string; feed: string; board: boolean }, floor: boolean) {
    this.q('.clock').textContent = m.phase === 'after' || m.phase === 'over' ? '' : clock(m.clock);
    this.q('.clock').classList.toggle('hot', m.phase === 'live' && (m.clock < 20 || m.drill.on >= 0));
    const hold = m.mode === 'hold', sc = hold ? `Wave ${Math.max(1, m.wave)} of ${WAVES}` : `${m.score[me.team]} : ${m.score[1 - me.team]}${m.mode === 'scrap' ? ` to ${m.goal}` : ''}`;
    if (this.q('.score').textContent !== sc) this.q('.score').textContent = sc;
    this.hud.dataset.mode = m.mode;
    for (const [k, t] of [['.a', me.team], ['.b', 1 - me.team]] as const) {
      const h = m.actors.filter((a) => a.team === t && (!hold || t === me.team || a.alive)).map((a) => `<i class="${a.alive ? (a.down > 0 ? 'floor' : '') : 'gone'}${a.id === me.id ? ' me' : ''}">${t === me.team && a.alive ? person(a.who).name[0] : ''}</i>`).join('');
      const e = this.q('.team' + k);
      if (e.innerHTML !== h) e.innerHTML = h;
    }
    const atk = m.attacks(me), on = m.drill.on >= 0, site = m.site.name;
    const task = m.phase === 'ready' || m.phase === 'after' || m.phase === 'over' ? '' : m.mode === 'scrap' ? (me.alive ? '' : `Back in ${Math.max(1, Math.ceil(me.back))}`) : hold && !on ? (m.phase === 'prep' ? `Wave ${m.wave} is coming${by().go && !m.ask && m.actors.filter((a) => !a.bot).length < 2 ? `. ${by().go} starts it now` : ''}` : `${m.left} left`) : on ? (atk ? 'Keep them off the drill' : 'Smash the drill') : m.phase === 'prep' ? (atk ? (m.found ? `Found: ${site}` : 'Find out which rooms the safes are in') : `Get ready: ${site}`) : atk ? `Set the drill on a safe: ${site}` : `Keep them off the safes: ${site}`;
    if (this.q('.task').textContent !== task) this.q('.task').textContent = task;
    this.q('.hp b').textContent = String(floor ? Math.ceil(me.down) : Math.max(0, Math.ceil(me.hp)));
    this.q('.hp u').style.transform = `scaleX(${floor ? me.down / 32 : Math.min(1, Math.max(0, me.hp) / 100)})`;
    this.q('.hp').classList.toggle('plate', me.hp > 100);
    const bo = (['rage', 'fleet', 'sight'] as const).filter((k) => me.alive && me[k] > 0).map((k) => `<span class="${k}"><b>${BOOSTS[k].name}</b> ${Math.ceil(me[k])}</span>`).join('') + (m.mode !== 'siege' && me.alive && me.streak > 1 ? `<span><b>${me.streak}</b> in a row</span>` : '');
    if (this.q('.boosts').innerHTML !== bo) this.q('.boosts').innerHTML = bo;
    this.q('.hp').classList.toggle('low', me.hp < 35);
    const p = person(me.who), am = me.ammo[me.held], g = GUNS[me.guns[me.held]];
    this.hud.classList.toggle('dead', !me.alive);
    this.q('.who').textContent = watching ? `Watching ${watching}` : p.name;
    if (am) { this.q('.gun b').textContent = String(am.mag); this.q('.gun span').textContent = String(am.spare); this.q('.gun b').classList.toggle('low', am.mag <= g.mag * 0.25); }
    this.q('.gun em').textContent = me.reload > 0 ? 'Reloading' : g.name;
    const key = (k: string, t: string, n: number) => `<span class="${n > 0 ? '' : 'none'}"><kbd>${k}</kbd> ${t}${n < 90 ? ` ${n}` : ''}</span>`;
    const kit = (p.tool === 'listen' ? '<span>Stand still to hear them</span>' : key(keys.tool, TOOL[p.tool], me.tool)) + key(keys.gad, GADS[me.gad].name, me.gads || (me.gad === 'puck' && m.things.some((t) => t.what === 'puck' && t.id === me.id) ? 1 : 0)) + (me.rover ? key(keys.feed, 'Rover', me.rover.left + (me.rover.on ? 1 : 0)) : key(keys.feed, 'Cameras', m.things.filter((t) => t.team === me.team && (t.what === 'cam' || t.what === 'eye')).length)) + (me.steel ? key(by().use, 'Steel', me.steel) : '');
    if (this.q('.kit').innerHTML !== kit) this.q('.kit').innerHTML = kit;
    const bd = this.q('.board');
    if (bd.hidden === keys.board) bd.hidden = !keys.board;
    if (keys.board) { const h = this.scores(m, me); if (bd.dataset.h !== h) { bd.dataset.h = h; bd.innerHTML = h; } }
  }
  /** what they have just been paid for, one line over another */
  points(what: keyof typeof WORTH, n: number, of?: string) {
    const e = this.q('.paid'), d = $(`<div class="${n >= 60 ? 'big' : ''}"><b>+${n}</b> ${PAID[what]}${of ? ` <i>${esc(of)}</i>` : ''}</div>`);
    e.append(d);
    while (e.children.length > 4) e.firstChild!.remove();
    setTimeout(() => d.classList.add('old'), 1900);
    setTimeout(() => d.remove(), 2300);
  }
  private runT = 0;
  /** two or more inside a few seconds: said large, under the sights */
  run(n: number) { const e = this.q('.run'); e.textContent = n === 2 ? 'Two' : n === 3 ? 'Three' : n === 4 ? 'Four' : `${n}`; e.className = 'run'; void e.offsetWidth; e.className = `run on k${Math.min(5, n)}`; this.runT = 1.5; }
  private newsQ = 0;
  news(title: string, note: string) { const d = $(`<div><b>${esc(title)}</b><span>${esc(note)}</span></div>`); setTimeout(() => { this.q('.news').append(d); setTimeout(() => d.classList.add('old'), 3600); setTimeout(() => { d.remove(); this.newsQ--; }, 4100); }, this.newsQ++ * 1200); }
  blind(secs: number) { const e = this.q('.white'); e.style.animation = 'none'; void e.offsetWidth; e.style.animation = `kp-white ${Math.max(0.6, secs).toFixed(2)}s forwards`; }
  /** looking out of a rover or a camera: whose, and what the keys do there */
  screen(name: string | null, note = '') {
    const e = this.q('.screen');
    e.hidden = !name;
    this.hud.classList.toggle('off', !!name);
    if (!name) return;
    const k = { mouse: ['Click', 'B', 'Z'], trackpad: ['Space', 'B', 'T'], touch: ['Fire', 'Screen', 'Pin'], pad: ['RT', 'Up', 'Down'] }[(this.root.dataset.by ?? 'mouse') as Kind];
    e.children[0].textContent = name;
    e.children[1].textContent = note;
    e.children[2].innerHTML = `<kbd>${k[0]}</kbd> Next <kbd>${k[2]}</kbd> Mark <kbd>${k[1]}</kbd> Put it away`;
  }
  /** everybody and what they have done, for as long as the key is held */
  private scores(m: Match, me: Actor) {
    const row = (a: Actor) => `<tr class="${a.id === me.id ? 'me' : ''}${a.alive ? '' : ' out'}"><td>${esc(a.name)}</td><td>${a.team === me.team ? person(a.who).name : ''}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.points}</td></tr>`;
    return `<div class="tables">${[me.team, 1 - me.team].map((t, i) => `<table><thead><tr><th>${i ? 'Them' : 'Us'} ${m.score[t]}</th><th></th><th>Kills</th><th>Deaths</th><th>Points</th></tr></thead><tbody>${m.actors.filter((a) => a.team === t).sort((p, q) => q.points - p.points).map(row).join('')}</tbody></table>`).join('')}</div>`;
  }
  hit(kill: boolean, head: boolean) { this.markT = kill ? 0.34 : 0.2; this.q('.mark').className = `mark${kill ? ' kill' : head ? ' head' : ''}`; }
  hurt(k: number, angle: number) { this.hurtK = Math.min(1, this.hurtK + k); const d = $(`<i style="transform:rotate(${angle}rad)"></i>`); this.q('.dirs').append(d); setTimeout(() => d.remove(), 900); }
  call(a: string, b = '', secs = 2.6) { this.q('.call').innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>`; this.callT = secs; }
  feed(html: string) { const f = this.q('.feed'), d = $(`<div>${html}</div>`); f.prepend(d); while (f.children.length > 5) f.lastChild!.remove(); setTimeout(() => d.classList.add('old'), 5200); setTimeout(() => d.remove(), 6000); }
  kill(by: Actor | null, of: Actor, gun: string, head: boolean, wall: boolean, me: Actor) {
    const n = (a: Actor) => `<b class="${a.team === me.team ? 'us' : 'them'}${a.id === me.id ? ' me' : ''}">${esc(a.name)}</b>`;
    this.feed(`${by && by !== of ? n(by) : ''}<span>${wall ? 'through the wall ' : ''}${gun}${head ? ', head' : ''}</span>${n(of)}`);
  }
  /** a spot in the world to mark: x, y in 0..1, or behind */
  pins(list: { x: number; y: number; text: string; cls: string }[]) {
    const e = this.q('.pins');
    while (e.children.length < list.length) e.append($('<i><u></u><span></span></i>'));
    [...e.children].forEach((c, k) => {
      const i = c as HTMLElement, p = list[k];
      if (i.hidden !== !p) i.hidden = !p;
      if (!p) return;
      i.style.transform = `translate(${(p.x * innerWidth).toFixed(1)}px, ${(p.y * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
      if (i.className !== p.cls) i.className = p.cls;
      if (i.lastChild!.textContent !== p.text) i.lastChild!.textContent = p.text;
    });
  }

  /** before a round: which side, what the job is, who to be and what to bring */
  card(m: Match, me: Actor, pick: (id: string, gun: GunId, gad: Gad) => void, ready: (() => void) | null) {
    const e = this.q('.card'), atk = m.attacks(me), side = atk ? 'in' : 'hold', who = person(me.who);
    e.hidden = false;
    e.innerHTML = `<small>${m.mode === 'siege' ? `Round ${m.round} &nbsp; ${m.score[me.team]} : ${m.score[1 - me.team]}` : esc(m.s.b.name)}</small><h2>${m.mode === 'scrap' ? 'Scrap' : m.mode === 'hold' ? 'Hold out' : atk ? 'Break in' : 'Hold on'}</h2><p>${m.mode === 'scrap' ? `First side to ${m.goal}. You come straight back when you die. Walk into the glowing cases for power-ups, and run at a wall and hit ${by().knife} to go through it.` : m.mode === 'hold' ? `Ten waves, each bigger than the last, and every third one brings a giant. You get your kit and your friends back between them. The walls stay as they are. <b>${esc(m.site.name)}</b>` : atk ? 'Find the safes with your rover, get in any way you like, set the drill on one and keep it running.' : `Keep them off the safes until the clock runs out. If the drill goes on, smash it. <b>${esc(m.site.name)}</b>`}</p>
      <div class="people">${PEOPLE.filter((p) => p.side === side).map((p, i) => `<button data-p="${p.id}" class="${p.id === me.who ? 'on' : ''}"><kbd>${i + 1}</kbd><b>${p.name}</b><span>${p.role}</span></button>`).join('')}</div><p class="note">${esc(who.note)}</p>
      <div class="bring"><div>${who.guns.map((g) => `<button data-g="${g}" class="${me.guns[0] === g ? 'on' : ''}">${GUNS[g].name}</button>`).join('')}</div><div>${gadsFor(side).map((g) => `<button data-k="${g}" class="${me.gad === g ? 'on' : ''}">${GADS[g].name}</button>`).join('')}</div>${ready ? '<button class="ready">Ready <kbd>Enter</kbd></button>' : ''}</div>`;
    e.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.addEventListener('click', () => { const p = person(b.dataset.p!); pick(p.id, p.guns.includes(me.guns[0]) ? me.guns[0] : p.guns[0], me.gad); }));
    e.querySelectorAll<HTMLElement>('[data-g]').forEach((b) => b.addEventListener('click', () => pick(me.who, b.dataset.g as GunId, me.gad)));
    e.querySelectorAll<HTMLElement>('[data-k]').forEach((b) => b.addEventListener('click', () => pick(me.who, me.guns[0], b.dataset.k as Gad)));
    e.querySelector('.ready')?.addEventListener('click', () => ready!());
  }
  room(code: string) { this.q('.room').textContent = code ? `Room ${code}` : ''; }
  wait(text: string, back: () => void) {
    this.menu.hidden = false;
    this.menu.className = 'menu pause';
    this.menu.innerHTML = `<div class="sheet small"><h2>${esc(text)}</h2><div class="acts"><button id="back">Cancel</button></div></div>`;
    this.menu.querySelector('#back')!.addEventListener('click', back);
  }
  /** something is being fetched: say so, and nothing in the menu can be pressed until it is here */
  busy(text: string) { let e = this.root.querySelector<HTMLElement>('.busy'); if (!e) this.root.append((e = $('<div class="busy" role="status"></div>'))); e.hidden = !text; e.textContent = text; this.menu.inert = !!text; }
  uncard() { this.q('.card').hidden = true; }

  over(m: Match, me: Actor, won: boolean, why: string, again: (() => void) | null, quit: () => void, pr: Progress) {
    this.menu.hidden = false;
    this.menu.className = 'menu over';
    this.callT = 0;
    this.q('.call').classList.remove('on');
    const row = (a: Actor) => `<tr class="${a.id === me.id ? 'me' : ''}"><td>${esc(a.name)}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.points}</td></tr>`, list = (t: number) => m.actors.filter((a) => a.team === t).sort((p, q) => q.points - p.points).map(row).join(''), best = [...m.actors].sort((p, q) => q.points - p.points)[0];
    this.menu.innerHTML = `<div class="sheet"><small>${esc(why)}</small><h1>${m.mode === 'hold' ? (won ? 'Held out' : `Wave ${m.wave}`) : `${won ? 'Won' : 'Lost'} ${m.score[me.team]} : ${m.score[1 - me.team]}`}</h1><div class="tables">${[me.team, 1 - me.team].map((t, i) => `<table><thead><tr><th>${i ? 'Them' : 'Us'}</th><th>Kills</th><th>Deaths</th><th>Points</th></tr></thead><tbody>${list(t)}</tbody></table>`).join('')}</div><p class="best">Best of the match: <b>${best.id === me.id ? 'you' : esc(best.name)}</b>, ${best.points} points</p>${level(pr)}<div class="acts">${again ? '<button class="go" id="again">Play again</button>' : '<span class="hold">The host starts the next match</span>'}<button id="quit">Menu</button></div></div>`;
    if (again) this.menu.querySelector('#again')!.addEventListener('click', again);
    this.menu.querySelector('#quit')!.addEventListener('click', quit);
  }

  home(play: (p: Picks) => void, open: (p: Picks) => void, join: (code: string) => void, lob: { n: number; list: { code: string; name: string; mode: string; players: number; max: number }[]; onChange: () => void }, note: string, look: Look, pr: Progress) {
    const p = picks(), m = this.menu, keep = () => saved.set('picks', JSON.stringify(p));
    m.hidden = false;
    m.className = 'menu';
    const draw = () => {
      const col = (side: 'in' | 'hold') => {
        const who = person(p[side]), gk = side === 'in' ? 'inGun' : 'holdGun', dk = side === 'in' ? 'inGad' : 'holdGad';
        if (!who.guns.includes(p[gk])) p[gk] = who.guns[0];
        return `<section><h3>${side === 'in' ? 'Breaking in' : 'Holding on'}</h3><div class="pick">${PEOPLE.filter((q) => q.side === side).map((q) => `<button data-who="${q.id}" aria-pressed="${q.id === who.id}"><b>${q.name}</b><span>${q.role}</span></button>`).join('')}</div>
          <p>${esc(who.note)}</p><div class="guns">${who.guns.map((g) => `<button data-gun="${gk}:${g}" aria-pressed="${p[gk] === g}" title="${esc(GUNS[g].note)}"><b>${GUNS[g].name}</b></button>`).join('')}<i></i>${gadsFor(side).map((g) => `<button data-gad="${dk}:${g}" aria-pressed="${p[dk] === g}" title="${esc(GADS[g].note)}"><b>${GADS[g].name}</b></button>`).join('')}</div></section>`;
      };
      const seg = (id: string, list: [string, number][], v: number) => `<div class="seg" role="group">${list.map(([t, n]) => `<button data-set="${id}:${n}" aria-pressed="${Math.abs(n - v) < 0.01}">${t}</button>`).join('')}</div>`;
      m.innerHTML = `<div class="sheet home"><header><h1>Kickplate</h1><p>No wall you have to respect.</p>${level(pr)}</header>
        <div class="modes" role="group" aria-label="Game">${MODES.map((q) => `<button data-mode="${q.id}" aria-pressed="${q.id === p.mode}"><b>${q.name}</b><span>${q.note}</span></button>`).join('')}</div>
        <div class="cols">${p.mode === 'hold' ? '' : col('in')}${col('hold')}${p.mode === 'hold' ? `<section class="record"><h3>Your best</h3><p class="big">${Number(saved.get('best.' + look.map, '0')) ? `Wave ${saved.get('best.' + look.map, '0')}` : 'Not played yet'}</p><p>Ten waves. Every third one ends with a giant. Whoever you stop may drop a power-up.</p></section>` : ''}</div>
        <div class="maps" role="group" aria-label="Building">${PLANS.map((q) => `<button data-map="${q.id}" aria-pressed="${q.id === look.map}"><img src="${import.meta.env.BASE_URL}kickplate/map_${q.id}.webp" alt="" width="396" height="198"><b>${q.name}</b><span>${q.id === 'lodge' ? 'Timber lodge by a lake, at dusk' : 'Auction house on a brick terrace'}</span></button>`).join('')}</div>
        <footer><label>Name <input id="name" maxlength="12" placeholder="Player" value="${esc(p.name)}" autocomplete="off" spellcheck="false"></label>
          <label>Bots ${seg('skill', [['Easy', 0.2], ['Normal', 0.5], ['Hard', 0.85]], p.skill)}</label><label>Team ${seg('size', [['3', 3], ['4', 4], ['5', 5]], p.size)}</label></footer>
        ${note ? `<p class="note" role="alert">${esc(note)}</p>` : ''}
        <div class="friends"><form id="join"><input id="code" maxlength="4" placeholder="Code" aria-label="Room code" autocomplete="off" spellcheck="false"><button>Join</button></form><div class="open"></div><button class="go plain" id="open">Play with friends</button><button class="go" id="play">${p.mode === 'hold' ? 'Play with bots' : 'Play against bots'}</button></div>
        <details class="you"><summary>Today&rsquo;s jobs and gun finishes</summary><ul class="jobs">${pr.todo.map((j) => `<li class="${j.n >= j.of ? 'done' : ''}"><span>${j.text}</span><b>${j.n} / ${j.of}</b></li>`).join('')}</ul><div class="paint">${FINISHES.map((q) => `<button data-paint="${q.id}" aria-pressed="${pr.paint.id === q.id}" ${q.at > pr.level ? 'disabled' : ''}><i style="background:${q.css}"></i><b>${q.name}</b>${q.at > pr.level ? `<span>Level ${q.at}</span>` : ''}</button>`).join('')}</div></details>
        <details class="set"><summary>Controls and settings</summary>${look.kind === 'touch' || look.kind === 'pad' ? '' : `<div class="lay"><div class="seg" role="group" aria-label="Playing with">${([['Mouse', 'mouse'], ['Trackpad', 'trackpad']] as const).map(([t, k]) => `<button data-lay="${k}" aria-pressed="${look.layout === k}">${t}</button>`).join('')}</div><span>A gamepad or a touchscreen works too: just start using it.</span></div>`}<div class="keys">${HELP[look.kind].map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')}</div>
          <div class="sets"><label>Picture ${seg('tier', [['Low', 0], ['Medium', 1], ['High', 2]], look.tier)}</label><label>Look speed <input type="range" id="sens" min="0.3" max="3" step="0.05" value="${look.sens}"></label><label>Sound <input type="range" id="vol" min="0" max="1" step="0.02" value="${look.vol}"></label>${look.kind === 'mouse' ? '' : `<label>Aim help ${seg('help', [['On', 1], ['Off', 0]], look.help ? 1 : 0)}</label>`}</div></details></div>`;
      m.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { p.mode = b.dataset.mode as Mode; keep(); draw(); }));
      m.querySelectorAll<HTMLElement>('[data-who]').forEach((b) => b.addEventListener('click', () => { const q = person(b.dataset.who!); p[q.side] = q.id; keep(); draw(); }));
      m.querySelectorAll<HTMLElement>('[data-gun]').forEach((b) => b.addEventListener('click', () => { const [k, g] = b.dataset.gun!.split(':'); p[k as 'inGun'] = g as GunId; keep(); draw(); }));
      m.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) d.scrollIntoView({ block: 'end' }); }));
      m.querySelectorAll<HTMLElement>('[data-gad]').forEach((b) => b.addEventListener('click', () => { const [k, g] = b.dataset.gad!.split(':'); p[k as 'inGad'] = g as Gad; keep(); draw(); }));
      m.querySelectorAll<HTMLElement>('[data-paint]').forEach((b) => b.addEventListener('click', () => { look.paint(b.dataset.paint!); draw(); m.querySelector<HTMLDetailsElement>('.you')!.open = true; }));
      m.querySelectorAll<HTMLElement>('[data-set]').forEach((b) => b.addEventListener('click', () => { const [k, v] = b.dataset.set!.split(':'), open = m.querySelector<HTMLDetailsElement>('.set')!.open; if (k === 'tier') { look.set('tier', Number(v)); look.tier = Number(v); } else if (k === 'help') { look.help = v === '1'; look.set('help', Number(v)); } else p[k as 'size'] = Number(v); keep(); draw(); m.querySelector<HTMLDetailsElement>('.set')!.open = open; }));
      m.querySelectorAll<HTMLElement>('[data-lay]').forEach((b) => b.addEventListener('click', () => { look.layout = look.kind = b.dataset.lay as 'mouse'; look.setLayout(look.layout); draw(); m.querySelector<HTMLDetailsElement>('.set')!.open = true; }));
      m.querySelectorAll<HTMLElement>('[data-map]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.map as PlanId; if (id === look.map) return; look.map = id; draw(); void look.setMap(id); }));
      m.querySelector<HTMLInputElement>('#name')!.addEventListener('input', (e) => { p.name = (e.target as HTMLInputElement).value.trim(); keep(); });
      for (const k of ['sens', 'vol'] as const) m.querySelector<HTMLInputElement>('#' + k)!.addEventListener('input', (e) => { look[k] = Number((e.target as HTMLInputElement).value); look.set(k, look[k]); });
      m.querySelector('#play')!.addEventListener('click', () => { m.hidden = true; play(p); });
      m.querySelector('#open')!.addEventListener('click', () => { m.hidden = true; open(p); });
      m.querySelector('#join')!.addEventListener('submit', (e) => { e.preventDefault(); const c = m.querySelector<HTMLInputElement>('#code')!.value.trim(); if (c.length === 4) join(c); });
      lob.onChange = () => {
        const o = m.querySelector('.open');
        if (!o) return;
        o.innerHTML = lob.n < 0 ? '' : `<small>${lob.n} on now</small>${lob.list.slice(0, 4).map((l) => `<button data-join="${esc(String(l.code))}"><b>${esc(String(l.name))}</b> ${esc(String(l.mode))}, ${Number(l.players)} in</button>`).join('') || '<small>No open rooms</small>'}`;
        o.querySelectorAll<HTMLElement>('[data-join]').forEach((b) => b.addEventListener('click', () => join(b.dataset.join!)));
      };
      lob.onChange();
    };
    draw();
  }
  pause(on: boolean, go: () => void, quit: () => void, room: { code: string; link: string; open: boolean | null; sides: boolean; set: (v: boolean) => void; swap: () => void } | null = null) {
    this.menu.hidden = !on;
    if (!on) return;
    this.menu.className = 'menu pause';
    this.menu.innerHTML = `<div class="sheet small"><h1>${room ? `Room ${room.code}` : 'Paused'}</h1>${room ? `<p>${room.open === null ? 'The match goes on while this is open.' : 'Friends can join with the code or the link, at any time.'}</p><div class="acts rm"><button id="copy">Copy link</button>${room.sides ? '<button id="swap">Switch side</button>' : ''}${room.open === null ? '' : `<button id="pub" aria-pressed="${room.open}">${room.open ? 'Public' : 'Private'}</button>`}</div>` : ''}<div class="acts"><button class="go" id="go">Back to it</button><button id="quit">Leave the match</button></div></div>`;
    if (room) {
      const c = this.menu.querySelector<HTMLElement>('#copy')!;
      c.addEventListener('click', () => { void navigator.clipboard?.writeText(room.link).then(() => (c.textContent = 'Copied'), () => prompt('Copy this link', room.link)); });
      this.menu.querySelector('#swap')?.addEventListener('click', room.swap);
      this.menu.querySelector('#pub')?.addEventListener('click', () => room.set(!room.open));
    }
    this.menu.querySelector('#go')!.addEventListener('click', go);
    this.menu.querySelector('#quit')!.addEventListener('click', quit);
  }
}
/** how far they have come, as a line with a bar in it */
function level(p: Progress) { return `<div class="level"><b>Level ${p.level}</b><i><u style="transform:scaleX(${p.part.toFixed(3)})"></u></i></div>`; }
export type { Phase };

