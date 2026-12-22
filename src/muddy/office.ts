// Muddy Sunday: the club, between Sundays. One hub screen (the week, the table, fans and spirits, the buttons) and the
// rooms off it: roster, front office (buildings, free agents, trades, the draft room) and standings. Players are cards.
import { CLUBS, club, ovr, TRAITS, SKILL_NAME, POS_NAME, type Player, type Pos } from './data.ts';
import * as S from './season.ts';
import { stadiumOf } from './stadia.ts';
import { $, esc, on, seg, segs, ord, face, hel, crest, bar, icon, skyIcon, stars, posTag, pcard, mood as moodIcon } from './kit.ts';
import { DARES } from './dares.ts';
import { NAMES } from './weather.ts';

type Tab = 'home' | 'next' | 'squad' | 'draft' | 'agents' | 'trades' | 'grounds' | 'league';
export interface Hooks { root: HTMLElement; save: () => S.Save; play: () => void; menu: () => void; click: () => void; coin: () => void; bad: () => void; fanfare: () => void }
export let tab: Tab = 'home';
export const setTab = (t: Tab) => { tab = t; };
let news: { text: string; bad?: boolean } | null = null, pick: number | null = null, filter = 'all', offers: S.Offer[] = [], report: ReturnType<typeof S.winter> | null = null, timer = 0, sort = 'ovr';
export const say = (text: string, bad = false) => { news = { text, bad }; };
const OFF: Pos[] = ['QB', 'RB', 'WR', 'TE', 'OL'], mood = (n = 60) => (n >= 80 ? 'Buzzing' : n >= 62 ? 'Happy' : n >= 45 ? 'Fine' : n >= 30 ? 'Unhappy' : 'Furious');
const money = (n: number) => `$${n}`;
/** where the back arrow goes from each room */
const BACK: Record<Tab, Tab> = { home: 'home', next: 'home', squad: 'home', league: 'home', grounds: 'home', agents: 'grounds', trades: 'grounds', draft: 'grounds' };
const TITLE: Record<Tab, string> = { home: '', next: 'Next game', squad: 'Roster', league: 'Standings', grounds: 'Front office', agents: 'Free agents', trades: 'Trades', draft: 'Draft' };
const head = (left: string, title: string, right: string) => `<header class="ohead rbh">${left}<h1><span class="st"><i>★</i><b>★</b><u>★</u></span> ${title} <span class="st"><u>★</u><b>★</b><i>★</i></span></h1>${right}</header>`;

export function office(H: Hooks, keep = false) {
  clearTimeout(timer); const s = H.save(), c = club(s.club), old = keep ? H.root.querySelector('.main')?.scrollTop ?? 0 : 0;
  if (tab === 'draft' && s.stage === 'draft') BACK.draft = 'home'; else BACK.draft = 'grounds';
  const cash = `<span class="chip" title="Club money">${icon('coin', 1, '#c98f12', '#f4de3c')}${money(s.money)}</span>`;
  const title = tab === 'home' ? `${c.town}` : tab === 'next' ? (s.stage === 'semi' ? 'Semi-final' : s.stage === 'final' ? 'The final' : `Week ${s.week + 1}`) : tab === 'draft' && s.stage === 'draft' && s.at < s.picks.length ? `Draft round ${s.picks[s.at].round + 1}` : TITLE[tab];
  const left = tab === 'home' ? cash : `<button class="btn sm" data-back aria-label="Back">${icon('back', 1, '#f6f7ff')} Back</button>`, right = tab === 'home' ? `<span class="chip">Y${s.year}</span>` : cash;
  H.root.innerHTML = `<div class="office">${head(left, esc(title), right)}<div class="main"><div class="page ${tab}"></div></div>${news ? `<div class="toast ${news.bad ? 'bad' : ''}" role="status">${esc(news.text)}</div>` : ''}</div>`;
  news = null; const el = H.root.firstElementChild as HTMLElement, page = $('.page', el), again = (k = true) => office(H, k);
  el.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) H.click(); });
  on(el, '[data-back]', () => { tab = BACK[tab]; pick = null; filter = 'all'; again(false); });
  ({ home, next, squad, draft: draftPage, agents, trades, grounds: groundsPage, league })[tab](page, s, H, again);
  on(el, '[data-t]', (b) => { tab = b.dataset.t as Tab; pick = null; filter = 'all'; again(false); }); on(el, '[data-menu]', H.menu);
  $('.main', el).scrollTop = old;
}
type Page = (b: HTMLElement, s: S.Save, H: Hooks, again: (k?: boolean) => void) => void;
const kitOf = (s: S.Save) => club(s.club).home;

// ------------------------------------------------------------------ the hub
export const dareList = (ids: number[], state?: (i: number) => [number, boolean]) => `<ul class="dares">${ids.map((i) => { const d = DARES[i], q = state?.(i); return `<li class="${q?.[1] ? 'done' : ''}">${icon(q?.[1] ? 'tick' : 'star', 1, q?.[1] ? '#3fd062' : '#f4de3c')}<span>${d.text}</span><small>${q && !q[1] && d.goal > 1 ? `${Math.min(d.goal, Math.floor(q[0]))}/${d.goal}` : `$${d.pay}`}</small></li>`; }).join('')}</ul>`;
/** last week, this week, next week, and a dot for every Sunday */
function schedule(s: S.Save) {
  const mine = s.rounds.map((r) => r.find((g) => g.includes(s.club))!), res = s.res ?? [], vs = (i: number) => { const g = mine[i]; if (!g) return ''; const home = g[0] === s.club; return `${home ? 'vs' : 'at'} ${club(home ? g[1] : g[0]).name}`; };
  const w = s.week, wk = (i: number, now = false) => { if (i < 0 || i >= S.WEEKS) return '<div></div>'; const r = res[i]; return `<div>Week ${i + 1}<small>${vs(i)}</small>${r ? `<small>${r[0] > r[1] ? 'W' : 'L'} ${r[0]}-${r[1]}</small>` : now ? '' : ''}</div>`; };
  let mid = wk(w, true); if (s.stage === 'semi' || s.stage === 'final') { const g = S.fixture(s); mid = `<div>${s.stage === 'semi' ? 'Semi-final' : 'The Kettle final'}<small>${g ? `${g[0] === s.club ? 'vs' : 'at'} ${club(g[0] === s.club ? g[1] : g[0]).name}` : 'You are out'}</small></div>`; } else if (s.stage !== 'season') mid = `<div>${s.stage === 'draft' ? 'Draft day' : s.stage === 'over' ? 'The year is over' : 'Winter'}<small>Year ${s.year}</small></div>`;
  const dots = Array.from({ length: S.WEEKS }, (_, i) => `<i class="${res[i] ? (res[i][0] > res[i][1] ? 'w' : 'l') : ''} ${i === w && s.stage === 'season' ? 'now' : ''}" style="left:${(i / (S.WEEKS - 1)) * 100}%"></i>`).join('');
  return `<div class="sched"><div class="wk">${s.stage === 'season' ? wk(w - 1) : '<div></div>'}${mid}${s.stage === 'season' ? wk(w + 1) : '<div></div>'}</div><div class="line" aria-hidden="true">${dots}</div></div>`;
}
const home: Page = (b, s, H, again) => {
  const g = S.fixture(s), L = s.letter === null ? null : S.LETTERS[s.letter], t = S.standings(s), at = t.findIndex((x) => x.c.id === s.club), lo = Math.max(0, Math.min(t.length - 6, at - 2)), q = s.squads[s.club]; void hel; void skyIcon; void NAMES;
  const morale = Math.round(q.reduce((n, p) => n + (p.mood ?? 60), 0) / q.length), [o, d] = S.sides(s, s.club), pay = S.payroll(s), cap = S.cap(s), hurt = q.filter((p) => p.out), short = S.short(s);
  const todo = [...short.map((x) => [`${x.n} short at ${POS_NAME[x.pos].toLowerCase()}`, 'agents']), ...(q.length > S.FULL ? [[`${q.length - S.FULL} over the squad limit`, 'squad']] : []), ...(hurt.length ? [[`${hurt.length} injured: ${hurt.map((p) => p.last).join(', ')}`, 'squad']] : [])];
  let main = '', go = '';
  if (s.stage === 'draft') { main = `<div class="sec y"><h3>Draft day</h3><p>Three rounds, twelve clubs, forty-eight rookies. ${S.onClock(s) ? 'You are on the clock.' : 'Your pick is coming up.'}</p></div>`; go = '<button class="btn go huge" data-t="draft">Draft ►</button>'; }
  else if (s.stage === 'over') { const c = club(s.champ!), won = s.champ === s.club; main = `<div class="sec y"><h3>${won ? 'Champions' : 'The year is over'}</h3><div class="row">${crest(c, 4)}<p>${won ? 'The Kettle is yours. They carried you home the long way round.' : `The ${c.name} of ${c.town} lifted the Kettle.`} You finished ${ord(at + 1)}.</p></div></div>`; go = '<button class="btn go huge" data-winter>Winter ►</button>'; }
  else if (s.stage === 'sign') { const e = S.expiring(s); main = `<div class="sec y"><h3>Winter</h3>${report ? `<p>${[...report.up.map(([p, n]) => `${esc(p.last)} +${n}.`), ...report.down.map(([p, n]) => `${esc(p.last)} ${n}.`), ...(report.gone.length ? [`Retired: ${report.gone.map(esc).join(', ')}.`] : [])].join(' ')}</p>` : ''}<p>${e.length ? `${e.length} ${e.length > 1 ? 'contracts have' : 'contract has'} run out. Keep them or let them go.` : 'Every contract is settled.'}</p>${e.length ? `<ul class="deals">${e.map((p) => `<li>${face(p, kitOf(s))}<span>${posTag(p.pos)} ${esc(p.first)} ${esc(p.last)}<small>age ${p.age}</small></span>${stars(ovr(p))}<button class="btn sm" data-keep="${p.id}">Keep ${money(S.askFor(p))}/wk</button></li>`).join('')}</ul>` : ''}</div>`; go = `<button class="btn go huge" data-draft>${e.length ? 'Let the rest go ►' : 'Start the draft ►'}</button>`; }
  else if (g) go = '<button class="btn go huge" data-t="next">Continue ►</button>';
  else { main = '<div class="sec y"><h3>Out of the Kettle</h3><p>The others play on.</p></div>'; go = '<button class="btn go huge" data-sim>See who wins ►</button>'; }
  b.innerHTML = `${schedule(s)}<div class="hubgrid"><div class="page" style="gap:16px">${main}<div class="sec"><h3>League</h3><table class="tbl"><thead><tr><th></th><th>Team</th><th class="n">W</th><th class="n">L</th><th class="n">PF</th><th class="n">PA</th></tr></thead><tbody>${t.slice(lo, lo + 6).map((r, i) => `<tr class="${r.c.id === s.club ? 'me' : ''} ${lo + i === 4 ? 'cut' : ''}"><td class="n">${lo + i + 1}</td><td><span class="nm">${crest(r.c, 1)}${r.c.name}</span></td><td class="n">${r.w}</td><td class="n">${r.l}</td><td class="n">${r.pf}</td><td class="n">${r.pa}</td></tr>`).join('')}</tbody></table></div>${todo.length ? `<div class="sec"><h3>To do</h3><ul class="todo">${todo.map(([x, go]) => `<li><span>${esc(x)}</span><button class="btn sm" data-t="${go}">Fix</button></li>`).join('')}</ul></div>` : ''}</div>
  <div class="page" style="gap:16px"><div class="sec"><h3>Fans ${s.fans}%</h3><div class="row" style="flex-wrap:nowrap">${icon('thumb', 2, '#f4de3c', '#f6f7ff')}${bar(s.fans)}</div></div><div class="gauges"><div class="sec"><h3>Morale</h3><span class="row" style="gap:8px">${morale}%${moodIcon(morale)}</span></div><div class="sec"><h3>Wages</h3><span class="${pay > cap ? 'red' : ''}">${pay}/${cap}</span></div><div class="sec"><h3>Offense</h3>${stars(o)}</div><div class="sec"><h3>Defense</h3>${stars(d)}</div></div></div></div>
  <div class="hubbtns"><button class="btn sq" data-menu aria-label="Menu">${icon('gear', 2, '#f6f7ff')}</button><button class="btn" data-t="grounds">Front office</button><button class="btn" data-t="squad">Roster</button><button class="btn" data-t="league">Standings</button>${go}</div>
  ${L ? `<div class="modal"><div class="press"><h2>${esc(L.from)}</h2><p class="q">${L.text}</p><div class="ans"><button data-y>${L.a[0]}<small>${L.a[1]}</small></button><button data-n>${L.b[0]}<small>${L.b[1]}</small></button></div></div></div>` : ''}`;
  on(b, '[data-play]', () => { if (squadOk(s, again)) H.play(); });
  on(b, '[data-sim]', () => { if (g && !squadOk(s, again)) return; const r = g ? S.paper(s, g) : null, a = S.finishWeek(s, r); if (g && r) after(s, g, r, a); again(false); });
  on(b, '[data-y]', () => { say(S.answer(s, true)); again(); }); on(b, '[data-n]', () => { say(S.answer(s, false)); again(); });
  on(b, '[data-winter]', () => { report = S.winter(s); again(false); }); on(b, '[data-keep]', (e) => { const p = s.squads[s.club].find((x) => x.id === +e.dataset.keep!)!, no = S.renew(s, p); if (no) { H.bad(); say(no, true); } else { H.coin(); say(`${p.last} stays for ${p.yrs} more years.`); } again(); }); on(b, '[data-draft]', () => { S.toDraft(s); report = null; tab = 'draft'; H.fanfare(); again(false); });
};
/** the two clubs, how they stack up, the weather and the dares; then play or simulate */
const next: Page = (b, s, H, again) => {
  const g = S.fixture(s); if (!g) { tab = 'home'; again(false); return; } const t = S.standings(s), side = (id: string, home: boolean) => { const c = club(id), r = t.find((x) => x.c.id === id)!, [o, d] = S.sides(s, id); return `<div class="team">${hel(c, 7, !home)}<h2>${esc(c.town)}</h2><p>${c.name}</p><p class="dim">${r.w}-${r.l}${id === s.club ? ', you' : ''}</p><p>${stars(o)} Offense</p><p>${stars(d)} Defense</p></div>`; }, f = S.forecast(s);
  b.innerHTML = `<div class="match"><div>${side(g[1], false)}</div><div class="vs"><b>at ${stadiumOf(g[0]).name}</b><div class="sec"><h3>Forecast</h3><div class="row" style="justify-content:center">${f.map((x, i) => `<span class="chip" title="Quarter ${i + 1}">${skyIcon(x.sky, x.night, 1)}Q${i + 1}</span>`).join('')}</div><small>${NAMES[f[0].sky]}${f.some((x) => x.sky !== f[0].sky) ? `, then ${NAMES[f.find((x) => x.sky !== f[0].sky)!.sky].toLowerCase()}` : ''}</small></div><div class="sec"><h3>Dares</h3>${dareList(s.dares)}</div></div><div>${side(g[0], true)}</div></div>
  <div class="hubbtns"><button class="btn" data-sim>Sim game ►</button><button class="btn go huge" data-play>Play ►</button></div>`;
  on(b, '[data-play]', () => { if (squadOk(s, again)) H.play(); });
  on(b, '[data-sim]', () => { if (!squadOk(s, again)) return; const r = S.paper(s, g), a = S.finishWeek(s, r); after(s, g, r, a); tab = 'home'; again(false); });
};
const squadOk = (s: S.Save, again: () => void) => { if (s.squads[s.club].length > S.FULL) { say(`You can only carry ${S.FULL} players. Release ${s.squads[s.club].length - S.FULL}.`, true); tab = 'squad'; again(); return false; } return true; };
/** what the week brought, said once */
export function after(s: S.Save, g: [string, string], r: [number, number], a: S.After, d?: { n: number; pay: number }) { const me = g[0] === s.club ? 0 : 1, won = r[me] > r[1 - me]; say(`${won ? 'Won' : 'Lost'} ${r[me]}-${r[1 - me]}. ${money(a.pay)} earned${d?.n ? `, ${money(d.pay)} for ${d.n} dare${d.n > 1 ? 's' : ''}` : ''}. Fans ${a.fans >= 0 ? '+' : '-'}${Math.abs(a.fans)}.${a.hurt.length ? ` ${a.hurt.join('. ')}.` : ''}`, !won && !!a.hurt.length); }

// ------------------------------------------------------------------ roster
const statsOf = (p: Player) => { const n = (v: number | undefined, t: string) => `${v ?? 0} ${t}`; return [n(p.gp, 'games'), ...(['QB', 'RB', 'WR', 'TE'].includes(p.pos) ? [n(p.yds, 'yds'), n(p.tds, 'TD')] : p.pos === 'K' || p.pos === 'OL' ? [] : [n(p.tkl, 'tackles'), n(p.int, 'INT')])].join(', '); };
const capbar = (s: S.Save) => { const pay = S.payroll(s), cap = S.cap(s); return `<div class="capbar">Salary cap ${pay}/${cap}${bar((pay / cap) * 100, pay > cap ? 'low' : '')}</div>`; };
const squad: Page = (b, s, H, again) => {
  const q = s.squads[s.club], st = new Set(S.starters(s)), show = q.filter((p) => filter === 'all' || (filter === 'off' ? OFF.includes(p.pos) : filter === 'def' ? !OFF.includes(p.pos) : !st.has(p))), P = q.find((p) => p.id === pick) ?? null;
  b.innerHTML = `<div class="bartop">${seg('f', filter, [['all', `All ${q.length}`], ['off', 'Offense'], ['def', 'Defense'], ['bench', 'Bench']])}${capbar(s)}<button class="btn sm" data-auto>Best lineup</button></div>
  <div class="cards">${S.POSITIONS.map((pos) => { const a = show.filter((p) => p.pos === pos); return a.length ? `<div class="grp">${POS_NAME[pos]}${(S.NEED[pos] ?? 0) > 1 ? ` (${S.NEED[pos]} start)` : ''}</div>${a.map((p) => pcard(p, kitOf(s), ovr(p), `<span class="pay">${money(p.pay ?? 0)} · ${p.yrs}y</span>`, `data-p="${p.id}" aria-label="${esc(p.first)} ${esc(p.last)}"`, `${p.id === pick ? 'on' : ''} ${st.has(p) ? '' : 'sub'}`, p.out ? `<b class="flag out">+${p.out}</b>` : st.has(p) ? '<b class="flag st">S</b>' : '')).join('')}` : ''; }).join('')}</div>
  <div class="detail ${P ? 'open' : ''}">${P ? sheet(s, P, st.has(P)) : ''}</div>`;
  segs(b, (_n, v) => { filter = v; again(); }); on(b, '[data-auto]', () => { S.autoDepth(s); say('Best fit players start everywhere.'); again(); }); on(b, '[data-p]', (e) => { pick = +e.dataset.p!; again(); });
  if (!P) return; const D = $('.detail', b); D.addEventListener('click', (e) => { if (e.target === D) { pick = null; again(); } }); on(D, '[data-close]', () => { pick = null; again(); });
  on(D, '[data-dr]', (e) => { const n = S.drill(s, P, e.dataset.dr as 'spd'); if (n) { H.coin(); say(`${P.last} +${n} ${{ spd: 'speed', pow: 'power', skl: SKILL_NAME[P.pos].toLowerCase() }[e.dataset.dr!]}.`); } again(); });
  on(D, '[data-first]', () => { S.promote(s, P); say(`${P.last} starts.`); again(); }); on(D, '[data-new]', () => { const no = S.renew(s, P); if (no) { H.bad(); say(no, true); } else { H.coin(); say(`${P.last} signed for ${P.yrs} years.`); } again(); });
  on(D, '[data-shop]', () => { tab = 'trades'; offers = S.offers(s, P); again(false); }); let sure = false; on(D, '[data-cut]', (e) => { if (!sure) { sure = true; e.textContent = `Really release ${P.last}?`; return; } S.release(s, P); pick = null; say(`${P.first} ${P.last} has left the club.`); again(); });
};
function sheet(s: S.Save, p: Player, starts: boolean) {
  const can = s.money >= S.DRILL && !p.drilled, row = (k: 'spd' | 'pow' | 'skl', n: string) => `<div class="stat"><span>${n}</span><button class="btn sm" data-dr="${k}" ${can ? '' : 'disabled'} aria-label="Train ${n}">Train</button>${bar(p[k])}</div>`;
  return `<div class="sheet" role="dialog" aria-label="${esc(p.first)} ${esc(p.last)}"><button class="btn sm x" data-close aria-label="Close">X</button><h2 class="ttl">${p.pos} - ${esc(p.first)} ${esc(p.last)}</h2><div class="two"><div class="sec"><h3>${POS_NAME[p.pos]}</h3><div class="hero">${face(p, kitOf(s), 2)}<div><p>Age: ${p.age}</p><p>Contract: ${money(p.pay ?? 0)} (${p.yrs}y)</p><p>Morale: ${mood(p.mood)} ${moodIcon(p.mood)}</p><p>Condition: ${(p.fit ?? 100) >= 80 ? 'Great' : (p.fit ?? 100) >= 60 ? 'Good' : 'Tired'}${p.out ? `, <span class="red">out ${p.out} wk</span>` : ''}</p></div></div><div class="rp"><div>Rating<br>${stars(ovr(p))}<small>${ovr(p)}</small></div><div>Potential<br>${stars(Math.max(p.pot ?? 0, ovr(p)))}<small>${Math.max(p.pot ?? 0, ovr(p))}</small></div></div>${p.trait ? `<div class="trait">${icon('star', 1, '#f4de3c')}<span>${TRAITS[p.trait].name}<small>${TRAITS[p.trait].note}</small></span></div>` : ''}</div>
  <div class="sec"><h3>Attributes</h3>${row('spd', 'Speed')}${row('pow', 'Power')}${row('skl', SKILL_NAME[p.pos])}<div class="stat"><span>Condition</span><span></span>${bar(p.fit ?? 100, (p.fit ?? 100) < 60 ? 'low' : 'ok')}</div><p class="y">${p.drilled ? 'Trained this week.' : `One drill a week, ${money(S.DRILL)}.`}</p><p class="dim">${statsOf(p)}.</p></div></div>
  <div class="acts2">${starts || p.out ? '' : '<button class="btn sm go" data-first>Make starter</button>'}<button class="btn sm" data-new>Extend ${money(S.askFor(p))}/wk</button><button class="btn sm" data-shop>Trade</button><button class="btn sm bad" data-cut>Release</button></div></div>`;
}
// ------------------------------------------------------------------ the draft
const mid = (r: [number, number]) => (r[0] + r[1]) / 2;
const draftPage: Page = (b, s, H, again) => {
  const live = s.stage === 'draft', k = live ? s.picks[s.at] : undefined, mine = S.onClock(s), next = s.picks.findIndex((x, i) => i >= s.at && x.owner === s.club), done = live && !k;
  const need = (pos: Pos) => { const q = s.squads[s.club].filter((p) => p.pos === pos).map(ovr).sort((x, y) => y - x), n = S.NEED[pos] ?? 1; return q.length < n || q[n - 1] < 60; };
  const list = s.rookies.filter((p) => filter === 'all' || (filter === 'off' ? OFF.includes(p.pos) : !OFF.includes(p.pos))).map((p) => ({ p, r: S.report(s, p) })).sort((x, y) => (sort === 'pot' ? mid(y.r.pot) - mid(x.r.pot) : mid(y.r.now) - mid(x.r.now) - (y.p.pos === 'K' ? 12 : 0) + (x.p.pos === 'K' ? 12 : 0)));
  const what = done ? `<h2>Draft done</h2><p>${s.picks.filter((x) => x.owner === s.club && x.got).map((x) => `${esc(x.got!.name)} (${x.got!.pos})`).join(', ') || 'You had no picks'}.</p>` : live ? `<h2>${mine ? 'You are on the clock' : `${club(k!.owner).name} pick`}</h2><p>Pick ${(s.at % 12) + 1} of 12.${mine ? ' Choose a rookie.' : next >= 0 ? ` You pick in ${next - s.at}.` : ' No picks left.'}</p>` : `<h2>Next year's class</h2><p>The draft opens after the season. Scout rookies for ${money(S.SCOUT)} to see them truly.</p>`;
  b.innerHTML = `<div class="sec clock ${mine ? 'me' : ''}">${live && k ? crest(club(k.owner), 3) : ''}<div class="what">${what}</div>${live ? (done ? '<button class="btn go" data-end>Start the season ►</button>' : mine ? '' : `<button class="btn go" data-skip>${next >= 0 ? 'Skip to my pick ►' : 'Finish draft ►'}</button>`) : ''}</div>
  ${live ? `<ol class="order">${s.picks.slice(s.at, s.at + 8).map((x) => `<li class="${x.owner === s.club ? 'me' : ''} ${x === k ? 'now' : ''}">${crest(x.owner, 1)}R${x.round + 1}</li>`).join('')}</ol>` : ''}
  <div class="bartop">${seg('f', filter, [['all', 'All'], ['off', 'Offense'], ['def', 'Defense']])}${seg('o', sort, [['ovr', 'Best now'], ['pot', 'Best later']])}${capbar(s)}</div>
  <div class="cards">${list.map(({ p, r }) => pcard(p, kitOf(s), mid(r.now), `<small>Later ${stars(mid(r.pot), 1)}</small>${p.scouted && p.trait ? `<span class="tag">${TRAITS[p.trait].name}</span>` : ''}${need(p.pos) ? '<span class="up">Need</span>' : ''}${p.scouted ? '' : `<button class="btn sm" data-look="${p.id}" ${s.money < S.SCOUT ? 'disabled' : ''}>Scout ${money(S.SCOUT)}</button>`}${mine ? `<button class="btn sm go" data-take="${p.id}">Draft</button>` : ''}`)).join('')}</div>`;
  segs(b, (n, v) => { if (n === 'f') filter = v; else sort = v; again(); }); on(b, '[data-look]', (e) => { if (S.lookAt(s, s.rookies.find((p) => p.id === +e.dataset.look!)!)) H.coin(); again(); });
  on(b, '[data-take]', (e) => { const p = s.rookies.find((x) => x.id === +e.dataset.take!)!; S.draft(s, p); H.fanfare(); say(`${p.first} ${p.last} joins: ${POS_NAME[p.pos].toLowerCase()}, ${ovr(p)} now, could reach ${p.pot}.`); again(); });
  on(b, '[data-skip]', () => { while (s.at < s.picks.length && !S.onClock(s)) S.autoPick(s); again(); }); on(b, '[data-end]', () => { S.endDraft(s); tab = 'home'; H.fanfare(); again(false); });
  if (live && k && !mine) timer = window.setTimeout(() => { if (!b.isConnected) return; S.autoPick(s); again(); }, 900);
};

// ------------------------------------------------------------------ free agents and trades
const agents: Page = (b, s, H, again) => {
  const short = S.short(s), list = s.market.filter((p) => filter === 'all' || (filter === 'off' ? OFF.includes(p.pos) : !OFF.includes(p.pos))), st = S.starters(s);
  b.innerHTML = `<div class="bartop">${seg('f', filter, [['all', 'All'], ['off', 'Offense'], ['def', 'Defense']])}${capbar(s)}</div>${short.length ? `<p class="y">Short at ${short.map((x) => POS_NAME[x.pos].toLowerCase()).join(', ')}.</p>` : ''}${list.length ? `<div class="cards">${list.map((p) => { const w = Math.min(99, ...st.filter((x) => x.pos === p.pos).map(ovr)); return pcard(p, kitOf(s), ovr(p), `<span class="pay">${money(S.wage(p))}/wk, age ${p.age}</span>${p.trait ? `<span class="tag">${TRAITS[p.trait].name}</span>` : ''}${ovr(p) > w ? '<span class="up">▲ Better than a starter</span>' : ''}<button class="btn sm ${ovr(p) > w ? 'go' : ''}" data-sg="${p.id}">Sign ${money(S.fee(p))}</button>`); }).join('')}</div>` : '<div class="none"><h3>Nobody here</h3><p>New names turn up after every Sunday.</p></div>'}`;
  segs(b, (_n, v) => { filter = v; again(); }); on(b, '[data-sg]', (e) => { const p = s.market.find((x) => x.id === +e.dataset.sg!)!, no = S.sign(s, p); if (no) { H.bad(); say(no, true); } else { H.coin(); say(`${p.first} ${p.last} has signed.`); } again(); });
};
const trades: Page = (b, s, H, again) => {
  const q = [...s.squads[s.club]].sort((x, y) => S.POSITIONS.indexOf(x.pos) - S.POSITIONS.indexOf(y.pos) || ovr(y) - ovr(x)), P = q.find((p) => p.id === pick) ?? null;
  b.innerHTML = `<p>Pick a player to hear what other clubs would give.</p><div class="cards">${q.map((p) => pcard(p, kitOf(s), ovr(p), `<span class="pay">${money(p.pay ?? 0)}/wk, age ${p.age}</span>`, `data-p="${p.id}"`, p === P ? 'on' : '')).join('')}</div>
  <div class="detail ${P ? 'open' : ''}">${P ? `<div class="sheet"><button class="btn sm x" data-close aria-label="Close">X</button><h2>Offers for ${esc(P.last)}</h2>${offers.length ? offers.map((o, i) => `<div class="offer"><div class="row">${crest(o.from, 2)}<h3>${club(o.from).name}</h3></div>${o.give ? `<div class="off">${face(o.give, club(o.from).home, 1)}<span>${posTag(o.give.pos)} ${esc(o.give.first)} ${esc(o.give.last)}<small>age ${o.give.age}, ${money(S.wage(o.give))}/wk</small></span>${stars(ovr(o.give))}</div>` : `<p>Their round ${o.round! + 1} pick next draft</p>`}<button class="btn sm go" data-ok="${i}">Accept</button></div>`).join('') : '<p>No offers. Try someone else, or ask again next week.</p>'}</div>` : ''}</div>`;
  on(b, '[data-p]', (e) => { pick = +e.dataset.p!; offers = S.offers(s, q.find((p) => p.id === pick)!); again(); }); on(b, '[data-close]', () => { pick = null; again(); });
  on(b, '[data-ok]', (e) => { const o = offers[+e.dataset.ok!], no = S.trade(s, P!, o); if (no) { H.bad(); say(no, true); } else { H.coin(); say(o.give ? `${o.give.last} arrives, ${P!.last} leaves.` : `${P!.last} leaves for a round ${o.round! + 1} pick.`); pick = null; } again(); });
};

// ------------------------------------------------------------------ front office and standings
const groundsPage: Page = (b, s, H, again) => {
  const pay = S.payroll(s), cap = S.cap(s), q = s.squads[s.club], morale = Math.round(q.reduce((n, p) => n + (p.mood ?? 60), 0) / q.length), picks = s.owned.map((r) => r.filter((x) => x === s.club).length).join(' - ');
  b.innerHTML = `<div class="fo"><div class="sec wide"><h3>Salary cap ${pay} / ${cap}</h3>${bar((pay / cap) * 100, pay > cap ? 'low' : '')}</div><div class="sec"><h3>Morale</h3><span class="row" style="gap:8px;justify-content:center">${morale}%${moodIcon(morale)}</span></div>
  ${S.UPS.map((u) => { const l = s.up[u.id], c = S.upCost(l), top = l >= S.MAX_UP; return `<div class="sec up wide" data-u="${u.id}"><h3>${u.name}</h3>${bar(Math.max(4, (l / S.MAX_UP) * 100), l < 2 ? 'low' : '')}<small>${u.now(l)}.${top ? '' : ` Next: ${u.now(l + 1).replace(/^./, (x) => x.toLowerCase())}.`}</small></div><div class="cost">${top ? '<span class="chip">Max</span>' : `<button class="btn ${s.money >= c ? 'go' : ''}" data-b="${u.id}" ${s.money < c ? 'disabled' : ''} aria-label="Upgrade ${u.name} for ${money(c)}">${money(c)}</button>`}</div>`; }).join('')}
  <div class="sec wide"><h3>Draft picks</h3><p style="text-align:center">${picks}</p></div></div>
  <div class="hubbtns"><button class="btn" data-t="agents">Free agents</button><button class="btn" data-t="trades">Trades</button><button class="btn" data-t="draft">Draft room</button></div>`;
  on(b, '[data-b]', (e) => { const id = e.dataset.b as S.UpId; if (S.build(s, id)) { H.coin(); say(`${S.UPS.find((u) => u.id === id)!.name} upgraded.`); } again(); });
};
const league: Page = (b, s) => {
  const wk = Math.min(s.week, S.WEEKS - 1), mine = s.rounds.map((r) => r.find((g) => g.includes(s.club))!), res = s.res ?? [];
  b.innerHTML = `<div class="hubgrid"><div class="sec"><h3>Table</h3><table class="tbl"><thead><tr><th></th><th>Team</th><th class="n">W</th><th class="n">L</th><th class="n">PF</th><th class="n">PA</th><th>Form</th></tr></thead><tbody>${S.standings(s).map((r, i) => `<tr class="${r.c.id === s.club ? 'me' : ''} ${i === 4 ? 'cut' : ''}"><td class="n">${i + 1}</td><td><span class="nm">${crest(r.c, 1)}${r.c.town} ${r.c.name}</span></td><td class="n">${r.w}</td><td class="n">${r.l}</td><td class="n">${r.pf}</td><td class="n">${r.pa}</td><td>${[...(r.form ?? '')].map((x) => `<span class="${x === 'W' ? 'good' : 'red'}">${x}</span>`).join('')}</td></tr>`).join('')}</tbody></table><p class="y" style="margin-top:10px">Top four play for the Kettle.</p></div>
  <div class="sec"><h3>Your schedule</h3><table class="tbl"><tbody>${mine.map((g, i) => { const h = g[0] === s.club, o = club(h ? g[1] : g[0]), r = res[i]; return `<tr class="${i === wk && s.stage === 'season' ? 'me' : ''}"><td>W${i + 1}</td><td><span class="nm">${crest(o, 1)}${h ? 'vs' : 'at'} ${o.name}</span></td><td class="n">${r ? `<span class="${r[0] > r[1] ? 'good' : 'red'}">${r[0] > r[1] ? 'W' : 'L'} ${r[0]}-${r[1]}</span>` : ''}</td></tr>`; }).join('')}</tbody></table>${s.log.length ? `<h3 style="margin-top:14px">Around the league</h3><ul class="log">${s.log.map((x) => `<li class="${x.includes(club(s.club).name) ? 'me' : ''}">${x}</li>`).join('')}</ul>` : ''}${s.past.length ? `<ul class="log" style="margin-top:12px">${s.past.slice(0, 8).map((y) => `<li>Year ${y.year}: ${y.w}-${y.l}. ${y.end}</li>`).join('')}</ul>` : ''}</div></div>`;
};
void CLUBS; void face;
