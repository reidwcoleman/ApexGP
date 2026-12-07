// Deep Cut: an original "say what nobody else would" word game. Every prompt ("Name a fruit") has a list
// of what people say, most common first; the rarer your answer, the deeper you go. Two worlds with the
// same rules: the Mine (a drill robot digs, rare answers are rare gems) and the Sea (the robot fishes from
// a boat, rare answers hook rarer fish deeper down).
// Modes: the Daily (the same seven prompts for everyone, once a day, with a streak and a share card),
// Bottomless (prompts until three common answers or time-outs) and Party (pass one device around: the
// same prompt for everyone, matching answers score nothing).
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/lilita-one/latin-400.css';
import './ui.css';
import { Mine } from './mine.ts';
import { Sea } from './sea.ts';
import type { Scene } from './scene.ts';
import { Sfx } from './sfx.ts';
import {
  PROMPTS, TIERS, tierById, match, pct, dayNumber, dayKey, dailyPrompts, deepCuts, rng, DAILY,
  type Prompt, type Answer, type TierId,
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
const canvas = $<HTMLCanvasElement>('#shaft');
const sfx = new Sfx();
addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
addEventListener('keydown', () => sfx.unlock(), { capture: true });

// ---- the two worlds -------------------------------------------------------------------------------
type WorldId = 'mine' | 'sea';
interface Look { name: string; color: string; emoji: string; line: string }
interface World {
  id: WorldId; name: string; scene: Scene; verb: string; going: string; daily: string; tag: string; unitTitle: string;
  ranks: string[]; looks: Record<TierId, Look>; icon: (id: TierId | null, size?: number) => string;
}
function gemSvg(id: TierId | null, size = 28): string {
  if (!id) return `<svg class="gem miss" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="10" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="4 4"/></svg>`;
  const c = tierById(id).color;
  if (id === 'pebble') return `<svg class="gem" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="18" rx="12" ry="9" fill="${c}"/><ellipse cx="12" cy="14" rx="5" ry="3" fill="#fff" opacity=".35"/></svg>`;
  return `<svg class="gem" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 12 9 5h14l5 7-12 16z" fill="${c}"/><path d="M4 12 9 5l7 7z" fill="#fff" opacity=".5"/><path d="M16 12h12L16 28z" fill="#000" opacity=".18"/><path d="M9 5h14l-7 7z" fill="#fff" opacity=".25"/></svg>`;
}
function fishSvg(id: TierId | null, size = 28): string {
  const o = `<svg class="gem" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">`;
  switch (id) {
    case null: return `<svg class="gem miss" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4v14a5 5 0 1 1-6-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'pebble': return `${o}<path d="M9 6h8v12l9 3c3 1 3 6-1 6H8z" fill="#8b6a48"/><path d="M8 24h18v3H8z" fill="#5a4230"/><path d="M11 10h5M11 14h5" stroke="#e8d6ae" stroke-width="1.5"/></svg>`;
    case 'copper': return `${o}<ellipse cx="14" cy="16" rx="11" ry="4.6" fill="#a9c2d4"/><path d="M4 14.5c4-3 15-3 20 0" fill="#5f7f99"/><path d="M24 16l6-5v10z" fill="#7f9bb3"/><circle cx="8" cy="15.5" r="1.4" fill="#111"/></svg>`;
    case 'silver': return `${o}<ellipse cx="14" cy="16" rx="10" ry="7" fill="#ff8a2a"/><path d="M10 9.5v13M17 9.3v13.4" stroke="#fff" stroke-width="3"/><path d="M23 16l7-6v12z" fill="#ff8a2a"/><circle cx="8" cy="15" r="1.8" fill="#111"/></svg>`;
    case 'gold': return `${o}<ellipse cx="17" cy="17" rx="10" ry="4" fill="#3f76d6"/><path d="M1 16.5h8" stroke="#2a55a8" stroke-width="2" stroke-linecap="round"/><path d="M13 14l4-8 3 8z" fill="#2a55a8"/><path d="M26 17l5-6v12z" fill="#2a55a8"/><circle cx="10.5" cy="16.5" r="1.2" fill="#fff"/></svg>`;
    case 'emerald': return `${o}<circle cx="5" cy="6" r="4" fill="#b8fff0" opacity=".55"/><circle cx="5" cy="6" r="2" fill="#b8fff0"/><path d="M5 6c3 2 6 3 9 6" stroke="#2b4a4a" stroke-width="1.5" fill="none"/><circle cx="17" cy="18" r="9" fill="#2b4a4a"/><path d="M8 18l7 3-6 3z" fill="#0d1a1a"/><path d="M25 18l6-5v10z" fill="#2b4a4a"/><circle cx="14" cy="14" r="2" fill="#fff"/></svg>`;
    default: return `${o}<circle cx="16" cy="16" r="15" fill="#8fe6ff" opacity=".25"/><path d="M8 16c4-8 8 8 12 0s6-4 9-2" stroke="#2a6f9e" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M8 16c4-8 8 8 12 0s6-4 9-2" stroke="#8fe6ff" stroke-width="1.6" fill="none" stroke-linecap="round"/><ellipse cx="7" cy="16" rx="5" ry="3.6" fill="#2a6f9e"/><circle cx="5" cy="15" r="1.2" fill="#ffef8a"/><path d="M6 12l1-4 2 4zM9 12l1-4 2 4z" fill="#c9a6ff"/></svg>`;
  }
}
const mineLooks: Record<TierId, Look> = {
  pebble: { name: 'Pebble', color: '#a89b8c', emoji: '🪨', line: 'Everyone says that one.' },
  copper: { name: 'Copper', color: '#d0763c', emoji: '🟧', line: 'A common find.' },
  silver: { name: 'Silver', color: '#b8c4cf', emoji: '⬜', line: 'Not bad at all!' },
  gold: { name: 'Gold', color: '#f3b52f', emoji: '🟨', line: 'Rare stuff!' },
  emerald: { name: 'Emerald', color: '#2fbf71', emoji: '🟩', line: 'Hardly anyone says that!' },
  diamond: { name: 'Diamond', color: '#74d8ff', emoji: '💎', line: 'Nobody says that!' },
};
const seaLooks: Record<TierId, Look> = {
  pebble: { name: 'Old Boot', color: '#9a7b5a', emoji: '🥾', line: 'Everyone fishes that one out.' },
  copper: { name: 'Sardine', color: '#8fb0c8', emoji: '🐟', line: 'A little one.' },
  silver: { name: 'Clownfish', color: '#ff8a2a', emoji: '🐠', line: 'Nice catch!' },
  gold: { name: 'Swordfish', color: '#3f76d6', emoji: '🦈', line: 'A big one!' },
  emerald: { name: 'Anglerfish', color: '#2fcfa6', emoji: '🐡', line: 'Up from the dark!' },
  diamond: { name: 'Leviathan', color: '#7fdcff', emoji: '🐉', line: 'A legend of the deep!' },
};
const worlds: Record<WorldId, World> = {
  mine: {
    id: 'mine', name: 'The Mine', scene: new Mine(canvas), verb: 'Dig', going: 'Keep digging', daily: 'Daily Dig', unitTitle: 'deep today',
    tag: 'Say what nobody else would. The rarer your answer, the deeper you dig.',
    ranks: ['Topsoil tourist', 'Prospector', 'Seam finder', 'Deep driller', 'Core sampler'], looks: mineLooks, icon: gemSvg,
  },
  sea: {
    id: 'sea', name: 'The Sea', scene: new Sea(canvas), verb: 'Cast', going: 'Keep fishing', daily: 'Daily Cast', unitTitle: 'down today',
    tag: 'Say what nobody else would. The rarer your answer, the deeper the fish you hook.',
    ranks: ['Paddler', 'Angler', 'Deckhand', 'Deep-sea captain', 'Abyss legend'], looks: seaLooks, icon: fishSvg,
  },
};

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
  world: WorldId;
}
const KEY = 'deepcut.v1';
const fresh = (): Save => ({ days: {}, played: 0, streak: 0, bestStreak: 0, lastDone: 0, bestDaily: 0, bestBottomless: 0, gems: {}, finds: [], seen: [], party: [], intro: false, world: 'mine' });
let save: Save = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return fresh(); } })();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const qWorld = new URLSearchParams(location.search).get('world');
if (qWorld === 'sea' || qWorld === 'mine') save.world = qWorld;
let W: World = worlds[save.world] ?? worlds.mine;
let scene: Scene = W.scene;
scene.activate();

function setWorld(id: WorldId) {
  if (W.id === id) return;
  save.world = id; store();
  W.scene.active = false;
  W = worlds[id]; scene = W.scene;
  canvas.classList.remove('swap'); void canvas.offsetWidth; canvas.classList.add('swap');
  scene.activate();
  document.body.dataset.world = id;
  layout();
}
document.body.dataset.world = W.id;

function record(prompt: Prompt, a: Answer) {
  save.gems[a.tier.id] = (save.gems[a.tier.id] || 0) + 1;
  if (a.tier.id === 'emerald' || a.tier.id === 'diamond' || a.tier.id === 'gold') {
    save.finds.push({ prompt: prompt.text, answer: a.name, share: a.share, tier: a.tier.id, when: dayKey() });
    save.finds.sort((x, y) => x.share - y.share);
    save.finds = save.finds.slice(0, 12);
  }
}

// ---- little pieces ----------------------------------------------------------------------------------
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg>',
  stats: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l5 5M22 9l-5 5"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pickaxe: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 19C15 8 29 5 42 9c-8 1-19 5-27 13z" fill="#8d96a8" stroke="#2b1a0e" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 15l20 26" stroke="#2b1a0e" stroke-width="7" stroke-linecap="round"/><path d="M20 15l20 26" stroke="#c98a4a" stroke-width="3.5" stroke-linecap="round"/></svg>',
  rod: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 42L36 8" stroke="#2b1a0e" stroke-width="6" stroke-linecap="round"/><path d="M6 42L36 8" stroke="#c98a4a" stroke-width="3" stroke-linecap="round"/><path d="M36 8c4 6 4 14 4 20" stroke="#2b1a0e" stroke-width="1.6" fill="none"/><path d="M40 28v6a3 3 0 1 1-5-2" stroke="#2b1a0e" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="12" cy="36" r="4" fill="#ff6a3d" stroke="#2b1a0e" stroke-width="2"/></svg>',
  calendar: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="10" width="34" height="31" rx="6" fill="#fff6e6" stroke="#2b1a0e" stroke-width="3"/><path d="M7 19h34" stroke="#2b1a0e" stroke-width="3"/><path d="M16 6v8M32 6v8" stroke="#2b1a0e" stroke-width="3" stroke-linecap="round"/><path d="M17 30l5 5 9-10" stroke="#e2553a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  infinity: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 24c-4-6-8-9-12-9a9 9 0 0 0 0 18c4 0 8-3 12-9s8-9 12-9a9 9 0 0 1 0 18c-4 0-8-3-12-9z" fill="none" stroke="#2b1a0e" stroke-width="5"/><path d="M24 24c-4-6-8-9-12-9a9 9 0 0 0 0 18c4 0 8-3 12-9s8-9 12-9a9 9 0 0 1 0 18c-4 0-8-3-12-9z" fill="none" stroke="#f3b52f" stroke-width="2.2"/></svg>',
  party: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 42l10-30 18 18z" fill="#ff6a3d" stroke="#2b1a0e" stroke-width="3" stroke-linejoin="round"/><path d="M12 30l9 9M15 21l13 13" stroke="#ffd34d" stroke-width="3"/><circle cx="34" cy="10" r="3" fill="#2fbf71"/><circle cx="41" cy="20" r="2.5" fill="#74a8ff"/><circle cx="26" cy="7" r="2" fill="#c77dff"/><path d="M38 6l2 4M43 12l-4 1" stroke="#2b1a0e" stroke-width="2" stroke-linecap="round"/></svg>',
  life: (on: boolean) => on
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" fill="#ff5a4e" stroke="#2b1a0e" stroke-width="2"/><path d="M8 8.5a2 2 0 0 1 2-1" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z" fill="none" stroke="rgba(255,246,230,.55)" stroke-width="2" stroke-dasharray="3 3"/></svg>',
};
const logo = (sm = false) => `<h1 class="logo${sm ? ' sm' : ''}" aria-label="Deep Cut">${'Deep'.split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')} <b>${'Cut'.split('').map((c, i) => `<span style="--i:${i + 5}">${c}</span>`).join('')}</b></h1>`;
function topbar(mid = '') {
  return `<header class="bar">
    <button class="ib" data-act="exit" aria-label="Back">${ICON.back}</button>
    <div class="bar-mid">${mid}</div>
    <button class="ib" data-act="sound" aria-label="Sound">${sfx.on ? ICON.sound : ICON.mute}</button>
    <button class="ib" data-act="help" aria-label="How to play">${ICON.help}</button>
    <button class="ib" data-act="stats" aria-label="Your record">${ICON.stats}</button>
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
  const close = () => { s.classList.add('out'); setTimeout(() => s.remove(), 220); removeEventListener('keydown', key, true); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', key, true);
  s.addEventListener('click', (e) => { if (e.target === s || (e.target as HTMLElement).closest('.close')) close(); });
  requestAnimationFrame(() => s.classList.add('in'));
  return s;
}
function helpSheet() {
  sheet(`<h2>How to play</h2>
    <p class="lead">You get a prompt like <b>Name a fruit</b> and ${SECONDS} seconds. Say something true that <i>nobody else would</i>. The rarer the answer, the deeper you go.</p>
    <ul class="tiers">${TIERS.slice().reverse().map((t) => `<li style="--c:${W.looks[t.id].color}">${W.icon(t.id, 30)}<b>${W.looks[t.id].name}</b><span>${t.id === 'pebble' ? 'what most people say' : t.id === 'diamond' ? `under ${pct(TIERS[4].min)} of people` : `${pct(t.min)}+ of people`}</span><em>+${t.depth} m</em></li>`).join('')}</ul>
    <p>Spelling doesn't have to be perfect: typos and words spelled the way they sound still count. If an answer isn't on our list, try another while the clock runs.</p>
    <p><b>${W.daily}</b>: seven prompts, the same for everyone, new each day. <b>Bottomless</b>: keep going until ${PICKS} answers are the most common ones or run out of time. <b>Party</b>: pass the device around; players with the same answer score nothing.</p>
    <p class="muted">${PROMPTS.length} prompts and ${n0(PROMPTS.reduce((a, p) => a + p.answers.length, 0))} answers to find.</p>`);
}
function statsSheet() {
  const gems = TIERS.slice().reverse().map((t) => `<div class="case-cell" style="--c:${W.looks[t.id].color}">${W.icon(t.id, 34)}<b>${n0(save.gems[t.id] || 0)}</b><span>${W.looks[t.id].name}</span></div>`).join('');
  const finds = save.finds.length
    ? `<ol class="finds">${save.finds.map((f) => `<li>${W.icon(f.tier, 24)}<b>${esc(f.answer)}</b><span>${esc(f.prompt)}</span><em>${pct(f.share)}</em></li>`).join('')}</ol>`
    : '<p class="muted">Your rarest answers will be kept here.</p>';
  sheet(`<h2>Your record</h2>
    <div class="nums"><div><b>${save.played}</b><span>Dailies</span></div><div><b>${save.streak}</b><span>Streak</span></div><div><b>${save.bestStreak}</b><span>Best streak</span></div></div>
    <div class="nums"><div><b>${n0(save.bestDaily)} m</b><span>Deepest daily</span></div><div><b>${n0(save.bestBottomless)} m</b><span>Deepest bottomless</span></div></div>
    <h3>${W.id === 'sea' ? 'Catch log' : 'Gem case'}</h3><div class="case">${gems}</div>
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
  for (const w of Object.values(worlds)) { w.scene.colX = wide ? 0.25 : 0.5; w.scene.rowY = wide ? 0.5 : 0.8; }
}
addEventListener('resize', layout);
layout();
const stage = () => ui.querySelector('.stage')!;

// ---- asking one prompt ----------------------------------------------------------------------------
interface Asked { typed: string; answer: Answer | null; exact: boolean; secs: number }
const RING = 2 * Math.PI * 26;
/** shows the prompt with the clock and an input; resolves with what was given (answer null = out of time) */
function ask(p: Prompt, head: string, sub: string, opts: { taken?: Set<number> } = {}): Promise<Asked> {
  return new Promise((done) => {
    const card = document.createElement('section');
    card.className = 'card ask';
    card.innerHTML = `<div class="ask-top">
        <div><span class="chip">${esc(p.cat)}</span><span class="step">${head}</span></div>
        <div class="ring" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" class="track"/><circle cx="32" cy="32" r="26" class="left" stroke-dasharray="${RING}" stroke-dashoffset="0"/></svg><b>${SECONDS}</b></div>
      </div>
      <h1 class="prompt">${esc(p.text)}</h1>
      <form class="say" autocomplete="off">
        <input name="a" type="text" enterkeyhint="go" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" placeholder="Something nobody else would say" aria-label="Your answer" />
        <button type="submit" class="go">${W.verb}</button>
      </form>
      <p class="note" aria-live="polite">${sub}</p>`;
    stage().replaceChildren(card);
    const input = $<HTMLInputElement>('input', card), note = $('.note', card), arc = $('.ring .left', card), num = $('.ring b', card);
    requestAnimationFrame(() => { card.classList.add('in'); input.focus({ preventScroll: true }); });
    const t0 = performance.now();
    let lastSec = SECONDS, over = false;
    const tick = () => {
      if (over) return;
      const left = SECONDS - (performance.now() - t0) / 1000;
      const f = Math.max(0, left / SECONDS);
      arc.setAttribute('stroke-dashoffset', String(RING * (1 - f)));
      arc.style.stroke = f > 0.5 ? '#2fbf71' : f > 0.2 ? '#f3b52f' : '#e2553a';
      card.classList.toggle('hurry', left <= 5);
      const sec = Math.max(0, Math.ceil(left));
      if (sec < lastSec) { lastSec = sec; num.textContent = String(sec); if (sec <= 5 && sec > 0) sfx.tick(true); }
      if (left <= 0) { finish({ typed: input.value.trim(), answer: null, exact: false, secs: SECONDS }); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const finish = (r: Asked) => { over = true; input.blur(); card.classList.add('sent'); done(r); };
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
      if (!m) return nope(`<b>${esc(typed)}</b> isn't on our list. Try another!`);
      if (opts.taken?.has(m.answer.rank)) return nope(`You already found <b>${esc(m.answer.name)}</b>. Try another!`);
      sfx.submit();
      finish({ typed, answer: m.answer, exact: m.exact, secs: (performance.now() - t0) / 1000 });
    });
  });
}

/** the result card for one answer; resolves when the player moves on */
function reveal(p: Prompt, got: Asked, metres: number, seed: number, nextLabel: string, extra = ''): Promise<void> {
  return new Promise((done) => {
    const a = got.answer, id = a?.tier.id ?? null, look = id ? W.looks[id] : null;
    const top = p.answers.slice(0, 5);
    const cuts = deepCuts(p, 4, seed, a ?? undefined);
    const card = document.createElement('section');
    card.className = 'card reveal' + (id ? ' t-' + id : ' t-miss');
    card.style.setProperty('--tier', look?.color ?? '#8a7060');
    card.innerHTML = `<div class="ask-top"><div><span class="chip">${esc(p.cat)}</span><span class="step">${esc(p.text)}</span></div></div>
      <div class="hit">
        <div class="burst" aria-hidden="true"></div>
        <div class="hit-gem">${W.icon(id, 72)}</div>
        <div class="hit-txt">
          <span class="stamp">${look ? esc(look.name) + (TIERS.indexOf(a!.tier) >= 3 ? '!' : '') : 'Out of time'}</span>
          ${a ? `<h2>${esc(a.name)}</h2>${!got.exact && got.typed && norm2(got.typed) !== norm2(a.name) ? `<p class="read">You typed “${esc(got.typed)}”</p>` : ''}<p class="tier-line">${look!.line} <b>${pct(a.share)}</b> of people say this.</p>` : `<h2>${W.id === 'sea' ? 'The line came up empty' : "The drill didn't move"}</h2>`}
        </div>
        <div class="metres">+<span>0</span> m</div>
      </div>
      ${extra}
      <div class="board">
        <h3>Most people said</h3>
        <ol class="most">${top.map((x, i) => `<li class="${a && x.rank === a.rank ? 'me' : ''}" style="--d:${i}"><span class="bar" style="--w:${Math.min(100, x.share / top[0].share * 100)}%"></span><b>${esc(x.name)}</b><em>${pct(x.share)}</em></li>`).join('')}</ol>
        <h3>Rare ones you could have said</h3>
        <div class="cuts">${cuts.map((x, i) => `<span style="--d:${i}">${W.icon(x.tier.id, 18)}${esc(x.name)}</span>`).join('')}</div>
      </div>
      <button class="big go next" type="button">${nextLabel} <kbd>Enter</kbd></button>`;
    stage().replaceChildren(card);
    requestAnimationFrame(() => card.classList.add('in'));
    countUp($('.metres span', card), metres, 700, '');
    const btn = $('.next', card);
    const go = () => { removeEventListener('keydown', key); sfx.click(); done(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !document.querySelector('.sheet-wrap')) { e.preventDefault(); go(); } };
    // (a short pause so the Enter that sent the answer doesn't skip the reveal)
    setTimeout(() => { addEventListener('keydown', key); btn.focus({ preventScroll: true }); }, 450);
    btn.addEventListener('click', go, { once: true });
  });
}
const norm2 = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const metresFor = (a: Answer | null) => (a ? a.tier.depth : 0);
/** the world's descent for an answer, with its sounds */
async function goDown(got: Asked, label?: string) {
  const a = got.answer;
  if (!a) { sfx.miss(); scene.bump(); await wait(500); return; }
  const m = metresFor(a), lvl = TIERS.indexOf(a.tier), secs = calm ? 0.3 : Math.min(2.3, 0.75 + m / 400);
  if (W.id === 'sea') sfx.cast(secs); else sfx.dig(secs);
  await scene.descend(m, { id: a.tier.id, color: W.looks[a.tier.id].color, label: label ?? a.name });
  sfx.gem(lvl);
  if (lvl >= 3) confetti(W.looks[a.tier.id].color, lvl >= 5 ? 60 : lvl >= 4 ? 40 : 22);
}
function confetti(color: string, n = 30) {
  if (calm) return;
  const box = document.createElement('div');
  box.className = 'sparks';
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.style.setProperty('--x', `${(Math.random() - 0.5) * 640}px`);
    s.style.setProperty('--y', `${-80 - Math.random() * 380}px`);
    s.style.setProperty('--r', `${Math.random() * 900 - 450}deg`);
    s.style.background = [color, '#fff3d6', '#ffd34d', '#ff6a3d'][i % 4];
    s.style.animationDelay = `${Math.random() * 0.15}s`;
    if (i % 3 === 0) s.style.borderRadius = '50%';
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1800);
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
  scene.reset(true);
  document.body.dataset.screen = 'home';
  const n = dayNumber(), today = save.days[dayKey()];
  const done = today?.done, started = today && !today.done && today.turns.length > 0;
  ui.innerHTML = `${topbar()}
    <main class="stage home">
      <section class="title">
        ${logo()}
        <p class="tag">${W.tag}</p>
        <div class="worlds" role="tablist" aria-label="World">
          <button role="tab" class="world ${W.id === 'mine' ? 'on' : ''}" data-world="mine" aria-selected="${W.id === 'mine'}">${ICON.pickaxe}<span><b>The Mine</b><i>Dig for gems</i></span></button>
          <button role="tab" class="world ${W.id === 'sea' ? 'on' : ''}" data-world="sea" aria-selected="${W.id === 'sea'}">${ICON.rod}<span><b>The Sea</b><i>Fish the deep</i></span></button>
        </div>
      </section>
      <section class="card modes">
        <button class="mode daily" data-go="daily">
          <span class="mode-ic">${ICON.calendar}</span>
          <span class="mode-body">
            <span class="mode-k">Daily #${n}</span>
            <b>${done ? 'Done for today!' : started ? 'Finish today\'s ' + W.verb.toLowerCase() : W.daily}</b>
            <span class="mode-s">${done ? `${n0(today.depth)} m · next in <span class="cd">${untilTomorrow()}</span>` : started ? `${today.turns.length} of ${DAILY} answered` : `${DAILY} prompts, the same for everyone`}</span>
            ${done ? `<span class="mode-gems">${today.turns.map((t) => W.icon(t.t, 20)).join('')}</span>` : ''}
          </span>
          ${save.streak ? `<span class="flame" title="Streak">${save.streak}</span>` : ''}
        </button>
        <div class="mode-row">
          <button class="mode" data-go="bottomless"><span class="mode-ic">${ICON.infinity}</span><span class="mode-body"><b>Bottomless</b><span class="mode-s">${save.bestBottomless ? `Best ${n0(save.bestBottomless)} m` : 'How deep can you go?'}</span></span></button>
          <button class="mode" data-go="party"><span class="mode-ic">${ICON.party}</span><span class="mode-body"><b>Party</b><span class="mode-s">2 to 6 players</span></span></button>
        </div>
      </section>
    </main>`;
  ui.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => b.addEventListener('click', () => {
    sfx.unlock(); sfx.click();
    const g = b.dataset.go;
    if (g === 'daily') (done ? dailySummary() : daily());
    if (g === 'bottomless') bottomless();
    if (g === 'party') partySetup();
  }));
  ui.querySelectorAll<HTMLElement>('[data-world]').forEach((b) => b.addEventListener('click', () => {
    sfx.unlock();
    if (b.dataset.world === W.id) return;
    sfx.whoosh();
    setWorld(b.dataset.world as WorldId);
    home();
  }));
  if (done) clockTimer = window.setInterval(() => { const c = ui.querySelector('.cd'); if (c) c.textContent = untilTomorrow(); }, 30000);
  requestAnimationFrame(() => ui.querySelector('.modes')?.classList.add('in'));
  if (!save.intro) { save.intro = true; store(); setTimeout(helpSheet, 700); }
}

function playScreen(left: string) {
  ui.innerHTML = `${topbar(logo(true))}
    <div class="hud">${left}<div class="depth"><span class="dlabel">${W.id === 'sea' ? 'Line out' : 'Depth'}</span><b class="dval" data-v="0">0 m</b></div></div>
    <main class="stage"></main>`;
}

// ---- the daily ------------------------------------------------------------------------------------
async function daily() {
  clearInterval(clockTimer);
  const k = dayKey(), n = dayNumber(), prompts = dailyPrompts(n);
  const day: Day = save.days[k] ?? (save.days[k] = { n, turns: [], open: -1, done: false, depth: 0 });
  // (a prompt left open by leaving the page counts as out of time: no peeking at it and coming back)
  if (day.open === day.turns.length && day.turns.length < DAILY) day.turns.push({ p: prompts[day.turns.length].id, typed: '', a: null, t: null, s: 0, m: 0 });
  store();
  document.body.dataset.screen = 'play';
  exitTo = home;
  const slots = () => `<div class="slots">${prompts.map((_, i) => { const t = day.turns[i]; return `<span class="slot ${i === day.turns.length ? 'now' : ''} ${t ? 'got' : ''}">${t ? W.icon(t.t, 22) : `<i>${i + 1}</i>`}</span>`; }).join('')}</div>`;
  playScreen(slots());
  scene.reset(false);
  for (const t of day.turns) if (t.t) scene.jump(t.m, { id: t.t, color: W.looks[t.t].color, label: t.a! });
  countUp($('.dval'), day.depth, 10);
  while (day.turns.length < DAILY) {
    const i = day.turns.length, p = prompts[i];
    $('.slots').outerHTML = slots();
    day.open = i; store();
    const got = await ask(p, `${i + 1} of ${DAILY}`, 'Rare answers go deeper');
    const m = metresFor(got.answer);
    day.turns.push({ p: p.id, typed: got.typed, a: got.answer?.name ?? null, t: got.answer?.tier.id ?? null, s: got.answer?.share ?? 0, m });
    day.depth += m; day.open = -1;
    if (got.answer) record(p, got.answer);
    store();
    $('.slots').outerHTML = slots();
    await goDown(got);
    countUp($('.dval'), day.depth);
    await reveal(p, got, m, n * 31 + i, i + 1 < DAILY ? 'Next prompt' : 'See how you did');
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
  const row = day.turns.map((t) => (t.t ? W.looks[t.t].emoji : '⬛')).join('');
  return `Deep Cut ${W.id === 'sea' ? '🎣' : '⛏️'} Daily #${day.n}\n${row}\n${n0(day.depth)} m ${W.unitTitle}`;
}
async function dailySummary() {
  const k = dayKey(), day = save.days[k];
  if (!day) return home();
  const prompts = dailyPrompts(day.n);
  document.body.dataset.screen = 'play';
  exitTo = home;
  if (!ui.querySelector('.hud')) {
    playScreen('');
    scene.reset(false);
    for (const t of day.turns) if (t.t) scene.jump(t.m, { id: t.t, color: W.looks[t.t].color, label: t.a! });
  }
  countUp($('.dval'), day.depth, 10);
  const best = day.turns.filter((t) => t.t).sort((a, b) => a.s - b.s)[0];
  const r = day.depth >= 3000 ? 4 : day.depth >= 2200 ? 3 : day.depth >= 1500 ? 2 : day.depth >= 900 ? 1 : 0;
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Daily #${day.n}</span></div><span class="rank">${W.ranks[r]}</span></div>
    <div class="total"><b data-v="0">0 m</b><span>${W.unitTitle}</span></div>
    <div class="trophies">${day.turns.map((t, i) => `<span style="--d:${i}">${W.icon(t.t, 34)}</span>`).join('')}</div>
    <ol class="recap">${day.turns.map((t, i) => `<li style="--c:${t.t ? W.looks[t.t].color : '#bba'}">${W.icon(t.t, 24)}<span class="rp">${esc(prompts[i]?.text ?? '')}</span><b>${t.a ? esc(t.a) : '<i>no answer</i>'}</b><em>${t.t ? '+' + n0(t.m) + ' m' : '0 m'}</em></li>`).join('')}</ol>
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
  let picks = PICKS, depth = 0, count = 0, streak = 0;
  const r = rng(Date.now() & 0xffffffff);
  const lives = () => `<div class="lives" aria-label="${picks} lives left">${Array.from({ length: PICKS }, (_, i) => `<span class="${i < picks ? '' : 'lost'}">${ICON.life(i < picks)}</span>`).join('')}</div>`;
  playScreen(lives());
  scene.reset(false);
  const recent = new Set(save.seen);
  while (picks > 0) {
    let pool = PROMPTS.filter((p) => !recent.has(p.id));
    if (pool.length < 5) { recent.clear(); pool = PROMPTS; }
    const p = pool[Math.floor(r() * pool.length)];
    recent.add(p.id);
    save.seen = [...recent].slice(-120); store();
    count++;
    const got = await ask(p, `Prompt ${count}`, `A ${W.looks.pebble.name.toLowerCase()} or running out of time costs a life`);
    const m = metresFor(got.answer);
    depth += m;
    if (got.answer) record(p, got.answer);
    const lost = !got.answer || got.answer.tier.id === 'pebble';
    if (lost) { picks--; streak = 0; } else streak++;
    await goDown(got);
    countUp($('.dval'), depth);
    $('.lives').outerHTML = lives();
    if (lost) $('.lives').classList.add('hit');
    const extra = lost ? `<p class="snapped">${picks ? `Lost a life. ${picks} left.` : 'That was your last life!'}</p>` : streak >= 3 ? `<p class="hot">${streak} rare answers in a row!</p>` : '';
    await reveal(p, got, m, count * 17, picks ? W.going : 'Head back up', extra);
  }
  const best = depth > save.bestBottomless;
  save.bestBottomless = Math.max(save.bestBottomless, depth); store();
  if (best) { sfx.fanfare(); confetti('#f3b52f', 50); }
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

// ---- party ----------------------------------------------------------------------------------------
const COLORS = ['#f08a2e', '#2fbf71', '#4f8df5', '#e2553a', '#b36cf0', '#e0a91c'];
function partySetup() {
  clearInterval(clockTimer);
  document.body.dataset.screen = 'play';
  exitTo = home;
  const names = save.party.length >= 2 ? save.party.slice(0, 6) : ['', ''];
  ui.innerHTML = `${topbar(logo(true))}<main class="stage"></main>`;
  scene.reset(true);
  const card = document.createElement('section');
  card.className = 'card party';
  const draw = () => {
    card.innerHTML = `<div class="ask-top"><div><span class="chip">Party</span><span class="step">${PARTY_ROUNDS} rounds</span></div></div>
      <h1 class="prompt">Who's playing?</h1>
      <p class="muted">Pass the device around. Everyone answers the same prompt in secret. If two of you say the same thing, you both score nothing!</p>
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
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
}
function handOff(name: string, color: string, line: string): Promise<void> {
  return new Promise((done) => {
    const card = document.createElement('section');
    card.className = 'card pass';
    card.style.setProperty('--c', color);
    card.innerHTML = `<p class="muted">Pass the device to</p><h1 class="who">${esc(name)}</h1><p class="muted">${line}</p><button class="big go ready" type="button">I'm ready</button>`;
    stage().replaceChildren(card);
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
  scene.reset(false);
  const line = () => { $('.scoreline').innerHTML = names.map((n, i) => `<span style="--c:${COLORS[i]}"><i></i>${esc(n)} <b>${n0(score[i])}</b></span>`).join(''); };
  line();
  for (let round = 0; round < PARTY_ROUNDS; round++) {
    const p = order[round];
    const got: Asked[] = [];
    for (let i = 0; i < names.length; i++) {
      await handOff(names[i], COLORS[i], `Round ${round + 1} of ${PARTY_ROUNDS}. Everyone else, look away!`);
      got.push(await ask(p, `${esc(names[i])} · round ${round + 1}`, 'Answers stay secret until everyone has played'));
      await wait(350);
    }
    const counts = new Map<number, number>();
    got.forEach((g) => { if (g.answer) counts.set(g.answer.rank, (counts.get(g.answer.rank) || 0) + 1); });
    const metres = got.map((g) => (g.answer && counts.get(g.answer.rank) === 1 ? g.answer.tier.depth : 0));
    metres.forEach((m, i) => { score[i] += m; });
    const bestI = metres.indexOf(Math.max(...metres));
    const lead = got[bestI];
    if (metres[bestI] > 0 && lead.answer) await goDown(lead, `${names[bestI]}: ${lead.answer.name}`);
    else { sfx.miss(); scene.bump(); }
    countUp($('.dval'), scene.depth);
    line();
    const table = `${metres[bestI] > 0 ? `<p class="lead-line"><b style="color:${COLORS[bestI]}">${esc(names[bestI])}</b> wins the round!</p>` : '<p class="lead-line">Nobody scored this round</p>'}<ol class="ptable">${names.map((n, i) => {
      const g = got[i], dup = g.answer && counts.get(g.answer.rank)! > 1;
      const others = dup ? names.filter((_, j) => j !== i && got[j].answer?.rank === g.answer!.rank) : [];
      return `<li style="--c:${COLORS[i]}"><i></i><span class="pn">${esc(n)}</span>${W.icon(dup ? null : g.answer?.tier.id ?? null, 22)}<b>${g.answer ? esc(g.answer.name) : '<i>no answer</i>'}</b><em>${dup ? `same as ${esc(others.join(', '))}` : g.answer ? `${W.looks[g.answer.tier.id].name} · +${metres[i]} m` : '0 m'}</em></li>`;
    }).join('')}</ol>`;
    await reveal(p, lead.answer ? lead : { typed: '', answer: null, exact: true, secs: 0 }, metres[bestI], round * 13, round + 1 < PARTY_ROUNDS ? 'Next round' : 'Final standings', table);
  }
  sfx.fanfare();
  const rank = names.map((n, i) => ({ n, s: score[i], c: COLORS[i] })).sort((a, b) => b.s - a.s);
  const card = document.createElement('section');
  card.className = 'card summary';
  card.innerHTML = `<div class="ask-top"><div><span class="chip">Party</span></div><span class="rank">Final standings</span></div>
    <div class="total"><b style="color:${rank[0].c}">${esc(rank[0].n)}</b><span>wins with ${n0(rank[0].s)} m!</span></div>
    <ol class="ptable final">${rank.map((x, i) => `<li style="--c:${x.c}"><i></i><span class="pn">${['1st', '2nd', '3rd', '4th', '5th', '6th'][i]} ${esc(x.n)}</span><b>${n0(x.s)} m</b></li>`).join('')}</ol>
    <div class="row"><button class="big go again" type="button">Play again</button><button class="big ghost home" type="button">Home</button></div>`;
  stage().replaceChildren(card);
  requestAnimationFrame(() => card.classList.add('in'));
  confetti(rank[0].c, 60);
  $('.again', card).addEventListener('click', () => { sfx.click(); party(names); });
  $('.home', card).addEventListener('click', () => { sfx.click(); home(); });
}

// ---- go --------------------------------------------------------------------------------------------
(window as unknown as { __deepcut: unknown }).__deepcut = { PROMPTS, TIERS, match, dailyPrompts, worlds, scene: () => scene, setWorld, save: () => save };
home();
$('#loading')?.classList.add('done');
