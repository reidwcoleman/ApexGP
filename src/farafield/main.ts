// Far Afield: an original where-in-the-world game. You stand inside a real 360° street-level photo
// (Wikimedia Commons, CC BY-SA), look around, drop a pin on the map, and score by how close you get.
// Five rounds a trip; World, five regions, and a Daily Trip everyone gets the same five of.
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-800.css';
import '@fontsource/lilita-one/latin-400.css';
import './ui.css';
import { Pano } from './pano.ts';
import { WorldMap, type LatLng } from './map.ts';
import { Sfx } from './sfx.ts';
import { REGIONS, WORLD_SCALE_KM, distanceKm, scoreFor, fmtKm, fmtCoord, pickRounds, rng, hashStr, todayKey, type Spot, type ModeId, type RegionId } from './geo.ts';

const ROUNDS = 5;
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n0 = (v: number) => v.toLocaleString('en-US');

interface Save { best: Partial<Record<ModeId, number>>; daily: Record<string, number>; recent: number[]; timer: number; games: number }
const SKEY = 'farafield.v1';
function readSave(): Save {
  try { return { best: {}, daily: {}, recent: [], timer: 0, games: 0, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { best: {}, daily: {}, recent: [], timer: 0, games: 0 }; }
}
const save = readSave();
const persist = () => localStorage.setItem(SKEY, JSON.stringify(save));

interface RoundResult { spot: Spot; guess: LatLng | null; km: number; points: number; secs: number }

const ui = $('#ui');
const pano = new Pano($<HTMLCanvasElement>('#gl'));
const map = new WorldMap();
const sfx = new Sfx();
addEventListener('pointerdown', () => sfx.unlock(), { once: true });
addEventListener('keydown', () => sfx.unlock(), { once: true });
const step = (t: string, p: number) => { $('#loading .lstep').textContent = t; $('#loading .lbar b').style.width = p * 100 + '%'; };

let pool: Spot[] = [];

async function boot() {
  step('Unfolding the map', 0.3);
  try {
    pool = await (await fetch(`${import.meta.env.BASE_URL}farafield/locations.json`)).json();
  } catch (e) {
    $('#loading .lerr').textContent = 'Could not load the places list. ' + String(e);
    return;
  }
  step('Finding somewhere to stand', 0.7);
  // the title screen stands somewhere real too
  const bg = pool[Math.floor(Math.random() * pool.length)];
  try { await Promise.race([pano.show(bg.url, { spin: 2.2 }), new Promise((r) => setTimeout(r, 6000))]); } catch { /* fine */ }
  step('Ready', 1);
  $('#loading').classList.add('done');
  title();
}

// ---------------------------------------------------------------- title

function modeName(m: ModeId) { return m === 'world' ? 'World' : m === 'daily' ? 'Daily Trip' : REGIONS[m].name; }

function title() {
  pano.enabled = false;
  pano.setSpin(2.2);
  ui.innerHTML = '';
  const today = todayKey();
  const dailyDone = save.daily[today];
  const counts = new Map<RegionId, number>();
  for (const s of pool) counts.set(s.region, (counts.get(s.region) ?? 0) + 1);
  const regions = (Object.keys(REGIONS) as RegionId[]).filter((r) => (counts.get(r) ?? 0) >= 12);
  const countries = new Set(pool.map((s) => s.country)).size;
  const best = (m: ModeId) => save.best[m] ? `<span class="ff-best">Best ${n0(save.best[m]!)}</span>` : '<span class="ff-best muted">Not played yet</span>';
  const el = h(`
    <section class="ff-title">
      <div class="ff-veil"></div>
      <div class="ff-tcol">
        <div class="ff-logo"><span>Far</span><span>Afield</span></div>
        <p class="ff-tag">You wake up somewhere on Earth. Look around, read the road, then drop a pin.</p>
        <div class="ff-stats"><b>${n0(pool.length)}</b> real places <i></i> <b>${countries}</b> countries <i></i> <b>${ROUNDS}</b> rounds a trip</div>
        <button class="ff-daily" data-mode="daily">
          <span class="ff-stamp">${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
          <span class="ff-dtext"><b>Daily Trip</b><small>${dailyDone !== undefined ? `You scored ${n0(dailyDone)} today. Same five for everyone, new ones tomorrow.` : 'The same five places for everyone today'}</small></span>
          <span class="ff-go">${dailyDone !== undefined ? 'Replay' : 'Go'}</span>
        </button>
        <div class="ff-modes">
          <button class="ff-mode world" data-mode="world"><b>World</b><small>Anywhere at all</small>${best('world')}</button>
          ${regions.map((r) => `<button class="ff-mode ${r}" data-mode="${r}"><b>${REGIONS[r].name}</b><small>${REGIONS[r].blurb}</small>${best(r)}</button>`).join('')}
        </div>
        <div class="ff-opts">
          <span class="ff-olabel">Round timer</span>
          <div class="ff-seg" role="radiogroup">
            ${[0, 120, 60, 30].map((t) => `<button role="radio" data-t="${t}" class="${save.timer === t ? 'on' : ''}">${t === 0 ? 'Off' : t >= 60 ? t / 60 + ' min' : t + ' s'}</button>`).join('')}
          </div>
          <button class="ff-sound ${sfx.on ? 'on' : ''}" aria-label="Sound">${sfx.on ? 'Sound on' : 'Sound off'}</button>
        </div>
      </div>
      <a class="ff-back" href="./">Back to games</a>
    </section>`);
  ui.append(el);
  el.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => { sfx.click(); startTrip(b.dataset.mode as ModeId); }));
  el.querySelectorAll<HTMLButtonElement>('.ff-seg button').forEach((b) => b.addEventListener('click', () => {
    save.timer = Number(b.dataset.t); persist(); sfx.click();
    el.querySelectorAll('.ff-seg button').forEach((x) => x.classList.toggle('on', x === b));
  }));
  const snd = $('.ff-sound', el);
  snd.addEventListener('click', () => { sfx.setOn(!sfx.on); snd.classList.toggle('on', sfx.on); snd.textContent = sfx.on ? 'Sound on' : 'Sound off'; sfx.click(); });
}

// ---------------------------------------------------------------- a trip

async function startTrip(mode: ModeId) {
  const daily = mode === 'daily';
  const src = mode === 'world' || daily ? pool : pool.filter((s) => s.region === mode);
  const seed = daily ? hashStr('farafield:' + todayKey()) : (Math.random() * 2 ** 32) >>> 0;
  const spots = pickRounds(src, ROUNDS, rng(seed), daily ? new Set() : new Set(save.recent));
  const scaleKm = mode === 'world' || daily ? WORLD_SCALE_KM : REGIONS[mode].scaleKm;
  const results: RoundResult[] = [];
  const spares = src.filter((s) => !spots.includes(s));

  for (let i = 0; i < spots.length; i++) {
    let r: RoundResult | null = null;
    while (!r) {
      try { r = await playRound(mode, i, spots, results, scaleKm); }
      catch (e) {
        if (e === 'quit') { title(); return; }
        // that photo would not load: stand somewhere else instead
        console.warn('[farafield] skipping a spot that failed to load', spots[i].page, e);
        const alt = spares.splice(Math.floor(Math.random() * spares.length), 1)[0];
        if (!alt) { title(); return; }
        spots[i] = alt;
      }
    }
    results.push(r);
    const next = await showResult(mode, i, results, scaleKm, spots[i + 1]);
    if (next === 'quit') { title(); return; }
  }
  const total = results.reduce((a, r) => a + r.points, 0);
  const prevBest = save.best[mode] ?? 0;
  if (total > prevBest) save.best[mode] = total;
  if (daily && save.daily[todayKey()] === undefined) save.daily[todayKey()] = total;
  save.recent = [...results.map((r) => r.spot.id), ...save.recent].slice(0, 60);
  save.games++;
  persist();
  await summary(mode, results, total, total > prevBest && prevBest > 0);
  title();
}

function hud(mode: ModeId, round: number, results: RoundResult[]) {
  const total = results.reduce((a, r) => a + r.points, 0);
  return h(`
    <section class="ff-play">
      <div class="ff-top">
        <div class="ff-chip"><span>Round</span><b>${round + 1}<em>/${ROUNDS}</em></b></div>
        <div class="ff-chip"><span>Score</span><b>${n0(total)}</b></div>
        <div class="ff-chip mode"><span>Trip</span><b>${modeName(mode)}</b></div>
        <div class="ff-spacer"></div>
        <div class="ff-timer" hidden><b>0:00</b></div>
        <button class="ff-quit" aria-label="Leave trip">Leave</button>
      </div>
      <div class="ff-hint">Drag to look around · scroll or pinch to zoom</div>
      <div class="ff-mapcard">
        <div class="ff-mapslot"></div>
        <div class="ff-mapbar">
          <button class="ff-pinlock" aria-label="Keep map open" title="Keep the map open">Pin map</button>
          <button class="ff-guess" disabled>Drop a pin on the map</button>
        </div>
      </div>
      <button class="ff-mapfab">Map</button>
      <div class="ff-loadveil"><div class="ff-compass"></div><span>Dropping you somewhere…</span></div>
    </section>`);
}

function playRound(mode: ModeId, i: number, spots: Spot[], results: RoundResult[], scaleKm: number): Promise<RoundResult> {
  return new Promise((resolve, reject) => {
    const spot = spots[i];
    ui.innerHTML = '';
    const el = hud(mode, i, results);
    ui.append(el);
    const card = $('.ff-mapcard', el), slot = $('.ff-mapslot', el), guessBtn = $<HTMLButtonElement>('.ff-guess', el);
    slot.append(map.el);
    map.clear();
    map.interactive = true;
    if (mode in REGIONS) { const b = REGIONS[mode as RegionId].box; map.fit([{ lat: b[0], lng: b[1] }, { lat: b[2], lng: b[3] }], 8, false); }
    else map.fit([], 0, false);
    if (localStorage.getItem('farafield.mapPinned') === '1') card.classList.add('pinned');
    $('.ff-pinlock', el).classList.toggle('on', card.classList.contains('pinned'));
    let done = false, t0 = 0, timerId = 0;
    map.onPin = () => {
      sfx.pin();
      guessBtn.disabled = false;
      guessBtn.textContent = 'Guess';
    };
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(timerId);
      cleanup();
      const guess = map.pin;
      const km = guess ? distanceKm(guess.lat, guess.lng, spot.lat, spot.lng) : Infinity;
      const points = guess ? scoreFor(km, scaleKm) : 0;
      sfx.guess();
      resolve({ spot, guess, km, points, secs: (performance.now() - t0) / 1000 });
    };
    guessBtn.addEventListener('click', () => { if (map.pin) finish(); });
    $('.ff-pinlock', el).addEventListener('click', (e) => {
      const on = card.classList.toggle('pinned');
      (e.currentTarget as HTMLElement).classList.toggle('on', on);
      localStorage.setItem('farafield.mapPinned', on ? '1' : '0');
      map.invalidate();
    });
    // hover grows the map on desktop; the button opens it as a sheet on touch
    let leaveT = 0;
    card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(leaveT); card.classList.add('big'); } });
    card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') leaveT = window.setTimeout(() => card.classList.remove('big'), 450); });
    $('.ff-mapfab', el).addEventListener('click', () => { card.classList.add('sheet'); sfx.click(); });
    const closeSheet = h('<button class="ff-sheetclose" aria-label="Back to the view">Back to the view</button>');
    card.prepend(closeSheet);
    closeSheet.addEventListener('click', () => card.classList.remove('sheet'));
    $('.ff-quit', el).addEventListener('click', () => {
      const d = h(`<div class="ff-modal"><div class="ff-mbox"><b>Leave this trip?</b><p>Your score so far won't be saved.</p><div><button class="ff-btn ghost">Keep playing</button><button class="ff-btn">Leave</button></div></div></div>`);
      el.append(d);
      d.querySelector('.ghost')!.addEventListener('click', () => d.remove());
      d.querySelectorAll('.ff-btn')[1].addEventListener('click', () => { done = true; clearInterval(timerId); cleanup(); reject('quit'); });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') { if (map.pin) { e.preventDefault(); finish(); } }
      else if (e.key === 'm' || e.key === 'M') card.classList.toggle('pinned');
    };
    addEventListener('keydown', onKey);
    const cleanup = () => removeEventListener('keydown', onKey);

    pano.enabled = false;
    pano.show(spot.url).then(() => {
      $('.ff-loadveil', el).classList.add('gone');
      pano.enabled = true;
      pano.resetFirstLook();
      pano.onFirstLook = () => $('.ff-hint', el)?.classList.add('gone');
      t0 = performance.now();
      // warm the next photo while this one is being looked at
      if (spots[i + 1]) pano.load(spots[i + 1].url).catch(() => {});
      if (save.timer > 0) {
        const tEl = $('.ff-timer', el);
        tEl.hidden = false;
        const end = performance.now() + save.timer * 1000;
        const paint = () => {
          const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
          tEl.querySelector('b')!.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
          tEl.classList.toggle('low', left <= 10);
          if (left <= 5 && left > 0) sfx.warn();
          if (left <= 0) finish();
        };
        paint();
        timerId = window.setInterval(paint, 1000);
      }
    }).catch((e) => { if (!done) { done = true; cleanup(); reject(e); } });
  });
}

// ---------------------------------------------------------------- round result

function verdict(points: number, km: number) {
  if (points >= 4950) return 'Spot on';
  if (points >= 4500) return 'So close';
  if (points >= 3500) return 'Great guess';
  if (points >= 2000) return 'Right part of the world';
  if (points >= 700) return 'Warm-ish';
  if (km === Infinity) return 'No pin, no points';
  return 'Way off';
}

function credit(s: Spot) {
  return `Photo <a href="${esc(s.page)}" target="_blank" rel="noopener">${esc(s.artist || 'Wikimedia Commons')}</a> · ${esc(s.license || 'CC BY-SA')} · Wikimedia Commons`;
}

function showResult(mode: ModeId, i: number, results: RoundResult[], scaleKm: number, next?: Spot): Promise<'next' | 'quit'> {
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
          <div class="ff-rtop">
            <div class="ff-rround">Round ${i + 1} of ${ROUNDS}</div>
            <div class="ff-rverdict">${verdict(r.points, r.km)}</div>
          </div>
          <div class="ff-rnums">
            <div><span>Points</span><b class="ff-count">0</b></div>
            <div><span>Distance</span><b>${r.guess ? fmtKm(r.km) : '—'}</b></div>
            <div><span>Trip total</span><b>${n0(total)}</b></div>
          </div>
          <div class="ff-bar"><i style="--p:0"></i></div>
          <div class="ff-rplace"><b>${r.spot.place && r.spot.place !== r.spot.country ? esc(r.spot.place.replace(/,.*$/, '')) + ', ' : ''}${esc(r.spot.country)}</b><span>${fmtCoord(r.spot.lat, r.spot.lng)}</span>
            <a href="https://www.openstreetmap.org/?mlat=${r.spot.lat}&mlon=${r.spot.lng}#map=15/${r.spot.lat}/${r.spot.lng}" target="_blank" rel="noopener">Open in OpenStreetMap</a></div>
          <div class="ff-rfoot"><small class="ff-credit">${credit(r.spot)}</small><button class="ff-btn ff-next">${last ? 'See the trip' : 'Next place'}</button></div>
        </div>
      </section>`);
    ui.append(el);
    $('.ff-rmap', el).append(map.el);
    map.interactive = false;
    map.reveal([{ guess: r.guess ?? undefined, answer: r.spot, label: undefined }]);
    const cardH = () => $('.ff-rcard', el).getBoundingClientRect().height + 30;
    requestAnimationFrame(() => (r.guess ? map.fit([r.guess, r.spot], innerWidth < 700 ? 64 : 90, true, cardH()) : map.setView(r.spot.lat, r.spot.lng, 4, true)));
    // count the points up
    const cEl = $('.ff-count', el), bar = $<HTMLElement>('.ff-bar i', el);
    const t0 = performance.now();
    let ticks = 0;
    const anim = () => {
      const t = Math.min(1, (performance.now() - t0 - 500) / 900);
      if (t < 0) { requestAnimationFrame(anim); return; }
      const e = 1 - (1 - t) ** 3;
      cEl.textContent = n0(Math.round(r.points * e));
      bar.style.setProperty('--p', String((r.points / 5000) * e));
      if (Math.floor(t * 10) > ticks) { ticks++; sfx.tick(ticks); }
      if (t < 1) requestAnimationFrame(anim); else sfx.reveal(r.points);
    };
    requestAnimationFrame(anim);
    if (next) pano.load(next.url).catch(() => {});
    const go = () => { removeEventListener('keydown', onKey); sfx.click(); resolve('next'); };
    const onKey = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); } };
    setTimeout(() => addEventListener('keydown', onKey), 400);
    $('.ff-next', el).addEventListener('click', go);
  });
}

// ---------------------------------------------------------------- summary

function summary(mode: ModeId, results: RoundResult[], total: number, newBest: boolean): Promise<void> {
  return new Promise((resolve) => {
    ui.innerHTML = '';
    sfx.fanfare();
    const rank = total >= 22000 ? 'Globetrotter' : total >= 17000 ? 'Seasoned traveller' : total >= 11000 ? 'Backpacker' : total >= 5000 ? 'Day tripper' : 'Lost tourist';
    const el = h(`
      <section class="ff-result ff-summary">
        <div class="ff-rmap"></div>
        <div class="ff-rcard wide">
          <div class="ff-rtop"><div class="ff-rround">${modeName(mode)} · trip complete</div><div class="ff-rverdict">${rank}</div></div>
          <div class="ff-total"><b>${n0(total)}</b><span>of ${n0(ROUNDS * 5000)}</span>${newBest ? '<em>New best</em>' : ''}</div>
          <ol class="ff-rows">
            ${results.map((r, k) => `<li><span class="n">${k + 1}</span><span class="c">${esc(r.spot.country)}</span><span class="d">${r.guess ? fmtKm(r.km) : 'no pin'}</span><b>${n0(r.points)}</b></li>`).join('')}
          </ol>
          <div class="ff-rfoot"><button class="ff-btn ghost ff-share">Copy result</button><button class="ff-btn ff-again">Play again</button></div>
        </div>
      </section>`);
    ui.append(el);
    $('.ff-rmap', el).append(map.el);
    map.interactive = false;
    map.reveal(results.map((r, k) => ({ guess: r.guess ?? undefined, answer: r.spot, label: String(k + 1) })));
    const pts: LatLng[] = [];
    for (const r of results) { pts.push(r.spot); if (r.guess) pts.push(r.guess); }
    requestAnimationFrame(() => {
      const card = $('.ff-rcard', el).getBoundingClientRect();
      // wide screens: the card sits at the right; narrow: along the bottom
      if (innerWidth >= 1000) map.fit(pts, 70, true, 70, innerWidth - card.left + 40);
      else map.fit(pts, 56, true, card.height + 30);
    });
    $('.ff-again', el).addEventListener('click', () => { sfx.click(); resolve(); });
    $('.ff-share', el).addEventListener('click', async (e) => {
      const text = `Far Afield · ${modeName(mode)}${mode === 'daily' ? ' ' + todayKey() : ''}: ${n0(total)} / ${n0(ROUNDS * 5000)}\n${results.map((r, k) => `${k + 1}. ${n0(r.points)}`).join('  ')}`;
      try { await navigator.clipboard.writeText(text); (e.target as HTMLElement).textContent = 'Copied'; } catch { (e.target as HTMLElement).textContent = 'Could not copy'; }
    });
  });
}

boot();
