// Topside: an original climbing race. Everyone starts at the bottom of the same tall tower of
// platforms (moving, crumbling, icy, blinking, bouncy, lasers, wind) and races to the top. Fall and you
// fall all the way down to whatever catches you; each summit floor stops a fall, so it doubles as a
// checkpoint. Race friends online (a host opens a room, friends join with a 4-letter code) or bots.
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/lilita-one/latin-400.css';
import './ui.css';
import { makeCourse, rng, metres, LENGTHS, THEMES, sectionAt, type Length, type Course } from './course.ts';
import { newBody, step, Crumbles, STEP, type Pad, type Event, type Body } from './body.ts';
import { Bot, BOT_NAMES } from './bot.ts';
import { Painter, type Climber } from './draw.ts';
import { Sfx } from './sfx.ts';
import { RoomHost, RoomGuest, COLORS, MAX_PLAYERS, type Member, type Msg, type Settings, type Pose } from './net.ts';
import { inviteLink } from '../core/invite';
import { chromebook } from '../core/chromebook';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const touch = matchMedia('(pointer: coarse)').matches;
const q = new URLSearchParams(location.search);
const ui = $('#ui');
const lean = chromebook();
const paint = new Painter($<HTMLCanvasElement>('#view'), lean);
const sfx = new Sfx();
addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
addEventListener('keydown', () => sfx.unlock(), { capture: true });

// ---- save ------------------------------------------------------------------------------------------
interface Save { name: string; best: Partial<Record<Length, number>>; wins: number; races: number; length: Length; diff: number }
const KEY = 'topside.v1';
const save: Save = (() => {
  const d: Save = { name: '', best: {}, wins: 0, races: 0, length: 'long', diff: 1 };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return d; }
})();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };

const LEN_INFO: Record<Length, { name: string; about: string }> = {
  short: { name: 'Short', about: '3 stages, about a minute' },
  long: { name: 'Long', about: '6 stages, about 3 minutes' },
  marathon: { name: 'Marathon', about: '12 stages, about 6 minutes' },
};
// bots stop to look around after some landings (chance, shortest and longest pause in seconds)
const DIFFS = [
  { name: 'Easy', skill: [0.15, 0.35], pause: [0.8, 0.6, 2.2] },
  { name: 'Normal', skill: [0.45, 0.7], pause: [0.55, 0.3, 1.5] },
  { name: 'Hard', skill: [0.85, 1], pause: [0.15, 0.15, 0.5] },
];
const fmt = (s: number) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; };
const nth = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

// ---- input -----------------------------------------------------------------------------------------
const held = { left: false, right: false, jump: false };
const tch = { left: false, right: false, jump: false };
const KEYMAP: Record<string, keyof typeof held> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump' };
addEventListener('keydown', (e) => {
  const k = KEYMAP[e.code];
  if (k && R && !(e.target instanceof HTMLInputElement)) { held[k] = true; e.preventDefault(); }
  if (e.code === 'Escape' && R) leaveAsk();
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) held[k] = false; });
addEventListener('blur', () => { held.left = held.right = held.jump = false; });
const pad = (): Pad => ({ left: held.left || tch.left, right: held.right || tch.right, jump: held.jump || tch.jump });

// ---- the race --------------------------------------------------------------------------------------
interface BotRun { bot: Bot; cr: Crumbles; k: Climber; pause: number; lastK: number }
interface Race {
  course: Course;
  goAt: number; // performance.now() of GO
  simT: number;
  me: Climber;
  cr: Crumbles;
  who: Climber[];
  bots: BotRun[];
  online: boolean;
  isHost: boolean;
  times: Record<string, number>;
  best: Record<string, number>;
  firstDone: number | null;
  ended: boolean;
  reached: number;
  lastSend: number;
  beeped: number;
  targets: Map<string, { p: Pose; at: number }>;
  length: Length;
  seed: number;
}
let R: Race | null = null;
/** (tests: ?pilot=1 climbs for you) */
let pilot: Bot | null = null;
let raf = 0;
let lastFrame = performance.now();
const GRACE = 30; // seconds the others get after the winner

function climber(id: string, name: string, color: string, x: number, me = false, bot = false): Climber {
  const b = newBody(x);
  return { id, name, color, b, me, bot };
}

function startRace(seed: number, length: Length, roster: Member[], myId: string, goIn: number, online: boolean, isHost: boolean) {
  stopRace();
  const course = makeCourse(seed, length);
  paint.setCourse(course);
  const n = roster.length;
  const startX = (i: number) => course.W / 2 + (i - (n - 1) / 2) * Math.min(70, 600 / Math.max(1, n));
  const who: Climber[] = roster.map((m, i) => climber(m.id, m.name, m.color, startX(i), m.id === myId, !!m.bot));
  const me = who.find((k) => k.me)!;
  const r = rng(seed ^ 0x5bd1e995);
  const d = DIFFS[online ? 1 : save.diff];
  const bots: BotRun[] = isHost || !online
    ? who.filter((k) => k.bot).map((k) => ({ bot: new Bot(course, d.skill[0] + (d.skill[1] - d.skill[0]) * r(), rng(Math.floor(r() * 1e9))), cr: new Crumbles(), k, pause: 0, lastK: -1 }))
    : [];
  pilot = q.get('pilot') ? new Bot(course, 1, rng(seed)) : null;
  R = {
    course, goAt: performance.now() + goIn, simT: -goIn / 1000, me, cr: new Crumbles(), who, bots, online, isHost,
    times: {}, best: {}, firstDone: null, ended: false, reached: -1, lastSend: 0, beeped: 4, targets: new Map(), length, seed,
  };
  paint.camX = course.W / 2; paint.camY = me.b.y; paint.follow(me.b.x, me.b.y, 1, true);
  document.body.dataset.screen = 'race';
  ui.innerHTML = `<div class="race-ui">
      <button class="ib leave" type="button" aria-label="Leave race" title="Leave (Esc)">✕</button>
      <button class="ib snd" type="button" aria-label="Sound">${sfx.on ? '🔊' : '🔈'}</button>
    </div>
    ${touch ? `<div class="pads"><div class="lr"><button class="pd l" aria-label="Left">◀</button><button class="pd r" aria-label="Right">▶</button></div><button class="pd j" aria-label="Jump">JUMP</button></div>` : ''}
    <div class="results" hidden></div>`;
  $('.leave', ui).addEventListener('click', () => leaveAsk());
  $('.snd', ui).addEventListener('click', (e) => { sfx.setOn(!sfx.on); (e.currentTarget as HTMLElement).textContent = sfx.on ? '🔊' : '🔈'; });
  if (touch) {
    const bind = (sel: string, k: keyof typeof tch) => {
      const el = $(sel, ui);
      const on = (e: PointerEvent) => { e.preventDefault(); tch[k] = true; el.classList.add('on'); };
      const off = () => { tch[k] = false; el.classList.remove('on'); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
    };
    bind('.pd.l', 'left'); bind('.pd.r', 'right'); bind('.pd.j', 'jump');
  }
  paint.flash(course.sections[0].name, `${LEN_INFO[length].name} course · ${metres(course.topY)} m to the top`);
  lastFrame = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
}

function stopRace() {
  R = null;
  held.left = held.right = held.jump = false;
  tch.left = tch.right = tch.jump = false;
}

function onEvent(k: Climber, e: Event) {
  const b = k.b, me = k.me;
  const near = R && Math.abs(b.y - R.me.b.y) < 500;
  if (e === 'jump') { if (me) sfx.jump(); if (near) paint.puff(b.x, b.y, 5, 'rgba(255,255,255,0.7)', 80, 30); }
  if (e === 'land') { if (me) sfx.land(); if (near) paint.puff(b.x, b.y, 6); }
  if (e === 'bounce') { if (me) { sfx.bounce(); paint.shake = 0.25; } if (near) paint.sparks(b.x, b.y, '#ff6aa8', 14); }
  if (e === 'zap') { if (me) { sfx.zap(); paint.shake = 0.5; } if (near) paint.sparks(b.x, b.y - 20, '#ffe14d', 20); }
  if (e === 'crumble' && me) sfx.crumble();
  if (e === 'bigfall') {
    const m = Math.round((b.y - b.fallFrom) / 20);
    if (me) { sfx.thud(); paint.shake = 0.9; paint.flash('OOF!', `You fell ${m} m`); }
    if (near) paint.puff(b.x, b.y, 14, 'rgba(255,255,255,0.85)', 220, 90);
  }
}

function simStep(t: number) {
  if (!R) return;
  const c = R.course;
  const me = R.me;
  if (me.done === undefined) {
    step(me.b, pilot ? pilot.update(me.b, t, R.cr, STEP) : pad(), c, t, R.cr, (e) => onEvent(me, e));
    // summits reached
    if (me.b.ground?.floor && me.b.ground.y < 0) {
      const i = c.sections.findIndex((s) => s.y1 === me.b.ground!.y);
      if (i > R.reached) {
        R.reached = i;
        if (i < c.sections.length - 1) {
          sfx.summit();
          paint.flash(`SUMMIT ${i + 1}`, `Checkpoint! Next up: ${THEMES[c.sections[i + 1].theme].name}`);
          paint.sparks(me.b.x, me.b.y - 20, '#ffd23f', 24);
        }
      }
      if (me.b.ground.y === c.topY) finished(me, t);
    }
  }
  for (const br of R.bots) {
    const k = br.k;
    if (k.done !== undefined) continue;
    // weaker bots stop to look around now and then
    if (br.pause > 0) { br.pause -= STEP; step(k.b, { left: false, right: false, jump: false }, c, t, br.cr, (e) => onEvent(k, e)); continue; }
    const p = br.bot.update(k.b, t, br.cr, STEP);
    step(k.b, p, c, t, br.cr, (e) => {
      onEvent(k, e);
      const [chance, lo, hi] = DIFFS[R!.online ? 1 : save.diff].pause;
      if (e === 'land' && Math.random() < chance) br.pause = lo + Math.random() * (hi - lo);
    });
    if (k.b.ground?.floor && k.b.ground.y === c.topY) finished(k, t);
  }
  for (const k of R.who) R.best[k.id] = Math.min(R.best[k.id] ?? 0, k.b.y);
}

function finished(k: Climber, t: number) {
  if (!R || k.done !== undefined) return;
  k.done = t;
  if (R.firstDone === null) R.firstDone = t;
  const place = Object.keys(R.times).length + 1;
  if (!R.online || R.isHost) R.times[k.id] = t;
  if (k.me) {
    paint.confetti(k.b.x, k.b.y - 30);
    if (R.online && !R.isHost) P?.guest?.send({ t: 'done', time: t });
    const p = R.online && !R.isHost ? null : place;
    if (p === 1 || (p === null && R.firstDone === t)) { sfx.win(); paint.flash('YOU MADE IT!', `${fmt(t)} · first to the top!`); }
    else { sfx.summit(); paint.flash('YOU MADE IT!', fmt(t)); }
    if (!R.online) {
      const b = save.best[R.length];
      if (b === undefined || t < b) save.best[R.length] = t;
      store();
    }
  } else if (R.firstDone === t && !R.me.done) {
    paint.flash(`${k.name} reached the top!`, `${GRACE} seconds left to finish`);
    sfx.lose();
  }
}

/** host / solo: is the race over? */
function checkEnd() {
  if (!R || R.ended || (R.online && !R.isHost)) return;
  const all = R.who.every((k) => k.done !== undefined || (R!.online && !P?.members.some((m) => m.id === k.id) && !k.bot));
  const timeUp = R.firstDone !== null && R.simT - R.firstDone > GRACE;
  if (!all && !timeUp) return;
  const heights: Record<string, number> = {};
  for (const k of R.who) heights[k.id] = metres(R.best[k.id] ?? k.b.y);
  if (R.online) P?.host?.broadcast({ t: 'results', times: R.times, heights });
  showResults(R.times, heights);
}

// ---- networking during a race ----------------------------------------------------------------------
const poseOf = (k: Climber): Pose => [Math.round(k.b.x), Math.round(k.b.y), Math.round(k.b.vx), Math.round(k.b.vy), k.b.face, k.b.ground ? 1 : 0, k.b.stun > 0 ? 1 : 0, k.done ?? -1];
const GROUND_STUB = { id: -1, x: 0, y: 0, w: 0, kind: 'solid', sec: 0 } as Body['ground'];

function netTick(now: number) {
  if (!R?.online || now - R.lastSend < 66) return;
  R.lastSend = now;
  if (R.isHost && P?.host) {
    const p: Record<string, Pose> = {};
    for (const k of R.who) {
      if (k.me || k.bot) p[k.id] = poseOf(k);
      else { const tg = R.targets.get(k.id); if (tg) p[k.id] = tg.p; }
    }
    P.host.broadcast({ t: 'poses', p });
  } else if (P?.guest) P.guest.send({ t: 'me', p: poseOf(R.me) });
}

function applyPose(id: string, p: Pose) {
  if (!R) return;
  const k = R.who.find((x) => x.id === id);
  if (!k || k.me) return;
  R.targets.set(id, { p, at: performance.now() });
  if (p[7] >= 0 && k.done === undefined) {
    finished(k, p[7]);
    if (R.isHost) R.times[id] = p[7];
  }
}

function moveRemotes(dt: number) {
  if (!R) return;
  const now = performance.now();
  for (const k of R.who) {
    if (k.me || (k.bot && (R.isHost || !R.online))) continue;
    const tg = R.targets.get(k.id);
    if (!tg) continue;
    const [x, y, vx, vy, f, gr, st] = tg.p;
    const ahead = Math.min(0.15, (now - tg.at) / 1000);
    const ex = x + vx * ahead, ey = gr ? y : y + vy * ahead;
    const a = 1 - Math.exp(-dt * 14);
    if (Math.abs(ex - k.b.x) > 300 || Math.abs(ey - k.b.y) > 300) { k.b.x = ex; k.b.y = ey; }
    k.b.x += (ex - k.b.x) * a; k.b.y += (ey - k.b.y) * a;
    const wasGround = !!k.b.ground;
    k.b.vx = vx; k.b.vy = gr ? 0 : vy; k.b.face = (f < 0 ? -1 : 1); k.b.stun = st ? 0.1 : 0;
    k.b.ground = gr ? GROUND_STUB : null;
    if (gr && !wasGround) k.b.land = 0.5;
    if (k.b.land > 0) k.b.land = Math.max(0, k.b.land - dt * 4);
  }
}

// ---- the frame loop --------------------------------------------------------------------------------
function loop(now: number) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (R) {
    const target = (now - R.goAt) / 1000;
    let n = 0;
    if (target - R.simT > 2) R.simT = target - 2; // (back from a hidden tab: don't replay minutes)
    while (R && R.simT + STEP <= target && n++ < 600) {
      if (R.simT >= 0 && !R.ended) simStep(R.simT);
      if (R) R.simT += STEP;
    }
    if (!R) return;
    // countdown
    const left = Math.ceil(-R.simT);
    if (R.simT < 0 && left < R.beeped && left <= 3) { R.beeped = left; sfx.beep(); }
    if (R.simT >= 0 && R.beeped > 0) { R.beeped = 0; sfx.beep(true); }
    moveRemotes(dt);
    netTick(now);
    checkEnd();
    // (tests and art: ?cam=<id> watches someone else, ?hud=0 hides the HUD)
    const me = (q.get('cam') && R.who.find((k) => k.id === q.get('cam'))) || R.me;
    paint.follow(me.b.x, me.b.y - (me.b.vy > 900 ? 120 : 0), dt);
    paint.frame(Math.max(0, R.simT), dt, R.who, R.cr, q.get('hud') === '0' ? () => {} : hud);
  } else {
    // menus: a slow drift up the first stages behind the cards
    paint.camY -= dt * 30;
    if (paint.camY < menuCourse.topY + 400) paint.camY = -200;
    paint.frame(now / 1000, dt, [], new Crumbles(), () => {});
  }
}

// ---- HUD -------------------------------------------------------------------------------------------
function hud(g: CanvasRenderingContext2D, w: number, h: number) {
  if (!R) return;
  const c = R.course, me = R.me;
  const t = Math.max(0, R.simT);
  const small = w < 640;
  g.textAlign = 'left';
  // clock
  g.font = `400 ${small ? 26 : 34}px "Lilita One", system-ui`;
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.fillStyle = '#fff';
  const clock = fmt(me.done ?? t);
  g.strokeText(clock, 18, small ? 40 : 48); g.fillText(clock, 18, small ? 40 : 48);
  // place by height (or finish order)
  const order = [...R.who].sort((a, b) => (a.done ?? 1e9) - (b.done ?? 1e9) || a.b.y - b.b.y);
  const place = order.indexOf(me) + 1;
  g.font = `400 ${small ? 20 : 26}px "Lilita One", system-ui`;
  const pl = `${nth(place)} of ${R.who.length}`;
  g.strokeText(pl, 18, small ? 66 : 80); g.fillStyle = place === 1 ? '#ffd23f' : '#fff'; g.fillText(pl, 18, small ? 66 : 80);
  // height
  g.font = '600 16px Fredoka, system-ui'; g.fillStyle = '#fff';
  const ht = `${metres(me.b.y)} m  ·  stage ${Math.min(c.sections.length, sectionAt(c, me.b.y) + 1)}/${c.sections.length}`;
  g.lineWidth = 4; g.strokeText(ht, 18, small ? 88 : 106); g.fillText(ht, 18, small ? 88 : 106);

  // progress rail
  const rx = w - (small ? 26 : 40), ry0 = 70, ry1 = h - (touch ? 170 : 60);
  g.fillStyle = 'rgba(10,12,30,0.4)';
  paint.rr(rx - 5, ry0 - 6, 10, ry1 - ry0 + 12, 5); g.fill();
  const yOf = (y: number) => ry1 - (ry1 - ry0) * Math.min(1, Math.max(0, y / c.topY));
  for (const s of c.sections) {
    const yy = yOf(s.y1);
    g.fillStyle = THEMES[s.theme].plat[1] === '#ffffff' ? '#cfe6ff' : THEMES[s.theme].plat[1];
    g.fillRect(rx - 9, yy - 1.5, 18, 3);
  }
  g.fillStyle = '#ffd23f'; g.font = '14px system-ui'; g.textAlign = 'center'; g.fillText('🏁', rx, ry0 - 12);
  for (const k of [...R.who].sort((a) => (a.me ? 1 : -1))) {
    const yy = yOf(k.b.y);
    g.fillStyle = k.color; g.strokeStyle = '#fff'; g.lineWidth = k.me ? 3 : 1.5;
    g.beginPath(); g.arc(rx, yy, k.me ? 8 : 6, 0, Math.PI * 2); g.fill(); g.stroke();
    if (!small) {
      g.font = '700 11px Fredoka, system-ui'; g.textAlign = 'right';
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.5)';
      const nm = k.me ? 'YOU' : k.name;
      g.strokeText(nm, rx - 13, yy + 4); g.fillStyle = '#fff'; g.fillText(nm, rx - 13, yy + 4);
    }
  }
  g.textAlign = 'center';
  // countdown
  if (R.simT < 0.8) {
    const n = Math.ceil(-R.simT);
    const s = R.simT < 0 ? String(n) : 'GO!';
    if (R.simT > -3.2) {
      const f = R.simT < 0 ? (-R.simT) % 1 : R.simT / 0.8;
      g.font = `400 ${Math.round((small ? 90 : 140) * (1 + (R.simT < 0 ? (1 - f) * 0.3 : 0)))}px "Lilita One", system-ui`;
      g.globalAlpha = R.simT < 0 ? 1 : 1 - f;
      g.lineWidth = 12; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.strokeText(s, w / 2, h * 0.56);
      g.fillStyle = R.simT < 0 ? '#fff' : '#ffd23f'; g.fillText(s, w / 2, h * 0.56);
      g.globalAlpha = 1;
    }
  }
  // falling!
  if (me.b.vy > 1100 && me.done === undefined) {
    const a = Math.min(1, (me.b.vy - 1100) / 300);
    const gr = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8);
    gr.addColorStop(0, 'rgba(255,0,40,0)'); gr.addColorStop(1, `rgba(255,0,40,${0.35 * a})`);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalAlpha = a;
    g.font = `400 ${small ? 30 : 44}px "Lilita One", system-ui`;
    g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.strokeText("DON'T LOOK DOWN!", w / 2, h * 0.2); g.fillStyle = '#ff5a6e'; g.fillText("DON'T LOOK DOWN!", w / 2, h * 0.2);
    g.globalAlpha = 1;
  }
  // after the winner: time left
  if (R.firstDone !== null && !R.ended) {
    const left = Math.max(0, GRACE - (R.simT - R.firstDone));
    g.font = `400 ${small ? 20 : 26}px "Lilita One", system-ui`;
    const s = me.done !== undefined ? `Waiting for the others · ${Math.ceil(left)}s` : `${Math.ceil(left)}s left to reach the top`;
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.strokeText(s, w / 2, h - (touch ? 180 : 84));
    g.fillStyle = left < 10 ? '#ff5a6e' : '#fff'; g.fillText(s, w / 2, h - (touch ? 180 : 84));
  }
}

// ---- results ---------------------------------------------------------------------------------------
function showResults(times: Record<string, number>, heights: Record<string, number>) {
  if (!R) return;
  R.ended = true;
  const rows = R.who.map((k) => ({ k, time: times[k.id], m: heights[k.id] ?? metres(k.b.y) }))
    .sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.m - a.m);
  const mine = rows.findIndex((r) => r.k.me) + 1;
  const winner = rows[0];
  if (mine === 1) { save.wins++; }
  save.races++; store();
  if (mine !== 1 && R.me.done === undefined) sfx.lose();
  const box = $('.results', ui);
  box.hidden = false;
  $('.race-ui', ui)?.setAttribute('hidden', '');
  const host = !R.online || R.isHost;
  box.innerHTML = `<div class="card res">
    <p class="kicker">${mine === 1 ? 'Winner!' : `You came ${nth(mine)}`}</p>
    <h2>${winner.k.me ? 'You reached the top first!' : `${esc(winner.k.name)} ${winner.time !== undefined ? 'reached the top first' : 'climbed the highest'}`}</h2>
    <ol class="board">${rows.map((r, i) => `<li class="${r.k.me ? 'me' : ''}" style="--c:${r.k.color}"><span class="pl">${i + 1}</span><i></i><b>${esc(r.k.me && r.k.name !== 'You' ? `${r.k.name} (you)` : r.k.name)}</b><em>${r.time !== undefined ? fmt(r.time) : `${r.m} m`}</em></li>`).join('')}</ol>
    ${R.online && !R.isHost ? '<p class="muted">Waiting for the host to start the next race…</p>' : ''}
    <div class="row">
      ${host ? '<button class="big go again" type="button">Race again</button>' : ''}
      <button class="big ghost menu" type="button">${R.online ? (R.isHost ? 'Back to the room' : 'Leave') : 'Menu'}</button>
    </div>
  </div>`;
  requestAnimationFrame(() => box.classList.add('in'));
  $('.again', box)?.addEventListener('click', () => {
    sfx.click();
    if (!R) return;
    if (R.online) hostRace();
    else soloRace();
  });
  $('.menu', box).addEventListener('click', () => {
    sfx.click();
    if (R?.online && R.isHost) { P!.playing = false; P!.host!.broadcast({ t: 'lobby' }); stopRace(); lobby(); }
    else if (R?.online) { leaveParty(); stopRace(); home(); }
    else { stopRace(); home(); }
  });
}

function leaveAsk() {
  if (!R) return;
  if (R.ended) return;
  if (!confirm(R.online ? 'Leave this race? You\'ll leave the room too.' : 'Leave this race?')) return;
  const online = R.online, wasHost = R.isHost;
  stopRace();
  if (online && wasHost) { P!.playing = false; P!.host!.broadcast({ t: 'lobby' }); lobby(); }
  else if (online) { leaveParty(); home(); }
  else home();
}

// ---- solo ------------------------------------------------------------------------------------------
function myName() { return save.name.trim() || 'You'; }
function soloRace() {
  const seed = (Math.random() * 2 ** 31) | 0;
  const r = rng(seed);
  const names = [...BOT_NAMES].sort(() => r() - 0.5).slice(0, 3);
  const roster: Member[] = [{ id: 'me', name: myName(), color: COLORS[0] }, ...names.map((n, i) => ({ id: 'bot' + i, name: n, color: COLORS[i + 1], bot: true }))];
  startRace(seed, save.length, roster, 'me', 3600, false, true);
}

// ---- party -----------------------------------------------------------------------------------------
interface PartyState { host?: RoomHost; guest?: RoomGuest; me: string; code: string; members: Member[]; settings: Settings; playing: boolean }
let P: PartyState | null = null;
function leaveParty() { if (!P) return; P.host?.close(); P.guest?.close(); P = null; }

function screen(html: string, cls = '') {
  document.body.dataset.screen = 'menu';
  ui.innerHTML = `<main class="stage"><section class="card ${cls}">${html}</section></main>`;
  const card = $('.card', ui);
  requestAnimationFrame(() => card.classList.add('in'));
  return card;
}
let toastT = 0;
function toast(html: string) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.append(el); }
  el.innerHTML = html; el.classList.add('show');
  clearTimeout(toastT); toastT = window.setTimeout(() => el.classList.remove('show'), 3200);
}

const LOGO = `<h1 class="logo" aria-label="Topside">${'TOPSIDE'.split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h1>`;

function home() {
  stopRace();
  leaveParty();
  paint.setCourse(menuCourse);
  paint.camX = menuCourse.W / 2;
  const card = screen(`${LOGO}
    <p class="tag">Race your friends to the top of the tower. <b>Don't look down.</b></p>
    <label class="field"><span>Your name</span><input class="nm" maxlength="14" placeholder="Climber" value="${esc(save.name)}" /></label>
    <div class="modes">
      <button class="mode go online" type="button"><b>Race friends online</b><span>Host a room or join with a code</span></button>
      <button class="mode solo" type="button"><b>Race the bots</b><span>Three computer climbers</span></button>
    </div>
    <div class="opts">
      <div class="seg len" role="radiogroup" aria-label="Course">${(Object.keys(LENGTHS) as Length[]).map((l) => `<button type="button" role="radio" aria-checked="${l === save.length}" data-v="${l}"><b>${LEN_INFO[l].name}</b><span>${LEN_INFO[l].about}</span></button>`).join('')}</div>
      <div class="seg diff" role="radiogroup" aria-label="Bots">${DIFFS.map((d, i) => `<button type="button" role="radio" aria-checked="${i === save.diff}" data-v="${i}"><b>${d.name} bots</b></button>`).join('')}</div>
    </div>
    <p class="keys"${touch ? ' hidden' : ''}><kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd> to run · <kbd>Space</kbd> / <kbd>W</kbd> / <kbd>↑</kbd> to jump (hold it to go higher)</p>
    ${save.races ? `<p class="stats">${save.wins} wins in ${save.races} races${save.best[save.length] !== undefined ? ` · best ${LEN_INFO[save.length].name}: ${fmt(save.best[save.length]!)}` : ''}</p>` : ''}`, 'home');
  const nm = $<HTMLInputElement>('.nm', card);
  nm.addEventListener('input', () => { save.name = nm.value.trim(); store(); });
  card.querySelectorAll<HTMLButtonElement>('.len button').forEach((b) => b.addEventListener('click', () => { save.length = b.dataset.v as Length; store(); sfx.click(); home(); }));
  card.querySelectorAll<HTMLButtonElement>('.diff button').forEach((b) => b.addEventListener('click', () => { save.diff = +b.dataset.v!; store(); sfx.click(); home(); }));
  $('.solo', card).addEventListener('click', () => { sfx.click(); soloRace(); });
  $('.online', card).addEventListener('click', () => { sfx.click(); partyMenu(); });
}

function partyMenu(joinCode = '') {
  leaveParty();
  const card = screen(`<button class="back ib" type="button" aria-label="Back">←</button>
    <h2 class="title">Race friends</h2>
    <p class="muted">Everyone plays on their own computer. Same tower for everyone, first to the top wins.</p>
    <label class="field"><span>Your name</span><input class="nm" maxlength="14" placeholder="Climber" value="${esc(save.name)}" /></label>
    <div class="split">
      <div class="half"><h3>Host a race</h3><p class="muted">Get a code to give your friends.</p><button class="big go host" type="button">Open a room</button></div>
      <div class="half"><h3>Join a race</h3><p class="muted">Type the 4-letter code.</p><form class="joinf"><input class="code" maxlength="4" placeholder="CODE" value="${esc(joinCode)}" autocapitalize="characters" /><button class="big go" type="submit">Join</button></form></div>
    </div>
    <p class="err" aria-live="polite"></p>`, 'party');
  const nm = $<HTMLInputElement>('.nm', card), code = $<HTMLInputElement>('.code', card), err = $('.err', card);
  const name = () => { save.name = nm.value.trim(); store(); return save.name.slice(0, 14) || `Climber ${Math.floor(10 + Math.random() * 89)}`; };
  $('.back', card).addEventListener('click', () => home());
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
  const card = screen(`<div class="spinner" aria-hidden="true"></div><h2 class="title">${esc(text)}</h2><button class="big ghost cancel" type="button">Cancel</button>`, 'center');
  $('.cancel', card).addEventListener('click', () => { leaveParty(); partyMenu(); });
}

function hostParty(name: string, tries = 0) {
  const host = new RoomHost();
  P = { host, me: 'host', code: host.code, members: [{ id: 'host', name, color: COLORS[0] }], settings: { length: save.length, bots: 0 }, playing: false };
  connecting('Opening your room…');
  host.onError = (e) => { if (e === 'taken' && tries < 3) { host.close(); hostParty(name, tries + 1); } else { leaveParty(); partyMenu(); toast(`<b>Couldn't open a room</b><span>${esc(e)}</span>`); } };
  host.onOpen = () => lobby();
  host.onMsg = (from, m) => {
    if (!P) return;
    if (m.t === 'hello') {
      if (P.members.length >= MAX_PLAYERS) return host.kick(from, 'This room is full.');
      if (P.playing) return host.kick(from, 'That race has already started. Try again when it ends.');
      const used = new Set(P.members.map((x) => x.color));
      P.members.push({ id: from, name: String(m.name).slice(0, 14) || 'Climber', color: COLORS.find((c) => !used.has(c)) ?? COLORS[P.members.length % COLORS.length] });
      host.send(from, { t: 'welcome', id: from, members: P.members, settings: P.settings, playing: P.playing });
      syncMembers();
      sfx.summit();
    }
    if (m.t === 'me') applyPose(from, m.p);
    if (m.t === 'done' && R && !R.times[from]) {
      const k = R.who.find((x) => x.id === from);
      if (k) { R.times[from] = m.time; finished(k, m.time); }
    }
  };
  host.onLeave = (id) => {
    if (!P) return;
    const who = P.members.find((m) => m.id === id);
    P.members = P.members.filter((m) => m.id !== id);
    if (who) toast(`<b>${esc(who.name)} left</b>`);
    syncMembers();
  };
}
function syncMembers() {
  if (!P?.host) return;
  P.host.broadcast({ t: 'members', members: P.members, settings: P.settings, playing: P.playing });
  if (!P.playing) lobby();
}

function lobby() {
  if (!P) return;
  paint.setCourse(menuCourse);
  const isHost = !!P.host;
  const link = inviteLink({ join: P.code });
  const s = P.settings;
  const card = screen(`<button class="back ib" type="button" aria-label="Leave the room">←</button>
    <h2 class="title">Race room</h2>
    <div class="codebox"><span>Room code</span><b>${P.code.split('').map((c) => `<i>${c}</i>`).join('')}</b>${isHost ? '<button class="ib copy" type="button" aria-label="Copy invite link" title="Copy invite link">⧉</button>' : ''}</div>
    <p class="muted center">${isHost ? 'Friends open Topside, pick <b>Race friends online</b> and type this code. Or send them the invite link.' : "You're in! Waiting for the host to start."}</p>
    <ul class="members">${P.members.map((m) => `<li style="--c:${m.color}"><i></i><b>${esc(m.name)}</b>${m.id === 'host' ? '<em>Host</em>' : ''}${m.id === P!.me ? '<em class="you">You</em>' : ''}</li>`).join('')}</ul>
    ${isHost ? `<div class="opts">
        <div class="seg len" role="radiogroup" aria-label="Course">${(Object.keys(LENGTHS) as Length[]).map((l) => `<button type="button" role="radio" aria-checked="${l === s.length}" data-v="${l}"><b>${LEN_INFO[l].name}</b><span>${LEN_INFO[l].about}</span></button>`).join('')}</div>
        <label class="botsel">Add bots <select class="bots">${[0, 1, 2, 3, 4].map((v) => `<option ${v === s.bots ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
      <button class="big go start" type="button" ${P.members.length + s.bots < 2 ? 'disabled' : ''}>${P.members.length + s.bots < 2 ? 'Waiting for friends to join…' : `Start the race (${P.members.length + s.bots} climbers)`}</button>`
    : `<p class="waiting"><i></i>${LEN_INFO[s.length].name} course${s.bots ? ` · ${s.bots} bot${s.bots > 1 ? 's' : ''}` : ''}</p>`}`, 'lobby');
  $('.back', card).addEventListener('click', () => { leaveParty(); partyMenu(); });
  if (!isHost) return;
  $('.copy', card).addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); toast('<b>Invite link copied</b>'); } catch { toast(`<b>Invite link</b><span>${esc(link)}</span>`); } });
  card.querySelectorAll<HTMLButtonElement>('.len button').forEach((b) => b.addEventListener('click', () => { P!.settings.length = b.dataset.v as Length; save.length = P!.settings.length; store(); sfx.click(); syncMembers(); }));
  $<HTMLSelectElement>('.bots', card).addEventListener('change', (e) => { P!.settings.bots = +(e.target as HTMLSelectElement).value; syncMembers(); });
  $('.start', card).addEventListener('click', () => { if (P && P.members.length + P.settings.bots >= 2) { sfx.click(); hostRace(); } });
}

function hostRace() {
  if (!P?.host) return;
  P.playing = true;
  const seed = (Math.random() * 2 ** 31) | 0;
  const r = rng(seed);
  const names = [...BOT_NAMES].sort(() => r() - 0.5);
  const used = new Set(P.members.map((m) => m.color));
  const free = COLORS.filter((c) => !used.has(c));
  const roster: Member[] = [...P.members, ...Array.from({ length: Math.min(P.settings.bots, MAX_PLAYERS - P.members.length) }, (_, i) => ({ id: 'bot' + i, name: names[i], color: free[i] ?? COLORS[i], bot: true }))];
  const go = 4200;
  P.host.broadcast({ t: 'members', members: P.members, settings: P.settings, playing: true });
  P.host.broadcast({ t: 'start', seed, length: P.settings.length, roster, go });
  startRace(seed, P.settings.length, roster, 'host', go, true, true);
}

function joinParty(code: string, name: string) {
  const guest = new RoomGuest(code, name);
  P = { guest, me: '', code: code.toUpperCase(), members: [], settings: { length: 'long', bots: 0 }, playing: false };
  connecting(`Joining ${code.toUpperCase()}…`);
  guest.onClose = (why) => {
    const wasIn = !!P;
    P = null;
    if (R?.online) stopRace();
    if (wasIn) { partyMenu(); if (why) toast(`<b>${esc(why)}</b>`); }
  };
  guest.onMsg = (m: Msg) => {
    if (!P) return;
    if (m.t === 'welcome') { P.me = m.id; P.members = m.members; P.settings = m.settings; P.playing = m.playing; lobby(); }
    if (m.t === 'members') { P.members = m.members; P.settings = m.settings; P.playing = m.playing; if (!R) lobby(); }
    if (m.t === 'start') { P.playing = true; startRace(m.seed, m.length, m.roster, P.me, Math.max(500, m.go - 300), true, false); }
    if (m.t === 'poses' && R) for (const [id, p] of Object.entries(m.p)) applyPose(id, p);
    if (m.t === 'results' && R) {
      for (const [id, tm] of Object.entries(m.times)) { const k = R.who.find((x) => x.id === id); if (k && k.done === undefined) k.done = tm; }
      showResults(m.times, m.heights);
    }
    if (m.t === 'lobby') { P.playing = false; stopRace(); lobby(); }
  };
}

// ---- start -----------------------------------------------------------------------------------------
const menuCourse = makeCourse(7, 'long');
paint.setCourse(menuCourse);
paint.camY = -200;
raf = requestAnimationFrame(loop);
const join = q.get('join');
if (join) partyMenu(join.toUpperCase().slice(0, 4));
else if (q.get('solo')) soloRace();
else home();
document.getElementById('loading')?.classList.add('done');

// test hooks (local tools)
(window as unknown as { __topside: unknown }).__topside = {
  get race() { return R; }, get party() { return P; }, paint, makeCourse, soloRace, held,
};
