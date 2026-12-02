// Far Afield: an original where-in-the-world game. You stand inside a real 360° street-level photo
// (Wikimedia Commons' Mapillary imports and Panoramax, CC BY-SA), look around, walk up the road, then drop a pin.
// Modes: Classic (five rounds: World, a region, or the Daily Trip everyone shares), Duel (health bars
// against a ladder of five rivals) and Country Streak (name the country, as many in a row as you
// can). Every point is XP; every country you're dropped in stamps your passport.
import '../core/perf';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-800.css';
import '@fontsource/lilita-one/latin-400.css';
import './ui.css';
import { Pano, type Arrow } from './pano.ts';
import { WorldMap, type LatLng, type Pair } from './map.ts';
import { Sfx } from './sfx.ts';
import { confetti, shake } from './fx.ts';
import { icon } from './icons.ts';
import { loadCountries, countryAt, type Country } from './countries.ts';
import { RoomHost, RoomGuest, COLORS, MAX_PLAYERS, type Member, type Msg, type Pin, type Settings } from './net.ts';
import { inviteLink } from '../core/invite';
import {
  REGIONS, WORLD_SCALE_KM, thumbOf, isPanoramax, RIVALS, DUEL_HP, duelMult, rivalGuess, levelOf, distanceKm, scoreFor, fmtKm, fmtCoord, pickRounds, rng, hashStr, todayKey,
  type Spot, type ModeId, type RegionId, type Rival,
} from './geo.ts';

const ROUNDS = 5;
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (v: number) => Math.round(v).toLocaleString('en-US');
const touch = matchMedia('(pointer: coarse)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- save

interface Save {
  best: Partial<Record<ModeId, number>>; daily: Record<string, number>; recent: (number | string)[]; timer: number; games: number;
  xp: number; stamps: Record<string, number>; ladder: number; streakBest: number; walk: boolean; seenHelp: boolean; name: string; move?: Move;
}
/** Walk (arrows), No moving (turn and zoom only), or No move, pan or zoom (one fixed view). */
type Move = 'walk' | 'still' | 'nmpz';
const moveOf = (): Move => save.move ?? (save.walk ? 'walk' : 'still');
const MOVE_NAMES: Record<Move, string> = { walk: 'Moving', still: 'No moving', nmpz: 'No move, pan or zoom' };
const SKEY = 'farafield.v1';
function readSave(): Save {
  const d: Save = { best: {}, daily: {}, recent: [], timer: 0, games: 0, xp: 0, stamps: {}, ladder: 0, streakBest: 0, walk: true, seenHelp: false, name: '' };
  try { return { ...d, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return d; }
}
const save = readSave();
const persist = () => localStorage.setItem(SKEY, JSON.stringify(save));

// ---------------------------------------------------------------- shared

const ui = $('#ui');
const pano = new Pano($<HTMLCanvasElement>('#gl'));
const map = new WorldMap();
const sfx = new Sfx();
addEventListener('pointerdown', () => sfx.unlock(), { once: true });
addEventListener('keydown', () => sfx.unlock(), { once: true });
const step = (t: string, p: number) => { $('#loading .lstep').textContent = t; $('#loading .lbar b').style.width = p * 100 + '%'; };

let pool: Spot[] = [];
const url = (p: string) => `${import.meta.env.BASE_URL}farafield/${p}`;

interface Walk { start: number; steps: { u: string | null; lat: number; lng: number; h: number | null }[] }
const walks = new Map<number | string, Promise<Walk | null>>();
function walkOf(spot: Spot): Promise<Walk | null> {
  if (!spot.w) return Promise.resolve(null);
  let p = walks.get(spot.id);
  if (!p) {
    p = fetch(url(`walk/${spot.id}.json`)).then((r) => (r.ok ? r.json() : null)).then((w: Walk | null) => (w && w.steps.length > 1 ? w : null)).catch(() => null);
    walks.set(spot.id, p);
  }
  return p;
}

async function boot() {
  step('Unfolding the map', 0.3);
  try {
    pool = await (await fetch(url('locations.json'))).json();
  } catch (e) {
    $('#loading .lerr').textContent = 'Could not load the places list. ' + String(e);
    return;
  }
  step('Finding somewhere to stand', 0.7);
  const bg = pool[Math.floor(Math.random() * pool.length)];
  try { await Promise.race([pano.show(bg.url, { spin: 2.2 }), wait(6000)]); } catch { /* fine */ }
  step('Ready', 1);
  $('#loading').classList.add('done');
  // an invite link (?ff=CODE) opens the room straight away
  const code = new URLSearchParams(location.search).get('ff');
  // (dev only: ?host=CODE opens a room with that code, so a test can join it)
  const testHost = import.meta.env.DEV && new URLSearchParams(location.search).get('host');
  const ch = new URLSearchParams(location.search).get('ch');
  const chal = ch ? readChallenge(ch) : null;
  if (testHost) { friends(); hostRoom(save.name || 'Host', (e) => console.warn(e), testHost.toUpperCase()); }
  else if (code) friends(code.toUpperCase());
  else if (chal) challengeIntro(chal);
  else title();
}

function modeName(m: ModeId) {
  return m === 'world' ? 'World' : m === 'daily' ? 'Daily Trip' : m === 'duel' ? 'Duel' : m === 'streak' ? 'Country Streak' : REGIONS[m].name;
}
const countryCount = () => new Set(pool.map((s) => s.country)).size;

// ---------------------------------------------------------------- title

function title() {
  pano.enabled = false;
  pano.setArrows([]);
  pano.setSpin(2.2);
  ui.innerHTML = '';
  const today = todayKey();
  const dailyDone = save.daily[today];
  const counts = new Map<RegionId, number>();
  for (const s of pool) counts.set(s.region, (counts.get(s.region) ?? 0) + 1);
  const regions = (Object.keys(REGIONS) as RegionId[]).filter((r) => (counts.get(r) ?? 0) >= 12);
  const lv = levelOf(save.xp);
  const stamps = Object.keys(save.stamps).length;
  const rival = RIVALS[Math.min(save.ladder, RIVALS.length - 1)];
  const champ = save.ladder >= RIVALS.length;
  const best = (m: ModeId) => (save.best[m] ? `Best ${n0(save.best[m]!)}` : 'Not played yet');
  const date = new Date();
  const el = h(`
    <section class="ff-title">
      <div class="ff-veil"></div>
      <header class="ff-tbar">
        <a class="ff-ibtn dark" href="./play.html" aria-label="Back to games" title="Back to games">${icon('back')}</a>
        <div class="ff-spacer"></div>
        <button class="ff-pillbtn" data-go="passport" title="Your passport">${icon('book')}<b class="num">${stamps}<em>/${countryCount()}</em></b><span>Passport</span></button>
        <button class="ff-ibtn dark" data-go="settings" aria-label="Settings" title="Settings">${icon('gear')}</button>
      </header>
      <div class="ff-tcol">
        <h1 class="ff-logo"><span>Far</span><span>Afield</span></h1>
        <p class="ff-tag">Wake up somewhere on Earth. Look around, walk the road, then drop a pin.</p>
        <div class="ff-me" title="${n0(save.xp)} XP in total">
          <div class="ff-lv num">${lv.level}</div>
          <div class="ff-lvtext"><div><b>${lv.title}</b><small class="num">${n0(lv.into)} / ${n0(lv.need)} XP</small></div><div class="ff-xpbar"><i style="width:${Math.max(2, (lv.into / lv.need) * 100)}%"></i></div></div>
        </div>
        <button class="ff-daily" data-mode="daily">
          <span class="ff-stamp"><small>${date.toLocaleDateString('en-US', { month: 'short' })}</small><b>${date.getDate()}</b></span>
          <span class="ff-dtext"><small>Today's trip</small><b>Daily Trip</b><span>${dailyDone !== undefined ? `You scored <b class="num">${n0(dailyDone)}</b>. New places tomorrow.` : 'Five places, the same for everyone'}</span></span>
          <span class="ff-go">${dailyDone !== undefined ? 'Replay' : 'Play'}${icon('arrow')}</span>
        </button>
        <div class="ff-big3">
          <button class="ff-card" data-go="classic" style="--c:#f4c542">
            <span class="ff-cico">${icon('globe')}</span><b>Classic</b><small>Five places, up to 25,000</small><em>${best('world')}</em>
          </button>
          <button class="ff-card" data-mode="duel" style="--c:${rival.color}">
            <span class="ff-cico">${icon('duel')}</span><b>Duel</b><small>${champ ? 'Ladder cleared' : `Next: ${esc(rival.name)}`}</small>
            <span class="ff-ladder" aria-label="${save.ladder} of ${RIVALS.length} rivals beaten">${RIVALS.map((r, i) => `<i class="${i < save.ladder ? 'won' : i === save.ladder ? 'next' : ''}" style="--c:${r.color}"></i>`).join('')}</span>
          </button>
          <button class="ff-card" data-mode="streak" style="--c:#e2553a">
            <span class="ff-cico">${icon('flame')}</span><b>Country Streak</b><small>Name the country</small><em>${save.streakBest ? `Best ${save.streakBest} in a row` : 'No streak yet'}</em>
          </button>
        </div>
        <button class="ff-friends" data-go="friends">
          <span class="ff-cico">${icon('users')}</span>
          <span class="ff-dtext"><b>Play with friends</b><span>Make a room, send the link, race to the same places</span></span>
          ${icon('arrow')}
        </button>
      </div>
      <div class="ff-modal ff-regionmodal" hidden><div class="ff-regions">
          <div class="ff-rhead"><div><b>Classic</b><span>Where could you land?</span></div><button class="ff-ibtn ff-rclose" aria-label="Close" title="Close">${icon('x')}</button></div>
          <button class="ff-mode" data-mode="world"><b>World</b><small>Anywhere at all</small><em>${best('world')}</em></button>
          ${regions.map((r) => `<button class="ff-mode" data-mode="${r}"><b>${REGIONS[r].name}</b><small>${REGIONS[r].blurb}</small><em>${best(r)}</em></button>`).join('')}
        </div></div>
      <div class="ff-pop" hidden>
        <div class="ff-poprow"><span>${icon('clock')}Round timer</span>
          <div class="ff-seg" role="radiogroup" aria-label="Round timer">
            ${[0, 120, 60, 30].map((t) => `<button role="radio" aria-checked="${save.timer === t}" data-t="${t}" class="${save.timer === t ? 'on' : ''}">${t === 0 ? 'Off' : t >= 60 ? t / 60 + ' min' : t + ' s'}</button>`).join('')}
          </div>
        </div>
        <div class="ff-poprow"><span>${icon('steps')}Moving</span>
          <div class="ff-seg ff-walkseg" role="radiogroup" aria-label="Moving">${(['walk', 'still', 'nmpz'] as Move[]).map((m) => `<button role="radio" data-w="${m}" aria-checked="${moveOf() === m}" class="${moveOf() === m ? 'on' : ''}" title="${MOVE_NAMES[m]}">${m === 'walk' ? 'Walk' : m === 'still' ? 'No move' : 'NMPZ'}</button>`).join('')}</div>
        </div>
        <div class="ff-poprow"><span>${icon(sfx.on ? 'sound' : 'mute')}Sound</span>
          <div class="ff-seg ff-soundseg" role="radiogroup" aria-label="Sound"><button data-s="1" class="${sfx.on ? 'on' : ''}">On</button><button data-s="0" class="${sfx.on ? '' : 'on'}">Off</button></div>
        </div>
      </div>
    </section>`);
  ui.append(el);
  el.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { sfx.click(); start(b.dataset.mode as ModeId); }));
  const regionsEl = $('.ff-regionmodal', el);
  $('[data-go="classic"]', el).addEventListener('click', () => { sfx.click(); regionsEl.hidden = false; });
  $('.ff-rclose', el).addEventListener('click', () => { sfx.click(); regionsEl.hidden = true; });
  regionsEl.addEventListener('click', (e) => { if (e.target === regionsEl) regionsEl.hidden = true; });
  addEventListener('keydown', function esc(e) { if (!el.isConnected) return removeEventListener('keydown', esc); if (e.key === 'Escape') regionsEl.hidden = true; });
  $('[data-go="passport"]', el).addEventListener('click', () => { sfx.click(); passport(); });
  $('[data-go="friends"]', el).addEventListener('click', () => { sfx.click(); friends(); });
  const pop = $('.ff-pop', el), gear = $('[data-go="settings"]', el);
  gear.addEventListener('click', (e) => { e.stopPropagation(); sfx.click(); pop.hidden = !pop.hidden; gear.classList.toggle('on', !pop.hidden); });
  el.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target as Node)) { pop.hidden = true; gear.classList.remove('on'); } });
  const seg = (sel: string, on: (b: HTMLButtonElement) => void) => el.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => b.addEventListener('click', () => {
    on(b); persist(); sfx.click();
    el.querySelectorAll<HTMLButtonElement>(sel).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
  }));
  seg('.ff-seg button[data-t]', (b) => { save.timer = Number(b.dataset.t); });
  seg('.ff-walkseg button', (b) => { save.move = b.dataset.w as Move; save.walk = save.move === 'walk'; });
  seg('.ff-soundseg button', (b) => { sfx.setOn(b.dataset.s === '1'); });
}

async function start(mode: ModeId) {
  if (mode === 'duel') return duel();
  if (mode === 'streak') return streak();
  return classic(mode);
}

// ---------------------------------------------------------------- one round

interface RoundOpts {
  spot: Spot;
  chips: string; // HUD chips html
  view: 'world' | RegionId;
  timer: number; // seconds, 0 = none
  rival?: Rival; // duel: the rival "guesses" after a while, then you have 15 s
  countryPick?: Country[]; // streak: the pin picks a country
  next?: Spot; // warm this one
  label?: string; // the big intro word ("Round 2")
  kicker?: string; // the small line above it (the mode)
  deadline?: number; // performance.now() when the round ends, whatever the load time (rooms)
  move?: Move; // how the player may move (default: the setting)
  ctl?: RoundCtl; // a room with friends drives the round from outside
}
/** Handles a friends' room uses on a round that is on screen. */
interface RoundCtl {
  /** end the round now (sends the pin as it is) */
  end?: () => void;
  /** cut the time left to `secs`, with a note at the top */
  hurry?: (secs: number, note: string) => void;
  /** redraw the HUD chips */
  chips?: (html: string) => void;
}
interface Guess { guess: LatLng | null; secs: number; picked?: Country | null }

function roundScreen(o: RoundOpts): Promise<Guess> {
  return new Promise((resolve, reject) => {
    const spot = o.spot;
    ui.innerHTML = '';
    const el = h(`
      <section class="ff-play">
        <div class="ff-top">
          <button class="ff-ibtn dark ff-quit" aria-label="Leave this game" title="Leave">${icon('x')}</button>
          <div class="ff-spacer"></div>
          <div class="ff-timer num" hidden>${icon('clock')}<b>0:00</b></div>
          <div class="ff-hud">${o.chips}</div>
        </div>
        <div class="ff-ctrls">
          <button class="ff-dial" hidden aria-label="Face north" title="Face north (N)"><svg viewBox="0 0 48 48" aria-hidden="true"><g class="rose"><path d="M24 5 30 24H18z" fill="#e2553a"/><path d="M24 43 18 24h12z" fill="#fbf6ea"/><circle cx="24" cy="24" r="3" fill="#17352b"/></g></svg><b>N</b></button>
          <div class="ff-cgroup ff-zoombtns"><button data-z="in" aria-label="Zoom in" title="Zoom in (+)">${icon('plus')}</button><button data-z="out" aria-label="Zoom out" title="Zoom out (−)">${icon('minus')}</button></div>
          <div class="ff-cgroup ff-walkbtns" hidden><button class="ff-undo" aria-label="Undo a step" title="Undo a step (Z)" disabled>${icon('undo')}</button><button class="ff-home" aria-label="Back to the start" title="Back to the start (R)" disabled>${icon('flag')}<em class="num ff-steps"></em></button></div>
        </div>
        <div class="ff-film" hidden><button class="ff-filmbtn" aria-expanded="false">${icon('photos')}<span>Photos here</span><b class="num"></b></button><div class="ff-filmrow"></div></div>
        <div class="ff-rivalnote" hidden></div>
        <div class="ff-hint">${hintFor(o.move ?? moveOf())}</div>
        <div class="ff-mapcard">
          <div class="ff-mapslot"></div>
          <div class="ff-mapbar">
            <button class="ff-pinlock" aria-label="Keep the map open" title="Keep the map open (M)">${icon('pin')}</button>
            <button class="ff-mapsize" aria-label="Full-size map" title="Full-size map (F)">${icon('expand')}</button>
            <button class="ff-guess" disabled>${o.countryPick ? 'Tap a country' : 'Drop a pin on the map'}</button>
          </div>
        </div>
        <button class="ff-mapfab">${icon('map')}<span>${o.countryPick ? 'Pick country' : 'Map'}</span></button>
        <div class="ff-loadveil"><div class="ff-intro"><small>${esc(o.kicker ?? 'Far Afield')}</small><b>${esc(o.label ?? 'Somewhere…')}</b><span class="ff-dots"><i></i><i></i><i></i></span></div></div>
      </section>`);
    ui.append(el);
    const card = $('.ff-mapcard', el), slot = $('.ff-mapslot', el), guessBtn = $<HTMLButtonElement>('.ff-guess', el);
    slot.append(map.el);
    map.clear();
    map.interactive = true;
    if (o.view !== 'world') { const b = REGIONS[o.view].box; map.fit([{ lat: b[0], lng: b[1] }, { lat: b[2], lng: b[3] }], 8, false); }
    else map.fit([], 0, false);
    if (localStorage.getItem('farafield.mapPinned') === '1') card.classList.add('pinned');
    $('.ff-pinlock', el).classList.toggle('on', card.classList.contains('pinned'));
    let done = false, t0 = 0, timerId = 0, picked: Country | null = null;
    const ready = () => !!map.pin && (!o.countryPick || !!picked);
    map.onPin = (ll) => {
      sfx.pin();
      if (o.countryPick) {
        picked = countryAt(o.countryPick, ll.lat, ll.lng);
        map.shade(picked ? [{ rings: picked.rings, fill: 'rgba(226, 85, 58, 0.28)', stroke: '#e2553a' }] : []);
        guessBtn.textContent = picked ? `Guess ${picked.name}` : 'That’s the sea. Tap a country';
      } else guessBtn.textContent = 'Guess';
      guessBtn.disabled = !ready();
    };
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(timerId);
      cleanup();
      sfx.guess();
      card.classList.remove('full');
      resolve({ guess: map.pin, secs: (performance.now() - t0) / 1000, picked });
    };
    guessBtn.addEventListener('click', () => { if (ready()) finish(); });
    let end = o.deadline ?? Infinity;
    if (o.ctl) {
      o.ctl.end = () => finish();
      o.ctl.chips = (html) => { const hud = $('.ff-hud', el); if (hud) hud.innerHTML = html; };
      o.ctl.hurry = (secs, note) => {
        end = Math.min(end, performance.now() + secs * 1000);
        const n = $('.ff-rivalnote', el);
        n.hidden = false;
        n.innerHTML = note;
        sfx.warn();
      };
    }
    const sizeBtn = $('.ff-mapsize', el);
    const setFull = (on: boolean) => {
      card.classList.toggle('full', on);
      sizeBtn.innerHTML = icon(on ? 'shrink' : 'expand');
      sizeBtn.setAttribute('aria-label', on ? 'Smaller map' : 'Full-size map');
      sizeBtn.title = on ? 'Smaller map (F)' : 'Full-size map (F)';
      map.invalidate();
      // (nothing pinned yet: reframe for the new size once the card has grown)
      if (!map.pin && o.view === 'world') setTimeout(() => map.fit([], 0, true), 280);
    };
    sizeBtn.addEventListener('click', () => { sfx.click(); setFull(!card.classList.contains('full')); });
    $('.ff-pinlock', el).addEventListener('click', (e) => {
      const on = card.classList.toggle('pinned');
      (e.currentTarget as HTMLElement).classList.toggle('on', on);
      localStorage.setItem('farafield.mapPinned', on ? '1' : '0');
      map.invalidate();
    });
    let leaveT = 0;
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(leaveT); const grew = !card.classList.contains('big') && !card.classList.contains('pinned'); card.classList.add('big'); if (grew && !map.pin && o.view === 'world') setTimeout(() => map.fit([], 0, true), 260); } });
    card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') leaveT = window.setTimeout(() => card.classList.remove('big'), 650); });
    $('.ff-mapfab', el).addEventListener('click', () => { card.classList.add('sheet'); sfx.click(); if (!map.pin && o.view === 'world') setTimeout(() => map.fit([], 0, true), 320); });
    const closeSheet = h(`<button class="ff-sheetclose" aria-label="Back to the view">${icon('back')}<span>Back to the view</span></button>`);
    card.prepend(closeSheet);
    closeSheet.addEventListener('click', () => card.classList.remove('sheet'));
    $('.ff-quit', el).addEventListener('click', () => {
      const d = h(`<div class="ff-modal"><div class="ff-mbox"><b>Leave?</b><p>This game won't be saved.</p><div><button class="ff-btn ghost">Keep playing</button><button class="ff-btn">Leave</button></div></div></div>`);
      el.append(d);
      d.querySelector('.ghost')!.addEventListener('click', () => d.remove());
      d.querySelectorAll('.ff-btn')[1].addEventListener('click', () => { done = true; clearInterval(timerId); cleanup(); reject('quit'); });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') { if (ready()) { e.preventDefault(); finish(); } }
      else if (e.key === 'm' || e.key === 'M') { card.classList.toggle('pinned'); map.invalidate(); }
      else if (e.key === 'n' || e.key === 'N') pano.face(0);
      else if (e.key === 'f' || e.key === 'F') setFull(!card.classList.contains('full'));
      else if (e.key === 'Escape' && card.classList.contains('full')) setFull(false);
    };
    addEventListener('keydown', onKey);
    const cleanup = () => { removeEventListener('keydown', onKey); pano.onView = undefined; pano.setArrows([]); pano.frozen = false; };
    const move = o.move ?? moveOf();
    pano.frozen = move === 'nmpz';
    $('.ff-zoombtns', el).hidden = move === 'nmpz';
    el.querySelectorAll<HTMLButtonElement>('.ff-zoombtns button').forEach((b) => b.addEventListener('click', () => pano.zoomBy(b.dataset.z === 'in' ? 0.75 : 1.33)));

    // the compass: a needle that turns with the view; click it to face north
    const dial = $('.ff-dial', el), rose = $('.rose', dial) as unknown as SVGGElement;
    dial.addEventListener('click', () => { pano.face(0); sfx.click(); });

    // walking: the photo's sequence, a step at a time
    let walk: Walk | null = null, at = 0;
    const trail: number[] = []; // where you were, for Undo
    const stepsEl = $('.ff-steps', el), walkHud = $('.ff-walkbtns', el), undoBtn = $<HTMLButtonElement>('.ff-undo', el), homeBtn = $<HTMLButtonElement>('.ff-home', el);
    const placeArrows = () => {
      if (!walk) return;
      const here = walk.steps[at];
      const list: Arrow[] = [];
      for (const j of [at - 1, at + 1]) {
        const s = walk.steps[j];
        if (!s) continue;
        list.push({ bearing: bearingTo(here, s), go: () => goTo(j) });
      }
      pano.setArrows(list);
      const moved = Math.abs(at - walk.start);
      stepsEl.textContent = moved ? String(moved) : '';
      homeBtn.disabled = !moved;
      undoBtn.disabled = !trail.length;
      filmRow.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === at));
      filmRow.querySelector<HTMLElement>('button.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    };
    // every photo along this street, to jump between
    const film = $('.ff-film', el), filmRow = $('.ff-filmrow', el), filmBtn = $('.ff-filmbtn', el);
    const buildFilm = (w: Walk) => {
      film.hidden = false;
      $('b', filmBtn).textContent = String(w.steps.length);
      filmRow.innerHTML = w.steps.map((s, k) => `<button class="${k === w.start ? 'start' : ''}" aria-label="Photo ${k + 1} of ${w.steps.length}" data-k="${k}"><img alt="" loading="lazy" decoding="async" src="${esc(thumbOf(s.u ?? spot.url, 330))}" onerror="this.style.visibility='hidden'">${k === w.start ? `<i>${icon('flag')}</i>` : ''}</button>`).join('');
      filmRow.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.k))));
      if (localStorage.getItem('farafield.film') === '1') film.classList.add('open');
      filmBtn.setAttribute('aria-expanded', String(film.classList.contains('open')));
    };
    filmBtn.addEventListener('click', () => {
      const on = film.classList.toggle('open');
      filmBtn.setAttribute('aria-expanded', String(on));
      localStorage.setItem('farafield.film', on ? '1' : '0');
      sfx.click();
      if (on) filmRow.querySelector<HTMLElement>('button.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    let busy = false;
    const goTo = async (j: number, undo = false) => {
      if (!walk || busy || done || j === at) return;
      busy = true;
      const s = walk.steps[j];
      const dir = j >= at ? 1 : -1;
      sfx.step();
      pano.kick();
      const from = walk.steps[at];
      try {
        await pano.show(s.u ?? spot.url, { heading: s.h, walk: true, bearing: bearingTo(from, s) });
        if (!undo) trail.push(at);
        at = j;
        placeArrows();
      } catch { /* that frame would not load: stay */ }
      busy = false;
      // warm the next frame along
      const ahead = walk?.steps[j + dir];
      if (ahead?.u) pano.warm(ahead.u);
    };
    homeBtn.addEventListener('click', () => { if (walk) { trail.length = 0; goTo(walk.start, true); } });
    const undo = () => { const j = trail.pop(); if (j !== undefined) goTo(j, true); else sfx.warn(); };
    undoBtn.addEventListener('click', undo);
    addEventListener('keydown', function keys(e) {
      if (!el.isConnected) return removeEventListener('keydown', keys);
      if (done || !walk || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') { e.preventDefault(); undo(); }
      else if (e.key === 'r' || e.key === 'R') homeBtn.click();
    });

    pano.enabled = false;
    const walkP = move === 'walk' ? walkOf(spot) : Promise.resolve(null);
    Promise.all([pano.show(spot.url), walkP]).then(async ([, w]) => {
      const startStep = w?.steps[w.start];
      if (w && startStep) {
        walk = w; at = w.start;
        pano.heading = startStep.h;
        // start looking along the street, towards a step there is (one way or the other), so the road and
        // its arrows are in view
        const ways = [w.steps[at - 1], w.steps[at + 1]].filter(Boolean);
        if (startStep.h !== null && ways.length) pano.lookToward(bearingTo(startStep, ways[Math.floor(Math.random() * ways.length)]) + (Math.random() - 0.5) * 40);
        buildFilm(w);
        placeArrows();
        walkHud.hidden = false;
        for (const j of [at - 1, at + 1]) { const u = w.steps[j]?.u; if (u) pano.warm(u); }
      }
      if (pano.heading !== null) {
        dial.hidden = false;
        pano.onView = (hd) => { if (hd !== null) rose.style.transform = `rotate(${-hd}deg)`; };
      }
      $('.ff-loadveil', el).classList.add('gone');
      if (!save.seenHelp) {
        save.seenHelp = true; persist();
        const help = h(`<div class="ff-modal ff-help"><div class="ff-mbox">
          <b>Where on Earth are you?</b>
          <ol>
            <li><i class="d">${icon('compass')}</i><span><u>Look around.</u> ${touch ? 'Drag' : 'Drag (or A / D)'} to turn, ${touch ? 'pinch' : 'scroll'} to zoom in on signs.</span></li>
            <li><i class="w">${icon('steps')}</i><span><u>Walk.</u> ${touch ? 'Tap' : 'Click'} the road or its arrows${touch ? '' : ' (or press W)'} to go up the street. Undo a step with ${touch ? 'the back button' : 'Z'}.</span></li>
            <li><i class="c">${icon('flag')}</i><span><u>Read the clues.</u> Which side cars drive on, the road lines, the language on signs, plants, poles, the sun.</span></li>
            <li><i class="p">${icon('pin')}</i><span><u>Pin it.</u> Open the map, drop a pin, press Guess. Closer means more points.</span></li>
          </ol>
          <div><button class="ff-btn">Let's go</button></div></div></div>`);
        el.append(help);
        help.querySelector('.ff-btn')!.addEventListener('click', () => { sfx.click(); help.remove(); });
      }
      pano.enabled = true;
      pano.resetFirstLook();
      pano.onFirstLook = () => $('.ff-hint', el)?.classList.add('gone');
      t0 = performance.now();
      if (o.next) pano.warm(o.next.url);
      const tEl = $('.ff-timer', el);
      if (o.timer > 0) end = Math.min(end, performance.now() + o.timer * 1000);
      const rivalAt = o.rival ? performance.now() + (o.rival.thinkSecs[0] + Math.random() * (o.rival.thinkSecs[1] - o.rival.thinkSecs[0])) * 1000 : Infinity;
      let rivalIn = false;
      const paint = () => {
        const now = performance.now();
        if (!rivalIn && now >= rivalAt && o.rival) {
          rivalIn = true;
          end = Math.min(end, now + 15000);
          const note = $('.ff-rivalnote', el);
          note.hidden = false;
          note.style.setProperty('--rc', o.rival.color);
          note.innerHTML = `<span class="ff-av" style="--c:${o.rival.color}">${o.rival.name[0]}</span><b>${esc(o.rival.name)} has guessed!</b><small>15 seconds left</small>`;
          sfx.warn();
        }
        if (end === Infinity) return;
        tEl.hidden = false;
        const left = Math.max(0, Math.ceil((end - now) / 1000));
        tEl.querySelector('b')!.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        tEl.classList.toggle('low', left <= 10);
        if (left <= 5 && left > 0) sfx.warn();
        if (left <= 0) finish();
      };
      paint();
      timerId = window.setInterval(paint, 250);
    }).catch((e) => { if (!done) { done = true; cleanup(); reject(e); } });
  });
}

function hintFor(m: Move) {
  if (m === 'nmpz') return 'One view, no turning: read what you can see';
  if (m === 'still') return touch ? 'Drag to look · pinch to zoom' : 'Drag to look around · scroll to zoom';
  return touch ? 'Drag to look · tap the road to walk' : 'Drag to look · click the road (or W) to walk · Z undoes a step';
}

function bearingTo(a: LatLng, b: LatLng) {
  const R = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * R) * Math.cos(b.lat * R);
  const x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lng - a.lng) * R);
  return (Math.atan2(y, x) / R + 360) % 360;
}

/** Play a round, swapping in another place if this one's photo will not load. */
async function playSafe(o: RoundOpts, spare: () => Spot | undefined): Promise<{ g: Guess; spot: Spot }> {
  for (;;) {
    try { return { g: await roundScreen(o), spot: o.spot }; }
    catch (e) {
      if (e === 'quit') throw e;
      console.warn('[farafield] skipping a place that failed to load', o.spot.page, e);
      const alt = spare();
      if (!alt) throw e;
      o = { ...o, spot: alt };
    }
  }
}

// ---------------------------------------------------------------- after a round: XP and stamps

function award(spot: Spot, points: number) {
  save.xp += points;
  const had = save.stamps[spot.country];
  const isNew = had === undefined;
  if (isNew || points > had) save.stamps[spot.country] = points;
  persist();
  return isNew;
}

function credit(s: Spot) {
  const from = isPanoramax(s.url) ? 'Panoramax' : 'Wikimedia Commons';
  return `Photo <a href="${esc(s.page)}" target="_blank" rel="noopener">${esc(s.artist || from)}</a> · ${esc(s.license || 'CC BY-SA')} · ${from}`;
}
function placeName(s: Spot) {
  return `${s.place && s.place !== s.country ? esc(s.place.replace(/,.*$/, '')) + ', ' : ''}${esc(s.country)}`;
}
function verdict(points: number, km: number) {
  if (km === Infinity) return 'No pin, no points';
  if (points >= 4950) return 'Spot on!';
  if (points >= 4500) return 'So close!';
  if (points >= 3500) return 'Great guess';
  if (points >= 2000) return 'Right part of the world';
  if (points >= 700) return 'Warm-ish';
  return 'Way off';
}

/** Count a number up in an element. */
function countUp(el: HTMLElement, to: number, ms = 900, onTick?: (i: number) => void) {
  return new Promise<void>((res) => {
    const t0 = performance.now();
    let ticks = 0;
    const f = () => {
      const t = Math.min(1, (performance.now() - t0) / ms);
      const e = 1 - (1 - t) ** 3;
      el.textContent = n0(to * e);
      if (Math.floor(t * 10) > ticks) { ticks++; onTick?.(ticks); }
      if (t < 1) requestAnimationFrame(f); else res();
    };
    requestAnimationFrame(f);
  });
}

/** A perfect round: a big stamp, a fanfare and a lot of confetti. */
function perfect(root: HTMLElement) {
  const s = h(`<div class="ff-perfect"><div><small>Pinpoint</small><b>5,000</b><span>Perfect round</span></div></div>`);
  root.append(s);
  sfx.fanfare();
  confetti({ count: 320 });
  setTimeout(() => confetti({ x: innerWidth * 0.2, count: 140 }), 250);
  setTimeout(() => confetti({ x: innerWidth * 0.8, count: 140 }), 450);
  setTimeout(() => s.classList.add('out'), 1800);
  setTimeout(() => s.remove(), 2400);
}

function stampPop(root: HTMLElement, country: string) {
  const s = h(`<div class="ff-newstamp"><div class="ff-bigstamp"><small>New stamp</small><b>${esc(country)}</b></div></div>`);
  root.append(s);
  sfx.stamp();
  setTimeout(() => s.classList.add('out'), 1900);
  setTimeout(() => s.remove(), 2500);
}

function resultMap(el: HTMLElement, pairs: Pair[], pts: LatLng[]) {
  $('.ff-rmap', el).append(map.el);
  map.interactive = false;
  map.reveal(pairs);
  requestAnimationFrame(() => {
    const card = $('.ff-rcard', el).getBoundingClientRect();
    if (pts.length < 2) { map.setView(pts[0].lat, pts[0].lng, 4, true); return; }
    // (offsetLeft, not the box: the card is still sliding in)
    const cardEl = $<HTMLElement>('.ff-rcard', el);
    if (innerWidth >= 1000 && el.classList.contains('ff-sidecard')) map.fit(pts, 90, true, 70, innerWidth - cardEl.offsetLeft + 50);
    else map.fit(pts, innerWidth < 700 ? 64 : 90, true, card.height + 30);
  });
}

function keyNext(el: HTMLElement, sel: string, go: () => void) {
  const onKey = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); fire(); } };
  const fire = () => { removeEventListener('keydown', onKey); sfx.click(); go(); };
  setTimeout(() => addEventListener('keydown', onKey), 500);
  $(sel, el).addEventListener('click', fire);
}

// ---------------------------------------------------------------- classic

interface RoundResult { spot: Spot; guess: LatLng | null; km: number; points: number }

/** A friend's trip to beat (a challenge link): their name, the mode, the places, their pins and
 *  points round by round, and the moving rule they played under. */
interface Challenge { n: string; m: ModeId; ids: (number | string)[]; p: ([number, number] | null)[]; s: number[]; mv: Move }
const enc64 = (o: unknown) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function readChallenge(code: string): Challenge | null {
  try {
    const c = JSON.parse(decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/'))))) as Challenge;
    if (!Array.isArray(c.ids) || c.ids.length !== ROUNDS || !c.ids.every((id) => pool.some((s) => s.id === id))) return null;
    return c;
  } catch { return null; }
}
function challengeLink(mode: ModeId, results: RoundResult[], name: string) {
  const c: Challenge = { n: name.slice(0, 14) || 'A friend', m: mode, ids: results.map((r) => r.spot.id), p: results.map((r) => (r.guess ? [+r.guess.lat.toFixed(4), +r.guess.lng.toFixed(4)] : null)), s: results.map((r) => r.points), mv: moveOf() };
  return inviteLink({ ch: enc64(c) });
}

/** The screen a challenge link opens on: who, what they scored, and Play. */
function challengeIntro(c: Challenge) {
  pano.enabled = false;
  pano.setSpin(2.2);
  ui.innerHTML = '';
  const total = c.s.reduce((a, b) => a + b, 0);
  const el = h(`
    <section class="ff-duelintro ff-chalintro" style="--rc:#7b4bd6">
      <div class="ff-veil"></div>
      <small class="ff-kick2">A challenge</small>
      <div class="ff-vs">
        <div class="ff-side me"><span class="ff-av big" style="--c:#e2553a">You</span><b>Lv ${levelOf(save.xp).level}</b></div>
        <div class="ff-vsword">VS</div>
        <div class="ff-side them"><span class="ff-av big" style="--c:#7b4bd6">${esc(c.n[0]?.toUpperCase() ?? '?')}</span><b>${esc(c.n)}</b></div>
      </div>
      <p class="ff-vsblurb">${esc(c.n)} scored <b class="num">${n0(total)}</b> on these five places. Same places, same rules (${MOVE_NAMES[c.mv]}). Beat it.</p>
      <div class="ff-vsbtns"><button class="ff-btn ghost ff-cancel">Not now</button><button class="ff-btn ff-fight">Play${icon('arrow')}</button></div>
    </section>`);
  ui.append(el);
  sfx.fanfare();
  $('.ff-cancel', el).addEventListener('click', () => { sfx.click(); title(); });
  keyNext(el, '.ff-fight', () => classic(c.m, c));
}

async function classic(mode: ModeId, chal?: Challenge) {
  const daily = mode === 'daily' && !chal;
  const area: 'world' | RegionId = mode === 'world' || mode === 'daily' ? 'world' : (mode as RegionId);
  const src = area === 'world' ? pool : pool.filter((s) => s.region === area);
  const seed = daily ? hashStr('farafield:' + todayKey()) : (Math.random() * 2 ** 32) >>> 0;
  const spots = chal ? chal.ids.map((id) => pool.find((s) => s.id === id)!) : pickRounds(src, ROUNDS, rng(seed), daily ? new Set() : new Set(save.recent));
  // ?spot=<id> starts the trip at that place (testing)
  const forced = pool.find((s) => String(s.id) === new URLSearchParams(location.search).get('spot'));
  if (forced) spots[0] = forced;
  const scaleKm = area === 'world' ? WORLD_SCALE_KM : REGIONS[area].scaleKm;
  const results: RoundResult[] = [];
  const spares = src.filter((s) => !spots.includes(s));
  const spare = () => spares.splice(Math.floor(Math.random() * spares.length), 1)[0];
  let hot = 0;

  for (let i = 0; i < spots.length; i++) {
    const total = results.reduce((a, r) => a + r.points, 0);
    const chips = `
      <div class="ff-chip map"><span>Map</span><b>${esc(chal ? `vs ${chal.n}` : modeName(mode))}</b></div>
      <div class="ff-chip"><span>Round</span><b class="num">${i + 1}<em>/${ROUNDS}</em></b></div>
      <div class="ff-chip"><span>Score</span><b class="num">${n0(total)}</b></div>
      ${hot >= 2 ? `<div class="ff-chip hot">${icon('flame')}<b class="num">${hot}</b></div>` : ''}`;
    let played;
    try { played = await playSafe({ spot: spots[i], chips, view: area, timer: save.timer, next: spots[i + 1], label: `Round ${i + 1}`, kicker: chal ? `${chal.n}'s challenge` : modeName(mode), move: chal?.mv }, spare); }
    catch { title(); return; }
    spots[i] = played.spot;
    const g = played.g.guess;
    const km = g ? distanceKm(g.lat, g.lng, played.spot.lat, played.spot.lng) : Infinity;
    const points = g ? scoreFor(km, scaleKm) : 0;
    hot = points >= 4000 ? hot + 1 : 0;
    results.push({ spot: played.spot, guess: g, km, points });
    const isNew = award(played.spot, points);
    const theirs = chal ? { name: chal.n, pin: chal.p[i] ? { lat: chal.p[i]![0], lng: chal.p[i]![1] } : null, pts: chal.s[i] ?? 0 } : undefined;
    await classicResult(mode, i, results, isNew, hot, theirs);
  }
  const total = results.reduce((a, r) => a + r.points, 0);
  const prevBest = save.best[area === 'world' ? 'world' : area] ?? 0;
  const key: ModeId = daily ? 'daily' : area;
  if (!chal && total > (save.best[key] ?? 0)) save.best[key] = total;
  if (daily && save.daily[todayKey()] === undefined) save.daily[todayKey()] = total;
  save.recent = [...results.map((r) => r.spot.id), ...save.recent].slice(0, 120);
  save.games++;
  persist();
  await classicSummary(mode, results, total, !chal && total > prevBest && prevBest > 0, chal);
  title();
}

interface Theirs { name: string; pin: LatLng | null; pts: number }
function classicResult(mode: ModeId, i: number, results: RoundResult[], isNew: boolean, hot: number, theirs?: Theirs): Promise<void> {
  return new Promise((resolve) => {
    const r = results[i];
    const total = results.reduce((a, x) => a + x.points, 0);
    pano.enabled = false;
    ui.innerHTML = '';
    const last = i === ROUNDS - 1;
    const el = h(`
      <section class="ff-result">
        <div class="ff-rmap"></div>
        <div class="ff-rcard">
          <div class="ff-rtop"><span class="ff-kicker">Round ${i + 1} of ${ROUNDS} · ${modeName(mode)}</span>${hot >= 2 ? `<span class="ff-fire">${icon('flame')}${hot} in a row</span>` : ''}</div>
          <div class="ff-rhero">
            <a class="ff-rthumb" href="${esc(r.spot.page)}" target="_blank" rel="noopener" title="The full photo"><img alt="The place" src="${esc(thumbOf(r.spot.url, 500))}"></a>
            <div class="ff-rscore"><b class="ff-count num">0</b><span>points</span></div>
            <div class="ff-rverdict">${verdict(r.points, r.km)}</div>
          </div>
          <div class="ff-bar"><i style="--p:0"></i></div>
          <div class="ff-facts">
            <div><span>Distance</span><b class="num">${r.guess ? fmtKm(r.km) : 'No pin'}</b></div>
            <div><span>Trip total</span><b class="num">${n0(total)}</b></div>
            <div class="wide"><span>The place</span><b>${placeName(r.spot)}</b></div>
          </div>
          ${theirs ? `<div class="ff-theirs ${theirs.pts > r.points ? 'ahead' : ''}"><span class="ff-av sm" style="--c:#7b4bd6">${esc(theirs.name[0]?.toUpperCase() ?? '?')}</span><span>${esc(theirs.name)} got <b class="num">${n0(theirs.pts)}</b> here</span><em>${theirs.pts > r.points ? 'They win this one' : theirs.pts < r.points ? 'You win this one' : 'A draw'}</em></div>` : ''}
          <div class="ff-rfoot">
            <small class="ff-credit">${credit(r.spot)} · <a href="https://www.openstreetmap.org/?mlat=${r.spot.lat}&mlon=${r.spot.lng}#map=15/${r.spot.lat}/${r.spot.lng}" target="_blank" rel="noopener">${fmtCoord(r.spot.lat, r.spot.lng)}</a></small>
            <button class="ff-btn ff-next">${last ? 'See the trip' : 'Next place'}${icon('arrow')}</button>
          </div>
        </div>
      </section>`);
    ui.append(el);
    map.rivalColor = '#7b4bd6';
    const pts: LatLng[] = r.guess ? [r.guess, r.spot] : [r.spot];
    if (theirs?.pin) pts.push(theirs.pin);
    resultMap(el, [{ guess: r.guess ?? undefined, answer: r.spot, others: theirs?.pin ? [{ at: theirs.pin, color: '#7b4bd6', name: theirs.name }] : undefined }], pts);
    const cEl = $('.ff-count', el), bar = $<HTMLElement>('.ff-bar i', el);
    wait(450).then(() => {
      const t0 = performance.now();
      const b = () => { const t = Math.min(1, (performance.now() - t0) / 900); bar.style.setProperty('--p', String((r.points / 5000) * (1 - (1 - t) ** 3))); if (t < 1) requestAnimationFrame(b); };
      requestAnimationFrame(b);
      return countUp(cEl, r.points, 900, (k) => sfx.tick(k));
    }).then(() => {
      sfx.reveal(r.points);
      if (r.points >= 4990) perfect(el);
      else if (r.points >= 4500) confetti({ y: innerHeight - 160, count: 120 });
      else if (r.points < 300 && r.guess) shake($('.ff-rcard', el));
      if (isNew) stampPop(el, r.spot.country);
    });
    keyNext(el, '.ff-next', resolve);
  });
}

function classicSummary(mode: ModeId, results: RoundResult[], total: number, newBest: boolean, chal?: Challenge): Promise<void> {
  return new Promise((resolve) => {
    ui.innerHTML = '';
    sfx.fanfare();
    if (total >= 17000 || newBest) confetti({ count: 200 });
    const rank = total >= 22000 ? 'Globetrotter' : total >= 17000 ? 'Seasoned Traveller' : total >= 11000 ? 'Backpacker' : total >= 5000 ? 'Day Tripper' : 'Lost Tourist';
    const el = h(`
      <section class="ff-result ff-summary ff-sidecard">
        <div class="ff-rmap"></div>
        <div class="ff-rcard wide">
          <div class="ff-rtop"><div class="ff-rround">${modeName(mode)} · trip complete</div><div class="ff-rverdict">${rank}</div></div>
          <div class="ff-total"><b>${n0(total)}</b><span>of ${n0(ROUNDS * 5000)}</span>${newBest ? '<em>New best</em>' : ''}</div>
          <ol class="ff-rows">
            ${results.map((r, k) => `<li><span class="n">${k + 1}</span><span class="c">${esc(r.spot.country)}</span><span class="d">${r.guess ? fmtKm(r.km) : 'no pin'}</span><b>${n0(r.points)}</b></li>`).join('')}
          </ol>
          ${chal ? (() => { const t = chal.s.reduce((a, b) => a + b, 0); const d = total - t; return `<div class="ff-chalres ${d >= 0 ? 'won' : 'lost'}"><span class="ff-av" style="--c:#7b4bd6">${esc(chal.n[0]?.toUpperCase() ?? '?')}</span><div><b>${d > 0 ? `You beat ${esc(chal.n)}!` : d < 0 ? `${esc(chal.n)} wins` : 'Dead heat'}</b><small>${esc(chal.n)} ${n0(t)} · you ${n0(total)}${d ? ` · ${d > 0 ? '+' : '−'}${n0(Math.abs(d))}` : ''}</small></div></div>`; })() : ''}
          ${xpLine(total)}
          <div class="ff-chalbar">${save.name ? '' : '<input class="ff-chname" maxlength="14" placeholder="Your name" aria-label="Your name">'}<button class="ff-btn ff-chal">${icon('link')}${chal ? `Send it back to ${esc(chal.n)}` : 'Challenge a friend'}</button><small>A link to these five places and your score</small></div>
          <div class="ff-rfoot"><button class="ff-btn ghost ff-home2">Menu</button><button class="ff-btn ghost ff-share">${icon('share')}Copy</button><button class="ff-btn ff-again">${icon('redo')}Play again</button></div>
        </div>
      </section>`);
    ui.append(el);
    const pts: LatLng[] = [];
    for (const r of results) { pts.push(r.spot); if (r.guess) pts.push(r.guess); }
    resultMap(el, results.map((r, k) => ({ guess: r.guess ?? undefined, answer: r.spot, label: String(k + 1) })), pts);
    $('.ff-home2', el).addEventListener('click', () => { sfx.click(); resolve(); });
    $('.ff-again', el).addEventListener('click', () => { sfx.click(); resolve(); queueMicrotask(() => start(mode)); });
    $('.ff-chal', el).addEventListener('click', async (e) => {
      sfx.click();
      const btn = e.currentTarget as HTMLElement;
      const nm = el.querySelector<HTMLInputElement>('.ff-chname')?.value.trim();
      if (nm) { save.name = nm.slice(0, 14); persist(); }
      const link = challengeLink(mode, results, save.name || 'A friend');
      try { await navigator.clipboard.writeText(`Beat my ${n0(total)} in Far Afield: ${link}`); btn.innerHTML = `${icon('check')}Link copied. Send it!`; }
      catch {
        // no clipboard here: show the link to copy by hand
        const box = h(`<input class="ff-chname ff-chlink" readonly value="${esc(link)}" aria-label="Challenge link">`);
        btn.replaceWith(box);
        (box as HTMLInputElement).select();
      }
    });
    if (chal) {
      const t = chal.s.reduce((a, b) => a + b, 0);
      if (total > t) setTimeout(() => confetti({ count: 240 }), 300);
    }
    $('.ff-share', el).addEventListener('click', async (e) => {
      const text = `Far Afield · ${modeName(mode)}${mode === 'daily' ? ' ' + todayKey() : ''}: ${n0(total)} / ${n0(ROUNDS * 5000)}\n${results.map((r, k) => `${k + 1}. ${n0(r.points)}`).join('  ')}`;
      try { await navigator.clipboard.writeText(text); (e.target as HTMLElement).textContent = 'Copied'; } catch { (e.target as HTMLElement).textContent = 'Could not copy'; }
    });
  });
}

function xpLine(gained: number) {
  const lv = levelOf(save.xp), before = levelOf(save.xp - gained);
  const up = lv.level > before.level;
  return `<div class="ff-xpline ${up ? 'up' : ''}"><span>+${n0(gained)} XP</span><div class="ff-xpbar"><i style="width:${(lv.into / lv.need) * 100}%"></i></div><b>${up ? `Level up! Lv ${lv.level} ${lv.title}` : `Lv ${lv.level} ${lv.title}`}</b></div>`;
}

// ---------------------------------------------------------------- duel

async function duel() {
  const ri = Math.min(save.ladder, RIVALS.length - 1);
  const rival = RIVALS[ri];
  if (!(await duelIntro(rival))) { title(); return; }
  let me = DUEL_HP, them = DUEL_HP, n = 0;
  const order = pickRounds(pool, Math.min(pool.length, 40), rng((Math.random() * 2 ** 32) >>> 0), new Set(save.recent));
  const spare = () => order.pop();
  const played: Spot[] = [];
  let gained = 0;
  while (me > 0 && them > 0) {
    const spot = order.shift();
    if (!spot) break;
    const mult = duelMult(n);
    const chips = `
      <div class="ff-hp me"><span>You</span><div class="ff-hpbar"><i style="width:${(me / DUEL_HP) * 100}%"></i></div><b>${n0(me)}</b></div>
      <div class="ff-chip mult"><span>Round ${n + 1}</span><b class="num">×${mult}</b></div>
      <div class="ff-hp them" style="--rc:${rival.color}"><span>${esc(rival.name)}</span><div class="ff-hpbar"><i style="width:${(them / DUEL_HP) * 100}%"></i></div><b>${n0(them)}</b></div>`;
    let r;
    try { r = await playSafe({ spot, chips, view: 'world', timer: save.timer, rival, next: order[0], label: `Round ${n + 1}`, kicker: mult > 1 ? `Duel · damage ×${mult}` : `Duel vs ${rival.name}` }, spare); }
    catch { title(); return; }
    played.push(r.spot);
    const g = r.g.guess;
    const km = g ? distanceKm(g.lat, g.lng, r.spot.lat, r.spot.lng) : Infinity;
    const mine = g ? scoreFor(km, WORLD_SCALE_KM) : 0;
    const rg = rivalGuess(rival, r.spot.lat, r.spot.lng);
    const rkm = distanceKm(rg.lat, rg.lng, r.spot.lat, r.spot.lng);
    const theirs = scoreFor(rkm, WORLD_SCALE_KM);
    const dmg = Math.round(Math.abs(mine - theirs) * mult);
    const before = { me, them };
    if (mine > theirs) them = Math.max(0, them - dmg); else if (theirs > mine) me = Math.max(0, me - dmg);
    gained += mine;
    const isNew = award(r.spot, mine);
    await duelResult({ rival, spot: r.spot, g, rg, km, rkm, mine, theirs, dmg, mult, before, me, them, isNew, round: n });
    n++;
  }
  const won = them <= 0 && me > 0;
  if (won && ri === save.ladder) save.ladder = Math.min(RIVALS.length, save.ladder + 1);
  save.recent = [...played.map((s) => s.id), ...save.recent].slice(0, 120);
  save.games++;
  persist();
  await duelEnd(rival, won, n, gained);
  title();
}

function duelIntro(rival: Rival): Promise<boolean> {
  return new Promise((resolve) => {
    pano.setSpin(4);
    ui.innerHTML = '';
    const el = h(`
      <section class="ff-duelintro" style="--rc:${rival.color}">
        <div class="ff-veil"></div>
        <div class="ff-vs">
          <div class="ff-side me"><span class="ff-av big" style="--c:#e2553a">You</span><b>Lv ${levelOf(save.xp).level}</b></div>
          <div class="ff-vsword">VS</div>
          <div class="ff-side them"><span class="ff-av big" style="--c:${rival.color}">${rival.name[0]}</span><b>${esc(rival.name)}</b></div>
        </div>
        <p class="ff-vsblurb">${esc(rival.blurb)}</p>
        <ul class="ff-rules"><li>You both start on <b>${n0(DUEL_HP)}</b> health</li><li>Each round, the closer guess deals the points difference as damage</li><li>From round 5 the damage climbs. When ${esc(rival.name)} guesses, you get 15 seconds</li></ul>
        <div class="ff-vsbtns"><button class="ff-btn ghost ff-cancel">Back</button><button class="ff-btn ff-fight">Fight${icon('duel')}</button></div>
      </section>`);
    ui.append(el);
    sfx.fanfare();
    $('.ff-cancel', el).addEventListener('click', () => { sfx.click(); resolve(false); });
    keyNext(el, '.ff-fight', () => resolve(true));
  });
}

interface DuelRound { rival: Rival; spot: Spot; g: LatLng | null; rg: LatLng; km: number; rkm: number; mine: number; theirs: number; dmg: number; mult: number; before: { me: number; them: number }; me: number; them: number; isNew: boolean; round: number }

function duelResult(d: DuelRound): Promise<void> {
  return new Promise((resolve) => {
    pano.enabled = false;
    ui.innerHTML = '';
    const iWin = d.mine > d.theirs, tie = d.mine === d.theirs;
    const over = d.me <= 0 || d.them <= 0;
    const el = h(`
      <section class="ff-result ff-duelres" style="--rc:${d.rival.color}">
        <div class="ff-rmap"></div>
        <div class="ff-rcard">
          <div class="ff-rtop"><div class="ff-rround">Round ${d.round + 1} · damage ×${d.mult}</div><div class="ff-rverdict">${tie ? 'Dead even' : iWin ? 'You win the round' : `${esc(d.rival.name)} wins the round`}</div></div>
          <div class="ff-duelrow">
            <div class="ff-dside me ${iWin ? 'win' : ''}"><span class="ff-av" style="--c:#e2553a">You</span><div><b>${n0(d.mine)}</b><small>${d.g ? fmtKm(d.km) : 'no pin'}</small></div></div>
            <div class="ff-dside them ${!iWin && !tie ? 'win' : ''}"><span class="ff-av" style="--c:${d.rival.color}">${d.rival.name[0]}</span><div><b>${n0(d.theirs)}</b><small>${fmtKm(d.rkm)}</small></div></div>
          </div>
          <div class="ff-hprow">
            <div class="ff-hp me"><span>You</span><div class="ff-hpbar"><i style="width:${(d.before.me / DUEL_HP) * 100}%"></i></div><b class="v">${n0(d.before.me)}</b></div>
            <div class="ff-hp them"><span>${esc(d.rival.name)}</span><div class="ff-hpbar"><i style="width:${(d.before.them / DUEL_HP) * 100}%"></i></div><b class="v">${n0(d.before.them)}</b></div>
          </div>
          <div class="ff-rplace"><b>${placeName(d.spot)}</b><span>${fmtCoord(d.spot.lat, d.spot.lng)}</span></div>
          <div class="ff-rfoot"><small class="ff-credit">${credit(d.spot)}</small><button class="ff-btn ff-next">${over ? 'Finish' : 'Next round'}${icon('arrow')}</button></div>
        </div>
      </section>`);
    ui.append(el);
    const pts: LatLng[] = [d.spot, d.rg];
    if (d.g) pts.push(d.g);
    map.rivalColor = d.rival.color;
    resultMap(el, [{ guess: d.g ?? undefined, answer: d.spot, rival: d.rg }], pts);
    wait(900).then(() => {
      const hit = iWin ? $('.ff-hprow .them', el) : !tie ? $('.ff-hprow .me', el) : null;
      if (!hit) return;
      const to = iWin ? d.them : d.me;
      (hit.querySelector('.ff-hpbar i') as HTMLElement).style.width = `${(to / DUEL_HP) * 100}%`;
      countUp(hit.querySelector('.v') as HTMLElement, to, 700);
      const pop = h(`<em class="ff-dmg">−${n0(d.dmg)}</em>`);
      hit.append(pop);
      shake(hit);
      sfx.hit(iWin);
      if (iWin) confetti({ y: innerHeight - 200, count: 60, spread: 0.6 });
      if (d.isNew) setTimeout(() => stampPop(el, d.spot.country), 800);
    });
    keyNext(el, '.ff-next', resolve);
  });
}

function duelEnd(rival: Rival, won: boolean, rounds: number, gained: number): Promise<void> {
  return new Promise((resolve) => {
    ui.innerHTML = '';
    pano.setSpin(3);
    const next = RIVALS[Math.min(save.ladder, RIVALS.length - 1)];
    const champ = won && save.ladder >= RIVALS.length;
    if (won) { sfx.fanfare(); confetti({ count: 260 }); setTimeout(() => confetti({ x: innerWidth * 0.25, count: 120 }), 400); setTimeout(() => confetti({ x: innerWidth * 0.75, count: 120 }), 700); }
    else sfx.lose();
    const el = h(`
      <section class="ff-duelintro ff-duelend ${won ? 'won' : 'lost'}" style="--rc:${rival.color}">
        <div class="ff-veil"></div>
        <div class="ff-endword">${won ? 'Victory!' : 'Defeated'}</div>
        <p class="ff-vsblurb">${won ? (champ ? `You beat ${esc(rival.name)}. The whole ladder is yours.` : `${esc(rival.name)} is beaten in ${rounds} rounds. ${esc(next.name)} is waiting.`) : `${esc(rival.name)} took it in ${rounds} rounds. Rematch?`}</p>
        <div class="ff-ladderbig">${RIVALS.map((r, i) => `<div class="${i < save.ladder ? 'won' : i === save.ladder ? 'next' : ''}" style="--c:${r.color}"><span class="ff-av" style="--c:${r.color}">${r.name[0]}</span><small>${esc(r.name)}</small></div>`).join('')}</div>
        <div class="ff-rcard ff-inline">${xpLine(gained)}</div>
        <div class="ff-vsbtns"><button class="ff-btn ghost ff-menu">Menu</button><button class="ff-btn ff-again">${won && !champ ? `Fight ${esc(next.name)}` : 'Rematch'}</button></div>
      </section>`);
    ui.append(el);
    $('.ff-menu', el).addEventListener('click', () => { sfx.click(); resolve(); });
    $('.ff-again', el).addEventListener('click', () => { sfx.click(); resolve(); queueMicrotask(() => duel()); });
  });
}

// ---------------------------------------------------------------- country streak

async function streak() {
  let countries: Country[];
  ui.innerHTML = '<section class="ff-play"><div class="ff-loadveil"><div class="ff-compass"></div><span>Drawing the borders…</span></div></section>';
  try { countries = await loadCountries(); } catch { title(); return; }
  const known = new Set(countries.map((c) => c.cc));
  const src = pool.filter((s) => known.has(s.cc));
  const order = pickRounds(src, Math.min(src.length, 60), rng((Math.random() * 2 ** 32) >>> 0), new Set(save.recent));
  const spare = () => order.pop();
  let count = 0;
  const played: Spot[] = [];
  for (;;) {
    const spot = order.shift();
    if (!spot) break;
    const chips = `
      <div class="ff-chip hot">${icon('flame')}<b class="num">${count}</b></div>
      <div class="ff-chip"><span>Best</span><b class="num">${save.streakBest}</b></div>`;
    let r;
    try { r = await playSafe({ spot, chips, view: 'world', timer: save.timer, countryPick: countries, next: order[0], label: count ? `${count} in a row` : 'Which country?', kicker: 'Country Streak' }, spare); }
    catch { title(); return; }
    played.push(r.spot);
    const right = !!r.g.picked && r.g.picked.cc === r.spot.cc;
    const truth = countries.find((c) => c.cc === r.spot.cc) ?? null;
    if (right) count++;
    const isNew = award(r.spot, right ? 1000 : 0);
    const go = await streakResult(r.spot, r.g, truth, right, count, isNew);
    if (!right || go === 'stop') break;
  }
  const newBest = count > save.streakBest;
  if (newBest) save.streakBest = count;
  save.recent = [...played.map((s) => s.id), ...save.recent].slice(0, 120);
  save.games++;
  persist();
  await streakEnd(count, newBest);
  title();
}

function streakResult(spot: Spot, g: Guess, truth: Country | null, right: boolean, count: number, isNew: boolean): Promise<'next' | 'stop'> {
  return new Promise((resolve) => {
    pano.enabled = false;
    ui.innerHTML = '';
    const el = h(`
      <section class="ff-result ff-streakres ${right ? 'right' : 'wrong'}">
        <div class="ff-rmap"></div>
        <div class="ff-rcard">
          <div class="ff-rtop"><div class="ff-rround">${right ? `Streak ${count}` : 'Streak over'}</div><div class="ff-rverdict">${right ? 'Correct!' : g.picked ? `Not ${esc(g.picked.name)}` : 'No country picked'}</div></div>
          <div class="ff-streakbig">${right ? `<b>${count}</b><span>in a row</span>` : `<span>It was</span><b>${esc(spot.country)}</b>`}</div>
          <div class="ff-rplace"><b>${placeName(spot)}</b><span>${fmtCoord(spot.lat, spot.lng)}</span></div>
          <div class="ff-rfoot"><small class="ff-credit">${credit(spot)}</small><button class="ff-btn ff-next">${right ? 'Keep going' : 'See how you did'}${icon('arrow')}</button></div>
        </div>
      </section>`);
    ui.append(el);
    const shades = [];
    if (truth) shades.push({ rings: truth.rings, fill: 'rgba(58, 167, 109, 0.35)', stroke: '#2b8a57' });
    if (!right && g.picked) shades.push({ rings: g.picked.rings, fill: 'rgba(226, 85, 58, 0.3)', stroke: '#e2553a' });
    // frame both countries whole (their boxes), not just the two pins
    const pts: LatLng[] = [spot];
    if (g.guess) pts.push(g.guess);
    for (const c of [truth, right ? null : g.picked]) if (c) { const [x0, y0, x1, y1] = c.box; if (x1 - x0 < 60) pts.push({ lat: y0, lng: x0 }, { lat: y1, lng: x1 }); }
    resultMap(el, [{ answer: spot, guess: g.guess ?? undefined }], pts);
    map.shade(shades);
    if (right) { sfx.reveal(5000); confetti({ y: innerHeight - 180, count: 60 + Math.min(count, 10) * 12, spread: 0.7 }); }
    else { sfx.lose(); shake($('.ff-rcard', el)); }
    if (isNew) setTimeout(() => stampPop(el, spot.country), 500);
    keyNext(el, '.ff-next', () => resolve('next'));
  });
}

function streakEnd(count: number, newBest: boolean): Promise<void> {
  return new Promise((resolve) => {
    ui.innerHTML = '';
    pano.setSpin(3);
    if (newBest && count > 0) { sfx.fanfare(); confetti({ count: 220 }); }
    const el = h(`
      <section class="ff-duelintro ff-duelend ${newBest && count ? 'won' : 'lost'}" style="--rc:#e2553a">
        <div class="ff-veil"></div>
        <div class="ff-endword">${count} in a row</div>
        <p class="ff-vsblurb">${newBest && count ? 'A new best streak!' : `Your best is ${save.streakBest}.`} ${count >= 10 ? 'You really know your road signs.' : count >= 5 ? 'Solid. The bollards are starting to make sense.' : 'Look for the side the cars drive on, the road lines and the language on signs.'}</p>
        <div class="ff-rcard ff-inline">${xpLine(count * 1000)}</div>
        <div class="ff-vsbtns"><button class="ff-btn ghost ff-menu">Menu</button><button class="ff-btn ff-again">Go again</button></div>
      </section>`);
    ui.append(el);
    $('.ff-menu', el).addEventListener('click', () => { sfx.click(); resolve(); });
    $('.ff-again', el).addEventListener('click', () => { sfx.click(); resolve(); queueMicrotask(() => streak()); });
  });
}

// ---------------------------------------------------------------- with friends

/**
 * A room: one browser hosts (RoomHost: it decides the places, when rounds start and end, and holds the
 * guesses), the rest join with the code. Everyone plays the same place at the same time; after a
 * guess you wait for the others (the first guess gives everyone else 30 seconds), then all the pins
 * show on one map with a running leaderboard. Scores are worked out the same way on every screen
 * from the guesses the host sends round.
 */
interface Room {
  host: RoomHost | null;
  guest: RoomGuest | null;
  code: string;
  me: string; // my member id ('host' for the host)
  members: Member[];
  settings: Settings;
  playing: boolean;
  game: null | {
    spots: Spot[]; settings: Settings; roster: Member[]; players: Set<string>;
    totals: Record<string, number>; rounds: Record<string, number>[];
    lives: Record<string, number>; outAt: Record<string, number>; // Battle Royale
    i: number; // the round on now
    guessed: Set<string>;
    ctl: RoundCtl | null; // the round on screen, until I guess
    waiting: HTMLElement | null; // the "waiting for the others" card
  };
  // host only: the round being played
  live: null | { i: number; pins: Record<string, Pin | null>; deadline: number; hurried: boolean };
  paint: (() => void) | null; // redraws the lobby while it is on screen
  left: boolean;
}
let room: Room | null = null;
let liveTimer = 0;

const SETTINGS0: Settings = { area: 'world', rounds: 5, timer: 90, mode: 'points', move: 'walk' };
const LIVES = 3;
const royale = (st: Settings) => st.mode === 'royale';

function friends(code = '') {
  pano.enabled = false;
  pano.setArrows([]);
  pano.setSpin(2.2);
  ui.innerHTML = '';
  const el = h(`
    <section class="ff-title ff-friendsscr">
      <div class="ff-veil"></div>
      <header class="ff-tbar"><button class="ff-ibtn dark ff-back" aria-label="Back" title="Back">${icon('back')}</button></header>
      <div class="ff-tcol">
        <h2 class="ff-h2">Play with friends</h2>
        <p class="ff-tag">Everyone gets the same places at the same time. Closest pin wins the round.</p>
        <label class="ff-field"><span>Your name</span><input class="ff-name" maxlength="14" autocomplete="nickname" placeholder="Explorer" value="${esc(save.name)}"></label>
        <div class="ff-fcards">
          <div class="ff-fcard">
            <span class="ff-cico" style="--c:var(--sun)">${icon('crown')}</span>
            <b>Make a room</b><small>You pick the places and the timer, then send your friends the link</small>
            <button class="ff-btn ff-make">Make a room</button>
          </div>
          <div class="ff-fcard">
            <span class="ff-cico" style="--c:#7fc4ff">${icon('users')}</span>
            <b>Join a room</b><small>Type the 4-letter code your friend sent</small>
            <div class="ff-joinrow"><input class="ff-code num" maxlength="4" autocapitalize="characters" spellcheck="false" placeholder="CODE" value="${esc(code)}" aria-label="Room code"><button class="ff-btn ff-join">Join</button></div>
          </div>
        </div>
        <p class="ff-ferr" hidden></p>
      </div>
    </section>`);
  ui.append(el);
  const nameIn = $<HTMLInputElement>('.ff-name', el), codeIn = $<HTMLInputElement>('.ff-code', el), err = $('.ff-ferr', el);
  const name = () => {
    const n = nameIn.value.trim().replace(/\s+/g, ' ').slice(0, 14) || `Explorer ${Math.floor(Math.random() * 90 + 10)}`;
    save.name = nameIn.value.trim().slice(0, 14);
    persist();
    return n;
  };
  const busy = (b: boolean, text = '') => {
    el.querySelectorAll<HTMLButtonElement>('.ff-make, .ff-join').forEach((x) => (x.disabled = b));
    err.hidden = !text;
    err.textContent = text;
  };
  codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('.ff-back', el).addEventListener('click', () => { sfx.click(); title(); });
  $('.ff-make', el).addEventListener('click', () => {
    sfx.click();
    busy(true, 'Opening a room…');
    hostRoom(name(), (e) => busy(false, e));
  });
  const join = () => {
    const c = codeIn.value.trim().toUpperCase();
    if (c.length !== 4) { busy(false, 'Room codes are 4 letters.'); codeIn.focus(); return; }
    sfx.click();
    busy(true, `Joining ${c}…`);
    joinRoom(c, name(), (e) => busy(false, e));
  };
  $('.ff-join', el).addEventListener('click', join);
  codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  if (code) (save.name ? $('.ff-join', el) : nameIn).focus();
  if (code && save.name) join();
}

function newRoom(code: string, me: string): Room {
  return { host: null, guest: null, code, me, members: [], settings: { ...SETTINGS0 }, playing: false, game: null, live: null, paint: null, left: false };
}

function hostRoom(name: string, fail: (e: string) => void, code?: string) {
  const host = new RoomHost(code);
  const r = newRoom(host.code, 'host');
  r.host = host;
  r.members = [{ id: 'host', name, color: COLORS[0] }];
  host.onError = (e) => {
    host.close();
    if (room === r) room = null;
    fail(e === 'taken' ? 'That room code was taken. Try again.' : 'Could not reach the room server. Check your connection.');
  };
  host.onOpen = () => { room = r; lobby(); };
  host.onMsg = (from, m) => hostMsg(r, from, m);
  host.onLeave = (id) => {
    r.members = r.members.filter((x) => x.id !== id);
    if (r.game) { r.game.players.delete(id); hostCheck(r); }
    hostMembers(r);
  };
}

function hostMembers(r: Room) {
  r.host?.broadcast({ t: 'members', members: r.members, settings: r.settings, playing: r.playing });
  r.paint?.();
  if (r.game) partyChips();
}

function hostMsg(r: Room, from: string, m: Msg) {
  if (m.t === 'hello') {
    if (r.members.length >= MAX_PLAYERS) { r.host!.kick(from, 'That room is full.'); return; }
    const used = new Set(r.members.map((x) => x.color));
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[r.members.length % COLORS.length];
    let nm = m.name.slice(0, 14) || 'Explorer';
    while (r.members.some((x) => x.name === nm)) nm = nm.slice(0, 12) + ' ' + (Math.floor(Math.random() * 9) + 1);
    r.members.push({ id: from, name: nm, color });
    r.host!.send(from, { t: 'welcome', id: from, members: r.members, settings: r.settings, playing: r.playing });
    hostMembers(r);
    sfx.pin();
  } else if (m.t === 'guess') hostGuess(r, from, m.i, m.pin);
}

function hostGuess(r: Room, from: string, i: number, pin: Pin | null) {
  const lv = r.live;
  if (!lv || lv.i !== i || from in lv.pins || !r.game?.players.has(from)) return;
  lv.pins[from] = pin;
  const ids = Object.keys(lv.pins);
  let hurry: number | undefined;
  const now = performance.now();
  if (!lv.hurried && ids.length < r.game.players.size) {
    lv.hurried = true;
    if (lv.deadline - now > 31000) { hurry = 30; lv.deadline = now + 30000; }
  }
  const msg: Msg = { t: 'guessed', i, ids, hurry };
  r.host!.broadcast(msg);
  onGuessed(msg);
  hostCheck(r);
}

/** Everyone in? Or past the deadline (plus a moment for the last pins to arrive)? Then show them. */
function hostCheck(r: Room) {
  const lv = r.live;
  if (!lv || !r.game) return;
  const all = [...r.game.players].every((id) => id in lv.pins);
  if (!all && performance.now() < lv.deadline + 2500) return;
  const pins: Record<string, Pin | null> = {};
  for (const id of r.game.players) pins[id] = lv.pins[id] ?? null;
  r.live = null;
  const msg: Msg = { t: 'reveal', i: lv.i, pins };
  r.host!.broadcast(msg);
  onReveal(msg);
}

function hostStart(r: Room) {
  const area = r.settings.area as 'world' | RegionId;
  const src = area === 'world' ? pool : pool.filter((s) => s.region === area);
  // (Battle Royale goes on until one is left: enough places for that)
  const spots = pickRounds(src, royale(r.settings) ? Math.min(src.length, 30) : r.settings.rounds, rng((Math.random() * 2 ** 32) >>> 0), new Set());
  const msg: Msg = { t: 'game', ids: spots.map((s) => s.id), settings: { ...r.settings }, roster: r.members.map((x) => ({ ...x })) };
  r.playing = true;
  r.host!.broadcast(msg);
  onGame(msg);
  hostRound(r, 0);
}

function hostRound(r: Room, i: number) {
  const secs = r.settings.timer;
  r.live = { i, pins: {}, deadline: secs ? performance.now() + secs * 1000 : Infinity, hurried: false };
  const msg: Msg = { t: 'round', i, secs };
  r.host!.broadcast(msg);
  onRound(msg);
  clearInterval(liveTimer);
  liveTimer = window.setInterval(() => { if (room !== r || !r.live) clearInterval(liveTimer); else hostCheck(r); }, 500);
}

function joinRoom(code: string, name: string, fail: (e: string) => void) {
  const g = new RoomGuest(code, name);
  const r = newRoom(code, '');
  r.guest = g;
  let inRoom = false;
  g.onClose = (why) => {
    if (!inRoom) { fail(why); return; }
    if (r.left) return;
    leaveRoom(false);
    roomGone(why || 'The room closed.');
  };
  g.onMsg = (m) => {
    if (m.t === 'welcome') {
      inRoom = true;
      room = r;
      r.me = m.id; r.members = m.members; r.settings = m.settings; r.playing = m.playing;
      lobby();
    } else if (m.t === 'members') {
      r.members = m.members; r.settings = m.settings; r.playing = m.playing;
      if (r.game) { const ids = new Set(m.members.map((x) => x.id)); for (const id of [...r.game.players]) if (!ids.has(id)) r.game.players.delete(id); partyChips(); }
      r.paint?.();
    } else if (m.t === 'game') onGame(m);
    else if (m.t === 'round') onRound(m);
    else if (m.t === 'guessed') onGuessed(m);
    else if (m.t === 'reveal') onReveal(m);
    else if (m.t === 'final') { if (r.game) partyFinal(); }
    else if (m.t === 'lobby') { r.playing = false; r.game = null; lobby(); }
  };
}

function leaveRoom(tell = true) {
  const r = room;
  if (!r) return;
  r.left = true;
  room = null;
  clearInterval(liveTimer);
  if (r.host) { if (tell) r.host.broadcast({ t: 'kick', why: 'The host closed the room.' }); setTimeout(() => r.host!.close(), 300); }
  r.guest?.close();
}

function roomGone(why: string) {
  title();
  const d = h(`<div class="ff-modal"><div class="ff-mbox"><b>Room closed</b><p>${esc(why)}</p><div><button class="ff-btn">OK</button></div></div></div>`);
  $('.ff-title').append(d);
  d.querySelector('.ff-btn')!.addEventListener('click', () => d.remove());
}

const memberOf = (id: string) => room?.game?.roster.find((x) => x.id === id) ?? room?.members.find((x) => x.id === id);
const av = (m: Member, cls = '') => `<span class="ff-av ${cls}" style="--c:${m.color}">${esc(m.name[0]?.toUpperCase() ?? '?')}</span>`;

function lobby() {
  const r = room!;
  r.game = null;
  pano.enabled = false;
  pano.setArrows([]);
  pano.setSpin(2.2);
  ui.innerHTML = '';
  const isHost = !!r.host;
  const link = inviteLink({ ff: r.code });
  const counts = new Map<RegionId, number>();
  for (const s of pool) counts.set(s.region, (counts.get(s.region) ?? 0) + 1);
  const areas: ['world' | RegionId, string][] = [['world', 'World'], ...(Object.keys(REGIONS) as RegionId[]).filter((k) => (counts.get(k) ?? 0) >= 12).map((k) => [k, REGIONS[k].name] as ['world' | RegionId, string])];
  const el = h(`
    <section class="ff-title ff-lobby">
      <div class="ff-veil"></div>
      <header class="ff-tbar"><button class="ff-ibtn dark ff-leave" aria-label="Leave the room" title="Leave the room">${icon('x')}</button></header>
      <div class="ff-tcol">
        <small class="ff-kick2">Room code</small>
        <div class="ff-roomcode num">${esc(r.code)}</div>
        <div class="ff-invite"><input readonly value="${esc(link)}" aria-label="Invite link"><button class="ff-btn ghost ff-copy">${icon('copy')}Copy link</button></div>
        <div class="ff-lcard">
          <div class="ff-lhead"><b>Players</b><span class="num ff-pcount"></span></div>
          <ul class="ff-plist"></ul>
          <div class="ff-lset"></div>
          <div class="ff-lfoot"></div>
        </div>
      </div>
    </section>`);
  ui.append(el);
  const copy = $('.ff-copy', el);
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); copy.innerHTML = `${icon('check')}Copied`; } catch { ($<HTMLInputElement>('.ff-invite input', el)).select(); copy.textContent = 'Select and copy'; }
    sfx.click();
  });
  $('.ff-leave', el).addEventListener('click', () => { sfx.click(); leaveRoom(); title(); });
  const seg = (key: keyof Settings, opts: [string | number, string][]) =>
    `<div class="ff-seg" role="radiogroup">${opts.map(([v, label]) => `<button role="radio" data-k="${key}" data-v="${v}" class="${String(r.settings[key]) === String(v) ? 'on' : ''}" ${isHost ? '' : 'disabled'}>${label}</button>`).join('')}</div>`;
  r.paint = () => {
    if (!el.isConnected) { r.paint = null; return; }
    $('.ff-pcount', el).textContent = `${r.members.length} / ${MAX_PLAYERS}`;
    $('.ff-plist', el).innerHTML = r.members.map((m) => `<li>${av(m)}<b>${esc(m.name)}</b>${m.id === 'host' ? `<em>${icon('crown')}Host</em>` : ''}${m.id === r.me ? '<small>You</small>' : ''}</li>`).join('')
      + (r.members.length < 2 ? `<li class="ghost"><span class="ff-av" style="--c:transparent">${icon('users')}</span><span>Send the link to a friend. They join from it, or with the code.</span></li>` : '');
    $('.ff-lset', el).innerHTML = `
      <div class="ff-poprow"><span>${icon('trophy')}Game</span>${seg('mode', [['points', 'Points'], ['royale', 'Battle Royale']])}</div>
      <div class="ff-poprow"><span>${icon('globe')}Places</span>${seg('area', areas)}</div>
      ${royale(r.settings) ? `<div class="ff-poprow ff-rnote"><span>${icon('heart')}${LIVES} lives each. The worst guess every round loses one; last one standing wins.</span></div>` : `<div class="ff-poprow"><span>${icon('flag')}Rounds</span>${seg('rounds', [[3, '3'], [5, '5'], [10, '10']])}</div>`}
      <div class="ff-poprow"><span>${icon('steps')}Moving</span>${seg('move', [['walk', 'Walk'], ['still', 'No move'], ['nmpz', 'NMPZ']])}</div>
      <div class="ff-poprow"><span>${icon('clock')}Timer</span>${seg('timer', [[0, 'Off'], [120, '2 min'], [90, '90 s'], [45, '45 s']])}</div>`;
    $('.ff-lset', el).querySelectorAll<HTMLButtonElement>('button[data-k]').forEach((b) => b.addEventListener('click', () => {
      if (!isHost) return;
      const k = b.dataset.k as keyof Settings;
      (r.settings as any)[k] = k === 'rounds' || k === 'timer' ? Number(b.dataset.v) : b.dataset.v;
      sfx.click();
      hostMembers(r);
    }));
    const foot = $('.ff-lfoot', el);
    if (isHost) {
      foot.innerHTML = `<button class="ff-btn ff-start">Start${icon('arrow')}</button>${r.members.length < 2 ? '<small>You can start alone to try it, but it is more fun with friends.</small>' : ''}`;
      $('.ff-start', foot).addEventListener('click', () => { sfx.click(); hostStart(r); });
    } else foot.innerHTML = `<div class="ff-waitline"><span class="ff-dots"><i></i><i></i><i></i></span>${r.playing ? 'A game is on. You are in the next one.' : `Waiting for ${esc(r.members.find((x) => x.id === 'host')?.name ?? 'the host')} to start`}</div>`;
  };
  r.paint();
}

function onGame(m: Extract<Msg, { t: 'game' }>) {
  const r = room!;
  r.playing = true;
  r.paint = null;
  const spots = m.ids.map((id) => pool.find((s) => s.id === id)).filter(Boolean) as Spot[];
  r.game = { spots, settings: m.settings, roster: m.roster, players: new Set(m.roster.map((x) => x.id)), totals: {}, rounds: [], lives: {}, outAt: {}, i: -1, guessed: new Set(), ctl: null, waiting: null };
  for (const p of m.roster) { r.game.totals[p.id] = 0; r.game.lives[p.id] = LIVES; }
}

function partyChips() {
  const g = room?.game;
  if (!g) return;
  const html = `
    <div class="ff-chip"><span>Round</span><b class="num">${g.i + 1}${royale(g.settings) ? '' : `<em>/${g.spots.length}</em>`}</b></div>
    ${royale(g.settings) ? `<div class="ff-chip ff-lives"><span>Lives</span><b>${hearts(g.lives[room!.me] ?? 0)}</b></div>` : `<div class="ff-chip"><span>Score</span><b class="num">${n0(g.totals[room!.me] ?? 0)}</b></div>`}
    <div class="ff-chip ff-ppl">${g.roster.filter((m) => g.players.has(m.id)).map((m) => `<span class="ff-av sm ${g.guessed.has(m.id) ? 'in' : ''}" style="--c:${m.color}" title="${esc(m.name)}${g.guessed.has(m.id) ? ' has guessed' : ''}">${esc(m.name[0]?.toUpperCase() ?? '?')}${g.guessed.has(m.id) ? icon('check') : ''}</span>`).join('')}</div>`;
  g.ctl?.chips?.(html);
  const hud = g.waiting && $('.ff-hud');
  if (hud) hud.innerHTML = html;
  if (g.waiting) {
    const left = g.roster.filter((m) => g.players.has(m.id) && !g.guessed.has(m.id));
    $('span', g.waiting).textContent = left.length ? `Waiting for ${left.map((x) => x.name).join(', ')}` : 'Everyone is in';
  }
}

function onRound(m: Extract<Msg, { t: 'round' }>) {
  const r = room!;
  const g = r.game;
  if (!g) return;
  g.i = m.i;
  g.guessed = new Set();
  g.waiting = null;
  const spot = g.spots[m.i];
  if (!spot) return;
  const ctl: RoundCtl = {};
  g.ctl = ctl;
  const area = g.settings.area as 'world' | RegionId;
  const send = (pin: Pin | null) => {
    if (r.host) hostGuess(r, 'host', m.i, pin);
    else r.guest?.send({ t: 'guess', i: m.i, pin });
  };
  const deadline = m.secs ? performance.now() + m.secs * 1000 : undefined;
  const out = royale(g.settings) && (g.lives[r.me] ?? 0) <= 0;
  roundScreen({ spot, chips: '', view: area, timer: 0, deadline, ctl, move: g.settings.move, next: g.spots[m.i + 1], label: `Round ${m.i + 1}`, kicker: out ? 'You are out: guess for fun' : royale(g.settings) ? 'Battle Royale' : `With friends · ${area === 'world' ? 'World' : REGIONS[area].name}` })
    .then((res) => {
      if (room !== r || g.i !== m.i) return;
      g.ctl = null;
      send(res.guess ? { lat: res.guess.lat, lng: res.guess.lng } : null);
      if (g.i === m.i && !g.waiting) partyWait();
    })
    .catch((e) => {
      if (room !== r) return;
      g.ctl = null;
      if (e === 'quit') { leaveRoom(); title(); return; }
      send(null);
      partyWait();
    });
  partyChips();
}

/** After my guess: the view stays, the map tucks away, and a card says who we are waiting for. */
function partyWait() {
  const g = room?.game;
  if (!g) return;
  const play = $('.ff-play');
  pano.enabled = true;
  if (play) play.classList.add('waiting');
  const card = h(`<div class="ff-waitcard"><b>${icon('check')}Pinned</b><span></span></div>`);
  (play ?? ui).append(card);
  g.waiting = card;
  partyChips();
}

function onGuessed(m: Extract<Msg, { t: 'guessed' }>) {
  const g = room?.game;
  if (!g || m.i !== g.i) return;
  const fresh = m.ids.filter((id) => !g.guessed.has(id));
  g.guessed = new Set(m.ids);
  if (fresh.length && !fresh.includes(room!.me)) sfx.pin();
  if (m.hurry && g.ctl?.hurry && !g.guessed.has(room!.me)) {
    const who = memberOf(m.ids[0]);
    g.ctl.hurry(m.hurry, `${who ? av(who) : ''}<b style="color:${who?.color ?? 'inherit'}">${esc(who?.name ?? 'Someone')} has guessed!</b><small>${m.hurry} seconds left</small>`);
  }
  partyChips();
}

function onReveal(m: Extract<Msg, { t: 'reveal' }>) {
  const r = room!;
  const g = r.game;
  if (!g || m.i !== g.i) return;
  // still pinning when the round ended: what is on the map goes in
  if (g.ctl?.end) { const c = g.ctl; g.ctl = null; c.end!(); }
  g.ctl = null;
  const spot = g.spots[m.i];
  const area = g.settings.area as 'world' | RegionId;
  const scaleKm = area === 'world' ? WORLD_SCALE_KM : REGIONS[area].scaleKm;
  const pts: Record<string, number> = {}, kms: Record<string, number> = {};
  for (const [id, p] of Object.entries(m.pins)) {
    kms[id] = p ? distanceKm(p.lat, p.lng, spot.lat, spot.lng) : Infinity;
    pts[id] = p ? scoreFor(kms[id], scaleKm) : 0;
    g.totals[id] = (g.totals[id] ?? 0) + pts[id];
  }
  g.rounds.push(pts);
  // Battle Royale: among those still in, the worst guess loses a life (all of them, if tied; nobody if all tie)
  const lost: string[] = [];
  if (royale(g.settings)) {
    const alive = Object.keys(m.pins).filter((id) => (g.lives[id] ?? 0) > 0);
    const low = Math.min(...alive.map((id) => pts[id]));
    if (alive.length > 1 && alive.some((id) => pts[id] > low)) for (const id of alive) if (pts[id] === low) { g.lives[id]--; lost.push(id); if (g.lives[id] <= 0) g.outAt[id] = m.i; }
  }
  if (r.me in m.pins) award(spot, pts[r.me]);
  partyResult(m.i, m.pins, pts, kms, lost);
}

const hearts = (n: number) => Array.from({ length: LIVES }, (_, k) => `<i class="hrt ${k < n ? 'on' : ''}">${icon('heart')}</i>`).join('');
/** Who leads: by points, or in Battle Royale by lives, then how late they went out, then points. */
function standings() {
  const g = room!.game!;
  const pts = (id: string) => g.totals[id] ?? 0;
  if (!royale(g.settings)) return [...g.roster].sort((a, b) => pts(b.id) - pts(a.id));
  return [...g.roster].sort((a, b) => (g.lives[b.id] ?? 0) - (g.lives[a.id] ?? 0) || (g.outAt[b.id] ?? 1e9) - (g.outAt[a.id] ?? 1e9) || pts(b.id) - pts(a.id));
}
/** Battle Royale is over once one (or nobody) is left with lives. */
const royaleOver = (g: NonNullable<Room['game']>) => royale(g.settings) && g.roster.filter((m) => g.players.has(m.id) && (g.lives[m.id] ?? 0) > 0).length <= 1;

function partyResult(i: number, pins: Record<string, Pin | null>, pts: Record<string, number>, kms: Record<string, number>, lost: string[] = []) {
  const r = room!;
  const g = r.game!;
  pano.enabled = false;
  ui.innerHTML = '';
  const spot = g.spots[i];
  const last = i === g.spots.length - 1 || royaleOver(g);
  const br = royale(g.settings);
  const order = Object.keys(pins).map((id) => memberOf(id)).filter(Boolean).sort((a, b) => pts[b!.id] - pts[a!.id]) as Member[];
  const best = order[0];
  const el = h(`
    <section class="ff-result ff-sidecard ff-partyres">
      <div class="ff-rmap"></div>
      <div class="ff-rcard wide">
        <div class="ff-rtop"><span class="ff-kicker">Round ${i + 1} of ${g.spots.length} · with friends</span></div>
        <div class="ff-rverdict">${best && pts[best.id] > 0 ? `${best.id === r.me ? 'You were' : `${esc(best.name)} was`} closest` : 'Nobody pinned it'}</div>
        <div class="ff-rplace"><b>${placeName(spot)}</b><span>${fmtCoord(spot.lat, spot.lng)}</span></div>
        <ol class="ff-board">
          ${order.map((m, k) => `<li class="${m.id === r.me ? 'me' : ''} ${br && (g.lives[m.id] ?? 0) <= 0 && !lost.includes(m.id) ? 'gone' : ''}"><span class="n">${k + 1}</span>${av(m, 'sm')}<span class="c">${esc(m.name)}${br ? `<i class="ff-hrts">${hearts(g.lives[m.id] ?? 0)}</i>` : ''}${lost.includes(m.id) ? `<em class="ff-lost">${(g.lives[m.id] ?? 0) <= 0 ? 'Out!' : '−1 life'}</em>` : ''}</span><span class="d">${pins[m.id] ? fmtKm(kms[m.id]) : 'no pin'}</span><b class="num">+${n0(pts[m.id])}</b></li>`).join('')}
        </ol>
        <div class="ff-tot" ${br ? 'hidden' : ''}><span>Total so far</span>${standings().filter((m) => m.id in g.totals).slice(0, 8).map((m) => `<i style="--c:${m.color}" title="${esc(m.name)}"><u>${esc(m.name)}</u><b class="num">${n0(g.totals[m.id])}</b></i>`).join('')}</div>
        <div class="ff-rfoot"><small class="ff-credit">${credit(spot)}</small>${r.host ? `<button class="ff-btn ff-next">${last ? 'Final results' : 'Next round'}${icon('arrow')}</button>` : `<div class="ff-waitline"><span class="ff-dots"><i></i><i></i><i></i></span>${esc(r.members.find((x) => x.id === 'host')?.name ?? 'The host')} starts the next one</div>`}</div>
      </div>
    </section>`);
  ui.append(el);
  const others = order.filter((m) => m.id !== r.me && pins[m.id]).map((m) => ({ at: pins[m.id]!, color: m.color, name: m.name }));
  const mine = pins[r.me];
  const me = memberOf(r.me);
  map.pinColor = me?.color ?? '#e2553a';
  const list: LatLng[] = [spot, ...Object.values(pins).filter(Boolean) as Pin[]];
  resultMap(el, [{ answer: spot, guess: mine ?? undefined, others }], list);
  const myPts = pts[r.me] ?? 0;
  sfx.reveal(myPts);
  if (best?.id === r.me && myPts > 0) confetti({ y: innerHeight - 200, count: 120 });
  if (lost.includes(r.me)) { sfx.lose(); shake($('.ff-rcard', el)); }
  if (r.host) keyNext(el, '.ff-next', () => { if (room !== r) return; if (last) { r.host!.broadcast({ t: 'final' }); partyFinal(); } else hostRound(r, i + 1); });
  if (br) $('.ff-kicker', el).textContent = `Round ${i + 1} · Battle Royale · ${g.roster.filter((m) => (g.lives[m.id] ?? 0) > 0).length} left`;
}

function partyFinal() {
  const r = room!;
  const g = r.game!;
  r.playing = false;
  map.pinColor = '#e2553a';
  ui.innerHTML = '';
  pano.setSpin(3);
  const st = standings();
  const win = st[0];
  if (win?.id === r.me) { sfx.fanfare(); confetti({ count: 260 }); } else sfx.reveal(3000);
  save.games++;
  persist();
  const sub = (m: Member) => royale(g.settings) ? ((g.lives[m.id] ?? 0) > 0 ? `${g.lives[m.id]} ${g.lives[m.id] === 1 ? 'life' : 'lives'} left` : `out in round ${(g.outAt[m.id] ?? 0) + 1}`) : n0(g.totals[m.id] ?? 0);
  const pod = [st[1], st[0], st[2]].map((m, k) => m ? `<div class="ff-podc p${[2, 1, 3][k]}" style="--c:${m.color}">${av(m, 'big')}<b>${esc(m.name)}</b><span class="num">${sub(m)}</span><i>${[2, 1, 3][k]}</i></div>` : '<div></div>').join('');
  const el = h(`
    <section class="ff-duelintro ff-duelend won ff-partyend">
      <div class="ff-veil"></div>
      <div class="ff-endword">${win ? (win.id === r.me ? 'You win!' : `${esc(win.name)} wins!`) : 'Game over'}</div>
      <div class="ff-podium">${pod}</div>
      ${st.length > 3 ? `<ol class="ff-board dark">${st.slice(3).map((m, k) => `<li><span class="n">${k + 4}</span>${av(m, 'sm')}<span class="c">${esc(m.name)}</span><b class="num">${n0(g.totals[m.id] ?? 0)}</b></li>`).join('')}</ol>` : ''}
      <div class="ff-vsbtns"><button class="ff-btn ghost ff-menu">Leave room</button>${r.host ? `<button class="ff-btn ff-again">${icon('redo')}Play again</button>` : `<div class="ff-waitline light"><span class="ff-dots"><i></i><i></i><i></i></span>${esc(r.members.find((x) => x.id === 'host')?.name ?? 'The host')} can start another</div>`}</div>
    </section>`);
  ui.append(el);
  $('.ff-menu', el).addEventListener('click', () => { sfx.click(); leaveRoom(); title(); });
  if (r.host) $('.ff-again', el).addEventListener('click', () => {
    sfx.click();
    r.playing = false;
    r.host!.broadcast({ t: 'lobby' });
    r.host!.broadcast({ t: 'members', members: r.members, settings: r.settings, playing: false });
    lobby();
  });
}

// ---------------------------------------------------------------- passport

function passport() {
  ui.innerHTML = '';
  const byRegion = new Map<RegionId, string[]>();
  for (const s of pool) {
    const l = byRegion.get(s.region) ?? [];
    if (!l.includes(s.country)) l.push(s.country);
    byRegion.set(s.region, l);
  }
  const have = Object.keys(save.stamps).length;
  const tint = (p: number) => (p >= 4500 ? 'gold' : p >= 2500 ? 'silver' : 'ink');
  const el = h(`
    <section class="ff-passport">
      <div class="ff-veil"></div>
      <div class="ff-pbook">
        <div class="ff-phead"><div><b>Passport</b><small>${have} of ${countryCount()} countries stamped · a gold stamp means a guess of 4,500 or better there</small></div><button class="ff-btn ghost ff-pclose">Back</button></div>
        <div class="ff-pages">
          ${(Object.keys(REGIONS) as RegionId[]).filter((r) => byRegion.has(r)).map((r) => `
            <h3>${REGIONS[r].name}</h3>
            <div class="ff-stamps">${byRegion.get(r)!.sort().map((c) => {
              const p = save.stamps[c];
              return p === undefined
                ? `<div class="ff-st empty"><span>${esc(c)}</span></div>`
                : `<div class="ff-st ${tint(p)}" style="--rot:${((hashStr(c) % 15) - 7)}deg"><span>${esc(c)}</span><small>${n0(p)}</small></div>`;
            }).join('')}</div>`).join('')}
        </div>
      </div>
    </section>`);
  ui.append(el);
  $('.ff-pclose', el).addEventListener('click', () => { sfx.click(); title(); });
}

boot();
