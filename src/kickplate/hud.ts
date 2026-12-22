import './hud.css';
import { GUNS, PEOPLE, person, type GunId } from './arms.ts';
import { PLANS, type PlanId } from './building.ts';
import { HELP, type Kind } from './ctl.ts';
import type { Actor, Match, Phase } from './match.ts';

const $ = <T extends HTMLElement>(html: string) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as T; };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const clock = (s: number) => `${Math.floor(Math.max(0, Math.ceil(s)) / 60)}:${String(Math.max(0, Math.ceil(s)) % 60).padStart(2, '0')}`;
export const saved = { get: (k: string, d: string) => { try { return localStorage.getItem('kickplate.' + k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem('kickplate.' + k, v); } catch { /* private window */ } } };

export interface Picks { name: string; in: string; hold: string; inGun: GunId; holdGun: GunId; skill: number; size: number }
export const picks = (): Picks => {
  const p = { name: '', in: 'dace', hold: 'mott', inGun: 'carbine', holdGun: 'carbine', skill: 0.5, size: 5 } as Picks;
  try { Object.assign(p, JSON.parse(saved.get('picks', '{}'))); } catch { /* as they are */ }
  return p;
};

/** what the buttons are called on whatever they are playing with */
const by = () => ({ mouse: { use: 'F', tool: 'Q' }, trackpad: { use: 'F', tool: 'Q' }, touch: { use: 'Hand', tool: 'Tool' }, pad: { use: 'X', tool: 'LB' } })[(document.getElementById('ui')!.dataset.by ?? 'mouse') as Kind];

export interface Look { tier: number; sens: number; vol: number; kind: Kind; layout: 'mouse' | 'trackpad'; help: boolean; map: PlanId; set: (k: 'tier' | 'sens' | 'vol' | 'help', v: number) => void; setLayout: (l: 'mouse' | 'trackpad') => void; setMap: (id: PlanId) => Promise<void> }

export class Hud {
  readonly root = document.getElementById('ui')!;
  readonly hud = $(`<div class="hud" hidden>
    <div class="top"><div class="team a"></div><div class="mid"><b class="clock"></b><span class="score"></span></div><div class="team b"></div></div>
    <div class="room"></div><div class="task"></div><div class="feed"></div>
    <div class="cross"><i></i><i></i><i></i><i></i><u></u></div><div class="dot"></div><div class="mark"></div><div class="dirs"></div>
    <div class="use" hidden><span></span><i><b></b></i></div>
    <div class="hp"><b></b><i><u></u></i><span class="who"></span></div>
    <div class="gun"><div class="kit"></div><b></b><span></span><em></em></div>
    <div class="card" hidden></div><div class="call"></div><div class="hurt"></div><div class="scope" hidden></div><div class="pins"></div>
  </div>`);
  readonly menu = $('<div class="menu"></div>');
  private readonly q = <T extends HTMLElement = HTMLElement>(s: string) => this.hud.querySelector<T>(s)!;
  private markT = 0; private callT = 0; private hurtK = 0;

  constructor() { this.root.append(this.hud, this.menu); }

  update(dt: number, m: Match, me: Actor, use: { label: string; key: string; k: number } | null, view: { aim: number; spread: number }, watching: string) {
    this.q('.clock').textContent = m.phase === 'after' || m.phase === 'over' ? '' : clock(m.clock);
    this.q('.clock').classList.toggle('hot', m.phase === 'live' && m.clock < 20);
    this.q('.score').textContent = `${m.score[me.team]} : ${m.score[1 - me.team]}`;
    for (const [k, t] of [['.a', me.team], ['.b', 1 - me.team]] as const) {
      const h = m.actors.filter((a) => a.team === t).map((a) => `<i class="${a.alive ? '' : 'gone'}${a.id === me.id ? ' me' : ''}${a.has >= 0 && t === me.team ? ' has' : ''}"></i>`).join('');
      const e = this.q('.team' + k);
      if (e.innerHTML !== h) e.innerHTML = h;
    }
    const atk = m.attacks(me), c = m.cases.findIndex((q) => q.by >= 0);
    const task = m.phase === 'prep' ? (atk ? 'Wait outside. They are getting ready.' : `Get ready: ${m.site.name}`) : me.has >= 0 ? 'Get the case out of the building' : c >= 0 ? (atk ? `${esc(m.actors[m.cases[c].by].name)} has a case. Cover them out` : 'They have a case. Stop it leaving') : atk ? `Take a case: ${m.site.name}` : `Hold: ${m.site.name}`;
    if (this.q('.task').textContent !== task) this.q('.task').textContent = task;
    this.q('.hp b').textContent = String(Math.max(0, Math.ceil(me.hp)));
    this.q('.hp u').style.transform = `scaleX(${Math.max(0, me.hp) / 100})`;
    this.q('.hp').classList.toggle('low', me.hp < 35);
    const p = person(me.who), am = me.ammo[me.held], g = GUNS[me.guns[me.held]];
    this.q('.who').textContent = watching ? `Watching ${watching}` : p.name;
    if (am) { this.q('.gun b').textContent = String(am.mag); this.q('.gun span').textContent = String(am.spare); this.q('.gun b').classList.toggle('low', am.mag <= g.mag * 0.25); }
    this.q('.gun em').textContent = me.reload > 0 ? 'Reloading' : g.name;
    const kit = p.tool === 'listen' ? 'Stand still to hear them' : `<kbd>${by().tool}</kbd> ${{ ram: 'Ram', cutter: 'Charge', eye: 'Camera', gas: 'Smoke', sheet: 'Steel', snag: 'Wire', patch: 'Patch', listen: '' }[p.tool]}${p.count < 90 ? ` &times;${me.tool}` : ''}`;
    if (this.q('.kit').innerHTML !== kit) this.q('.kit').innerHTML = kit;
    const u = this.q('.use');
    u.hidden = !use;
    if (use) { const t = `<kbd>${use.key}</kbd> ${use.label}`; if (u.dataset.t !== t) { u.dataset.t = t; u.firstElementChild!.innerHTML = t; } (u.querySelector('b') as HTMLElement).style.transform = `scaleX(${use.k})`; u.classList.toggle('on', use.k > 0); }
    const x = this.q('.cross');
    x.style.opacity = me.alive && !watching ? String(Math.max(0, 1 - view.aim * 1.6)) : '0';
    x.style.setProperty('--g', `${(5 + view.spread * innerHeight * 0.62).toFixed(1)}px`);
    this.q('.dot').style.opacity = me.alive && !watching && me.reload <= 0 && ['carbine', 'smg'].includes(me.guns[me.held]) && view.aim > 0.8 ? '1' : '0';
    this.q('.scope').hidden = !(me.alive && !watching && me.guns[me.held] === 'dmr' && view.aim > 0.82);
    this.markT -= dt; this.callT -= dt;
    this.hurtK = Math.max(0, this.hurtK - dt * 1.2);
    this.q('.mark').style.opacity = String(Math.max(0, Math.min(1, this.markT * 6)));
    this.q('.call').classList.toggle('on', this.callT > 0);
    this.q('.hurt').style.opacity = String(Math.min(0.9, this.hurtK + (me.alive && me.hp < 40 ? 0.25 + 0.08 * Math.sin(performance.now() / 260) : 0)));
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

  /** before a round: which side, what the job is, and who to be */
  card(m: Match, me: Actor, pick: (id: string, gun: GunId) => void) {
    const e = this.q('.card'), atk = m.attacks(me), side = atk ? 'in' : 'hold';
    e.hidden = false;
    e.innerHTML = `<small>Round ${m.round} &nbsp; ${m.score[me.team]} : ${m.score[1 - me.team]}</small><h2>${atk ? 'Break in' : 'Hold on'}</h2><p>${atk ? 'Find a case, hold <kbd>${by().use}</kbd> to take it, and get it out of the building. Any way out will do.' : 'Two cases. Keep both of them in the building until the clock runs out.'} <b>${esc(m.site.name)}</b></p>
      <div class="people">${PEOPLE.filter((p) => p.side === side).map((p, i) => `<button data-p="${p.id}" class="${p.id === me.who ? 'on' : ''}"><kbd>${i + 1}</kbd><b>${p.name}</b><span>${p.role}</span></button>`).join('')}</div><p class="note">${esc(person(me.who).note)}</p>`;
    e.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.addEventListener('click', () => { const p = person(b.dataset.p!); pick(p.id, p.guns[0]); }));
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

  over(m: Match, me: Actor, won: boolean, why: string, again: (() => void) | null, quit: () => void) {
    this.menu.hidden = false;
    this.menu.className = 'menu over';
    const row = (a: Actor) => `<tr class="${a.id === me.id ? 'me' : ''}"><td>${esc(a.name)}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.points}</td></tr>`, list = (t: number) => m.actors.filter((a) => a.team === t).sort((p, q) => q.points - p.points).map(row).join('');
    this.menu.innerHTML = `<div class="sheet"><small>${esc(why)}</small><h1>${won ? 'Won' : 'Lost'} ${m.score[me.team]} : ${m.score[1 - me.team]}</h1><div class="tables">${[me.team, 1 - me.team].map((t, i) => `<table><thead><tr><th>${i ? 'Them' : 'Us'}</th><th>Kills</th><th>Deaths</th><th>Points</th></tr></thead><tbody>${list(t)}</tbody></table>`).join('')}</div><div class="acts">${again ? '<button class="go" id="again">Play again</button>' : '<span class="hold">The host starts the next match</span>'}<button id="quit">Menu</button></div></div>`;
    if (again) this.menu.querySelector('#again')!.addEventListener('click', again);
    this.menu.querySelector('#quit')!.addEventListener('click', quit);
  }

  home(play: (p: Picks) => void, open: (p: Picks) => void, join: (code: string) => void, lob: { n: number; list: { code: string; name: string; mode: string; players: number; max: number }[]; onChange: () => void }, note: string, look: Look) {
    const p = picks(), m = this.menu, keep = () => saved.set('picks', JSON.stringify(p));
    m.hidden = false;
    m.className = 'menu';
    const draw = () => {
      const col = (side: 'in' | 'hold') => {
        const who = person(p[side]), gk = side === 'in' ? 'inGun' : 'holdGun';
        if (!who.guns.includes(p[gk])) p[gk] = who.guns[0];
        return `<section><h3>${side === 'in' ? 'Breaking in' : 'Holding on'}</h3><div class="pick">${PEOPLE.filter((q) => q.side === side).map((q) => `<button data-who="${q.id}" aria-pressed="${q.id === who.id}"><b>${q.name}</b><span>${q.role}</span></button>`).join('')}</div>
          <p>${esc(who.note)}</p><div class="guns">${who.guns.map((g) => `<button data-gun="${gk}:${g}" aria-pressed="${p[gk] === g}"><b>${GUNS[g].name}</b><span>${GUNS[g].note}</span></button>`).join('')}</div></section>`;
      };
      const seg = (id: string, list: [string, number][], v: number) => `<div class="seg" role="group">${list.map(([t, n]) => `<button data-set="${id}:${n}" aria-pressed="${Math.abs(n - v) < 0.01}">${t}</button>`).join('')}</div>`;
      m.innerHTML = `<div class="sheet home"><header><h1>Kickplate</h1><p>Five a side, one life. Two cases to carry out, and no wall you have to respect.</p></header>
        <div class="cols">${col('in')}${col('hold')}</div>
        <div class="maps" role="group" aria-label="Building">${PLANS.map((q) => `<button data-map="${q.id}" aria-pressed="${q.id === look.map}"><img src="${import.meta.env.BASE_URL}kickplate/map_${q.id}.webp" alt="" width="396" height="198"><b>${q.name}</b><span>${q.id === 'lodge' ? 'Timber lodge by a lake, at dusk' : 'Auction house on a brick terrace'}</span></button>`).join('')}</div>
        <footer><label>Name <input id="name" maxlength="12" placeholder="Player" value="${esc(p.name)}" autocomplete="off" spellcheck="false"></label>
          <label>Bots ${seg('skill', [['Easy', 0.2], ['Normal', 0.5], ['Hard', 0.85]], p.skill)}</label><label>Team ${seg('size', [['3', 3], ['4', 4], ['5', 5]], p.size)}</label>
          <button class="go" id="play">Play against bots</button></footer>
        ${note ? `<p class="note" role="alert">${esc(note)}</p>` : ''}
        <div class="friends"><button class="go plain" id="open">Play with friends</button><form id="join"><input id="code" maxlength="4" placeholder="Code" aria-label="Room code" autocomplete="off" spellcheck="false"><button>Join</button></form><div class="open"></div></div>
        <details><summary>Controls and settings</summary>${look.kind === 'touch' || look.kind === 'pad' ? '' : `<div class="lay"><div class="seg" role="group" aria-label="Playing with">${([['Mouse', 'mouse'], ['Trackpad', 'trackpad']] as const).map(([t, k]) => `<button data-lay="${k}" aria-pressed="${look.layout === k}">${t}</button>`).join('')}</div><span>A gamepad or a touchscreen works too: just start using it.</span></div>`}<div class="keys">${HELP[look.kind].map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')}</div>
          <div class="sets"><label>Picture ${seg('tier', [['Low', 0], ['Medium', 1], ['High', 2]], look.tier)}</label><label>Look speed <input type="range" id="sens" min="0.3" max="3" step="0.05" value="${look.sens}"></label><label>Sound <input type="range" id="vol" min="0" max="1" step="0.02" value="${look.vol}"></label>${look.kind === 'mouse' ? '' : `<label>Aim help ${seg('help', [['On', 1], ['Off', 0]], look.help ? 1 : 0)}</label>`}</div></details></div>`;
      m.querySelectorAll<HTMLElement>('[data-who]').forEach((b) => b.addEventListener('click', () => { const q = person(b.dataset.who!); p[q.side] = q.id; keep(); draw(); }));
      m.querySelectorAll<HTMLElement>('[data-gun]').forEach((b) => b.addEventListener('click', () => { const [k, g] = b.dataset.gun!.split(':'); p[k as 'inGun'] = g as GunId; keep(); draw(); }));
      m.querySelectorAll<HTMLElement>('[data-set]').forEach((b) => b.addEventListener('click', () => { const [k, v] = b.dataset.set!.split(':'), open = m.querySelector('details')!.open; if (k === 'tier') { look.set('tier', Number(v)); look.tier = Number(v); } else if (k === 'help') { look.help = v === '1'; look.set('help', Number(v)); } else p[k as 'size'] = Number(v); keep(); draw(); m.querySelector('details')!.open = open; }));
      m.querySelectorAll<HTMLElement>('[data-lay]').forEach((b) => b.addEventListener('click', () => { look.layout = look.kind = b.dataset.lay as 'mouse'; look.setLayout(look.layout); draw(); m.querySelector('details')!.open = true; }));
      m.querySelectorAll<HTMLElement>('[data-map]').forEach((b) => b.addEventListener('click', () => { const id = b.dataset.map as PlanId; if (id === look.map) return; look.map = id; draw(); void look.setMap(id); }));
      m.querySelector<HTMLInputElement>('#name')!.addEventListener('input', (e) => { p.name = (e.target as HTMLInputElement).value.trim(); keep(); });
      for (const k of ['sens', 'vol'] as const) m.querySelector<HTMLInputElement>('#' + k)!.addEventListener('input', (e) => { look[k] = Number((e.target as HTMLInputElement).value); look.set(k, look[k]); });
      m.querySelector('#play')!.addEventListener('click', () => { m.hidden = true; play(p); });
      m.querySelector('#open')!.addEventListener('click', () => { m.hidden = true; open(p); });
      m.querySelector('#join')!.addEventListener('submit', (e) => { e.preventDefault(); const c = m.querySelector<HTMLInputElement>('#code')!.value.trim(); if (c.length === 4) join(c); });
      lob.onChange = () => {
        const o = m.querySelector('.open');
        if (!o) return;
        o.innerHTML = lob.n < 0 ? '' : `<small>${lob.n} on now</small>${lob.list.slice(0, 4).map((l) => `<button data-join="${esc(String(l.code))}"><b>${esc(String(l.name))}</b> ${esc(String(l.mode))}, ${Number(l.players)} in</button>`).join('') || '<small>No open rooms. Host one and make it public from the pause menu.</small>'}`;
        o.querySelectorAll<HTMLElement>('[data-join]').forEach((b) => b.addEventListener('click', () => join(b.dataset.join!)));
      };
      lob.onChange();
    };
    draw();
  }
  pause(on: boolean, go: () => void, quit: () => void, room: { code: string; link: string; open: boolean | null; set: (v: boolean) => void; swap: () => void } | null = null) {
    this.menu.hidden = !on;
    if (!on) return;
    this.menu.className = 'menu pause';
    this.menu.innerHTML = `<div class="sheet small"><h1>${room ? `Room ${room.code}` : 'Paused'}</h1>${room ? `<p>${room.open === null ? 'The match goes on while this is open.' : 'Friends can join with the code or the link, at any time.'}</p><div class="acts rm"><button id="copy">Copy link</button><button id="swap">Switch side</button>${room.open === null ? '' : `<button id="pub" aria-pressed="${room.open}">${room.open ? 'Public' : 'Private'}</button>`}</div>` : ''}<div class="acts"><button class="go" id="go">Back to it</button><button id="quit">Leave the match</button></div></div>`;
    if (room) {
      const c = this.menu.querySelector<HTMLElement>('#copy')!;
      c.addEventListener('click', () => { void navigator.clipboard?.writeText(room.link).then(() => (c.textContent = 'Copied'), () => prompt('Copy this link', room.link)); });
      this.menu.querySelector('#swap')!.addEventListener('click', room.swap);
      this.menu.querySelector('#pub')?.addEventListener('click', () => room.set(!room.open));
    }
    this.menu.querySelector('#go')!.addEventListener('click', go);
    this.menu.querySelector('#quit')!.addEventListener('click', quit);
  }
}
export type { Phase };

