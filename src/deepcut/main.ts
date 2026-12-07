// Deep Cut: an original "say what nobody else would" word game. Every prompt ("Name a fruit") has a list
// of what people say, most common first; the rarer your answer, the deeper your drill goes.
// Modes: the Daily Dig (the same seven prompts for everyone, once a day, with a streak and a share card),
// Bottomless (prompts until you break three picks on common answers or the clock) and Party (pass one
// device around: same prompt for everyone, matching answers cave in to nothing).
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/lilita-one/latin-400.css';
import './ui.css';
import { Shaft } from './shaft.ts';
import { Sfx } from './sfx.ts';
import {
  PROMPTS, TIERS, tierById, match, pct, dayNumber, dayKey, dailyPrompts, deepCuts, rng, DAILY,
  type Prompt, type Answer, type Tier, type TierId,
} from './rarity.ts';

const SECONDS = 25;
const PICKS = 3;
const PARTY_ROUNDS = 5;
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (v: number) => Math.round(v).toLocaleString('en-US');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, calm ? Math.min(ms, 60) : ms));

const ui = $('#ui');
const shaft = new Shaft($<HTMLCanvasElement>('#shaft'));
const sfx = new Sfx();
addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
addEventListener('keydown', () => sfx.unlock(), { capture: true });

// ---- saved progress -------------------------------------------------------------------------------
interface SavedTurn { p: string; typed: string; a: string | null; t: TierId | null; s: number; m: number }
interface Day { n: number; turns: SavedTurn[]; open: number; done: boolean; depth: number }
interface Find { prompt: string; answer: string; share: number; tier: TierId; when: string }
interface Save {
  days: Record<string, Day>;
  played: number; streak: number; bestStreak: number; lastDone: number;
  bestDaily: number; bestBottomless: number;
  gems: Partial<Record<TierId, number>>;
  finds: Find[];
  seen: string[];
  party: string[];
  intro: boolean;
}
const KEY = 'deepcut.v1';
const fresh = (): Save => ({ days: {}, played: 0, streak: 0, bestStreak: 0, lastDone: 0, bestDaily: 0, bestBottomless: 0, gems: {}, finds: [], seen: [], party: [], intro: false });
let save: Save = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return fresh(); } })();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };

function record(prompt: Prompt, a: Answer) {
  save.gems[a.tier.id] = (save.gems[a.tier.id] || 0) + 1;
  if (a.tier.id === 'emerald' || a.tier.id === 'diamond' || a.tier.id === 'gold') {
    save.finds.push({ prompt: prompt.text, answer: a.name, share: a.share, tier: a.tier.id, when: dayKey() });
    save.finds.sort((x, y) => x.share - y.share);
    save.finds = save.finds.slice(0, 12);
  }
}

// ---- little pieces ----------------------------------------------------------------------------------
function gemSvg(t: Tier | null, size = 28): string {
  if (!t) return `<svg class="gem miss" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="4 4"/></svg>`;
  if (t.id === 'pebble') return `<svg class="gem" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="18" rx="12" ry="9" fill="${t.color}"/><ellipse cx="12" cy="14" rx="5" ry="3" fill="#fff" opacity=".35"/></svg>`;
  return `<svg class="gem" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 12 9 5h14l5 7-12 16z" fill="${t.color}"/><path d="M4 12 9 5l7 7z" fill="#fff" opacity=".5"/><path d="M16 12h12L16 28z" fill="#000" opacity=".18"/><path d="M9 5h14l-7 7z" fill="#fff" opacity=".25"/></svg>`;
}
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
  stats: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l5 5M22 9l-5 5"/></svg>',
  pick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5C7 4.5 13 3 19.5 4.5C16 5.5 11 7 7.5 10.5z" fill="#5a3418" stroke="none"/><path d="M10 7.5l9.5 12.5" stroke-width="2.8"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
function topbar(title = '', extra = '') {
  return `<header class="bar">
    <button class="ib" data-act="exit" aria-label="Back">${ICON.back}</button>
    <div class="bar-mid">${title}</div>
    ${extra}
    <button class="ib" data-act="sound" aria-label="Sound">${sfx.on ? ICON.sound : ICON.mute}</button>
    <button class="ib" data-act="help" aria-label="How to play">${ICON.help}</button>
    <button class="ib" data-act="stats" aria-label="Your digs">${ICON.stats}</button>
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
  if (a === 'stats') { sfx.click(); statsSheet(); }
});

function sheet(html: string, cls = '') {
  const s = document.createElement('div');
  s.className = 'sheet-wrap';
  s.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><button class="ib close" aria-label="Close">${ICON.close}</button>${html}</div>`;
  document.body.appendChild(s);
  const close = () => { s.classList.add('out'); setTimeout(() => s.remove(), 200); removeEventListener('keydown', key, true); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', key, true);
  s.addEventListener('click', (e) => { if (e.target === s || (e.target as HTMLElement).closest('.close')) close(); });
  requestAnimationFrame(() => s.classList.add('in'));
  return s;
}
function helpSheet() {
  sheet(`<h2>How to dig</h2>
    <p class="lead">You get a prompt like <b>Name a fruit</b> and ${SECONDS} seconds. Say something true that <i>nobody else would</i>. The rarer the answer, the deeper your drill goes.</p>
    <ul class="tiers">${TIERS.slice().reverse().map((t) => `<li>${gemSvg(t, 26)}<b>${t.name}</b><span>${t.id === 'pebble' ? 'what most people say' : t.id === 'diamond' ? `under ${pct(TIERS[4].min)} of people` : `${pct(t.min)}+ of people`}</span><em>+${t.depth} m</em></li>`).join('')}</ul>
    <p>If an answer isn't on our list you can try again while the clock runs. Spelling slips are forgiven. Out of time digs nothing.</p>
    <p><b>Daily Dig</b>: seven prompts, the same for everyone, new each day. <b>Bottomless</b>: keep going until you've snapped ${PICKS} picks on Pebbles or the clock. <b>Party</b>: pass the device around; two players with the same answer both get buried.</p>`);
}
function statsSheet() {
  const gems = TIERS.slice().reverse().map((t) => `<div class="case-cell">${gemSvg(t, 30)}<b>${n0(save.gems[t.id] || 0)}</b><span>${t.name}</span></div>`).join('');
  const finds = save.finds.length
    ? `<ol class="finds">${save.finds.map((f) => `<li>${gemSvg(tierById(f.tier), 20)}<b>${esc(f.answer)}</b><span>${esc(f.prompt)}</span><em>${pct(f.share)}</em></li>`).join('')}</ol>`
    : '<p class="muted">Your rarest answers will be kept here.</p>';
  sheet(`<h2>Your digs</h2>
    <div class="nums"><div><b>${save.played}</b><span>Daily digs</span></div><div><b>${save.streak}</b><span>Streak</span></div><div><b>${save.bestStreak}</b><span>Best streak</span></div></div>
    <div class="nums"><div><b>${n0(save.bestDaily)} m</b><span>Deepest daily</span></div><div><b>${n0(save.bestBottomless)} m</b><span>Deepest bottomless</span></div></div>
    <h3>Gem case</h3><div class="case">${gems}</div>
    <h3>Rarest finds</h3>${finds}`);
}
function countUp(el: HTMLElement, to: number, ms = 900, suffix = ' m') {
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
  shaft.colX = wide ? 0.26 : 0.5;
  shaft.rowY = wide ? 0.5 : 0.8;
}
addEventListener('resize', layout);
layout();

// ---- asking one prompt ----------------------------------------------------------------------------
interface Asked { typed: string; answer: Answer | null; exact: boolean }
/** shows the prompt with the clock and an input; resolves with what was given (answer null = out of time) */
function ask(p: Prompt, head: string, sub: string, opts: { taken?: Set<number> } = {}): Promise<Asked> {
  return new Promise((done) => {
    const card = document.createElement('section');
    card.className = 'card ask';
    card.innerHTML = `<div class="ask-head"><span class="chip">${esc(p.cat)}</span><span class="step">${head}</span></div>
      <h1 class="prompt">${esc(p.text)}</h1>
      <div class="clock" aria-hidden="true"><i></i></div>
      <form class="say" autocomplete="off">
        <input name="a" type="text" enterkeyhint="go" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" placeholder="Something nobody else would say" aria-label="Your answer" />
        <button type="submit" class="go">Dig</button>
      </form>
      <p class="note" aria-live="polite">${sub}</p>`;
    ui.querySelector('.stage')!.replaceChildren(card);
    const input = $<HTMLInputElement>('input', card), note = $('.note', card), bar = $('.clock i', card);
    requestAnimationFrame(() => { card.classList.add('in'); input.focus({ preventScroll: true }); });
    const t0 = performance.now();
    let lastSec = SECONDS, over = false;
    const tick = () => {
      if (over) return;
      const left = SECONDS - (performance.now() - t0) / 1000;
      bar.style.transform = `scaleX(${Math.max(0, left / SECONDS)})`;
      card.classList.toggle('hurry', left <= 5);
      const sec = Math.ceil(left);
      if (sec < lastSec) { lastSec = sec; if (sec <= 5 && sec > 0) sfx.tick(true); }
      if (left <= 0) { finish({ typed: input.value.trim(), answer: null, exact: false }); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const finish = (r: Asked) => { over = true; input.blur(); card.classList.add('sent'); done(r); };
    input.addEventListener('input', () => sfx.key());
    $('form', card).addEventListener('submit', (e) => {
      e.preventDefault();
      if (over) return;
      const typed = input.value.trim();
      if (!typed) { input.focus(); return; }
      const m = match(p, typed);
      if (!m) {
        sfx.buzz();
        note.innerHTML = `<b>${esc(typed)}</b> isn't on our list. Try another.`;
        card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope');
        input.select();
        return;
      }
      if (opts.taken?.has(m.answer.rank)) {
        sfx.buzz();
        note.innerHTML = `You've already dug up <b>${esc(m.answer.name)}</b>. Try another.`;
        card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope');
        input.select();
        return;
      }
      sfx.submit();
      finish({ typed, answer: m.answer, exact: m.exact });
    });
  });
}

/** the result card for one answer; resolves when the player moves on */
function reveal(p: Prompt, got: Asked, metres: number, seed: number, nextLabel: string, extra = ''): Promise<void> {
  return new Promise((done) => {
    const a = got.answer, t = a?.tier ?? null;
    const top = p.answers.slice(0, 5);
    const cuts = deepCuts(p, 3, seed, a ?? undefined);
    const card = document.createElement('section');
    card.className = 'card reveal' + (t ? ' t-' + t.id : ' t-miss');
    card.style.setProperty('--tier', t?.color ?? '#8a7060');
    card.innerHTML = `<div class="ask-head"><span class="chip">${esc(p.cat)}</span><span class="step">${esc(p.text)}</span></div>
      <div class="hit">
        <div class="hit-gem">${gemSvg(t, 64)}</div>
        <div class="hit-txt">
          ${a ? `<h2>${esc(a.name)}</h2>${!got.exact && got.typed ? `<p class="read">You typed “${esc(got.typed)}”</p>` : ''}<p class="tier-line"><b>${t!.name}</b> · ${pct(a.share)} of people say this</p>` : `<h2>Out of time</h2><p class="tier-line">The drill didn't move.</p>`}
        </div>
        <div class="metres">+<span>${n0(metres)}</span> m</div>
      </div>
      ${extra}
      <div class="board">
        <h3>Most people said</h3>
        <ol class="most">${top.map((x) => `<li class="${a && x.rank === a.rank ? 'me' : ''}"><span class="bar" style="--w:${Math.min(100, x.share / top[0].share * 100)}%"></span><b>${esc(x.name)}</b><em>${pct(x.share)}</em></li>`).join('')}</ol>
        <h3>Deep cuts you could have said</h3>
        <div class="cuts">${cuts.map((x) => `<span>${gemSvg(x.tier, 16)}${esc(x.name)}</span>`).join('')}</div>
      </div>
      <button class="big go next" type="button">${nextLabel}</button>`;
    ui.querySelector('.stage')!.replaceChildren(card);
    requestAnimationFrame(() => card.classList.add('in'));
    const btn = $('.next', card);
    const go = () => { removeEventListener('keydown', key); sfx.click(); done(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !document.querySelector('.sheet-wrap')) { e.preventDefault(); go(); } };
    // (a short pause so the Enter that sent the answer doesn't skip the reveal)
    setTimeout(() => { addEventListener('keydown', key); btn.focus({ preventScroll: true }); }, 450);
    btn.addEventListener('click', go, { once: true });
  });
}

const metresFor = (a: Answer | null) => (a ? a.tier.depth : 0);
async function digFor(got: Asked) {
  const a = got.answer;
  if (!a) { sfx.miss(); shaft.bump(); await wait(500); return; }
  const m = metresFor(a);
  const lvl = TIERS.indexOf(a.tier);
  sfx.dig(calm ? 0.3 : Math.min(2.2, 0.7 + m / 420));
  await shaft.dig(m, { tier: a.tier, label: a.name });
  sfx.gem(lvl);
  if (lvl >= 4) confetti(a.tier.color);
}
function confetti(color: string) {
  if (calm) return;
  const box = document.createElement('div');
  box.className = 'sparks';
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i');
    s.style.setProperty('--x', `${(Math.random() - 0.5) * 520}px`);
    s.style.setProperty('--y', `${-120 - Math.random() * 320}px`);
    s.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    s.style.background = i % 3 ? color : '#fff3d6';
    s.style.animationDelay = `${Math.random() * 0.15}s`;
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1600);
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
  exitTo = () => { location.href = 'play.html'; };
  shaft.reset(true);
  document.body.dataset.screen = 'home';
  const n = dayNumber(), today = save.days[dayKey()];
  const done = today?.done, started = today && !today.done && today.turns.length > 0;
  ui.innerHTML = `${topbar()}
    <main class="stage home">
      <section class="title">
        <h1 class="logo"><span>Deep</span> <span>Cut</span></h1>
        <p class="tag">Say what nobody else would. The rarer your answer, the deeper you dig.</p>
      </section>
      <section class="card modes">
        <button class="mode daily" data-go="daily">
          <span class="mode-k">Dig #${n}</span>
          <b>${done ? 'Today\'s dig is done' : started ? 'Finish today\'s dig' : 'Daily Dig'}</b>
          <span class="mode-s">${done ? `${n0(today.depth)} m deep · next dig in <span class="cd">${untilTomorrow()}</span>` : started ? `${today.turns.length} of ${DAILY} prompts answered` : `${DAILY} prompts, the same for everyone today`}</span>
          <span class="mode-gems">${done ? today.turns.map((t) => gemSvg(t.t ? tierById(t.t) : null, 18)).join('') : ''}</span>
        </button>
        <div class="mode-row">
          <button class="mode" data-go="bottomless"><b>Bottomless</b><span class="mode-s">Until you snap ${PICKS} picks${save.bestBottomless ? ` · best ${n0(save.bestBottomless)} m` : ''}</span></button>
          <button class="mode" data-go="party"><b>Party</b><span class="mode-s">2 to 6 players, one device</span></button>
        </div>
        ${save.streak ? `<p class="streak">${save.streak} day streak</p>` : ''}
      </section>
    </main>`;
  ui.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
    sfx.unlock(); sfx.click();
    const g = b.dataset.go;
    if (g === 'daily') (done ? dailySummary() : daily());
    if (g === 'bottomless') bottomless();
    if (g === 'party') partySetup();
  }));
  if (done) clockTimer = window.setInterval(() => { const c = ui.querySelector('.cd'); if (c) c.textContent = untilTomorrow(); }, 30000);
  requestAnimationFrame(() => ui.querySelector('.modes')?.classList.add('in'));
  if (!save.intro) { save.intro = true; store(); setTimeout(helpSheet, 600); }
}

function playScreen(right: string) {
  ui.innerHTML = `${topbar('<span class="logo sm"><span>Deep</span> <span>Cut</span></span>')}
    <div class="hud">${right}<div class="depth"><span class="dlabel">Depth</span><b class="dval" data-v="0">0 m</b></div></div>
    <main class="stage"></main>`;
}

// ---- the daily dig --------------------------------------------------------------------------------
async function daily() {
  clearInterval(clockTimer);
  const k = dayKey(), n = dayNumber(), prompts = dailyPrompts(n);
  const day: Day = save.days[k] ?? (save.days[k] = { n, turns: [], open: -1, done: false, depth: 0 });
  // (a prompt left open by leaving the page counts as out of time: no peeking at it and coming back)
  if (day.open === day.turns.length && day.turns.length < DAILY) {
    day.turns.push({ p: prompts[day.turns.length].id, typed: '', a: null, t: null, s: 0, m: 0 });
  }
  store();
  document.body.dataset.screen = 'play';
  exitTo = home;
  const slots = () => `<div class="slots">${prompts.map((_, i) => { const t = day.turns[i]; return `<span class="slot ${i === day.turns.length ? 'now' : ''}">${t ? gemSvg(t.t ? tierById(t.t) : null, 20) : ''}</span>`; }).join('')}</div>`;
  playScreen(slots());
  shaft.reset(false);
  // replay what's been dug already, quietly
  for (const t of day.turns) if (t.t) shaft.jump(t.m, { tier: tierById(t.t), label: t.a! });
  countUp($('.dval'), day.depth, 10);
  while (day.turns.length < DAILY) {
    const i = day.turns.length, p = prompts[i];
    $('.slots').outerHTML = slots();
    day.open = i; store();
    const got = await ask(p, `${i + 1} of ${DAILY}`, 'Rare answers dig deeper');
    const m = metresFor(got.answer);
    day.turns.push({ p: p.id, typed: got.typed, a: got.answer?.name ?? null, t: got.answer?.tier.id ?? null, s: got.answer?.share ?? 0, m });
    day.depth += m; day.open = -1;
    if (got.answer) record(p, got.answer);
    store();
    $('.slots').outerHTML = slots();
    await digFor(got);
    countUp($('.dval'), day.depth);
    await reveal(p, got, m, n * 31 + i, i + 1 < DAILY ? 'Next prompt' : 'See your dig');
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
  const row = day.turns.map((t) => (t.t ? tierById(t.t).emoji : '⬛')).join('');
  return `Deep Cut · Dig #${day.n}\n${row}\n${n0(day.depth)} m deep`;
}
async function dailySummary() {
  const k = dayKey(), day = save.days[k];
  if (!day) return home();
  const prompts = dailyPrompts(day.n);
  document.body.dataset.screen = 'play';
  exitTo = home;
  if (!ui.querySelector('.hud')) {
    playScreen('');
    shaft.reset(false);
    for (const t of day.turns) if (t.t) shaft.jump(t.m, { tier: tierById(t.t), label: t.a! });
  }
  const dv = $('.dval'); if (dv) countUp(dv, day.depth, 10);
  const best = day.turns.filter((t) => t.t).sort((a, b) => a.s - b.s)[0];
  const rank = day.depth >= 3000 ? 'Core sampler' : day.depth >= 2200 ? 'Deep driller' : day.depth >= 1500 ? 'Seam finder' : day.depth >= 900 ? 'Prospector' : 'Topsoil tourist';
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-head"><span class="chip">Dig #${day.n}</span><span class="step">${rank}</span></div>
    <div class="total"><b data-v="0">0 m</b><span>deep today</span></div>
    <ol class="recap">${day.turns.map((t, i) => `<li>${gemSvg(t.t ? tierById(t.t) : null, 22)}<span class="rp">${esc(prompts[i]?.text ?? '')}</span><b>${t.a ? esc(t.a) : '<i>no answer</i>'}</b><em>${t.t ? '+' + n0(t.m) + ' m' : '0 m'}</em></li>`).join('')}</ol>
    ${best ? `<p class="bestfind">Best find: <b>${esc(best.a!)}</b>, said by ${pct(best.s)} of people</p>` : ''}
    <div class="row">
      <button class="big go share" type="button">${ICON.share}<span>Share</span></button>
      <button class="big ghost again" type="button">Bottomless</button>
    </div>
    <p class="muted center">Streak ${save.streak} · next dig in ${untilTomorrow()}</p>`;
  ui.querySelector('.stage')!.replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  countUp($('.total b', card), day.depth, 1200);
  shaft.look(Math.max(0, day.depth - 200));
  $('.share', card).addEventListener('click', async () => {
    const text = shareText(day);
    try {
      if (touch && navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); $('.share span', card).textContent = 'Copied'; setTimeout(() => { const s = card.querySelector('.share span'); if (s) s.textContent = 'Share'; }, 1800); }
    } catch { /* cancelled */ }
  });
  $('.again', card).addEventListener('click', () => { sfx.click(); bottomless(); });
}

// ---- bottomless -----------------------------------------------------------------------------------
async function bottomless() {
  clearInterval(clockTimer);
  document.body.dataset.screen = 'play';
  exitTo = home;
  let picks = PICKS, depth = 0, count = 0;
  const r = rng(Date.now() & 0xffffffff);
  const picksHtml = () => `<div class="picks" aria-label="${picks} picks left">${Array.from({ length: PICKS }, (_, i) => `<span class="${i < picks ? '' : 'broke'}">${ICON.pick}</span>`).join('')}</div>`;
  playScreen(picksHtml());
  shaft.reset(false);
  const recent = new Set(save.seen);
  while (picks > 0) {
    let pool = PROMPTS.filter((p) => !recent.has(p.id));
    if (pool.length < 5) { recent.clear(); pool = PROMPTS; }
    const p = pool[Math.floor(r() * pool.length)];
    recent.add(p.id);
    save.seen = [...recent].slice(-40); store();
    count++;
    const got = await ask(p, `Prompt ${count}`, 'A Pebble or running out of time snaps a pick');
    const m = metresFor(got.answer);
    depth += m;
    if (got.answer) { record(p, got.answer); }
    const snapped = !got.answer || got.answer.tier.id === 'pebble';
    if (snapped) picks--;
    await digFor(got);
    countUp($('.dval'), depth);
    $('.picks').outerHTML = picksHtml();
    if (snapped) $('.picks').classList.add('snap');
    const extra = snapped ? `<p class="snapped">${picks ? `Snapped a pick. ${picks} left.` : 'That was your last pick.'}</p>` : '';
    await reveal(p, got, m, count * 17, picks ? 'Keep digging' : 'Climb out', extra);
  }
  const best = depth > save.bestBottomless;
  save.bestBottomless = Math.max(save.bestBottomless, depth); store();
  if (best) sfx.fanfare();
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-head"><span class="chip">Bottomless</span><span class="step">${count} prompts</span></div>
    <div class="total"><b data-v="0">0 m</b><span>${best ? 'a new record' : `best ${n0(save.bestBottomless)} m`}</span></div>
    <div class="row"><button class="big go again" type="button">Dig again</button><button class="big ghost home" type="button">Home</button></div>`;
  ui.querySelector('.stage')!.replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  countUp($('.total b', card), depth, 1200);
  $('.again', card).addEventListener('click', () => { sfx.click(); bottomless(); });
  $('.home', card).addEventListener('click', () => { sfx.click(); home(); });
  shaft.look(Math.max(0, depth - 200));
}

// ---- party ----------------------------------------------------------------------------------------
const COLORS = ['#f08a2e', '#2fbf71', '#74a8ff', '#e2553a', '#c77dff', '#f3b52f'];
function partySetup() {
  clearInterval(clockTimer);
  document.body.dataset.screen = 'play';
  exitTo = home;
  const names = save.party.length >= 2 ? save.party.slice(0, 6) : ['', ''];
  ui.innerHTML = `${topbar('<span class="logo sm"><span>Deep</span> <span>Cut</span></span>')}<main class="stage"></main>`;
  shaft.reset(true);
  const card = document.createElement('section');
  card.className = 'card party';
  const draw = () => {
    card.innerHTML = `<div class="ask-head"><span class="chip">Party</span><span class="step">${PARTY_ROUNDS} rounds</span></div>
      <h1 class="prompt">Who's digging?</h1>
      <p class="muted">Pass the device around. Everyone answers the same prompt in secret. If two of you say the same thing, you both get buried.</p>
      <div class="players">${names.map((nm, i) => `<label class="pl" style="--c:${COLORS[i]}"><i></i><input value="${esc(nm)}" placeholder="Player ${i + 1}" maxlength="14" data-i="${i}" />${names.length > 2 ? `<button class="ib rm" data-rm="${i}" aria-label="Remove">${ICON.close}</button>` : ''}</label>`).join('')}</div>
      <div class="row">${names.length < 6 ? '<button class="big ghost add" type="button">Add player</button>' : ''}<button class="big go start" type="button">Start</button></div>`;
    card.querySelectorAll<HTMLInputElement>('.pl input').forEach((inp) => inp.addEventListener('input', () => { names[+inp.dataset.i!] = inp.value; }));
    card.querySelectorAll<HTMLElement>('[data-rm]').forEach((b) => b.addEventListener('click', () => { names.splice(+b.dataset.rm!, 1); draw(); }));
    card.querySelector('.add')?.addEventListener('click', () => { names.push(''); draw(); (card.querySelectorAll<HTMLInputElement>('.pl input')[names.length - 1])?.focus(); });
    $('.start', card).addEventListener('click', () => {
      const list = names.map((s, i) => s.trim() || `Player ${i + 1}`);
      save.party = names.map((s) => s.trim()); store();
      sfx.click();
      party(list);
    });
  };
  draw();
  ui.querySelector('.stage')!.replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
}
function handOff(name: string, color: string, line: string): Promise<void> {
  return new Promise((done) => {
    const card = document.createElement('section');
    card.className = 'card pass';
    card.style.setProperty('--c', color);
    card.innerHTML = `<p class="muted">Pass the device to</p><h1 class="who">${esc(name)}</h1><p class="muted">${line}</p><button class="big go ready" type="button">I'm ready</button>`;
    ui.querySelector('.stage')!.replaceChildren(card);
    requestAnimationFrame(() => card.classList.add('in'));
    const go = () => { removeEventListener('keydown', key); sfx.click(); done(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    setTimeout(() => addEventListener('keydown', key), 400);
    $('.ready', card).addEventListener('click', go, { once: true });
  });
}
async function party(names: string[]) {
  const score = names.map(() => 0);
  const r = rng(Date.now() & 0xffffffff);
  const order = PROMPTS.slice().sort(() => r() - 0.5).slice(0, PARTY_ROUNDS);
  playScreen('<div class="scoreline"></div>');
  shaft.reset(false);
  const line = () => { $('.scoreline').innerHTML = names.map((n, i) => `<span style="--c:${COLORS[i]}"><i></i>${esc(n)} <b>${n0(score[i])}</b></span>`).join(''); };
  line();
  for (let round = 0; round < PARTY_ROUNDS; round++) {
    const p = order[round];
    const got: Asked[] = [];
    for (let i = 0; i < names.length; i++) {
      await handOff(names[i], COLORS[i], `Round ${round + 1} of ${PARTY_ROUNDS}. Everyone else, look away.`);
      got.push(await ask(p, `${esc(names[i])} · round ${round + 1}`, 'Answers stay secret until everyone has dug'));
      await wait(350);
    }
    // matching answers bury each other
    const counts = new Map<number, number>();
    got.forEach((g) => { if (g.answer) counts.set(g.answer.rank, (counts.get(g.answer.rank) || 0) + 1); });
    const metres = got.map((g) => (g.answer && counts.get(g.answer.rank) === 1 ? g.answer.tier.depth : 0));
    metres.forEach((m, i) => { score[i] += m; });
    const bestI = metres.indexOf(Math.max(...metres));
    const lead = got[bestI];
    if (metres[bestI] > 0 && lead.answer) { sfx.dig(1); await shaft.dig(metres[bestI], { tier: lead.answer.tier, label: `${names[bestI]}: ${lead.answer.name}` }); sfx.gem(TIERS.indexOf(lead.answer.tier)); }
    else { sfx.miss(); shaft.bump(); }
    countUp($('.dval'), shaft.depth);
    line();
    const table = `${metres[bestI] > 0 ? `<p class="lead-line"><b style="color:${COLORS[bestI]}">${esc(names[bestI])}</b> dug deepest this round</p>` : '<p class="lead-line">Nobody struck anything this round</p>'}<ol class="ptable">${names.map((n, i) => {
      const g = got[i], dup = g.answer && counts.get(g.answer.rank)! > 1;
      const others = dup ? names.filter((_, j) => j !== i && got[j].answer?.rank === g.answer!.rank) : [];
      return `<li style="--c:${COLORS[i]}"><i></i><span class="pn">${esc(n)}</span>${gemSvg(dup ? null : g.answer?.tier ?? null, 20)}<b>${g.answer ? esc(g.answer.name) : '<i>no answer</i>'}</b><em>${dup ? `buried with ${esc(others.join(', '))}` : g.answer ? `${g.answer.tier.name} · +${metres[i]} m` : '0 m'}</em></li>`;
    }).join('')}</ol>`;
    await reveal(p, lead.answer ? lead : { typed: '', answer: null, exact: true }, metres[bestI], round * 13, round + 1 < PARTY_ROUNDS ? 'Next round' : 'Final standings', table);
  }
  sfx.fanfare();
  const rank = names.map((n, i) => ({ n, s: score[i], c: COLORS[i] })).sort((a, b) => b.s - a.s);
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-head"><span class="chip">Party</span><span class="step">Final standings</span></div>
    <div class="total"><b>${esc(rank[0].n)}</b><span>digs deepest with ${n0(rank[0].s)} m</span></div>
    <ol class="ptable final">${rank.map((x, i) => `<li style="--c:${x.c}"><i></i><span class="pn">${i + 1}. ${esc(x.n)}</span><b>${n0(x.s)} m</b></li>`).join('')}</ol>
    <div class="row"><button class="big go again" type="button">Play again</button><button class="big ghost home" type="button">Home</button></div>`;
  ui.querySelector('.stage')!.replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  confetti(COLORS[names.indexOf(rank[0].n)] ?? '#f3b52f');
  $('.again', card).addEventListener('click', () => { sfx.click(); party(names); });
  $('.home', card).addEventListener('click', () => { sfx.click(); home(); });
}

// ---- go --------------------------------------------------------------------------------------------
(window as unknown as { __deepcut: unknown }).__deepcut = { PROMPTS, TIERS, match, dailyPrompts, shaft, save: () => save };
home();
$('#loading')?.classList.add('done');
