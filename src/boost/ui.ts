import { ACTS, defaultKeys, DEFAULT_PAD, extraKeys, keyName, keysFor, OLD_PAD_ROLL, padName, PRESETS, type Act, type KeyBinds, type PadBinds } from './input.ts';

/** a layout's card on the first-time setup: its name and its main keys */
function setupCard(id: string, name: string, k: KeyBinds): string {
  const key = (a: Act) => keysFor(k, a).map(keyName).join(' / ') || '—';
  const drive = [k.forward[0], k.left[0], k.reverse[0], k.right[0]].map(keyName).join(' ');
  const rows: [string, string][] = [
    ['Drive', drive],
    ['Jump', key('jump')],
    ['Boost', key('boost')],
    ['Powerslide', key('slide')],
    ['Air roll', key('airRoll')],
    ['Ball cam', key('ballCam')],
  ];
  return `<button class="su-card" data-su="${id}"><b>${name}</b>${rows.map(([a, b]) => `<span><em>${a}</em><kbd>${b}</kbd></span>`).join('')}</button>`;
}
import { botPlan, teamLook, type BotMode, type LobbyState } from './net.ts';
import type { OpenLobby } from './lobbies.ts';
import { asMap, asPick, asTimePick, MAP_IDS, MAPS, PICK_IDS, TIME_PICKS, TIMES, weatherIn, WEATHERS, type MapId, type TimePick, type WeatherPick } from './render/looks.ts';
import { AREAS, headline, LISTS, loadCareer, PLACEMENTS, rank, type Career, type ListId, type MatchReport } from './career.ts';
import { loadCode, mirror, saveCode } from './save.ts';
import { BODIES, BOOM_DEFS, BOOMS, DECALS, FINISHES, GLOWS, packLoadout, packPaint, RIMS, TINTS, TOPPERS, TRAIL_DEFS, TRAILS } from './loadout.ts';
import type { GameMode, Stats } from './sim/world.ts';
import { asMut, MUT_LABEL, mutText, type Mutators } from './sim/mutators.ts';
import { inviteLink } from '../core/invite';
import { chromebook } from '../core/chromebook';

/**
 * Every screen and the HUD, as plain DOM over the canvas. The game drives it: show/hide screens,
 * push scores, boost, countdowns, banners and the event feed; the menus call back through `on*`.
 */

/** main paints offered as swatches (any other colour from the picker) */
export const MAINS = [0x1458ff, 0xff5a0a, 0xe8ecf2, 0x16181d, 0x6a7380, 0xd8202a, 0xff4f9a, 0x9a4bff, 0x4a2bd8, 0x1aa8ff, 0x16c8b0, 0x1fa84a, 0x8ad41a, 0xffd21a, 0xff9a1a, 0x8a5a2b, 0x3a4a22, 0x0e2a5a, 0x5a0e1e, 0xd8c8a0];
export const PAINTS = [0xffffff, 0x1b1d22, 0xffd23a, 0x39e07a, 0xff3b5c, 0xb06bff, 0x2ee6e6, 0xff8ad1, 0xa8ff3a, 0x8a5a2b, 0xc0c6d0, 0xff5a1f, 0x3a6bff, 0x00b38f, 0xffb3a1, 0x6a7380];
const hex = (c: number) => '#' + (c % 0x1000000).toString(16).padStart(6, '0');

// line icons for the menus (24×24, stroked in currentColor)
const svg = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  friends: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17.5" cy="9" r="2.4"/><path d="M16 14.2c2.9.3 5 2.6 5 5.8"/>'),
  bots: svg('<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4"/><circle cx="12" cy="3.5" r="1"/><circle cx="9.5" cy="13.5" r="1.3"/><circle cx="14.5" cy="13.5" r="1.3"/><path d="M2.5 13v2M21.5 13v2"/>'),
  free: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5l2.6 4.3-2.6 3.2-2.6-3.2z"/><path d="M4.2 9.6l4.6 1.4 1 4-3.6 2.6M19.8 9.6l-4.6 1.4-1 4 3.6 2.6"/>'),
  garage: svg('<path d="M3 15l2-5.5C5.5 8 6.6 7 8 7h8c1.4 0 2.5 1 3 2.5L21 15v3h-2.5M5.5 18H3v-3"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/><path d="M9.5 17.5h5M3 13h18"/>'),
  controls: svg('<path d="M6.5 8h11a4.5 4.5 0 0 1 4.3 5.8l-1 3.4a2.4 2.4 0 0 1-4.1.9L14.6 16H9.4l-2.1 2.1a2.4 2.4 0 0 1-4.1-.9l-1-3.4A4.5 4.5 0 0 1 6.5 8z"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".6"/><circle cx="18" cy="13.5" r=".6"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  key: svg('<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 12h.01M11 12h.01M15 12h.01"/>'),
  go: svg('<path d="M7 4.5v15l12-7.5z"/>'),
  ball: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.2l3.3 2.4-1.3 3.9h-4l-1.3-3.9z"/><path d="M12 3.5v3.7M15.3 9.6l3.7-1.2M14 13.5l2.3 3.2M10 13.5l-2.3 3.2M8.7 9.6L5 8.4"/>'),
  heat: svg('<circle cx="14.5" cy="12.5" r="5.5"/><path d="M14.5 9.6c1.6 1 2 2.6 1.2 3.9-.6 1-1.9 1.3-2.8.7"/><path d="M8.5 9.5H2.5M8 12.5H4.5M8.5 15.5H2.5"/>'),
};
const DICE = '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.2"/><circle cx="15.5" cy="15.5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="15.5" cy="8.5" r="1.2"/><circle cx="8.5" cy="15.5" r="1.2"/>';
const TIME_ICON: Record<TimePick, string> = {
  dynamic: svg('<path d="M3 17a9 9 0 0 1 18 0"/><circle cx="7.2" cy="9.4" r="2.4"/><path d="M2 20.5h20M15.5 5.5l3.5 1-1 3.5"/>'),
  random: svg(DICE),
  morning: svg('<path d="M3 18h18M6 18a6 6 0 0 1 12 0"/><path d="M12 6v2M5.6 9.6l1.4 1.4M18.4 9.6L17 11"/>'),
  day: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  sunset: svg('<path d="M3 17h18M7 17a5 5 0 0 1 10 0"/><path d="M12 9V4M9.5 6.5L12 4l2.5 2.5"/><path d="M5 21h14"/>'),
  night: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
};
// garage tiles: each car's own picture (blender/boostcars.py, BB_ICON), in the team's colour
const carArt = (k: number) => [0, 1].map((t) => `<img class="t${t}" src="${import.meta.env.BASE_URL}boost/car${k}-${t}.webp" alt="" loading="lazy" draggable="false">`).join('');
const TRAIL_ART = TRAIL_DEFS.map((t) => t.art);
const TRAIL_BLURB = TRAIL_DEFS.map((t) => t.blurb);
const BOOM_ART = BOOM_DEFS.map((b) => b.art);
const BOOM_BLURB = BOOM_DEFS.map((b) => b.blurb);

const arenaCards = (sel?: MapId) =>
  MAP_IDS.map((id) => `<button data-v="${id}" class="acard ${sel === id ? 'on' : ''}" title="${MAPS[id].blurb}"><span class="art" style="background:${MAPS[id].theme.css}"></span><b>${MAPS[id].name}</b><small>${MAPS[id].blurb}</small></button>`).join('');
const WEATHER_ICON: Record<WeatherPick, string> = {
  dynamic: svg('<circle cx="8" cy="8" r="2.6"/><path d="M8 2.6v1.2M2.6 8h1.2M4.2 4.2l.9.9"/><path d="M9.5 18.5a3.7 3.7 0 1 1 .9-7.3A4.8 4.8 0 0 1 19.4 13a2.8 2.8 0 0 1-.6 5.5H9.5z"/>'),
  random: svg(DICE),
  cloudy: svg('<path d="M6.5 18a4.5 4.5 0 1 1 1-8.9A6 6 0 0 1 18.6 11 3.5 3.5 0 0 1 18 18H6.5z"/>'),
  fog: svg('<path d="M4 8h16M6 12h12M4 16h16M8 20h8"/>'),
  blizzard: svg('<path d="M3 7h11a2.5 2.5 0 1 0-2.5-2.5M3 12h16a2.5 2.5 0 1 1-2.5 2.5M3 17h8"/><path d="M17 18.5l1.5 1.5M18.5 18.5L17 20M8 20.5h.01"/>'),
  clear: svg('<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>'),
  rain: svg('<path d="M7 14.5a4.5 4.5 0 1 1 1.2-8.8A5.5 5.5 0 0 1 18.5 8 3.5 3.5 0 0 1 18 15H7z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>'),
  snow: svg('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 6l2.5-1.5M9.5 19.5L12 18l2.5 1.5"/>'),
  storm: svg('<path d="M7 13.5a4.5 4.5 0 1 1 1.2-8.8A5.5 5.5 0 0 1 18.5 7 3.5 3.5 0 0 1 18 14H7z"/><path d="M12.5 14l-2.5 4h3.5l-2 4"/>'),
};
const pickName = (id: WeatherPick) => (id === 'random' ? 'Random' : id === 'dynamic' ? 'Dynamic' : WEATHERS[id].name);
const timeName = (id: TimePick) => (id === 'random' ? 'Random' : id === 'dynamic' ? 'Dynamic' : TIMES[id].name);
/** the mutators' rows: gravity, the ball, boost, each a row of choices (the picked ones lit) */
const mutRows = (m?: Mutators) =>
  (['gravity', 'ball', 'boost'] as const)
    .map((k) => `<div class="mrow"><span>${k === 'gravity' ? 'Gravity' : k === 'ball' ? 'Ball' : 'Boost'}</span><div class="seg small" data-k="${k}">${Object.entries(MUT_LABEL[k]).map(([v, label]) => `<button data-v="${v}" class="${(m ?? asMut(null))[k] === v ? 'on' : ''}" title="${MUT_TIP[k][v as keyof (typeof MUT_TIP)[typeof k]]}">${label}</button>`).join('')}</div></div>`)
    .join('');
const MUT_TIP = {
  gravity: { normal: 'The real thing', low: 'Half gravity: higher jumps, floaty touches', moon: 'A fifth of it: everything hangs in the air' },
  ball: { normal: 'The real ball', bouncy: 'Keeps most of its speed off every surface', fast: 'Hits send it half again as hard, and it goes much faster' },
  boost: { normal: 'Pads and a tank', unlimited: 'The tank never empties' },
} as const;
const weatherPills = (sel?: WeatherPick) => PICK_IDS.map((id) => `<button data-v="${id}" class="${sel === id ? 'on' : ''}" title="${id === 'random' ? 'A different weather every match' : id === 'dynamic' ? 'Different every match, and it can change while you play' : WEATHERS[id].blurb}">${WEATHER_ICON[id]}<span>${pickName(id)}</span></button>`).join('');
const timePills = (sel?: TimePick) => TIME_PICKS.map((id) => `<button data-v="${id}" class="${sel === id ? 'on' : ''}"${id === 'dynamic' ? ' title="The sun moves on through the match"' : id === 'random' ? ' title="A different time of day every match"' : ''}>${TIME_ICON[id]}<span>${timeName(id)}</span></button>`).join('');
/** a value for inside a double-quoted attribute */
const attr = (s: string) => s.replace(/"/g, '&quot;');
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface Profile {
  name: string;
  accent: number;
  decal: number;
  finish: number;
  body: number;
  trail: number;
  boom: number;
  /** the main paint (-1: the team's colour), rims, window tint, underglow, topper (see Paint) */
  main: number;
  rim: number;
  tint: number;
  glow: number;
  topper: number;
  fov: number;
  /** the music's volume 0…1 */
  music: number;
  dist: number;
  height: number;
  /** degrees, -15..0 */
  angle: number;
  stiff: number;
  trans: number;
  /** how fast the right stick swings the view, 1..10 */
  swivel: number;
  /** the camera defaults this profile has met */
  camV?: number;
  ballCam: boolean;
  volume: number;
  shake: boolean;
  /** the ring on the ground where the ball will land (on unless turned off) */
  landing?: boolean;
  /** aerial assist strength: 0 off, 0.6 on; the real game has none, so off is the default */
  assist: number;
  /** the assist default's version (3: off by default) */
  assistV?: number;
  map: MapId;
  time: TimePick;
  weather: WeatherPick;
  /** the mutators for matches against bots */
  mut?: Mutators;
  /** a frame-rate counter in the corner during matches */
  fps?: boolean;
  /** the weather picker's version (2: Random became everyone's default once) */
  wxV?: number;
  /** keyboard / mouse binds, two per action */
  binds: KeyBinds;
  /** the Chromebook keyboard layout has been applied to this profile once */
  cbKeys?: number;
  /** controller binds (standard-mapping buttons) */
  padBinds: PadBinds;
  deadzone: number;
  steerSens: number;
  airSens: number;
  rumble: boolean;
  /** your blue car [0] and your orange car [1]: everything but the boost trail and goal explosion,
   * which both share. The build the garage is on (gTeam) also lives in the fields above, where the
   * garage edits it; the other waits here */
  builds?: Build[];
  /** the build the garage is showing: 0 blue, 1 orange */
  gTeam?: 0 | 1;
}

/** what a team build holds (the boost trail and goal explosion are the same for both teams) */
export type Build = Pick<Profile, 'body' | 'main' | 'accent' | 'decal' | 'finish' | 'rim' | 'tint' | 'glow' | 'topper'>;
const buildOf = (p: Build): Build => ({ body: p.body, main: p.main, accent: p.accent, decal: p.decal, finish: p.finish, rim: p.rim, tint: p.tint, glow: p.glow, topper: p.topper });
/** a colour's hue 0…1 (-1: grey) */
function hueOf(c: number): number {
  const r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.12) return -1;
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h / 6;
}
/** the builds, from a saved profile: one that predates them gets its car as both, the orange copy's
 * blue paint going to the team colour */
function asBuilds(p: Profile, raw: { builds?: unknown }): Build[] {
  const cur = buildOf(p);
  const saved = Array.isArray(raw.builds) ? (raw.builds as Partial<Build>[]) : [];
  return [0, 1].map((t) => {
    if (t === p.gTeam) return cur;
    if (saved[t] && typeof saved[t] === 'object') return { ...cur, ...buildOf({ ...cur, ...saved[t] }) };
    const h = hueOf(cur.main);
    return { ...cur, main: cur.main >= 0 && h > 0.45 && h < 0.8 ? -1 : cur.main };
  });
}

/** the camera set-ups: the real game's own default, and the wide one most of its best players use */
const CAM_PRESETS = {
  default: { fov: 90, dist: 260, height: 100, angle: -3, stiff: 0.3, swivel: 2.5, trans: 1 },
  wide: { fov: 110, dist: 270, height: 100, angle: -4, stiff: 0.4, swivel: 5, trans: 1.3 },
};
type CamKey = keyof (typeof CAM_PRESETS)['default'];
const CAM_KEYS = Object.keys(CAM_PRESETS.default) as CamKey[];
const camPreset = (p: Profile): 'default' | 'wide' | 'custom' =>
  (['default', 'wide'] as const).find((n) => CAM_KEYS.every((k) => Math.abs(p[k] - CAM_PRESETS[n][k]) < 1e-6)) ?? 'custom';

export function loadProfile(): Profile {
  const def: Profile = { name: 'Player', accent: 0xffffff, decal: 0, finish: 0, body: 0, trail: 0, boom: 0, main: -1, rim: 0, tint: 0, glow: 0, topper: 0, ...CAM_PRESETS.default, camV: 1, ballCam: true, volume: 0.8, music: 0.5, shake: true, assist: 0, map: 'park', time: 'dynamic', weather: 'dynamic', wxV: 3, binds: defaultKeys(), padBinds: { ...DEFAULT_PAD }, deadzone: 0.1, steerSens: 1, airSens: 1, rumble: true };
  try {
    const raw = JSON.parse(localStorage.getItem('boostball.profile') ?? '{}');
    // (the camera's old out-of-the-box settings give way to the real game's; ones a player set stay)
    if (!raw.camV) {
      const was: Record<string, number> = { fov: 110, dist: 270, height: 100, angle: -4, stiff: 0.45, trans: 1.2 };
      if (Object.keys(was).every((k) => raw[k] === undefined || raw[k] === was[k])) for (const k of CAM_KEYS) delete raw[k];
      raw.camV = 1;
    }
    // (profiles from before arenas and times: the old Day / Night switch)
    if (raw.arena && !raw.time) raw.time = raw.arena === 'night' ? 'night' : 'day';
    delete raw.arena;
    // (the old two-layout switch: everyone starts on the genre's PC defaults)
    delete raw.keys;
    const p = { ...def, ...raw };
    p.binds = { ...defaultKeys(), ...(raw.binds ?? {}) };
    // (on a Chromebook, a profile still on the PC layout's mouse jump moves to the keyboard layout
    // once; a layout changed after that stays)
    if (chromebook() && !raw.cbKeys) {
      if (!raw.binds || p.binds.jump[0] === 'Mouse2') p.binds = defaultKeys();
      p.cbKeys = 1;
    }
    p.padBinds = { ...DEFAULT_PAD, ...(raw.padBinds ?? {}) };
    // (L1 / R1 air roll were our own extra defaults: back to the genre's, unbound, unless changed)
    if (p.padBinds.rollLeft === OLD_PAD_ROLL[0] && p.padBinds.rollRight === OLD_PAD_ROLL[1]) {
      p.padBinds.rollLeft = -1;
      p.padBinds.rollRight = -1;
    }
    // (aerial assist used to be on out of the box; the real game has none, so the old default goes
    // off once, a choice made since then stays)
    // (then: a light assist was the default for a while; now that the physics is the real game's to the
    // last bit it's off again, once: a choice made since then stays)
    if ((raw.assistV ?? 0) < 3) {
      p.assist = 0;
      p.assistV = 3;
    }
    if (p.assist !== 0 && p.assist !== 0.6) p.assist = 0.6;
    p.map = asMap(p.map);
    p.time = asTimePick(p.time);
    // (the sky moving through the match is the new default: everyone starts on it once, a choice made since then
    // stays; a weather picked by hand does too)
    if ((raw.wxV ?? 0) < 3) {
      p.time = 'dynamic';
      if ((raw.wxV ?? 0) < 2 || raw.weather === 'random') p.weather = 'dynamic';
      p.wxV = 3;
    }
    p.weather = asPick(p.weather);
    p.gTeam = p.gTeam === 1 ? 1 : 0;
    p.builds = asBuilds(p, raw);
    return p;
  } catch {
    return { ...def, gTeam: 0, builds: [buildOf(def), buildOf(def)] };
  }
}
export function saveProfile(p: Profile): void {
  try {
    const v = JSON.stringify(p);
    localStorage.setItem('boostball.profile', v);
    mirror('boostball.profile', v);
  } catch {
    /* private mode */
  }
}

export class UI {
  readonly root: HTMLElement;
  // (the HUD asks for the same few elements every frame: looked up once, again only if one's been replaced)
  private $found = new Map<string, HTMLElement>();
  private $ = <T extends HTMLElement = HTMLElement>(s: string): T => {
    let e = this.$found.get(s);
    if (!e || !e.isConnected) {
      e = this.root.querySelector<HTMLElement>(s) ?? undefined;
      if (e) this.$found.set(s, e);
    }
    return e as T;
  };
  onPlay: (size: number, skill: number, minutes: number, mode: GameMode) => void = () => {};
  onFreeplay: () => void = () => {};
  onHost: () => void = () => {};
  onJoin: (code: string) => void = () => {};
  onLobbyTeam: (team: 0 | 1) => void = () => {};
  onLobbyStart: () => void = () => {};
  /** the showroom's boost button held (true) or let go */
  onShowBoost: (on: boolean) => void = () => {};
  onLobbyLeave: () => void = () => {};
  /** the lobby's Garage button */
  onLobbyGarage: () => void = () => {};
  onLobbyOpt: (o: Partial<Pick<LobbyState, 'size' | 'minutes' | 'mode' | 'bots' | 'botSkill' | 'map' | 'time' | 'weather' | 'mut' | 'pub'>>) => void = () => {};
  onLobbyKick: (id: string) => void = () => {};
  onChat: (text: string) => void = () => {};
  onResume: () => void = () => {};
  onLeave: () => void = () => {};
  onAgain: () => void = () => {};
  onProfile: (p: Profile) => void = () => {};
  onClick: () => void = () => {};
  onScreen: (id: string) => void = () => {};
  /** the garage wants a preview on the car: its boost trail, its goal explosion (null: none) */
  onPreview: (what: 'trail' | 'boom' | null) => void = () => {};
  private afterName: (() => void) | null = null;
  /** the garage tab open (the trail tab keeps the car boosting) */
  gTab = 'car';
  /** start capturing a bind (the game hands the next key / button back through bindTo) */
  onCaptureStart: (act: Act, kind: 'key' | 'pad', slot: number) => void = () => {};
  onCaptureEnd: () => void = () => {};
  onBindsOpen: (open: boolean) => void = () => {};
  padPS = false;
  private cap: { act: Act; kind: 'key' | 'pad'; slot: number } | null = null;
  profile: Profile;
  private feedEl: HTMLElement;
  /** the match set up last (kept between visits): what the main page's Play starts */
  private playSize = 2;
  private playSkill = 0.55;
  private playMin = 5;
  /** the game mode picked last (offline play and new lobbies start on it) */
  lastMode: GameMode = 'soccar';
  private toastT = 0;
  /** the points pop-ups in a run: their total, and when the run ends */
  private awardSum = 0;
  private awardEnd = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.profile = loadProfile();
    root.innerHTML = this.html();
    this.feedEl = this.$('.feed');
    this.wire();
    this.drawBoost(33);
    this.topbar();
    this.career();
    // every slider's track filled up to its thumb
    const fill = (i: HTMLInputElement) => i.style.setProperty('--p', `${((Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min) || 1)) * 100}%`);
    this.root.querySelectorAll<HTMLInputElement>('.slider input[type=range]').forEach((i) => {
      fill(i);
      i.addEventListener('input', () => fill(i));
    });
  }

  private html(): string {
    const p = this.profile;
    return `
<div class="menu" id="m-menu" data-s="s-main">
  <header class="nav">
    <button class="logo" data-go="s-main" aria-label="Boostball, main page"><i class="lg"></i><b>Boost</b><em>ball</em></button>
    <nav class="tabsnav" id="navtabs"><button data-go="s-main" class="on">Play</button><button data-go="s-garage">Garage</button><button data-go="s-stats">Career</button><button id="b-binds">Controls</button></nav>
    <div class="topbar">
      <div class="chip live" id="tb-live" hidden><i class="dot"></i><b id="tb-live-n"></b></div>
      <button class="career" id="b-career" data-go="s-stats"><span id="cr-badge"></span><span class="cr-txt"><b id="cr-rank">Unranked</b><em id="cr-line">Finish a match to get rated</em></span><span class="cr-num"><b id="cr-num">700</b></span></button>
      <div class="chip me"><i class="av" id="tb-av"></i><b id="tb-name"></b></div>
    </div>
  </header>
  <div class="side">
    <div class="screen" id="s-main">
      <div class="next">
        <h1 id="hm-title"></h1>
        <p id="tb-look"></p>
        <div class="nx-row"><button class="cta" id="b-quick">${ICON.go}<span>Play</span></button><button class="ghost" data-go="s-play" id="b-change">Change match</button></div>
      </div>
      <div class="tiles">
        <button class="tile" id="b-friends"><i class="ic">${ICON.friends}</i><span><b>Play with friends</b><em>Make a lobby, send the code</em></span></button>
        <div class="tile joinrow" id="join-main"><i class="ic">${ICON.key}</i><input type="text" class="jcode" id="i-code-main" maxlength="200" placeholder="Code" aria-label="Friend's lobby code" autocomplete="off" spellcheck="false" /><button class="jbtn" id="b-join-main">Join</button></div>
        <button class="tile" id="b-free"><i class="ic">${ICON.free}</i><span><b>Free play</b><em>Just you and the ball</em></span></button>
      </div>
      <button class="mbtn back" id="b-games"><i class="ic">${ICON.back}</i><span>All games</span></button>
    </div>
    <div class="screen" id="s-stats" hidden>
      <div id="stats-body"></div>
      <button class="mbtn back" data-go="s-main"><i class="ic">${ICON.back}</i><span>Back</span></button>
    </div>
    <div class="screen" id="s-play" hidden>
      <div class="playgrid">
        <div class="pcol parena">
          <h2 class="sh">Choose an arena</h2>
          <div class="arenas" id="seg-map">${arenaCards(p.map)}</div>
        </div>
        <div class="pcol pset">
          <h2 class="sh">Match</h2>
          <div class="modes" id="seg-mode">
            <button class="mode on" data-mode="soccar"><i class="mi">${ICON.ball}</i><span><b>Soccar</b><em>The classic. Hit it in.</em></span></button>
            <button class="mode hs" data-mode="heat"><i class="mi">${ICON.heat}</i><span><b>Heatseeker</b><em>Every touch hunts a goal.</em></span></button>
          </div>
          <div class="prow"><span>Team size</span><div class="seg" id="seg-size"><button data-v="1">1v1</button><button data-v="2" class="on">2v2</button><button data-v="3">3v3</button></div></div>
          <div class="prow"><span>Bot skill</span><div class="seg" id="seg-skill"><button data-v="0.3">Rookie</button><button data-v="0.55" class="on">Pro</button><button data-v="0.85">All-Star</button></div></div>
          <div class="prow"><span>Length</span><div class="seg" id="seg-min"><button data-v="3">3 min</button><button data-v="5" class="on">5 min</button><button data-v="10">10 min</button></div></div>
          <h3 class="sh3">Time of day</h3>
          <div class="pills ${MAPS[asMap(p.map)].hours ? 'set' : ''}" data-set="${MAPS[asMap(p.map)].hours ?? ''}" id="seg-time">${timePills(p.time)}</div>
          <h3 class="sh3">Weather</h3>
          <div class="pills ${MAPS[asMap(p.map)].still ? 'set' : ''} ${MAPS[asMap(p.map)].warm ? 'warm' : ''}" data-set="${MAPS[asMap(p.map)].still ?? ''}" id="seg-weather">${weatherPills(p.weather)}</div>
          <details class="more" id="p-more"><summary>Mutators<em id="mut-sum"></em></summary><div class="muts" id="seg-mut">${mutRows(p.mut)}</div></details>
        </div>
      </div>
      <div class="pfoot"><button class="mbtn back" data-go="s-main"><i class="ic">${ICON.back}</i><span>Back</span></button><p id="pf-sum"></p><button class="cta" id="b-go">${ICON.go}<span>Kick off</span></button></div>
    </div>
    <div class="screen" id="s-online" hidden>
      <h2 class="sh">Play with friends</h2>
      <div class="hint">Up to 8 cars. Bots can fill the empty seats.</div>
      <div class="field"><label>Your friend's code</label><input type="text" class="code-in" id="i-code" maxlength="200" placeholder="ABCD" autocomplete="off" spellcheck="false" /></div>
      <button class="cta wide" id="b-join"><span>Join lobby</span></button>
      <div class="msg" id="online-msg"></div>
      <div class="or"><span>or</span></div>
      <button class="mbtn" id="b-host"><i class="ic">${ICON.friends}</i><span>Create a lobby<em>Get a code to send your friends</em></span></button>
      <div class="mhead openhead">Open lobbies <small id="ol-sub"></small></div>
      <div class="openlist" id="open-list"><div class="ol-empty">Looking for open lobbies…</div></div>
      <button class="mbtn back" data-go="s-main"><i class="ic">${ICON.back}</i><span>Back</span></button>
    </div>
    <div class="screen ${p.gTeam === 1 ? 'orange' : ''}" id="s-garage" hidden>
      <div class="field gname"><label>Driver name</label><input type="text" class="i-name" id="i-name" maxlength="16" value="${esc(p.name)}" spellcheck="false" /></div>
      <div class="bteam" id="g-team"><span class="bt-sw"><button data-t="0" class="b ${p.gTeam !== 1 ? 'on' : ''}">Blue car</button><button data-t="1" class="o ${p.gTeam === 1 ? 'on' : ''}">Orange car</button></span><button class="bt-cp" id="g-copy">Copy to ${p.gTeam === 1 ? 'blue' : 'orange'}</button></div>
      <div class="tabs" id="g-tabs"><button data-tab="car" class="on">Car</button><button data-tab="paint">Paint</button><button data-tab="extras">Wheels &amp; extras</button><button data-tab="trail">Boost</button><button data-tab="boom">Goal explosion</button></div>
      <div class="pane" data-pane="car">
        <div class="items" id="seg-body">${BODIES.map((b, k) => `<button data-v="${k}" class="item ${p.body === k ? 'on' : ''}"><span class="sw car">${carArt(k)}</span><b>${b.name}</b><small>${b.blurb}</small></button>`).join('')}</div>
      </div>
      <div class="pane" data-pane="paint" hidden>
        <div class="field"><label>Main paint <small>the whole body</small></label><div class="swatches" id="sw-main"><button data-c="-1" class="teamsw ${p.main < 0 ? 'on' : ''}" title="Your team's colour">Team</button>${MAINS.map((c) => `<button data-c="${c}" style="background:${hex(c)}" class="${c === p.main ? 'on' : ''}" title="${hex(c)}"></button>`).join('')}<label class="pick ${p.main >= 0 && !MAINS.includes(p.main) ? 'on' : ''}" title="Any colour"><input type="color" id="c-main" value="${hex(p.main >= 0 ? p.main : 0x1458ff)}" /></label></div></div>
        <div class="field"><label>Accent paint <small>decal, wing, trim</small></label><div class="swatches" id="sw">${PAINTS.map((c) => `<button data-c="${c}" style="background:${hex(c)}" class="${c === p.accent ? 'on' : ''}" title="${hex(c)}"></button>`).join('')}<label class="pick ${!PAINTS.includes(p.accent) ? 'on' : ''}" title="Any colour"><input type="color" id="c-acc" value="${hex(p.accent)}" /></label></div></div>
        <div class="field"><label>Decal</label><div class="seg wrap three" id="seg-decal">${DECALS.map((d, k) => `<button data-v="${k}" class="${p.decal === k ? 'on' : ''}">${d}</button>`).join('')}</div></div>
        <div class="field"><label>Finish</label><div class="seg" id="seg-finish">${FINISHES.map((d, k) => `<button data-v="${k}" class="${p.finish === k ? 'on' : ''}">${d}</button>`).join('')}</div></div>
        <div class="hint">Blue car and Orange car are two separate builds: you drive whichever matches your team. In a match the main paint stays in your team's colours and an accent, rim or underglow in the other team's colour switches to yours, so everyone can always tell whose car it is.</div>
      </div>
      <div class="pane" data-pane="extras" hidden>
        <div class="field"><label>Rims</label><div class="swatches named" id="sw-rim">${RIMS.map((r, k) => `<button data-v="${k}" style="background:${r.c === 'accent' ? `conic-gradient(${hex(p.accent)} 0 50%, #b4bac4 0)` : hex(r.c)}" class="${p.rim === k ? 'on' : ''}" title="${r.name}"></button>`).join('')}</div></div>
        <div class="field"><label>Window tint</label><div class="swatches" id="sw-tint">${TINTS.map((t, k) => `<button data-v="${k}" style="background:linear-gradient(160deg, ${hex(t.c)} 40%, #8aa0c0 140%)" class="${p.tint === k ? 'on' : ''}" title="${t.name}"></button>`).join('')}</div></div>
        <div class="field"><label>Underglow</label><div class="swatches" id="sw-glow">${GLOWS.map((g, k) => `<button data-v="${k}" style="background:${g.c === null ? 'radial-gradient(circle,#2a3350 0 30%,#0c0f18 70%)' : g.c === 'team' ? 'linear-gradient(90deg,#2f7bff 50%,#ff6a10 50%)' : g.c === 'accent' ? hex(p.accent) : hex(g.c)}" class="${p.glow === k ? 'on' : ''}" title="${g.name}"></button>`).join('')}</div></div>
        <div class="field"><label>Antenna topper</label><div class="seg wrap" id="seg-topper">${TOPPERS.map((t, k) => `<button data-v="${k}" class="${p.topper === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      </div>
      <div class="pane" data-pane="trail" hidden>
        <div class="hint shared">Your blue car and your orange car both use this boost.</div>
        <div class="items" id="seg-trail">${TRAILS.map((t, k) => `<button data-v="${k}" class="item ${p.trail === k ? 'on' : ''}"><span class="sw" style="background:${attr(TRAIL_ART[k])}"></span><b>${t}</b><small>${TRAIL_BLURB[k]}</small></button>`).join('')}</div>
      </div>
      <div class="pane" data-pane="boom" hidden>
        <div class="hint shared">Your blue car and your orange car both set off this goal explosion.</div>
        <div class="items" id="seg-boom">${BOOMS.map((t, k) => `<button data-v="${k}" class="item ${p.boom === k ? 'on' : ''}"><span class="sw" style="background:${attr(BOOM_ART[k])}"></span><b>${t}</b><small>${BOOM_BLURB[k]}</small></button>`).join('')}</div>

      </div>
      <button class="mbtn back" data-go="s-main"><i class="ic">${ICON.back}</i><span>Back</span></button>
    </div>
    <div class="screen" id="s-name" hidden>
      <div class="mhead">Before you play online</div>
      <div class="namecard">
        <b>Name your car</b>
        <small>Your friends see it over your car and on the scoreboard.</small>
        <div class="namerow"><input type="text" class="i-name" id="i-name2" maxlength="16" placeholder="Your car's name" spellcheck="false" autocomplete="off" /><button class="dice" id="b-name-rnd" title="Random name">Random</button></div>
        <div class="msg" id="name-msg"></div>
      </div>
      <button class="mbtn primary" id="b-name-ok"><i class="ic">${ICON.go}</i><span>Continue<em>On to the online lobby</em></span></button>
      <button class="mbtn" data-go="s-garage"><i class="ic">${ICON.garage}</i><span>Equip it first<em>Car · paint · boost · explosion</em></span></button>
      <button class="mbtn back" data-go="s-main"><i class="ic">${ICON.back}</i><span>Back</span></button>
    </div>
  </div>
  <div class="carcard" id="carcard">
    <div class="cc-head"><b id="cc-body"></b></div>
    <div class="cc-rows">
      <div><i class="cc-sw" id="cc-paint"></i><span><small>Paint</small><b id="cc-finish"></b></span></div>
      <div><i class="cc-sw" id="cc-trail"></i><span><small>Boost</small><b id="cc-trail-n"></b></span></div>
      <div><i class="cc-sw" id="cc-boom"></i><span><small>Goal explosion</small><b id="cc-boom-n"></b></span></div>
    </div>
    <button class="cc-go" data-go="s-garage">Customize</button>
  </div>
  <div class="showbar" id="showbar" hidden>
    <button class="sb-btn" id="sb-boost"><i class="sb-ic jet"></i><span>Hold to boost</span></button>
    <button class="sb-btn" id="sb-boom"><i class="sb-ic boom"></i><span>Goal explosion</span></button>
  </div>
</div>

<div class="lobby" id="m-lobby" hidden>
  <div class="box screen">
    <div class="top">
      <div><div class="mhead">Online lobby</div><div class="title" id="l-title">Private match</div></div>
      <div class="code"><small>ROOM CODE</small><b id="l-code">----</b><br /><button id="l-pub" class="pubtog" title="Public: anyone can see this lobby under Open lobbies and join it. Private: only people with the code."><i></i><span>Private</span></button><button id="l-copy">Copy invite link</button></div>
    </div>
    <div class="lme">
      <div class="lme-name"><label for="l-name">Your name</label><input type="text" class="i-name" id="l-name" maxlength="16" spellcheck="false" autocomplete="off" /></div>
      <button class="lme-car" id="l-garage"><span class="lg-art"><i class="cc-sw" id="l-paint"></i><i class="cc-sw" id="l-trail"></i><i class="cc-sw" id="l-boom"></i></span><span class="lg-txt"><small>Your car · <b id="l-car"></b></small><strong>Customize it while you wait</strong><em>Paint, wheels, boost, goal explosion</em></span><span class="lg-go">Open garage</span></button>
    </div>
    <div class="teams">
      <div class="team b"><h3>Blue <button data-team="0">Join blue</button></h3><div id="l-blue"></div></div>
      <div class="team o"><h3>Orange <button data-team="1">Join orange</button></h3><div id="l-orange"></div></div>
    </div>
    <div class="opts" id="l-host-opts">
      <div class="opt"><label>Bots</label><div class="seg small" id="l-fill" title="Even teams: bots only make up a short side (4 players in a 2v2 = no bots, 2 v 1 = one bot). Fill seats: every empty seat up to the team size."><button data-v="even">Even teams</button><button data-v="full">Fill seats</button><button data-v="none">No bots</button></div></div>
      <div class="opt" id="l-size-opt"><label>Team size</label><div class="seg small" id="l-size"><button data-v="1">1v1</button><button data-v="2">2v2</button><button data-v="3">3v3</button><button data-v="4">4v4</button></div></div>
      <div class="opt"><label>Mode</label><div class="seg small" id="l-mode"><button data-v="soccar">Soccar</button><button data-v="heat">Heatseeker</button></div></div>
      <div class="opt"><label>Length</label><div class="seg small" id="l-min"><button data-v="3">3 min</button><button data-v="5">5 min</button><button data-v="10">10 min</button></div></div>
      <div class="opt full"><label>Arena</label><div class="arenas small" id="l-map">${arenaCards()}</div></div>
      <div class="opt full"><label>Time of day</label><div class="pills small" id="l-time">${timePills()}</div></div>
      <div class="opt full"><label>Weather</label><div class="pills small" id="l-weather">${weatherPills()}</div></div>
      <div class="opt full"><label>Mutators</label><div class="muts" id="l-mut">${mutRows()}</div></div>
    </div>
    <div class="chat"><div class="log" id="l-log"></div><input type="text" id="l-chat" maxlength="120" placeholder="Say something… (Enter)" /></div>
    <div class="row">
      <button class="mbtn primary" id="l-start"><span>Start match</span></button>
      <div class="hint" id="l-wait"></div>
      <button class="mbtn back" id="l-leave" style="margin-left:auto"><span>Leave lobby</span></button>
    </div>
  </div>
</div>

<div class="hud" id="hud" hidden>
  <div class="sb"><div class="s b"><span id="h-sb">0</span></div><div class="clock" id="h-clk"><span>5:00</span><em></em><i></i></div><div class="s o"><span id="h-so">0</span></div></div>
  <div class="heatbar" id="h-heat"><i class="hb-ar l"><b></b><b></b><b></b></i><span class="hb-c"><span class="hb-t"><svg viewBox="0 0 24 24"><path d="M12 2.5c.6 3.2 3.4 4.8 4.6 7.6 1.6 3.6-.4 8.4-4.6 9.4-4.4 1-8-2.4-7.6-6.6.2-2.4 1.6-3.8 2.6-5 .2 1.8 1 2.8 2 3.2C8.6 8.6 10.4 5.4 12 2.5z"/></svg>Heatseeker</span><span class="hb-sp" id="h-heat-sp">Ready</span><span class="hb-pips">${'<i></i>'.repeat(8)}</span></span><i class="hb-ar r"><b></b><b></b><b></b></i></div>
  <div class="keeper" id="h-keeper"></div>
  <div class="fps" id="h-fps" ${p.fps ? '' : 'hidden'}><b>–</b> fps<span></span></div>
  <div class="feed"></div>
  <div class="boost"><svg viewBox="0 0 200 200" id="h-bsvg"></svg><div class="num" id="h-bn">33</div><div class="lbl">BOOST</div></div>
  <div class="count" id="h-count"></div>
  <div class="intro" id="h-intro"></div>
  <div class="winners" id="h-win"></div>
  <div class="banner" id="h-banner"><div class="big" id="h-bbig"></div><div class="sub" id="h-bsub"></div></div>
  <div class="camtag" id="h-cam">BALL CAM</div>
  <div class="net" id="h-net"></div>
  <div class="replay" id="h-replay">REPLAY<small id="h-skip"></small></div>
  <div class="tip" id="h-tip"></div>
  <div class="keys" id="h-keys"></div>
  <div class="lockhint" id="h-lock"><b>Click</b> to lock the mouse in the game</div>
  <div class="toast" id="h-toast"></div>
  <div class="awards" id="h-awards"></div>
</div>

<div class="overlay" id="o-board" hidden><div class="board" id="board"></div></div>
<div class="overlay" id="o-pause" hidden>
  <div class="pause screen">
    <div class="p-side">
      <h2>Paused</h2>
      <button class="mbtn primary" id="p-resume"><span>Resume<em>Back into the match</em></span></button>
      <button class="mbtn" id="p-binds"><span>Controls<em>Keys · controller</em></span></button>
      <button class="mbtn" id="p-leave"><span>Leave match<em>Back to the menu</em></span></button>
    </div>
    <div class="p-sets">
      <div class="p-sec"><div class="mhead">Camera</div>
        <div class="p-row"><span>Preset</span><div class="seg small" id="p-cam">${([['default', 'Default'], ['wide', 'Wide'], ['custom', 'Custom']] as const).map(([v, n]) => `<button data-v="${v}" class="${camPreset(p) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        <div class="slider"><span>Field of view</span><input type="range" id="p-fov" min="60" max="110" step="1" value="${p.fov}" /><b id="p-fov-v">${p.fov}</b></div>
        <div class="slider"><span>Distance</span><input type="range" id="p-dist" min="100" max="400" step="10" value="${p.dist}" /><b id="p-dist-v">${p.dist}</b></div>
        <div class="slider"><span>Height</span><input type="range" id="p-height" min="40" max="200" step="10" value="${p.height}" /><b id="p-height-v">${p.height}</b></div>
        <div class="slider"><span>Angle</span><input type="range" id="p-angle" min="-15" max="0" step="1" value="${p.angle}" /><b id="p-angle-v">${p.angle}</b></div>
        <div class="slider"><span>Stiffness</span><input type="range" id="p-stiff" min="0" max="1" step="0.05" value="${p.stiff}" /><b id="p-stiff-v">${p.stiff.toFixed(2)}</b></div>
        <div class="slider"><span>Swivel speed</span><input type="range" id="p-swivel" min="1" max="10" step="0.1" value="${p.swivel}" /><b id="p-swivel-v">${p.swivel.toFixed(1)}</b></div>
        <div class="slider"><span>Transition speed</span><input type="range" id="p-trans" min="1" max="2" step="0.1" value="${p.trans}" /><b id="p-trans-v">${p.trans.toFixed(1)}</b></div>
      </div>
      <div class="p-sec" id="p-keeper-sec" style="display:none"><div class="mhead">Keeper</div><div class="seg" id="p-keeper"></div><div class="p-note" id="p-keeper-note"></div></div>
      <div class="p-sec"><div class="mhead">Sound</div>
        <div class="slider"><span>Volume</span><input type="range" id="p-vol" min="0" max="1" step="0.05" value="${p.volume}" /><b id="p-vol-v">${Math.round(p.volume * 100)}</b></div>
        <div class="slider"><span>Music</span><input type="range" id="p-music" min="0" max="1" step="0.05" value="${p.music}" /><b id="p-music-v">${Math.round(p.music * 100)}</b></div>
      </div>
      <div class="p-sec"><div class="mhead">Gameplay</div>
        <div class="p-row"><span>Aerial assist</span><div class="seg small" id="p-assist"><button data-v="0" class="${p.assist === 0 ? 'on' : ''}">Off</button><button data-v="0.6" class="${p.assist === 0.6 ? 'on' : ''}">On</button></div></div>
        <div class="p-row"><span>Frame rate</span><div class="seg small" id="p-fps"><button data-v="0" class="${!p.fps ? 'on' : ''}">Hidden</button><button data-v="1" class="${p.fps ? 'on' : ''}">Show</button></div></div>
        <div class="p-row"><span>Ball marker</span><div class="seg small" id="p-land"><button data-v="0" class="${p.landing === false ? 'on' : ''}">Off</button><button data-v="1" class="${p.landing !== false ? 'on' : ''}">On</button></div></div>
        <div class="p-row"><span>Camera shake</span><div class="seg small" id="p-shake"><button data-v="0" class="${p.shake ? '' : 'on'}">Off</button><button data-v="1" class="${p.shake ? 'on' : ''}">On</button></div></div>
      </div>
    </div>
  </div>
</div>
<div class="overlay" id="o-binds" hidden>
  <div class="binds screen">
    <div class="bhead"><h2>Controls</h2><div class="padinfo" id="b-pad">No controller connected</div></div>
    <div class="presets" id="b-presets">${PRESETS.map((x) => `<button class="preset" data-preset="${x.id}"><b>${x.name}</b><small>${x.info}</small></button>`).join('')}</div>
    <div class="btable" id="b-table"></div>
    <div class="bsets">
      <div class="slider"><span>Controller deadzone</span><input type="range" id="b-dz" min="0.02" max="0.3" step="0.01" value="${p.deadzone}" /><b id="b-dz-v">${p.deadzone.toFixed(2)}</b></div>
      <div class="slider"><span>Steering sensitivity</span><input type="range" id="b-ss" min="0.5" max="2" step="0.05" value="${p.steerSens}" /><b id="b-ss-v">${p.steerSens.toFixed(2)}</b></div>
      <div class="slider"><span>Aerial sensitivity</span><input type="range" id="b-as" min="0.5" max="2" step="0.05" value="${p.airSens}" /><b id="b-as-v">${p.airSens.toFixed(2)}</b></div>
      <div class="seg" id="b-rumble"><button data-v="1" class="${p.rumble ? 'on' : ''}">Vibration on</button><button data-v="0" class="${p.rumble ? '' : 'on'}">Vibration off</button></div>
    </div>
    <div class="row"><button class="mbtn small" id="b-reset"><span>Reset to defaults</span></button><button class="mbtn primary small" id="b-done" data-pad-back><span>Done</span></button></div>
    <div class="capture" id="b-cap" hidden><div><b id="b-cap-t">Press a key</b><small>Esc cancels · Delete clears</small><button class="mbtn small" id="b-cap-x" data-cap-ui><span>Cancel</span></button></div></div>
  </div>
</div>
<div class="overlay" id="o-setup" hidden>
  <div class="setup screen">
    <div class="su-head"><small>Chromebook mode · first time here</small><h2>Set up your controls</h2><p>Pick the layout that suits you. You can change any key later in Controls.</p></div>
    <div class="su-opts" id="su-opts">${PRESETS.map((x) => setupCard(x.id, x.name, x.keys)).join('')}</div>
    <div class="row"><button class="mbtn small" id="su-own"><span>Set my own keys</span></button><button class="mbtn primary small" id="su-go"><span>Use this layout</span></button></div>
  </div>
</div>
<div class="overlay" id="o-end" hidden><div class="end screen" id="end"></div></div>
`;
  }

  private wire(): void {
    const r = this.root;
    r.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('button');
      if (t) this.onClick();
      const go = t?.getAttribute('data-go');
      if (go) this.screen(go);
    });
    const seg = (id: string, f: (v: string) => void) => {
      const el = this.$(id);
      el.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        f(b.getAttribute('data-v')!);
      });
    };
    const keep = () => {
      try {
        localStorage.setItem('boostball.match', JSON.stringify([this.playSize, this.playSkill, this.playMin, this.lastMode]));
      } catch {
        /* private mode */
      }
      this.topbar();
    };
    seg('#seg-size', (v) => ((this.playSize = Number(v)), keep()));
    seg('#seg-skill', (v) => ((this.playSkill = Number(v)), keep()));
    seg('#seg-min', (v) => ((this.playMin = Number(v)), keep()));
    const pickMode = (v: string) => {
      this.lastMode = v === 'heat' ? 'heat' : 'soccar';
      this.$('#s-play').classList.toggle('heat', this.lastMode === 'heat');
      this.$('#seg-mode').querySelectorAll<HTMLElement>('[data-mode]').forEach((x) => x.classList.toggle('on', x.dataset.mode === this.lastMode));
    };
    try {
      const [n, k, m, mode] = JSON.parse(localStorage.getItem('boostball.match') ?? '[]') as unknown[];
      if ([1, 2, 3].includes(n as number)) this.playSize = n as number;
      if ([0.3, 0.55, 0.85].includes(k as number)) this.playSkill = k as number;
      if ([3, 5, 10].includes(m as number)) this.playMin = m as number;
      if (mode === 'heat') pickMode('heat');
      for (const [id, v] of [['#seg-size', this.playSize], ['#seg-skill', this.playSkill], ['#seg-min', this.playMin]] as const)
        this.$(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', Number(x.getAttribute('data-v')) === v));
    } catch {
      /* nothing kept: the usual match */
    }
    this.$('#seg-mode').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]');
      if (!b) return;
      pickMode(b.dataset.mode!);
      keep();
    });
    seg('#seg-map', (v) => {
      this.profile.map = asMap(v);
      this.fixed('#seg-time', '#seg-weather', this.profile.map);
      this.save();
    });
    // the mutators: one choice per row (the Play screen's are kept; the lobby's go to the host)
    const muts = (id: string, f: (m: Mutators) => void) => {
      const el = this.$(id);
      el.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-v]');
        const row = b?.closest<HTMLElement>('[data-k]');
        if (!b || !row) return;
        row.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        const m: Record<string, string> = {};
        el.querySelectorAll<HTMLElement>('[data-k]').forEach((r) => (m[r.dataset.k!] = r.querySelector<HTMLElement>('button.on')?.dataset.v ?? 'normal'));
        f(asMut(m));
      });
    };
    muts('#seg-mut', (m) => {
      this.profile.mut = m;
      this.save();
    });
    muts('#l-mut', (m) => this.onLobbyOpt({ mut: m }));
    seg('#seg-time', (v) => {
      this.profile.time = asTimePick(v);
      this.save();
    });
    seg('#seg-weather', (v) => {
      this.profile.weather = asPick(v);
      this.save();
    });
    seg('#seg-decal', (v) => {
      this.profile.decal = Number(v);
      this.save();
    });
    seg('#seg-finish', (v) => {
      this.profile.finish = Number(v);
      this.save();
    });
    seg('#seg-topper', (v) => {
      this.profile.topper = Number(v);
      this.save();
    });
    // swatch rows: one picked, its value into the profile
    const swatch = (id: string, f: (b: HTMLElement) => void) =>
      this.$(id).addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        this.$(id)
          .querySelectorAll('button, .pick')
          .forEach((x) => x.classList.toggle('on', x === b));
        f(b);
        this.save();
      });
    swatch('#sw-main', (b) => (this.profile.main = Number(b.getAttribute('data-c'))));
    swatch('#sw-rim', (b) => (this.profile.rim = Number(b.getAttribute('data-v'))));
    swatch('#sw-tint', (b) => (this.profile.tint = Number(b.getAttribute('data-v'))));
    swatch('#sw-glow', (b) => (this.profile.glow = Number(b.getAttribute('data-v'))));
    // the colour pickers: any colour at all (the car follows as the picker moves)
    const picker = (id: string, row: string, f: (c: number) => void) => {
      const i = this.$<HTMLInputElement>(id);
      const go = () => {
        this.$(row)
          .querySelectorAll('button, .pick')
          .forEach((x) => x.classList.toggle('on', x === i.parentElement));
        f(parseInt(i.value.slice(1), 16));
        this.save();
      };
      i.addEventListener('input', go);
      i.addEventListener('change', go);
    };
    picker('#c-main', '#sw-main', (c) => (this.profile.main = c));
    picker('#c-acc', '#sw', (c) => {
      this.profile.accent = c;
      this.accentSwatches();
    });
    // the showroom's buttons: fire your boost (held) and set off your goal explosion
    const sbBoost = this.$('#sb-boost');
    const hold = (on: boolean) => {
      sbBoost.classList.toggle('on', on);
      this.onShowBoost(on);
    };
    sbBoost.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hold(true);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) sbBoost.addEventListener(ev, () => hold(false));
    this.$('#sb-boom').addEventListener('click', () => this.onPreview('boom'));
    for (const id of ['#b-go', '#b-quick']) this.$(id).addEventListener('click', () => this.onPlay(this.playSize, this.playSkill, this.playMin, this.lastMode));
    this.$('#b-free').addEventListener('click', () => this.onFreeplay());
    this.$('#b-games').addEventListener('click', () => (location.href = './play.html?pick'));
    this.$('#b-host').addEventListener('click', () => this.onHost());
    // the code boxes (Play with friends, and the main menu's): letters only, and a pasted invite link
    // gives up its code
    const codeBox = (i: HTMLInputElement) =>
      i.addEventListener('input', () => {
        const link = /[?&]join=([A-Za-z0-9]{4})/.exec(i.value);
        i.value = (link ? link[1] : i.value).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
        i.classList.remove('bad');
        if (i.id === 'i-code') this.onlineMsg('');
      });
    const code = this.$<HTMLInputElement>('#i-code');
    codeBox(code);
    const joinOnline = () => {
      if (code.value.length !== 4) {
        this.onlineMsg('Codes are 4 letters, like ABCD.');
        code.classList.add('bad');
        code.focus();
        return;
      }
      this.onJoin(code.value);
    };
    code.addEventListener('keydown', (e) => e.key === 'Enter' && joinOnline());
    this.$('#b-join').addEventListener('click', joinOnline);
    const codeM = this.$<HTMLInputElement>('#i-code-main');
    codeBox(codeM);
    const joinMain = () => {
      const c = codeM.value;
      if (c.length !== 4) {
        codeM.classList.add('bad');
        codeM.focus();
        this.toast(c ? 'Codes are 4 letters, like ABCD' : "Type your friend's code first");
        return;
      }
      // (online play needs a name on the car first; then straight into their lobby)
      this.needName(() => {
        this.screen('s-online');
        this.setJoinCode(c);
        this.onJoin(c);
      });
    };
    codeM.addEventListener('keydown', (e) => e.key === 'Enter' && joinMain());
    this.$('#b-join-main').addEventListener('click', joinMain);
    const name = this.$<HTMLInputElement>('#i-name');
    name.addEventListener('input', () => {
      this.profile.name = name.value.trim().slice(0, 16) || 'Player';
      this.save();
    });
    // the garage's tabs, and what each one previews on the car
    this.$('#g-tabs').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      const tab = b.getAttribute('data-tab')!;
      this.garageTab(tab);
    });
    // the garage's Blue car / Orange car switch, and copying one onto the other
    this.$('#g-team').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-t]');
      if (b) this.setBuildTeam(Number(b.getAttribute('data-t')) === 1 ? 1 : 0);
    });
    this.$('#g-copy').addEventListener('click', () => {
      const p = this.profile;
      const t = p.gTeam ?? 0;
      p.builds ??= [buildOf(p), buildOf(p)];
      p.builds[1 - t] = buildOf(p);
      this.save();
      this.toast(`Copied to your ${t ? 'blue' : 'orange'} car`);
    });
    const equip = (id: string, key: 'body' | 'trail' | 'boom') =>
      seg(id, (v) => {
        this.profile[key] = Number(v);
        this.save();
        if (key === 'boom') this.onPreview('boom');
      });
    equip('#seg-body', 'body');
    equip('#seg-trail', 'trail');
    equip('#seg-boom', 'boom');
    // online play needs a name on the car first
    this.$('#b-friends').addEventListener('click', () => this.needName(() => this.screen('s-online')));
    const name2 = this.$<HTMLInputElement>('#i-name2');
    const nameOk = () => {
      const v = name2.value.trim();
      const bad = v.length < 2 ? 'At least 2 characters' : /^player$/i.test(v) ? 'Pick a name of your own' : '';
      this.$('#name-msg').textContent = bad;
      if (bad) return;
      this.profile.name = v.slice(0, 16);
      name.value = this.profile.name;
      this.save();
      const then = this.afterName;
      this.afterName = null;
      (then ?? (() => this.screen('s-online')))();
    };
    name2.addEventListener('keydown', (e) => e.key === 'Enter' && nameOk());
    // (no keyboard on a controller: roll one)
    this.$('#b-name-rnd').addEventListener('click', () => {
      const a = ['Turbo', 'Nitro', 'Rapid', 'Sonic', 'Blaze', 'Rocket', 'Comet', 'Thunder', 'Neon', 'Apex', 'Drift', 'Flash'];
      const b = ['Fox', 'Viper', 'Hawk', 'Shark', 'Wolf', 'Bolt', 'Racer', 'Storm', 'Falcon', 'Tiger', 'Jet', 'Ace'];
      const r = (l: string[]) => l[Math.floor(Math.random() * l.length)];
      name2.value = `${r(a)} ${r(b)}`;
      this.$('#name-msg').textContent = '';
    });
    name2.addEventListener('input', () => (this.$('#name-msg').textContent = ''));
    this.$('#b-name-ok').addEventListener('click', nameOk);
    this.$('#sw').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      this.$('#sw')
        .querySelectorAll('button')
        .forEach((x) => x.classList.toggle('on', x === b));
      this.$('#sw .pick')?.classList.remove('on');
      this.profile.accent = Number(b.getAttribute('data-c'));
      this.accentSwatches();
      this.save();
    });
    // lobby
    r.querySelectorAll('.team h3 button').forEach((b) => b.addEventListener('click', () => this.onLobbyTeam(Number(b.getAttribute('data-team')) as 0 | 1)));
    this.$('#l-start').addEventListener('click', () => this.onLobbyStart());
    this.$('#l-leave').addEventListener('click', () => this.onLobbyLeave());
    seg('#l-size', (v) => this.onLobbyOpt({ size: Number(v) as 1 | 2 | 3 | 4 }));
    seg('#l-min', (v) => this.onLobbyOpt({ minutes: Number(v) }));
    seg('#l-mode', (v) => {
      this.lastMode = v === 'heat' ? 'heat' : 'soccar';
      this.onLobbyOpt({ mode: this.lastMode });
    });
    seg('#l-fill', (v) => this.onLobbyOpt({ bots: (v === 'full' || v === 'none' ? v : 'even') as BotMode }));
    // your name, changed right in the lobby (Enter or leaving the box keeps it; an empty box puts it back)
    const ln = this.$('#l-name') as HTMLInputElement;
    const keepName = () => {
      const v = ln.value.replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!v) {
        ln.value = this.profile.name;
        return;
      }
      if (v === this.profile.name) return;
      this.profile.name = v;
      const gi = this.$('#i-name') as HTMLInputElement | null;
      if (gi) gi.value = v;
      this.save();
      this.toast(`You're ${v} now`);
    };
    ln.addEventListener('change', keepName);
    ln.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') ln.blur();
    });
    this.$('#l-garage').addEventListener('click', () => this.onLobbyGarage());
    seg('#l-map', (v) => this.onLobbyOpt({ map: asMap(v) }));
    seg('#l-time', (v) => this.onLobbyOpt({ time: asTimePick(v) }));
    seg('#l-weather', (v) => this.onLobbyOpt({ weather: asPick(v) }));
    this.$('#l-pub').addEventListener('click', () => {
      if (!this.lobbyHost) return;
      const pub = !this.$('#l-pub').classList.contains('on');
      this.onLobbyOpt({ pub });
      this.toast(pub ? 'Public: anyone can find this lobby under Open lobbies' : 'Private: only people with the code can join', 2600);
    });
    this.$('#open-list').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-code]');
      if (!b || b.classList.contains('full')) return;
      const c = b.dataset.code ?? '';
      this.setJoinCode(c);
      this.onJoin(c);
    });
    this.$('#l-copy').addEventListener('click', () => {
      const c = this.$('#l-code').textContent ?? '';
      const url = inviteLink({ join: c });
      void navigator.clipboard?.writeText(url).then(() => this.toast('Invite link copied'));
    });
    const chat = this.$<HTMLInputElement>('#l-chat');
    chat.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && chat.value.trim()) {
        this.onChat(chat.value.trim());
        chat.value = '';
      }
    });
    r.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest('[data-kick]');
      if (k) this.onLobbyKick(k.getAttribute('data-kick')!);
    });
    // pause
    const showCam = () => this.$('#p-cam').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-v') === camPreset(this.profile)));
    const slider = (id: string, key: 'fov' | 'dist' | 'height' | 'angle' | 'stiff' | 'swivel' | 'trans' | 'volume' | 'music', fmt = (v: number) => String(v)) => {
      const el = this.$<HTMLInputElement>(id);
      el.addEventListener('input', () => {
        this.profile[key] = Number(el.value);
        this.$(id + '-v').textContent = fmt(Number(el.value));
        showCam();
        this.save();
      });
    };
    slider('#p-fov', 'fov');
    slider('#p-dist', 'dist');
    slider('#p-height', 'height');
    slider('#p-angle', 'angle');
    slider('#p-stiff', 'stiff', (v) => v.toFixed(2));
    slider('#p-trans', 'trans', (v) => v.toFixed(1));
    slider('#p-swivel', 'swivel', (v) => v.toFixed(1));
    // a camera preset sets every slider at once
    this.$('#p-cam').addEventListener('click', (e) => {
      const v = (e.target as HTMLElement).closest('button')?.getAttribute('data-v');
      if (v !== 'default' && v !== 'wide') return;
      Object.assign(this.profile, CAM_PRESETS[v]);
      for (const k of CAM_KEYS) {
        this.$<HTMLInputElement>('#p-' + k).value = String(this.profile[k]);
        this.$('#p-' + k + '-v').textContent = k === 'stiff' ? this.profile[k].toFixed(2) : k === 'swivel' || k === 'trans' ? this.profile[k].toFixed(1) : String(this.profile[k]);
      }
      showCam();
      this.save();
    });
    slider('#p-vol', 'volume', (v) => String(Math.round(v * 100)));
    slider('#p-music', 'music', (v) => String(Math.round(v * 100)));
    seg('#p-assist', (v) => {
      this.profile.assist = Number(v);
      this.save();
    });
    seg('#p-fps', (v) => {
      this.profile.fps = v === '1';
      this.save();
      this.$('#h-fps').hidden = !this.profile.fps;
    });
    seg('#p-land', (v) => {
      this.profile.landing = v === '1';
      this.save();
    });
    seg('#p-shake', (v) => {
      this.profile.shake = v === '1';
      this.save();
    });
    this.$('#p-resume').addEventListener('click', () => this.onResume());
    for (const id of ['#h-keeper', '#p-keeper'])
      this.$(id).addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>('[data-car]');
        if (b) this.onKeeper(Number(b.dataset.car));
      });
    this.wireBinds(seg);
    this.$('#p-leave').addEventListener('click', () => this.onLeave());
  }

  /** an arena with one time of day, or no weather: the pickers say so and can't be pressed */
  private fixed(time: string, weather: string, map: MapId): void {
    for (const [id, say] of [[time, MAPS[map].hours], [weather, MAPS[map].still]] as const) {
      const el = this.$(id);
      el.classList.toggle('set', !!say);
      el.dataset.set = say ?? '';
    }
    this.$(weather).classList.toggle('warm', !!MAPS[map].warm);
  }

  /** the menu's top bar: who you are and where the next match is */
  private topbar(): void {
    const p = this.profile;
    const m = MAPS[asMap(p.map)];
    const t = asTimePick(p.time);
    const wx = asPick(p.weather);
    const timed = m.always ? '' : t === 'dynamic' ? 'Moving sun' : t === 'random' ? 'Random time' : TIMES[t].name;
    const sky = `${timed}${wx === 'clear' || m.still ? '' : `${timed ? ', ' : ''}${wx === 'random' ? 'random weather' : wx === 'dynamic' ? 'changing weather' : WEATHERS[weatherIn(m, wx)].name.toLowerCase()}`}`;
    const bots = { 0.3: 'Rookie', 0.55: 'Pro', 0.85: 'All-Star' }[this.playSkill] ?? 'Pro';
    const mut = mutText(asMut(p.mut));
    const game = `${this.playSize}v${this.playSize}${this.lastMode === 'heat' ? ' Heatseeker' : ''}`;
    this.$('#hm-title').textContent = `${game} at ${m.name}`;
    this.$('#tb-look').textContent = [`${bots} bots`, `${this.playMin} minutes`, sky, mut].filter(Boolean).join(' · ');
    this.$('#pf-sum').textContent = `${game} · ${m.name} · ${bots} bots · ${this.playMin} min`;
    this.$('#mut-sum').textContent = mut || 'None';
    this.$('#tb-name').textContent = /^player$/i.test(p.name || 'Player') ? 'Guest' : p.name;
    (this.$('#tb-av') as HTMLElement).textContent = (/^player$/i.test(p.name || 'Player') ? 'G' : p.name).trim().charAt(0).toUpperCase();
    (this.$('#tb-av') as HTMLElement).style.background = `${p.main >= 0 ? hex(p.main) : '#1458ff'}`;
    // the car card: what you've got equipped, each with its swatch
    this.$('#cc-body').textContent = BODIES[p.body]?.name ?? '';
    (this.$('#cc-paint') as HTMLElement).style.background = `linear-gradient(135deg, ${p.main >= 0 ? hex(p.main) : '#2f7bff'} 0 55%, ${hex(p.accent)} 55%)`;
    this.$('#cc-finish').textContent = `${FINISHES[p.finish] ?? ''} · ${DECALS[p.decal] ?? ''}`;
    (this.$('#cc-trail') as HTMLElement).style.background = TRAIL_ART[p.trail] ?? '';
    this.$('#cc-trail-n').textContent = TRAILS[p.trail] ?? '';
    (this.$('#cc-boom') as HTMLElement).style.background = BOOM_ART[p.boom] ?? '';
    this.$('#cc-boom-n').textContent = BOOMS[p.boom] ?? '';
  }

  private save(): void {
    const p = this.profile;
    p.builds ??= [buildOf(p), buildOf(p)];
    p.builds[p.gTeam ?? 0] = buildOf(p);
    saveProfile(p);
    this.onProfile(this.profile);
    this.topbar();
  }

  // ------------------------------------------------------------ controls (rebinding)
  private wireBinds(seg: (id: string, f: (v: string) => void) => void): void {
    const open = () => {
      this.drawBinds();
      this.$('#o-binds').hidden = false;
      this.onBindsOpen(true);
    };
    this.$('#b-binds').addEventListener('click', open);
    this.$('#p-binds').addEventListener('click', open);
    // the first-time setup (Chromebook mode): pick a layout, or start from one and set your own
    let pick = 'cb';
    const mark = () => this.$('#su-opts').querySelectorAll<HTMLElement>('[data-su]').forEach((el) => el.classList.toggle('on', el.dataset.su === pick));
    this.$('#su-opts').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-su]');
      if (!b) return;
      pick = b.dataset.su!;
      mark();
    });
    const choose = () => {
      const pr = PRESETS.find((x) => x.id === pick) ?? PRESETS[PRESETS.length - 1];
      this.profile.binds = structuredClone(pr.keys);
      this.save();
      try {
        localStorage.setItem('boostball.cbSetup', '1');
        mirror('boostball.cbSetup', '1');
      } catch {
        /* asked again next time */
      }
      this.$('#o-setup').hidden = true;
      return pr;
    };
    this.$('#su-go').addEventListener('click', () => this.toast(`${choose().name} controls saved · change them any time in Controls`, 3200));
    this.$('#su-own').addEventListener('click', () => {
      choose();
      open();
    });
    this.showSetup = () => {
      pick = PRESETS.find((x) => ACTS.every((a) => this.profile.binds[a.id][0] === x.keys[a.id][0] && this.profile.binds[a.id][1] === x.keys[a.id][1]))?.id ?? 'cb';
      mark();
      this.$('#o-setup').hidden = false;
    };
    this.$('#b-done').addEventListener('click', () => {
      this.stopCapture();
      this.$('#o-binds').hidden = true;
      this.onBindsOpen(false);
    });
    // a preset: one tap, and it's this computer's layout from then on (the profile is saved here)
    this.$('#b-presets').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-preset]');
      const pr = b && PRESETS.find((x) => x.id === b.getAttribute('data-preset'));
      if (!pr) return;
      this.profile.binds = structuredClone(pr.keys);
      this.save();
      this.drawBinds();
      this.toast(`${pr.name} controls saved on this computer`);
    });
    this.$('#b-reset').addEventListener('click', () => {
      this.profile.binds = defaultKeys();
      this.profile.padBinds = { ...DEFAULT_PAD };
      this.save();
      this.drawBinds();
      this.toast('Controls reset to the defaults');
    });
    this.$('#b-table').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-bind]');
      if (!b) return;
      const [act, kind, slot] = b.getAttribute('data-bind')!.split(':');
      this.cap = { act: act as Act, kind: kind as 'key' | 'pad', slot: Number(slot) };
      this.$('#b-cap-t').textContent = kind === 'pad' ? `Press a controller button for ${ACTS.find((a) => a.id === act)!.name}` : `Press a key or mouse button for ${ACTS.find((a) => a.id === act)!.name}`;
      this.$('#b-cap').hidden = false;
      this.onCaptureStart(this.cap.act, this.cap.kind, this.cap.slot);
    });
    this.$('#b-cap-x').addEventListener('click', () => this.stopCapture());
    const pslider = (id: string, key: 'deadzone' | 'steerSens' | 'airSens') => {
      const el = this.$<HTMLInputElement>(id);
      el.addEventListener('input', () => {
        this.profile[key] = Number(el.value);
        this.$(id + '-v').textContent = Number(el.value).toFixed(2);
        this.save();
      });
    };
    pslider('#b-dz', 'deadzone');
    pslider('#b-ss', 'steerSens');
    pslider('#b-as', 'airSens');
    seg('#b-rumble', (v) => {
      this.profile.rumble = v === '1';
      this.save();
    });
  }

  private stopCapture(): void {
    if (!this.cap) return;
    this.cap = null;
    this.$('#b-cap').hidden = true;
    this.onCaptureEnd();
  }

  /** the captured key / button: Escape cancels, Delete / Backspace clears the slot */
  bindTo(kind: 'key' | 'pad', code: string | number): void {
    const c = this.cap;
    if (!c) return;
    if (kind === 'key' && code === 'Escape') return this.stopCapture();
    const clear = kind === 'key' && (code === 'Delete' || code === 'Backspace');
    if (c.kind === 'key') {
      if (kind !== 'key') return;
      if (c.act === 'pause' && clear) return this.stopCapture();
      this.profile.binds[c.act][c.slot] = clear ? '' : String(code);
    } else {
      if (kind === 'key' && !clear) return;
      this.profile.padBinds[c.act] = clear ? -1 : Number(code);
    }
    this.save();
    this.stopCapture();
    this.drawBinds();
  }

  bindsOpen(): boolean {
    return !this.$('#o-binds').hidden;
  }

  /** the connected controller, for the menu and the controls screen */
  padInfo(name: string, ps: boolean): void {
    this.padPS = ps;
    const label = name ? (ps ? 'PlayStation controller connected' : 'Controller connected') : 'No controller connected';
    this.$('#b-pad').textContent = name ? `${label} · ${name.replace(/\s*\(.*$/, '').slice(0, 40)}` : `${label} · plug one in or pair it over Bluetooth, then press a button`;
    if (!this.$('#o-binds').hidden) this.drawBinds();
  }

  private drawBinds(): void {
    const p = this.profile;
    const same = (a: KeyBinds, b: KeyBinds) => ACTS.every((x) => a[x.id][0] === b[x.id][0] && a[x.id][1] === b[x.id][1]);
    this.$('#b-presets')
      .querySelectorAll<HTMLElement>('[data-preset]')
      .forEach((el) => el.classList.toggle('on', same(p.binds, PRESETS.find((x) => x.id === el.getAttribute('data-preset'))!.keys)));
    const ps = this.padPS;
    const fixed: Partial<Record<Act, string>> = { left: 'Left stick', right: 'Left stick', pitchUp: 'Left stick', pitchDown: 'Left stick' };
    const cell = (act: Act, kind: 'key' | 'pad', slot: number, label: string) => `<button class="bind ${label === '—' ? 'none' : ''}" data-bind="${act}:${kind}:${slot}">${esc(label)}</button>`;
    this.$('#b-table').innerHTML =
      `<div class="bh"><span>Action</span><span>Key</span><span>Alternate</span><span>${ps ? 'PlayStation' : 'Controller'}</span></div>` +
      ACTS.map((a) => {
        const k = p.binds[a.id];
        const pad = a.pad ? cell(a.id, 'pad', 0, padName(p.padBinds[a.id], ps)) : `<em class="fixed">${fixed[a.id] ?? '—'}</em>`;
        // (a partner key that does it too: Z beside C for the powerslide)
        const also = extraKeys(p.binds, a.id).map(keyName).join(', ');
        return `<div class="br"><span>${esc(a.name)}${also ? `<small class="also">${esc(also)} too</small>` : ''}</span>${cell(a.id, 'key', 0, keyName(k[0]))}${cell(a.id, 'key', 1, keyName(k[1]))}${pad}</div>`;
      }).join('');
  }

  /** something lies over nearly all of the picture */
  covered(): boolean {
    return this.$('#m-menu').dataset.s === 's-play' || ['#o-pause', '#o-binds', '#o-setup'].some((id) => !this.$(id).hidden);
  }
  /** a menu or overlay is up (the pad drives the focus ring, not the car) */
  menuOpen(): boolean {
    return ['#m-menu', '#m-lobby', '#o-pause', '#o-end', '#o-binds', '#o-setup'].some((id) => !this.$(id).hidden);
  }

  // ------------------------------------------------------------ screens
  /** a team's build (0 blue, 1 orange): the garage's own is the one in the profile's fields */
  build(team = 0): Build {
    const p = this.profile;
    return team === (p.gTeam ?? 0) ? buildOf(p) : (p.builds?.[team] ?? buildOf(p));
  }
  /** a team's car as a car colour number (the trail and explosion: the same for both) */
  carColor(team = 0): number {
    return packLoadout({ ...this.build(team), trail: this.profile.trail, boom: this.profile.boom });
  }
  carPaint(team = 0): number {
    return packPaint(this.build(team));
  }
  /** the team you're on in the lobby (its build is the one the lobby's garage opens) */
  lobbyTeam: 0 | 1 = 0;

  /** the garage onto your blue (0) or orange (1) car */
  setBuildTeam(t: 0 | 1): void {
    const p = this.profile;
    const cur = p.gTeam ?? 0;
    if (cur !== t) {
      p.builds ??= [buildOf(p), buildOf(p)];
      p.builds[cur] = buildOf(p);
      Object.assign(p, p.builds[t]);
      p.gTeam = t;
    }
    this.syncGarage();
    this.save();
  }

  /** the garage's picks shown for the build it's on */
  private syncGarage(): void {
    const p = this.profile;
    const mark = (id: string, at: string, v: number) => this.$(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', Number(b.getAttribute(at)) === v));
    mark('#seg-body', 'data-v', p.body);
    mark('#seg-decal', 'data-v', p.decal);
    mark('#seg-finish', 'data-v', p.finish);
    mark('#seg-topper', 'data-v', p.topper);
    mark('#sw-rim', 'data-v', p.rim);
    mark('#sw-tint', 'data-v', p.tint);
    mark('#sw-glow', 'data-v', p.glow);
    mark('#sw-main', 'data-c', p.main);
    mark('#sw', 'data-c', p.accent);
    this.$('#sw-main .pick').classList.toggle('on', p.main >= 0 && !MAINS.includes(p.main));
    this.$('#sw .pick').classList.toggle('on', !PAINTS.includes(p.accent));
    if (p.main >= 0) this.$<HTMLInputElement>('#c-main').value = hex(p.main);
    this.$<HTMLInputElement>('#c-acc').value = hex(p.accent);
    this.accentSwatches();
    const t = p.gTeam ?? 0;
    this.$('#g-team').querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', Number(b.getAttribute('data-t')) === t));
    this.$('#g-copy').textContent = `Copy to ${t ? 'blue' : 'orange'}`;
    this.$('#s-garage').classList.toggle('orange', t === 1);
  }
  /** the rim and underglow swatches that show the accent colour */
  private accentSwatches(): void {
    const a = hex(this.profile.accent);
    this.$('#sw-rim').querySelectorAll('button').forEach((b) => {
      if (RIMS[Number(b.getAttribute('data-v'))]?.c === 'accent') b.style.background = `conic-gradient(${a} 0 50%, #b4bac4 0)`;
    });
    this.$('#sw-glow').querySelectorAll('button').forEach((b) => {
      if (GLOWS[Number(b.getAttribute('data-v'))]?.c === 'accent') b.style.background = a;
    });
  }

  /** a name of your own: 2+ characters, not the default */
  nameOk(): boolean {
    const n = this.profile.name.trim();
    return n.length >= 2 && !/^player$/i.test(n);
  }

  /** run `then` once the car has a name, asking for one first if it hasn't */
  needName(then: () => void): void {
    if (this.nameOk()) return then();
    this.afterName = then;
    this.$('#m-menu').hidden = false;
    this.screen('s-name');
    const i = this.$<HTMLInputElement>('#i-name2');
    i.value = /^player$/i.test(this.profile.name) ? '' : this.profile.name;
    setTimeout(() => i.focus(), 50);
  }

  garageTab(tab: string): void {
    this.gTab = tab;
    this.$('#g-tabs')
      .querySelectorAll('button')
      .forEach((x) => x.classList.toggle('on', x.getAttribute('data-tab') === tab));
    this.root.querySelectorAll<HTMLElement>('#s-garage .pane').forEach((p) => (p.hidden = p.getAttribute('data-pane') !== tab));
    this.onPreview(tab === 'trail' ? 'trail' : null);
  }

  screen(id: string): void {
    this.root.querySelectorAll('#m-menu .screen').forEach((s) => ((s as HTMLElement).hidden = s.id !== id));
    this.$('#m-menu').dataset.s = id;
    const tab = id === 's-garage' || id === 's-stats' ? id : 's-main';
    this.$('#navtabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.go === tab));
    if (id === 's-play') this.$<HTMLDetailsElement>('#p-more').open ||= !!mutText(asMut(this.profile.mut));
    // (the showroom's boost / explosion buttons: on the main screen's turntable and in the garage)
    this.$('#showbar').hidden = id !== 's-main' && id !== 's-garage';
    if (this.$('#showbar').hidden) this.onShowBoost(false);
    this.onScreen(id);
  }
  showMenu(v: boolean): void {
    this.$('#m-menu').hidden = !v;
    if (v) this.screen('s-main');
  }
  showLobby(v: boolean): void {
    this.$('#m-lobby').hidden = !v;
  }
  showHud(v: boolean): void {
    this.$('#hud').hidden = !v;
    if (!v) {
      this.$('#o-board').hidden = true;
      this.$('#o-pause').hidden = true;
      this.$('#o-end').hidden = true;
    }
  }
  /** the live count in the top corner, and the open lobbies on the online screen (n < 0: not known) */
  openBoard(n: number, list: OpenLobby[]): void {
    const chip = this.$('#tb-live');
    chip.hidden = n < 1;
    if (n >= 1) setText(this.$('#tb-live-n'), `${n} ${n === 1 ? 'player' : 'players'}`);
    const el = this.$('#open-list');
    setText(this.$('#ol-sub'), n < 0 ? '' : list.length ? `${list.length} open` : '');
    if (n < 0) {
      el.innerHTML = `<div class="ol-empty">Can't see the open lobbies right now. Joining with a code still works.</div>`;
      return;
    }
    if (!list.length) {
      el.innerHTML = `<div class="ol-empty">No open lobbies right now. Create one and switch it to <b>Public</b> so anyone can join.</div>`;
      return;
    }
    el.innerHTML = list
      .map((o) => {
        const full = o.players >= o.max;
        const map = MAPS[asMap(o.map)]?.name ?? '';
        const mode = o.mode === 'heat' ? 'Heatseeker' : 'Soccar';
        return `<button class="olrow ${full ? 'full' : ''}" data-code="${esc(o.code)}"><b class="olcode">${esc(o.code)}</b><span class="oltxt"><strong>${esc(o.name)}'s lobby</strong><em>${mode}${map ? ' · ' + esc(map) : ''} · ${o.players} ${o.players === 1 ? 'player' : 'players'}${o.inMatch ? ' · match on' : ''}</em></span><span class="oljoin">${full ? 'Full' : 'Join'}</span></button>`;
      })
      .join('');
  }

  onlineMsg(s: string): void {
    this.$('#online-msg').textContent = s;
  }
  setJoinCode(c: string): void {
    this.$<HTMLInputElement>('#i-code').value = c;
  }

  private lobbyHost = false;
  lobby(l: LobbyState, me: string, host: boolean): void {
    this.$('#l-code').textContent = l.code;
    this.lobbyHost = host;
    const pt = this.$('#l-pub');
    pt.classList.toggle('on', !!l.pub);
    pt.classList.toggle('ro', !host);
    setText(pt.lastElementChild!, l.pub ? 'Public' : 'Private');
    const ln = this.$('#l-name') as HTMLInputElement;
    if (document.activeElement !== ln) ln.value = this.profile.name;
    const myTeam = l.players.find((x) => x.id === me)?.team === 1 ? 1 : 0;
    this.lobbyTeam = myTeam;
    const b = this.build(myTeam);
    this.$('#l-car').textContent = `${BODIES[b.body]?.name ?? 'Car'} · ${myTeam ? 'orange' : 'blue'}`;
    const teamHex = myTeam === 1 ? '#ff8a2a' : '#3d8bff';
    (this.$('#l-paint') as HTMLElement).style.background = `linear-gradient(135deg, ${b.main >= 0 ? hex(b.main) : teamHex} 0 55%, ${hex(b.accent)} 55%)`;
    (this.$('#l-trail') as HTMLElement).style.background = TRAIL_ART[this.profile.trail] ?? '';
    (this.$('#l-boom') as HTMLElement).style.background = BOOM_ART[this.profile.boom] ?? '';
    this.$('#l-title').textContent = l.inMatch ? 'Match in progress' : `${l.bots === 'full' ? `${l.size}v${l.size} ` : ''}${l.pub ? 'public' : 'private'} match`;
    const card = (p: LobbyState['players'][number]) =>
      `<div class="pl ${p.id === me ? 'me' : ''}"><i style="background:${hex(teamLook(p).color)}"></i>${esc(p.name)}${p.bot ? ' <em>BOT</em>' : `<em>${p.id === 'host' ? 'HOST' : p.ping ? Math.round(p.ping) + ' ms' : ''}</em>`}${host && p.id !== 'host' && !p.bot ? `<button data-kick="${esc(p.id)}" title="Kick">✕</button>` : ''}</div>`;
    this.$('#l-blue').innerHTML = l.players.filter((p) => p.team === 0).map(card).join('');
    this.$('#l-orange').innerHTML = l.players.filter((p) => p.team === 1).map(card).join('');
    this.$('#l-host-opts').style.display = host ? '' : 'none';
    this.$('#l-start').style.display = host ? '' : 'none';
    const plan = botPlan(l);
    const nb = plan.blue + plan.orange;
    const mt = mutText(asMut(l.mut));
    const kick = `Kick-off: ${l.mode === 'heat' ? 'Heatseeker ' : ''}${plan.size}v${plan.size}` + (nb ? ` · ${nb} bot${nb > 1 ? 's' : ''} (${plan.blue ? plan.blue + ' blue' : ''}${plan.blue && plan.orange ? ', ' : ''}${plan.orange ? plan.orange + ' orange' : ''})` : ' · no bots') + (mt ? ` · ${mt}` : '');
    this.$('#l-wait').textContent = host ? kick : `${kick} · waiting for the host to start… open the garage to customize your car meanwhile`;
    const mark = (id: string, v: string) => this.$(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-v') === v));
    mark('#l-size', String(l.size));
    // (the team size only matters when every seat is filled)
    this.$('#l-size-opt').style.display = l.bots === 'full' ? '' : 'none';
    mark('#l-min', String(l.minutes));
    mark('#l-mode', l.mode ?? 'soccar');
    mark('#l-fill', l.bots ?? 'none');
    mark('#l-map', asMap(l.map));
    mark('#l-time', asTimePick(l.time));
    this.fixed('#l-time', '#l-weather', asMap(l.map));
    mark('#l-weather', asPick(l.weather));
    const lm = asMut(l.mut);
    this.$('#l-mut').querySelectorAll<HTMLElement>('[data-k]').forEach((r) => r.querySelectorAll<HTMLElement>('button').forEach((b) => b.classList.toggle('on', b.dataset.v === lm[r.dataset.k as keyof Mutators])));
  }

  chat(from: string, text: string): void {
    // in a match the line shows in the feed too
    if (!this.$('#hud').hidden) this.feed(`${from}: ${text}`, -1);
    const log = this.$('#l-log');
    log.insertAdjacentHTML('beforeend', `<div><b>${esc(from)}:</b> ${esc(text)}</div>`);
    log.scrollTop = log.scrollHeight;
  }

  // ------------------------------------------------------------ hud
  /** Heatseeker's bar under the scoreboard: on (the mode), dir the goal it's hunting (+1 orange's, −1
   * blue's, 0 waiting for the kickoff touch), level 0…1, its speed */
  /** the frame-rate counter: frames a second, and how sharp the picture is (the auto-resolution's share) */
  fps(fps: number, res: number): void {
    if (!this.profile.fps) return;
    const el = this.$('#h-fps');
    setText(el.firstElementChild!, String(Math.round(fps)));
    setText(el.lastElementChild!, res < 0.995 ? ` · ${Math.round(res * 100)}% res` : '');
    el.classList.toggle('low', fps < 40);
  }

  private heatHk = '';
  private heatLit = -1;
  heat(on: boolean, dir: number, level: number, speed: number): void {
    const el = this.$('#h-heat');
    el.classList.toggle('on', on);
    if (!on) return;
    el.classList.toggle('to-o', dir > 0);
    el.classList.toggle('to-b', dir < 0);
    // (only what changed: a style write every frame is a style recalculation every frame)
    const hk = level.toFixed(2);
    if (hk !== this.heatHk) {
      this.heatHk = hk;
      el.style.setProperty('--hk', hk);
    }
    const pips = el.querySelectorAll<HTMLElement>('.hb-pips i');
    const lit = dir ? Math.max(1, Math.round(level * pips.length)) : 0;
    if (lit !== this.heatLit) {
      this.heatLit = lit;
      pips.forEach((p, i) => p.classList.toggle('on', i < lit));
    }
    setText(this.$('#h-heat-sp'), dir ? `${Math.round(speed * 0.036)} km/h` : 'Touch to lock');
  }

  /** Heatseeker's keeper: pick one of your team's cars */
  onKeeper: (car: number) => void = () => {};
  private keeperKey = '';
  /**
   * The keeper panel (in the match) and the pause menu's keeper picker: your team's cars, the keeper
   * lit. show: the in-match panel is up; teamColor 0 blue / 1 orange; null items: not Heatseeker.
   */
  keeper(show: boolean, items: { car: number; name: string; me: boolean; bot: boolean; on: boolean }[] | null, team: number): void {
    const el = this.$('#h-keeper');
    const sec = this.$('#p-keeper-sec');
    if (!items || !items.length) {
      el.classList.remove('on');
      sec.style.display = 'none';
      return;
    }
    sec.style.display = '';
    el.classList.toggle('on', show);
    el.classList.toggle('o', team === 1);
    const kb = this.profile.binds.keeper?.[0] ? keyName(this.profile.binds.keeper[0]) : '';
    const key = JSON.stringify(items) + team + kb;
    if (key === this.keeperKey) return;
    this.keeperKey = key;
    const label = (it: (typeof items)[number]) => `${esc(it.me ? 'You' : it.name)}${it.bot ? ' <em>BOT</em>' : ''}`;
    el.innerHTML = `<div class="kp-h"><svg viewBox="0 0 24 24"><path d="M12 2.8 4.5 5.6v5.8c0 4.6 3.1 8.2 7.5 9.8 4.4-1.6 7.5-5.2 7.5-9.8V5.6z"/></svg>Keeper<span>spawns in goal</span></div>${items.map((it) => `<button data-car="${it.car}" class="${it.on ? 'on' : ''}">${it.on ? '<i></i>' : ''}${label(it)}</button>`).join('')}<div class="kp-hint">${kb ? `<b>${esc(kb)}</b> change · ` : 'Change it in the pause menu · '}from the next spawn</div>`;
    this.$('#p-keeper-note').textContent = `Your team's keeper spawns in front of your goal at every kickoff and respawn. A change counts from the next one.${kb ? ` In a match, ${kb} changes it too.` : ''}`;
    this.$('#p-keeper').innerHTML = items.map((it) => `<button data-car="${it.car}" class="${it.on ? 'on' : ''}">${label(it)}</button>`).join('');
  }

  /** a lock-on (or a backboard turn, big): the bar flares */
  heatPulse(big: boolean): void {
    const el = this.$('#h-heat');
    el.classList.remove('pulse', 'big');
    nextFrame(() => el.classList.add(...(big ? ['pulse', 'big'] : ['pulse'])));
  }

  score(s: [number, number], clock: number, overtime: boolean, free = false): void {
    for (const [id, v] of [['#h-sb', s[0]], ['#h-so', s[1]]] as const) {
      const el = this.$(id);
      if (el.textContent !== String(v)) {
        const was = el.textContent;
        el.textContent = String(v);
        // a goal: the number pops in
        if (was !== '' && Number(was) < v) {
          const tile = el.parentElement!;
          tile.classList.remove('bump');
          nextFrame(() => tile.classList.add('bump'));
        }
      }
    }
    const c = this.$('#h-clk');
    const t = Math.max(0, overtime ? Math.floor(clock) : Math.ceil(clock));
    setText(c.firstElementChild!, free ? 'Free play' : `${overtime ? '+' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    c.classList.toggle('ot', overtime);
    c.classList.toggle('free', free);
    // the last minute, the last ten seconds; what's left of the match along the clock's foot
    const late = !free && !overtime && t <= 60, hot = late && t <= 10 && t > 0;
    c.classList.toggle('late', late);
    c.classList.toggle('hot', hot);
    setText(c.children[1], overtime ? 'Overtime' : late && t > 0 ? 'Final minute' : '');
    this.fullClock = free ? 0 : Math.max(this.fullClock, overtime ? 0 : t);
    if (!overtime && t > this.lastClock + 1.5) this.fullClock = t;
    this.lastClock = overtime ? 1e9 : t;
    const left = overtime ? 1 : free || !this.fullClock ? 0 : Math.round((t / this.fullClock) * 200) / 200;
    if (left !== this.clockLeft) (c.children[2] as HTMLElement).style.transform = `scaleX(${(this.clockLeft = left)})`;
  }

  private fullClock = 0;
  private lastClock = 0;
  private clockLeft = -1;

  clockText(clock: number, overtime: boolean): string {
    const t = Math.max(0, overtime ? Math.floor(clock) : Math.ceil(clock));
    return `${overtime ? '+' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }

  private lastBoost = -1;
  drawBoost(v: number, team = 0, max = 100): void {
    void team;
    const b = Math.round(v);
    if (b === this.lastBoost && max === this.lastMax) return;
    this.lastMax = max;
    // (a pad picked up: the gauge kicks)
    if (this.lastBoost >= 0 && b - this.lastBoost >= 10) {
      const el = this.$('.boost');
      el.classList.remove('gain');
      nextFrame(() => el.classList.add('gain'));
    }
    this.lastBoost = b;
    setText(this.$('#h-bn'), String(b));
    const box = this.$('.boost');
    box.classList.toggle('full', b >= max);
    box.classList.toggle('empty', b <= 0);
    // the gauge: a dark disc in a bevelled rim, and round it 30 segments over 300° (open at the
    // bottom) that fill clockwise, deep orange at the start burning to yellow at the top end, the
    // last lit segment part-filled; a glow under the lit ones, white-hot when the tank is full.
    // Built once; each change only touches the segments that changed
    const g = (this.gauge ??= this.buildGauge());
    const f = Math.max(0, Math.min(1, b / max));
    const lit = f * GAUGE_N;
    for (let k = 0; k < GAUGE_N; k++) {
      const part = Math.max(0, Math.min(1, lit - k));
      const u = k / (GAUGE_N - 1);
      const c = part <= 0 ? '' : b >= max ? `hsl(${48 + u * 10}, 100%, ${70 + u * 14}%)` : `hsl(${16 + u * 34}, 100%, ${52 + u * 10}%)`;
      const key = part <= 0 ? '' : `${part.toFixed(2)}${c}`;
      if (g.key[k] === key) continue;
      g.key[k] = key;
      const d = part <= 0 ? '' : gaugeSeg(78, 94, g.a0[k], g.a0[k] + (g.a1[k] - g.a0[k]) * part);
      for (const el of [g.fill[k], g.glow[k]]) {
        if (!el) continue;
        el.setAttribute('d', d);
        el.setAttribute('fill', c || 'none');
      }
    }
    if (g.glowG) g.glowG.setAttribute('opacity', b >= max ? '0.95' : '0.6');
    const head = GAUGE_A0 + GAUGE_SW * f;
    g.head.setAttribute('d', b > 0 && b < max ? `M${gaugePt(74, head)} L${gaugePt(98, head)}` : '');
  }

  private lastMax = 100;
  /** the first-time controls setup (wired in wireBinds) */
  private showSetup: () => void = () => {};
  /** Chromebook mode, the very first time: ask how they want to play (once, kept on this computer) */
  maybeSetup(): void {
    if (!chromebook()) return;
    // (automated test browsers skip it unless ?setup=1 asks for it)
    const force = new URLSearchParams(location.search).get('setup') === '1';
    if (navigator.webdriver && !force) return;
    if (force) {
      this.showSetup();
      return;
    }
    let done = false;
    try {
      done = localStorage.getItem('boostball.cbSetup') === '1';
    } catch {
      done = true;
    }
    if (!done) this.showSetup();
  }
  private gauge: { fill: SVGPathElement[]; glow: (SVGPathElement | null)[]; glowG: SVGGElement | null; head: SVGPathElement; key: string[]; a0: number[]; a1: number[] } | null = null;
  private buildGauge(): NonNullable<UI['gauge']> {
    const svg = this.$('#h-bsvg');
    const gap = 0.022;
    const a0: number[] = [];
    const a1: number[] = [];
    let track = '';
    for (let k = 0; k < GAUGE_N; k++) {
      a0.push(GAUGE_A0 + (GAUGE_SW * k) / GAUGE_N + gap / 2);
      a1.push(GAUGE_A0 + (GAUGE_SW * (k + 1)) / GAUGE_N - gap / 2);
      track += `<path d="${gaugeSeg(78, 94, a0[k], a1[k])}" fill="rgba(255,255,255,0.07)"/>`;
    }
    const empty = '<path d="" fill="none"/>'.repeat(GAUGE_N);
    // (Chromebook mode: no blurred glow under the segments: re-blurring it as it changes is the
    // HUD's dearest paint)
    const glow = !chromebook();
    svg.innerHTML = `
      <defs><filter id="bg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
      <radialGradient id="bd" cx="50%" cy="36%" r="64%"><stop offset="0" stop-color="#1c2233"/><stop offset="0.7" stop-color="#0a0d16"/><stop offset="1" stop-color="#05070c"/></radialGradient>
      <linearGradient id="brim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,0.35)"/><stop offset="1" stop-color="rgba(255,255,255,0.04)"/></linearGradient></defs>
      <circle cx="100" cy="100" r="99" fill="rgba(4,6,12,0.55)"/>
      <circle cx="100" cy="100" r="72" fill="url(#bd)" stroke="url(#brim)" stroke-width="1.6"/>
      <circle cx="100" cy="100" r="64" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
      <g>${track}</g>
      ${glow ? `<g class="gglow" filter="url(#bg)" opacity="0.6">${empty}</g>` : ''}
      <g class="gfill">${empty}</g>
      <path class="ghead" d="" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.95"/>`;
    const glowG = svg.querySelector<SVGGElement>('.gglow');
    const glowP = glowG ? [...glowG.querySelectorAll<SVGPathElement>('path')] : [];
    return {
      fill: [...svg.querySelectorAll<SVGPathElement>('.gfill path')],
      glow: Array.from({ length: GAUGE_N }, (_, k) => glowP[k] ?? null),
      glowG,
      head: svg.querySelector<SVGPathElement>('.ghead')!,
      key: Array(GAUGE_N).fill('x'),
      a0,
      a1,
    };
  }

  count(n: number | 'GO!'): void {
    const el = this.$('#h-count');
    el.textContent = String(n);
    el.style.color = n === 'GO!' ? '#ffd34a' : '#fff';
    el.classList.remove('pop');
    nextFrame(() => el.classList.add('pop'));
  }

  banner(big: string, sub: string, team: number, ms = 2600, goal = false): void {
    const b = this.$('#h-banner');
    // (a goal's is a slim plate under the score, clear of the explosion)
    b.classList.toggle('goal', goal);
    const bb = this.$('#h-bbig');
    bb.textContent = big;
    bb.className = 'big ' + (team === 0 ? 'b' : team === 1 ? 'o' : '');
    this.$('#h-bsub').textContent = sub;
    b.classList.remove('on');
    nextFrame(() => b.classList.add('on'));
    clearTimeout((b as unknown as { _t: number })._t);
    (b as unknown as { _t: number })._t = window.setTimeout(() => b.classList.remove('on'), ms);
  }

  /** the look round the arena before the first kickoff: where this is, under what sky, and who's playing (null: over) */
  intro(o: { place: string; sky: string; teams: [string[], string[]]; me: string } | null): void {
    this.$('#hud').classList.toggle('opening', !!o);
    const el = this.$('#h-intro');
    el.classList.toggle('on', !!o);
    if (!o) return;
    const side = (t: 0 | 1) => `<ul class="${t ? 'o' : 'b'}">${o.teams[t].map((n) => `<li${n === o.me ? ' class="me"' : ''}>${esc(n)}</li>`).join('')}</ul>`;
    el.innerHTML = `<div class="where"><h2>${esc(o.place)}</h2><p>${esc(o.sky)}</p></div><div class="sides">${side(0)}<i>vs</i>${side(1)}</div>`;
  }
  /** the winners' show: their names under their cars, left to right (null: over) */
  winners(o: { team: number; score: [number, number]; names: { name: string; mvp: boolean; pts: number; me: boolean }[]; apart: number; hint: string } | null): void {
    this.$('#hud').classList.toggle('closing', !!o);
    const el = this.$('#h-win');
    el.classList.toggle('on', !!o);
    if (!o) return;
    el.innerHTML = `<h2 class="${o.team === 0 ? 'b' : 'o'}">${o.team === 0 ? 'Blue' : 'Orange'} wins <span>${o.score[0]} – ${o.score[1]}</span></h2>
      <div class="names" style="--w:${o.apart.toFixed(1)}vh">${o.names.map((n, k) => `<div class="${n.mvp ? 'mvp' : ''}${n.me ? ' me' : ''}" style="--k:${k}">${n.mvp ? '<em>MVP</em>' : ''}<b>${esc(n.name)}</b><small>${n.pts} points</small></div>`).join('')}</div>
      ${o.hint ? `<p>${esc(o.hint)}</p>` : ''}`;
  }

  feed(text: string, team: number): void {
    const d = document.createElement('div');
    d.textContent = text;
    d.style.setProperty('--c', team === 0 ? '#3d8bff' : team === 1 ? '#ff8a30' : '#fff');
    this.feedEl.prepend(d);
    while (this.feedEl.children.length > 5) this.feedEl.lastElementChild!.remove();
    setTimeout(() => d.remove(), 5000);
  }

  cam(ball: boolean): void {
    const c = this.$('#h-cam');
    setText(c, ball ? 'BALL CAM' : 'CAR CAM');
    c.classList.toggle('on', ball);
  }

  net(s: string): void {
    // (called every frame: writing the same text still costs a layout)
    setText(this.$('#h-net'), s);
  }

  /** the main controls along the bottom (keys, or the pad's buttons), until hidden; its ✕ (or H)
   * calls onClose */
  keys(show: boolean, pad = false, onClose?: () => void): void {
    const el = this.$('#h-keys');
    if (!show) {
      el.classList.remove('on');
      return;
    }
    const b = this.profile.binds;
    const p = this.profile.padBinds;
    const name = (a: Act) => (pad ? padName(p[a], this.padPS) : keysFor(b, a).map(keyName).join(' / ') || '—');
    const rows: [Act, string][] = [['jump', 'Jump'], ['boost', 'Boost'], ['slide', chromebook() || !pad ? 'Powerslide · air roll' : 'Powerslide'], ['ballCam', 'Ball cam'], ['pause', 'Pause']];
    el.innerHTML =
      rows.map(([a, l]) => `<span><kbd>${esc(name(a))}</kbd>${l}</span>`).join('') +
      (onClose ? `<button class="kx" type="button" title="Hide the controls (H)" aria-label="Hide the controls"><b>H</b><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>` : '');
    const x = el.querySelector('.kx');
    // (mousedown, not click: the press must not reach the canvas and lock the pointer first)
    x?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    });
    el.classList.add('on');
  }

  /** the "click to lock the mouse" note, while a match is on and the pointer is free */
  lockHint(v: boolean): void {
    this.$('#h-lock').classList.toggle('on', v);
  }

  tip(s: string): void {
    setText(this.$('#h-tip'), s);
  }

  replay(v: boolean): void {
    this.$('#h-replay').style.display = v ? 'block' : 'none';
  }

  /** the skip tally under REPLAY: n of `of` players (n = -1: you've asked, waiting on the host) */
  skipVotes(n: number, of: number, pad = false, voted = false): void {
    const key = (pad ? padName(this.profile.padBinds.boost, this.padPS) : keyName(this.profile.binds.boost[0])).toUpperCase();
    let t = `${key} TO SKIP`;
    if (n < 0) t = 'WAITING FOR THE OTHERS';
    else if (n > 0 && n >= of) t = 'SKIPPING';
    else if (n > 0) t = `${n}/${of} WANT TO SKIP · ${voted ? 'WAITING FOR THE OTHERS' : `${key} TO SKIP`}`;
    this.$('#h-skip').textContent = t;
  }

  toast(s: string, ms = 2200): void {
    const t = this.$('#h-toast');
    t.textContent = s;
    t.classList.add('on');
    clearTimeout(this.toastT);
    this.toastT = window.setTimeout(() => t.classList.remove('on'), ms);
  }

  /** a points pop-up for you, stacking like the arena game's; a run of them adds up underneath */
  award(what: string, pts: number): void {
    const box = this.$('#h-awards');
    const d = document.createElement('div');
    d.className = 'aw';
    d.innerHTML = `<b>${esc(what)}</b><i>+${pts}</i>`;
    if (pts >= 50) d.classList.add('big');
    if (what === 'Goal') d.classList.add('goal');
    if (what === 'Perfect hit') d.classList.add('perfect');
    let sum = box.querySelector<HTMLElement>('.sum');
    const now = performance.now();
    if (!sum || now > this.awardEnd) {
      this.awardSum = 0;
      sum?.remove();
      sum = document.createElement('div');
      sum.className = 'sum';
      box.append(sum);
    }
    this.awardSum += pts;
    box.insertBefore(d, box.firstChild);
    const rows = box.querySelectorAll('.aw');
    for (let k = 4; k < rows.length; k++) rows[k].remove();
    // the total shows once there's more than one in the run, and pops as it grows
    const many = box.querySelectorAll('.aw:not(.out)').length > 1;
    sum.innerHTML = `<i>+${this.awardSum}</i>`;
    sum.classList.toggle('on', many);
    sum.classList.remove('pop');
    nextFrame(() => sum.classList.add('pop'));
    this.awardEnd = now + 2600;
    setTimeout(() => d.classList.add('out'), 2600);
    setTimeout(() => d.remove(), 3100);
    const s2 = sum;
    setTimeout(() => {
      if (performance.now() >= this.awardEnd - 5) {
        s2.classList.add('out');
        setTimeout(() => s2.remove(), 500);
      }
    }, 2700);
  }

  board(show: boolean, rows?: { name: string; team: number; st: Stats; me: boolean; ping?: number }[], score?: [number, number]): void {
    const o = this.$('#o-board');
    o.hidden = !show;
    if (!show || !rows || !score) return;
    this.$('#board').innerHTML = this.table(rows, score);
  }

  private table(rows: { name: string; team: number; st: Stats; me: boolean; ping?: number }[], score: [number, number]): string {
    const best = (k: 'score' | 'goals' | 'assists' | 'saves' | 'shots' | 'demos') => Math.max(...rows.map((r) => r.st[k]));
    const cols = [['goals', 'Goals'], ['assists', 'Assists'], ['saves', 'Saves'], ['shots', 'Shots'], ['demos', 'Demos']] as const;
    const top = { score: best('score'), goals: best('goals'), assists: best('assists'), saves: best('saves'), shots: best('shots'), demos: best('demos') };
    const net = rows.some((r) => r.ping);
    // (the most of anything in the match stands out; the best score of all wears the star)
    const cell = (k: keyof typeof top, v: number) => `<td class="${v === 0 ? 'nil' : v === top[k] ? 'top' : ''}">${v}</td>`;
    const star = '<svg viewBox="0 0 24 24" aria-label="Top score"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg>';
    return `<table class="st"><thead><tr><th></th><th>Score</th>${cols.map(([, n]) => `<th>${n}</th>`).join('')}${net ? '<th>Ping</th>' : ''}</tr></thead>${([0, 1] as const)
      .map((t) => {
        const mine = rows.filter((r) => r.team === t).sort((a, b) => b.st.score - a.st.score);
        return `<tbody class="${t ? 'o' : 'b'}"><tr class="side"><th colspan="${net ? 8 : 7}"><span>${t ? 'Orange' : 'Blue'}</span><b>${score[t]}</b></th></tr>${mine
          .map((r) => `<tr class="${r.me ? 'me' : ''}"><td>${esc(r.name)}${top.score > 0 && r.st.score === top.score ? star : ''}</td>${cell('score', r.st.score)}${cols.map(([k]) => cell(k, r.st[k])).join('')}${net ? `<td class="ping">${r.ping ? Math.round(r.ping) : '–'}</td>` : ''}</tr>`)
          .join('')}</tbody>`;
      })
      .join('')}</table>`;
  }

  pause(v: boolean): void {
    this.$('#o-pause').hidden = !v;
    if (v) this.keys(false);
  }

  end(winner: number, rows: { name: string; team: number; st: Stats; me: boolean }[], score: [number, number], again: string | null, leave: string, report: MatchReport | null = null): void {
    const mvp = [...rows].filter((r) => r.team === winner).sort((a, b) => b.st.score - a.st.score)[0];
    const el = this.$('#end');
    el.innerHTML = `<h2 class="${winner === 0 ? 'b' : 'o'}">${winner === 0 ? 'Blue' : 'Orange'} wins</h2>
      ${mvp ? `<div class="mvp">MVP · ${esc(mvp.name)} · ${mvp.st.score} pts</div>` : ''}
      ${report ? analysisHTML(report) : ''}
      <div class="board">${this.table(rows, score)}</div>
      <div class="row">${again ? `<button class="mbtn primary small" id="e-again"><span>${again}</span></button>` : ''}<button class="mbtn small" id="e-leave"><span>${leave}</span></button></div>`;
    this.$('#o-end').hidden = false;
    el.querySelector('#e-again')?.addEventListener('click', () => this.onAgain());
    el.querySelector('#e-leave')?.addEventListener('click', () => this.onLeave());
  }

  /** the main screen's skill card, and the stats screen behind it */
  career(): void {
    const c = loadCareer();
    const h = headline(c);
    const card = this.$('#b-career');
    const placed = h && h.rate.games >= PLACEMENTS;
    this.$('#cr-badge').outerHTML = `<span id="cr-badge">${h ? emblem(h.rate.r, placed ? 'md' : 'md', !placed) : emblem(0, 'md', true)}</span>`;
    this.$('#cr-rank').textContent = !h ? 'Unranked' : placed ? rank(h.rate.r).name : `Placement ${h.rate.games} of ${PLACEMENTS}`;
    this.$('#cr-num').textContent = h && placed ? String(Math.round(h.rate.r)) : '–';
    const list = h ? LISTS.find((l) => l.id === h.list)?.name ?? '' : '';
    this.$('#cr-line').textContent = h ? `${list} · ${c.wins}W ${c.losses}L · ${c.goals} goals` : 'Finish a match to get rated';
    card.style.setProperty('--c', h && placed ? rank(h.rate.r).color : '#8a93a8');
    this.$('#stats-body').innerHTML = statsHTML(c);
    this.$('#stats-body')
      .querySelector('#sv-copy')
      ?.addEventListener('click', async () => {
        const code = saveCode();
        try {
          await navigator.clipboard.writeText(code);
          this.toast('Save code copied: paste it somewhere safe', 2600);
        } catch {
          window.prompt('Your save code (copy it):', code);
        }
      });
    this.$('#stats-body')
      .querySelector('#sv-load')
      ?.addEventListener('click', () => {
        const code = window.prompt('Paste a save code:');
        if (!code) return;
        if (loadCode(code)) location.reload();
        else this.toast("That isn't a save code", 2200);
      });
  }

  hideEnd(): void {
    this.$('#o-end').hidden = true;
  }
}

/** set an element's text only if it changed (a write of the same text still replaces the node) */
/** run f next frame: a class taken off now and put back then restarts its animation, without the
 * forced layout that reading offsetWidth in between costs (a whole-page reflow, a goal's worst frame) */
function nextFrame(f: () => void): void {
  requestAnimationFrame(f);
}

function setText(el: Element, s: string): void {
  if (el.textContent !== s) el.textContent = s;
}

const GAUGE_N = 30;
const GAUGE_A0 = Math.PI * (0.5 + 1 / 6);
const GAUGE_SW = Math.PI * (5 / 3);
const gaugePt = (r: number, a: number) => `${(100 + Math.cos(a) * r).toFixed(2)} ${(100 + Math.sin(a) * r).toFixed(2)}`;
const gaugeSeg = (r0: number, r1: number, a0: number, a1: number) => `M${gaugePt(r1, a0)} A${r1} ${r1} 0 0 1 ${gaugePt(r1, a1)} L${gaugePt(r0, a1)} A${r0} ${r0} 0 0 0 ${gaugePt(r0, a0)}Z`;

const kmh = (uu: number) => Math.round(uu * 0.036);
const pct = (v: number) => `${Math.round(v)}%`;
const DIVS = ['I', 'II', 'III'];

/**
 * A rank emblem: a faceted shield in the tier's colour, chevrons for the division (one to three),
 * a star for Legend; grey with a question mark while placing.
 */
function emblem(r: number, size: 'sm' | 'md' | 'lg' = 'md', placing = false): string {
  const rk = rank(r);
  const c = placing ? '#8a93a8' : rk.color;
  const id = 'e' + Math.random().toString(36).slice(2, 8);
  const chev = (k: number) => `<path d="M30 ${50 - k * 9} l20 -11 l20 11" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.95"/>`;
  const inner = placing
    ? '<text x="50" y="62" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="30" fill="#fff">?</text>'
    : rk.div < 0
      ? '<path d="M50 28 l6 13 14 2 -10 10 3 14 -13 -7 -13 7 3 -14 -10 -10 14 -2z" fill="#fff"/>'
      : [0, 1, 2].slice(0, rk.div + 1).map((k) => chev(k - 1)).join('');
  return `<svg class="emb ${size}" viewBox="0 0 100 112" aria-label="${placing ? 'Placement' : rk.name}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="1"/><stop offset="0.55" stop-color="${c}"/><stop offset="1" stop-color="#0b0e16"/></linearGradient></defs>
    <path d="M50 3 L93 26 L93 74 Q93 86 50 109 Q7 86 7 74 L7 26 Z" fill="url(#${id})" stroke="rgba(255,255,255,0.55)" stroke-width="2.5"/>
    <path d="M50 14 L83 32 L83 71 Q83 80 50 98 Q17 80 17 71 L17 32 Z" fill="rgba(5,8,16,0.35)" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
    <path d="M50 3 L93 26 L50 48 Z" fill="rgba(255,255,255,0.16)"/>
    ${inner}
  </svg>`;
}

const areaBars = (a: Record<string, number>) =>
  AREAS.map((x) => `<div class="ab"><span>${x.name}</span><i><b style="width:${Math.round(a[x.id] ?? 0)}%"></b></i><em>${Math.round(a[x.id] ?? 0)}</em></div>`).join('');
const tile = (v: string | number, l: string) => `<div class="tl"><b>${v}</b><small>${l}</small></div>`;

/** the skill areas as a radar: a polygon over seven spokes */
function radar(a: Record<string, number>): string {
  const N = AREAS.length;
  const pt = (k: number, v: number) => {
    const ang = -Math.PI / 2 + (k / N) * Math.PI * 2;
    return [50 + Math.cos(ang) * 38 * v, 50 + Math.sin(ang) * 38 * v];
  };
  const ring = (v: number) => AREAS.map((_, k) => pt(k, v).map((x) => x.toFixed(1)).join(',')).join(' ');
  const poly = AREAS.map((x, k) => pt(k, Math.max(0.04, (a[x.id] ?? 0) / 100)).map((v) => v.toFixed(1)).join(',')).join(' ');
  const labels = AREAS.map((x, k) => {
    const [lx, ly] = pt(k, 1.24);
    return `<text x="${lx.toFixed(1)}" y="${(ly + 1.5).toFixed(1)}" text-anchor="middle">${x.name.split(' ')[0]}</text>`;
  }).join('');
  return `<svg class="radar" viewBox="-16 -6 132 112">
    ${[0.25, 0.5, 0.75, 1].map((v) => `<polygon points="${ring(v)}" class="rg"/>`).join('')}
    ${AREAS.map((_, k) => { const [x, y] = pt(k, 1); return `<line x1="50" y1="50" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rg"/>`; }).join('')}
    <polygon points="${poly}" class="rp"/>
    ${labels}
  </svg>`;
}

/** the rating over the last matches: a line, one point a match, oldest on the left */
function trend(c: Career, list: ListId): string {
  // (one playlist's: each has its own rating)
  const pts = [...c.recent].filter((m) => (m.list ?? '2') === list).reverse().slice(-30);
  if (pts.length < 2) return '';
  const lo = Math.min(...pts.map((p) => p.rating)) - 20;
  const hi = Math.max(...pts.map((p) => p.rating)) + 20;
  const xy = pts.map((p, k) => [(k / (pts.length - 1)) * 300, 70 - ((p.rating - lo) / (hi - lo)) * 64]);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return `<div class="trend"><div class="mhead sm">${LISTS.find((l) => l.id === list)?.name ?? ''} rating, last ${pts.length} · ${Math.round(lo + 20)} to ${Math.round(hi - 20)}</div><svg viewBox="-4 -4 308 82" preserveAspectRatio="none">
    <polyline points="0,74 ${line} 300,74" class="tf"/>
    <polyline points="${line}" class="tl2"/>
    ${xy.map(([x, y], k) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" class="${pts[k].won ? 'w' : 'l'}"/>`).join('')}
  </svg><div class="trend-ax"><span>Oldest</span><span>Latest</span></div></div>`;
}

/** the end screen's analysis of your match */
function analysisHTML(r: MatchReport): string {
  const placing = r.placement <= PLACEMENTS;
  const was = rank(r.before);
  const now = rank(r.rating);
  const up = r.delta >= 0;
  const moved = !placing && was.name !== now.name ? `<div class="rk-move ${up ? 'up' : 'dn'}">${up ? 'Promoted to' : 'Down to'} ${now.name}</div>` : placing && r.placement === PLACEMENTS ? `<div class="rk-move up">Placed: ${now.name}</div>` : '';
  const list = LISTS.find((l) => l.id === r.list)?.name ?? '';
  const ko = r.kickoffs ? `${r.kickoffsWon}/${r.kickoffs}` : '–';
  return `<div class="ana">
    ${moved}
    <div class="ana-head">
      ${emblem(r.rating, 'lg', placing && r.placement < PLACEMENTS)}
      <div class="ana-rate"><small>${list}${r.abandoned ? ' · left early' : ''}</small>
        <div><b>${placing && r.placement < PLACEMENTS ? `Placement ${r.placement}/${PLACEMENTS}` : r.rating}</b><em class="${up ? 'up' : 'dn'}">${up ? '+' : ''}${r.delta}</em></div>
        <span>${placing && r.placement < PLACEMENTS ? `${PLACEMENTS - r.placement} more to get your rank` : `${now.name}${now.next ? ` · ${now.toNext} to ${now.next}` : ''}`}</span>
        <i class="bar"><b style="width:${Math.round((placing && r.placement < PLACEMENTS ? r.placement / PLACEMENTS : now.into) * 100)}%;background:${placing && r.placement < PLACEMENTS ? '#8a93a8' : now.color}"></b></i>
        <span class="vs">Your team ${r.teamRating} vs ${r.oppRating}</span>
      </div>
      <div class="ana-perf"><small>Performance</small><b>${r.perf}</b><span>${r.perf >= 75 ? 'Outstanding' : r.perf >= 55 ? 'Strong' : r.perf >= 35 ? 'Solid' : 'Room to grow'}</span></div>
    </div>
    <div class="ana-grid">
      <div class="ana-areas">${areaBars(r.areas)}</div>
      <div class="ana-tiles">
        ${tile(r.st.goals, 'Goals')}${tile(r.st.assists, 'Assists')}${tile(r.st.saves, 'Saves')}${tile(r.st.shots, 'Shots')}
        ${tile(r.st.shots ? pct(r.shootPct) : '–', 'Shooting')}${tile(r.clears, 'Clears')}${tile(r.st.touches, 'Touches')}${tile(r.aerials, 'Aerial touches')}
        ${tile(r.hardest ? kmh(r.hardest) : '–', 'Hardest hit km/h')}${tile(ko, 'Kickoffs won')}${tile(pct(r.possPct), 'Possession')}${tile(pct(r.goalSidePct), 'Goal side')}
        ${tile(pct(r.superPct), 'Supersonic')}${tile(kmh(r.avgSpeed), 'Avg speed km/h')}${tile(Math.round(r.avgBoost), 'Avg boost')}${tile(r.bigPads + r.smallPads, 'Boost pads')}
      </div>
    </div>
    <div class="ana-tips"><small>To get better</small><ul>${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
  </div>`;
}

/** the stats screen: your ranks, your skill areas, your career totals, your last matches, your save */
function statsHTML(c: Career): string {
  const save = `<div class="sv"><div><b>Saved on this computer</b><small>Your car, settings and stats stay here when you close the tab, with nothing to sign in to. A save code moves them to another browser.</small></div><div class="sv-b"><button class="mbtn small" id="sv-copy"><span>Copy save code</span></button><button class="mbtn small" id="sv-load"><span>Load a code</span></button></div></div>`;
  const h = headline(c);
  if (!h) return `<div class="mhead">Your stats</div><div class="st-empty">${emblem(0, 'lg', true)}<b>Unranked</b><p>Finish a match against bots or friends and you get an analysis of how you played. After ${PLACEMENTS} placement matches in a playlist you get your rank there, and your career totals build up here.</p></div>${save}`;
  const g = Math.max(1, c.games);
  const avg = (v: number) => (v / g).toFixed(1);
  const placed = h.rate.games >= PLACEMENTS;
  const hr = rank(h.rate.r);
  const lists = LISTS.map((l) => {
    const R = c.lists[l.id as ListId];
    const pl = R.games < PLACEMENTS;
    const rk = rank(R.r);
    return `<div class="pl ${R.games ? '' : 'none'}">${emblem(R.r, 'sm', pl)}<div><small>${l.name}</small><b>${!R.games ? 'Not played' : pl ? `Placement ${R.games}/${PLACEMENTS}` : rk.name}</b><span>${R.games ? `${pl ? '' : `${Math.round(R.r)} · `}${R.wins}W ${R.losses}L${pl ? '' : ` · peak ${Math.round(R.peak)}`}` : 'Play one to start'}</span></div></div>`;
  }).join('');
  const sec = (t: string, tiles: string) => `<div class="mhead sm">${t}</div><div class="st-tiles">${tiles}</div>`;
  return `<div class="mhead">Your stats</div>
    <div class="st-head">${emblem(h.rate.r, 'lg', !placed)}<div><small>${LISTS.find((l) => l.id === h.list)?.name}</small><b>${placed ? Math.round(h.rate.r) : `Placement ${h.rate.games} of ${PLACEMENTS}`}</b><span>${placed ? `${hr.name}${hr.next ? ` · ${hr.toNext} to ${hr.next}` : ''} · ±${Math.round(h.rate.rd)}` : `${PLACEMENTS - h.rate.games} more to get your rank`}</span><i class="bar"><b style="width:${Math.round((placed ? hr.into : h.rate.games / PLACEMENTS) * 100)}%;background:${placed ? hr.color : '#8a93a8'}"></b></i></div></div>
    <div class="st-lists">${lists}</div>
    ${trend(c, h.list)}
    <div class="mhead sm">Skill areas</div>
    <div class="st-areas">${radar(c.areas)}<div class="ana-areas">${areaBars(c.areas)}</div></div>
    ${sec('Record', `${tile(c.games, 'Matches')}${tile(`${Math.round((c.wins / g) * 100)}%`, 'Win rate')}${tile(c.mvps, 'MVPs')}${tile(c.best, 'Best streak')}${tile(c.streak > 0 ? `W${c.streak}` : c.streak < 0 ? `L${-c.streak}` : '–', 'Current streak')}${tile(Math.round(c.minutes), 'Min played')}${tile(c.abandons, 'Left early')}${tile(avg(c.score), 'Score / match')}`)}
    ${sec('Scoring', `${tile(c.goals, 'Goals')}${tile(c.shots, 'Shots')}${tile(c.shots ? pct((c.goals / c.shots) * 100) : '–', 'Shooting')}${tile(c.assists, 'Assists')}${tile(c.aerialGoals, 'Aerial goals')}${tile(c.fastestGoal ? kmh(c.fastestGoal) : '–', 'Fastest goal km/h')}${tile(avg(c.goals), 'Goals / match')}${tile(avg(c.assists), 'Assists / match')}`)}
    ${sec('Defence', `${tile(c.saves, 'Saves')}${tile(c.clears, 'Clears')}${tile(avg(c.saves), 'Saves / match')}${tile(c.kickoffs ? pct((c.kickoffsWon / c.kickoffs) * 100) : '–', 'Kickoffs won')}`)}
    ${sec('Mechanics', `${tile(c.aerials, 'Aerial touches')}${tile(c.hardest ? kmh(c.hardest) : '–', 'Hardest hit km/h')}${tile(c.resets, 'Flip resets')}${tile(c.dodges, 'Flips')}${tile(c.demos, 'Demos')}${tile(c.demoed, 'Demolished')}${tile(c.touches, 'Touches')}${tile(avg(c.touches), 'Touches / match')}`)}
    ${sec('Movement & boost', `${tile((c.dist / 100000).toFixed(1), 'Km driven')}${tile(Math.round(c.superMin), 'Min supersonic')}${tile(Math.round(c.airMin), 'Min in the air')}${tile(Math.round(c.possMin), 'Min on the ball')}${tile(c.bigPads, 'Big pads')}${tile(c.smallPads, 'Small pads')}`)}
    <div class="mhead sm">Last matches</div>
    <div class="st-recent">${c.recent
      .slice(0, 15)
      .map((m) => `<div class="rm ${m.won ? 'w' : 'l'}"><b>${m.won ? 'W' : 'L'}</b><span>${m.gf}–${m.ga} <i>${(LISTS.find((l) => l.id === m.list)?.name ?? '').split(' ').pop()}${m.online ? ' · online' : ''}${m.abandoned ? ' · left' : ''}${m.mvp ? ' · MVP' : ''}</i></span><span>${m.goals}G ${m.assists ?? 0}A ${m.saves}S · ${m.perf} perf</span><em class="${m.delta >= 0 ? 'up' : 'dn'}">${m.delta >= 0 ? '+' : ''}${m.delta}</em></div>`)
      .join('')}</div>
    ${save}`;
}
