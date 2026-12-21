// Muddy Sunday: an original pixel football game. A small-town league, a pitch that turns to mud as you play on it,
// and every side of the ball to play: throw, run, tackle, kick, and bring kicks back.
// match.ts is the football, render.ts and field.ts draw it, season.ts is the year, this file is the screens and hands.
import '@fontsource/jersey-10/latin-400.css';
import './ui.css';
import { CLUBS, club, makeSquad, type Player } from './data.ts';
import { CALLS, FORMS, ROUTES, type Play, type Call } from './playbook.ts';
import { Match, W, type Ctl, type Side, type Sky, type Ev } from './match.ts';
import { View, RT } from './render.ts';
import { Sfx } from './sfx.ts';
import * as S from './season.ts';
import type { Hour } from './field.ts';
import { office, setTab, after, dareList, type Hooks } from './office.ts';
import { $, esc, on, seg, segs, face, hel, crest, icon, skyIcon } from './kit.ts';
import { fronts, NAMES, type Front } from './weather.ts';
import { pace, learn, word, START } from './adapt.ts';
import { blank, three, met, DARES } from './dares.ts';

const ui = $('#ui'), view = new View($<HTMLCanvasElement>('#pitch')), sfx = new Sfx(); view.thunder = () => { if (playing) sfx.thunder(); };
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; view.calm = calm;
const cfg = { v: 0, hard: 'auto' as 'auto' | number, level: START, sky: true, quarter: 120, aim: 'pull' as 'pull' | 'point', tips: true, ...(() => { try { return JSON.parse(localStorage.getItem('muddysunday.cfg') ?? '{}'); } catch { return {}; } })() };
// opponents adapt unless someone has chosen a fixed level since that became a choice
if (cfg.v < 2) { cfg.v = 2; cfg.hard = 'auto'; }
const saveCfg = () => { try { localStorage.setItem('muddysunday.cfg', JSON.stringify(cfg)); } catch { /* */ } };

let save = S.load(), m: Match, paused = false, playing = false, onEnd: ((mine: number, theirs: number) => void) | null = null, slow = 1, slowT = 0, callT = 0;
const q0 = new URLSearchParams(location.search);

// ------------------------------------------------------------------ small pieces
function screen(html: string, cls = 'shade') { panel = ''; ui.innerHTML = `<div class="${cls}">${html}</div>`; const el = ui.firstElementChild as HTMLElement; el.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) sfx.click(); }); return el; }

// ------------------------------------------------------------------ a match in the background
function demo() { const a = (Math.random() * 12) | 0, b = (a + 1 + ((Math.random() * 11) | 0)) % 12, [sky, hour] = ([['clear', 'dusk'], ['clear', 'day'], ['clear', 'night'], ['snow', 'day'], ['rain', 'night']] as [Sky, Hour][])[(Math.random() * 5) | 0]; m = new Match({ club: CLUBS[a], squad: makeSquad(72) }, { club: CLUBS[b], squad: makeSquad(72), kitAway: true }, { quarter: 90, sky, user: -1, hard: 0.5, fronts: fronts(Math.random, sky === 'snow' ? 1 : 0.2, sky) }); view.load(m, sky, 0, hour, 2 + ((Math.random() * 3) | 0)); view.floor = 0; playing = false; sfx.menu = true; }

// ------------------------------------------------------------------ screens
function title() {
  if (playing || !m) demo(); playing = false; paused = false; sfx.menu = true;
  const el = screen(`<h1>Muddy<br>Sunday</h1><p>Twelve small towns, one battered trophy, and a field that gets worse all afternoon. Throw it, run it, tackle for it and bring the kicks back.</p>
    <div class="row">${save ? `<button class="btn huge" data-a="go">${crest(club(save.club), 2)}<span>Continue<small>${club(save.club).name}, year ${save.year}</small></span></button><button class="btn alt" data-a="new">New season</button>` : '<button class="btn huge" data-a="new"><span>Start a season<small>Pick a town and draft your team</small></span></button>'}<button class="btn alt" data-a="quick">Quick game</button><button class="btn alt" data-a="how">How to play</button><button class="btn alt" data-a="set">Settings</button></div>`, 'title');
  const to: Record<string, () => void> = { go: house, new: pickClub, quick, how: () => how(title), set: () => settings(title) };
  on(el, '[data-a]', (b) => to[b.dataset.a!]?.());
}
const clubGrid = (sel: string) => `<div class="clubs">${CLUBS.map((c) => `<button data-c="${c.id}" class="${c.id === sel ? 'on' : ''}" aria-pressed="${c.id === sel}">${crest(c, 3)}<span><h3>${c.name}</h3><small>${c.town}</small></span></button>`).join('')}</div>`;
function pickClub() {
  let id = 'mil'; const el = screen(`<div class="board"><div class="top"><h1>Pick your town</h1><button class="btn alt sm" data-back>Back</button></div>${clubGrid(id)}<div class="row"><p class="say" style="flex:1;min-width:220px"></p><button class="btn" data-ok></button></div>${save ? '<p style="margin-top:12px;color:var(--dim)">This replaces your current season.</p>' : ''}</div>`);
  const show = () => { const c = club(id); $('.say', el).textContent = `“${c.motto}.” ${c.base >= 72 ? 'A strong side already.' : c.base >= 66 ? 'A decent side.' : 'A long way to climb.'}`; $('[data-ok]', el).textContent = `Coach the ${c.name}`; el.querySelectorAll<HTMLElement>('[data-c]').forEach((b) => { b.classList.toggle('on', b.dataset.c === id); b.setAttribute('aria-pressed', String(b.dataset.c === id)); }); };
  show(); on(el, '[data-c]', (b) => { id = b.dataset.c!; show(); }); on(el, '[data-back]', title); on(el, '[data-ok]', () => { save = S.start(id); setTab('draft'); house(); });
}
const mixed = () => { const f = fronts(Math.random, Math.random() < 0.4 ? 0.8 : 0); return { sky: f[0].to, fronts: f }; };
function quick() {
  let you = 'mil', them = 'nig', sky: Sky | 'mixed' = 'mixed', hour: Hour = 'day', side = 'you';
  const el = screen(`<div class="board"><div class="top"><h1>Quick game</h1><button class="btn alt sm" data-back>Back</button></div><div class="opts"><div class="opt"><span>Choosing</span>${seg('side', side, [['you', 'Your team'], ['them', 'Opponent']])}</div></div>${clubGrid(you)}<div class="opts"><div class="opt"><span>Weather</span>${seg('sky', sky, [['mixed', 'Changes'], ['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog']])}</div><div class="opt"><span>Kickoff</span>${seg('hour', hour, [['day', 'Afternoon'], ['dusk', 'Evening'], ['night', 'Night']])}</div></div><button class="btn" data-ok></button></div>`);
  const show = () => { const s = side === 'you' ? you : them; el.querySelectorAll<HTMLElement>('[data-c]').forEach((b) => { b.classList.toggle('on', b.dataset.c === s); b.setAttribute('aria-pressed', String(b.dataset.c === s)); }); $('[data-ok]', el).textContent = `${club(you).name} v ${club(them).name}`; };
  show(); on(el, '[data-c]', (b) => { const c = b.dataset.c!; if (side === 'you') { if (c === them) them = you; you = c; } else { if (c === you) you = them; them = c; } show(); });
  segs(el, (n, v) => { if (n === 'side') { side = v; show(); } else if (n === 'sky') sky = v as 'mixed'; else hour = v as Hour; }); on(el, '[data-back]', title);
  on(el, '[data-ok]', () => begin(you, them, makeSquad(club(you).base), makeSquad(club(them).base), { ...(sky === 'mixed' ? mixed() : { sky }), hour, level: 3, home: true }, () => title()));
}
function how(back: () => void) {
  const k = (s: string) => `<kbd style="font:inherit;background:var(--paint);color:var(--ink);padding:0 7px">${s}</kbd>`;
  const el = screen(`<div class="board"><div class="top"><h1>How to play</h1><button class="btn alt sm" data-back>Back</button></div><div class="keys">
   <div><h3>With the ball</h3><ul><li><b>Snap and throw.</b> Pull back from anywhere on the field and let go. Pulling back before the snap snaps it too</li><li><b>Fire it.</b> Tap a receiver, or press ${k('1')}–${k('4')}, for a hard throw straight at them</li><li><b>Hand it off.</b> Tap your running back, or press ${k('5')}, while they are beside you</li><li><b>Run.</b> Your runner goes forward by themselves. Flick up or down to cut, forward to dive, back for a stiff arm, tap to spin. Hold and drag to steer</li><li>On keys: tap ${k('W')} or ${k('S')} to cut and hold them to steer, ${k('A')} stiff arm, ${k('E')} or ${k('D')} twice to dive, ${k('Space')} to spin</li></ul></div>
   <div><h3>On defense</h3><ul><li>Pick a call with ${k('1')}–${k('6')} and walk your player into place</li><li>${k('W A S D')} to chase, ${k('Space')} to dive in for a tackle</li><li>${k('Space')} while a pass is in the air jumps for it</li><li>Being blocked? Tap ${k('Space')} fast to fight free</li><li>${k('Q')} switches to the next nearest player</li></ul></div>
   <div><h3>Kicks</h3><ul><li>${k('Space')} sets the aim, again sets the power. Stop short of the red</li><li>Bringing one back: get under the ring, catch it and run</li><li>${k('Space')} takes a touchback in your end zone, or calls a fair catch on a punt</li><li>Mud slows everyone, rain makes the ball slippery and wind bends kicks. The weather can turn at any time</li><li>Good plays fill the crowd meter. Fill it and your team is quicker for five plays</li></ul></div></div><button class="btn" data-back>Got it</button></div>`);
  on(el, '[data-back]', back);
}
function settings(back: () => void) {
  const el = screen(`<div class="board" style="width:min(700px,100%)"><div class="top"><h1>Settings</h1></div><div class="opts">
   <div class="opt"><span>Opponents</span>${seg('hard', cfg.hard, [['auto', 'Adapt to me'], [0.1, 'Gentle'], [0.5, 'Fair'], [0.95, 'Mean']])}<small class="lv">${cfg.hard === 'auto' ? `Playing at ${word(cfg.level).toLowerCase()} right now` : ''}</small></div>
   <div class="opt"><span>Weather</span>${seg('sky', cfg.sky ? 1 : 0, [[1, 'Changes during a game'], [0, 'Stays the same']])}</div>
   <div class="opt"><span>Quarter length</span>${seg('quarter', cfg.quarter, [[60, '1 min'], [120, '2 min'], [180, '3 min']])}</div>
   <div class="opt"><span>Throwing</span>${seg('aim', cfg.aim, [['pull', 'Pull back'], ['point', 'Point at the spot']])}</div>
   <div class="opt"><span>Sound</span>${seg('snd', sfx.on ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div>
   <div class="opt"><span>Hints</span>${seg('tips', cfg.tips ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div></div><button class="btn" data-back>Done</button></div>`);
  segs(el, (n, v) => { if (n === 'hard') { cfg.hard = v === 'auto' ? 'auto' : +v; $('.lv', el).textContent = v === 'auto' ? `Playing at ${word(cfg.level).toLowerCase()} right now` : ''; } if (n === 'sky') cfg.sky = v === '1'; if (n === 'quarter') cfg.quarter = +v; if (n === 'aim') cfg.aim = v as 'pull'; if (n === 'tips') cfg.tips = v === '1'; if (n === 'snd') sfx.set(v === '1'); saveCfg(); if (playing) setHard(); }); on(el, '[data-back]', back);
}

// ------------------------------------------------------------------ the clubhouse
const hooks: Hooks = { root: ui, save: () => save!, menu: () => title(), click: () => sfx.click(), coin: () => sfx.coin(), bad: () => sfx.bad(), fanfare: () => sfx.fanfare(), play: () => {
  const s = save!, g = S.fixture(s); if (!g) return; const home = g[0] === s.club, them = home ? g[1] : g[0], mine = S.lineup(s);
  begin(s.club, them, mine, s.squads[them], { sky: S.skyFor(s), fronts: S.weekFronts(s), hour: S.hourFor(s), level: S.standOf(s, g[0]), home, dares: s.dares }, (a, t) => { const d = S.payDares(s, tally); const r: [number, number] = home ? [a, t] : [t, a], res = S.finishWeek(s, r, mine); after(s, g, r, res, d); setTab('home'); house(); });
} };
function house() { if (playing) demo(); playing = false; paused = false; sfx.menu = true; panel = ''; office(hooks); }

// ------------------------------------------------------------------ a game
/** the player is always side 0 and always attacks to the right */
interface Day { sky: Sky; fronts?: Front[]; hour: Hour; level: number; home: boolean; dares?: number[] }
let tally = blank(), dares: number[] = [], done = new Set<number>(), introT = 0;
const setHard = () => { m.o.hard = cfg.hard === 'auto' ? pace(cfg.level, m.score[0] - m.score[1], m.far) : cfg.hard; };
function begin(you: string, them: string, mine: Player[], theirs: Player[], day: Day, end: (a: number, b: number) => void) {
  const drain = day.home && save && save.club === you ? 1 - save.up.drain * 0.14 : 1;
  m = new Match({ club: club(you), squad: mine, kitAway: !day.home }, { club: club(them), squad: theirs, kitAway: day.home }, { quarter: cfg.quarter, sky: day.sky, fronts: cfg.sky ? day.fronts : undefined, user: 0, hard: 0.5, drain, mustWin: true }); setHard(); tally = blank(); dares = day.dares ?? three(); done = new Set();
  view.load(m, day.sky, day.home ? 0 : 1, day.hour, day.level); playing = true; paused = false; onEnd = end; sfx.menu = false; ptr = null; slow = 1; panel = '';
  ui.innerHTML = `<div class="hud"><div class="sb"></div><div class="dn"></div><div class="note" aria-live="polite"></div></div><div class="sky"><div class="wx"></div><div class="crowd"><span>Crowd</span><i><b></b></i></div></div><div class="corner"><button data-to title="Timeout (T)">Timeout</button><button data-pause aria-label="Pause">II</button></div><div class="call" aria-live="polite"></div><div class="low"></div><div class="gas" hidden>Legs<i><b></b></i></div>${touch ? '<div class="pads" hidden><button data-act>Tackle</button><button data-swap>Switch</button></div>' : ''}`;
  on(ui, '[data-pause]', pause); on(ui, '[data-to]', () => { if (m.timeout(0)) sfx.whistle(); });
  const pa = ui.querySelector<HTMLElement>('[data-act]'), ps = ui.querySelector<HTMLElement>('[data-swap]'); pa?.addEventListener('pointerdown', (e) => { e.stopPropagation(); act = true; }); ps?.addEventListener('pointerdown', (e) => { e.stopPropagation(); swap = true; });
  hudKey = ''; wxKey = ''; hud(); shot(); intro(club(you), club(them), day.home);
}
/** the two clubs come on from either side; any key or tap gets on with it */
function intro(a: typeof CLUBS[0], b: typeof CLUBS[0], home: boolean) {
  const [l, r] = home ? [b, a] : [a, b], f = m.wx.list, e = document.createElement('div'); introT = calm ? 1.4 : 2.3; e.className = 'intro'; e.innerHTML = `<div class="l" style="--c:${l.main}">${hel(l, 6)}<h2>${l.name}</h2></div><div class="r" style="--c:${r.main}">${hel(r, 6, true)}<h2>${r.name}</h2></div><p>${skyIcon(f[0].to, false, 2)} ${NAMES[f[0].to]}${f.length > 1 && f[1].to !== f[0].to ? `, ${NAMES[f[1].to].toLowerCase()} later` : ''}. ${m.kick.by === 0 ? 'You kick off' : 'You receive'}</p>`; ui.append(e); sfx.horn();
}
function introOff() { introT = 0; const e = ui.querySelector('.intro'); if (e) { e.classList.add('out'); setTimeout(() => e.remove(), 260); } }
/** cut to the next picture */
function shot() { low(); floorNow(); view.snapCam(m); if (!calm) view.cut = 0.3; }
function floorNow() { const h = ui.querySelector<HTMLElement>('.strip'); view.floor = playing && h ? h.offsetHeight : 0; }
let pauseBox: HTMLElement | null = null;
function pause() {
  if (!playing || paused || m.phase === 'final') return; paused = true; sfx.hush(0.01);
  const d = (pauseBox = document.createElement('div')); d.className = 'shade'; ui.append(d);
  const main = () => { d.innerHTML = `<div class="board" style="width:min(440px,100%)"><h1 style="font-size:66px">Paused</h1>${dareList(dares, (i) => [DARES[i].of(tally), done.has(i)])}<div class="opts"><button class="btn" data-r>Keep playing</button><button class="btn alt" data-h>How to play</button><button class="btn alt" data-s>Sound: ${sfx.on ? 'on' : 'off'}</button><button class="btn alt" data-q>Leave the game</button></div><p class="w"></p></div>`; on(d, '[data-r]', resume); on(d, '[data-s]', () => { sfx.set(!sfx.on); main(); }); on(d, '[data-h]', () => { const keep = [...ui.childNodes]; how(() => { ui.replaceChildren(...keep); panel = 'x'; low(); }); }); let sure = false; on(d, '[data-q]', (b) => { if (!sure) { sure = true; b.textContent = 'Leave and lose this game?'; return; } paused = false; playing = false; pauseBox = null; demo(); title(); }); };
  main();
}
function resume() { paused = false; pauseBox?.remove(); pauseBox = null; sfx.hush(0.05); }

const clockText = (t: number) => { const s = Math.ceil(t); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
let hudKey = '';
function hud() {
  if (!playing) return; const sb = ui.querySelector('.sb'); if (!sb) return;
  const down = m.unit === 'scrimmage' && ['huddle', 'set', 'live', 'dead'].includes(m.phase) ? (m.goingForTwo ? 'Two-point try' : `${m.downText()} at ${m.spotName()}`) : m.unit === 'kickoff' ? 'Kickoff' : m.unit === 'punt' ? 'Punt' : m.unit === 'fg' ? `Field goal, ${Math.round(m.kickYards())} yards` : m.unit === 'xp' ? 'Extra point' : '';
  const key = `${m.score}|${clockText(m.clock)}|${m.q}|${m.poss}|${m.timeouts}|${down}|${m.running}`; if (key === hudKey) return; hudKey = key;
  const T = (s: Side) => { const c = m.teams[s].club; return `<div class="${m.poss === s ? 'has' : ''}"><i style="background:${c.main}"></i>${c.abbr}<span class="to">${[0, 1, 2].map((i) => `<b class="${i < m.timeouts[s] ? '' : 'off'}"></b>`).join('')}</span></div>`; };
  sb.innerHTML = `${T(0)}<div class="num">${m.score[0]}</div><div class="mid"><span>${m.q > 4 ? 'OT' : `Q${m.q}`}</span><span>${clockText(m.clock)}</span></div><div class="num">${m.score[1]}</div>${T(1)}`; $('.dn', ui).textContent = down;
  const to = $<HTMLButtonElement>('[data-to]', ui); to.disabled = !(m.running && m.timeouts[0] > 0 && (m.phase === 'huddle' || m.phase === 'set'));
}
let wxKey = '';
function skyHud() {
  const X = m.wx, look = X.look, w = Math.round(X.wind), k = `${look}|${w}|${view.ground.lit > 1.5}|${Math.round(m.heat * 40)}|${m.fire}`; if (k === wxKey) return; wxKey = k; const e = ui.querySelector('.wx'), c = ui.querySelector<HTMLElement>('.crowd'); if (!e || !c) return;
  e.innerHTML = `${skyIcon(look, view.ground.lit > 1.5, 2)}<span>${NAMES[look]}</span>${Math.abs(w) > 2 ? `<span class="wd">${icon('wind', 2, '#d5e6df')} ${Math.abs(w)} ${w < 0 ? 'up' : 'down'}</span>` : ''}`; c.classList.toggle('fire', m.fire > 0); $('span', c).innerHTML = m.fire > 0 ? `${icon('fire', 2, '#ff8a2a', '#fff0a8')}On fire` : 'Crowd'; $('b', c).style.width = `${m.fire > 0 ? (m.fire / 5) * 100 : m.heat * 100}%`;
}
function say(t: string, sub = '', gold = false, hold = 1.5, who?: Player, side: Side = 0) { const e = ui.querySelector<HTMLElement>('.call'); if (!e) return; const T = m.teams[side]; e.innerHTML = `<div>${who ? face(who, T.kitAway ? T.club.away : T.club.home, 2) : ''}<span>${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`; e.className = `call${gold ? ' gold' : ''}`; void e.offsetWidth; e.classList.add('in'); callT = hold; const n = ui.querySelector('.note'); if (n) n.innerHTML = ''; }
/** ordinary news goes in small print under the scoreboard */
function note(t: string, good = false) { const e = ui.querySelector<HTMLElement>('.note'); if (!e || callT > 0.2) return; e.innerHTML = `<span class="${good ? 'good' : ''}">${esc(t)}</span>`; noteT = 1.9; }
let noteT = 0;

// ---- cards: little pictures of the field
const INK = '#14202b', turf = (los: number) => { let s = ''; for (let i = -10; i < 20; i++) s += `<path d="M${i * 14} -40h14v140h-14z" fill="${i & 1 ? '#3f8f46' : '#46994c'}"/>`; for (let i = -10; i < 20; i++) s += `<path d="M${i * 14} -40v140" stroke="#eaf3df" stroke-opacity=".35"/>`; return `${s}<path d="M${los} -40v140" stroke="#6cc0ff" stroke-width="1.6"/>`; }, man = (x: number, y: number, c: string) => `<path d="M${x - 2.6} ${y - 2.6}h5.2v5.2h-5.2z" fill="${INK}"/><path d="M${x - 1.7} ${y - 1.7}h3.4v3.4h-3.4z" fill="${c}"/>`, line = (d: string, c: string, w = 2) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 1.8}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const tip = (x: number, y: number, dx: number, dy: number, c: string) => { const l = Math.hypot(dx, dy) || 1, u = dx / l, v = dy / l, p = (a: number, b: number) => `${(x + u * a - v * b).toFixed(1)} ${(y + v * a + u * b).toFixed(1)}`; return `<path d="M${p(3.4, 0)}L${p(-2.4, 3.6)}L${p(-2.4, -3.6)}z" fill="${c}" stroke="${INK}" stroke-width="1"/>`; };
function playSvg(p: Play) {
  const X = (y: number) => 34 + y * 3.4, Y = (y: number) => 30 + y * 1.18, F = FORMS[p.form], mc = m.teams[0].club.main === '#474b57' ? '#f07fa0' : '#ffffff'; let s = turf(X(0.4)), top = '';
  const at = [...F.wide.map(([b, a]) => [-b, a]), [-F.back[0], F.back[1]]];
  at.forEach(([x, y], i) => { const R = ROUTES[p.routes[i]], sd = i === 4 ? (Math.abs(y) < 1 ? 1 : y <= 0 ? -1 : 1) : y < 0 ? -1 : 1, q: [number, number][] = [[X(x), Y(y)], ...R.pts.map(([fx, oy]) => [X(Math.min(x + fx, 27)), Math.max(4, Math.min(56, Y(y + sd * oy)))] as [number, number])]; if (q.length > 1) { const [a, b] = q.slice(-2); s += line(`M${q.map((v) => v.join(' ')).join('L')}`, RT[i]); s += R.stop ? man(b[0], b[1], RT[i]) : tip(b[0], b[1], b[0] - a[0], b[1] - a[1], RT[i]); } top += man(X(x), Y(y), q.length > 1 ? RT[i] : mc); });
  if (p.kind === 'run') { const g = Y(Math.max(-19, Math.min(19, p.gap!))), b0 = Y(F.back[1]); s += line(`M${X(-F.back[0])} ${b0}L${X(1)} ${g}H${X(22)}`, '#ffd23f', 3.4) + tip(X(23.5), g, 1, 0, '#ffd23f'); }
  for (let i = -2; i <= 2; i++) top += man(X(-0.9), Y(i * 2.6), mc); return `<svg viewBox="0 0 136 60" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}${top}${man(X(-5), Y(0), mc)}</svg>`;
}
function callSvg(c: Call) {
  // drawn as you will see it: the ball is on the right, coming left
  const X = (d: number) => 108 - d * 4.2, Y = (y: number) => 3 + (y / 53.3) * 54; let s = turf(X(0)), top = ''; for (let i = -2; i <= 2; i++) top += man(X(-1.8), 30 + i * 4, '#9fb4a4');
  c.jobs.forEach((j, i) => { let x = X(1.6), y = 30 + (i - 1.5) * 5; if (i > 3 && i < 7) { x = X(5); y = 30 + (i - 5) * 11; } if (i === 7 || i === 8) { x = X(c.press ? 3 : 6); y = i === 7 ? 8 : 52; } if (i > 8) { x = X(i === 9 ? 11 : 16); y = i === 9 ? 20 : 35; } const col = j.t === 'rush' ? '#ff6a4a' : j.t === 'man' ? '#ffe066' : j.t === 'spy' ? '#ffffff' : '#6cc0ff'; if (j.t === 'zone') { x = X(Math.min(j.dx, 21)); y = Y(j.y); s += `<ellipse cx="${x}" cy="${y}" rx="${j.dx > 13 ? 12 : 9}" ry="${j.dx > 13 ? 10 : 6.5}" fill="#6cc0ff" fill-opacity=".3" stroke="#bfe4ff" stroke-opacity=".7"/>`; } if (j.t === 'rush') s += line(`M${x} ${y}H${X(-4)}`, col, 1.6) + tip(X(-4.6), y, 1, 0, col); top += man(x, y, col); });
  return `<svg viewBox="0 0 136 60" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}${top}</svg>`;
}
let panel = '';
/** whatever belongs at the bottom of the screen right now */
function low() {
  const box = ui.querySelector<HTMLElement>('.low'); if (!box || !playing) return;
  const off = m.userOff, pre = m.phase === 'huddle', kp = m.phase === 'kick' && m.kick.by === 0, want = pre ? `h${off}${m.down}${m.goingForTwo}${off ? m.offer.map((p) => p.id) : ''}` : kp ? 'kick' : m.phase === 'pat' && off ? 'pat' : m.phase === 'half' ? 'half' : `t${tipText()}`;
  if (want === panel) { if (kp) meter(box); if (pre) { const id = off ? m.play.id : m.call.id; if (id !== picked) mark(box, id); } return; } panel = want; picked = '';
  const tip = tipText(), T = tip && cfg.tips ? `<div class="tip">${tip}</div>` : '';
  if (pre && off) {
    const range = Math.round(m.kickYards()) <= Math.round(m.fgRange(0)) + 2;
    box.innerHTML = `<div class="strip">${T}<div class="plays">${m.offer.map((p, i) => `<button class="card" data-id="${p.id}" data-p="${i}">${playSvg(p)}${touch ? '' : `<b>${i + 1}</b>`}<span><h3>${p.name}</h3><small>${p.kind === 'run' ? 'Run' : ['Short pass', 'Pass', 'Deep pass'][p.deep]}</small></span></button>`).join('')}</div><div class="side"><button class="btn" data-snap>Snap</button><div>${m.goingForTwo ? '' : `${m.down === 4 || range ? '' : ''}${range ? '<button class="btn alt sm" data-fg>Field goal</button>' : ''}${m.down === 4 || !range ? '<button class="btn alt sm" data-punt>Punt</button>' : ''}`}<button class="btn alt sm" data-mix>New plays</button></div></div></div>`;
    on(box, '[data-p]', (b) => { const p = m.offer[+b.dataset.p!]; if (m.play === p) return; sfx.card(); m.choose(p); }); on(box, '[data-snap]', () => { act = true; }); on(box, '[data-mix]', () => { sfx.card(); m.makeOffer(); }); on(box, '[data-punt]', () => m.specials('punt')); on(box, '[data-fg]', () => m.specials('fg')); mark(box, m.play.id);
  } else if (pre) {
    box.innerHTML = `<div class="strip">${T}<div class="plays six">${CALLS.map((c, i) => `<button class="card" data-id="${c.id}" data-d="${i}">${callSvg(c)}${touch ? '' : `<b>${i + 1}</b>`}<span><h3>${c.name}</h3><small>${c.note}</small></span></button>`).join('')}</div><div class="side"><button class="btn" data-snap>Ready</button><div><button class="btn alt sm" data-skip>Skip this drive</button></div></div></div>`;
    on(box, '[data-d]', (b) => { sfx.card(); m.chooseCall(CALLS[+b.dataset.d!]); }); on(box, '[data-snap]', () => { act = true; }); on(box, '[data-skip]', () => m.skipDrive()); mark(box, m.call.id);
  } else if (want === 'kick') { const k = m.kick, n = { kickoff: 'Kickoff', punt: 'Punt', fg: `${Math.round(m.kickYards())} yards`, xp: 'Extra point', scrimmage: '' }[k.type]; box.innerHTML = `<div class="meter hit"><h2><span>${n}</span><span>${k.wind ? `Wind ${Math.abs(k.wind)} ${k.wind < 0 ? 'up' : 'down'}` : 'No wind'}</span></h2><div class="bar aim">${k.type === 'fg' || k.type === 'xp' ? '<b class="need"></b>' : ''}<b class="a"></b></div><div class="bar pow"><i></i>${k.type === 'fg' || k.type === 'xp' ? '<b class="need"></b>' : ''}</div><p>${touch ? 'Tap' : '<kbd>Space</kbd>'} for the aim, then the power</p></div>`; $('.meter', box).addEventListener('pointerdown', () => (act = true)); meter(box); } else if (want === 'pat') {
    box.innerHTML = '<div class="strip ask"><h2>After the touchdown</h2><button class="btn" data-one>Kick for 1</button><button class="btn alt" data-two>Go for 2</button></div>'; on(box, '[data-one]', () => m.pat(false)); on(box, '[data-two]', () => m.pat(true));
  } else if (want === 'half') { box.innerHTML = `<div class="strip ask"><h2>Halftime. ${m.score[0] > m.score[1] ? 'Keep them honest' : m.score[0] < m.score[1] ? 'Plenty of time left' : 'All square'}</h2><button class="btn" data-2>Second half</button></div>`; on(box, '[data-2]', () => { sfx.whistle(); m.second(); }); } else box.innerHTML = T;
}
let picked = '';
function mark(box: HTMLElement, id: string) { picked = id; box.querySelectorAll<HTMLElement>('.card').forEach((c) => { c.classList.toggle('on', c.dataset.id === id); c.setAttribute('aria-pressed', String(c.dataset.id === id)); }); }
function meter(box: HTMLElement) {
  const k = m.kick, a = box.querySelector<HTMLElement>('.a'), p = box.querySelector<HTMLElement>('.pow i'), aim = box.querySelector<HTMLElement>('.aim'), pw = box.querySelector<HTMLElement>('.pow'); if (!a || !p || !aim || !pw) return;
  a.style.left = `${50 + (k.step ? k.aim : m.kickAim()) * 50}%`; p.style.width = `${(k.step === 1 ? m.kickPow() : k.step ? k.pow : 0) * 100}%`; aim.classList.toggle('off', k.step > 0); pw.classList.toggle('off', k.step === 0);
  const [n1, n2] = box.querySelectorAll<HTMLElement>('.need'); if (n1 && n2) { const need = Math.min(0.93, (m.kickYards() - 6) / (m.fgRange(0) - 4)), dist = 120 - m.ball.x, T = 0.55 + (12 + need * (m.fgRange(0) - 4)) / 30, ang = Math.atan2(W / 2 - m.ball.y - k.wind * T * 0.12, dist) / 0.21; n1.style.left = `${50 + Math.max(-1, Math.min(1, ang)) * 50}%`; n2.style.left = `${Math.max(4, need * 100)}%`; }
}
function tipText(): string {
  const k = (s: string) => `<kbd>${s}</kbd>`, u = m.userOff, act1 = touch ? 'Tap' : k('Space');
  if (m.phase === 'huddle' && u) return m.isRun ? (touch ? 'Tap the field to snap' : `${k('Space')} or a click to snap`) : cfg.aim === 'pull' ? 'Pull back on the field to snap and throw' : (touch ? 'Tap the field to snap' : `${k('Space')} or a click to snap`);
  if (m.phase === 'huddle') return touch ? 'Pick a call. Drag to move your player' : `${k('1')}–${k('6')} to pick a call, ${k('W A S D')} to move your player, ${k('Space')} when ready`;
  if (m.phase === 'kick') return m.kick.by === 0 ? '' : m.unit === 'kickoff' || m.unit === 'punt' ? 'You are bringing this one back' : 'They are lining up a kick';
  if (m.phase !== 'live' || m.unit === 'fg' || m.unit === 'xp') return '';
  if (m.carrier?.side === 0) { if (m.canThrow && !m.isRun) return m.aiming ? '' : cfg.aim === 'pull' ? `Pull back and let go to throw, or tap a receiver${touch ? '' : ` (${k('1')}–${k('4')})`}. Tap your back to hand off` : 'Hold on the spot and let go to throw'; if (m.canThrow) return ''; const ez = m.carrier.x < 10 && !m.scrimmage; return ez ? `${act1} to take the touchback, or run it out` : touch ? 'Flick up or down to cut, forward to dive, back for a stiff arm' : `Flick, or tap ${k('W')} ${k('S')} to cut, ${k('A')} stiff arm, ${k('E')} dive, ${k('Space')} spin`; }
  if (m.ball.mode === 'loose') return 'Loose ball! Get on it';
  if (m.ball.mode === 'air' && !m.ball.kick) return u ? `${act1} to dive for it` : `${act1} to jump for it`;
  if (m.ball.kick && m.ball.mode === 'air' && m.kick.by === 1) return m.unit === 'punt' ? `Get under it. ${act1} for a fair catch` : 'Get under the ring';
  if (!u) return m.me?.eng ? `Blocked! ${act1} fast to fight free` : `${act1} to tackle, ${touch ? 'Switch' : k('Q')} to change player`;
  return '';
}

// ------------------------------------------------------------------ hands
const keys = new Set<string>(); let act = false, swap = false, juke: -1 | 0 | 1 = 0, lay = false, arm = false; const pressed: Record<string, number> = {};
let ptr: { id: number; x0: number; y0: number; x: number; y: number; t: number; mode: 'aim' | 'steer'; flicked?: number; trail?: [number, number, number][] } | null = null;
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => {
  sfx.unlock(); if (!playing) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (paused) resume(); else pause(); return; }
  if (paused) return; if (MOVE[e.code] || e.code === 'Space' || e.code === 'Tab') e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  if (m.phase === 'final') return; if (introT > 0) { introOff(); return; }
  const now = performance.now(), again = now - (pressed[e.code] ?? -999) < 280; pressed[e.code] = now;
  if (running()) { if (e.code === 'KeyA' || e.code === 'ArrowLeft') arm = true; if ((e.code === 'KeyD' || e.code === 'ArrowRight') && again) lay = true; }
  if (e.code === 'Space') { (document.activeElement as HTMLElement | null)?.blur?.(); act = true; if (m.phase === 'half') m.second(); }
  if (e.code === 'KeyQ' || e.code === 'Tab') swap = true;
  if (e.code === 'KeyT' && m.timeout(0)) sfx.whistle();
  if (e.code === 'KeyE') lay = true;
  if (e.code.startsWith('Shift')) { const c = m.carrier, near = c && m.bodies.filter((b) => b.side === 1 && b.st !== 'down').sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0]; juke = keys.has('KeyW') || keys.has('ArrowUp') ? -1 : keys.has('KeyS') || keys.has('ArrowDown') ? 1 : c && near && near.y > c.y ? -1 : 1; }
  const n = /^(Digit|Numpad)([1-6])$/.exec(e.code)?.[2]; if (n) { const i = +n - 1; if (m.phase === 'huddle') { if (m.userOff) { if (m.offer[i]) { sfx.card(); m.choose(m.offer[i]); } } else { sfx.card(); m.chooseCall(CALLS[i]); } } else m.throwAt(i); }
});
const running = () => m.phase === 'live' && m.carrier?.side === 0 && m.runner;
addEventListener('keyup', (e) => { keys.delete(e.code); if (playing && !paused && MOVE[e.code]?.[1] && performance.now() - (pressed[e.code] ?? 0) < 190 && running()) juke = MOVE[e.code][1] as -1 | 1; }); addEventListener('blur', () => { keys.clear(); ptr = null; if (m) m.aiming = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('pointerdown', () => sfx.unlock(), true);
const nearRec = (x: number, y: number) => { let best = -1, bd = 34; for (const b of m.bodies) if (b.elig >= 0 && b.side === m.poss && (b.route.length || b.elig === 4)) for (const z of [0, 2.4, 4]) { const p = view.toScreen(b.x, b.y, z), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = b.elig; } } return best; };
view.el.addEventListener('pointerdown', (e) => { if (!playing || paused || ptr) return; if (introT > 0) { introOff(); return; } view.el.setPointerCapture(e.pointerId); ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), trail: [[e.clientX, e.clientY, e.timeStamp]], mode: m.userOff && !m.isRun && (m.canThrow || m.phase === 'huddle') ? 'aim' : 'steer' }; });
view.el.addEventListener('pointermove', (e) => { if (ptr?.id !== e.pointerId) return; ptr.x = e.clientX; ptr.y = e.clientY; const dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0, d = Math.hypot(dx, dy), t = e.timeStamp;
  // pulling back before the snap is the snap
  if (ptr.mode === 'aim' && m.phase === 'huddle' && m.userOff && d > 18 && m.phaseT > 0.4) { act = true; return; }
  // a flick is any quick stroke, read while the finger is still down: moves come out at once and can be strung together.
  // the steering point moves with it, so keeping the finger there carries on the same way
  if (ptr.mode !== 'steer') return; const w = (ptr.trail ??= []); w.push([ptr.x, ptr.y, t]); while (w.length > 1 && t - w[0][2] > 100) w.shift(); const fx = ptr.x - w[0][0], fy = ptr.y - w[0][1];
  if (running() && Math.hypot(fx, fy) > 28 && t - (ptr.flicked ?? 0) > 200) { if (Math.abs(fy) > Math.abs(fx) * 0.9) juke = fy < 0 ? -1 : 1; else if (fx > 0) lay = true; else arm = true; ptr.x0 = w[0][0]; ptr.y0 = w[0][1]; ptr.flicked = t; ptr.trail = [[ptr.x, ptr.y, t]]; } });
const up = (e: PointerEvent) => {
  if (ptr?.id !== e.pointerId) return; const p = ptr; ptr = null; const far = Math.hypot(p.x - p.x0, p.y - p.y0), a = m.aiming; m.aiming = null; if (e.type === 'pointercancel' || !playing || paused) return;
  if (p.mode === 'aim' && m.canThrow) { if (far < 12 && performance.now() - p.t < 350) { const i = nearRec(p.x0, p.y0); if (i >= 0) m.throwAt(i); } else if (a) { const n = m.nudge(a.x, a.y); m.throwTo(n.x, n.y, false, 0.45); } return; }
  if (p.flicked) return;
  if (p.mode === 'aim' && m.phase !== 'huddle') return;
  if (far < 14 && performance.now() - p.t < 320) { if (m.phase === 'live' && m.poss !== 0) { const w = view.toWorld(p.x, p.y), b = m.bodies.filter((q) => q.side === 0 && q.st === 'up').sort((q, r) => Math.hypot(q.x - w.x, q.y - w.y) - Math.hypot(r.x - w.x, r.y - w.y))[0]; if (b && b !== m.me && Math.hypot(b.x - w.x, b.y - w.y) < 2.2) { m.swapTo(b); return; } } act = true; }
};
view.el.addEventListener('pointerup', up); view.el.addEventListener('pointercancel', up);
function hands(): Ctl {
  let mx = 0, my = 0; for (const k of keys) { const v = MOVE[k]; if (v) { mx += v[0]; my += v[1]; } }
  if (ptr) {
    const dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0, d = Math.hypot(dx, dy);
    if (ptr.mode === 'aim' && m.canThrow && m.carrier) { const q = m.carrier; if (d > 12 || (cfg.aim === 'point' && performance.now() - ptr.t > 180)) { if (cfg.aim === 'pull') { const k = 2.5 / (9 * view.css); m.aiming = { x: q.x - dx * k, y: Math.max(-2, Math.min(W + 2, q.y - dy * k * 1.7)) }; } else m.aiming = view.toWorld(ptr.x, ptr.y); m.aimHot = m.nudge(m.aiming.x, m.aiming.y).hot; } else { m.aiming = null; m.aimHot = -1; } } else if (ptr.mode === 'steer' && d > 12) { const k = Math.min(1, d / 46); mx += (dx / d) * k; my += (dy / d) * k; }
  }
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } let a = act; act = false; const s = swap; swap = false; if (a && m.shed()) a = false; const j = juke, l2 = lay, ar = arm; juke = 0; lay = arm = false; return { mx, my, act: a, swap: s, juke: j, lay: l2, arm: ar };
}

// ------------------------------------------------------------------ what just happened
/** keep count for the dares */
function count(e: Ev) {
  const t = tally, mine = e.side === 0; if (e.t === 'whistle') { const n = /brings it back (\d+)/.exec(e.text!); if (n && m.unit !== 'scrimmage' && m.poss === 0) t.ret = Math.max(t.ret, +n[1]); }
  if (e.t === 'int' || e.t === 'turnover') { if (mine) { if (e.t === 'int') t.ints++; } else t.turnovers++; }
  if (mine) { if (e.t === 'catch') { t.catches++; if (e.x! - m.los >= 25) t.deep++; } if (e.t === 'sack') t.sacks++; if (e.t === 'good' && e.n === 3) t.fg++; if (e.t === 'td') { t.tds++; if (m.unit !== 'scrimmage') t.ret = Math.max(t.ret, 60); else if (!m.thrown) t.runTd++; } if (e.t === 'broke') t.broke++; if (e.t === 'first') t.firsts++; if (e.t === 'hit' && e.who === m.me?.who) t.tackles++; if (e.t === 'big' && e.n! >= 20) t.big++; if (e.t === 'fire') t.fire++; }
  dareCheck();
}
function dareCheck() { for (const i of dares) if (!done.has(i) && met(i, tally)) { done.add(i); sfx.coin(); if (!tally.over) setTimeout(() => { if (playing) { callT = 0; note(`Dare done: ${DARES[i].text}`, true); noteT = 2.6; } }, 500); } }
const slowmo = (k: number, t: number) => { if (!calm) { slow = k; slowT = t; } };
function heard(e: Ev) {
  const mine = e.side === 0, sh = (n: number) => { if (!calm) view.shake = Math.max(view.shake, n); };
  if (e.t === 'mud') { view.ground.churn(e.x!, e.y!, e.n!); if (e.n! > 0.05) view.splash(e.x!, e.y!, 5); return; }
  if (e.t === 'broke') { view.splash(e.x!, e.y!, 8); view.puff(e.x!, e.y!, 4); sh(3); } if (e.t === 'spin' || e.t === 'slip' || e.t === 'juke') { view.splash(e.x!, e.y!, 6); view.puff(e.x!, e.y!, 3); } if (e.t === 'hit') view.puff(e.x!, e.y!, 6);
  if (!playing) { if (e.t === 'td') view.roar = 2; if ((e.t === 'huddle' || e.t === 'kickready') && !calm) { view.snapCam(m); view.cut = 0.3; } return; }
  count(e);
  switch (e.t) {
    case 'weather': if (e.text!.startsWith('The wind')) { callT = 0; note(e.text!); } else say(NAMES[m.wx.now], e.text!, false, 1.5); break; case 'arm': sfx.juke(); break; case 'fire': say('On fire!', 'Your team is quicker for five plays', true, 1.6); sfx.blaze(); sfx.cheer(1, 2.5); view.roar = 2.5; break;
    case 'huddle': case 'kickready': { setHard(); const c = ui.querySelector('.call'); if (c && callT < 0.8) { c.innerHTML = ''; callT = 0; } ptr = null; shot(); break; }
    case 'snap': sfx.snap(); break; case 'handoff': sfx.card(); break; case 'throw': sfx.throw(); break; case 'dive': case 'spin': case 'jump': case 'juke': sfx.juke(); break;
    case 'nogas': note('Out of puff'); break; case 'slip': sfx.bad(); note('Slipped'); break; case 'swap': sfx.tick(); break; case 'tick': sfx.tick(); break; case 'boot': sfx.boot(); sfx.cheer(0.35); sh(2); break;
    case 'catch': sfx.catch(); sfx.cheer(mine ? 0.7 : 0.25); if (mine) { view.roar = 0.6; slowmo(0.35, 0.16); } break; case 'hit': sfx.hit(true); sh(6); slowmo(0.18, 0.08); break; case 'broke': sfx.hit(); sfx.cheer(mine ? 0.7 : 0.3, 0.6); slowmo(0.3, 0.07); break;
    case 'shed': sfx.hit(); break; case 'grunt': sfx.tone(120, 90, 0.05, 'square', 0.1); break; case 'fair': note('Fair catch called'); break;
    case 'fumble': say('Fumble!', '', true, 1.2); sfx.cheer(1); sh(7); break; case 'recover': note(mine ? 'Your ball' : 'Their ball', mine); break; case 'turnover': say(mine ? 'Your ball!' : 'Turnover', e.who?.last, mine, 1.5, e.who, e.side); if (mine) view.roar = 1; break;
    case 'int': say(mine ? 'Picked off!' : 'Intercepted', `${e.who?.first} ${e.who?.last}`, mine, 1.4, e.who, e.side); if (mine) { sfx.fanfare(); view.roar = 1.4; } else sfx.bad(); sfx.cheer(mine ? 1 : 0.3); slowmo(0.3, 0.3); break;
    case 'swat': sfx.hit(); break; case 'sack': say('Sack!', `${e.who?.first} ${e.who?.last}`, mine, 1.4, e.who, e.side); sfx.cheer(mine ? 1 : 0.3); if (mine) view.roar = 1; break;
    case 'big': if (mine) view.roar = 1; break; case 'first': if (mine) { note('First down', true); sfx.coin(); } break; case 'downs': say(mine ? 'Stopped them!' : 'Turned over on downs', '', mine); break;
    case 'td': say('Touchdown!', e.who ? `${e.who.first} ${e.who.last}` : m.teams[e.side!].club.name, mine, 1.35, e.who, e.side); sfx.cheer(mine ? 1 : 0.4, 2.6); if (mine) { sfx.fanfare(); view.roar = 2.4; if (!calm) { view.confetti([m.teams[0].club.main, m.teams[0].club.alt, '#f4f1e4']); view.flash = 0.12; } } else sfx.bad(); break;
    case 'safety': say('Safety!', 'Two points', mine); sfx.horn(); break; case 'good': say("It's good!", '', mine); sfx.cheer(mine ? 1 : 0.3); if (mine) { sfx.coin(); view.roar = 1; } break; case 'nogood': say('No good', '', !mine); sfx.bad(); break;
    case 'two': say('Two points!', '', mine); if (mine) sfx.fanfare(); break; case 'whistle': sfx.whistle(); note(e.text!); break;
    case 'quarter': sfx.horn(); say(e.n === 4 ? 'Final quarter' : `Quarter ${e.n}`); break; case 'half': sfx.horn(); say('Halftime', `${m.score[0]} to ${m.score[1]}`, false, 9); break; case 'ot': sfx.horn(); say('Overtime', 'Next score wins', true, 2.4); break; case 'timeout': note(`Timeout, ${m.teams[e.side!].club.name}`); break; case 'final': fin(); break;
  }
}
/** the best game anyone had */
function star(s: Side) { const T = m.teams[s], v = (p: Player) => (p.tds ?? 0) * 40 + (p.yds ?? 0) * (p.pos === 'QB' ? 0.4 : 1) + (p.tkl ?? 0) * 9 + (p.int ?? 0) * 45, p = [...T.squad].sort((a, b) => v(b) - v(a))[0], d = [p.yds ? `${p.yds} yards` : '', p.tds ? `${p.tds} touchdown${p.tds > 1 ? 's' : ''}` : '', p.tkl ? `${p.tkl} tackles` : '', p.int ? `${p.int} interception${p.int > 1 ? 's' : ''}` : ''].filter(Boolean).join(', '); return `<div class="star">${face(p, T.club.home, 2)}<p>Player of the game<b>${esc(p.first)} ${esc(p.last)}</b>${d}</p></div>`; }
function fin() {
  Object.assign(tally, { over: true, lead: m.score[0] - m.score[1], allowed: m.score[1] }); dareCheck(); const lv = word(cfg.level); if (cfg.hard === 'auto') { cfg.level = learn(cfg.level, m.score[0] - m.score[1]); saveCfg(); } const lv2 = word(cfg.level);
  sfx.horn(); const [a, b] = m.score, won = a > b, end = onEnd, A = m.stats; if (won) { sfx.fanfare(); sfx.cheer(1, 4); view.roar = 4; }
  playing = false; const r = (n: string, x: number | string, y: number | string) => `<tr><td>${x}</td><td>${n}</td><td>${y}</td></tr>`;
  setTimeout(() => { const el = screen(`<div class="board fin" style="width:min(760px,100%)"><h1>${won ? 'You won it' : a === b ? 'A draw' : 'Beaten today'}</h1><div class="sc"><div style="--c:${m.teams[0].club.main}">${hel(m.teams[0].club, 3)}<b>${a}</b></div><div style="--c:${m.teams[1].club.main}"><b>${b}</b>${hel(m.teams[1].club, 3, true)}</div></div><table>${r('Total yards', A[0].yds, A[1].yds)}${r('Passing', A[0].pass, A[1].pass)}${r('Running', A[0].rush, A[1].rush)}${r('First downs', A[0].first, A[1].first)}${r('Sacks', A[0].sacks, A[1].sacks)}${r('Turnovers', A[0].tos, A[1].tos)}</table>${star(a >= b ? 0 : 1)}${dareList(dares, (i) => [DARES[i].of(tally), done.has(i)])}${cfg.hard === 'auto' && lv !== lv2 ? `<p class="hint">Your opponents move ${won ? 'up' : 'down'} to ${lv2.toLowerCase()}.</p>` : ''}<div class="row"><button class="btn" data-ok>Back to the clubhouse</button></div></div>`); if (!save || end === null) $('[data-ok]', el).textContent = 'Done'; on(el, '[data-ok]', () => { playing = true; end?.(a, b); }); }, 700);
}

// ------------------------------------------------------------------ the loop
let last = performance.now(), acc = 0, held = false, due = 0; const H = 1 / 60, idle: Ctl = { mx: 0, my: 0, act: false, swap: false };
function frame(now: number) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!held) tick(dt);
}
function tick(dt: number, draw = true) {
  if (paused) return; if (introT > 0) { introT -= dt; if (introT <= 0) introOff(); sfx.tickMusic(dt); if (draw) view.frame(m, dt); return; } if (slowT > 0) { slowT -= dt; if (slowT <= 0) slow = 1; }
  const pace = slowT > 0 ? slow : playing && m.aiming && !calm ? 0.4 : 1; acc += dt * pace; let n = 0;
  while (acc >= H && n++ < 8) { acc -= H; m.step(H, playing ? hands() : idle); for (const e of m.evs.splice(0)) heard(e); }
  if (n >= 8) acc = 0;
  if (!playing && m.phase === 'final' && ui.querySelector('.title, .shade, .office') && !ui.querySelector('.fin')) demo();
  if (callT > 0) { callT -= dt; if (callT <= 0) { const c = ui.querySelector('.call'); if (c) c.innerHTML = ''; } } if (noteT > 0) { noteT -= dt; if (noteT <= 0) { const c = ui.querySelector('.note'); if (c) c.innerHTML = ''; } }
  if (playing) { low(); hud(); skyHud(); floorNow(); const gas = ui.querySelector<HTMLElement>('.gas'); if (gas) { const s = m.phase === 'live' && m.me === m.carrier && m.runner; gas.hidden = !s; if (s) $('b', gas).style.width = `${m.gas * 100}%`; } const pads = ui.querySelector<HTMLElement>('.pads'); if (pads) pads.hidden = !(m.phase === 'live' && !m.userOff); } else view.floor = 0;
  due += dt; if (draw) { view.frame(m, Math.min(0.2, due)); due = 0; } sfx.tickMusic(dt);
}
addEventListener('resize', () => view.resize());

title();
if (q0.get('quick')) { const [a, b] = q0.get('quick')!.split(','); begin(a, b, makeSquad(club(a).base), makeSquad(club(b).base), { sky: (q0.get('sky') as Sky) ?? 'clear', fronts: q0.get('mixed') ? fronts(Math.random, +q0.get('mixed')!, (q0.get('sky') as Sky) ?? 'clear') : undefined, hour: (q0.get('hour') as Hour) ?? 'day', level: +(q0.get('level') ?? 3), home: true }, () => title()); }
void document.fonts.load('40px "Jersey 10"').finally(() => { $('#loading').className = 'done'; requestAnimationFrame((t) => { last = t; frame(t); }); });
if (/^(localhost|127\.)/.test(location.hostname)) Object.assign(window, { __muddy: { get m() { return m; }, view, tick, begin, hold: (v: boolean) => { held = v; if (v) introOff(); }, get tally() { return tally; }, cfg, get paused() { return paused; }, get save() { return save; }, press: () => { act = true; } } });
