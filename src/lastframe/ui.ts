import './ui.css';
import { TacMap } from './tacmap.ts';
import type { Game } from './game.ts';
import { Guest_, Host, makeCode, type Down } from './net.ts';
import { MAX_PEOPLE, PRIMARIES, TEAM_NAME, WEAPONS, ZONE_NAME, fmtClock, solo, type Ev, type MatchConfig, type Mode, type PlayerInfo, type Req, type WeaponId , ATK_KITS, DEF_KITS, KITS, type KitId , SIEGE, UPLINK, oneLife } from './shared.ts';
import type * as THREE from 'three';
import { BASE, DEFAULT_MAP, MAP_ID } from './world.ts';
import { inviteLink } from '../core/invite';

const MODES: { id: Mode; name: string; note: string; limit: number }[] = [
  { id: 'siege', name: 'Uplink', note: 'Attackers plant the uplink in the target room; defenders board it up, reinforce the walls and stop them, or cut it once it is in. One life, sides swap every round. First to 4.', limit: 4 },
  { id: 'rounds', name: 'Elimination', note: 'No objective. One life a round, four minutes each. First to 8.', limit: 8 },
  { id: 'tdm', name: 'Warm-up', note: 'Respawns on. First side to 100. For getting a feel for the guns.', limit: 100 },
];
const MAPS: { id: string; name: string; note: string }[] = [
  { id: 'store', name: "Halden's Hypermarket", note: 'Shut supermarket. Aisles, cold rooms, the stockroom, a loft.' },
];
const HERE = MAPS.find((x) => x.id === MAP_ID) ?? MAPS[0];
const thumb = (id: string) => `${BASE}thumbs/${id}.webp`;
const KEYS: [string, string][] = [['WASD', 'Move'], ['Shift', 'Run'], ['Left click', 'Fire'], ['Right click', 'Aim'], ['C', 'Crouch, slide'], ['Space', 'Jump, climb'], ['Q E', 'Lean'], ['R', 'Reload'], ['F', 'Door, take gun'], ['Hold F', 'Plant / cut the uplink, barricade, charge, reinforce, revive'], ['Z', 'Kick'], ['B', 'Rover (attack), cameras (defend)'], ['X', 'Gadget'], ['M', 'Plan'], ['H', 'Bandage'], ['T', 'Weapon light'], ['G', 'Frag'], ['V', 'Flash or smoke'], ['1 2', 'Swap'], ['Tab', 'Scoreboard']];
interface Case { id: string; at: number; mode: Mode; won: number; line: string; k: number; d: number; len: number; marks: [number, number][] }
const SKILL = [['Rookie', 0.2], ['Regular', 0.5], ['Veteran', 0.85]] as const;

const store = {
  get(k: string, d: string) {
    try {
      return localStorage.getItem('lastframe.' + k) ?? d;
    } catch {
      return d;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem('lastframe.' + k, v);
    } catch {
      /* private window */
    }
  },
};

const el = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', h = '') => {
  const e = document.createElement(t);
  e.className = c;
  if (h) e.innerHTML = h;
  return e;
};
const pad2 = (n: number) => String(n).padStart(2, '0');
/** the way body cameras burn the time in: date, T, local time, the offset from UTC */
const tz = (d: Date) => {
  const o = -d.getTimezoneOffset();
  return `${o < 0 ? '-' : '+'}${pad2(Math.floor(Math.abs(o) / 60))}${pad2(Math.abs(o) % 60)}`;
};
const stampNow = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${tz(d)}`;
const scrub = (marks: [number, number][], len: number) => `<div class="scrub"><i></i>${marks.map(([t, k]) => `<u class="${k ? '' : 'dn'}" style="left:${((t / Math.max(1, len)) * 100).toFixed(2)}%"></u>`).join('')}</div>`;
/** what an operator's armour means, in a line */
const armourWord = (a: number) => (a === 3 ? 'Heavy armour: takes a fifth less, moves slower.' : a === 1 ? 'Light armour: quickest on their feet.' : 'Medium armour.');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export class Hud {
  root = document.getElementById('ui')!;
  private stamp = el('div', 'stamp');
  private hudEl = el('div', 'hud');
  private feedEl = el('div', 'feed');
  private center = el('div', 'center');
  /** the round, on a card: what it is before it starts, how it went when it is over */
  private cardEl = el('div', 'rcard');
  private cardT = 0;
  /** the last three seconds before the word */
  private countEl = el('div', 'count');
  private countN = 0;
  /** something that has just changed in the round: down to one, a minute left, overtime */
  private callEl = el('div', 'call');
  private callT = 0;
  /** what has been called already this round */
  private said = new Set<string>();
  /** one clip ends and the next begins */
  private cutEl = el('div', 'cut');
  /** every round so far: who took it, how, and who was attacking */
  private rlog: { n: number; w: number; why: string; atk: number }[] = [];
  private lastSec = -1;
  private promptEl = el('div', 'prompt', '<div class="acts"></div><div class="bar"><i></i></div>');
  private promptActs = this.promptEl.firstChild as HTMLElement;
  private promptBar = this.promptEl.lastChild!.firstChild as HTMLElement;
  /** what I carry, by the ammunition */
  private kitEl = el('div', 'kit');
  /** on the floor: how long, and who is coming */
  private downEl = el('div', 'downed', '<div class="d-in"><b>DOWN</b><span></span><div><i></i></div></div>');
  private fallBox = el('div', 'fallen');
  private tmap = new TacMap();
  private fallTags: HTMLElement[] = [];
  /** the picture a lens gives: brackets for a camera, a round mask for the scope */
  private lensFx = el('div', 'lensfx', '<i></i><i></i><i></i><i></i><b></b>');
  /** the attack-and-defend game: where the room is, and how far the attackers have got with it */
  private objEl = el('div', 'obj', '<i></i><b></b><span></span>');
  private secEl = el('div', 'secure', '<b></b><div><i></i></div>');
  private objMark = { x: 0, y: 0, on: false, dist: 0, inside: false };
  /** the uplink, where it lies or stands */
  private upEl = el('div', 'obj up', '<i></i><b></b><span></span>');
  /** through a lens: what it is, in the corner */
  private lensEl = el('div', 'lens');
  private spotBox = el('div', 'spots');
  private spotTags: HTMLElement[] = [];
  private ammo = el('div', 'ammo');
  private ammoT = 0;
  private hp = el('div', 'hp', '<i></i>');
  private wounds = el('div', 'wounds');
  private vitals = el('div', 'vitals');
  private healBar = el('div', 'heal', '<i></i>');
  private top = el('div', 'topline');
  private boardEl = el('div', 'board');
  private lostEl = el('div', 'lost');
  private scope = el('div', 'scope');
  private dmgEl = el('div', 'dmg');
  private menu = el('div', 'menu');
  private pauseEl = el('div', 'pause');
  private toastEl = el('div', 'toast');
  private hpT = 0;
  private lastHp = 100;
  private hint = el('div', 'hint', KEYS.map(([k, a]) => `<div><b>${k}</b>${a}</div>`).join(''));
  private tick = el('div', 'tick');
  private roster: PlayerInfo[] = [];
  private unit = String(1000 + Math.floor(Math.random() * 8999));
  private msgT = 0;
  private hintT = 0;
  /** when this camera started recording: the match's start */
  private recAt = performance.now();
  private tickT = 0;
  private dmgT = 0;
  private tagBox = el('div', 'mates');
  private tags: HTMLElement[] = [];
  private mateList: { x: number; y: number; name: string }[] = [];
  private holdInfo = '';
  private fpsV = 0;
  private name = store.get('name', '');
  private primary = store.get('primary', 'carbine') as WeaponId;
  private team = Number(store.get('team', '0'));
  private mode = (store.get('mode', 'siege') as Mode);
  private bots = Number(store.get('teamsize', '8'));
  private skill = Number(store.get('skill', '1'));
  private code = '';
  private host: Host | null = null;
  private guest: Guest_ | null = null;
  private lobbyPlayers: { id: string; name: string; team: number; primary: WeaponId }[] = [];
  private caseId = '';
  /** the report for this case is filed */
  private closed = false;
  private startedAt = 0;
  private marks: [number, number][] = [];
  private heads = 0;
  private far = 0;
  private sheet = el('div', 'sheet');
  private shTop = el('div', 'sh-top');
  private report = el('div', 'report');
  private tables = el('div', 'sh-tables');
  private shActs = el('div', 'sh-acts');

  constructor(private g: Game) {
    const ka = store.get('kitA', 'breacher') as KitId, kd = store.get('kitD', 'fortifier') as KitId;
    g.kits = [ATK_KITS.includes(ka) ? ka : 'breacher', DEF_KITS.includes(kd) ? kd : 'fortifier'];
    this.vitals.append(this.wounds, this.hp);
    this.hudEl.append(this.lensFx, this.downEl, this.tagBox, this.spotBox, this.fallBox, this.objEl, this.upEl, this.secEl, this.lensEl, this.kitEl, this.stamp, this.top, this.feedEl, this.center, this.countEl, this.promptEl, this.healBar, this.ammo, this.vitals, this.tick, this.dmgEl, this.scope, this.hint);
    this.hudEl.append(this.tmap.el, this.cutEl);
    this.sheet.append(this.shTop, this.report, this.tables, this.shActs);
    this.boardEl.append(this.sheet);
    // (the round's card and its calls sit over a lost feed: whoever is out of a round still has to be told how it went)
    this.root.append(this.hudEl, this.lostEl, this.callEl, this.cardEl, this.boardEl, this.pauseEl, this.menu, this.toastEl);
    this.hudEl.style.display = 'none';
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && g.inMatch && !document.pointerLockElement && !g.autoInput) this.resume();
    });
    document.addEventListener('pointerlockchange', () => {
      if (g.inMatch && !document.pointerLockElement && !g.autoInput) this.pause();
      else this.pauseEl.classList.remove('on');
    });
    g.r.domElement.addEventListener('click', () => {
      if (g.inMatch && !document.pointerLockElement) g.lock();
    });
    window.setInterval(() => {
      const e = this.menu.querySelector('[data-now]');
      if (e) e.textContent = stampNow();
    }, 1000);
  }

  private cases(): Case[] {
    try {
      return JSON.parse(store.get('cases', '[]')) as Case[];
    } catch {
      return [];
    }
  }

  private nextCase() {
    const n = Number(store.get('caseno', '411')) + 1;
    store.set('caseno', String(n));
    this.caseId = `${String(new Date().getFullYear()).slice(2)}-${String(n).padStart(4, '0')}`;
    this.closed = false;
  }

  ready() {
    const j = new URLSearchParams(location.search).get('join');
    this.home();
    const again = new URLSearchParams(location.search).get('setup');
    if (again === 'solo' || again === 'host') this.setup(again);
    if (j) this.joinFlow(j.toUpperCase());
  }

  /** the location loading behind the menu: every load line on screen follows it */
  loading(f: number, what: string) {
    const done = f >= 1;
    this.menu.querySelectorAll<HTMLElement>('.viewer').forEach((v) => v.classList.toggle('live', done));
    this.menu.querySelectorAll<HTMLElement>('[data-load]').forEach((e) => {
      (e.querySelector('[data-pct]') as HTMLElement).textContent = `${Math.round(f * 100)}%`;
      (e.querySelector('i') as HTMLElement).style.transform = `scaleX(${f})`;
      e.title = what;
    });
    this.menu.querySelectorAll<HTMLElement>('button.waiting').forEach((b) => {
      b.style.setProperty('--f', String(f));
    });
  }

  /** a start that has to wait for the location: the button says so and fills, and goes when it can */
  private whenLoaded(b: HTMLButtonElement, go: () => void) {
    if (this.g.loaded) return go();
    if (b.classList.contains('waiting')) return;
    b.classList.add('waiting');
    b.style.setProperty('--f', String(this.g.loadF));
    b.innerHTML = `<span>Loading the location</span><kbd>starts when ready</kbd>`;
    void this.g.whenReady.then(() => {
      if (b.isConnected) go();
    });
  }

  // ---------------------------------------------------------------- menus
  /** the live picture beside the rail, stamped like the camera, on a transport from the last case */
  private viewer() {
    const last = this.cases()[0];
    const live = this.g.loaded;
    return `<div class="viewer${live ? ' live' : ''}">
      <div class="still" style="background-image:url('${thumb(MAP_ID)}')"></div>
      <div class="ldg" data-load><span>Loading ${esc(HERE.name)}</span><b class="num" data-pct>${Math.round(this.g.loadF * 100)}%</b><i style="transform:scaleX(${this.g.loadF})"></i></div>
      <div class="stamp"><span data-now>${stampNow()}</span><br>LF BODY 4 &nbsp;X${this.unit}0${this.unit.slice(-3)} &nbsp;<span class="rec">REC</span></div>
      <div class="transport"><span>${last ? `MATCH ${last.id}` : 'NO MATCHES YET'}</span>${scrub(last?.marks ?? [], last?.len ?? 1)}<span>${last ? fmtClock(last.len) : '0:00'}</span></div>
    </div>`;
  }

  private home() {
    const m = this.menu;
    m.className = 'menu on';
    const all = this.cases();
    const log = all.slice(0, 3);
    const k = all.reduce((a, c) => a + c.k, 0), d = all.reduce((a, c) => a + c.d, 0), w = all.filter((c) => c.won).length;
    const mins = Math.round(all.reduce((a, c) => a + c.len, 0) / 60);
    const rec: [string, string][] = [['Matches', String(all.length)], ['Won', String(w)], ['K / D', all.length ? (k / Math.max(1, d)).toFixed(2) : '0.00'], ['Played', `${mins} min`]];
    m.innerHTML = `${this.viewer()}<div class="home">
        <div class="h-top"><div class="mast"><i class="dot"></i>HARD ENTRY<span>Operations</span></div></div>
        <div class="h-main">
          <h1>Hard Entry</h1>
          <p class="tag">Five a side. One life. Breach the room, or hold it.</p>
          <label class="field h-name"><span>Callsign</span><input id="m-name" maxlength="14" spellcheck="false" autocomplete="off" placeholder="Operator" value="${esc(this.name)}"></label>
          <div class="acts">
            <button class="primary" id="m-solo"><span>Play<small>${esc(HERE.name)}, against bots</small></span><kbd>Enter</kbd></button>
            <div class="h-two">
              <button id="m-host"><b>Host a room</b><small>Friends join with a code</small></button>
              <div class="join"><input id="m-code" maxlength="4" placeholder="CODE" aria-label="Room code" spellcheck="false" autocomplete="off"><button id="m-join">Join</button></div>
            </div>
          </div>
        </div>
        <div class="h-foot">
          <div class="h-loc"><div class="lab">Location</div><div class="h-maps">${MAPS.map((x) => `<button data-map="${x.id}" class="${x.id === MAP_ID ? 'sel' : ''}" aria-pressed="${x.id === MAP_ID}"><img src="${thumb(x.id)}" alt=""><span><b>${esc(x.name)}</b><em>${x.id === MAP_ID ? 'On screen now' : 'Switch the feed'}</em></span></button>`).join('')}</div></div>
          <div class="h-rec"><div class="lab">Service record</div><div class="h-stats">${rec.map(([l, v]) => `<div><b class="num">${v}</b><span>${l}</span></div>`).join('')}</div>
            <div class="log">${log.length ? log.map((c) => `<div class="r"><b>${esc(c.line)}</b><span class="num">${c.k} / ${c.d}</span><small>${c.id}</small><span class="num">${MODES.find((x) => x.id === c.mode)?.name ?? ''}</span></div>`).join('') : '<div class="none">No matches yet. Your first one lands here.</div>'}</div>
          </div>
        </div>
      </div>`;
    m.querySelectorAll<HTMLElement>('[data-map]').forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.map!;
      if (v === MAP_ID) return;
      remember();
      // each location is its own load: the page comes back on it, at this same screen
      const u = new URL(location.href);
      if (v !== DEFAULT_MAP) u.searchParams.set('map', v);
      else u.searchParams.delete('map');
      u.searchParams.delete('setup');
      b.classList.add('going');
      location.href = u.toString();
    }));
    const onKey = (e: KeyboardEvent) => {
      if (!m.querySelector('.home')) return window.removeEventListener('keydown', onKey);
      if (e.key === 'Enter' && (e.target as HTMLElement).id !== 'm-code') (m.querySelector('#m-solo') as HTMLElement).click();
    };
    window.addEventListener('keydown', onKey);
    const name = m.querySelector('#m-name') as HTMLInputElement;
    const remember = () => {
      this.name = name.value.trim().slice(0, 14) || 'Operator';
      store.set('name', name.value.trim());
    };
    m.querySelector('#m-solo')!.addEventListener('click', () => {
      remember();
      this.setup('solo');
    });
    m.querySelector('#m-host')!.addEventListener('click', () => {
      remember();
      this.setup('host');
    });
    const code = m.querySelector('#m-code') as HTMLInputElement;
    code.addEventListener('input', () => (code.value = code.value.toUpperCase()));
    const go = () => {
      remember();
      if (code.value.trim().length === 4) this.joinFlow(code.value.trim());
      else this.toast('Enter the 4-letter room code');
    };
    m.querySelector('#m-join')!.addEventListener('click', go);
    code.addEventListener('keydown', (e) => e.key === 'Enter' && go());
  }

  private seg(id: string, items: [string, string][], cur: string) {
    return `<div class="seg" data-seg="${id}">${items.map(([v, l]) => `<button data-v="${v}" class="${v === cur ? 'sel' : ''}">${l}</button>`).join('')}</div>`;
  }

  private pickers(kind: 'solo' | 'host') {
    return `
      <div class="group"><div class="lab">Mode</div><div class="list" data-seg="mode">${MODES.map((x) => `<button data-v="${x.id}" class="${x.id === this.mode ? 'sel' : ''}"><b>${x.name}</b><span>${x.note}</span></button>`).join('')}</div></div>
      <div class="two">
        <div class="group"><div class="lab">${solo(this.mode) ? 'Players' : 'Team size'}</div>${this.seg('bots', [['4', '4'], ['5', '5'], ['6', '6'], ['7', '7'], ['8', '8']], String(this.bots))}</div>
        <div class="group"><div class="lab">Bots</div>${this.seg('skill', SKILL.map(([l], i) => [String(i), l]), String(this.skill))}</div>
      </div>
      ${kind === 'solo' ? `<div class="group"><div class="lab">Side</div>${this.seg('team', [['0', TEAM_NAME[0]], ['1', TEAM_NAME[1]]], String(this.team))}</div>` : ''}`;
  }

  private loadout() {
    const stat = (w: WeaponId) => {
      const q = WEAPONS[w];
      return `${q.pellets > 1 ? `${q.dmg}x${q.pellets}` : q.dmg} dmg &nbsp;${Math.round(60 / q.cycle)} rpm &nbsp;${q.mag} rounds`;
    };
    return `<div class="group"><div class="lab">Weapon</div><div class="list" data-seg="primary">${PRIMARIES.map((w) => `<button data-v="${w}" class="${w === this.primary ? 'sel' : ''}"><b>${WEAPONS[w].name}</b><span class="num">${stat(w)}</span></button>`).join('')}</div></div>${this.kitPickers()}`;
  }

  /** Breach and Hold: what to carry on each side of the round */
  private kitPickers() {
    const one = (id: string, lab: string, list: KitId[], cur: KitId) => `<div class="group"><div class="lab">${lab}</div><div class="list ops" data-seg="${id}">${list.map((k) => `<button data-v="${k}" class="${k === cur ? 'sel' : ''}"><b>${KITS[k].name} <em>${KITS[k].role}</em><i class="arm a${KITS[k].armour}" title="Armour ${KITS[k].armour}"><u></u><u></u><u></u></i></b><span>${KITS[k].note} ${armourWord(KITS[k].armour)}</span></button>`).join('')}</div></div>`;
    return `<div class="kits"${this.mode === 'siege' ? '' : ' hidden'}>${one('kitA', 'Operator when attacking', ATK_KITS, this.g.kits[0]) + one('kitD', 'Operator when defending', DEF_KITS, this.g.kits[1])}</div>`;
  }

  private bind(root: HTMLElement, after: () => void = () => {}) {
    root.querySelectorAll<HTMLElement>('[data-seg]').forEach((s) => {
      s.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        const v = b.dataset.v!;
        const id = s.dataset.seg!;
        s.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b));
        if (id === 'mode') {
          this.mode = v as Mode;
          root.querySelectorAll<HTMLElement>('.kits').forEach((k) => (k.hidden = this.mode !== 'siege'));
        }
        if (id === 'bots') this.bots = Number(v);
        if (id === 'skill') this.skill = Number(v);
        if (id === 'team') this.team = Number(v);
        if (id === 'primary') this.primary = v as WeaponId;
        if (id === 'kitA') this.g.kits = [v as KitId, this.g.kits[1]];
        if (id === 'kitD') this.g.kits = [this.g.kits[0], v as KitId];
        if (id === 'map') return;
        store.set(id === 'bots' ? 'teamsize' : id, v);
        after();
      });
    });
  }

  private config(): MatchConfig {
    const m = MODES.find((x) => x.id === this.mode)!;
    return { map: MAP_ID, mode: this.mode, bots: solo(this.mode) ? Math.min(16, this.bots * 2) : this.mode === 'siege' ? Math.min(5, this.bots) : this.bots, skill: SKILL[this.skill]?.[1] ?? 0.5, time: this.mode === 'hold' ? 22 : 20, limit: m.limit, seed: Math.floor(Math.random() * 1000) };
  }

  private setup(kind: 'solo' | 'host') {
    const m = this.menu;
    this.nextCase();
    m.innerHTML = `<div class="rail wide">
      <div class="mast"><i class="dot"></i>HARD ENTRY<span class="sp">Match ${this.caseId}</span></div>
      <button class="plain" id="s-back">Back</button>
      <h2>${kind === 'solo' ? 'New match' : 'Open a room'}</h2>
      <div class="group"><div class="lab">Location</div><div class="maps" data-seg="map">${MAPS.map((x) => `<button data-v="${x.id}" class="${x.id === MAP_ID ? 'sel' : ''}"><img src="${thumb(x.id)}" alt=""><b>${esc(x.name)}</b><span>${esc(x.note)}</span></button>`).join('')}</div></div>
      ${this.pickers(kind)}
      ${this.loadout()}
      <div class="acts push"><button class="primary" id="s-go">${kind === 'solo' ? 'Deploy' : 'Open the room'}</button></div>
    </div>${this.viewer()}`;
    (m.querySelector('.viewer') as HTMLElement).style.left = '560px';
    m.querySelector('[data-seg="map"]')!.addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest('button')?.dataset.v;
      if (v && v !== MAP_ID) {
        // each location is its own load: the page comes back on it, at this same screen
        const u = new URL(location.href);
        if (v !== DEFAULT_MAP) u.searchParams.set('map', v);
        else u.searchParams.delete('map');
        u.searchParams.set('setup', kind);
        location.href = u.toString();
      }
    });
    this.bind(m, () => {
      // a team-size label depends on the mode
      const lab = m.querySelector('.two .lab');
      if (lab) lab.textContent = solo(this.mode) ? 'Players' : 'Team size';
    });
    m.querySelector('#s-back')!.addEventListener('click', () => this.home());
    const go = m.querySelector('#s-go') as HTMLButtonElement;
    go.addEventListener('click', () =>
      this.whenLoaded(go, () => {
        if (kind === 'solo') {
          this.menu.className = 'menu';
          this.g.startSolo(this.config(), this.name || 'Operator', this.team, this.primary);
        } else this.openRoom();
      }),
    );
  }

  private openRoom() {
    this.code = makeCode();
    const host = (this.host = new Host(this.code));
    this.lobbyPlayers = [{ id: 'me', name: this.name || 'Host', team: this.team, primary: this.primary }];
    host.onError = (e) => {
      this.toast(e === 'taken' ? 'That code was taken. Try again.' : `Could not open the room (${e})`);
      host.close();
      this.host = null;
      this.home();
    };
    host.onOpen = () => this.lobby();
    host.onReq = (from, r) => {
      if (r.t === 'hello') {
        const seen = this.lobbyPlayers.find((p) => p.id === from);
        if (!seen && this.lobbyPlayers.length >= MAX_PEOPLE) {
          host.kick(from, 'That room is full.');
          return;
        }
        const team = this.lobbyPlayers.filter((p) => p.team === 0).length <= this.lobbyPlayers.filter((p) => p.team === 1).length ? 0 : 1;
        // the same browser saying hello twice is still one person
        if (seen) Object.assign(seen, { name: r.name.slice(0, 14) || 'Guest', primary: r.primary });
        else this.lobbyPlayers.push({ id: from, name: r.name.slice(0, 14) || 'Guest', team, primary: r.primary });
        host.send(from, { t: 'welcome', slot: 0, cfg: this.config(), players: [], inGame: false, code: this.code });
        this.lobby();
      } else if (r.t === 'me') {
        const p = this.lobbyPlayers.find((q) => q.id === from);
        if (p) {
          if (r.primary) p.primary = r.primary;
          if (r.team !== undefined) p.team = r.team;
          if (r.name) p.name = r.name.slice(0, 14);
          this.lobby();
        }
      }
    };
    host.onLeave = (id) => {
      this.lobbyPlayers = this.lobbyPlayers.filter((p) => p.id !== id);
      this.lobby();
    };
    this.menu.innerHTML = '<div class="rail"><h2>Opening the room</h2><p class="note">Reaching the room server.</p></div>';
  }

  private lobby() {
    const host = this.host;
    if (!host) return;
    const m = this.menu;
    const link = inviteLink({ join: this.code });
    const list = (t: number) => this.lobbyPlayers.filter((p) => solo(this.mode) || p.team === t).map((p) => `<li>${esc(p.name)}<em>${WEAPONS[p.primary].name}</em></li>`).join('') || '<li class="none">Bots fill this side</li>';
    m.innerHTML = `<div class="rail wide">
      <div class="mast"><i class="dot"></i>REC<span class="sp">Room open</span></div>
      <button class="plain" id="l-back">Close room</button>
      <div class="group"><div class="lab">Room code</div><div class="code">${this.code}</div></div>
      <div class="invite"><input readonly aria-label="Invite link" value="${link}"><button id="l-copy">Copy link</button></div>
      <div class="teams"><div><h3>${solo(this.mode) ? 'Players' : TEAM_NAME[0]}</h3><ul>${list(0)}</ul></div>${solo(this.mode) ? '' : `<div><h3>${TEAM_NAME[1]}</h3><ul>${list(1)}</ul></div>`}</div>
      ${this.pickers('host')}
      <div class="group"><div class="lab">Your side</div>${this.seg('team', [['0', TEAM_NAME[0]], ['1', TEAM_NAME[1]]], String(this.team))}</div>
      ${this.loadout()}
      <div class="acts push"><button class="primary" id="l-go">Deploy</button></div>
    </div>${this.viewer()}`;
    (m.querySelector('.viewer') as HTMLElement).style.left = '560px';
    this.bind(m, () => {
      const me = this.lobbyPlayers[0];
      me.team = this.team;
      me.primary = this.primary;
      this.lobby();
    });
    m.querySelector('#l-copy')!.addEventListener('click', () => {
      void navigator.clipboard?.writeText(link);
      this.toast('Invite link copied');
    });
    m.querySelector('#l-back')!.addEventListener('click', () => {
      host.close();
      this.host = null;
      this.home();
    });
    const go = m.querySelector('#l-go') as HTMLButtonElement;
    go.addEventListener('click', () => this.whenLoaded(go, () => this.startHosted()));
  }

  startHosted() {
    if (!this.host) return;
    this.menu.className = 'menu';
    const h = this.host;
    this.host = null;
    this.g.startHosted(h, this.config(), this.lobbyPlayers);
  }

  private joinFlow(code: string) {
    this.menu.className = 'menu on';
    this.menu.innerHTML = `<div class="rail"><button class="plain" id="j-back">Cancel</button><div class="group"><div class="lab">Joining room</div><div class="code">${esc(code)}</div></div><p class="note">Reaching the host.</p></div>`;
    const hello: Req = { t: 'hello', name: this.name || 'Guest', primary: this.primary, team: 0 };
    const guest = (this.guest = new Guest_(code, hello));
    const back = () => {
      guest.close();
      this.guest = null;
      this.home();
    };
    this.menu.querySelector('#j-back')!.addEventListener('click', back);
    let closed = false;
    guest.onClose = (why) => {
      closed = true;
      this.guest = null;
      this.home();
      if (why) this.toast(why);
    };
    // what the host says about a match this browser is not ready to show yet (the location still loading) is kept, in
    // order, and heard when it is: who is where, which round it is, being put down on the floor
    let early: Ev[] = [];
    let starts = 0;
    guest.onDown = (m: Down) => {
      if (m.t === 'ev') early.push(m.e);
      else if (m.t === 'welcome') {
        if ((m.cfg.map ?? 'store') !== MAP_ID) {
          // the host is on the other location: come back on it and join again
          const u = new URL(location.href);
          const want = m.cfg.map ?? 'store';
          if (want !== DEFAULT_MAP) u.searchParams.set('map', want);
          else u.searchParams.delete('map');
          u.searchParams.set('join', code);
          location.href = u.toString();
          return;
        }
        this.code = code;
        if (m.inGame) {
          // the match is already on: in as soon as the location has loaded
          this.menu.innerHTML = `<div class="rail"><button class="plain" id="j-back">Leave</button><div class="group"><div class="lab">Room code</div><div class="code">${esc(code)}</div></div><p class="note">The match is on. You go in as soon as the location has loaded.</p></div>${this.viewer()}`;
          this.menu.querySelector('#j-back')!.addEventListener('click', back);
          void this.g.whenReady.then(() => {
            if (!closed) guest.send({ t: 'ready' });
          });
          return;
        }
        this.menu.innerHTML = `<div class="rail"><button class="plain" id="j-back">Leave</button><div class="group"><div class="lab">Room code</div><div class="code">${esc(code)}</div></div><p class="note">You're in. The host starts the match.</p><label class="field"><span>Callsign</span><input id="j-name" maxlength="14" spellcheck="false" autocomplete="off" value="${esc(this.name)}"></label>${this.loadout()}</div>${this.viewer()}`;
        this.bind(this.menu, () => guest.send({ t: 'me', primary: this.primary }));
        (this.menu.querySelector('#j-name') as HTMLInputElement).addEventListener('change', (e) => {
          this.name = (e.target as HTMLInputElement).value.trim().slice(0, 14);
          store.set('name', this.name);
          if (this.name) guest.send({ t: 'me', name: this.name });
        });
        this.menu.querySelector('#j-back')!.addEventListener('click', back);
      } else if (m.t === 'start') {
        const me = m.players.find((p) => p.id === guest.peer.id);
        // not on the list: still on the way in (the location loading), and will be put in when it says so
        if (!me) return;
        this.guest = null;
        // a second start before the first was heard (the host went again): only the last one counts
        early = [];
        const mine = ++starts;
        void this.g.whenReady.then(() => {
          if (mine !== starts || closed) return;
          this.menu.className = 'menu';
          this.g.startGuest(guest, m.cfg, m.players, me?.slot ?? 0, early);
        });
      }
    };
  }

  // ---------------------------------------------------------------- pause
  pause() {
    const p = this.pauseEl;
    p.className = 'pause on';
    const q = this.g;
    p.innerHTML = `<div class="rail">
      <div class="mast"><i class="dot"></i>${q.role === 'solo' ? 'Paused' : 'Room still live'}<span class="sp">Match ${this.caseId || '--'}</span></div>
      <h2>Paused</h2>
      <div class="group">
        <label class="line"><span>Mouse</span><input id="p-sens" type="range" min="0.0006" max="0.005" step="0.0001" value="${q.me.sens}"></label>
        <label class="line"><span>Volume</span><input id="p-vol" type="range" min="0" max="1" step="0.02" value="${q.sound.volume}"></label>
        <div class="line"><span>Graphics</span>${this.seg('q', [['-1', 'Auto'], ['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']], String(q.gfx))}</div>
        <div class="line"><span>Free aim</span>${this.seg('fa', [['1', 'On'], ['0', 'Off']], q.me.freeAim ? '1' : '0')}</div>
      </div>
      <div class="group"><div class="lab">Controls</div><div class="keys">${KEYS.map(([k, a]) => `<div><span>${a}</span><b>${k}</b></div>`).join('')}</div></div>
      <div class="acts push"><button class="primary" id="p-go">Back in<kbd>Esc</kbd></button><button class="danger" id="p-leave">Leave the match</button></div>
    </div>`;
    p.querySelector('#p-go')!.addEventListener('click', () => this.resume());
    p.querySelector('#p-leave')!.addEventListener('click', () => q.leave());
    (p.querySelector('#p-sens') as HTMLInputElement).addEventListener('input', (e) => {
      q.me.sens = Number((e.target as HTMLInputElement).value);
      store.set('sens', String(q.me.sens));
    });
    (p.querySelector('#p-vol') as HTMLInputElement).addEventListener('input', (e) => {
      q.sound.setVolume(Number((e.target as HTMLInputElement).value));
      store.set('vol', String(q.sound.volume));
    });
    p.querySelectorAll<HTMLElement>('.seg').forEach((sg) => sg.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      sg.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b));
      if (sg.dataset.seg === 'fa') {
        q.me.freeAim = b.dataset.v === '1';
        store.set('freeaim', b.dataset.v!);
        return;
      }
      store.set('gfx', b.dataset.v!);
      q.setGfx(Number(b.dataset.v));
    }));
  }

  applyPrefs() {
    this.g.me.sens = Number(store.get('sens', String(this.g.me.sens)));
    this.g.sound.volume = Number(store.get('vol', '0.8'));
    this.g.setGfx(Number(store.get('gfx', '-1')));
    this.g.me.freeAim = store.get('freeaim', '1') === '1';
  }

  private resume() {
    this.g.sound.start();
    this.g.lock();
  }

  // ---------------------------------------------------------------- in the match
  enter() {
    this.menu.className = 'menu';
    this.hudEl.style.display = '';
    this.pauseEl.classList.remove('on');
    this.lostEl.className = 'lost';
    // the first few matches get the keys on screen; after that the pause screen has them
    const n = Number(store.get('played', '0'));
    store.set('played', String(n + 1));
    this.hintT = n < 4 ? 12 : 0;
    this.recAt = performance.now();
    this.hint.classList.toggle('on', n < 4);
    this.feedEl.innerHTML = '';
    this.boardEl.classList.remove('on', 'final');
    if (!this.caseId || this.closed) this.nextCase();
    this.startedAt = performance.now();
    this.marks = [];
    this.heads = this.far = 0;
    this.rlog = [];
    this.said.clear();
    this.cardEl.className = 'rcard';
    this.callEl.className = 'call';
    this.countEl.className = 'count';
  }

  leave() {
    this.hudEl.style.display = 'none';
    this.cardEl.className = 'rcard';
    this.callEl.className = 'call';
    this.boardEl.classList.remove('on', 'final');
    this.lostEl.className = 'lost';
    this.pauseEl.classList.remove('on');
    this.home();
  }

  toast(s: string) {
    this.toastEl.textContent = s;
    this.toastEl.classList.add('on');
    window.setTimeout(() => this.toastEl.classList.remove('on'), 3400);
  }

  fps(v: number) {
    this.fpsV = v;
  }

  /** what can be done here, key by key; and how far along the thing being done is */
  prompt(s: string, k = -1) {
    if (this.promptEl.dataset.s !== s) {
      this.promptEl.dataset.s = s;
      // "Hold F  Barricade   Z  Kick" -> a cap for each key and its word
      this.promptActs.innerHTML = s.split(/ {3,}/).filter(Boolean).map((a) => {
        const m = /^(Hold )?([A-Z])  (.+)$/.exec(a);
        return m ? `<span><kbd>${m[2]}</kbd>${m[1] ? '<i>hold</i>' : ''}${esc(m[3])}</span>` : `<span>${esc(a)}</span>`;
      }).join('');
    }
    this.promptEl.classList.toggle('work', k >= 0);
    if (k >= 0) this.promptBar.style.transform = `scaleX(${Math.min(1, k).toFixed(3)})`;
  }

  board(list: PlayerInfo[]) {
    this.roster = list;
    this.renderBoard();
  }

  private renderBoard() {
    const g = this.g;
    const row = (p: PlayerInfo) => `<tr class="${p.slot === g.mySlot ? 'me' : ''}${p.alive ? '' : ' down'}"><td>${esc(p.name)}${p.bot ? '<i>bot</i>' : ''}</td><td>${p.kills}</td><td>${p.deaths}</td><td>${p.score}</td></tr>`;
    const head = '<tr><th></th><th>K</th><th>D</th><th>Score</th></tr>';
    const by = (t: number) => this.roster.filter((p) => p.team === t).sort((a, b) => b.score - a.score || b.kills - a.kills);
    const ffa = solo(g.cfg?.mode);
    this.shTop.innerHTML = `<span>MATCH ${this.caseId}</span><span>${MODES.find((x) => x.id === g.cfg?.mode)?.name ?? ''}${g.phase === 'live' ? ' &nbsp;' + fmtClock(g.timer()) : ''}</span>`;
    this.tables.className = 'sh-tables' + (ffa ? ' one' : '');
    this.tables.innerHTML = ffa
      ? `<div><h3>Free For All</h3><table>${head}${[...this.roster].sort((a, b) => b.kills - a.kills).map(row).join('')}</table></div>`
      : `<div><h3>${TEAM_NAME[0]} <b>${g.score[0]}</b></h3><table>${head}${by(0).map(row).join('')}</table></div><div><h3>${TEAM_NAME[1]} <b>${g.score[1]}</b></h3><table>${head}${by(1).map(row).join('')}</table></div>`;
  }

  scoreboard(on: boolean) {
    if (this.boardEl.classList.contains('final')) return;
    if (on && !this.boardEl.classList.contains('on')) this.renderBoard();
    this.boardEl.classList.toggle('on', on);
  }

  feed(a: string, b: string, w: number, zone: number, ta: number, tb: number, mine: boolean, down = false) {
    const row = el('div', mine ? 'mine' : '');
    const how = (zone === 3 ? 'blast' : `${this.g.weaponName(w)}${zone === 0 ? ', head' : ''}`) + (down ? ', down' : '');
    const t = new Date().toTimeString().slice(0, 8);
    row.innerHTML = `<time>${t}</time><b class="t${ta}">${esc(a)}</b><span>${how}</span><b class="t${tb}">${esc(b)}</b>`;
    this.feedEl.prepend(row);
    while (this.feedEl.children.length > 5) this.feedEl.lastChild!.remove();
    window.setTimeout(() => row.classList.add('out'), 6000);
    window.setTimeout(() => row.remove(), 6500);
  }

  /** Gun Game: the next one is in your hands */
  gun(id: WeaponId, step: number) {
    this.say(`${WEAPONS[id].name}<small>Gun ${Math.floor(step / 2) + 1} of 4</small>`, 1.5, 'kill');
  }

  /** a line in the middle of the screen for something that just happened to you */
  note(title: string, sub: string) {
    this.say(`${esc(title)}<small>${esc(sub)}</small>`, 3.2);
  }

  private say(s: string, sec: number, cls = '') {
    this.center.innerHTML = s;
    this.center.className = 'center on ' + cls;
    this.msgT = sec;
  }

  killed(name: string, zone: number, dist: number) {
    this.say(`${esc(name)}<small>${zone === 0 ? 'Head' : 'Down'}, ${Math.round(dist)} m</small>`, 1.6, 'kill');
    this.mark(1);
    if (zone === 0) this.heads++;
    this.far = Math.max(this.far, dist);
  }

  /** a tick on the case timeline: 1 a kill, 0 a death */
  private mark(k: number) {
    this.marks.push([(performance.now() - this.startedAt) / 1000, k]);
  }

  /** where a round landed, for the wound list */
  /** a round landed: the camera shows what is left */
  wound(zone: number) {
    if (zone !== 3) this.ammoT = 0;
  }

  hitTick(kill: boolean) {
    this.tick.className = 'tick on' + (kill ? ' kill' : '');
    this.tickT = kill ? 0.3 : 0.12;
  }

  damage(dir: [number, number, number], cam: THREE.Camera, hp: number) {
    // which way it came from, as a smear on the lens edge
    const f = cam.getWorldDirection(new (cam.position.constructor as new () => THREE.Vector3)());
    const a = Math.atan2(f.x, f.z) - Math.atan2(-dir[0], -dir[2]);
    this.dmgEl.style.transform = `rotate(${a}rad)`;
    this.dmgEl.classList.add('on');
    this.dmgT = 0.7;
    void hp;
  }

  alive() {
    this.lostEl.className = 'lost';
    this.scope.classList.remove('on');
  }

  down(killer: string, zone: string, dist: number, w: number, rounds: boolean) {
    const weapon = this.g.weaponName(w);
    const now = new Date();
    this.mark(0);
    const secs = Math.max(0, Math.floor((performance.now() - this.recAt) / 1000));
    const dur = `${pad2(Math.floor(secs / 3600))}:${pad2(Math.floor(secs / 60) % 60)}:${pad2(secs % 60)}`;
    const file = `BC4_${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}.MP4`;
    void file;
    void dur;
    this.lostEl.innerHTML = `<div class="l-top"><i></i>ELIMINATED<span>${now.toTimeString().slice(0, 8)}</span></div><div class="l-in"><small>KILLED BY</small><h2>${esc(killer)}</h2><p>${weapon}, ${zone}, ${Math.round(dist)} m</p>${rounds ? '<em>Out until the next round. Watch your team, or use the cameras.</em>' : '<em>Back in a moment</em><div class="l-bar"><i></i></div>'}</div>`;
    this.lostEl.className = 'lost pre';
  }

  lost() {
    this.lostEl.className = 'lost on';
  }

  spectating(name: string) {
    this.lostEl.className = 'lost spec';
    this.lostEl.innerHTML = `<div class="l-in"><small>WATCHING</small><p>${esc(name)}</p><em>Click for the next teammate</em></div>`;
  }

  /** the three kits of the side I am on this round, the one I have marked, and what it is */
  private kitBlock() {
    const g = this.g, cur = g.myKit();
    return `<div class="rc-kits">${(g.attacking() ? ATK_KITS : DEF_KITS).map((k, i) => `<span class="${k === cur ? 'on' : ''}"><kbd>${i + 1}</kbd>${esc(KITS[k].name)}</span>`).join('')}</div><p class="rc-kit"><b>${esc(KITS[cur].name)}, ${esc(KITS[cur].role.toLowerCase())}.</b> ${esc(KITS[cur].note)} ${armourWord(KITS[cur].armour)}</p>`;
  }

  /** another kit chosen at the briefing: the card says so, and it is remembered for next time */
  kitPicked() {
    const box = this.cardEl.querySelector('.rc-kitbox');
    if (box) box.innerHTML = this.kitBlock();
    store.set('kitA', this.g.kits[0]);
    store.set('kitD', this.g.kits[1]);
  }

  /** the card in the middle of the screen: `sec` seconds of it, or none to take it away */
  private card(html: string, cls: string, sec: number) {
    if (sec <= 0) {
      this.cardEl.classList.remove('on');
      this.cardT = 0;
      return;
    }
    this.cardEl.innerHTML = html;
    this.cardEl.className = 'rcard ' + cls;
    // (a frame with it laid out but not yet shown, so it comes in rather than appears)
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add('on');
    this.cardT = sec;
  }

  /** both sides' rounds as marks, mine named in full; `fresh` is the side whose newest one has just been won */
  private scoreRow(score: number[], myTeam: number, fresh: number) {
    const lim = Math.min(8, this.g.cfg?.limit ?? 4);
    const row = (t: number) => `<em class="rp t${t}${lim > 5 ? ' many' : ''}">${Array.from({ length: lim }, (_, k) => `<i class="${k < score[t] ? 'w' : ''}${k === score[t] - 1 && t === fresh ? ' new' : ''}"></i>`).join('')}</em>`;
    const name = (t: number) => `<u class="t${t}${t === myTeam ? ' me' : ''}">${TEAM_NAME[t]}${t === myTeam ? '<small>you</small>' : ''}</u>`;
    return `<div class="rc-score">${name(0)}${row(0)}<b>${score[0]}<s>:</s>${score[1]}</b>${row(1)}${name(1)}</div>`;
  }

  /** a line across the top, now, whatever has been said already (the uplink: planted, picked up, being cut) */
  alert(title: string, sec = 2.6) {
    this.said.delete('alert:' + title);
    this.call('alert:' + title, title, '', 'up', sec);
    this.said.delete('alert:' + title);
  }

  /** a line across the top for something that has just changed */
  private call(key: string, title: string, sub = '', cls = '', sec = 3.2) {
    if (this.said.has(key)) return false;
    this.said.add(key);
    this.callEl.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    this.callEl.className = 'call ' + cls;
    void this.callEl.offsetWidth;
    this.callEl.classList.add('on');
    this.callT = sec;
    return true;
  }

  /** a round has ended: who took it and how, who stood out, what I did, and what comes next */
  private roundOver(e: Extract<Ev, { t: 'phase' }>, myTeam: number) {
    const g = this.g, siege = g.cfg?.mode === 'siege';
    const w = e.winner ?? -1, win = w === myTeam, lim = g.cfg?.limit ?? 4;
    this.rlog.push({ n: e.round, w, why: e.msg ?? '', atk: e.atk ?? -1 });
    const name = (s: number) => {
      const p = g.player(s);
      return p ? `<b class="t${p.team}">${esc(p.name)}</b>` : '<b>?</b>';
    };
    const did = (r?: number[]) => {
      if (!r) return 'nothing on the record';
      const parts: string[] = [];
      if (r[1]) parts.push(`${r[1]} down`);
      if (r[2]) parts.push(`${r[2]} damage`);
      if (r[3]) parts.push(`${r[3]} picked up`);
      return parts.join(', ') || 'no shots landed';
    };
    const rows: string[] = [];
    const mvp = e.rs?.find((r) => r[0] === e.mvp);
    if (mvp) rows.push(`<div><i>${e.tag === 'ace' ? 'ACE' : e.tag === 'clutch' ? 'CLUTCH' : 'BEST'}</i>${name(mvp[0])}<span>${e.tag === 'clutch' ? `the last one up, against ${e.tagN}. ` : ''}${did(mvp)}</span></div>`);
    if (e.mvp !== g.mySlot) rows.push(`<div><i>YOU</i>${name(g.mySlot)}<span>${did(e.rs?.find((r) => r[0] === g.mySlot))}</span></div>`);
    if (e.last && /eliminated/i.test(e.msg ?? '')) {
      const [by, to, wp, zone, dist] = e.last;
      rows.push(`<div><i>LAST</i>${name(by)}<span>put down</span>${name(to)}<span>${zone === 3 ? 'blast' : `${g.weaponName(wp).toLowerCase()}${zone === 0 ? ', head' : ''}`}, ${dist} m</span></div>`);
    }
    const mine = e.score[myTeam] ?? 0, theirs = e.score[1 - myTeam] ?? 0;
    const stake = mine === lim - 1 && theirs === lim - 1 ? 'One round decides it.' : mine === lim - 1 ? 'Match point.' : theirs === lim - 1 ? 'Their match point.' : '';
    // (the sides change every round: whoever attacked this one defends the next)
    const next = siege && e.atk !== undefined ? `Next round you ${e.atk === myTeam ? 'defend' : 'attack'}.` : 'Next round coming up.';
    this.card(`<div class="rc-top"><span>ROUND ${e.round}</span><span>${esc(e.msg ?? '')}</span>${e.tag === 'flawless' ? `<span>${win ? 'NOBODY LOST' : 'THEY LOST NOBODY'}</span>` : ''}</div>
      <h2>${w < 0 ? 'Draw' : win ? 'Round won' : 'Round lost'}</h2>${this.scoreRow(e.score, myTeam, w)}
      <div class="rc-rows">${rows.join('')}</div><p class="rc-next">${stake ? `<b>${stake}</b> ` : ''}${next}</p>`, 'end ' + (w < 0 ? '' : win ? 'good' : 'bad'), 7.3);
    this.center.classList.remove('on');
    this.callEl.className = 'call';
    this.countEl.className = 'count';
    g.sound.roundEnd(w < 0 ? null : win);
  }

  /** what the round itself has to say while it runs: the count before the word, the clock near its end, a side down to one */
  private roundWatch() {
    const g = this.g, mode = g.cfg?.mode;
    if (!oneLife(mode)) return;
    const t = g.timer(), sec = Math.ceil(t);
    const counting = (g.phase === 'prep' || (g.phase === 'warmup' && mode === 'rounds')) && t > 0 && t <= 3.02;
    if (counting && sec !== this.countN) {
      this.countN = sec;
      this.countEl.textContent = String(sec);
      this.countEl.className = 'count';
      void this.countEl.offsetWidth;
      this.countEl.className = 'count on';
      this.center.classList.remove('on');
      // (the count is never read through the card: whatever the clocks did, it has the middle of the picture to itself)
      if (this.cardT > 0) this.card('', '', 0);
      g.sound.tick(true);
    } else if (!counting && this.countN) {
      this.countN = 0;
      this.countEl.className = 'count';
    }
    if (g.phase !== 'live') return;
    // the clock
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      if (sec === 60) this.call('t60', 'One minute');
      else if (sec === 30) this.call('t30', '30 seconds', '', 'warn');
      else if (sec <= 10 && sec > 0) {
        this.call('t10', '10 seconds', mode === 'siege' ? (g.attacking() ? 'Get in the room' : 'Hold them off') : '', 'warn');
        g.sound.tick(sec <= 3);
      }
    }
    if (mode === 'siege' && t <= 0 && this.call('ot', 'Overtime', g.attacking() ? 'Stay in the room' : 'Get them out of the room', 'warn', 4)) g.sound.beep(false);
    // the numbers
    const [mine, theirs] = g.pips();
    const up = (l: number[]) => l.filter((v) => v === 2).length;
    const a = up(mine), b = up(theirs), meUp = g.me.alive && !g.me.down;
    if (mine.length < 2 || theirs.length < 2) return;
    if (a === 1 && b === 1) {
      if (this.call('1v1', 'One on one', meUp ? 'It is down to you' : '', 'warn')) g.sound.alone();
    } else if (a === 1 && b > 1) {
      if (this.call('alone', meUp ? 'Last one standing' : 'One of yours left', `1 v ${b}`, 'warn', 4) && meUp) g.sound.alone();
    } else if (b === 1 && a > 1) this.call('one', 'One left', `${a} v 1`);
  }

  phase(e: Extract<Ev, { t: 'phase' }>) {
    const g = this.g;
    const myTeam = g.player(g.mySlot)?.team ?? 0;
    if (e.phase === 'warmup') {
      const m = MODES.find((x) => x.id === g.cfg?.mode);
      this.said.clear();
      this.callT = 0;
      this.countN = 0;
      if (oneLife(g.cfg?.mode)) {
        const siege = g.cfg?.mode === 'siege', atk = myTeam === e.atk, room = esc(e.objName ?? 'room');
        const lim = g.cfg?.limit ?? 4, mine = e.score[myTeam] ?? 0, theirs = e.score[1 - myTeam] ?? 0;
        // what rides on it
        const stake = mine === lim - 1 && theirs === lim - 1 ? 'Last round. Whoever takes it takes the match.' : mine === lim - 1 ? 'Match point. Take this one and it is over.' : theirs === lim - 1 ? 'Their match point. Lose this one and it is over.' : '';
        const head = siege ? (atk ? 'Attack' : 'Defend') : 'Last team standing';
        const task = siege
          ? atk ? `Get the uplink into the <b>${room}</b> and plant it (hold F), or leave nobody standing.` : `Hold the <b>${room}</b>. Stop the plant, or cut the uplink (hold F) if they get it in.`
          : 'One life. The side with anyone left on their feet takes the round.';
        const kit = siege ? `<div class="rc-kitbox">${this.kitBlock()}</div>` : e.round <= 1 ? '<div class="rc-kitbox"><p class="rc-kit">In the dark your light is what they see. T turns it off. Lamps can be shot out.</p></div>' : '';
        this.card(`<div class="rc-top"><span>MATCH ${this.caseId}</span><span>FIRST TO ${lim}</span></div>
          <h2><small>Round ${e.round}</small>${head}</h2><p class="rc-task">${task}</p>${this.scoreRow(e.score, myTeam, -1)}
          ${stake ? `<p class="rc-stake">${stake}</p>` : ''}${kit}`, 'intro' + (stake ? ' hot' : ''), siege ? Math.max(4, e.clock - 0.15) : Math.max(2.4, e.clock - 3.2));
        this.center.classList.remove('on');
        this.boardEl.classList.remove('on', 'final');
        // every round after the first opens on a cut: the camera was somewhere else a moment ago
        if (e.round > 1) {
          this.cutEl.classList.remove('on');
          void this.cutEl.offsetWidth;
          this.cutEl.classList.add('on');
          g.sound.cut();
        }
        return;
      }
      this.say(`${m?.name ?? ''}<small>MATCH ${this.caseId} &nbsp;${m?.note ?? ''}${e.round <= 1 ? '<br>In the dark your light is what they see. T turns it off. Lamps can be shot out.' : ''}</small>`, e.round <= 1 ? 5.5 : 3.8);
      this.boardEl.classList.remove('on', 'final');
    } else if (e.phase === 'prep') {
      const atk = myTeam === e.atk;
      this.card('', '', 0);
      this.say(`${atk ? 'Stand by' : 'Board it up'}<small>${atk ? 'B: drive a rover in and find them. M: the plan.' : 'Hold F: boards in a doorway, steel on a wall. B: cameras.'}</small>`, 5);
      g.sound.beep(false);
    } else if (e.phase === 'live') {
      this.card('', '', 0);
      this.countEl.className = 'count';
      if (g.cfg?.mode === 'siege' && myTeam === e.atk && g.uplink.carrier === g.mySlot) this.alert('YOU HAVE THE UPLINK. PLANT IT IN THE ROOM', 3);
      this.say(g.cfg?.mode === 'siege' ? (myTeam === e.atk ? 'Go' : 'They are coming') : 'Go', oneLife(g.cfg?.mode) ? 1.4 : 0.8, 'go');
      g.sound.beep(true);
    } else if (e.phase === 'between') {
      this.roundOver(e, myTeam);
    } else if (e.phase === 'over') {
      const ffa = solo(g.cfg?.mode);
      const won = ffa ? e.winner === g.mySlot : e.winner === myTeam;
      const who = ffa ? (g.player(e.winner ?? -1)?.name ?? 'Nobody') : e.winner === -1 ? 'Draw' : TEAM_NAME[e.winner ?? 0];
      const me = g.player(g.mySlot);
      const len = (performance.now() - this.startedAt) / 1000;
      if (oneLife(g.cfg?.mode) && e.msg) this.rlog.push({ n: e.round, w: e.winner ?? -1, why: e.msg, atk: e.atk ?? -1 });
      this.card('', '', 0);
      this.callEl.className = 'call';
      const title = e.winner === -1 ? 'Draw' : won ? 'Victory' : `${esc(who)} won`;
      const line = ffa ? `${esc(who)} first to ${g.cfg?.limit}` : `${TEAM_NAME[0]} ${g.score[0]}, ${TEAM_NAME[1]} ${g.score[1]}`;
      const parts = [`${me?.kills ?? 0} down`, `${me?.deaths ?? 0} lost`];
      if (this.heads) parts.push(`${this.heads} to the head`);
      if (this.far >= 1) parts.push(`longest ${Math.round(this.far)} m`);
      this.report.innerHTML = `<h2>${title}</h2><p>${line}. ${parts.join(', ')}.</p>
        ${this.rlog.length ? `<div class="rounds">${this.rlog.map((r) => `<div class="${r.w < 0 ? '' : 't' + r.w}${r.w === myTeam ? ' mine' : ''}"><b>${r.n}</b><span>${r.w < 0 ? 'Draw' : TEAM_NAME[r.w]}</span><i title="${esc(r.why)}">${/upload/i.test(r.why) ? 'Upload done' : /cut/i.test(r.why) ? 'Uplink cut' : /eliminated/i.test(r.why) ? 'Wiped out' : esc(r.why)}</i></div>`).join('')}</div>` : ''}
        <div class="tl">${scrub(this.marks, len)}<div class="legend"><span>0:00</span><span>Up: your kills. Down, red: your deaths.</span><span>${fmtClock(len)}</span></div></div>`;
      this.renderBoard();
      this.boardEl.classList.add('on', 'final');
      this.shActs.innerHTML = '';
      if (g.role !== 'guest') {
        const again = el('button', 'primary', 'Run it back');
        again.addEventListener('click', () => {
          this.nextCase();
          g.rematch();
        });
        this.shActs.append(again);
      } else this.shActs.append(el('p', 'note', 'The host can start another.'));
      const btn = el('button', '', 'Leave the match');
      btn.addEventListener('click', () => g.leave());
      this.shActs.append(btn);
      const log = [{ id: this.caseId, at: Date.now(), mode: g.cfg?.mode ?? 'tdm', won: won ? 1 : 0, line: `${won ? 'Won' : e.winner === -1 ? 'Draw' : 'Lost'}, ${ffa ? `${me?.kills ?? 0} kills` : `${g.score[0]} to ${g.score[1]}`}`, k: me?.kills ?? 0, d: me?.deaths ?? 0, len, marks: this.marks } satisfies Case, ...this.cases()].slice(0, 12);
      store.set('cases', JSON.stringify(log));
      this.closed = true;
      this.lostEl.className = 'lost';
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  hold(e: Extract<Ev, { t: 'hold' }>) {
    this.g.holdZone = e.zone;
    const names = ['Bridge', 'Warehouse', 'Tenement'];
    this.holdInfo = `${names[e.zone] ?? ''}: ${e.owner < 0 ? 'open' : TEAM_NAME[e.owner]}`;
  }

  chat(from: string, text: string, radio = false) {
    const row = el('div', radio ? 'radio' : '', radio ? `<i>RADIO</i><b>${esc(from)}</b> <span>${esc(text)}</span>` : `<b>${esc(from)}</b> <span>${esc(text)}</span>`);
    this.feedEl.prepend(row);
    // a line fades out before it goes, and the feed never grows past what can be read at a glance
    window.setTimeout(() => row.classList.add('out'), 6200);
    window.setTimeout(() => row.remove(), 7000);
    while (this.feedEl.children.length > 7) this.feedEl.lastElementChild?.remove();
  }

  update(dt: number) {
    const g = this.g;
    if (!g.inMatch) return;
    this.msgT -= dt;
    if (this.msgT <= 0 && this.center.classList.contains('on')) this.center.classList.remove('on');
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) this.cardEl.classList.remove('on');
    if (this.callT > 0 && (this.callT -= dt) <= 0) this.callEl.classList.remove('on');
    this.roundWatch();
    this.tickT -= dt;
    if (this.tickT <= 0) this.tick.className = 'tick';
    this.dmgT -= dt;
    if (this.dmgT <= 0) this.dmgEl.classList.remove('on');
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.hint.classList.remove('on');
    }
    const d = new Date();
    const stamp = `${stampNow(d)}<br>LF BODY 4 &nbsp;X${this.unit}0${this.unit.slice(-3)} &nbsp;<span class="rec${d.getSeconds() % 2 ? '' : ' off'}">REC</span>`;
    if (this.stamp.dataset.s !== stamp) {
      this.stamp.dataset.s = stamp;
      this.stamp.innerHTML = stamp;
    }
    const me = g.me;
    const info = g.player(g.mySlot);
    const mode = g.cfg?.mode;
    const score = solo(mode) ? `${info?.kills ?? 0}/${g.cfg?.limit}` : `${g.score[0]} : ${g.score[1]}`;
    const over = false;
    const clock = mode === 'siege' && g.phase === 'live' && g.uplink.planted ? `UPLOAD ${fmtClock(Math.max(0, g.timer()))}` : over ? 'OVERTIME' : g.phase === 'live' || g.phase === 'warmup' || g.phase === 'prep' ? fmtClock(Math.max(0, g.timer())) : '';
    const hot = g.phase === 'live' && oneLife(mode) && g.timer() <= 10;
    let extra = mode === 'hold' && this.holdInfo ? `<span>${esc(this.holdInfo)}</span>` : '';
    let pre = '', post = '';
    if (mode === 'siege') {
      // each side as a row of marks, mine on the left: standing, on the floor, gone
      const [mine, theirs] = g.pips();
      const row = (list: number[], cls: string) => `<em class="pips ${cls}">${list.map((v) => `<i class="p${v}"></i>`).join('')}</em>`;
      pre = row(mine, `t${info?.team ?? 0}`);
      post = row(theirs, `t${1 - (info?.team ?? 0)}`);
      extra = `<span>${g.phase === 'prep' ? 'PREP' : g.attacking() ? 'ATTACK' : 'DEFEND'} &nbsp;${esc(g.objName)}</span>`;
    }
    const line = `${pre}<b>${score}</b>${clock ? `<span${hot ? ' class="hot"' : ''}>${clock}</span>` : ''}${extra}${post}`;
    if (this.top.dataset.s !== line) {
      this.top.dataset.s = line;
      this.top.innerHTML = line;
    }
    // the room: a mark on it until you are in it, and the bar once anybody has started on it
    const om = g.objMark(this.objMark);
    const showObj = mode === 'siege' && om.on && !om.inside && (g.phase === 'prep' || g.phase === 'live') && me.alive;
    this.objEl.classList.toggle('on', showObj);
    if (showObj) {
      this.objEl.style.transform = `translate(${(om.x * innerWidth).toFixed(0)}px, ${(om.y * innerHeight).toFixed(0)}px)`;
      const lab = `${Math.round(om.dist)} m`;
      const sp = this.objEl.lastChild as HTMLElement, nm = this.objEl.children[1] as HTMLElement;
      if (sp.textContent !== lab) sp.textContent = lab;
      if (nm.textContent !== g.objName) nm.textContent = g.objName;
    }
    // the uplink: who has it, and once it is in, how far the upload has got
    const u = g.uplink;
    const sec = mode === 'siege' && g.phase === 'live';
    this.secEl.classList.toggle('on', sec);
    if (sec) {
      const atk = g.attacking();
      const cutting = !!u.work && u.work[1] === 1, planting = !!u.work && u.work[1] === 0;
      const who = g.upCarrier();
      const txt = u.planted
        ? cutting ? (atk ? 'THEY ARE CUTTING IT' : 'CUTTING THE UPLINK') : atk ? 'UPLINK PLANTED. HOLD THE ROOM' : 'UPLINK PLANTED. CUT IT'
        : planting ? (atk ? 'PLANTING THE UPLINK' : 'THEY ARE PLANTING') : atk ? (u.carrier === g.mySlot ? 'YOU HAVE THE UPLINK' : who ? `UPLINK: ${who.toUpperCase()}` : 'UPLINK DROPPED. PICK IT UP') : g.secureN[0] > 0 ? 'THEY ARE IN THE ROOM' : 'DEFEND THE ROOM';
      const b = this.secEl.firstChild as HTMLElement;
      if (b.textContent !== txt) b.textContent = txt;
      this.secEl.classList.toggle('bad', atk ? cutting || (!u.planted && !who) : u.planted || planting || g.secureN[0] > 0);
      const k = u.planted ? 1 - Math.max(0, g.timer()) / UPLINK.run : 0;
      (this.secEl.lastChild!.firstChild as HTMLElement).style.transform = `scaleX(${k.toFixed(3)})`;
      (this.secEl.lastChild as HTMLElement).style.visibility = u.planted ? '' : 'hidden';
    }
    const um = me.alive ? g.upMark() : null;
    this.upEl.classList.toggle('on', !!um);
    if (um) {
      this.upEl.style.transform = `translate(${(um.x * innerWidth).toFixed(0)}px, ${(um.y * innerHeight).toFixed(0)}px)`;
      const sp = this.upEl.lastChild as HTMLElement, nm = this.upEl.children[1] as HTMLElement;
      const lab = `${Math.round(um.dist)} m`;
      if (sp.textContent !== lab) sp.textContent = lab;
      if (nm.textContent !== um.label) nm.textContent = um.label;
    }
    this.tmap.draw(g);
    // what I carry
    const kit = me.alive && !me.down ? g.kitLine() : '';
    this.kitEl.classList.toggle('on', !!kit);
    if (kit && this.kitEl.textContent !== kit) this.kitEl.textContent = kit;
    // on the floor
    this.downEl.classList.toggle('on', me.alive && me.down);
    if (me.alive && me.down) {
      const sub = g.liftBy ? `${g.liftBy} is getting you up` : 'Crawl to your side. Someone holds F on you to get you up.';
      const sp = this.downEl.querySelector('span')!;
      if (sp.textContent !== sub) sp.textContent = sub;
      this.downEl.classList.toggle('help', !!g.liftBy);
      (this.downEl.querySelector('i') as HTMLElement).style.transform = `scaleX(${(g.downLeft / SIEGE.bleedOut).toFixed(3)})`;
    }
    // those of my side on the floor: where, and how long they have
    const fallen = me.alive ? g.fallenMarks() : [];
    while (this.fallTags.length < fallen.length) {
      const t = el('div', 'fall', '<i></i><b></b>');
      this.fallTags.push(t);
      this.fallBox.append(t);
    }
    this.fallTags.forEach((t, i) => {
      const f = fallen[i];
      t.style.display = f ? '' : 'none';
      if (!f) return;
      t.style.transform = `translate(${(f.x * innerWidth).toFixed(0)}px, ${(f.y * innerHeight).toFixed(0)}px)`;
      const txt = `${f.name}  ${Math.ceil(f.secs)}s  ${Math.round(f.dist)}m`;
      const b = t.lastChild as HTMLElement;
      if (b.textContent !== txt) b.textContent = txt;
    });
    const lens = g.viewLabel();
    this.lensFx.className = 'lensfx' + (g.camView >= 0 ? ' cam' : g.scopeView >= 0 ? ' scope' : '');
    if (g.camView >= 0) {
      const tag = `CAM 0${g.camView + 1}`;
      const b = this.lensFx.lastChild as HTMLElement;
      if (b.textContent !== tag) b.textContent = tag;
    }
    this.lensEl.classList.toggle('on', !!lens);
    if (lens && this.lensEl.textContent !== lens) this.lensEl.textContent = lens;
    // the other side, where a scope saw them
    while (this.spotTags.length < g.spots.length) {
      const t = el('div', 'spot');
      this.spotTags.push(t);
      this.spotBox.append(t);
    }
    this.spotTags.forEach((t, i) => {
      const q = g.spots[i];
      const p = q ? g.project(q.x, q.y + 1.1, q.z) : null;
      t.style.display = p ? '' : 'none';
      if (p) t.style.transform = `translate(${(p.x * innerWidth).toFixed(0)}px, ${(p.y * innerHeight).toFixed(0)}px)`;
    });
    g.mates(this.mateList);
    while (this.tags.length < this.mateList.length) {
      const t = el('div', 'mate');
      this.tags.push(t);
      this.tagBox.append(t);
    }
    this.tags.forEach((t, i) => {
      const m = this.mateList[i];
      t.style.display = m ? '' : 'none';
      if (!m) return;
      t.style.transform = `translate(${(m.x * innerWidth).toFixed(0)}px, ${(m.y * innerHeight).toFixed(0)}px)`;
      if (t.textContent !== m.name) t.textContent = m.name;
    });
    if (me.alive) {
      const a = me.ammo.get(me.weapon);
      const txt = a ? `${me.reloadT > 0 ? 'Reloading' : `${a.mag}<small> / &infin;</small>`}<em>${WEAPONS[me.weapon].name}${me.nades.frag ? ' &nbsp;Frag' : ''}${me.nades.flash ? ' &nbsp;Flash' : ''}</em>` : '';
      if (this.ammo.dataset.s !== txt) {
        this.ammo.dataset.s = txt;
        this.ammo.innerHTML = txt;
        this.ammoT = 2.6;
      }
      // the camera has no ammo counter: it shows up when you've just used it, or when it matters
      this.ammoT -= dt;
      const low = !!a && a.mag <= Math.ceil(WEAPONS[me.weapon].mag * 0.25);
      this.ammo.classList.toggle('on', this.ammoT > 0 || low || me.reloadT > 0);
      this.ammo.classList.toggle('low', low && me.reloadT <= 0);
      const hp = info?.hp ?? 100;
      (this.hp.firstChild as HTMLElement).style.transform = `scaleX(${hp / 100})`;
      // nor a health bar: it comes up when you're hit, and stays while it matters
      if (hp !== this.lastHp) {
        this.lastHp = hp;
        this.hpT = 3.5;
      }
      this.hpT -= dt;
      this.vitals.classList.toggle('on', this.hpT > 0 || hp < 45 || me.bleed > 0 || me.limp > 0.2 || me.arm > 0.2 || me.healT > 0);
      this.hp.classList.toggle('low', hp < 40);
      const ws: string[] = [];
      if (me.bleed > 0) ws.push('BLEEDING');
      if (me.limp > 0.2) ws.push('LEG');
      if (me.arm > 0.2) ws.push('ARM');
      const wtxt = ws.length ? `${ws.map((w) => `<b>${w}</b>`).join('')}<br><span>H bandage ${me.wraps ? `x${me.wraps}` : 'none left'}</span>` : hp < 70 && me.wraps ? `<span>H bandage x${me.wraps}</span>` : '';
      if (this.wounds.dataset.s !== wtxt) {
        this.wounds.dataset.s = wtxt;
        this.wounds.innerHTML = wtxt;
      }
      this.healBar.classList.toggle('on', me.healT > 0);
      if (me.healT > 0) (this.healBar.firstChild as HTMLElement).style.transform = `scaleX(${Math.min(1, me.healT / 3.2)})`;
      const scoped = me.weapon === 'rifle' && me.adsK > 0.86;
      this.scope.classList.toggle('on', scoped);
      if (g.actors.get(g.mySlot)?.soldier?.gun) g.actors.get(g.mySlot)!.soldier!.gun!.group.visible = !scoped;
    } else this.scope.classList.remove('on');
  }
}

export { ZONE_NAME };
