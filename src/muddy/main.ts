// Muddy Sunday: an original pixel football game. A small-town league, a pitch that turns to mud as you play on it,
// and every side of the ball to play: throw, run, tackle, kick, and bring kicks back.
// match.ts is the football, render.ts and field.ts draw it, season.ts is the year, this file is the screens and hands.
import '@fontsource/jersey-10/latin-400.css';
import './ui.css';
import { CLUBS, club, makeSquad, offence, defence, ovr, POS_NAME, SKILL_NAME, type Player, type Kit } from './data.ts';
import { CALLS, FORMS, ROUTES, type Play, type Call } from './playbook.ts';
import { Match, W, type Ctl, type Side, type Sky, type Ev } from './match.ts';
import { View } from './render.ts';
import { helmet } from './sprites.ts';
import { Sfx } from './sfx.ts';
import * as S from './season.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const ui = $('#ui'), view = new View($<HTMLCanvasElement>('#pitch')), sfx = new Sfx();
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const cfg = { hard: 0.5, quarter: 120, aim: 'pull' as 'pull' | 'point', tips: true, ...(() => { try { return JSON.parse(localStorage.getItem('muddysunday.cfg') ?? '{}'); } catch { return {}; } })() };
const saveCfg = () => { try { localStorage.setItem('muddysunday.cfg', JSON.stringify(cfg)); } catch { /* */ } };

let save = S.load(), m: Match, paused = false, playing = false, onEnd: ((mine: number, theirs: number) => void) | null = null, slow = 1, slowT = 0, callT = 0;
const q0 = new URLSearchParams(location.search);

// ------------------------------------------------------------------ small pieces
const hel = (k: Kit, s = 4, flip = false) => { const id = `h${Math.random().toString(36).slice(2)}`; queueMicrotask(() => { const e = document.getElementById(id); if (e) { const c = helmet(k, s); c.className = 'hel'; if (flip) c.style.transform = 'scaleX(-1)'; e.replaceWith(c); } }); return `<canvas id="${id}" class="hel" width="${19 * s}" height="${16 * s}"></canvas>`; };
function screen(html: string, cls = 'shade') { panel = ''; ui.innerHTML = `<div class="${cls}">${html}</div>`; const el = ui.firstElementChild as HTMLElement; el.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) sfx.click(); }); return el; }
const on = (r: ParentNode, sel: string, f: (e: HTMLElement) => void) => r.querySelectorAll<HTMLElement>(sel).forEach((e) => e.addEventListener('click', () => f(e)));
const seg = (name: string, now: string | number, opts: [string | number, string][]) => `<div class="seg" data-seg="${name}">${opts.map(([v, t]) => `<button data-v="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
const segs = (r: HTMLElement, f: (name: string, v: string) => void) => on(r, '[data-seg] button', (b) => { const g = b.parentElement!; g.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); f(g.dataset.seg!, b.dataset.v!); });

// ------------------------------------------------------------------ a match in the background
function demo() { const a = (Math.random() * 12) | 0, b = (a + 1 + ((Math.random() * 11) | 0)) % 12, sky = (['clear', 'clear', 'rain', 'snow'] as Sky[])[(Math.random() * 4) | 0]; m = new Match({ club: CLUBS[a], squad: makeSquad(72) }, { club: CLUBS[b], squad: makeSquad(72), kitAway: true }, { quarter: 90, sky, user: -1, hard: 0.5 }); view.load(m, sky); view.floor = 0; playing = false; sfx.menu = true; }

// ------------------------------------------------------------------ screens
function title() {
  if (playing || !m) demo(); playing = false; paused = false; sfx.menu = true;
  const el = screen(`<h1>Muddy<br>Sunday</h1><p>Twelve small towns, one battered trophy, and a field that gets worse all afternoon. Throw it, run it, tackle for it and bring the kicks back.</p>
    <div class="row">${save ? `<button class="btn" data-a="go">Back to the ${club(save.club).name}</button><button class="btn alt" data-a="new">New season</button>` : '<button class="btn" data-a="new">Start a season</button>'}<button class="btn alt" data-a="quick">Quick game</button><button class="btn alt" data-a="how">How to play</button><button class="btn alt" data-a="set">Settings</button></div>`, 'title');
  const to: Record<string, () => void> = { go: house, new: pickClub, quick, how: () => how(title), set: () => settings(title) };
  on(el, '[data-a]', (b) => to[b.dataset.a!]?.());
}
const clubGrid = (sel: string) => `<div class="clubs">${CLUBS.map((c) => `<button data-c="${c.id}" class="${c.id === sel ? 'on' : ''}" aria-pressed="${c.id === sel}">${hel(c.home, 3)}<span><h3>${c.name}</h3><small>${c.town}</small></span></button>`).join('')}</div>`;
function pickClub() {
  let id = 'mil'; const el = screen(`<div class="board"><div class="top"><h1>Pick your town</h1><button class="btn alt sm" data-back>Back</button></div>${clubGrid(id)}<div class="row"><p class="say" style="flex:1;min-width:220px"></p><button class="btn" data-ok></button></div>${save ? '<p style="margin-top:12px;color:var(--dim)">This replaces your current season.</p>' : ''}</div>`);
  const show = () => { const c = club(id); $('.say', el).textContent = `“${c.motto}.” ${c.base >= 72 ? 'A strong side already.' : c.base >= 66 ? 'A decent side.' : 'A long way to climb.'}`; $('[data-ok]', el).textContent = `Coach the ${c.name}`; el.querySelectorAll<HTMLElement>('[data-c]').forEach((b) => { b.classList.toggle('on', b.dataset.c === id); b.setAttribute('aria-pressed', String(b.dataset.c === id)); }); };
  show(); on(el, '[data-c]', (b) => { id = b.dataset.c!; show(); }); on(el, '[data-back]', title); on(el, '[data-ok]', () => { save = S.start(id); house(); });
}
function quick() {
  let you = 'mil', them = 'nig', sky: Sky = 'clear', side = 'you';
  const el = screen(`<div class="board"><div class="top"><h1>Quick game</h1><button class="btn alt sm" data-back>Back</button></div><div class="opts"><div class="opt"><span>Choosing</span>${seg('side', side, [['you', 'Your team'], ['them', 'Opponent']])}</div></div>${clubGrid(you)}<div class="opts"><div class="opt"><span>Weather</span>${seg('sky', sky, [['clear', 'Clear'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog']])}</div></div><button class="btn" data-ok></button></div>`);
  const show = () => { const s = side === 'you' ? you : them; el.querySelectorAll<HTMLElement>('[data-c]').forEach((b) => { b.classList.toggle('on', b.dataset.c === s); b.setAttribute('aria-pressed', String(b.dataset.c === s)); }); $('[data-ok]', el).textContent = `${club(you).name} v ${club(them).name}`; };
  show(); on(el, '[data-c]', (b) => { const c = b.dataset.c!; if (side === 'you') { if (c === them) them = you; you = c; } else { if (c === you) you = them; them = c; } show(); });
  segs(el, (n, v) => { if (n === 'side') { side = v; show(); } else sky = v as Sky; }); on(el, '[data-back]', title);
  on(el, '[data-ok]', () => begin(you, them, makeSquad(club(you).base), makeSquad(club(them).base), sky, true, () => title()));
}
function how(back: () => void) {
  const k = (s: string) => `<kbd style="font:inherit;background:var(--paint);color:var(--ink);padding:0 7px">${s}</kbd>`;
  const el = screen(`<div class="board"><div class="top"><h1>How to play</h1><button class="btn alt sm" data-back>Back</button></div><div class="keys">
   <div><h3>With the ball</h3><ul><li>${k('Space')} or tap to snap</li><li>Drag back from anywhere and let go to throw a high ball</li><li>${k('1')}–${k('5')} or tap a receiver to fire it straight at them</li><li>${k('W A S D')} or arrows to move; drag on a touch screen</li><li>${k('Space')} or tap to spin out of a tackle. Also dives for a catch</li></ul></div>
   <div><h3>On defense</h3><ul><li>Pick a call, then you move the player in the ring</li><li>${k('W A S D')} to chase</li><li>${k('Space')} to dive in for a tackle, or to jump for a pass in the air</li><li>Being blocked? Tap ${k('Space')} fast to fight free</li><li>${k('Q')} to switch to the next nearest player</li></ul></div>
   <div><h3>Kicks</h3><ul><li>${k('Space')} once to set the aim, again to set the power. Stop short of the red</li><li>Bringing one back: get under the ring, catch it and run</li><li>${k('Space')} takes a touchback in your end zone, or calls a fair catch on a punt</li><li>Mud slows everyone. Late on, run where the grass is</li></ul></div></div><button class="btn" data-back>Got it</button></div>`);
  on(el, '[data-back]', back);
}
function settings(back: () => void) {
  const el = screen(`<div class="board" style="width:min(700px,100%)"><div class="top"><h1>Settings</h1></div><div class="opts">
   <div class="opt"><span>Opponents</span>${seg('hard', cfg.hard, [[0.15, 'Gentle'], [0.5, 'Fair'], [0.9, 'Mean']])}</div>
   <div class="opt"><span>Quarter length</span>${seg('quarter', cfg.quarter, [[60, '1 min'], [120, '2 min'], [180, '3 min']])}</div>
   <div class="opt"><span>Throwing</span>${seg('aim', cfg.aim, [['pull', 'Pull back'], ['point', 'Point at the spot']])}</div>
   <div class="opt"><span>Sound</span>${seg('snd', sfx.on ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div>
   <div class="opt"><span>Hints</span>${seg('tips', cfg.tips ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div></div><button class="btn" data-back>Done</button></div>`);
  segs(el, (n, v) => { if (n === 'hard') cfg.hard = +v; if (n === 'quarter') cfg.quarter = +v; if (n === 'aim') cfg.aim = v as 'pull'; if (n === 'tips') cfg.tips = v === '1'; if (n === 'snd') sfx.set(v === '1'); saveCfg(); if (playing) m.o.hard = cfg.hard; }); on(el, '[data-back]', back);
}

// ------------------------------------------------------------------ the clubhouse
let tab = 'next', news = '';
const SKY: Record<Sky, string> = { clear: 'Clear evening', rain: 'Rain', snow: 'Snow', fog: 'Fog' };
function house() {
  if (playing) demo(); playing = false; paused = false; sfx.menu = true;
  const s = save!, c = club(s.club), t = S.standings(s), r = s.table[s.club], pl = t.findIndex((x) => x.c.id === s.club) + 1;
  const el = screen(`<div class="board"><div class="top"><div><h1>${c.town} ${c.name}</h1><p>Year ${s.year}. ${r.w} won, ${r.l} lost, ${ord(pl)} in the league.${s.cups ? ` Kettles won: ${s.cups}.` : ''}</p></div><div class="row"><span class="purse" aria-label="Club money">$${s.money}</span><button class="btn alt sm" data-title>Menu</button></div></div>
   <div class="tabs" role="tablist">${[['next', 'This Sunday'], ['squad', 'Squad'], ['market', 'Free agents'], ['town', 'Improvements'], ['table', 'League table']].map(([i, n]) => `<button role="tab" aria-selected="${tab === i}" data-t="${i}" class="${tab === i ? 'on' : ''}">${n}</button>`).join('')}</div><div class="body"></div></div>`);
  on(el, '[data-title]', title); on(el, '[data-t]', (b) => { tab = b.dataset.t!; news = ''; house(); });
  const b = $('.body', el); ({ next: tNext, squad: tSquad, market: tMarket, town: tTown, table: tTable } as Record<string, (b: HTMLElement) => void>)[tab](b);
}
const ord = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function tNext(b: HTMLElement) {
  const s = save!; if (s.stage === 'over') return tOver(b);
  const g = S.fixture(s), name = s.stage === 'season' ? `Week ${s.week + 1} of ${S.WEEKS}` : s.stage === 'semi' ? 'Semi-final' : 'The Kettle final', sky = S.skyFor(s);
  const L = s.letter === null ? null : S.LETTERS[s.letter];
  const box = (id: string, f: boolean) => { const c = club(id), q = s.squads[id]; return `<div>${hel(c.home, 5, f)}<h3>${c.name}</h3><span>Offense ${offence(q)}, defense ${defence(q)}</span></div>`; };
  b.innerHTML = `<div class="cols"><div>${g ? `<div class="card next"><h2>${name}</h2><div class="vs">${box(g[0], false)}<b>v</b>${box(g[1], true)}</div><p>${SKY[sky]}, at ${club(g[0]).town}.${s.boost ? ' Your squad is feeling sharp.' : ''}</p><div class="row" style="margin-top:12px"><button class="btn" data-play>Play the game</button><button class="btn alt" data-sim>Just the score</button></div></div>` : `<div class="card next"><h2>${name}</h2><p style="padding:14px 0">Your season is done. The other towns play on for the Kettle.</p><button class="btn" data-sim>See who wins</button></div>`}</div>
   <div>${L ? `<div class="card letter"><h3>${L.from}</h3><p>${L.text}</p><div class="ans"><button data-y>${L.a[0]}<small>${L.a[1]}</small></button><button data-n>${L.b[0]}<small>${L.b[1]}</small></button></div></div>` : ''}${news ? `<p class="log" style="color:var(--lamp)">${esc(news)}</p>` : ''}${!L && !s.log.length && !news ? `<h2 style="font-size:32px">Your best players</h2><table style="margin-top:8px">${[...s.squads[s.club]].sort((x, y) => ovr(y) - ovr(x)).slice(0, 5).map((p) => `<tr><td>${p.first} ${p.last}</td><td>${POS_NAME[p.pos]}</td><td class="n"><span class="ov">${ovr(p)}</span></td></tr>`).join('')}</table>` : ''}${s.log.length ? `<div class="log"><h2 style="font-size:28px">Last Sunday</h2>${s.log.map((x) => `<span>${x}</span>`).join('')}</div>` : ''}</div></div>`;
  on(b, '[data-y]', () => { news = S.answer(s, true); house(); }); on(b, '[data-n]', () => { news = S.answer(s, false); house(); });
  on(b, '[data-sim]', () => { news = ''; if (g) { const r = S.paper(s, g), pay = S.finishWeek(s, r); news = `Gate money: $${pay}.`; } else S.finishWeek(s, null); house(); });
  on(b, '[data-play]', () => { if (!g) return; const home = g[0] === s.club, them = home ? g[1] : g[0], mine = s.squads[s.club].map((p) => s.boost ? { ...p, spd: Math.min(99, p.spd + 3), pow: Math.min(99, p.pow + 3), skl: Math.min(99, p.skl + 3) } : p);
    begin(s.club, them, mine, s.squads[them], sky, home, (a, t) => { if (s.boost) mine.forEach((p, i) => { const o = s.squads[s.club][i]; o.yds = p.yds; o.tds = p.tds; o.tkl = p.tkl; o.int = p.int; }); const pay = S.finishWeek(s, home ? [a, t] : [t, a]); news = `Gate money: $${pay}.`; tab = 'next'; house(); }); });
}
function tOver(b: HTMLElement) {
  const s = save!, c = club(s.champ!), won = s.champ === s.club;
  b.innerHTML = `<div class="cols over"><div class="card next"><h2>${won ? 'The Kettle is yours' : 'The year is over'}</h2><div style="padding:16px 0">${hel(c.home, 7)}</div><p>${won ? 'They carried you home the long way round.' : `The ${c.name} of ${c.town} lifted the Kettle.`}</p><button class="btn" data-year style="margin-top:12px">Start year ${s.year + 1}</button></div><div><h2 style="font-size:32px">${s.picks ? `New faces: pick ${s.picks}` : 'Your picks are in'}</h2>${s.picks ? '<p style="color:var(--dim);margin:6px 0 10px">Each takes the place of your weakest player in that position.</p>' : ''}<div class="wrap">${rows(s.picks ? s.rookies : [], 'pick', () => 'Pick')}</div>${news ? `<p style="color:var(--lamp);margin-top:10px">${esc(news)}</p>` : ''}</div></div>`;
  on(b, '[data-year]', () => { const gone = S.newYear(s); news = gone.length ? `Hung up their boots: ${gone.join(', ')}.` : 'Everyone is back for another year.'; house(); });
  on(b, '[data-pick]', (e) => { const p = s.rookies[+e.dataset.pick!]; s.picks--; s.rookies = s.rookies.filter((x) => x !== p); const out = S.replace(s, p); news = `${p.last} joins, ${out.last} leaves.`; house(); });
}
const rows = (a: Player[], act: string, label: (p: Player) => string, can: (p: Player) => boolean = () => true) => a.length ? `<table><tr><th>Player</th><th>Position</th><th class="n">Age</th><th class="n">Speed</th><th class="n">Power</th><th class="n">Skill</th><th class="n">Overall</th><th></th></tr>${a.map((p, i) => `<tr><td>${p.num} ${p.first} ${p.last}</td><td title="Skill: ${SKILL_NAME[p.pos]}">${POS_NAME[p.pos]}</td><td class="n">${p.age}</td><td class="n">${p.spd}</td><td class="n">${p.pow}</td><td class="n">${p.skl}</td><td class="n"><span class="ov">${ovr(p)}</span></td><td class="n"><button class="btn alt sm" data-${act}="${i}" ${can(p) ? '' : 'disabled'}>${label(p)}</button></td></tr>`).join('')}</table>` : '';
function tSquad(b: HTMLElement) {
  const s = save!, q = s.squads[s.club]; b.innerHTML = `<p style="margin-bottom:12px">Training costs $${S.TRAIN} and adds ${2 + s.up.gym} to speed, power or skill, whichever takes.${news ? ` <span style="color:var(--lamp)">${esc(news)}</span>` : ''}</p><div class="wrap">${rows(q, 'tr', () => 'Train', () => s.money >= S.TRAIN)}</div>`;
  on(b, '[data-tr]', (e) => { const p = q[+e.dataset.tr!], r = S.train(s, p); if (r) { sfx.coin(); news = `${p.last}: ${{ spd: 'speed', pow: 'power', skl: 'skill' }[r.k]} up ${r.n}.`; } const y = $('.shade').scrollTop; house(); $('.shade').scrollTop = y; });
}
function tMarket(b: HTMLElement) {
  const s = save!; b.innerHTML = `<p style="margin-bottom:12px">New names every week. A signing takes the place of your weakest player in that position.${news ? ` <span style="color:var(--lamp)">${esc(news)}</span>` : ''}</p><div class="wrap">${rows(s.market, 'sg', (p) => `Sign $${S.price(p)}`, (p) => s.money >= S.price(p)) || '<p>Nobody is looking for a club this week.</p>'}</div>`;
  on(b, '[data-sg]', (e) => { const p = s.market[+e.dataset.sg!], out = S.sign(s, p); if (out) { sfx.coin(); news = `${p.last} (${ovr(p)}) in for ${out.last} (${ovr(out)}).`; } house(); });
}
function tTown(b: HTMLElement) {
  const s = save!; b.innerHTML = `<div class="ups">${S.UPS.map((u) => { const l = s.up[u.id], c = S.upCost(l); return `<div class="card up"><h3>${u.name}</h3><p>${u.note}</p><div class="pips" aria-label="Level ${l} of ${S.MAX_UP}">${Array.from({ length: S.MAX_UP }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div>${l >= S.MAX_UP ? '<p>As good as it gets.</p>' : `<button class="btn sm" data-u="${u.id}" ${s.money < c ? 'disabled' : ''}>Build for $${c}</button>`}</div>`; }).join('')}</div>`;
  on(b, '[data-u]', (e) => { if (S.build(s, e.dataset.u as S.UpId)) sfx.coin(); house(); });
}
function tTable(b: HTMLElement) { const s = save!; b.innerHTML = `<p style="margin-bottom:10px">The top four play for the Kettle.</p><div class="wrap"><table><tr><th></th><th>Team</th><th class="n">Won</th><th class="n">Lost</th><th class="n">For</th><th class="n">Against</th></tr>${S.standings(s).map((r, i) => `<tr class="${r.c.id === s.club ? 'me' : ''} ${i === 4 ? 'cut' : ''}"><td class="n">${i + 1}</td><td><i class="chip" style="background:${r.c.main}"></i>${r.c.town} ${r.c.name}</td><td class="n">${r.w}</td><td class="n">${r.l}</td><td class="n">${r.pf}</td><td class="n">${r.pa}</td></tr>`).join('')}</table></div>`; }

// ------------------------------------------------------------------ a game
/** the player is always side 0 and always attacks to the right */
function begin(you: string, them: string, mine: Player[], theirs: Player[], sky: Sky, home: boolean, end: (a: number, b: number) => void) {
  const drain = home && save && save.club === you ? 1 - save.up.drain * 0.17 : 1;
  m = new Match({ club: club(you), squad: mine, kitAway: !home }, { club: club(them), squad: theirs, kitAway: home }, { quarter: cfg.quarter, sky, user: 0, hard: cfg.hard, drain, mustWin: true });
  view.load(m, sky, home ? 0 : 1); playing = true; paused = false; onEnd = end; sfx.menu = false; ptr = null; slow = 1; panel = '';
  ui.innerHTML = `<div class="hud"><div class="sb"></div><div class="dn"></div></div><div class="corner"><button data-to title="Timeout (T)">Timeout</button><button data-pause aria-label="Pause">II</button></div><div class="call" aria-live="polite"></div><div class="low"></div><div class="gas" hidden>Legs<i><b></b></i></div>${touch ? '<div class="pads" hidden><button data-act>Tackle</button><button data-swap>Switch</button></div>' : ''}`;
  on(ui, '[data-pause]', pause); on(ui, '[data-to]', () => { if (m.timeout(0)) sfx.whistle(); });
  const pa = ui.querySelector<HTMLElement>('[data-act]'), ps = ui.querySelector<HTMLElement>('[data-swap]'); pa?.addEventListener('pointerdown', (e) => { e.stopPropagation(); act = true; }); ps?.addEventListener('pointerdown', (e) => { e.stopPropagation(); swap = true; });
  hudKey = ''; hud(); say(m.kick.by === 0 ? 'You kick off' : 'You receive', `${club(you).name} at ${home ? 'home to' : 'the'} ${home ? 'the ' : ''}${club(them).name}`);
}
let pauseBox: HTMLElement | null = null;
function pause() {
  if (!playing || paused || m.phase === 'final') return; paused = true; sfx.hush(0.01);
  const d = (pauseBox = document.createElement('div')); d.className = 'shade'; ui.append(d);
  const main = () => { d.innerHTML = `<div class="board" style="width:min(440px,100%)"><h1 style="font-size:66px">Paused</h1><div class="opts"><button class="btn" data-r>Keep playing</button><button class="btn alt" data-h>How to play</button><button class="btn alt" data-s>Sound: ${sfx.on ? 'on' : 'off'}</button><button class="btn alt" data-q>Leave the game</button></div><p class="w"></p></div>`; on(d, '[data-r]', resume); on(d, '[data-s]', () => { sfx.set(!sfx.on); main(); }); on(d, '[data-h]', () => { const keep = [...ui.childNodes]; how(() => { ui.replaceChildren(...keep); panel = 'x'; low(); }); }); let sure = false; on(d, '[data-q]', (b) => { if (!sure) { sure = true; b.textContent = 'Leave and lose this game?'; return; } paused = false; playing = false; pauseBox = null; demo(); if (onEnd && save && m) tab = 'next'; title(); }); };
  main();
}
function resume() { paused = false; pauseBox?.remove(); pauseBox = null; sfx.hush(0.05); }

const clockText = (t: number) => { const s = Math.ceil(t); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
let hudKey = '';
function hud() {
  if (!playing) return; const sb = ui.querySelector('.sb'); if (!sb) return;
  const down = m.unit === 'scrimmage' && ['huddle', 'set', 'live'].includes(m.phase) ? (m.goingForTwo ? 'Two-point try' : `${m.downText()} at ${m.spotName()}`) : m.unit === 'kickoff' ? 'Kickoff' : m.unit === 'punt' ? 'Punt' : m.unit === 'fg' ? `Field goal, ${Math.round(m.kickYards())} yards` : m.unit === 'xp' ? 'Extra point' : '';
  const key = `${m.score}|${clockText(m.clock)}|${m.q}|${m.poss}|${m.timeouts}|${down}|${m.running}`; if (key === hudKey) return; hudKey = key;
  const T = (s: Side) => { const c = m.teams[s].club; return `<div class="${m.poss === s ? 'has' : ''}"><i style="background:${c.main}"></i>${c.abbr}<span class="to">${[0, 1, 2].map((i) => `<b class="${i < m.timeouts[s] ? '' : 'off'}"></b>`).join('')}</span></div>`; };
  sb.innerHTML = `${T(0)}<div class="num">${m.score[0]}</div><div class="mid"><span>${m.q > 4 ? 'OT' : `Q${m.q}`}</span><span>${clockText(m.clock)}</span></div><div class="num">${m.score[1]}</div>${T(1)}`; $('.dn', ui).textContent = down;
  const to = $<HTMLButtonElement>('[data-to]', ui); to.disabled = !(m.running && m.timeouts[0] > 0 && (m.phase === 'huddle' || m.phase === 'set'));
}
function say(t: string, sub = '', gold = false, hold = 1.7) { const e = ui.querySelector<HTMLElement>('.call'); if (!e) return; e.innerHTML = `${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}`; e.className = `call${gold ? ' gold' : ''}`; void e.offsetWidth; e.classList.add('in'); callT = hold; }

// ---- cards
const RT = ['#d23d2e', '#1f7fb8', '#b57a00', '#3d8a34', '#8a3fb0'];
function playSvg(p: Play) {
  const X = (y: number) => 30 + y * 2.5, Y = (y: number) => 33 + y * 1.45, F = FORMS[p.form]; let s = `<path d="M${X(0)} 2V64" stroke="#1c2748" stroke-width="1" stroke-dasharray="2 2"/>`;
  const o = (x: number, y: number, c = '#1c2748') => `<rect x="${X(x) - 1.8}" y="${Y(y) - 1.8}" width="3.6" height="3.6" fill="${c}"/>`; for (let i = -2; i <= 2; i++) s += o(-0.9, i * 1.9);
  s += o(-5, 0); const at = [...F.wide.map(([b, a]) => [-b, a]), [-F.back[0], F.back[1]]];
  at.forEach(([x, y], i) => { const R = ROUTES[p.routes[i]], sd = i === 4 ? (Math.abs(y) < 1 ? 1 : y <= 0 ? -1 : 1) : y < 0 ? -1 : 1; let d = `M${X(x)} ${Y(y)}`; const pts = R.pts.map(([fx, oy]) => [X(Math.min(x + fx, 27)), Math.max(3, Math.min(63, Y(y + sd * oy)))]); for (const q of pts) d += `L${q[0]} ${q[1]}`; if (pts.length) { const e = pts[pts.length - 1]; s += `<path d="${d}" fill="none" stroke="${RT[i]}" stroke-width="1.6"/><rect x="${e[0] - 1.6}" y="${e[1] - 1.6}" width="3.2" height="3.2" fill="${RT[i]}"/>`; } s += o(x, y, pts.length ? RT[i] : undefined); });
  if (p.kind === 'run') { const g = Math.max(-19, Math.min(19, p.gap!)), a = `M${X(-F.back[0])} ${Y(F.back[1])}L${X(0.5)} ${Y(g)}H${X(20)}`; s += `<path d="${a}" fill="none" stroke="#d23d2e" stroke-width="2.6"/><path d="M${X(24)} ${Y(g)}l-7 -4v8z" fill="#d23d2e"/>`; }
  return `<svg viewBox="0 0 100 66" aria-hidden="true">${s}</svg>`;
}
function callSvg(c: Call) {
  // drawn as the defence sees it: the ball is on the right, coming left
  const X = (d: number) => 78 - d * 2.9, Y = (y: number) => 3 + (y / 53.3) * 60; let s = `<path d="M${X(0)} 2V64" stroke="#1c2748" stroke-dasharray="2 2"/>`; for (let i = -2; i <= 2; i++) s += `<rect x="${X(-1.4) - 1.5}" y="${33 + i * 3.6 - 1.5}" width="3" height="3" fill="none" stroke="#1c2748" stroke-width=".9"/>`;
  c.jobs.forEach((j, i) => { let x = X(1.2), y = 33 + (i - 1.5) * 4.6; if (i > 3 && i < 7) { x = X(5); y = 33 + (i - 5) * 11; } if (i === 7 || i === 8) { x = X(c.press ? 3 : 6); y = i === 7 ? 9 : 57; } if (i > 8) { x = X(i === 9 ? 11 : 16); y = i === 9 ? 22 : 38; } if (j.t === 'zone') { x = X(Math.min(j.dx, 21)); y = Y(j.y); s += `<ellipse cx="${x}" cy="${y}" rx="${j.dx > 13 ? 11 : 8}" ry="${j.dx > 13 ? 10 : 6}" fill="#1f7fb8" opacity=".22"/>`; } if (j.t === 'rush') s += `<path d="M${x} ${y}H${X(-4)}" stroke="#d23d2e" stroke-width="1.6"/>`; const col = j.t === 'rush' ? '#d23d2e' : j.t === 'man' ? '#1c2748' : j.t === 'spy' ? '#b57a00' : '#1f7fb8'; s += `<path d="M${x - 2} ${y - 2}l4 4m0 -4l-4 4" stroke="${col}" stroke-width="1.6"/>`; });
  return `<svg viewBox="0 0 100 66" aria-hidden="true">${s}</svg>`;
}
let panel = '';
/** whatever belongs at the bottom of the screen right now */
function low() {
  const box = ui.querySelector<HTMLElement>('.low'); if (!box || !playing) return;
  const off = m.userOff, kp = m.phase === 'kick' && m.kick.by === 0, want = m.phase === 'huddle' && !m.ready ? `h${off}${m.down}${m.offer.map((p) => p.id)}` : kp ? 'kick' : m.phase === 'pat' && off ? 'pat' : m.phase === 'half' ? 'half' : `t${tipText()}`;
  if (want === panel) { if (kp) meter(box); return; } panel = want;
  if (want[0] === 'h' && want !== 'half') {
    const range = Math.round(m.kickYards()) <= Math.round(m.fgRange(0)) + 2;
    if (off) {
      box.innerHTML = `<div class="huddle"><header><h2>${m.goingForTwo ? 'Two points: pick a play' : 'Pick a play'}</h2>${m.goingForTwo ? '' : `${range ? '<button class="btn alt sm" data-fg>Field goal</button>' : ''}<button class="btn alt sm" data-punt>Punt</button>`}<button class="btn alt sm" data-mix>New cards</button></header><div class="plays">${m.offer.map((p, i) => `<button class="card" data-p="${i}"><h3>${p.name}</h3>${playSvg(p)}<span><b>${p.kind === 'run' ? 'Run' : ['Short pass', 'Pass', 'Deep pass'][p.deep]}</b><em>${touch ? '' : i + 1}</em></span></button>`).join('')}</div></div>`;
      on(box, '[data-p]', (b) => { sfx.card(); m.choose(m.offer[+b.dataset.p!]); }); box.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.addEventListener('pointerenter', () => m.preview(m.offer[+b.dataset.p!])));
      on(box, '[data-mix]', () => { sfx.card(); m.makeOffer(); }); on(box, '[data-punt]', () => m.specials('punt')); on(box, '[data-fg]', () => m.specials('fg'));
    } else {
      box.innerHTML = `<div class="huddle"><header><h2>Your defense</h2><button class="btn alt sm" data-skip>Skip this drive</button></header><div class="plays">${CALLS.map((c, i) => `<button class="card" data-d="${i}"><h3>${c.name}</h3>${callSvg(c)}<span>${c.note}</span></button>`).join('')}</div></div>`;
      on(box, '[data-d]', (b) => { sfx.card(); m.chooseCall(CALLS[+b.dataset.d!]); }); on(box, '[data-skip]', () => m.skipDrive());
    }
  } else if (want === 'kick') { const k = m.kick, n = { kickoff: 'Kickoff', punt: 'Punt', fg: `${Math.round(m.kickYards())} yards`, xp: 'Extra point', scrimmage: '' }[k.type]; box.innerHTML = `<div class="meter hit"><h2><span>${n}</span><span>${k.wind ? `Wind ${Math.abs(k.wind)} ${k.wind < 0 ? 'up' : 'down'}` : 'No wind'}</span></h2><div class="bar aim">${k.type === 'fg' || k.type === 'xp' ? '<b class="need"></b>' : ''}<b class="a"></b></div><div class="bar pow"><i></i>${k.type === 'fg' || k.type === 'xp' ? '<b class="need"></b>' : ''}</div></div><div class="tip">${touch ? 'Tap' : '<kbd>Space</kbd>'} to set the aim, then the power. Stop short of the red</div>`; $('.meter', box).addEventListener('pointerdown', () => (act = true)); meter(box); } else if (want === 'pat') {
    box.innerHTML = '<div class="huddle"><header><h2>After the touchdown</h2><button class="btn" data-one>Kick for 1</button><button class="btn alt" data-two>Go for 2</button></header></div>'; on(box, '[data-one]', () => m.pat(false)); on(box, '[data-two]', () => m.pat(true));
  } else if (want === 'half') { box.innerHTML = `<div class="huddle"><header><h2>Halftime. ${m.score[0] > m.score[1] ? 'Keep them honest' : m.score[0] < m.score[1] ? 'Plenty of time left' : 'All square'}</h2><button class="btn" data-2>Second half</button></header></div>`; on(box, '[data-2]', () => { sfx.whistle(); m.second(); }); } else { const t = tipText(); box.innerHTML = t && cfg.tips ? `<div class="tip">${t}</div>` : ''; if (m.phase === 'set' && off && m.unit === 'scrimmage') { box.insertAdjacentHTML('beforeend', '<div style="position:absolute;right:14px;bottom:14px;display:flex;gap:8px"><button class="btn alt sm" data-aud>Change play</button><button class="btn" data-snap>Snap</button></div>'); on(box, '[data-aud]', () => m.audible()); on(box, '[data-snap]', () => (act = true)); } }
}
function meter(box: HTMLElement) {
  const k = m.kick, a = box.querySelector<HTMLElement>('.a'), p = box.querySelector<HTMLElement>('.pow i'), aim = box.querySelector<HTMLElement>('.aim'), pw = box.querySelector<HTMLElement>('.pow'); if (!a || !p || !aim || !pw) return;
  a.style.left = `${50 + (k.step ? k.aim : m.kickAim()) * 50}%`; p.style.width = `${(k.step === 1 ? m.kickPow() : k.step ? k.pow : 0) * 100}%`; aim.classList.toggle('off', k.step > 0); pw.classList.toggle('off', k.step === 0);
  const [n1, n2] = box.querySelectorAll<HTMLElement>('.need'); if (n1 && n2) { const need = Math.min(0.93, (m.kickYards() - 6) / (m.fgRange(0) - 4)), dist = 120 - m.ball.x, T = 0.55 + (12 + need * (m.fgRange(0) - 4)) / 30, ang = Math.atan2(W / 2 - m.ball.y - k.wind * T * 0.12, dist) / 0.21; n1.style.left = `${50 + Math.max(-1, Math.min(1, ang)) * 50}%`; n2.style.left = `${Math.max(4, need * 100)}%`; }
}
function tipText(): string {
  const k = (s: string) => `<kbd>${s}</kbd>`, u = m.userOff, act1 = touch ? 'Tap' : k('Space');
  if (m.phase === 'set' && u) return m.isRun ? `${act1} to snap, then find the gap` : `${act1} to snap. ${cfg.aim === 'pull' ? 'Pull back and let go to throw' : 'Hold on the spot and let go to throw'}${touch ? ', or tap a receiver' : `, or press ${k('1')}–${k('5')}`}`;
  if (m.phase === 'set') return `Move your player into place. The ball is about to be snapped`;
  if (m.phase === 'kick') return m.kick.by === 0 ? '' : m.unit === 'kickoff' || m.unit === 'punt' ? 'You are bringing this one back. Get under the ring' : 'They are lining up a kick';
  if (m.phase !== 'live') return '';
  if (m.unit === 'fg' || m.unit === 'xp') return '';
  if (m.carrier?.side === 0) { if (m.canThrow && !m.isRun) return ''; const ez = m.carrier.x < 10 && !m.scrimmage; return ez ? `${act1} to take the touchback, or run it out` : `${touch ? 'Drag' : k('W')} ${touch ? '' : k('S')} to steer, ${act1} to spin`; }
  if (m.ball.mode === 'loose') return 'Loose ball! Get on it';
  if (m.ball.mode === 'air' && !m.ball.kick) return u ? `${act1} to dive for it` : `${act1} to jump for it`;
  if (m.ball.kick && m.ball.mode === 'air' && m.kick.by === 1) return m.unit === 'punt' ? `Get under it. ${act1} for a fair catch` : 'Get under the ring';
  if (!u) return m.me?.eng ? `Blocked! ${act1} fast to fight free` : `${act1} to tackle, ${touch ? 'Switch' : k('Q')} to change player`;
  return '';
}

// ------------------------------------------------------------------ hands
const keys = new Set<string>(); let act = false, swap = false;
let ptr: { id: number; x0: number; y0: number; x: number; y: number; t: number; mode: 'aim' | 'steer' } | null = null;
const MOVE: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => {
  sfx.unlock(); if (!playing) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (paused) resume(); else pause(); return; }
  if (paused) return; if (MOVE[e.code] || e.code === 'Space' || e.code === 'Tab') e.preventDefault(); if (e.repeat) return; keys.add(e.code);
  if (m.phase === 'final') return;
  if (e.code === 'Space') { (document.activeElement as HTMLElement | null)?.blur?.(); act = true; if (m.phase === 'half') m.second(); }
  if (e.code === 'KeyQ' || e.code === 'Tab') swap = true;
  if (e.code === 'KeyT' && m.timeout(0)) sfx.whistle();
  if (e.code === 'KeyC') m.audible();
  const n = /^(Digit|Numpad)([1-6])$/.exec(e.code)?.[2]; if (n) { const i = +n - 1; if (m.phase === 'huddle' && !m.ready) { if (m.userOff) { if (m.offer[i]) { sfx.card(); m.choose(m.offer[i]); } } else { sfx.card(); m.chooseCall(CALLS[i]); } } else m.throwAt(i); }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); ptr = null; if (m) m.aiming = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('pointerdown', () => sfx.unlock(), true);
const nearRec = (x: number, y: number) => { let best = -1, bd = 34; for (const b of m.bodies) if (b.elig >= 0 && b.side === m.poss && b.route.length) for (const z of [0, 2.4, 4]) { const p = view.toScreen(b.x, b.y, z), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = b.elig; } } return best; };
view.el.addEventListener('pointerdown', (e) => { if (!playing || paused || ptr) return; view.el.setPointerCapture(e.pointerId); ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), mode: m.canThrow && !m.isRun && m.userOff ? 'aim' : 'steer' }; });
view.el.addEventListener('pointermove', (e) => { if (ptr?.id === e.pointerId) { ptr.x = e.clientX; ptr.y = e.clientY; } });
const up = (e: PointerEvent) => {
  if (ptr?.id !== e.pointerId) return; const p = ptr; ptr = null; const far = Math.hypot(p.x - p.x0, p.y - p.y0), a = m.aiming; m.aiming = null; if (e.type === 'pointercancel' || !playing || paused) return;
  if (p.mode === 'aim' && m.canThrow) { if (far < 12 && performance.now() - p.t < 350) { const i = nearRec(p.x0, p.y0); if (i >= 0) m.throwAt(i); } else if (a) m.throwTo(a.x, a.y, false, 0.6); return; }
  if (far < 14 && performance.now() - p.t < 320) { if (m.phase === 'live' && m.poss !== 0) { const w = view.toWorld(p.x, p.y), b = m.bodies.filter((q) => q.side === 0 && q.st === 'up').sort((q, r) => Math.hypot(q.x - w.x, q.y - w.y) - Math.hypot(r.x - w.x, r.y - w.y))[0]; if (b && b !== m.me && Math.hypot(b.x - w.x, b.y - w.y) < 2.2) { m.swapTo(b); return; } } act = true; }
};
view.el.addEventListener('pointerup', up); view.el.addEventListener('pointercancel', up);
function hands(): Ctl {
  let mx = 0, my = 0; for (const k of keys) { const v = MOVE[k]; if (v) { mx += v[0]; my += v[1]; } }
  if (ptr) {
    const dx = ptr.x - ptr.x0, dy = ptr.y - ptr.y0, d = Math.hypot(dx, dy);
    if (ptr.mode === 'aim' && m.canThrow && m.carrier) { const q = m.carrier; if (d > 12 || (cfg.aim === 'point' && performance.now() - ptr.t > 180)) { if (cfg.aim === 'pull') { const k = 2.5 / (9 * view.css); m.aiming = { x: q.x - dx * k, y: Math.max(-2, Math.min(W + 2, q.y - dy * k * 1.7)) }; } else m.aiming = view.toWorld(ptr.x, ptr.y); } else m.aiming = null; } else if (ptr.mode === 'steer' && d > 12) { const k = Math.min(1, d / 46); mx += (dx / d) * k; my += (dy / d) * k; }
  }
  const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } let a = act; act = false; const s = swap; swap = false; if (a && m.shed()) a = false; return { mx, my, act: a, swap: s };
}

// ------------------------------------------------------------------ what just happened
function heard(e: Ev) {
  const mine = e.side === 0, sh = (n: number) => { if (!calm) view.shake = Math.max(view.shake, n); };
  if (e.t === 'mud') { view.ground.churn(e.x!, e.y!, e.n!); if (e.n! > 0.05) view.splash(e.x!, e.y!, 10); return; }
  if (e.t === 'broke') { view.splash(e.x!, e.y!, 8); sh(3); } if (e.t === 'spin' || e.t === 'slip') view.splash(e.x!, e.y!, 6);
  if (!playing) { if (e.t === 'td') view.roar = 2; return; }
  switch (e.t) {
    case 'snap': sfx.snap(); break; case 'handoff': sfx.card(); break; case 'throw': sfx.throw(); break; case 'dive': case 'spin': case 'jump': sfx.juke(); break;
    case 'nogas': say('Out of puff', '', false, 0.6); break; case 'slip': sfx.bad(); say('Slipped!', '', false, 0.8); break; case 'swap': sfx.tick(); break; case 'tick': sfx.tick(); break; case 'boot': sfx.boot(); sfx.cheer(0.35); break;
    case 'catch': sfx.catch(); sfx.cheer(mine ? 0.7 : 0.25); if (mine) view.roar = 0.6; break; case 'hit': sfx.hit(true); sh(5); slow = 0.25; slowT = 0.09; break; case 'broke': sfx.hit(); sfx.cheer(mine ? 0.7 : 0.3, 0.6); break;
    case 'shed': sfx.hit(); break; case 'grunt': sfx.tone(120, 90, 0.05, 'square', 0.1); break; case 'fair': say('Fair catch', '', false, 0.8); break;
    case 'fumble': say('Fumble!', '', true, 1.2); sfx.cheer(1); sh(6); break; case 'recover': say(mine ? 'Your ball' : 'Their ball', e.who?.last, mine); break; case 'turnover': say(mine ? 'Your ball!' : 'Turnover', e.who?.last, mine); if (mine) view.roar = 1; break;
    case 'int': say(mine ? 'Picked off!' : 'Intercepted', e.who?.last, mine); if (mine) { sfx.fanfare(); view.roar = 1.4; } else sfx.bad(); sfx.cheer(mine ? 1 : 0.3); break;
    case 'swat': sfx.hit(); break; case 'sack': say('Sack!', `${e.who?.first} ${e.who?.last}`, mine); sfx.cheer(mine ? 1 : 0.3); if (mine) view.roar = 1; break;
    case 'big': if (mine) view.roar = 1; break; case 'first': if (mine) { say('First down', '', false, 1); sfx.coin(); } break; case 'downs': say(mine ? 'Stopped them!' : 'Turned over on downs', '', mine); break;
    case 'td': say('Touchdown!', e.who ? `${e.who.first} ${e.who.last}` : m.teams[e.side!].club.name, mine, 2.4); sfx.cheer(mine ? 1 : 0.4, 2.6); if (mine) { sfx.fanfare(); view.roar = 2.4; if (!calm) view.confetti([m.teams[0].club.main, m.teams[0].club.alt, '#f4f1e4']); } else sfx.bad(); break;
    case 'safety': say('Safety!', 'Two points', mine); sfx.horn(); break; case 'good': say("It's good!", '', mine); sfx.cheer(mine ? 1 : 0.3); if (mine) { sfx.coin(); view.roar = 1; } break; case 'nogood': say('No good', '', !mine); sfx.bad(); break;
    case 'two': say('Two points!', '', mine); if (mine) sfx.fanfare(); break; case 'whistle': sfx.whistle(); if (!callT || !/down!|good/i.test(e.text!)) { if (callT <= 0.9) say(e.text!, '', false, 1.3); } break;
    case 'quarter': sfx.horn(); say(`Quarter ${e.n}`); break; case 'half': sfx.horn(); say('Halftime', `${m.score[0]} to ${m.score[1]}`, false, 9); break; case 'ot': sfx.horn(); say('Overtime', 'Next score wins', true, 2.4); break; case 'timeout': say('Timeout', m.teams[e.side!].club.name, false, 1); break; case 'final': fin(); break;
  }
}
function fin() {
  sfx.horn(); const [a, b] = m.score, won = a > b, end = onEnd, A = m.stats; if (won) { sfx.fanfare(); sfx.cheer(1, 4); view.roar = 4; }
  playing = false; const r = (n: string, x: number | string, y: number | string) => `<tr><td>${x}</td><td>${n}</td><td>${y}</td></tr>`;
  setTimeout(() => { const el = screen(`<div class="board fin" style="width:min(760px,100%)"><h1>${won ? 'You won it' : a === b ? 'A draw' : 'Beaten today'}</h1><div class="sc">${hel(m.teams[0].club.home, 5)}<span>${a}</span><span>${b}</span>${hel(m.teams[1].club.home, 5, true)}</div><table>${r('Total yards', A[0].yds, A[1].yds)}${r('Passing', A[0].pass, A[1].pass)}${r('Running', A[0].rush, A[1].rush)}${r('First downs', A[0].first, A[1].first)}${r('Sacks', A[0].sacks, A[1].sacks)}${r('Turnovers', A[0].tos, A[1].tos)}</table><div class="row"><button class="btn" data-ok>Back to the clubhouse</button></div></div>`); if (!save || end === null) $('[data-ok]', el).textContent = 'Done'; on(el, '[data-ok]', () => { playing = true; end?.(a, b); }); }, 700);
}

// ------------------------------------------------------------------ the loop
let last = performance.now(), acc = 0, held = false, due = 0; const H = 1 / 60, idle: Ctl = { mx: 0, my: 0, act: false, swap: false };
function frame(now: number) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!held) tick(dt);
}
function tick(dt: number, draw = true) {
  if (paused) return; if (slowT > 0) { slowT -= dt; if (slowT <= 0) slow = 1; }
  acc += dt * slow; let n = 0;
  while (acc >= H && n++ < 8) { acc -= H; m.step(H, playing ? hands() : idle); for (const e of m.evs.splice(0)) heard(e); }
  if (n >= 8) acc = 0;
  if (!playing && m.phase === 'final' && ui.querySelector('.title, .shade') && !ui.querySelector('.fin')) demo();
  if (callT > 0) { callT -= dt; if (callT <= 0) { const c = ui.querySelector('.call'); if (c) c.innerHTML = ''; } }
  if (playing) { low(); hud(); const h = ui.querySelector<HTMLElement>('.huddle'); view.floor = h ? h.offsetHeight : 0; const gas = ui.querySelector<HTMLElement>('.gas'); if (gas) { const s = m.phase === 'live' && m.me === m.carrier && m.runner; gas.hidden = !s; if (s) $('b', gas).style.width = `${m.gas * 100}%`; } const pads = ui.querySelector<HTMLElement>('.pads'); if (pads) pads.hidden = !(m.phase === 'live' && !m.userOff); } else view.floor = 0;
  due += dt; if (draw) { view.frame(m, Math.min(0.2, due)); due = 0; } sfx.tickMusic(dt);
}
addEventListener('resize', () => view.resize());

title();
if (q0.get('quick')) { const [a, b] = q0.get('quick')!.split(','); begin(a, b, makeSquad(club(a).base), makeSquad(club(b).base), (q0.get('sky') as Sky) ?? 'clear', true, () => title()); }
void document.fonts.load('40px "Jersey 10"').finally(() => { $('#loading').className = 'done'; requestAnimationFrame((t) => { last = t; frame(t); }); });
if (/^(localhost|127\.)/.test(location.hostname)) Object.assign(window, { __muddy: { get m() { return m; }, view, tick, begin, hold: (v: boolean) => { held = v; }, get paused() { return paused; }, get save() { return save; }, press: () => { act = true; } } });
