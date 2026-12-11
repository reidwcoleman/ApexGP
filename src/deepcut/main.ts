// Deep Cut: an original "say what nobody else would" word game, played as a fishing trip. Every prompt
// ("Name a fruit") has a list of what people say, most common first; the rarer your answer, the deeper
// your line goes and the rarer the catch (Common junk up to Mythic monsters, four species each).
// Modes: the Daily Cast (the same seven prompts for everyone, once a day, a streak and a share card),
// Bottomless (prompts until three lives are gone) and Party (online: a host opens a party, friends join on
// their own computers with a 4-letter code, everyone answers the same prompt, matching answers score 0).
// A player never gets the same prompt twice while unseen ones remain (save.seen, rarity.ts pools).
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/lilita-one/latin-400.css';
import './ui.css';
import { Sea } from './sea.ts';
import { Sfx } from './sfx.ts';
import {
  PROMPTS, BY_ID, IN_PLAY, BASE_COUNT, TIERS, match, ruleMiss, pct, dayNumber, dayKey, dailyPrompts, dailyFor, deepCuts, rng, DAILY, nextFree, FREE_POOL,
  type Prompt, type Answer, type TierId,
} from './rarity.ts';
import { RARITY, RARITY_ORDER, SPECIES, BY_SPECIES, speciesFor, speciesImg, type Species } from './species.ts';
import { RoomHost, RoomGuest, COLORS, MAX_PLAYERS, type Member, type Msg, type Settings, type Given } from './net.ts';
import { inviteLink } from '../core/invite';

const SECONDS = 25;
const LIVES = 3;
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (v: number) => Math.round(v).toLocaleString('en-US');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, calm ? Math.min(ms, 60) : ms));

const ui = $('#ui');
const canvas = $<HTMLCanvasElement>('#shaft');
const scene = new Sea(canvas);
scene.activate();
const sfx = new Sfx();
addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
addEventListener('keydown', () => sfx.unlock(), { capture: true });

// ---- saved progress -------------------------------------------------------------------------------
interface SavedTurn { p: string; typed: string; a: string | null; t: TierId | null; s: number; m: number; sp?: string }
interface Day { n: number; turns: SavedTurn[]; open: number; done: boolean; depth: number; ids?: string[] }
interface Find { prompt: string; answer: string; share: number; tier: TierId; when: string; sp?: string }
interface Save {
  days: Record<string, Day>;
  played: number; streak: number; bestStreak: number; lastDone: number;
  bestDaily: number; bestBottomless: number;
  gems: Partial<Record<TierId, number>>;
  book: Record<string, number>;
  xp: number;
  finds: Find[];
  seen: string[];
  name: string;
  intro: boolean;
}
const KEY = 'deepcut.v1';
const fresh = (): Save => ({ days: {}, played: 0, streak: 0, bestStreak: 0, lastDone: 0, bestDaily: 0, bestBottomless: 0, gems: {}, book: {}, xp: 0, finds: [], seen: [], name: '', intro: false });
const save: Save = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return fresh(); } })();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };
// (saves from the first versions: prompt ids were cut to 24 letters and catches had no species)
for (const day of Object.values(save.days)) for (const t of day.turns) {
  if (!BY_ID.has(t.p)) { const hit = PROMPTS.find((p) => !p.parent && p.id.startsWith(t.p)); if (hit) t.p = hit.id; }
  if (t.t && !t.sp) t.sp = speciesFor(t.t, t.p, t.a ?? '').id;
}
delete (save as unknown as Record<string, unknown>).world;
store();
/** the day's seven prompts for this player, fixed the first time the day is opened */
function todays(day: Day): Prompt[] {
  // (a day fixed before the hard prompts were taken out is picked again; what was already answered stays)
  if (day.ids && day.ids.some((id, i) => !day.turns[i] && !IN_PLAY.has(id))) day.ids = undefined;
  if (!day.ids) {
    const answered = new Set(day.turns.map((t) => t.p));
    day.ids = dailyFor(day.n, new Set(save.seen.filter((id) => !answered.has(id)))).map((p) => p.id);
    store();
  }
  return day.ids.map((id, i) => (day.turns[i] && BY_ID.get(day.turns[i].p)) || BY_ID.get(id) || dailyPrompts(day.n)[i]);
}
/** this player has now seen a prompt: free play won't hand it out again while unseen ones remain */
function markSeen(id: string) {
  const i = save.seen.indexOf(id);
  if (i >= 0) save.seen.splice(i, 1);
  save.seen.push(id);
  if (save.seen.length > 4000) save.seen.splice(0, save.seen.length - 4000);
  store();
}

// angler levels: every metre is a point
const needFor = (lv: number) => 300 + lv * 220;
function level(xp: number) { let lv = 1, left = xp; while (left >= needFor(lv)) { left -= needFor(lv); lv++; } return { lv, into: left, need: needFor(lv) }; }
const TITLES = ['Deckhand', 'Angler', 'Bait Boss', 'Reel Deal', 'Sea Dog', 'Captain', 'Deep Diver', 'Abyss Walker', 'Kraken Tamer', 'Legend of the Deep'];
const titleOf = (lv: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((lv - 1) / 3))];

/** a catch is logged: species book, rarity counts, rarest answers, experience; returns a level reached, if any */
function record(prompt: Prompt, a: Answer, sp: Species, metres: number): number | null {
  save.gems[a.tier.id] = (save.gems[a.tier.id] || 0) + 1;
  save.book[sp.id] = (save.book[sp.id] || 0) + 1;
  if (a.tier.id === 'emerald' || a.tier.id === 'diamond' || a.tier.id === 'gold') {
    save.finds.push({ prompt: prompt.text, answer: a.name, share: a.share, tier: a.tier.id, when: dayKey(), sp: sp.id });
    save.finds.sort((x, y) => x.share - y.share);
    save.finds = save.finds.slice(0, 15);
  }
  const before = level(save.xp).lv;
  save.xp += metres;
  store();
  const after = level(save.xp).lv;
  return after > before ? after : null;
}

// ---- little pieces ----------------------------------------------------------------------------------
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
  stats: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l5 5M22 9l-5 5"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  calendar: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="10" width="34" height="31" rx="6" fill="#fffaf0" stroke="#10223b" stroke-width="3"/><path d="M7 19h34" stroke="#10223b" stroke-width="3"/><path d="M16 6v8M32 6v8" stroke="#10223b" stroke-width="3" stroke-linecap="round"/><path d="M17 30l5 5 9-10" stroke="#ff6b4a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  infinity: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 24c-4-6-8-9-12-9a9 9 0 0 0 0 18c4 0 8-3 12-9s8-9 12-9a9 9 0 0 1 0 18c-4 0-8-3-12-9z" fill="none" stroke="#10223b" stroke-width="5"/><path d="M24 24c-4-6-8-9-12-9a9 9 0 0 0 0 18c4 0 8-3 12-9s8-9 12-9a9 9 0 0 1 0 18c-4 0-8-3-12-9z" fill="none" stroke="#2ec4d6" stroke-width="2.2"/></svg>',
  party: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="17" cy="18" r="7" fill="#ffb02e" stroke="#10223b" stroke-width="3"/><circle cx="32" cy="18" r="7" fill="#2ec4d6" stroke="#10223b" stroke-width="3"/><path d="M5 40c1-8 6-12 12-12s10 4 11 12z" fill="#ffb02e" stroke="#10223b" stroke-width="3" stroke-linejoin="round"/><path d="M20 40c1-8 6-12 12-12s10 4 11 12z" fill="#2ec4d6" stroke="#10223b" stroke-width="3" stroke-linejoin="round"/></svg>',
  globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  life: (on: boolean) => on
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" fill="#ff5a4e" stroke="#10223b" stroke-width="2"/><path d="M8 8.5a2 2 0 0 1 2-1" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" fill="none" stroke="rgba(255,250,240,.6)" stroke-width="2" stroke-dasharray="3 3"/></svg>',
};
const logo = (sm = false) => `<h1 class="logo${sm ? ' sm' : ''}" aria-label="Deep Cut">${'Deep'.split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')} <b>${'Cut'.split('').map((c, i) => `<span style="--i:${i + 5}">${c}</span>`).join('')}</b></h1>`;
/** the picture for a catch (or the empty hook for no answer) */
const catchImg = (sp: string | undefined | null, size = 36) => speciesImg(sp ? BY_SPECIES.get(sp) ?? null : null, size);
function topbar(mid = '') {
  return `<header class="bar">
    <button class="ib" data-act="exit" aria-label="Back">${ICON.back}</button>
    <div class="bar-mid">${mid}</div>
    <button class="ib" data-act="sound" aria-label="Sound">${sfx.on ? ICON.sound : ICON.mute}</button>
    <button class="ib" data-act="book" aria-label="Fish Book">${ICON.book}</button>
    <button class="ib" data-act="help" aria-label="How to play">${ICON.help}</button>
  </header>`;
}
let exitTo: () => void = () => { location.href = 'play.html'; };
ui.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'exit') { sfx.click(); exitTo(); }
  if (a === 'sound') { sfx.setOn(!sfx.on); b.innerHTML = sfx.on ? ICON.sound : ICON.mute; }
  if (a === 'help') { sfx.click(); helpSheet(); }
  if (a === 'book') { sfx.click(); bookSheet(); }
  if (a === 'stats') { sfx.click(); statsSheet(); }
});

function sheet(html: string, cls = '') {
  const s = document.createElement('div');
  s.className = 'sheet-wrap';
  s.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><button class="ib close" aria-label="Close">${ICON.close}</button>${html}</div>`;
  document.body.appendChild(s);
  const close = () => { s.classList.add('out'); setTimeout(() => s.remove(), 220); removeEventListener('keydown', key, true); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('input'))) { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', key, true);
  s.addEventListener('click', (e) => { if (e.target === s || (e.target as HTMLElement).closest('.close')) close(); });
  requestAnimationFrame(() => s.classList.add('in'));
  return s;
}
function toast(html: string, cls = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  t.innerHTML = html;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, 3200);
}
function helpSheet() {
  sheet(`<h2>How to play</h2>
    <p class="lead">You get a prompt like <b>Name a fruit</b> and ${SECONDS} seconds. Say something true that <i>nobody else would</i>. The rarer your answer, the deeper your line drops and the wilder the catch.</p>
    <ul class="tiers">${RARITY_ORDER.slice().reverse().map((id) => { const t = TIERS.find((x) => x.id === id)!; const r = RARITY[id]; const sp = SPECIES.find((s) => s.tier === id)!; return `<li style="--c:${r.color}">${speciesImg(sp, 38)}<b>${r.name}</b><span>${id === 'pebble' ? 'what most people say' : id === 'diamond' ? `under ${pct(TIERS[4].min)} of people` : `${pct(t.min)}+ of people`}</span><em>+${t.depth} m</em></li>`; }).join('')}</ul>
    <p>Spelling doesn't have to be perfect: typos and words spelled the way they sound still count. Not on our list? Try another while the clock runs.</p>
    <p><b>Daily Cast</b>: seven prompts, the same for everyone, new each day. <b>Bottomless</b>: keep fishing until you lose ${LIVES} lives on Common catches or the clock. <b>Party</b>: play online with friends on their own computers. Matching answers score nothing!</p>
    <p class="muted">${n0(PROMPTS.length)} prompts (${BASE_COUNT} main ones, the rest cut from them, like "starts with P") and ${n0(PROMPTS.reduce((a, p) => a + p.answers.length, 0))} answers, many from Wikidata. You won't get the same prompt twice until you've seen them all.</p>`);
}
function bookSheet() {
  const caught = SPECIES.filter((s) => save.book[s.id]).length;
  sheet(`<h2>Fish Book</h2><p class="muted">${caught} of ${SPECIES.length} species caught</p>
    ${RARITY_ORDER.map((id) => `<h3 style="color:${RARITY[id].color}">${RARITY[id].name}</h3><div class="book">${SPECIES.filter((s) => s.tier === id).map((s) => `<div class="bk ${save.book[s.id] ? 'got' : ''}" style="--c:${RARITY[id].color}">${speciesImg(s, 64)}<b>${save.book[s.id] ? esc(s.name) : '???'}</b><span>${save.book[s.id] ? `caught ${save.book[s.id]}x` : 'not caught yet'}</span></div>`).join('')}</div>`).join('')}`, 'wide');
}
function statsSheet() {
  const L = level(save.xp);
  const finds = save.finds.length
    ? `<ol class="finds">${save.finds.map((f) => `<li>${catchImg(f.sp, 30)}<b>${esc(f.answer)}</b><span>${esc(f.prompt)}</span><em>${pct(f.share)}</em></li>`).join('')}</ol>`
    : '<p class="muted">Your rarest answers will be kept here.</p>';
  sheet(`<h2>Your record</h2>
    <div class="nums"><div><b>Lv ${L.lv}</b><span>${titleOf(L.lv)}</span></div><div><b>${n0(save.xp)}</b><span>Total metres</span></div><div><b>${save.seen.length}</b><span>Prompts seen</span></div></div>
    <div class="nums"><div><b>${save.played}</b><span>Dailies</span></div><div><b>${save.streak}</b><span>Streak</span></div><div><b>${save.bestStreak}</b><span>Best streak</span></div></div>
    <div class="nums"><div><b>${n0(save.bestDaily)} m</b><span>Deepest daily</span></div><div><b>${n0(save.bestBottomless)} m</b><span>Deepest bottomless</span></div></div>
    <h3>Rarest answers</h3>${finds}`);
}
function countUp(el: HTMLElement | null, to: number, ms = 900, suffix = ' m') {
  if (!el) return;
  const from = Number(el.dataset.v || 0);
  el.dataset.v = String(to);
  if (calm) { el.textContent = n0(to) + suffix; return; }
  const t0 = performance.now();
  const step = () => { const t = Math.min(1, (performance.now() - t0) / ms); el.textContent = n0(from + (to - from) * (1 - Math.pow(1 - t, 3))) + suffix; if (t < 1) requestAnimationFrame(step); };
  step();
}
function layout() {
  const wide = innerWidth >= 900;
  document.body.classList.toggle('wide', wide);
  scene.colX = wide ? 0.25 : 0.5;
  scene.rowY = wide ? 0.5 : 0.8;
  scene.homeSurface = wide ? 0.68 : 0.8;
}
addEventListener('resize', layout);
layout();
const stage = () => ui.querySelector('.stage')!;

// ---- asking one prompt ----------------------------------------------------------------------------
interface Asked { typed: string; answer: Answer | null; exact: boolean }
const RING = 2 * Math.PI * 26;
let cancelAsk: (() => void) | null = null;
/** shows the prompt with the clock and an input; resolves with what was given (answer null = out of time) */
function ask(p: Prompt, head: string, sub: string, opts: { taken?: Set<number>; endsAt?: number; secs?: number } = {}): Promise<Asked> {
  const secs = opts.secs ?? SECONDS;
  const endsAt = opts.endsAt ?? Date.now() + secs * 1000;
  return new Promise((done) => {
    const card = document.createElement('section');
    card.className = 'card ask';
    card.innerHTML = `<div class="ask-top">
        <div><span class="chip">${esc(p.cat)}</span><span class="step">${head}</span></div>
        <div class="ring" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" class="track"/><circle cx="32" cy="32" r="26" class="left" stroke-dasharray="${RING}" stroke-dashoffset="0"/></svg><b>${secs}</b></div>
      </div>
      <h1 class="prompt">${esc(p.text)}</h1>
      <form class="say" autocomplete="off">
        <input name="a" type="text" enterkeyhint="go" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" placeholder="Something nobody else would say" aria-label="Your answer" />
        <button type="submit" class="go">Cast</button>
      </form>
      <p class="note" aria-live="polite">${sub}</p>`;
    stage().replaceChildren(card);
    const input = $<HTMLInputElement>('input', card), note = $('.note', card), arc = $('.ring .left', card), num = $('.ring b', card);
    requestAnimationFrame(() => { card.classList.add('in'); input.focus({ preventScroll: true }); });
    let lastSec = secs, over = false;
    const tick = () => {
      if (over) return;
      const left = (endsAt - Date.now()) / 1000;
      const f = Math.max(0, Math.min(1, left / secs));
      arc.setAttribute('stroke-dashoffset', String(RING * (1 - f)));
      arc.style.stroke = f > 0.5 ? '#4cb963' : f > 0.2 ? '#ffb02e' : '#ff4a3d';
      card.classList.toggle('hurry', left <= 5);
      const sec = Math.max(0, Math.ceil(left));
      if (sec < lastSec) { lastSec = sec; num.textContent = String(sec); if (sec <= 5 && sec > 0) sfx.tick(true); }
      if (left <= 0) { finish({ typed: input.value.trim(), answer: null, exact: false }); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const finish = (r: Asked) => { if (over) return; over = true; cancelAsk = null; input.blur(); card.classList.add('sent'); done(r); };
    cancelAsk = () => finish({ typed: input.value.trim(), answer: null, exact: false });
    const nope = (html: string) => {
      sfx.buzz();
      note.innerHTML = html;
      card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope');
      input.select();
    };
    input.addEventListener('input', () => sfx.key());
    $('form', card).addEventListener('submit', (e) => {
      e.preventDefault();
      if (over) return;
      const typed = input.value.trim();
      if (!typed) { input.focus(); return; }
      const m = match(p, typed);
      if (!m) {
        // (a "starts with P" prompt: say why a real fruit doesn't count)
        const pm = p.parent && p.rule ? match(p.parent, typed) : null;
        return nope(pm ? `${esc(ruleMiss(pm.answer.name, p.rule!))}. Try another!` : `<b>${esc(typed)}</b> isn't on our list. Try another!`);
      }
      if (opts.taken?.has(m.answer.rank)) return nope(`You already caught <b>${esc(m.answer.name)}</b>. Try another!`);
      sfx.submit();
      finish({ typed, answer: m.answer, exact: m.exact });
    });
  });
}
const norm2 = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Shown { metres: number; sp: Species | null; extra?: string; next: string; wait?: string; missTitle?: string; missLine?: string }
/** the result card for one answer; resolves when the player moves on (never, for a guest waiting on the host) */
function reveal(p: Prompt, got: Asked, o: Shown): Promise<void> {
  return new Promise((done) => {
    const a = got.answer, id = a?.tier.id ?? null, r = id ? RARITY[id] : null;
    const top = p.answers.slice(0, 5);
    const cuts = deepCuts(p, 4, p.id.length * 7 + (a?.rank ?? 0), a ?? undefined);
    const card = document.createElement('section');
    card.className = 'card reveal' + (id ? ' t-' + id : ' t-miss');
    card.style.setProperty('--tier', r?.color ?? '#8a9ab0');
    card.innerHTML = `<div class="ask-top"><div><span class="chip">${esc(p.cat)}</span><span class="step">${esc(p.text)}</span></div></div>
      <div class="hit">
        <div class="burst" aria-hidden="true"></div>
        <div class="hit-gem">${o.sp ? speciesImg(o.sp, 96) : speciesImg(null, 72)}</div>
        <div class="hit-txt">
          <span class="stamp">${r ? r.name + (TIERS.findIndex((t) => t.id === id) >= 3 ? '!' : '') : 'No bite'}</span>
          ${a ? `<h2>${esc(a.name)}</h2>${!got.exact && got.typed && norm2(got.typed) !== norm2(a.name) ? `<p class="read">You typed “${esc(got.typed)}”</p>` : ''}<p class="tier-line">You hooked ${o.sp ? `a <b>${esc(o.sp.name)}</b>` : 'nothing'}. ${r!.line} <b>${pct(a.share)}</b> say this.</p>` : `<h2>${esc(o.missTitle ?? 'The line came up empty')}</h2><p class="tier-line">${esc(o.missLine ?? (got.typed ? 'Time ran out.' : 'No answer this time.'))}</p>`}
        </div>
        <div class="metres">+<span>0</span> m</div>
      </div>
      ${o.extra ?? ''}
      <div class="board">
        <h3>Most people said</h3>
        <ol class="most">${top.map((x, i) => `<li class="${a && x.rank === a.rank ? 'me' : ''}" style="--d:${i}"><span class="bar" style="--w:${Math.min(100, x.share / top[0].share * 100)}%"></span><b>${esc(x.name)}</b><em>${pct(x.share)}</em></li>`).join('')}</ol>
        <h3>Rare ones you could have said</h3>
        <div class="cuts">${cuts.map((x, i) => `<span style="--d:${i};--c:${RARITY[x.tier.id].color}">${esc(x.name)}</span>`).join('')}</div>
      </div>
      ${o.wait ? `<p class="waiting"><i></i>${o.wait}</p>` : `<button class="big go next" type="button">${o.next} <kbd>Enter</kbd></button>`}`;
    stage().replaceChildren(card);
    requestAnimationFrame(() => card.classList.add('in'));
    countUp($('.metres span', card), o.metres, 700, '');
    if (o.wait) return;
    const btn = $('.next', card);
    const go = () => { removeEventListener('keydown', key); sfx.click(); done(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !document.querySelector('.sheet-wrap')) { e.preventDefault(); go(); } };
    // (a short pause so the Enter that sent the answer doesn't skip the reveal)
    setTimeout(() => { addEventListener('keydown', key); btn.focus({ preventScroll: true }); }, 450);
    btn.addEventListener('click', go, { once: true });
  });
}

const metresFor = (a: Answer | null) => (a ? a.tier.depth : 0);
/** the line goes down for an answer, with its sounds; returns the species hooked */
async function castFor(p: Prompt, got: Asked, label?: string): Promise<Species | null> {
  const a = got.answer;
  if (!a) { sfx.miss(); scene.bump(); await wait(450); return null; }
  const sp = speciesFor(a.tier.id, p.id, a.name);
  const m = metresFor(a), lvl = TIERS.indexOf(a.tier), secs = calm ? 0.3 : Math.min(2.3, 0.75 + m / 400);
  sfx.cast(secs);
  await scene.descend(m, { id: a.tier.id, color: RARITY[a.tier.id].color, label: label ?? a.name, sp: sp.id });
  sfx.gem(lvl);
  if (lvl >= 3) confetti(RARITY[a.tier.id].color, lvl >= 5 ? 70 : lvl >= 4 ? 46 : 24);
  return sp;
}
function confetti(color: string, n = 30) {
  if (calm) return;
  const box = document.createElement('div');
  box.className = 'sparks';
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.style.setProperty('--x', `${(Math.random() - 0.5) * 680}px`);
    s.style.setProperty('--y', `${-80 - Math.random() * 380}px`);
    s.style.setProperty('--r', `${Math.random() * 900 - 450}deg`);
    s.style.background = [color, '#fffaf0', '#ffd23f', '#2ec4d6'][i % 4];
    s.style.animationDelay = `${Math.random() * 0.15}s`;
    if (i % 3 === 0) s.style.borderRadius = '50%';
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1800);
}
function levelUp(lv: number | null) {
  if (!lv) return;
  sfx.fanfare();
  confetti('#ffd23f', 50);
  toast(`<b>Level ${lv}!</b><span>${titleOf(lv)}</span>`, 'lvl');
}

// ---- home -----------------------------------------------------------------------------------------
let clockTimer = 0;
function untilTomorrow() {
  const now = new Date(), t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.floor((t.getTime() - now.getTime()) / 1000));
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
}
function home() {
  clearInterval(clockTimer);
  leaveParty();
  exitTo = () => { location.href = 'play.html'; };
  scene.reset(true);
  document.body.dataset.screen = 'home';
  const n = dayNumber(), today = save.days[dayKey()];
  const done = today?.done, started = today && !today.done && today.turns.length > 0;
  const L = level(save.xp);
  const caught = SPECIES.filter((s) => save.book[s.id]).length;
  ui.innerHTML = `${topbar()}
    <main class="stage home">
      <section class="title">
        ${logo()}
        <p class="tag">Say what nobody else would. The rarer your answer, the deeper the fish you hook.</p>
      </section>
      <section class="card modes">
        <button class="lvl" data-act="stats" aria-label="Your record">
          <span class="lv">Lv ${L.lv}</span>
          <span class="lvb"><b>${titleOf(L.lv)}</b><i><u style="width:${Math.round((L.into / L.need) * 100)}%"></u></i></span>
          <span class="fb">${caught}/${SPECIES.length} fish</span>
        </button>
        <button class="mode daily" data-go="daily">
          <span class="mode-ic">${ICON.calendar}</span>
          <span class="mode-body">
            <span class="mode-k">Daily #${n}</span>
            <b>${done ? 'Done for today!' : started ? 'Finish today\'s cast' : 'Daily Cast'}</b>
            <span class="mode-s">${done ? `${n0(today.depth)} m · next in <span class="cd">${untilTomorrow()}</span>` : started ? `${today.turns.length} of ${DAILY} answered` : `${DAILY} prompts, the same for everyone`}</span>
            ${done ? `<span class="mode-gems">${today.turns.map((t) => catchImg(t.sp, 22)).join('')}</span>` : ''}
          </span>
          ${save.streak ? `<span class="flame" title="Streak">${save.streak}</span>` : ''}
        </button>
        <div class="mode-row">
          <button class="mode" data-go="bottomless"><span class="mode-ic">${ICON.infinity}</span><span class="mode-body"><b>Bottomless</b><span class="mode-s">${save.bestBottomless ? `Best ${n0(save.bestBottomless)} m` : 'How deep can you go?'}</span></span></button>
          <button class="mode party" data-go="party"><span class="mode-ic">${ICON.party}</span><span class="mode-body"><b>Party</b><span class="mode-s">Online with friends</span></span><span class="live">Online</span></button>
        </div>
      </section>
    </main>`;
  ui.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
    sfx.unlock(); sfx.click();
    const g = b.dataset.go;
    if (g === 'daily') (done ? dailySummary() : daily());
    if (g === 'bottomless') bottomless();
    if (g === 'party') partyMenu();
  }));
  if (done) clockTimer = window.setInterval(() => { const c = ui.querySelector('.cd'); if (c) c.textContent = untilTomorrow(); }, 30000);
  requestAnimationFrame(() => ui.querySelector('.modes')?.classList.add('in'));
  if (!save.intro) { save.intro = true; store(); setTimeout(helpSheet, 700); }
}

function playScreen(left: string) {
  ui.innerHTML = `${topbar(logo(true))}
    <div class="hud">${left}<div class="depth"><span class="dlabel">Line out</span><b class="dval" data-v="0">0 m</b></div></div>
    <main class="stage"></main>`;
}

// ---- the daily ------------------------------------------------------------------------------------
async function daily() {
  clearInterval(clockTimer);
  const k = dayKey(), n = dayNumber();
  const day: Day = save.days[k] ?? (save.days[k] = { n, turns: [], open: -1, done: false, depth: 0 });
  const prompts = todays(day);
  // (a prompt left open by leaving the page counts as out of time: no peeking at it and coming back)
  if (day.open === day.turns.length && day.turns.length < DAILY) day.turns.push({ p: prompts[day.turns.length].id, typed: '', a: null, t: null, s: 0, m: 0 });
  store();
  document.body.dataset.screen = 'play';
  exitTo = home;
  const slots = () => `<div class="slots">${prompts.map((_, i) => { const t = day.turns[i]; return `<span class="slot ${i === day.turns.length ? 'now' : ''} ${t ? 'got' : ''}" ${t?.t ? `style="--c:${RARITY[t.t].color}"` : ''}>${t ? catchImg(t.sp, 26) : `<i>${i + 1}</i>`}</span>`; }).join('')}</div>`;
  playScreen(slots());
  scene.reset(false);
  for (const t of day.turns) if (t.t) scene.jump(t.m, { id: t.t, color: RARITY[t.t].color, label: t.a!, sp: t.sp });
  countUp($('.dval'), day.depth, 10);
  while (day.turns.length < DAILY) {
    const i = day.turns.length, p = prompts[i];
    $('.slots').outerHTML = slots();
    day.open = i; store();
    markSeen(p.id);
    const got = await ask(p, `${i + 1} of ${DAILY}`, 'Rare answers go deeper');
    const m = metresFor(got.answer);
    day.open = -1;
    const sp = await castFor(p, got);
    day.turns.push({ p: p.id, typed: got.typed, a: got.answer?.name ?? null, t: got.answer?.tier.id ?? null, s: got.answer?.share ?? 0, m, sp: sp?.id });
    day.depth += m;
    const up = got.answer && sp ? record(p, got.answer, sp, m) : (store(), null);
    $('.slots').outerHTML = slots();
    countUp($('.dval'), day.depth);
    levelUp(up);
    await reveal(p, got, { metres: m, sp, next: i + 1 < DAILY ? 'Next prompt' : 'See how you did' });
  }
  if (!day.done) {
    day.done = true;
    save.played++;
    save.streak = save.lastDone === n - 1 ? save.streak + 1 : 1;
    save.bestStreak = Math.max(save.bestStreak, save.streak);
    save.lastDone = n;
    save.bestDaily = Math.max(save.bestDaily, day.depth);
    store();
  }
  sfx.fanfare();
  dailySummary();
}

function shareText(day: Day) {
  const row = day.turns.map((t) => (t.t ? RARITY[t.t].emoji : '⬛')).join('');
  return `Deep Cut 🎣 Daily #${day.n}\n${row}\n${n0(day.depth)} m down`;
}
const RANKS = ['Paddler', 'Angler', 'Deckhand', 'Deep-sea captain', 'Abyss legend'];
async function dailySummary() {
  const k = dayKey(), day = save.days[k];
  if (!day) return home();
  const prompts = todays(day);
  document.body.dataset.screen = 'play';
  exitTo = home;
  if (!ui.querySelector('.hud')) {
    playScreen('');
    scene.reset(false);
    for (const t of day.turns) if (t.t) scene.jump(t.m, { id: t.t, color: RARITY[t.t].color, label: t.a!, sp: t.sp });
  }
  countUp($('.dval'), day.depth, 10);
  const best = day.turns.filter((t) => t.t).sort((a, b) => a.s - b.s)[0];
  const r = day.depth >= 3000 ? 4 : day.depth >= 2200 ? 3 : day.depth >= 1500 ? 2 : day.depth >= 900 ? 1 : 0;
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Daily #${day.n}</span></div><span class="rank">${RANKS[r]}</span></div>
    <div class="total"><b data-v="0">0 m</b><span>down today</span></div>
    <div class="trophies">${day.turns.map((t, i) => `<span style="--d:${i};--c:${t.t ? RARITY[t.t].color : '#c8d0dc'}">${catchImg(t.sp, 46)}</span>`).join('')}</div>
    <ol class="recap">${day.turns.map((t, i) => `<li style="--c:${t.t ? RARITY[t.t].color : '#c8d0dc'}">${catchImg(t.sp, 30)}<span class="rp">${esc(BY_ID.get(t.p)?.text ?? prompts[i]?.text ?? '')}</span><b>${t.a ? esc(t.a) : '<i>no answer</i>'}</b><em>${t.t ? '+' + n0(t.m) + ' m' : '0 m'}</em></li>`).join('')}</ol>
    ${best ? `<p class="bestfind">Best answer: <b>${esc(best.a!)}</b>, said by ${pct(best.s)} of people</p>` : ''}
    <div class="row">
      <button class="big go share" type="button">${ICON.share}<span>Share</span></button>
      <button class="big ghost again" type="button">Bottomless</button>
    </div>
    <p class="muted center">${save.streak ? `Streak ${save.streak} · ` : ''}next daily in ${untilTomorrow()}</p>`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  countUp($('.total b', card), day.depth, 1400);
  scene.look(Math.max(0, day.depth - 200));
  $('.share', card).addEventListener('click', async () => {
    const text = shareText(day);
    try {
      if (touch && navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); $('.share span', card).textContent = 'Copied!'; setTimeout(() => { const s = card.querySelector('.share span'); if (s) s.textContent = 'Share'; }, 1800); }
    } catch { /* cancelled */ }
  });
  $('.again', card).addEventListener('click', () => { sfx.click(); bottomless(); });
}

// ---- bottomless -----------------------------------------------------------------------------------
async function bottomless() {
  clearInterval(clockTimer);
  document.body.dataset.screen = 'play';
  exitTo = home;
  let lives = LIVES, depth = 0, count = 0, streak = 0;
  const r = rng(Date.now() & 0xffffffff);
  const hearts = () => `<div class="lives" aria-label="${lives} lives left">${Array.from({ length: LIVES }, (_, i) => `<span class="${i < lives ? '' : 'lost'}">${ICON.life(i < lives)}</span>`).join('')}</div>`;
  playScreen(hearts());
  scene.reset(false);
  while (lives > 0) {
    const p = nextFree(save.seen, r);
    markSeen(p.id);
    count++;
    const got = await ask(p, `Prompt ${count}`, 'A Common catch or running out of time costs a life');
    const m = metresFor(got.answer);
    depth += m;
    const lost = !got.answer || got.answer.tier.id === 'pebble';
    if (lost) { lives--; streak = 0; } else streak++;
    const sp = await castFor(p, got);
    const up = got.answer && sp ? record(p, got.answer, sp, m) : null;
    countUp($('.dval'), depth);
    $('.lives').outerHTML = hearts();
    if (lost) $('.lives').classList.add('ouch');
    levelUp(up);
    const extra = lost ? `<p class="snapped">${lives ? `Lost a life. ${lives} left.` : 'That was your last life!'}</p>` : streak >= 3 ? `<p class="hot">${streak} rare catches in a row!</p>` : '';
    await reveal(p, got, { metres: m, sp, extra, next: lives ? 'Keep fishing' : 'Head back to shore' });
  }
  const best = depth > save.bestBottomless;
  save.bestBottomless = Math.max(save.bestBottomless, depth); store();
  if (best) { sfx.fanfare(); confetti('#ffd23f', 50); }
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Bottomless</span></div><span class="rank">${count} prompts</span></div>
    <div class="total"><b data-v="0">0 m</b><span>${best ? 'a new record!' : `best ${n0(save.bestBottomless)} m`}</span></div>
    <div class="row"><button class="big go again" type="button">Go again</button><button class="big ghost home" type="button">Home</button></div>`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  countUp($('.total b', card), depth, 1200);
  $('.again', card).addEventListener('click', () => { sfx.click(); bottomless(); });
  $('.home', card).addEventListener('click', () => { sfx.click(); home(); });
  scene.look(Math.max(0, depth - 200));
}

// ---- party (online) -------------------------------------------------------------------------------
interface PartyState {
  host?: RoomHost; guest?: RoomGuest; me: string; code: string;
  members: Member[]; settings: Settings; playing: boolean;
  scores: Record<string, number>;
  round?: { i: number; n: number; p: Prompt; roster: Member[]; given: Record<string, Given>; timer: number; done: boolean };
  used: Set<string>;
  depth: number;
  onNext?: () => void;
}
let P: PartyState | null = null;
function leaveParty() {
  if (!P) return;
  cancelAsk?.();
  P.host?.close(); P.guest?.close();
  if (P.round) clearTimeout(P.round.timer);
  P = null;
}
const nameOf = (id: string) => P?.members.find((m) => m.id === id)?.name ?? 'Someone';
const colorOf = (id: string) => P?.members.find((m) => m.id === id)?.color ?? '#8a9ab0';

function partyMenu(joinCode = '') {
  clearInterval(clockTimer);
  leaveParty();
  document.body.dataset.screen = 'play';
  exitTo = home;
  ui.innerHTML = `${topbar(logo(true))}<main class="stage"></main>`;
  scene.reset(true);
  const card = document.createElement('section');
  card.className = 'card party';
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Party</span><span class="step">Online, up to ${MAX_PLAYERS} players</span></div></div>
    <h1 class="prompt">Fish with friends</h1>
    <p class="muted">Everyone plays on their own computer or phone. Same prompt for everyone: the rarer your answer, the more you score. Say the same thing as someone else and you both get nothing!</p>
    <label class="field"><span>Your name</span><input class="nm" maxlength="14" placeholder="Captain Name" value="${esc(save.name)}" /></label>
    <div class="split">
      <div class="half"><h3>Start a party</h3><p class="muted">Get a code to give your friends.</p><button class="big go host" type="button">${ICON.globe}<span>Host a party</span></button></div>
      <div class="half"><h3>Join a party</h3><p class="muted">Type the 4-letter code.</p><form class="joinf"><input class="code" maxlength="4" placeholder="CODE" value="${esc(joinCode)}" autocapitalize="characters" /><button class="go" type="submit">Join</button></form></div>
    </div>
    <p class="note err" aria-live="polite"></p>`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  const nm = $<HTMLInputElement>('.nm', card), code = $<HTMLInputElement>('.code', card), err = $('.err', card);
  const name = () => { const v = nm.value.trim().slice(0, 14) || `Angler ${Math.floor(10 + Math.random() * 89)}`; save.name = nm.value.trim(); store(); return v; };
  code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('.host', card).addEventListener('click', () => { sfx.click(); hostParty(name()); });
  $('.joinf', card).addEventListener('submit', (e) => {
    e.preventDefault();
    if (code.value.length !== 4) { err.textContent = 'Codes are 4 letters.'; code.focus(); return; }
    sfx.click(); joinParty(code.value, name());
  });
  (joinCode ? (nm.value ? code : nm) : nm).focus();
}
function connecting(text: string) {
  const card = document.createElement('section');
  card.className = 'card center';
  card.innerHTML = `<div class="spinner" aria-hidden="true"></div><h2 class="prompt">${esc(text)}</h2><button class="big ghost cancel" type="button">Cancel</button>`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  $('.cancel', card).addEventListener('click', () => { leaveParty(); partyMenu(); });
}

// host side
function hostParty(name: string, tries = 0) {
  const host = new RoomHost();
  P = { host, me: 'host', code: host.code, members: [{ id: 'host', name, color: COLORS[0] }], settings: { rounds: 7, secs: 25 }, playing: false, scores: {}, used: new Set(), depth: 0 };
  connecting('Opening your party…');
  host.onError = (e) => { if (e === 'taken' && tries < 3) { host.close(); hostParty(name, tries + 1); } else { leaveParty(); partyMenu(); toast(`<b>Couldn't open a party</b><span>${esc(e)}</span>`); } };
  host.onOpen = () => lobby();
  host.onMsg = (from, m) => {
    if (!P) return;
    if (m.t === 'hello') {
      if (P.members.length >= MAX_PLAYERS) return host.kick(from, 'This party is full.');
      const used = new Set(P.members.map((x) => x.color));
      P.members.push({ id: from, name: String(m.name).slice(0, 14) || 'Angler', color: COLORS.find((c) => !used.has(c)) ?? COLORS[P.members.length % COLORS.length] });
      host.send(from, { t: 'welcome', id: from, members: P.members, settings: P.settings, playing: P.playing });
      syncMembers();
      sfx.bubble();
    }
    if (m.t === 'answer' && P.round && m.i === P.round.i && !P.round.done && P.round.roster.some((x) => x.id === from)) {
      P.round.given[from] = m.given;
      answeredChanged();
    }
  };
  host.onLeave = (id) => {
    if (!P) return;
    P.members = P.members.filter((m) => m.id !== id);
    syncMembers();
    if (P.round && !P.round.done) { P.round.roster = P.round.roster.filter((m) => m.id !== id); answeredChanged(); }
  };
}
function syncMembers() {
  if (!P?.host) return;
  P.host.broadcast({ t: 'members', members: P.members, settings: P.settings, playing: P.playing });
  if (!P.playing) lobby();
}
function lobby() {
  if (!P) return;
  exitTo = () => { leaveParty(); partyMenu(); };
  const isHost = !!P.host;
  ui.innerHTML = `${topbar(logo(true))}<main class="stage"></main>`;
  scene.reset(true);
  const card = document.createElement('section');
  card.className = 'card lobby';
  const link = inviteLink({ join: P.code });
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Party</span><span class="step">${P.members.length} of ${MAX_PLAYERS} players</span></div></div>
    <div class="codebox"><span>Party code</span><b>${P.code.split('').map((c) => `<i>${c}</i>`).join('')}</b>${isHost ? `<button class="ib copy" aria-label="Copy invite link" title="Copy invite link">${ICON.copy}</button>` : ''}</div>
    ${isHost ? `<p class="muted center">Friends go to Deep Cut, pick Party, and type this code. Or send them the invite link.</p>` : `<p class="muted center">You're in! Waiting for the host to start.</p>`}
    <ul class="members">${P.members.map((m) => `<li style="--c:${m.color}"><i></i><b>${esc(m.name)}</b>${m.id === 'host' ? '<em>Host</em>' : ''}${m.id === P!.me ? '<em class="you">You</em>' : ''}</li>`).join('')}</ul>
    ${isHost ? `<div class="opts">
        <label>Rounds <select class="rounds">${[5, 7, 10, 15].map((v) => `<option ${v === P!.settings.rounds ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Seconds <select class="secs">${[15, 20, 25, 35].map((v) => `<option ${v === P!.settings.secs ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
      <button class="big go start" type="button" ${P.members.length < 2 ? 'disabled' : ''}>${P.members.length < 2 ? 'Waiting for friends to join…' : `Start the party (${P.members.length} players)`}</button>`
    : `<p class="waiting"><i></i>${P.settings.rounds} rounds, ${P.settings.secs} seconds each</p>`}`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  if (!isHost) return;
  $('.copy', card).addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); toast('<b>Invite link copied</b>'); } catch { toast(`<b>Invite link</b><span>${esc(link)}</span>`); } });
  $<HTMLSelectElement>('.rounds', card).addEventListener('change', (e) => { P!.settings.rounds = +(e.target as HTMLSelectElement).value; P!.host!.broadcast({ t: 'members', members: P!.members, settings: P!.settings, playing: false }); });
  $<HTMLSelectElement>('.secs', card).addEventListener('change', (e) => { P!.settings.secs = +(e.target as HTMLSelectElement).value; P!.host!.broadcast({ t: 'members', members: P!.members, settings: P!.settings, playing: false }); });
  $('.start', card).addEventListener('click', () => { if (P && P.members.length >= 2) { sfx.click(); hostGame(); } });
}
async function hostGame() {
  if (!P?.host) return;
  P.playing = true; P.scores = {}; P.depth = 0;
  P.members.forEach((m) => (P!.scores[m.id] = 0));
  P.host.broadcast({ t: 'members', members: P.members, settings: P.settings, playing: true });
  const r = rng(Date.now() & 0xffffffff);
  for (let i = 0; i < P.settings.rounds; i++) {
    if (!P?.host) return;
    const p = nextFree(save.seen, r, P.used);
    P.used.add(p.id);
    const msg: Msg = { t: 'round', i, n: P.settings.rounds, prompt: p.id, secs: P.settings.secs, roster: P.members.slice() };
    P.host.broadcast(msg);
    P.round = { i, n: P.settings.rounds, p, roster: P.members.slice(), given: {}, timer: 0, done: false };
    P.round.timer = window.setTimeout(() => finishRound(), (P.settings.secs + 2) * 1000);
    await playRound(msg);
    // (the host moves on when it clicks Next on the reveal)
    await new Promise<void>((res) => { if (P) P.onNext = res; });
  }
  if (!P?.host) return;
  P.host.broadcast({ t: 'final', scores: P.scores });
  showFinal(P.scores);
}
function answeredChanged() {
  if (!P?.round || !P.host) return;
  const ids = Object.keys(P.round.given);
  P.host.broadcast({ t: 'answered', i: P.round.i, ids });
  showAnswered(ids);
  if (P.round.roster.every((m) => P!.round!.given[m.id])) finishRound();
}
function finishRound() {
  if (!P?.round || !P.host || P.round.done) return;
  const R = P.round;
  R.done = true; clearTimeout(R.timer);
  for (const m of R.roster) if (!R.given[m.id]) R.given[m.id] = { rank: null, typed: '' };
  const counts = new Map<number, number>();
  for (const g of Object.values(R.given)) if (g.rank !== null) counts.set(g.rank, (counts.get(g.rank) || 0) + 1);
  const got: Record<string, number> = {};
  for (const [id, g] of Object.entries(R.given)) {
    const a = g.rank !== null ? R.p.answers[g.rank] : null;
    got[id] = a && counts.get(g.rank!) === 1 ? a.tier.depth : 0;
    P.scores[id] = (P.scores[id] || 0) + got[id];
  }
  const msg: Msg = { t: 'reveal', i: R.i, given: R.given, got, scores: P.scores };
  P.host.broadcast(msg);
  void showRoundReveal(msg);
}

// guest side
function joinParty(code: string, name: string) {
  const guest = new RoomGuest(code, name);
  P = { guest, me: '', code: code.toUpperCase(), members: [], settings: { rounds: 7, secs: 25 }, playing: false, scores: {}, used: new Set(), depth: 0 };
  connecting(`Joining party ${code.toUpperCase()}…`);
  guest.onClose = (why) => { if (!P || P.guest !== guest) return; cancelAsk?.(); P = null; partyMenu(); toast(`<b>Left the party</b><span>${esc(why)}</span>`); };
  guest.onMsg = (m) => {
    if (!P) return;
    if (m.t === 'welcome') { P.me = m.id; P.members = m.members; P.settings = m.settings; P.playing = m.playing; sfx.bubble(); if (m.playing) waitingForRound(); else lobby(); }
    if (m.t === 'members') { P.members = m.members; P.settings = m.settings; if (!P.playing && !m.playing) lobby(); P.playing = m.playing; updateScoreline(); }
    if (m.t === 'round') { P.playing = true; P.round = { i: m.i, n: m.n, p: BY_ID.get(m.prompt)!, roster: m.roster, given: {}, timer: 0, done: false }; void playRound(m); }
    if (m.t === 'answered') showAnswered(m.ids);
    if (m.t === 'reveal') { P.scores = m.scores; if (P.round) P.round.done = true; cancelAsk?.(); void showRoundReveal(m); }
    if (m.t === 'final') { P.scores = m.scores; showFinal(m.scores); }
    if (m.t === 'lobby') { P.playing = false; lobby(); }
  };
}
function waitingForRound() {
  ui.innerHTML = `${topbar(logo(true))}<div class="hud"><div class="scoreline"></div></div><main class="stage"></main>`;
  updateScoreline();
  const card = document.createElement('section');
  card.className = 'card center';
  card.innerHTML = `<div class="spinner" aria-hidden="true"></div><h2 class="prompt">A round is on</h2><p class="muted">You'll be in from the next prompt.</p>`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
}

// both sides
function updateScoreline() {
  const el = ui.querySelector('.scoreline');
  if (!el || !P) return;
  const order = P.members.slice().sort((a, b) => (P!.scores[b.id] || 0) - (P!.scores[a.id] || 0));
  el.innerHTML = order.map((m) => `<span style="--c:${m.color}" class="${m.id === P!.me ? 'me' : ''}" data-id="${esc(m.id)}"><i></i>${esc(m.name)} <b>${n0(P!.scores[m.id] || 0)}</b></span>`).join('');
}
function showAnswered(ids: string[]) {
  ui.querySelectorAll<HTMLElement>('.scoreline span').forEach((s) => s.classList.toggle('done', ids.includes(s.dataset.id!)));
  const w = ui.querySelector('.locked .who');
  if (w && P?.round) w.innerHTML = P.round.roster.map((m) => `<span class="${ids.includes(m.id) ? 'in' : ''}" style="--c:${m.color}">${esc(m.name)}</span>`).join('');
}
let myGiven: { i: number; asked: Asked } | null = null;
async function playRound(m: Extract<Msg, { t: 'round' }>) {
  if (!P) return;
  const p = BY_ID.get(m.prompt);
  exitTo = () => { leaveParty(); home(); };
  if (m.i === 0 || !ui.querySelector('.scoreline')) {
    ui.innerHTML = `${topbar(logo(true))}<div class="hud"><div class="scoreline"></div><div class="depth"><span class="dlabel">Round</span><b class="dval rnd">1/${m.n}</b></div></div><main class="stage"></main>`;
    if (m.i === 0) { scene.reset(false); P.depth = 0; }
  }
  updateScoreline();
  $('.rnd').textContent = `${m.i + 1}/${m.n}`;
  const inRound = m.roster.some((x) => x.id === P!.me);
  if (!p || !inRound) {
    if (!p) toast('<b>Update needed</b><span>Reload the page: the host has a newer word list.</span>');
    const g: Given = { rank: null, typed: '' };
    if (P.guest && inRound) P.guest.send({ t: 'answer', i: m.i, given: g });
    return waitingForRound();
  }
  markSeen(p.id);
  const asked = await ask(p, `Round ${m.i + 1} of ${m.n}`, 'Same answer as someone else? You both get nothing!', { secs: m.secs, endsAt: Date.now() + m.secs * 1000 });
  if (!P) return;
  myGiven = { i: m.i, asked };
  const given: Given = { rank: asked.answer ? asked.answer.rank : null, typed: asked.typed };
  if (P.host && P.round && !P.round.done) { P.round.given['host'] = given; answeredChanged(); }
  else if (P.guest) P.guest.send({ t: 'answer', i: m.i, given });
  if (P.round?.done) return;
  // locked in: wait for everyone
  const card = document.createElement('section');
  card.className = 'card locked center';
  card.innerHTML = `<div class="hook-anim" aria-hidden="true"></div><h2 class="prompt">${asked.answer ? `Locked in: ${esc(asked.answer.name)}` : 'No answer this round'}</h2><p class="muted">Waiting for everyone to answer…</p><div class="who"></div>`;
  if (!ui.querySelector('.stage .reveal')) stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  showAnswered(P.round ? Object.keys(P.round.given) : []);
}
async function showRoundReveal(m: Extract<Msg, { t: 'reveal' }>) {
  if (!P) return;
  const R = P.round;
  const p = R?.p;
  if (!p) return;
  updateScoreline();
  const mine = m.given[P.me];
  const myAns = mine && mine.rank !== null ? p.answers[mine.rank] : null;
  const dupe = !!myAns && m.got[P.me] === 0;
  const asked: Asked = { typed: mine?.typed ?? '', answer: myAns, exact: myGiven?.i === m.i ? myGiven.asked.exact : true };
  let sp: Species | null = null;
  if (myAns && !dupe) {
    sp = await castFor(p, asked);
    P.depth += m.got[P.me];
    if (sp) levelUp(record(p, myAns, sp, m.got[P.me]));
  } else if (myAns) { sfx.miss(); scene.bump(); }
  if (!P) return;
  const counts = new Map<number, string[]>();
  Object.entries(m.given).forEach(([id, g]) => { if (g.rank !== null) counts.set(g.rank, [...(counts.get(g.rank) ?? []), id]); });
  const order = Object.keys(m.given).sort((a, b) => (m.got[b] || 0) - (m.got[a] || 0));
  const bestId = order[0], bestGot = m.got[bestId] || 0;
  const table = `${bestGot > 0 ? `<p class="lead-line"><b style="color:${colorOf(bestId)}">${esc(nameOf(bestId))}</b> wins the round!</p>` : '<p class="lead-line">Nobody scored this round</p>'}
    <ol class="ptable">${order.map((id) => {
      const g = m.given[id], a = g.rank !== null ? p.answers[g.rank] : null, same = a ? (counts.get(g.rank!) ?? []).filter((x) => x !== id) : [];
      const spx = a && !same.length ? speciesFor(a.tier.id, p.id, a.name) : null;
      return `<li style="--c:${colorOf(id)}" class="${id === P!.me ? 'me' : ''}"><i></i><span class="pn">${esc(nameOf(id))}</span>${speciesImg(spx, 28)}<b>${a ? esc(a.name) : '<i>no answer</i>'}</b><em>${same.length ? `same as ${esc(same.map(nameOf).join(', '))}` : a ? `${RARITY[a.tier.id].name} · +${m.got[id]} m` : '0 m'}</em></li>`;
    }).join('')}</ol>`;
  const last = R!.i + 1 >= R!.n;
  const go = reveal(p, dupe ? { ...asked, answer: null, typed: asked.typed } : asked, {
    metres: m.got[P.me] || 0, sp, extra: table,
    next: last ? 'Final scores' : 'Next round',
    wait: P.host ? undefined : last ? 'Final scores coming up…' : 'Waiting for the host to start the next round…',
    missTitle: dupe ? `${myAns!.name}: tangled lines!` : undefined,
    missLine: dupe ? `${(counts.get(mine!.rank!) ?? []).filter((x) => x !== P!.me).map(nameOf).join(' and ')} said it too, so nobody scores.` : undefined,
  });
  if (P.host) { await go; P?.onNext?.(); }
}
function showFinal(scores: Record<string, number>) {
  if (!P) return;
  P.playing = false; P.round = undefined;
  sfx.fanfare();
  const order = P.members.slice().sort((a, b) => (scores[b.id] || 0) - (scores[a.id] || 0));
  const card = document.createElement('section');
  card.className = 'card summary';
  const win = order[0];
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Party</span></div><span class="rank">Final scores</span></div>
    <div class="podium">${order.slice(0, 3).map((m, i) => `<div class="pod p${i + 1}" style="--c:${m.color}"><b>${esc(m.name)}</b><span>${n0(scores[m.id] || 0)} m</span><i>${i + 1}</i></div>`).join('')}</div>
    <ol class="ptable final">${order.map((m, i) => `<li style="--c:${m.color}" class="${m.id === P!.me ? 'me' : ''}"><i></i><span class="pn">${['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][i]} ${esc(m.name)}</span><b>${n0(scores[m.id] || 0)} m</b></li>`).join('')}</ol>
    ${P.host ? '<div class="row"><button class="big go again" type="button">Back to the lobby</button><button class="big ghost leave" type="button">End party</button></div>' : '<p class="waiting"><i></i>The host can start another game</p><button class="big ghost leave" type="button">Leave party</button>'}`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  confetti(win?.color ?? '#ffd23f', 70);
  card.querySelector('.again')?.addEventListener('click', () => { if (!P?.host) return; sfx.click(); P.host.broadcast({ t: 'lobby' }); lobby(); });
  card.querySelector('.leave')?.addEventListener('click', () => { sfx.click(); leaveParty(); home(); });
}

// ---- go --------------------------------------------------------------------------------------------
(window as unknown as { __deepcut: unknown }).__deepcut = { PROMPTS, BY_ID, FREE_POOL, TIERS, match, dailyPrompts, scene, save: () => save, party: () => P };
const join = new URLSearchParams(location.search).get('join');
if (join) partyMenu(join.toUpperCase().slice(0, 4)); else home();
$('#loading')?.classList.add('done');
