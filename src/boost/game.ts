import * as THREE from 'three';
import { Audio } from './audio.ts';
import { Controls, keyName } from './input.ts';
import { chromebook } from '../core/chromebook';
import { Lobbies } from './lobbies.ts';
import { botPlan, Guest2, Host, teamLook, makeCode, okAlt, packInputs, quant, type CtlMsg, type LobbyPlayer, type LobbyState } from './net.ts';
import { buildArena, leanLight, TRACK_U, uNear, type ArenaView, type BoardItem } from './render/arena.ts';
import { WORLD_U, fetchWorld, worldHere } from './render/world.ts';
import { Wear } from './render/wear.ts';
import { Tracks } from './render/tracks.ts';
import { buildPodium, PODIUM_H } from './render/podium.ts';
import { fetchSky } from './render/skies.ts';
import { Daylight } from './render/daylight.ts';
import { Party } from './party.ts';
import { Wreck } from './render/wreck.ts';
import { asMap, asPick, asPlan, asTime, asTimePick, lightFor, mapFor, MAPS, planMoves, raining, rollPlan, timeFor, TIMES, weatherIn, WEATHERS, type MapLook, type SkyPlan, type TimeLook, type TimePick, type MapId, type TimeId, type WeatherId, type WeatherPick } from './render/looks.ts';
import { Lightning } from './render/weather.ts';
import { BallView } from './render/ball.ts';
import { CAM, ChaseCam, placeCam } from './render/camera.ts';
import { CAR_SKY, CarView, carFlames, carNight, carShadows, shadowsBegin, shadowsEnd, TEAM_COLORS } from './render/car.ts';
import { analyse, myRatings, record, setPadKind, Tracker, type MatchReport } from './career.ts';

/** a player's ratings as sent over the wire: four sane numbers, or nothing */
const okRt = (v: unknown): number[] | undefined => (Array.isArray(v) && v.length === 4 && v.every((x) => Number.isFinite(x) && x > 0 && x < 5000) ? (v as number[]) : undefined);
import { packLoadout, unpackLoadout } from './loadout.ts';
import { ribbonOf, shed } from './render/boosts.ts';
import { FX, SH } from './render/fx.ts';
import { FX_AIR } from './render/particles.ts';
import { Ribbon, RibbonBatch, type RibbonStyle, RK } from './render/trail.ts';
import { S, Stage } from './render/stage.ts';
import { ARENA, PADS, type Team } from './sim/arena.ts';
import { HEAT, heatLevel } from './sim/heat.ts';
import { BALL } from './sim/ball.ts';
import { asMut, mutText } from './sim/mutators.ts';
import { aerialAssist, devAim } from './sim/assist.ts';
import { Bot } from './sim/bot.ts';
import { noInput, type Input } from './sim/car.ts';
import { V3 } from './sim/math.ts';
import { REPLAY_T, TICK, World, type GameMode, type Player, type WEvent } from './sim/world.ts';
import { UI, type Profile } from './ui.ts';

/**
 * The conductor: modes (the menu's attract match, a match against bots, free play, hosting or
 * joining an online lobby), the fixed 120 Hz loop with interpolated rendering, the online model
 * (the host runs the match; a guest predicts everything locally from its own inputs, then on each
 * snapshot rolls back to the host's state and replays its unacknowledged inputs, smoothing the
 * difference out of the picture), goal replays, and the effects and sounds for every event.
 */

type Mode = 'attract' | 'offline' | 'freeplay' | 'host' | 'guest';

interface Frame {
  ball: [number, number, number, number, number, number, number];
  cars: { p: [number, number, number]; q: [number, number, number, number]; boost: boolean; alive: boolean }[];
  /** the car that touched the ball this frame (-1: none) */
  hit: number;
  /** the ball is in play (false once it's gone in and blown up) */
  live: boolean;
}

/** a goal replay's camera angles, cut between as it plays */
type Shot = 'wide' | 'chase' | 'follow' | 'goal' | 'react';
interface Cut {
  shot: Shot;
  /** clip frames [a, b) */
  a: number;
  b: number;
  speed: number;
}

const tq = new THREE.Quaternion();
/** quick chat lines: information, compliments, reactions, apologies */
const QUICK_CHAT = [
  ['I got it!', 'Need boost!', 'Take the shot!', 'Defending...'],
  ['Nice shot!', 'Great pass!', 'Thanks!', 'What a save!'],
  ['OMG!', 'Noooo!', 'Wow!', 'Close one!'],
  ['$#@%!', 'No problem.', 'Whoops...', 'Sorry!'],
];
/** the ribbon key for the ball's speed streak */
const BALL_RIBBON = 100;
/** frames kept after the ball goes in, for the replay's last shot */
const TAIL = 112;

/** a bot's car: a spread of bodies, paints, trails and explosions so a lobby looks lived in */
const botLoadout = (n: number, k: number) =>
  packLoadout({ accent: [0xffffff, 0xffd23a, 0x39e07a, 0x1b1d22, 0xb06bff, 0x2ee6e6][(n + k) % 6], decal: (n * 7 + k) % 6, finish: (n + k * 3) % 4, body: (n * 5 + k * 2) % 6, trail: (n * 3 + k * 7) % 16, boom: (n * 5 + k * 3) % 16 });
const rq = new THREE.Quaternion();
const tm = new THREE.Matrix4();
const tv3 = new THREE.Vector3();
const fwd3 = new THREE.Vector3();
const lft3 = new THREE.Vector3();
const up3 = new THREE.Vector3();

function carQuat(c: World['cars'][number], out: THREE.Quaternion): THREE.Quaternion {
  fwd3.set(c.rot.f.x, c.rot.f.y, c.rot.f.z);
  lft3.set(c.rot.l.x, c.rot.l.y, c.rot.l.z);
  up3.set(c.rot.u.x, c.rot.u.y, c.rot.u.z);
  tm.makeBasis(fwd3, lft3, up3);
  return out.setFromRotationMatrix(tm);
}

const NO_INPUT = noInput();
/** how hard a slide marks the turf (1 = the old dug-out soil ruts; this keeps it a faint pale track) */
const SLIDE_MARK = 0.3;
/** scratch for the snow spray (no allocations per wheel per frame) */
const SPRAY_O = new THREE.Vector3();
const SPRAY_B = new THREE.Vector3();

/** seconds: the look round the arena before the first kickoff, and the winners' show after the last whistle */
const INTRO = 3.8, PARTY = 7.5;

export class Game {
  readonly stage: Stage;
  readonly field = new THREE.Group(); // simulation frame (cm, z up) → three
  /** a pointer over the ball when it's small on screen (far down the pitch, high in the air): easy to lose
   * against the stands on a low-resolution screen. The same size at any distance, drawn over everything */
  private readonly ballPin = ballPinSprite();
  readonly arena: ArenaView;
  readonly ball = new BallView();
  private readonly pinAt = new THREE.Vector3();
  readonly fx = new FX();
  /** the garage's own effects (the menu's match keeps playing, hidden, behind it) */
  private readonly gfx = new FX();
  readonly cam = new ChaseCam();
  readonly audio = new Audio();
  readonly controls: Controls;
  readonly ui: UI;
  world = new World();
  mode: Mode = 'attract';
  me = -1;
  bots = new Map<number, Bot>();
  /** dev only (?pilot=1): a bot drives my car, for camera and look tests */
  private pilot: Bot | null = null;
  /** dev/test hook: scripted input for my car (camera tests drive with it) */
  inputHook: ((w: World) => Input) | null = null;
  views: CarView[] = [];
  private ballQ = new THREE.Quaternion();
  private prev: { p: V3; q: THREE.Quaternion }[] = [];
  /** the turf's memory of tyres and the ball (not in Chromebook mode) */
  private wear: Wear | null = null;
  /** the tyres' marks on the pitch, in every mode */
  private readonly tracks: Tracks;
  private wheelPrev: THREE.Vector3[][] = [];
  private ballPrev: THREE.Vector3 | null = null;
  /** snow on the pitch: the wheels throw it up */
  private snowy = false;
  /** the pitch is grass (not the synthetic hex turf): a slide throws it up */
  private realTurf = true;
  private prevBall = new V3();
  private visOff: { p: V3; q: THREE.Quaternion }[] = [];
  private ballOff = new V3();
  private acc = 0;
  /** the frame-rate counter: frames counted over the last half second */
  private fpsN = 0;
  private fpsT = 0;
  private last = performance.now();
  private time = 0;
  paused = false;
  private excite = 0;
  private flashK = 0;
  private boardOpen = false;
  // replays
  private frames: Frame[] = [];
  private workNow = 0;
  private clip: Frame[] = [];
  private clipT = 0;
  /** frames recorded after the ball went in (the blast) */
  private tailN = 0;
  private clipGoal: { x: number; y: number; z: number; team: number; scorer: number } | null = null;
  private clipReady = false;
  private cuts: Cut[] = [];
  private clipPos = 0;
  /** the last live frame (the ball crossing the line), the scorer's shot, who took it */
  private clipGi = 0;
  private clipTi = 0;
  private clipWho = -1;
  private clipSlow = 1;
  private clipCut = -1;
  private clipBoom = false;
  private goalView = 0;
  private rcSide = 1;
  /** who has asked to skip this replay */
  private skipVotes = new Set<string>();
  private replayCam = new V3();
  private replayLook = new V3();
  // online
  host: Host | null = null;
  guest: Guest2 | null = null;
  lobby: LobbyState | null = null;
  myId = 'host';
  private seq = 0;
  private hist: Input[] = [];
  private snap: Float32Array | null = null;
  /** the newest of my inputs the host has said it used */
  private ackSeq = 0;
  private lastSnapTick = -1;
  /** a rollback's cost here (ms, smoothed), and when the last one was */
  private snapCost = 0;
  /** dev mode (the passcode): kept on this computer */
  private dev = (() => {
    try {
      return localStorage.getItem('boostball.dev') === '1';
    } catch {
      return false;
    }
  })();
  private gIn: Input[] | null = null;
  private rb: { p: V3[]; q: THREE.Quaternion[]; alive: boolean[]; ball: V3; inp: Input[]; nq: THREE.Quaternion; d: V3 } | null = null;
  private snapAt = 0;
  private acks: number[] = [];
  private snapBuf = new Float32Array(4096);
  private owners: string[] = [];
  /** host: each guest's key (net.ts token), by peer id; what a guest who dropped out had, by key */
  private toks = new Map<string, string>();
  private away = new Map<string, { team: 0 | 1; car: number; at: number }>();
  /** guest: the match the host started (its seed), so a reconnect's 'start' for the same match keeps it going */
  private netSeed = NaN;
  private stallAt = 0;
  private toldStuck = false;
  /** the live count and the open lobbies (lobbies.ts) */
  private lobbies = new Lobbies();
  private lastPhase = '';
  private lastSnapAt = 0;
  private hiddenTicker: Worker | null = null;
  private padsPrev = new Float32Array(PADS.length);
  private static padKind = setPadKind((k) => !!PADS[k]?.big);
  private offlineOpts: { size: number; skill: number; minutes: number; mode: GameMode } = { size: 2, skill: 0.55, minutes: 5, mode: 'soccar' };

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.stage = new Stage(canvas);
    // a driver reset loses the env map and render targets; outside an online match a reload is cleanest
    this.stage.onRestored = () => {
      if (this.mode !== 'host' && this.mode !== 'guest') location.reload();
    };
    this.field.rotation.x = -Math.PI / 2;
    this.field.scale.setScalar(S);
    this.arena = buildArena();
    this.arena.setQuality(this.stage.quality);
    const num = (k: 'wetK' | 'dayK' | 'rainK' | 'windK' | 'stormK') => ({ get: () => this[k], set: (v: number) => void (this[k] = v) });
    this.day = new Daylight(this.stage, this.arena, [carNight, FX_AIR, { value: this.dropCol }, num('wetK'), num('dayK'), num('rainK'), num('windK'), num('stormK')]);
    if (!this.stage.lean) {
      this.wear = new Wear(this.stage.quality);
      this.wear.clear(this.stage.renderer);
    }
    this.tracks = new Tracks(this.stage.lean, TRACK_U, this.stage.lean ? { BB_GRADE: '' } : {});
    if (!this.stage.lean) this.tracks.mesh.onBeforeRender = (_r, scene) => leanLight(scene as THREE.Scene);
    this.stage.scene.add(this.arena.root, this.field);
    this.field.add(this.tracks.mesh);
    this.stage.scene.add(this.ballPin);
    this.field.add(this.ball.mesh, this.ball.glow, this.ball.shadow, this.ball.marker, this.fx.group, this.gfx.group, this.podium.group, this.ribbonBatch.mesh, this.wreck.group);
    if (this.stage.lean) this.field.add(carShadows(), carFlames());
    this.podium.group.visible = false;
    this.controls = new Controls(canvas);
    this.ui = new UI(uiRoot);
    this.applyProfile(this.ui.profile);
    this.wireUI();
    this.controls.onAction = (a) => this.action(a);
    // a controller plugged in or paired (the browser shows it once a button is pressed): say so
    let padWas = '';
    this.controls.onPadChange = () => {
      const n = this.controls.padName;
      this.ui.padInfo(n, this.controls.padPS);
      if (n && n !== padWas) this.ui.toast(`${this.controls.padPS ? 'PlayStation controller' : 'Controller'} connected · ready to play`, 2600);
      else if (!n && padWas) this.ui.toast('Controller disconnected', 2200);
      padWas = n;
    };
    window.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });
    // the mouse is locked to the game while you play: a click on it takes the pointer, Esc (or
    // leaving the window) gives it back and pauses
    canvas.addEventListener('mousedown', () => {
      if (this.wantsLock()) this.lockPointer();
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      // (Esc in the winners' show: on to the scores)
      if (!locked && this.partyEnd) {
        this.partyEnd();
        return;
      }
      if (!locked && this.wantsLock() && this.mode !== 'host' && this.mode !== 'guest') {
        this.lockLostAt = performance.now();
        this.setPause(true);
      }
      this.ui.lockHint(!locked && this.wantsLock() && this.canLock);
    });
    window.addEventListener('keydown', () => this.audio.unlock(), { capture: true });
    // H (or the strip's ✕) puts the Chromebook key strip away for the rest of the match
    // dev mode: the passcode typed anywhere (Input watches for it) turns it on, again off
    this.controls.onPasscode = () => this.setDev(!this.dev);
    window.addEventListener('keydown', (e) => {
      // (not with the mouse locked into the game: then only the controls and Esc do anything)
      if (e.code === 'KeyH' && this.keysMatch && !this.paused && !e.repeat && !document.pointerLockElement) this.endKeys();
    });
    document.addEventListener('visibilitychange', () => this.onVisibility());
  }

  // ------------------------------------------------------------------ setup
  private applyProfile(p: Profile): void {
    CAM.FOV = p.fov;
    CAM.DIST = p.dist;
    CAM.HEIGHT = p.height;
    CAM.ANGLE = p.angle;
    CAM.STIFF = p.stiff;
    CAM.TRANS = p.trans;
    CAM.SWIVEL = p.swivel;
    this.cam.ballCam = p.ballCam;
    this.audio.setVolume(p.volume);
    this.audio.setMusicVolume(p.music ?? 0.5);
    this.controls.keyBinds = p.binds;
    this.controls.padBinds = p.padBinds;
    this.controls.pad = { deadzone: p.deadzone, steerSens: p.steerSens, airSens: p.airSens, rumble: p.rumble };
    this.ui.cam(this.cam.ballCam);
    // the arena follows your setting except inside an online lobby, where the host picks
    if (!this.lobby && !this.inStudio) this.myLook();
  }
  /** your own pick of arena, time and weather (or the link's) */
  private myLook(): void {
    const p = this.ui.profile;
    this.setLook(this.q.get('map') ?? p.map, this.q.get('time') ?? p.time, this.q.get('weather') ?? p.weather);
  }
  /** an online lobby's arena, time and weather (its roll, when the host picked Random) */
  private lobbyLook(L: LobbyState): void {
    const wx = asPick(L.weather);
    this.plan = asPlan(L.plan) ?? rollPlan(asMap(L.map), asTime(L.time), wx === 'random' || wx === 'dynamic' ? (L.rolled ?? 'clear') : wx);
    this.setLook(L.map, L.time, L.weather);
  }
  /** this match's sky, from its first kickoff to its last second: rolled again for every match */
  private plan: SkyPlan = rollPlan('park', 'dynamic', 'dynamic');
  private reroll(map: MapId | string | undefined, time: TimePick = asTimePick(this.q?.get('time') ?? this.ui.profile.time), weather: WeatherPick = asPick(this.q?.get('weather') ?? this.ui.profile.weather)): void {
    const q = this.q.get('plan')?.split(',');
    this.plan = (q && asPlan({ t0: q[0], t1: q[1], w0: q[2], w1: q[3], at: Number(q[4] ?? 0.1) })) || rollPlan(asMap(map), time, weather);
  }
  /** the pick in force now (yours, or the lobby's) */
  private get pickNow(): WeatherPick {
    return asPick(this.lobby ? this.lobby.weather : (this.q.get('weather') ?? this.ui.profile.weather));
  }
  /** ?map= and ?time= pin the look (links, screenshots) */
  private readonly q = new URLSearchParams(location.search);

  /** the arena and the time of day (the stage's light and the arena's dressing together) */
  setLook(map: MapId | string | undefined, time: TimeId | string | undefined, weather?: WeatherPick | string): void {
    this.lookArgs = [map, time, weather];
    const m0 = MAPS[asMap(map)];
    const pick = asPick(weather), hour = asTimePick(time);
    const wx = weatherIn(m0, pick === 'random' || pick === 'dynamic' ? this.plan.w0 : pick);
    const m = mapFor(m0, wx);
    const t = lightFor(timeFor(m0, TIMES[hour === 'random' || hour === 'dynamic' ? this.plan.t0 : hour]), m0, wx);
    // (the light already moving on from this one, through this very plan: left to it)
    if (this.lookKey === m.id + t.id + wx && (!this.day.on || JSON.stringify(this.day.plan) === JSON.stringify(this.plan))) return;
    // (an arena not fetched yet: the one that's up stays till it comes, a moment)
    if (!worldHere(m0.id) && this.dressed) {
      const args = this.lookArgs;
      void fetchWorld(m0.id).then(() => this.lookArgs === args && this.setLook(map, time, weather));
      return;
    }
    this.dressed = true;
    this.day.stop();
    // (the cities' floor is hard: a hit sends no ripple through it)
    this.fx.grass = !m0.city;
    this.lookKey = m.id + t.id + wx;
    this.weather = wx;
    this.lookNames = `${m.name} · ${t.name}${wx === 'clear' ? '' : ' · ' + WEATHERS[wx].name}`;
    this.dress(t, m);
    this.arena.bake(this.stage.renderer);
    this.realTurf = m.theme.pattern < 4.5;
    this.tracks.clear();
    if (this.wear) {
      this.wear.snow = this.snowy;
      this.wear.clear(this.stage.renderer);
    }
    // the cars and the ball reflect the real stadium around them (once the shaders are compiled:
    // capturing before that links every program on the spot, which stalls the load)
    if (this.warmed) this.capture();
  }
  /** a light on everything: the stage, the arena, and what the game itself keeps of it */
  private dress(t: TimeLook, m: MapLook): void {
    const wx = t.wx ?? 'clear';
    carNight.value = 1 - Math.min(1, t.day * 1.4);
    // (how bright an explosion's smoke stands at this hour)
    FX_AIR.value.setRGB(0.55, 0.57, 0.7).lerp(new THREE.Color(1.9, 1.86, 1.85), 1 - carNight.value).multiplyScalar(this.stage.lean ? 1.5 : 1);
    this.stage.setLook(t, m);
    this.arena.setLook(t, m);
    this.snowy = m.theme.frost > 0.5;
    this.wetK = !this.snowy && raining(wx) ? (wx === 'storm' ? 1 : 0.8) : 0;
    this.dayK = t.day;
    this.dropCol.setRGB(0.75, 0.8, 0.88).multiplyScalar((0.55 + 0.45 * Math.min(1, t.day * 1.5)) * 0.5);
    // the weather's sound: the rain's hiss, and the wind (a gale's howl in a blizzard, a moan under a storm)
    this.rainK = this.snowy || !raining(wx) ? 0 : wx === 'storm' ? 1 : 0.6;
    this.windK = wx === 'blizzard' || (this.snowy && wx === 'storm') ? 0.7 : wx === 'storm' ? 0.35 : this.snowy && wx === 'rain' ? 0.25 : 0;
    this.stormK = wx === 'storm' ? 1 : 0;
  }
  private rainK = 0;
  private windK = 0;
  private stormK = 0;

  private readonly wreck = new Wreck();
  // ---- the light moving through a match (daylight.ts)
  private readonly day: Daylight;
  private dayT = 0;
  private dayP = 0;
  private capT = 0;
  private legT = 0;
  /** dev/test hook: the light held at this point of the plan */
  dayAt: number | null = null;
  /** how far through the match it is: the rules' clock, so everyone in it is at the same point */
  private dayGoal(): number {
    if (this.dayAt !== null) return this.dayAt;
    const w = this.world;
    // (free play has no clock: a leg of the day every four minutes, one after another)
    if (w.opts.freeplay) return Math.min(1, (this.time - this.legT) / 240);
    return w.overtime || w.phase === 'end' ? 1 : THREE.MathUtils.clamp(1 - w.clock / Math.max(1, w.opts.minutes * 60), 0, 1);
  }
  private dayStep(dt: number): void {
    const d = this.day;
    const live = this.mode !== 'attract' && !this.inStudio && !this.inGarage && this.dressed;
    if (!live) {
      if (!d.on) return;
      // (out of the match: the light as it's set, standing still)
      this.lookKey = '';
      this.setLook(...this.lookArgs);
      return;
    }
    const P = this.plan, id = this.stage.map.id;
    if (!d.on) {
      if (!this.warmed || !planMoves(P) || this.lookKey !== id + P.t0 + P.w0 || !Daylight.ready(id, P)) return;
      if (this.world.opts.freeplay) this.legT = this.time;
      this.dayP = this.dayGoal();
      this.stage.quiet = true;
      d.begin(id, P, this.dayP, (t, m) => this.dress(t, m));
      this.stage.quiet = false;
      this.arena.bake(this.stage.renderer);
      this.weather = d.front > 0.5 ? P.w1 : P.w0;
      this.carSky();
      this.dayT = 0;
      // (the first round of reflections as soon as it's begun: till it's in, the ones it started with)
      this.capT = 9;
      return;
    }
    this.dayT += dt;
    if (this.dayT < (this.stage.lean ? 0.12 : 0.05)) return;
    // (the clock can jump, for a guest joining or a goal in the last second: the light never does)
    const goal = this.dayGoal(), most = this.dayAt !== null ? 1 : this.dayT * 0.025;
    this.capT += this.dayT;
    this.dayT = 0;
    const was = this.dayP;
    this.dayP += THREE.MathUtils.clamp(goal - this.dayP, -most, most);
    if (Math.abs(this.dayP - was) > 1e-6) {
      d.set(this.dayP);
      this.arena.bake(this.stage.renderer);
      this.carSky();
      const wx = d.front > 0.5 ? P.w1 : P.w0;
      if (wx !== this.weather) {
        this.weather = wx;
        this.boardNews([[wx === 'clear' ? 'SKIES CLEARING' : `${WEATHERS[wx].name.toUpperCase()} MOVING IN`, BOARD.gold]]);
      }
    }
    if (this.world.opts.freeplay && this.dayAt === null && this.dayP > 0.9999) {
      // (the next leg of the day, from where this one ended)
      this.plan = rollPlan(id, asTimePick(this.lookArgs[1]), asPick(this.lookArgs[2]), Math.random, P.t1, P.w1);
      this.lookKey = '';
      this.setLook(...this.lookArgs);
    }
  }
  /** what's kept out of the reflections: the cars, the ball, the effects, what flies about */
  private readonly unseen = (): THREE.Object3D[] => {
    const hide: THREE.Object3D[] = [...this.views.map((v) => v.group), this.ball.mesh, this.ball.glow, this.ball.shadow, this.ball.marker, this.fx.group, this.gfx.group, this.ribbonBatch.mesh, ...this.arena.movers];
    if (this.showcase) hide.push(this.showcase.group);
    return hide;
  };
  /** the stadium captured into the reflections of the cars and the ball */
  private capture(): void {
    const hide = this.unseen();
    // (the city's wet deck mirrors the towers: captured first, so what the cars reflect has it too)
    WORLD_U.uCityOn.value = 0;
    if (this.stage.map.mirror) {
      WORLD_U.uCity.value = this.stage.captureMirror([...hide, ...this.arena.mirrorHides]);
      WORLD_U.uCityOn.value = 1;
    }
    this.mirrorOf(this.stage.captureEnv(hide));
    this.carSky();
  }
  /** the cars and the ball reflect this */
  private mirrorOf(env: THREE.Texture | null): void {
    this.reflect = env;
    for (const v of this.views) v.setEnv(this.reflect);
    this.showcase?.setEnv(this.reflect);
    const bm = this.ball.mesh.material as THREE.MeshStandardMaterial;
    bm.envMap = this.reflect;
    bm.needsUpdate = true;
  }
  /** what the cars' clear coat mirrors: the capture, and the sky and the turf in this light */
  private carSky(): void {
    const t = this.stage.look, c = CAR_SKY;
    c.uCarCube.value = this.stage.raw;
    c.uCarOn.value = this.stage.raw ? 1 : 0;
    c.uSkyUp.value.setRGB(...t.zenith);
    c.uSkyLow.value.setRGB(...t.horizon);
    const lit = 0.25 + 0.75 * t.day;
    c.uTurf.value.setRGB(0.045 * lit, 0.085 * lit, 0.022 * lit);
  }
  private reflect: THREE.Texture | null = null;
  private warmed = false;
  private lookKey = '';
  /** some arena is up */
  private dressed = false;
  private lookArgs: [string | undefined, string | undefined, string | undefined] = [undefined, undefined, undefined];
  private lastReset: number[] = Array(8).fill(-9);

  /** build cars for a roster */
  /** what's tracked of your car this match (null: not a match that counts) */
  private track: Tracker | null = null;

  private setup(roster: Player[], authority: boolean): void {
    this.endParty();
    this.track = this.mode === 'offline' || this.mode === 'host' || this.mode === 'guest' ? new Tracker() : null;
    for (const v of this.views) this.field.remove(v.group);
    this.views = [];
    this.world = new World();
    this.world.authority = authority;
    this.bots.clear();
    this.prev = [];
    this.visOff = [];
    roster.forEach((p, i) => {
      this.world.addCar(p);
      const v = new CarView(p.team, p.color, this.mode === 'host' || this.mode === 'guest' ? p.name : undefined, p.paint);
      v.setEnv(this.reflect);
      this.views.push(v);
      this.field.add(v.group);
      if (p.bot && authority) this.bots.set(i, new Bot(i, p.skill));
      this.prev.push({ p: new V3(), q: new THREE.Quaternion() });
      this.visOff.push({ p: new V3(), q: new THREE.Quaternion() });
    });
    this.owners = roster.map((p) => p.owner);
    this.acks = roster.map(() => 0);
    this.frames = [];
    this.lastPhase = '';
    if (this.mode !== 'attract') void this.warmMatch();
  }

  /** a throwaway set of effects, kept for warming each match's programs */
  private warmKit: { g: THREE.Group; fx: FX } | null = null;
  /**
   * A match's own programs compiled on the GPU's threads before they're first drawn: its cars' paints
   * and the effects (a goal's explosion and flares, a demolition) under this match's sky and fog. A
   * program is keyed by the fog too, so what the menu warmed doesn't always fit: without this the
   * first goal compiled its flares on the spot, a hitch of a tenth of a second or more on a Chromebook.
   * The effects stay alive in the kit (never drawn) until the next match: a program is freed once the
   * last material using it is disposed, so each goal's flares, gone half a second later, compiled
   * their program all over again at the next goal.
   */
  private async warmMatch(): Promise<void> {
    if (!this.warmKit) {
      const g = new THREE.Group();
      const fx = new FX();
      g.add(fx.group);
      this.warmKit = { g, fx };
    }
    const { g, fx } = this.warmKit;
    // (the last match's set burns out first)
    for (let k = 0; k < 200; k++) fx.update(0.05);
    for (let boom = 0; boom < 16; boom++) fx.preview((boom % 4) * 400, Math.floor(boom / 4) * 400, 300, boom % 2, boom, 0.3);
    fx.goal(0, 0, 300, 0);
    fx.demo(0, 0, 100);
    for (let k = 0; k < 3; k++) fx.update(0.016);
    try {
      this.stage.leanNow();
      await this.stage.compile(g, this.stage.scene);
      await this.stage.compile(this.field, this.stage.scene);
      // (and drawn once each, so nothing's first time comes in the middle of play)
      if (this.stage.lean) this.stage.drawOnce(this.field, g);
    } catch (e) {
      console.warn('[boost] match compile', e);
    }
  }

  private botRoster(size: number, skill: number, withMe: boolean): Player[] {
    const names = ['Blaze', 'Nova', 'Vortex', 'Comet', 'Torque', 'Rook', 'Jinx', 'Sundown', 'Echo', 'Maverick', 'Pulse', 'Sizzle', 'Turbo', 'Halo'];
    const r: Player[] = [];
    let n = Math.floor(Math.random() * names.length);
    if (withMe) r.push({ name: this.ui.profile.name, team: 0, bot: false, skill: 1, color: this.ui.carColor(), paint: this.ui.carPaint(), rt: myRatings(), owner: 'local' });
    for (const team of [0, 1] as Team[]) {
      const have = r.filter((p) => p.team === team).length;
      for (let k = have; k < size; k++) r.push({ name: names[n++ % names.length], team, bot: true, skill, color: botLoadout(n, k), owner: 'bot' });
    }
    return r;
  }

  /** the Chromebook key strip is up for this match (every match, until its ✕ or H) */
  private keysMatch = false;
  private endKeys(): void {
    this.keysMatch = false;
    this.ui.keys(false);
  }

  attract(): void {
    this.endKeys();
    this.leaveNet();
    if (this.showcase) {
      this.field.remove(this.showcase.group);
      this.showcase = null;
    }
    this.mode = 'attract';
    this.me = -1;
    this.tvSnap = true;
    if (!this.lobby && !this.inStudio) this.myLook();
    this.setup(this.botRoster(2, 0.75, false), true);
    this.world.start({ minutes: 99, freeplay: false });
    this.world.phaseT = 0.5;
    this.ui.showHud(false);
    this.ui.showLobby(false);
    this.ui.showMenu(true);
    this.controls.enabled = false;
    // the showroom: your car on the turntable behind the menu
    this.hero = true;
    this.buildShowcase();
  }

  playOffline(size: number, skill: number, minutes: number, mode: GameMode = 'soccar'): void {
    this.offlineOpts = { size, skill, minutes, mode };
    this.mode = 'offline';
    // (Random weather: a fresh roll for every match)
    this.reroll(this.q.get('map') ?? this.ui.profile.map);
    if (!this.inStudio) this.myLook();
    this.setup(this.botRoster(size, skill, true), true);
    this.me = 0;
    this.pilot = import.meta.env.DEV && this.q.get('pilot') ? new Bot(0, 0.8) : null;
    // (a fresh seed each match: kickoff spots and Heatseeker's serves differ from game to game)
    this.world.seed = (Math.random() * 1e9) | 0;
    this.world.start({ minutes, mode, mut: asMut(this.ui.profile.mut) }, this.q.get('intro') === '0' ? 0 : INTRO);
    this.enterMatch();
  }

  freeplay(): void {
    this.mode = 'freeplay';
    this.reroll(this.q.get('map') ?? this.ui.profile.map);
    if (!this.inStudio) this.myLook();
    this.setup([{ name: this.ui.profile.name, team: 0, bot: false, skill: 1, color: this.ui.carColor(), paint: this.ui.carPaint(), rt: myRatings(), owner: 'local' }], true);
    this.me = 0;
    this.world.start({ freeplay: true, unlimitedBoost: true });
    this.world.placeBall(0, 600, BALL.REST_Z);
    this.enterMatch();
    this.ui.tip(`Unlimited boost · ${keyName(this.ui.profile.binds.reset[0]) || 'Enter'} resets the ball`);
  }

  /** a match is on screen with no menu over it: the pointer belongs to the game */
  private wantsLock(): boolean {
    return this.mode !== 'attract' && !this.paused && !this.ui.menuOpen();
  }
  /** a mouse to lock (not a touch screen) */
  private readonly canLock = 'requestPointerLock' in HTMLElement.prototype && matchMedia('(pointer: fine)').matches;
  private lockLostAt = -1e9;
  private lockPointer(): void {
    const c = this.stage.renderer.domElement;
    if (!this.canLock || document.pointerLockElement === c) return;
    try {
      // (unadjusted movement isn't needed: the mouse doesn't steer; a refusal is just a free pointer)
      const r = c.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {});
    } catch {
      /* refused */
    }
  }
  private unlockPointer(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** where the ball will land: a copy of it run ahead (off the walls and the ceiling too) to its first
   * touch of the floor. Shown while it's up in the air, in a match (the player's setting) */
  /** dev mode on or off (the passcode), kept on this computer; nothing on screen says so */
  private setDev(on: boolean): void {
    this.dev = on;
    try {
      localStorage.setItem('boostball.dev', on ? '1' : '0');
    } catch {
      /* private window: on for this visit only */
    }
    this.syncDev();
  }

  /** which cars are dev cars. Yours when dev mode's on, in any match; online, the host runs every car,
   * so a guest's dev mode is sent to the host (a 'dev' message), which makes that guest's car a dev car
   * in the match it runs, and the guest's own machine predicts it the same way */
  private devGuests = new Set<string>();
  private sentDev: boolean | null = null;
  private syncDev(): void {
    const w = this.world;
    // (a guest tells the host whenever its dev mode changes, and once on joining)
    if (this.guest && this.lobby && this.sentDev !== this.dev) {
      this.sentDev = this.dev;
      this.guest.send({ t: 'dev', on: this.dev });
    }
    const want: number[] = [];
    if (this.dev && this.me >= 0 && (this.mode === 'offline' || this.mode === 'freeplay' || this.mode === 'host' || this.mode === 'guest')) want.push(this.me);
    if (this.mode === 'host') this.owners.forEach((o, i) => { if (this.devGuests.has(o) && !want.includes(i)) want.push(i); });
    if (want.length === w.devCars.size && want.every((i) => w.devCars.has(i))) return;
    w.devCars.clear();
    for (const i of want) w.devCars.add(i);
  }

  /** the ring under the ball while it's up (it follows the ball; the profile can turn it off) */
  private landMarker(dt: number): void {
    const on = this.ui.profile.landing !== false && this.mode !== 'attract' && this.ball.mesh.visible && this.world.phase === 'play';
    this.ball.mark(on, dt);
  }

  /** what the tyres and the ball leave on the turf: every wheel down on the pitch lays the blades flat
   * the way it rolls, a wheel going sideways (a powerslide, a hard turn) tears a scuff into it, the
   * ball rolling flattens a wider track, and the jets blow the grass back behind a boosting car */
  private scuff(dt: number): void {
    const w = this.world;
    const wear = this.wear;
    const tk = this.tracks;
    const now = this.time;
    const ok = !this.paused && w.phase !== 'replay' && !(this.inGarage);
    const p = new THREE.Vector3();
    for (let i = 0; i < w.cars.length; i++) {
      const c = w.cars[i];
      const v = this.views[i];
      const prev = (this.wheelPrev[i] ??= []);
      if (!ok || !c.alive || !v || !v.group.visible) {
        prev.length = 0;
        if (i < 8) for (let k = 0; k < 4; k++) tk.lift(i * 4 + k, now);
        continue;
      }
      const sp = c.vel.len();
      const lat = Math.abs(c.vel.dot(c.rot.l));
      // sideways: from a hard carve up to a full powerslide (the handbrake at speed is always a mark)
      let skid = THREE.MathUtils.smoothstep(lat, 450, 1200);
      if (c.handbrake > 0.5 && sp > 600) skid = Math.max(skid, 0.4 + 0.6 * THREE.MathUtils.smoothstep(sp, 600, 1500));
      // and spinning up from a standstill on full throttle
      const fwd = c.vel.dot(c.rot.f);
      if (c.input.throttle > 0.9 && Math.abs(fwd) < 350 && c.onGround) skid = Math.max(skid, 0.15);
      const flat = THREE.MathUtils.smoothstep(sp, 60, 700) * 0.9;
      for (let k = 0; k < 4; k++) {
        v.wheelGround(k, p);
        const last = prev[k];
        const down = c.wheelContact[k] && p.z < 30;
        if (down && last && last.distanceToSquared(p) < 400 * 400) {
          // (the back wheels bite harder in a slide)
          // (the blades the wheel runs over: laid flat, torn short by a slide)
          wear?.add({ ax: last.x, ay: last.y, bx: p.x, by: p.y, hw: 10, skid: skid * SLIDE_MARK * (v.frontWheel(k) ? 0.6 : 1), flat });
        }
        // (rolling straight the front wheels' tracks lie under the back ones')
        if (i < 8) {
          if (down && (skid > 0.05 || !v.frontWheel(k))) tk.lay(i * 4 + k, p.x, p.y, 7.5, sp > 60 ? skid * (v.frontWheel(k) ? 0.7 : 1) : 0, now);
          else tk.lift(i * 4 + k, now);
        }
        if (down) (prev[k] ??= new THREE.Vector3()).copy(p);
        else prev[k] = undefined as unknown as THREE.Vector3;
      }
      // in the snow: a spray thrown up off the back wheels, a wave of it in a slide
      if (this.snowy && c.onGround && v.group.position.z < 60 && sp > 500) {
        // (Chromebook mode: half as many puffs: they're big soft sprites, right in front of the camera)
        const k = (THREE.MathUtils.smoothstep(sp, 500, 2000) * 0.5 + skid * 0.9) * (this.stage.lean ? 0.5 : 1);
        const q = v.group.quaternion;
        for (const sy of [-1, 1]) {
          if (Math.random() > k) continue;
          const o = SPRAY_O.set(-36, sy * 34, -12).applyQuaternion(q).add(v.group.position);
          const back = SPRAY_B.set(-1, sy * 0.4 * skid, 0).applyQuaternion(q);
          const vv = 120 + sp * 0.12;
          this.fx.smoke({ x: o.x, y: o.y, z: o.z, vx: back.x * vv + c.vel.x * 0.3, vy: back.y * vv + c.vel.y * 0.3, vz: 90 + Math.random() * 160 + skid * 120, r: 0.9, g: 0.93, b: 0.98, life: 0.7 + Math.random() * 0.5 + skid * 0.4, size: 34 + skid * 30, grow: 110 + skid * 90, drag: 2.4, grav: 180 });
        }
      }
      // in the wet: a rooster tail of spray off every wheel, a mist hanging behind and drops flung
      // back and up (more the faster, a sheet of it in a slide)
      if (this.wetK > 0 && c.onGround && v.group.position.z < 60 && sp > 350 && Math.abs(c.pos.x) < 4096 && Math.abs(c.pos.y) < 5120) {
        const lean = this.stage.lean;
        const k = (THREE.MathUtils.smoothstep(sp, 350, 2000) * 0.7 + skid * 0.6) * this.wetK * (lean ? 0.45 : 1);
        const q = v.group.quaternion;
        const lit = 0.5 + 0.35 * Math.min(1, this.dayK * 1.5);
        for (const sy of [-1, 1]) {
          if (Math.random() > k) continue;
          const o = SPRAY_O.set(-38, sy * 36, -14).applyQuaternion(q).add(v.group.position);
          const back = SPRAY_B.set(-1, sy * 0.25 + sy * 0.4 * skid, 0).applyQuaternion(q);
          const vv = 90 + sp * 0.1;
          this.fx.smoke({ x: o.x, y: o.y, z: o.z, vx: back.x * vv + c.vel.x * 0.35, vy: back.y * vv + c.vel.y * 0.35, vz: 60 + Math.random() * 90, r: 0.6 * lit, g: 0.64 * lit, b: 0.7 * lit, life: 0.3 + Math.random() * 0.25 + skid * 0.25, size: 15 + skid * 18 + sp * 0.004, grow: 80 + sp * 0.03, drag: 3, grav: 160 });
          if (!lean) for (let d = 0; d < 2; d++) {
            const dv = 200 + Math.random() * 250 + sp * 0.08;
            const bx = back.x + (Math.random() - 0.5) * 0.5, by = back.y + (Math.random() - 0.5) * 0.5;
            this.fx.streak(o.x, o.y, o.z + 4, bx * dv + c.vel.x * 0.5, by * dv + c.vel.y * 0.5, 120 + Math.random() * 260, this.dropCol, 0.35 + Math.random() * 0.2, 0.02, 1.2, 900);
          }
        }
      }
      // on grass: a slide tears the turf up off the back wheels, clods of soil and shreds of grass
      // thrown out behind and to the outside of the slide
      if (!this.snowy && this.realTurf && c.onGround && v.group.position.z < 40 && sp > 700 && skid > 0.6 && Math.abs(c.pos.x) < 4096 && Math.abs(c.pos.y) < 5120) {
        const lean = this.stage.lean;
        const q = v.group.quaternion;
        const side = Math.sign(c.vel.dot(c.rot.l)) || 1;
        for (const sy of [-1, 1]) {
          if (Math.random() > skid * (lean ? 0.12 : 0.25)) continue;
          const o = SPRAY_O.set(-36, sy * 34, -14).applyQuaternion(q).add(v.group.position);
          const n = lean ? 1 : 2;
          for (let k = 0; k < n; k++) {
            const back = SPRAY_B.set(-0.6 - Math.random() * 0.5, (Math.random() - 0.5) * 0.8 - side * 0.5, 0).applyQuaternion(q);
            const vv = 180 + Math.random() * 260 + sp * 0.08;
            const soil = Math.random() < 0.55;
            const dk = 0.7 + Math.random() * 0.5;
            this.fx.smoke({ x: o.x, y: o.y, z: o.z, vx: back.x * vv + c.vel.x * 0.25, vy: back.y * vv + c.vel.y * 0.25, vz: 160 + Math.random() * 260, r: (soil ? 0.2 : 0.1) * dk, g: (soil ? 0.14 : 0.22) * dk, b: (soil ? 0.08 : 0.05) * dk, life: 0.55 + Math.random() * 0.35, size: soil ? 4 + Math.random() * 4 : 3 + Math.random() * 3, grow: 0, drag: 0.6, grav: 980, sh: soil ? SH.SHARD : SH.PETAL });
          }
        }
      }
      // the jets: a fan of grass blown flat behind a car boosting along the ground
      if (c.boosting && c.onGround && v.group.position.z < 60) {
        const q = v.group.quaternion;
        const a = new THREE.Vector3(-60, 0, 0).applyQuaternion(q).add(v.group.position);
        const b = new THREE.Vector3(-230, 0, 0).applyQuaternion(q).add(v.group.position);
        wear?.add({ ax: a.x, ay: a.y, bx: b.x, by: b.y, hw: 46, skid: 0, flat: 0.55 });
      }
    }
    const bp = this.ball.mesh.visible ? this.ball.mesh.position : null;
    // in the wet: the ball landing throws up a ring of spray
    if (this.wetK > 0 && bp) {
      const bv = this.world.ball.vel;
      if (this.ballVz < -350 && bv.z > 0 && bp.z < 140 && Math.abs(bp.x) < 4000 && Math.abs(bp.y) < 5000) {
        const p = Math.min(1, -this.ballVz / 1800);
        const lit = 0.5 + 0.35 * Math.min(1, this.dayK * 1.5);
        const n = this.stage.lean ? 4 : 10;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
          const sv = 250 + Math.random() * 350 * p;
          this.fx.streak(bp.x + Math.cos(a) * 60, bp.y + Math.sin(a) * 60, 6, Math.cos(a) * sv + bv.x * 0.2, Math.sin(a) * sv + bv.y * 0.2, 200 + Math.random() * 400 * p, this.dropCol, 0.4 + Math.random() * 0.25, 0.022, 1.0, 900);
          if (i % 2 === 0) this.fx.smoke({ x: bp.x + Math.cos(a) * 70, y: bp.y + Math.sin(a) * 70, z: 10, vx: Math.cos(a) * sv * 0.4, vy: Math.sin(a) * sv * 0.4, vz: 40 + 80 * p, r: 0.78 * lit, g: 0.82 * lit, b: 0.88 * lit, life: 0.6 + Math.random() * 0.3, size: 30 + 30 * p, grow: 80, drag: 2.5, grav: 60 });
        }
      }
      this.ballVz = bv.z;
    }
    if (ok && bp && bp.z < 110) {
      if (this.ballPrev && this.ballPrev.distanceToSquared(bp) < 600 * 600 && this.ballPrev.distanceToSquared(bp) > 1) wear?.add({ ax: this.ballPrev.x, ay: this.ballPrev.y, bx: bp.x, by: bp.y, hw: 34, skid: 0, flat: 0.7 });
      (this.ballPrev ??= new THREE.Vector3()).copy(bp);
    } else this.ballPrev = null;
    wear?.update(this.stage.renderer, dt);
    tk.update(now, { deck: this.realTurf ? 0 : this.stage.map.city ? 1 : 2, snow: this.snowy ? 1 : 0 });
  }

  private enterMatch(): void {
    // (out of the showroom's sunset, into the match's own arena)
    if (this.inStudio) this.setStudio(false);
    this.paused = false;
    this.lobbyGarage = false;
    // (a new match: the boards start with nothing but the score)
    this.boardFeed = [];
    this.boardT = 0;
    if (this.showcase) {
      this.field.remove(this.showcase.group);
      this.showcase = null;
    }
    this.ui.showMenu(false);
    this.ui.showLobby(false);
    this.ui.showHud(true);
    if (this.world.heatOn) this.keeperUntil = this.time + 9;
    this.seenKeeper = -2;
    // (a random roll: say what came up)
    // (not where the look round the arena says it)
    const said = this.world.phaseT <= 3.01 && (this.pickNow === 'random' || this.pickNow === 'dynamic') && !this.stage.map.still ? `Weather: ${WEATHERS[this.weather].name}` : '';
    const mt = mutText(this.world.opts.mut);
    if (mt) this.ui.toast(`${said ? said + ' · ' : ''}${this.world.heatOn ? 'Heatseeker · ' : ''}${mt}`, 3600);
    else if (this.world.heatOn) this.ui.toast(`${said ? said + ' · ' : ''}Heatseeker · unlimited boost. Every touch sends the ball at the other goal, faster each time it turns round. Off the backboard, it comes back.`, 5200);
    else if (said) this.ui.toast(said, 2600);
    this.ui.hideEnd();
    // (a fresh pitch for every match)
    this.wear?.clear(this.stage.renderer);
    this.tracks.clear();
    this.wheelPrev = [];
    this.ballPrev = null;
    this.ui.pause(false);
    this.ui.tip('');
    this.controls.enabled = true;
    const c = this.world.cars[this.me];
    if (c) this.cam.snap(this.camTarget());
    this.audio.unlock();
    // (the click that started the match counts as the click into the game)
    this.lockPointer();
    // (Chromebook mode only: the main keys along the bottom at every kickoff, until put away)
    this.keysMatch = chromebook();
    this.ui.keys(this.keysMatch, this.controls.lastPad, () => this.endKeys());
  }

  // ------------------------------------------------------------------ UI wiring
  private wireUI(): void {
    const ui = this.ui;
    ui.onClick = () => this.audio.ui();
    ui.onCaptureStart = () => (this.controls.onCapture = (kind, code) => this.ui.bindTo(kind, code));
    ui.onCaptureEnd = () => (this.controls.onCapture = null);
    ui.onPlay = (size, skill, minutes, mode) => this.playOffline(size, skill, minutes, mode);
    ui.onFreeplay = () => this.freeplay();
    ui.onHost = () => this.hostLobby();
    ui.onJoin = (code) => this.joinLobby(code);
    this.lobbies.onChange = () => this.ui.openBoard(this.lobbies.n, this.lobbies.list);
    ui.onProfile = (p) => {
      this.applyProfile(p);
      if (this.showcase) this.buildShowcase();
      // (in a lobby: everyone sees the new name and car)
      this.syncMe();
    };
    ui.onLobbyGarage = () => {
      if (!this.lobby || this.lobby.inMatch) return;
      this.ui.showLobby(false);
      // (showing the menu lands on its main screen: the flag goes up after, so that isn't taken as Back)
      this.ui.showMenu(true);
      this.lobbyGarage = true;
      this.hero = false;
      this.ui.screen('s-garage');
      // (the garage opens on the car for the team you're on)
      this.ui.setBuildTeam(this.ui.lobbyTeam);
      this.buildShowcase();
    };
    ui.onPreview = (w) => {
      this.previewTrail = w === 'trail';
      if (w === 'boom' && this.showcase) {
        // (on the far side of the car from the camera: the showroom's or the orbiting garage's)
        const a = this.hero ? (this.inStudio ? -Math.PI / 2 - 0.2 : -0.75) + Math.sin(this.time * 0.13) * 0.08 : this.time * 0.35;
        this.gfx.preview(-Math.cos(a) * 760, -Math.sin(a) * 760, 200, 0, this.ui.profile.boom, 0.42);
      }
    };
    ui.onShowBoost = (on) => (this.showBoost = on);
    ui.onScreen = (id) => {
      if (this.lobbyGarage) {
        if (id !== 's-garage') this.closeLobbyGarage();
        return;
      }
      if (this.mode !== 'attract') return;
      this.previewTrail = id === 's-garage' && this.ui.gTab === 'trail';
      // (every menu screen stands your car in the showroom; the garage walks round it)
      this.hero = id !== 's-garage';
      if (!this.showcase || id === 's-garage' || id === 's-name') this.buildShowcase();
    };
    ui.onResume = () => this.setPause(false);
    ui.onLeave = () => this.leaveMatch();
    // (closing the tab in the middle of a rated match counts the same as leaving it)
    window.addEventListener('pagehide', () => {
      this.abandon();
      // (the host's tab closing: the guests told at once, not left trying to reconnect)
      this.host?.broadcast({ t: 'bye' });
    });
    ui.onAgain = () => {
      if (this.mode === 'offline') this.playOffline(this.offlineOpts.size, this.offlineOpts.skill, this.offlineOpts.minutes, this.offlineOpts.mode);
      else if (this.mode === 'host') this.backToLobby();
    };
    ui.onLobbyTeam = (team) => {
      if (this.host && this.lobby) {
        const me = this.lobby.players.find((p) => p.id === 'host');
        if (me) me.team = team;
        this.pushLobby();
      } else this.guest?.send({ t: 'team', team });
    };
    ui.onKeeper = (car) => this.pickKeeper(car);
    ui.onLobbyOpt = (o) => {
      if (!this.host || !this.lobby) return;
      Object.assign(this.lobby, o);
      if (o.weather || o.time || o.map) {
        // (what the lobby stands under is how the next match would begin)
        this.reroll(this.lobby.map, asTimePick(this.lobby.time), asPick(this.lobby.weather));
        this.lobby.plan = this.plan;
        this.lobby.rolled = this.plan.w0;
      }
      if (o.map || o.time || o.weather) this.lobbyLook(this.lobby);
      this.pushLobby();
    };
    ui.onLobbyKick = (id) => {
      // (a kicked player's key is forgotten: no coming back by reconnecting)
      const t = this.toks.get(id);
      if (t) this.away.delete(t);
      this.toks.delete(id);
      this.host?.kick(id);
    };
    ui.onLobbyStart = () => this.startOnline();
    ui.onLobbyLeave = () => this.attract();
    ui.onChat = (text) => {
      const from = this.ui.profile.name;
      if (this.host) {
        this.host.broadcast({ t: 'chat', from, text });
        this.ui.chat(from, text);
      } else this.guest?.send({ t: 'chat', from, text });
    };
  }

  /** quick chat, with no menu on screen: the first press picks a category (-1: none), the second a line */
  private qcCat = -1;
  private qcT = 0;
  private quickChat(k: number): void {
    if (this.me < 0) return;
    if (this.qcCat < 0 || this.time > this.qcT) {
      this.qcCat = k;
      this.qcT = this.time + 2.5;
      return;
    }
    const text = QUICK_CHAT[this.qcCat][k];
    this.qcCat = -1;
    // (a few seconds between lines, as the real one limits spam)
    if (this.time < this.qcNext) return;
    this.qcNext = this.time + 1.2;
    const team = this.world.players[this.me]?.team ?? -1;
    if (this.host || this.guest) this.ui.onChat(text);
    else this.ui.feed(`${this.ui.profile.name}: ${text}`, team);
  }
  private qcNext = 0;

  private action(a: 'ballcam' | 'pause' | 'board' | 'boardUp' | 'skip' | 'skipReplay' | 'chat1' | 'chat2' | 'chat3' | 'chat4' | 'keeper'): void {
    if (this.partyEnd && (a === 'skip' || a === 'pause')) return this.partyEnd();
    // Esc / Options closes the controls screen first
    if (a === 'pause' && this.ui.bindsOpen()) {
      this.ui.root.querySelector<HTMLElement>('#b-done')!.click();
      return;
    }
    if (this.mode === 'attract') return;
    if (a.startsWith('chat')) return this.quickChat(Number(a.slice(4)) - 1);
    // Heatseeker: the keeper's spot to the next car on your team
    if (a === 'keeper') {
      if (this.world.heatOn && this.me >= 0 && this.inMatch() && !this.paused) this.cycleKeeper();
      return;
    }
    if (a === 'ballcam') {
      this.cam.ballCam = !this.cam.ballCam;
      this.ui.profile.ballCam = this.cam.ballCam;
      this.ui.cam(this.cam.ballCam);
    } else if (a === 'pause') this.setPause(!this.paused);
    else if (a === 'board') {
      this.boardOpen = true;
      this.showBoard();
    } else if (a === 'boardUp') {
      this.boardOpen = false;
      this.ui.board(false);
    } else if (a === 'skip') {
      if (this.mode === 'freeplay') {
        this.world.placeBall(0, 0, BALL.REST_Z);
        this.world.phase = 'play';
      } else if (this.world.phase === 'replay') this.voteSkip();
    } else if (a === 'skipReplay' && this.mode !== 'freeplay' && this.world.phase === 'replay') this.voteSkip();
  }

  /** the replay skips once every human in the match has asked (alone, that's at once) */
  private voteSkip(): void {
    if (this.mode === 'guest') {
      if (!this.skipVotes.has('me')) {
        this.skipVotes.add('me');
        this.guest?.send({ t: 'skip' });
        this.ui.skipVotes(-1, 0, this.controls.lastPad);
      }
      return;
    }
    this.hostSkip(this.mode === 'host' ? 'host' : 'local');
  }
  private hostSkip(id: string): void {
    const w = this.world;
    if (w.phase !== 'replay') return;
    this.skipVotes.add(id);
    const humans = new Set(this.owners.filter((o) => o === 'local' || o === 'host' || (this.host?.guests.has(o) ?? false)));
    const n = [...this.skipVotes].filter((v) => humans.has(v)).length;
    const of = Math.max(1, humans.size);
    if (n >= of) w.phaseT = Math.min(w.phaseT, 0.05);
    this.ui.skipVotes(n, of, this.controls.lastPad, this.skipVotes.has(this.mode === 'host' ? 'host' : 'local'));
    this.host?.broadcast({ t: 'skipv', n, of });
  }

  private showBoard(): void {
    const w = this.world;
    const pings = this.owners.map((o) => (o === 'local' || o === 'host' ? 0 : (this.host?.guests.get(o)?.ping ?? this.lobby?.players.find((p) => p.id === o)?.ping ?? 0)));
    this.ui.board(
      true,
      w.players.map((p, i) => ({ name: p.name, team: p.team, st: w.stats[i], me: i === this.me, ping: pings[i] })),
      w.score,
    );
  }

  private setPause(v: boolean): void {
    if (this.mode === 'attract') return;
    // (Esc while locked frees the pointer, which pauses; the same Esc arriving as a key straight
    // after must not unpause again)
    if (!v && performance.now() - this.lockLostAt < 400) return;
    this.paused = v;
    this.ui.pause(v);
    this.controls.enabled = !v;
    if (!v && this.keysMatch) this.ui.keys(true, this.controls.lastPad, () => this.endKeys());
    if (v) this.unlockPointer();
    else this.lockPointer();
  }

  /** leaving a rated match still on (a minute or more in): it counts, as a loss */
  private abandon(): void {
    const w = this.world;
    const tr = this.track;
    this.track = null;
    if (!tr || tr.t < 60 || this.me < 0 || !w.players[this.me] || w.phase === 'end') return;
    if (this.mode !== 'offline' && this.mode !== 'host' && this.mode !== 'guest') return;
    record(analyse(w, this.me, tr, this.mode !== 'offline', false, true), tr);
    this.ui.career();
  }

  private leaveMatch(): void {
    this.abandon();
    this.ui.pause(false);
    this.ui.hideEnd();
    this.attract();
  }

  // ------------------------------------------------------------------ online: host
  private hostLobby(): void {
    this.leaveNet();
    this.ui.onlineMsg('Opening a lobby…');
    const h = (this.host = new Host());
    this.myId = 'host';
    this.devGuests.clear();
    this.toks.clear();
    this.away.clear();
    h.onError = (e) => {
      if (e === 'taken') {
        h.close();
        this.host = null;
        this.hostLobby();
      } else if (!this.lobby) this.ui.onlineMsg('Could not open a lobby (' + e + '). Try again in a moment.');
      else this.ui.toast('Lobby server trouble: ' + e);
    };
    h.onOpen = () => {
      this.lobby = {
        code: h.code,
        players: [{ id: 'host', name: this.ui.profile.name, team: 0, color: this.ui.carColor(), paint: this.ui.carPaint(), alt: this.myAlt(), rt: myRatings(), bot: false, skill: 1, ping: 0 }],
        size: 2,
        minutes: 5,
        mode: this.ui.lastMode,
        bots: 'none',
        botSkill: 0.55,
        inMatch: false,
        map: this.ui.profile.map,
        time: this.ui.profile.time,
        weather: this.ui.profile.weather,
        rolled: this.plan.w0,
      };
      this.ui.onlineMsg('');
      this.ui.showMenu(false);
      this.ui.showLobby(true);
      this.ui.chat('Lobby', `Room ${h.code} is open. Share the code or the invite link.`);
      this.pushLobby();
      history.replaceState(null, '', `?join=${h.code}`);
    };
    h.onCtl = (from, m) => this.hostCtl(from, m);
    h.onLeave = (id) => {
      if (!this.lobby) return;
      const p = this.lobby.players.find((x) => x.id === id);
      this.lobby.players = this.lobby.players.filter((x) => x.id !== id);
      this.devGuests.delete(id);
      // (kept a while: a dropped line that comes back gets its team, and its car mid-match, back)
      const tok = this.toks.get(id);
      this.toks.delete(id);
      if (tok && p) console.info(`[net] ${p.name} dropped out: their place is kept`);
      if (tok && p) this.away.set(tok, { team: p.team, car: this.mode === 'host' && this.lobby.inMatch ? this.owners.indexOf(id) : -1, at: performance.now() });
      if (p) {
        this.ui.chat('Lobby', `${p.name} left.`);
        this.host?.broadcast({ t: 'chat', from: 'Lobby', text: `${p.name} left.` });
      }
      // in a match: a bot takes the wheel
      const i = this.owners.indexOf(id);
      if (i >= 0 && this.mode === 'host') {
        if (this.lobby.bots === 'none') {
          // (a no-bots room: the car just stops; nobody drives it)
          this.owners[i] = 'gone';
          this.ui.feed(`${this.world.players[i].name} left`, -1);
        } else {
          this.owners[i] = 'bot';
          this.bots.set(i, new Bot(i, 0.6));
          this.ui.feed(`${this.world.players[i].name} left · a bot takes over`, -1);
        }
      }
      this.pushLobby();
    };
  }

  private hostCtl(from: string, m: CtlMsg): void {
    const L = this.lobby;
    if (!L || !this.host) return;
    if (m.t === 'hello') {
      const tok = typeof m.tok === 'string' && m.tok ? m.tok.slice(0, 40) : '';
      if (tok && this.rejoin(from, tok, m)) return;
      if (tok) this.toks.set(from, tok);
      const blue = L.players.filter((p) => p.team === 0).length;
      const orange = L.players.filter((p) => p.team === 1).length;
      const name = (m.name || 'Player').slice(0, 16);
      L.players.push({ id: from, name, team: blue <= orange ? 0 : 1, color: m.color, paint: Number.isFinite(m.paint) ? m.paint : undefined, alt: okAlt(m.alt), rt: okRt(m.rt), bot: false, skill: 1, ping: 0 });
      // a match on: straight into it (a bot's seat on their team, or a car of their own)
      const live = this.canJoinLive();
      this.host.send(from, { t: 'welcome', id: from, lobby: L, back: live });
      if (live) this.joinLive(from);
      this.ui.chat('Lobby', `${name} joined${live ? ' the match' : ''}.`);
      this.host.broadcast({ t: 'chat', from: 'Lobby', text: `${name} joined${live ? ' the match' : ''}.` });
      if (L.inMatch && !live) this.host.send(from, { t: 'chat', from: 'Lobby', text: 'This match is ending; you will be in the next one.' });
      this.pushLobby();
    } else if (m.t === 'team') {
      const p = L.players.find((x) => x.id === from);
      if (p) p.team = m.team;
      this.pushLobby();
    } else if (m.t === 'me') {
      const p = L.players.find((x) => x.id === from);
      if (!p) return;
      const name = (String(m.name ?? '').replace(/\s+/g, ' ').trim() || p.name).slice(0, 16);
      if (name !== p.name) {
        this.host.broadcast({ t: 'chat', from: 'Lobby', text: `${p.name} is now ${name}.` });
        this.ui.chat('Lobby', `${p.name} is now ${name}.`);
      }
      p.name = name;
      if (Number.isFinite(m.color)) p.color = m.color;
      if (Number.isFinite(m.paint)) p.paint = m.paint;
      if (okAlt(m.alt)) p.alt = okAlt(m.alt);
      if (okRt(m.rt)) p.rt = okRt(m.rt);
      this.pushLobby();
    } else if (m.t === 'skip') {
      this.hostSkip(from);
    } else if (m.t === 'dev') {
      if (m.on) this.devGuests.add(from);
      else this.devGuests.delete(from);
    } else if (m.t === 'keeper') {
      // (a guest may only pick from their own team)
      const mine = this.owners.indexOf(from);
      const team = mine >= 0 ? this.world.players[mine]?.team : undefined;
      if (team !== undefined && this.world.players[m.car]?.team === team && this.world.keepers[team] !== m.car) {
        this.world.setKeeper(team, m.car);
      }
    } else if (m.t === 'chat') {
      const p = L.players.find((x) => x.id === from);
      const text = m.text.slice(0, 120);
      this.host.broadcast({ t: 'chat', from: p?.name ?? '?', text });
      this.ui.chat(p?.name ?? '?', text);
    }
  }

  /**
   * a guest back after a dropped line (or a reload), known by their key: their place in the lobby and,
   * mid-match, their car back from the bot that was minding it. False: not someone we know.
   */
  private rejoin(from: string, tok: string, m: Extract<CtlMsg, { t: 'hello' }>): boolean {
    const L = this.lobby;
    const h = this.host;
    if (!L || !h) return false;
    const name = (m.name || 'Player').slice(0, 16);
    let back = false;
    // still listed under their old connection (the host hadn't noticed it go yet): moved to the new one
    const old = L.players.find((p) => p.id !== 'host' && p.id !== from && this.toks.get(p.id) === tok);
    if (old) {
      const was = old.id;
      this.toks.delete(was);
      h.forget(was);
      old.id = from;
      this.owners = this.owners.map((o) => (o === was ? from : o));
      if (this.devGuests.delete(was)) this.devGuests.add(from);
      back = true;
    } else {
      const a = this.away.get(tok);
      // (kept as long as the lobby is open: a dropped player is never put out of it)
      if (!a) return false;
      this.away.delete(tok);
      L.players.push({ id: from, name, team: a.team, color: m.color, paint: Number.isFinite(m.paint) ? m.paint : undefined, alt: okAlt(m.alt), rt: okRt(m.rt), bot: false, skill: 1, ping: 0 });
      // (their car, if this is still the match they dropped out of and a bot or nobody has it)
      const i = a.car;
      if (L.inMatch && this.mode === 'host' && i >= 0 && !this.world.players[i]?.bot && (this.owners[i] === 'bot' || this.owners[i] === 'gone')) {
        this.owners[i] = from;
        this.bots.delete(i);
        back = true;
      } else if (this.canJoinLive()) {
        // (their car's gone, a new match since: a seat in this one instead)
        h.send(from, { t: 'welcome', id: from, lobby: L, back: true });
        this.joinLive(from);
        this.toks.set(from, tok);
        this.ui.chat('Lobby', `${name} is back.`);
        h.broadcast({ t: 'chat', from: 'Lobby', text: `${name} is back.` });
        this.pushLobby();
        return true;
      }
    }
    this.toks.set(from, tok);
    console.info(`[net] ${name} is back${old ? ' (on a new connection)' : ''}${back && L.inMatch ? ', driving their car again' : ''}`);
    h.send(from, { t: 'welcome', id: from, lobby: L, back: back && L.inMatch });
    if (back && L.inMatch && this.mode === 'host') this.sendMatch(from);
    this.ui.chat('Lobby', `${name} is back.`);
    h.broadcast({ t: 'chat', from: 'Lobby', text: `${name} is back.` });
    if (L.inMatch && back) this.ui.feed(`${name} is back`, -1);
    this.pushLobby();
    return true;
  }

  /** whether someone joining now goes straight into the match on (not in its last seconds, and a seat free) */
  private canJoinLive(): boolean {
    const L = this.lobby;
    const w = this.world;
    if (!L?.inMatch || this.mode !== 'host' || this.lobbyIdle || w.phase === 'end') return false;
    return w.cars.length < 8 || w.players.some((p, k) => p.bot && this.owners[k] === 'bot');
  }

  /**
   * a player who joined mid-match into it: a bot's seat on their team if there's one (the teams stay as
   * even as they were), else a car of their own on their team's back line; everyone in the match told,
   * and the newcomer sent the whole match
   */
  private joinLive(id: string): void {
    const L = this.lobby;
    const h = this.host;
    const w = this.world;
    const lp = L?.players.find((p) => p.id === id);
    if (!L || !h || !lp) return;
    const look = teamLook(lp);
    const pl: Player = { name: lp.name, team: lp.team, bot: false, skill: 1, color: look.color, paint: look.paint, rt: lp.rt, owner: id };
    let i = w.players.findIndex((p, k) => p.bot && p.team === lp.team && this.owners[k] === 'bot');
    // (no bot on their team: the other team's, the player moving across, if their own team has no room)
    if (i < 0 && w.cars.length >= 8) {
      i = w.players.findIndex((p, k) => p.bot && this.owners[k] === 'bot');
      if (i >= 0) pl.team = lp.team = w.players[i].team;
    }
    if (i < 0 && w.cars.length >= 8) return;
    i = this.liveCar(i < 0 ? w.cars.length : i, pl);
    h.broadcast({ t: 'car', i, p: { ...pl } });
    this.sendMatch(id);
    console.info(`[net] ${pl.name} joined mid-match: car ${i}`);
  }

  /** car i becomes this player's (i past the end: a new car); host and guests alike. Returns the car. */
  private liveCar(i: number, p: Player): number {
    const w = this.world;
    if (i > w.cars.length) return -1;
    if (i === w.cars.length) {
      w.joinCar(p);
      this.prev.push({ p: new V3().copy(w.cars[i].pos), q: carQuat(w.cars[i], new THREE.Quaternion()) });
      this.visOff.push({ p: new V3(), q: new THREE.Quaternion() });
      this.owners.push(p.owner);
      this.acks.push(0);
    } else {
      // (a bot's seat: the car stays where it is, in the newcomer's paint)
      w.players[i] = p;
      this.owners[i] = p.owner;
      this.bots.delete(i);
      this.field.remove(this.views[i].group);
    }
    const v = new CarView(p.team, p.color, p.name, p.paint);
    v.setEnv(this.reflect);
    this.views[i] = v;
    this.field.add(v.group);
    return i;
  }

  /** the match as it stands, to one guest coming back into it (the snapshots that follow catch them up) */
  private sendMatch(to: string): void {
    const L = this.lobby;
    const w = this.world;
    if (!L || !this.host) return;
    const roster = w.players.map((p, i) => ({ name: p.name, team: p.team, color: p.color, paint: p.paint, rt: p.rt, bot: p.bot, skill: p.skill, owner: this.owners[i] }));
    this.host.send(to, { t: 'start', roster, minutes: L.minutes, mode: L.mode ?? 'soccar', mut: asMut(L.mut), seed: this.netSeed });
    this.host.send(to, { t: 'stats', stats: w.stats });
  }

  /** the garage's Back, opened from a lobby: back to the lobby */
  private closeLobbyGarage(): void {
    this.lobbyGarage = false;
    this.previewTrail = false;
    if (this.showcase) {
      this.field.remove(this.showcase.group);
      this.showcase = null;
    }
    this.ui.showMenu(false);
    if (this.lobby) {
      this.ui.showLobby(!this.lobby.inMatch);
      this.ui.lobby(this.lobby, this.host ? 'host' : this.myId, !!this.host);
    }
  }

  /** my name and car, as the lobby shows them to everyone */
  private syncMe(): void {
    const L = this.lobby;
    if (!L) return;
    const name = this.ui.profile.name;
    const color = this.ui.carColor();
    const paint = this.ui.carPaint();
    const alt = this.myAlt();
    if (this.host) {
      const me = L.players.find((p) => p.id === 'host');
      if (!me || (me.name === name && me.color === color && me.paint === paint && me.alt?.[0] === alt[0] && me.alt?.[1] === alt[1])) return;
      if (me.name !== name) {
        this.host.broadcast({ t: 'chat', from: 'Lobby', text: `${me.name} is now ${name}.` });
        this.ui.chat('Lobby', `${me.name} is now ${name}.`);
      }
      me.name = name;
      me.color = color;
      me.paint = paint;
      me.alt = alt;
      me.rt = myRatings();
      this.pushLobby();
    } else this.guest?.send({ t: 'me', name, color, paint, alt, rt: myRatings() });
  }
  /** my orange car, beside the blue one every roster carries */
  private myAlt(): [number, number] {
    return [this.ui.carColor(1), this.ui.carPaint(1)];
  }

  private pushLobby(): void {
    if (!this.lobby || !this.host) return;
    this.listLobby();
    for (const p of this.lobby.players) if (p.id !== 'host') p.ping = this.host.guests.get(p.id)?.ping ?? 0;
    this.host.broadcast({ t: 'lobby', lobby: this.lobby });
    if (!this.lobby.inMatch) this.ui.lobby(this.lobby, 'host', true);
  }

  private startOnline(): void {
    const L = this.lobby;
    if (!L || !this.host) return;
    const roster: Player[] = L.players.map((p) => ({ name: p.name, team: p.team, bot: false, skill: 1, ...teamLook(p), rt: p.rt, owner: p.id }));
    const plan = botPlan(L);
    const names = ['Blaze', 'Nova', 'Vortex', 'Comet', 'Torque', 'Rook', 'Jinx', 'Echo'];
    let n = 0;
    for (const team of [0, 1] as Team[]) for (let k = 0; k < (team === 0 ? plan.blue : plan.orange); k++) roster.push({ name: names[n++ % names.length], team, bot: true, skill: L.botSkill, color: botLoadout(n, k + team * 3), owner: 'bot' });
    if (!roster.some((p) => p.team === 0) || !roster.some((p) => p.team === 1)) {
      this.ui.toast('Each team needs at least one car (or turn bots on)');
      return;
    }
    L.inMatch = true;
    this.lobbyIdle = false;
    for (const a of this.away.values()) a.car = -1;
    const seed = (Math.random() * 1e9) | 0;
    this.netSeed = seed;
    // (Random weather: rolled for this match and sent to everyone before it starts)
    this.reroll(L.map, asTimePick(L.time), asPick(L.weather));
    L.plan = this.plan;
    L.rolled = this.plan.w0;
    this.lobbyLook(L);
    this.pushLobby();
    this.host.newMatch();
    this.host.broadcast({ t: 'start', roster, minutes: L.minutes, mode: L.mode ?? 'soccar', mut: asMut(L.mut), seed });
    this.mode = 'host';
    this.setup(roster, true);
    this.me = roster.findIndex((p) => p.owner === 'host');
    this.world.seed = seed;
    this.world.start({ minutes: L.minutes, mode: L.mode ?? 'soccar', mut: asMut(L.mut) }, INTRO);
    this.enterMatch();
    this.pushLobby();
  }

  private backToLobby(): void {
    if (!this.lobby) return;
    this.lobby.inMatch = false;
    this.host?.broadcast({ t: 'toLobby' });
    this.mode = 'attract';
    this.me = -1;
    this.ui.showHud(false);
    this.ui.hideEnd();
    this.ui.showLobby(true);
    this.pushLobby();
    // keep a match running behind the lobby
    this.setup(this.botRoster(2, 0.75, false), true);
    this.world.start({ minutes: 99 });
    this.mode = 'host';
    this.me = -1;
    this.lobbyIdle = true;
  }
  private lobbyIdle = false;

  // ------------------------------------------------------------------ online: guest
  private joinLobby(code: string): void {
    code = code.trim().toUpperCase();
    if (code.length !== 4) {
      this.ui.onlineMsg('Codes are 4 letters.');
      return;
    }
    this.leaveNet();
    // (the code kept in the address: a reload, or a Chromebook bringing a thrown-out tab back, joins again
    // and the host hands back this player's place, their car too mid-match)
    {
      const u = new URLSearchParams(location.search);
      u.set('join', code);
      history.replaceState(null, '', `?${u}`);
    }
    this.ui.onlineMsg(`Connecting to ${code}…`);
    const g = (this.guest = new Guest2(code, { name: this.ui.profile.name, color: this.ui.carColor(), paint: this.ui.carPaint(), alt: this.myAlt(), rt: myRatings() }));
    g.onClose = (why) => {
      if (this.guest !== g) return;
      this.guest = null;
      this.lobby = null;
      if (location.search.includes('join=')) history.replaceState(null, '', location.pathname);
      if (this.mode === 'guest' || !this.ui.root.querySelector<HTMLElement>('#m-lobby')!.hidden) {
        this.attract();
        this.ui.screen('s-online');
      }
      this.ui.onlineMsg(why);
    };
    g.onLink = (up) => {
      if (this.guest !== g) return;
      // (the match carries on meanwhile, the HUD saying so; the host's snapshots set it right once back)
      if (up) {
        this.lastSnapAt = performance.now();
        this.sentDev = null;
        this.ui.toast('Reconnected', 1600);
      } else if (this.mode !== 'guest') this.ui.chat('Lobby', 'Connection lost. Reconnecting…');
    };
    g.onCtl = (m) => this.guestCtl(m);
    // (this host hasn't heard our dev mode yet)
    this.sentDev = null;
    // (dev server only: ?netlag=ms delays the game channel both ways, to test a real round trip)
    const lag = import.meta.env.DEV ? Number(this.q.get('netlag') ?? 0) : 0;
    if (lag > 0) {
      const send = g.inputs.bind(g);
      g.inputs = (b) => void setTimeout(() => send(b), lag / 2);
      const recv = (s: Float32Array) => this.onGuestSnap(s);
      g.onSnap = (s) => void setTimeout(() => recv(s), lag / 2);
      return;
    }
    g.onSnap = (s) => this.onGuestSnap(s);
  }

  private onGuestSnap(s: Float32Array): void {
    {
      if (this.mode !== 'guest') return;
      if (!this.snap || s[0] > this.snap[0]) this.snap = s;
      const now = performance.now();
      this.lastSnapAt = now;
    }
  }

  private guestCtl(m: CtlMsg): void {
    if (m.t === 'welcome') {
      // (back from a dropped line to find the match we were in over, or a new one on without us: the lobby)
      if (this.mode === 'guest' && !m.back) this.guestToLobby();
      this.myId = m.id;
      this.lobby = m.lobby;
      this.lobbyLook(m.lobby);
      this.ui.onlineMsg('');
      this.ui.showMenu(false);
      this.ui.showLobby(!m.lobby.inMatch);
      this.ui.lobby(m.lobby, this.myId, false);
      if (m.lobby.inMatch && !m.back) this.ui.toast('A match is on — you are in the next one');
    } else if (m.t === 'lobby') {
      this.lobby = m.lobby;
      this.lobbyLook(m.lobby);
      if (this.mode !== 'guest') this.ui.lobby(m.lobby, this.myId, false);
    } else if (m.t === 'chat') this.ui.chat(m.from, m.text);
    else if (m.t === 'start') {
      // back in the match we were already playing (a dropped line made again): it carries on, the car
      // ours again, the next snapshot setting everything right
      if (this.mode === 'guest' && m.seed === this.netSeed && this.world.cars.length === m.roster.length) {
        this.owners = m.roster.map((p) => p.owner);
        this.me = m.roster.findIndex((p) => p.owner === this.myId);
        this.lastSnapAt = performance.now();
        return;
      }
      this.netSeed = m.seed;
      this.mode = 'guest';
      this.setup(m.roster, false);
      this.me = m.roster.findIndex((p) => p.owner === this.myId);
      this.world.seed = m.seed;
      this.world.start({ minutes: m.minutes, mode: m.mode ?? 'soccar', mut: asMut(m.mut) });
      // sequence numbers carry on across matches: the host keeps the last one it saw from us
      this.hist = [];
      this.snap = null;
      this.lastSnapTick = -1;
      // (the clock on the host's silence starts now, not at the last match's final snapshot)
      this.lastSnapAt = performance.now();
      this.enterMatch();
      if (this.me < 0) this.ui.tip('Spectating — you are in the next match');
    } else if (m.t === 'toLobby') this.guestToLobby();
    else if (m.t === 'car') {
      // (someone joined the match: their car, new or a bot's seat; the snapshots place it)
      if (this.mode === 'guest' && m.i >= 0 && m.i <= this.world.cars.length) {
        // (the lobby's chat line says who, in the feed)
        this.liveCar(m.i, { ...m.p });
      }
    }
    else if (m.t === 'skipv') {
      if (this.mode === 'guest') this.ui.skipVotes(m.n, m.of, this.controls.lastPad, this.skipVotes.has('me'));
    } else if (m.t === 'ev') {
      if (this.mode === 'guest') this.onEvent(m.ev, true);
    } else if (m.t === 'stats') {
      if (this.mode === 'guest') m.stats.forEach((s, i) => this.world.stats[i] && Object.assign(this.world.stats[i], s));
      if (this.boardOpen) this.showBoard();
    } else if (m.t === 'kick') {
      this.guest?.close('The host removed you from the lobby.');
    }
  }

  private guestToLobby(): void {
    this.snap = null;
    this.netSeed = NaN;
    this.mode = 'attract';
    this.me = -1;
    this.ui.showHud(false);
    this.ui.hideEnd();
    this.ui.showLobby(true);
    if (this.lobby) this.ui.lobby(this.lobby, this.myId, false);
    this.setup(this.botRoster(2, 0.75, false), true);
    this.world.start({ minutes: 99 });
  }

  /** a public lobby onto the open list (as it stands now), a private one off it */
  private listLobby(): void {
    const L = this.lobby;
    if (!L || !this.host || !L.pub) return this.lobbies.publish(null);
    const me = L.players.find((p) => p.id === 'host');
    this.lobbies.publish({ code: L.code, name: me?.name ?? 'Player', mode: L.mode ?? 'soccar', map: L.map ?? '', players: L.players.filter((p) => !p.bot).length, max: 8, inMatch: L.inMatch });
  }

  private leaveNet(): void {
    this.lobbies.publish(null);
    this.host?.close();
    this.host = null;
    this.guest?.close();
    this.guest = null;
    this.lobby = null;
    this.lobbyIdle = false;
    if (location.search.includes('join=')) history.replaceState(null, '', location.pathname);
  }

  // ------------------------------------------------------------------ the loop
  private rest = 0;
  start(): void {
    const frame = () => {
      this.syncDev();
      requestAnimationFrame(frame);
      const now = performance.now();
      // (a long frame: a Chromebook compiling, a tab coming back. The host's news queued meanwhile isn't
      // in yet, so the silence check waits a moment rather than call it a dropped line)
      if (now - this.last > 700) this.stallAt = now;
      let dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.controls.menuMode = this.mode === 'attract' || this.paused || this.ui.menuOpen();
      // menus need the pointer; a match without it shows how to lock it
      const locked = !!document.pointerLockElement;
      if (this.controls.menuMode && locked) this.unlockPointer();
      this.ui.lockHint(this.canLock && !locked && !this.controls.menuMode && !this.controls.lastPad);
      this.controls.poll(dt);
      this.cam.behind = this.controls.behind;
      const lk = this.controls.look;
      this.cam.orbit.x = lk.x;
      this.cam.orbit.y = lk.y;
      if (this.qcCat >= 0 && this.time > this.qcT) this.qcCat = -1;
      // (Chromebook mode's menus: the match nobody sees behind your car isn't played, and the picture is drawn at
      // half pace, or a few times a second with a screen over it: cool and quiet, and the menus answer at once)
      const shop = this.inGarage && this.mode === 'attract', still = shop || (this.paused && this.mode !== 'host' && this.mode !== 'guest');
      if (this.stage.lean && still) {
        this.stage.easy = true;
        this.rest += dt;
        if (this.rest < (this.ui.covered() ? 0.14 : 0.03)) return;
        dt = Math.min(0.1, this.rest);
        this.rest = 0;
      } else this.stage.easy = false;
      if (!shop || !this.stage.lean) this.advance(dt);
      this.render(dt);
      this.fpsN++;
      this.fpsT += dt;
      if (this.fpsT >= 0.5) {
        this.ui.fps(this.fpsN / this.fpsT, this.stage.scale);
        this.fpsN = 0;
        this.fpsT = 0;
      }
    };
    requestAnimationFrame(frame);
  }

  /** run the simulation forward by real time dt */
  private advance(dt: number): void {
    if (this.paused && this.mode !== 'host' && this.mode !== 'guest') return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= TICK && n < 12) {
      this.tick();
      this.acc -= TICK;
      n++;
    }
    if (n >= 12) this.acc = 0;
  }

  private onVisibility(): void {
    // a hidden host tab must keep the match going for everyone: a worker clock drives it
    if (document.hidden && (this.mode === 'host' || this.mode === 'guest')) {
      if (!this.hiddenTicker) {
        const src = 'let t=setInterval(()=>postMessage(0),16);';
        this.hiddenTicker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        let last = performance.now();
        this.hiddenTicker.onmessage = () => {
          const now = performance.now();
          this.advance(Math.min(0.1, (now - last) / 1000));
          last = now;
          this.last = now;
        };
      }
    } else if (this.hiddenTicker) {
      this.hiddenTicker.terminate();
      this.hiddenTicker = null;
      this.last = performance.now();
    }
  }

  private tick(): void {
    const w = this.world;
    // poses before the step, for interpolation
    for (let i = 0; i < w.cars.length; i++) {
      this.prev[i].p.copy(w.cars[i].pos);
      carQuat(w.cars[i], this.prev[i].q);
    }
    this.prevBall.copy(w.ball.pos);

    if (this.mode === 'guest') this.guestTick();
    else {
      const inputs: Input[] = [];
      const mine = this.me >= 0 ? this.myInput() : noInput();
      for (let i = 0; i < w.cars.length; i++) {
        const bot = this.bots.get(i);
        if (i === this.me) inputs.push(this.inputHook ? this.inputHook(w) : this.pilot ? this.pilot.step(w) : mine);
        else if (bot) inputs.push(bot.step(w));
        else if (this.mode === 'host' && this.host) {
          const r = this.host.nextInput(this.owners[i]);
          inputs.push(r.input ?? noInput());
          this.acks[i] = r.seq;
        } else inputs.push(noInput());
      }
      w.step(inputs);
      if (this.mode === 'host' && this.host && !this.lobbyIdle) {
        if (w.tick % 3 === 0) {
          const n = w.snapSize();
          if (this.snapBuf.length < n) this.snapBuf = new Float32Array(n * 2);
          this.host.snapshot(w.write(this.snapBuf, this.acks).subarray(0, n));
        }
        if (w.tick % 120 === 0) this.host.broadcast({ t: 'stats', stats: w.stats });
      }
    }
    this.integrateBallSpin(w);
    this.recordFrame();
    // events
    const evs = w.events;
    w.events = [];
    for (const e of evs) this.onEvent(e, false);
    // (your match, tracked for the analysis at the end)
    if (this.track && this.me >= 0) {
      this.track.tick(w, this.me, TICK);
      for (const e of evs) this.track.event(e, w, this.me);
    }
    if (this.mode === 'attract' && w.phase === 'end') w.start({ minutes: 99 });
  }

  private integrateBallSpin(w: World): void {
    const b = w.ball.w;
    const a = b.len() * TICK;
    if (a > 1e-6) {
      tv3.set(b.x / b.len(), b.y / b.len(), b.z / b.len());
      tq.setFromAxisAngle(tv3, a);
      this.ballQ.premultiply(tq);
    }
  }

  /** the stick, with the aerial assist (the player's setting) blended in */
  private myInput(): Input {
    // (a dev car aims itself: see devAim)
    if (this.world.devCars.has(this.me)) return devAim(this.world, this.me, this.controls.read());
    // (Heatseeker gives everyone a bit more: 0.2 with it off, 0.8 with it on)
    const k = this.ui.profile.assist ?? 0;
    return aerialAssist(this.world, this.me, this.controls.read(), this.world.heatOn && k > 0 ? Math.min(1, k + 0.2) : k);
  }

  private guestTick(): void {
    const w = this.world;
    if (!this.guest) return;
    // a new snapshot: roll back to it and replay what the host hasn't seen yet. Each one costs a
    // replay of the round trip's worth of ticks; a slow machine (a Chromebook) can't afford one for
    // all 40 a second, so it takes them only as often as keeps the rollbacks to about a seventh of
    // its time (always the newest: a newer snapshot replaces a waiting one), and the frame rate holds
    if (this.snap && this.snap[0] > this.lastSnapTick) {
      const now = performance.now();
      if (now - this.snapAt >= Math.min(250, this.snapCost / 0.14)) {
        this.applySnapshot(this.snap);
        const took = performance.now() - now;
        this.snapCost += (took - this.snapCost) * 0.2;
        this.snapAt = now;
        this.snap = null;
      }
    } else this.snap = null;
    this.seq++;
    const inp = this.me >= 0 ? quant(this.myInput()) : noInput();
    this.hist[this.seq & 255] = inp;
    const send: Input[] = [];
    for (let k = 0; k < 6 && this.seq - k > 0; k++) send.push(this.hist[(this.seq - k) & 255]);
    // (through the room server: every other tick (the six repeated cover the gap), and while the host
    // is over half a second behind on them, every eighth, so the queue on the way drains)
    const relay = this.guest.gm?.via === 'relay';
    const behind = this.seq - this.ackSeq > 60;
    if (!relay || (this.seq % 2 === 0 && (!behind || this.seq % 8 === 0))) this.guest.inputs(packInputs(this.seq, send, this.lastSnapTick));
    const inputs = (this.gIn ??= []);
    inputs.length = w.cars.length;
    for (let i = 0; i < w.cars.length; i++) inputs[i] = i === this.me ? inp : w.cars[i].input;
    w.step(inputs);
  }

  private applySnapshot(s: Float32Array): void {
    const w = this.world;
    this.lastSnapTick = s[0];
    // (scratch kept between snapshots: no garbage per rollback)
    const R = (this.rb ??= { p: [], q: [], alive: [], ball: new V3(), inp: [], nq: new THREE.Quaternion(), d: new V3() });
    while (R.p.length < w.cars.length) {
      R.p.push(new V3());
      R.q.push(new THREE.Quaternion());
    }
    const oldP = R.p;
    const oldQ = R.q;
    const oldAlive = R.alive;
    w.cars.forEach((c, i) => {
      oldP[i].copy(c.pos);
      carQuat(c, oldQ[i]);
      oldAlive[i] = c.alive;
    });
    const oldBall = R.ball.copy(w.ball.pos);
    const acks = w.read(s);
    const ack = this.me >= 0 ? acks[this.me] : this.seq;
    this.ackSeq = ack;
    const saved = w.events;
    w.events = [];
    const from = Math.max(ack + 1, this.seq - 40);
    const inp = R.inp;
    inp.length = w.cars.length;
    for (let k = from; k <= this.seq; k++) {
      const mine = this.hist[k & 255] ?? NO_INPUT;
      for (let i = 0; i < w.cars.length; i++) inp[i] = i === this.me ? mine : w.cars[i].input;
      w.step(inp);
    }
    w.events = saved;
    // smooth the correction out over the next few frames
    for (let i = 0; i < w.cars.length; i++) {
      const c = w.cars[i];
      const d = R.d.subVectors(oldP[i], c.pos);
      if (d.len() < 450 && oldAlive[i] === c.alive) {
        this.visOff[i].p.add(d);
        const nq = carQuat(c, R.nq);
        this.visOff[i].q.premultiply(oldQ[i].multiply(nq.invert()));
      } else {
        this.visOff[i].p.set(0, 0, 0);
        this.visOff[i].q.identity();
        this.prev[i].p.copy(c.pos);
        carQuat(c, this.prev[i].q);
      }
      if (oldAlive[i] && !c.alive) this.onEvent({ t: 'demo', by: -1, car: i, x: c.pos.x, y: c.pos.y, z: c.pos.z }, true);
    }
    const db = R.d.subVectors(oldBall, w.ball.pos);
    if (db.len() < 600) this.ballOff.add(db);
    else {
      this.ballOff.set(0, 0, 0);
      this.prevBall.copy(w.ball.pos);
    }
    // phase changes the host decided
    if (this.lastPhase === 'countdown' && w.phase === 'play') this.onEvent({ t: 'go' }, true);
    this.lastPhase = w.phase;
  }

  // ------------------------------------------------------------------ events
  private onEvent(e: WEvent, remote: boolean): void {
    const w = this.world;
    const camP = this.cam.pos;
    const att = (x: number, y: number, z: number) => Math.min(1, 2500 / Math.max(800, Math.hypot(x - camP.x, y - camP.y, z - camP.z)));
    const pan = (x: number, y: number) => {
      const r = new THREE.Vector3(1, 0, 0).applyQuaternion(this.stage.camera.quaternion);
      const dx = x * S - this.stage.camera.position.x;
      const dz = -y * S - this.stage.camera.position.z;
      const l = Math.hypot(dx, dz) || 1;
      return ((dx * r.x + dz * r.z) / l) * 0.8;
    };
    const playing = this.mode !== 'attract';
    // the host relays the rules' events to guests
    if (this.mode === 'host' && this.host && !remote && ['goal', 'demo', 'save', 'shot', 'award', 'end', 'overtime'].includes(e.t)) {
      this.host.broadcast({ t: 'ev', ev: e });
      if (e.t === 'goal' || e.t === 'end') this.host.broadcast({ t: 'stats', stats: w.stats });
    }
    const name = (i: number) => w.players[i]?.name ?? '?';
    switch (e.t) {
      case 'hit': {
        const c = w.cars[e.car];
        const b = w.ball.pos;
        if (!c) break;
        // (at the ball's surface, on the hitter's side)
        {
          const dx = c.pos.x - b.x;
          const dy = c.pos.y - b.y;
          const dz = c.pos.z - b.z;
          const dl = Math.hypot(dx, dy, dz) || 1;
          this.fx.impact(b.x + (dx / dl) * BALL.R, b.y + (dy / dl) * BALL.R, b.z + (dz / dl) * BALL.R, e.power);
        }
        if (playing) this.audio.hit(e.power, att(b.x, b.y, b.z), pan(b.x, b.y));
        if (e.car === this.me && e.power > 1800 && this.ui.profile.shake) this.cam.shake(14, 0.18);
        if (e.car === this.me && playing) this.controls.rumble(Math.min(1, e.power / 3500), Math.min(1, 0.25 + e.power / 2500), 90 + Math.min(120, e.power / 30));
        break;
      }
      case 'perfect': {
        // a perfect hit: a brighter touch, more sparks, a hard snap
        const c = w.cars[e.car];
        const b = w.ball.pos;
        if (!c) break;
        const dx = c.pos.x - b.x;
        const dy = c.pos.y - b.y;
        const dz = c.pos.z - b.z;
        const dl = Math.hypot(dx, dy, dz) || 1;
        this.fx.perfect(b.x + (dx / dl) * BALL.R, b.y + (dy / dl) * BALL.R, b.z + (dz / dl) * BALL.R, b.x, b.y, b.z);
        if (playing) this.audio.perfect(att(b.x, b.y, b.z), pan(b.x, b.y));
        if (e.car === this.me && this.ui.profile.shake) this.cam.shake(22, 0.25);
        if (e.car === this.me && playing) this.controls.rumble(1, 1, 220);
        break;
      }
      case 'heat': {
        // a lock-on: a flare at the ball, a streak of light toward the net it's now hunting (in the
        // sender's colour), the lock chirp; off a backboard it all goes bigger
        const b = w.ball.pos;
        const big = e.why === 'wall';
        const lv = Math.max(0, Math.min(1, (e.speed - HEAT.START) / (HEAT.MAX - HEAT.START)));
        const sender = new THREE.Color(e.dir > 0 ? 0x4aa0ff : 0xff8a30);
        this.fx.burst(b.x, b.y, b.z, big ? 54 : 22 + Math.round(lv * 18), big ? 1500 : 900 + lv * 500, new THREE.Color(3, 1.2 + lv, 0.3 + lv * 0.4), big ? 36 : 26, big ? 0.7 : 0.45, 150);
        const gx = 0;
        const gy = e.dir * ARENA.Y;
        const dx = gx - b.x;
        const dy = gy - b.y;
        const dz = 320 - b.z;
        const L = Math.hypot(dx, dy, dz) || 1;
        const len = Math.min(L * 0.9, big ? 2600 : 1700);
        this.fx.beam(b.x, b.y, b.z, b.x + (dx / L) * len, b.y + (dy / L) * len, b.z + (dz / L) * len, sender.clone().multiplyScalar(2.4), big ? 40 : 26, big ? 0.6 : 0.4);
        if (playing) {
          this.audio.heatLock(lv, att(b.x, b.y, b.z), pan(b.x, b.y), big);
          this.ui.heatPulse(big);
          if (big) this.ui.feed(`Off the backboard · it's hunting the ${e.dir > 0 ? 'orange' : 'blue'} goal now`, e.dir > 0 ? 0 : 1);
          // hunting your own net: a nudge of rumble
          const myTeam = this.me >= 0 ? w.players[this.me]?.team : -1;
          if (myTeam !== undefined && myTeam >= 0 && (e.dir > 0 ? 1 : 0) === myTeam) this.controls.rumble(0.25, 0.5, 120);
        }
        break;
      }
      case 'bounce':
        if (playing) this.audio.bounce(e.speed, att(w.ball.pos.x, w.ball.pos.y, w.ball.pos.z), pan(w.ball.pos.x, w.ball.pos.y));
        break;
      case 'jump':
      case 'dodge': {
        const c = w.cars[e.car];
        if (c && playing) this.audio.whoosh(att(c.pos.x, c.pos.y, c.pos.z) * (e.car === this.me ? 1 : 0.6), pan(c.pos.x, c.pos.y), e.t === 'dodge');
        if (c) this.thrust(c, e.t === 'dodge');
        if (c && e.t === 'jump' && c.pos.z < 60) for (let k = 0; k < 10; k++) this.fx.smoke({ x: c.pos.x + (Math.random() - 0.5) * 80, y: c.pos.y + (Math.random() - 0.5) * 80, z: 6, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, vz: 40, r: 0.4, g: 0.42, b: 0.38, life: 0.7, size: 70, grow: 120, drag: 3 });
        break;
      }
      case 'reset': {
        const c = w.cars[e.car];
        if (!c || !playing) break;
        // (a guest's resimulation can repeat the event; once a second is plenty)
        if (this.time - this.lastReset[e.car] < 1) break;
        this.lastReset[e.car] = this.time;
        this.fx.burst(c.pos.x, c.pos.y, c.pos.z, 26, 500, new THREE.Color(1.6, 1.8, 2.4), 22, 0.4, 0);
        this.audio.pad(false);
        if (e.car === this.me) this.news('Flip reset', w.players[e.car].team);
        break;
      }
      case 'pad': {
        const p = PADS[e.pad];
        const c = new THREE.Color(2.6, 1.6, 0.4);
        this.fx.burst(p.x, p.y, p.big ? 100 : 30, p.big ? 70 : 14, p.big ? 900 : 400, c, p.big ? 45 : 25, 0.5, -200);
        if (e.car === this.me) this.audio.pad(p.big);
        break;
      }
      case 'bump': {
        const c = w.cars[e.car];
        if (c && playing) this.audio.hit(e.power * 0.6, att(c.pos.x, c.pos.y, c.pos.z), pan(c.pos.x, c.pos.y));
        if (playing && e.car === this.me) this.controls.rumble(0.7, 0.5, 160);
        break;
      }
      case 'demo': {
        this.fx.demo(e.x, e.y, e.z);
        {
          const v = this.views[e.car], cv = w.cars[e.car]?.vel;
          const main = v && v.paintLook.main >= 0 ? v.paintLook.main : TEAM_COLORS[w.players[e.car]?.team ?? 0];
          this.wreck.burst(e.x, e.y, e.z, cv ?? { x: 0, y: 0, z: 0 }, new THREE.Color(main), new THREE.Color(v?.loadout.accent ?? 0xffffff));
        }
        if (playing) this.audio.explosion(att(e.x, e.y, e.z), pan(e.x, e.y), false);
        if (playing && e.by >= 0) this.news(`${name(e.by)} demolished ${name(e.car)}`, w.players[e.by]?.team ?? -1);
        if (e.car === this.me && this.ui.profile.shake) this.cam.shake(30, 0.5);
        if (playing && e.car === this.me) this.controls.rumble(1, 1, 450);
        else if (playing && e.by === this.me) this.controls.rumble(0.8, 0.6, 220);
        break;
      }
      case 'count':
        if (playing && this.mode !== 'freeplay') {
          this.ui.count(e.n);
          this.audio.beep(false);
        }
        break;
      case 'go':
        if (playing && this.mode !== 'freeplay') {
          this.ui.count('GO!');
          this.audio.beep(true);
        }
        break;
      case 'goal': {
        this.fx.goal(e.x, e.y, Math.max(200, e.z), e.team, this.views[e.scorer]?.loadout.boom ?? 0);
        this.stage.flash.color.set(e.team === 0 ? 0x4a8dff : 0xff8a3a);
        this.flashK = 1;
        this.stage.flash.position.set(e.x * S, Math.max(2, e.z * S), -e.y * S);
        this.excite = 1;
        this.clipGoal = { x: e.x, y: e.y, z: e.z, team: e.team, scorer: e.scorer };
        this.skipVotes.clear();
        this.ui.skipVotes(0, 0, this.controls.lastPad);
        if (playing) {
          this.audio.goal();
          if (this.ui.profile.shake) this.cam.shake(40, 0.9);
          if (this.me >= 0) this.controls.rumble(w.players[this.me]?.team === e.team ? 0.9 : 0.4, 0.8, 600);
          const kph = Math.round(e.speed * 0.036);
          const who = e.scorer >= 0 ? name(e.scorer) : e.team === 0 ? 'Blue' : 'Orange';
          const lt = w.touches[0]?.[0];
          const own = e.scorer < 0 && lt !== undefined && w.players[lt]?.team !== e.team ? ' (own goal)' : '';
          this.ui.banner(e.team === 0 ? 'Blue scores!' : 'Orange scores!', `${who}${own} · ${kph} km/h${e.assist >= 0 ? ` · assist ${name(e.assist)}` : ''}`, e.team, 2800, true);
          this.ui.feed(`${who} scored${e.assist >= 0 ? ` (assist ${name(e.assist)})` : ''}`, e.team);
          this.boardNews([['GOAL! ', BOARD.gold], [who.toUpperCase() + own.toUpperCase(), teamHex(e.team)], [` · ${kph} KM/H`, BOARD.white], ...(e.assist >= 0 ? ([[` · ASSIST ${name(e.assist).toUpperCase()}`, BOARD.white]] as [string, string][]) : [])]);
          if (this.mode === 'guest') w.phase = 'goal';
        }
        break;
      }
      case 'save':
        if (playing) this.audio.cheer('save');
        if (playing) this.news(`Save! · ${name(e.car)}`, w.players[e.car]?.team ?? -1);
        break;
      case 'award':
        if (playing && e.car === this.me) this.ui.award(e.what, e.pts);
        // (a goal's own award is already on the boards as the goal)
        if (playing && e.pts >= 75) {
          if (e.what === 'Goal') this.ui.feed(`${e.what}! · ${name(e.car)}`, w.players[e.car]?.team ?? -1);
          else this.news(`${e.what}! · ${name(e.car)}`, w.players[e.car]?.team ?? -1);
        }
        break;
      case 'shot':
        if (playing) this.audio.cheer('shot');
        if (playing) this.news(`Shot on goal · ${name(e.car)}`, w.players[e.car]?.team ?? -1);
        break;
      case 'overtime':
        if (playing) this.ui.banner('Overtime', 'Next goal wins', -1, 2600);
        if (playing) this.boardNews([['OVERTIME · NEXT GOAL WINS', BOARD.gold]]);
        break;
      case 'end':
        if (playing) this.matchEnd();
        break;
    }
  }

  /** the jump jets: four short blasts out of the car's belly; in a flip, out of the side it's thrown from */
  private thrust(c: World['cars'][number], dodge: boolean): void {
    const f = c.rot.f, l = c.rot.l, u = c.rot.u, lean = this.stage.lean;
    const white = new THREE.Color(1.9, 2.1, 2.5);
    let dx = -u.x, dy = -u.y, dz = -u.z;
    if (dodge) {
      // (thrown the way the stick points: the blast goes the other way)
      const a = -c.input.pitch, b = c.input.yaw || c.input.roll, n = Math.hypot(a, b) || 1;
      dx = (-f.x * a + l.x * b) / n - u.x * 0.25;
      dy = (-f.y * a + l.y * b) / n - u.y * 0.25;
      dz = (-f.z * a + l.z * b) / n - u.z * 0.25;
    }
    for (const sx of [-1, 1])
      for (const sl of [-1, 1]) {
        const x = c.pos.x + f.x * 42 * sx + l.x * 30 * sl - u.x * 8, y = c.pos.y + f.y * 42 * sx + l.y * 30 * sl - u.y * 8, z = c.pos.z + f.z * 42 * sx + l.z * 30 * sl - u.z * 8;
        for (let k = 0; k < (lean ? 1 : 3); k++) {
          const v = 620 + Math.random() * 420, j = () => (Math.random() - 0.5) * 150;
          this.fx.streak(x, y, z, c.vel.x + dx * v + j(), c.vel.y + dy * v + j(), c.vel.z + dz * v + j(), white, 0.16, 0.05, 2, 0, 8);
        }
        this.fx.smoke({ x, y, z: Math.max(6, z), vx: c.vel.x * 0.5 + dx * 260, vy: c.vel.y * 0.5 + dy * 260, vz: c.vel.z * 0.5 + dz * 260, r: 0.8, g: 0.84, b: 0.9, life: 0.28, size: 22, grow: 130, drag: 4 });
      }
    if (!dodge && c.pos.z > 90) this.fx.shock(c.pos.x - u.x * 14, c.pos.y - u.y * 14, c.pos.z - u.z * 14, 130, 0.24, white, [u.x, u.y, u.z]);
  }

  /** a line in the kill feed that also goes up on the stadium's LED boards */
  private news(text: string, team: number): void {
    this.ui.feed(text, team);
    this.boardNews([[text.toUpperCase(), team === 0 ? BOARD.blue : team === 1 ? BOARD.orange : BOARD.white]]);
  }

  /** the boards' news: the latest few things that happened */
  private boardFeed: BoardItem[] = [];
  private boardNews(item: BoardItem): void {
    this.boardFeed.unshift(item);
    this.boardFeed.length = Math.min(this.boardFeed.length, 4);
    this.boardT = 0;
  }

  /** what the LED boards round the bowl say: the score, the news, who's on top, where we are */
  private boardT = 0;
  private boardKey = '';
  private updateBoards(dt: number): void {
    this.boardT -= dt;
    if (this.boardT > 0) return;
    this.boardT = 0.5;
    const w = this.world;
    const items: BoardItem[] = [];
    const where: BoardItem = [[this.lookNames.toUpperCase(), BOARD.white]];
    if (this.mode === 'attract') {
      items.push([['BOOSTBALL', BOARD.white]], [['ROCKET-POWERED CAR SOCCER', BOARD.blue]], where, [['PLAY WITH FRIENDS', BOARD.volt]], [['BLUE', BOARD.blue], [' VS ', BOARD.white], ['ORANGE', BOARD.orange]]);
    } else if (w.opts.freeplay) {
      items.push([['FREE PLAY', BOARD.volt]], [['UNLIMITED BOOST', BOARD.orange]], ...this.boardFeed, where);
    } else {
      items.push([['BLUE ', BOARD.blue], [`${w.score[0]}  –  ${w.score[1]}`, BOARD.white], [' ORANGE', BOARD.orange]]);
      if (w.overtime) items.push([['OVERTIME · NEXT GOAL WINS', BOARD.gold]]);
      else if (w.phase === 'play' && w.clock < 60) items.push([['FINAL MINUTE', BOARD.gold]]);
      items.push(...this.boardFeed);
      // the top scorer, once anyone has points
      let top = -1;
      w.stats.forEach((st, i) => {
        if (st && st.score >= 50 && (top < 0 || st.score > w.stats[top].score)) top = i;
      });
      if (top >= 0) items.push([['TOP SCORER ', BOARD.white], [(w.players[top]?.name ?? '').toUpperCase(), teamHex(w.players[top]?.team ?? -1)], [` · ${w.stats[top].score}`, BOARD.gold]]);
      items.push(where);
    }
    const key = JSON.stringify(items);
    if (key === this.boardKey) return;
    this.boardKey = key;
    this.arena.banner(items);
  }

  private matchEnd(): void {
    const w = this.world;
    const winner = w.score[0] > w.score[1] ? 0 : 1;
    const rows = w.players.map((p, i) => ({ name: p.name, team: p.team, st: w.stats[i], me: i === this.me }));
    // the analysis of your match, added to your career
    let report: MatchReport | null = null;
    if (this.track && this.me >= 0 && w.players[this.me] && (this.mode === 'offline' || this.mode === 'host' || this.mode === 'guest')) {
      const mvpI = rows.map((r, i) => ({ r, i })).filter((x) => x.r.team === winner).sort((a, b) => b.r.st.score - a.r.st.score)[0]?.i;
      report = analyse(w, this.me, this.track, this.mode !== 'offline', mvpI === this.me);
      record(report, this.track);
      this.ui.career();
    }
    this.track = null;
    // the winners on their stands, then the scores (at once if you ask: skip, or Enter)
    this.endParty();
    this.endKeys();
    const mvp = w.players.map((p, i) => i).filter((i) => w.players[i].team === winner).sort((a, b) => w.stats[b].score - w.stats[a].score);
    const party = (this.party = new Party(this.field, this.views, mvp, winner, this.me, this.fx, (k) => this.audio.whoosh(0.35, 0, k === 'flip')));
    this.controls.enabled = true;
    const mine = this.me >= 0 && w.players[this.me]?.team === winner;
    this.ui.winners({
      team: winner,
      score: w.score,
      names: party.order.map((i) => ({ name: w.players[i].name, mvp: i === mvp[0], pts: w.stats[i].score, me: i === this.me })),
      apart: party.apart(this.stage.camera.aspect),
      hint: this.controls.lastPad ? '' : `${mine ? `${keyName(this.ui.profile.binds.jump[0])} to jump, again in the air to flip · ` : ''}${keyName(this.ui.profile.binds.reset[0]) || 'Esc'} for the scores`,
    });
    this.audio.cheer('save');
    const mode = this.mode;
    const done = (this.partyEnd = () => {
      if (this.party !== party || this.partyEnd !== done || this.mode !== mode) return;
      this.partyEnd = null;
      this.controls.enabled = false;
      this.ui.winners(null);
      if (this.mode === 'offline') this.ui.end(winner, rows, w.score, 'Play again', 'Main menu', report);
      else if (this.mode === 'host') this.ui.end(winner, rows, w.score, 'Back to lobby', 'Close lobby', report);
      else this.ui.end(winner, rows, w.score, null, 'Leave lobby', report);
      this.unlockPointer();
    });
    setTimeout(done, PARTY * 1000);
  }

  // ------------------------------------------------------------------ replays
  private recordFrame(): void {
    const w = this.world;
    // play at 60 Hz, then the two seconds after the ball goes in (the blast, and the cars it throws)
    if (w.phase === 'play') this.tailN = 0;
    else if (w.phase !== 'goal' || this.tailN >= TAIL || !this.frames.length) return;
    const goalTick = w.phase === 'goal' && this.tailN === 0;
    if (w.tick % 2 && !goalTick) return;
    const b = w.ball;
    const lg = w.lastGoal;
    const last = this.frames[this.frames.length - 1];
    const ball: Frame['ball'] =
      w.phase === 'play'
        ? [b.pos.x, b.pos.y, b.pos.z, this.ballQ.x, this.ballQ.y, this.ballQ.z, this.ballQ.w]
        : goalTick && lg && w.authority
          ? [lg.x, lg.y, lg.z, this.ballQ.x, this.ballQ.y, this.ballQ.z, this.ballQ.w]
          : last.ball;
    const t0 = w.touches[0];
    this.frames.push({
      ball,
      cars: w.cars.map((c) => {
        const q = carQuat(c, tq);
        return { p: [c.pos.x, c.pos.y, c.pos.z], q: [q.x, q.y, q.z, q.w], boost: c.boosting, alive: c.alive };
      }),
      hit: t0 && w.tick - t0[1] <= 1 ? t0[0] : -1,
      live: w.phase === 'play' || goalTick,
    });
    if (w.phase === 'goal') this.tailN++;
    if (this.frames.length > 660) this.frames.splice(0, this.frames.length - 660);
  }

  /**
   * Cut the replay together: a wide shot of the build-up, behind the scorer for the shot (slowed
   * right at the touch), chasing the ball if it has far to go, a goal-mouth camera in slow motion
   * as it goes in, then the blast from up the field. The start is trimmed so it all fits REPLAY_T.
   */
  private buildClip(): void {
    this.clipReady = true;
    const fr = this.frames;
    this.frames = [];
    this.tailN = TAIL;
    let gi = -1;
    for (let k = fr.length - 1; k >= 0 && gi < 0; k--) if (fr[k].live) gi = k;
    this.clip = gi >= 10 ? fr : [];
    if (!this.clip.length) return;
    const scorer = this.clipGoal?.scorer ?? -1;
    let ti = -1;
    for (let k = gi; k >= Math.max(0, gi - 420) && ti < 0; k--) if (fr[k].hit >= 0 && (scorer < 0 || fr[k].hit === scorer)) ti = k;
    if (ti < 0) ti = Math.max(0, gi - 50);
    this.clipGi = gi;
    this.clipTi = ti;
    this.clipWho = fr[ti].hit >= 0 ? fr[ti].hit : scorer;
    this.goalView = (this.goalView + 1) % 3;
    const end = fr.length;
    const c0 = Math.max(0, ti - 54);
    let c1 = Math.max(c0, Math.min(gi - 20, ti + 26));
    const g0 = Math.max(c1, gi - 20);
    const cuts: Cut[] = [
      { shot: 'wide', a: 0, b: c0, speed: 1 },
      { shot: 'chase', a: c0, b: c1, speed: 1 },
      { shot: 'follow', a: c1, b: g0, speed: 1 },
      { shot: 'goal', a: g0, b: gi + 1, speed: 0.32 },
      { shot: 'react', a: gi + 1, b: end, speed: 0.72 },
    ];
    // a short chase of the ball isn't worth its own cut
    if (g0 - c1 < 30) {
      cuts[1].b = g0;
      c1 = g0;
      cuts[2].a = g0;
    }
    this.cuts = cuts.filter((c) => c.b > c.a);
    this.clipSlow = 1;
    // fit: everything after the wide shot plays in full, the build-up gets what time is left
    const budget = REPLAY_T - 0.45;
    let rest = 0;
    for (let k = c0; k < end; k++) rest += 1 / (60 * this.speedAt(k));
    if (rest > budget) this.clipSlow = rest / budget;
    // (a goal straight from the kickoff: with little to show before it, the blast plays slower instead of
    // the picture standing still after it)
    const spare = budget - rest - c0 / 60;
    if (this.clipSlow === 1 && spare > 0.1) {
      const r = this.cuts.find((c) => c.shot === 'react');
      if (r) {
        const t = (r.b - r.a) / (60 * r.speed);
        r.speed = Math.max(0.4, (r.speed * t) / (t + spare));
        rest = 0;
        for (let k = c0; k < end; k++) rest += 1 / (60 * this.speedAt(k));
      }
    }
    const wideT = Math.max(0, budget - rest / this.clipSlow);
    this.clipPos = Math.max(0, c0 - wideT * 60);
    this.clipCut = -1;
    this.clipBoom = false;
  }

  /** playback speed at a clip frame (1 = real time) */
  private speedAt(k: number): number {
    const c = this.cuts.find((c) => k < c.b) ?? this.cuts[this.cuts.length - 1];
    if (!c) return 1;
    let s = c.speed;
    // slow motion through the shot itself
    if (c.shot === 'chase' || c.shot === 'follow') s *= 0.4 + 0.6 * Math.min(1, Math.max(0, (Math.abs(k - this.clipTi) - 5) / 16));
    return s * this.clipSlow;
  }

  // ------------------------------------------------------------------ rendering
  private camTarget() {
    const w = this.world;
    const c = w.cars[this.me];
    const pos = new V3().copy(c.pos).add(this.visOff[this.me]?.p ?? new V3());
    return { pos, f: c.rot.f, u: c.rot.u, vel: c.vel, onGround: c.onGround, sonic: c.supersonic, ball: new V3().copy(w.ball.pos).add(this.ballOff) };
  }

  private render(dt: number): void {
    // (Chromebook mode: the cars' shadows are gathered into one draw as they update)
    shadowsBegin();
    this.time += dt;
    const w = this.world;
    const alpha = this.paused && this.mode !== 'host' && this.mode !== 'guest' ? 1 : this.acc / TICK;
    const decay = Math.exp(-dt * 9);
    if (w.phase !== 'replay') this.clipReady = false;
    else if (!this.clipReady && this.mode !== 'attract') this.buildClip();
    const replaying = w.phase === 'replay' && this.clip.length > 10 && this.mode !== 'attract';
    this.ui.replay(replaying);

    // ball
    const bp = new V3();
    if (replaying) {
      this.clipT += dt;
      const n = this.clip.length;
      this.clipPos = Math.min(n - 1, this.clipPos + dt * 60 * this.speedAt(Math.floor(this.clipPos)));
      // (between recorded frames, so slow motion stays smooth)
      const i0 = Math.floor(this.clipPos);
      const i1 = Math.min(n - 1, i0 + 1);
      const fk = this.clipPos - i0;
      const f = this.clip[i0];
      const g = this.clip[i1];
      const live = f.live;
      bp.set(f.ball[0] + (g.ball[0] - f.ball[0]) * fk, f.ball[1] + (g.ball[1] - f.ball[1]) * fk, f.ball[2] + (g.ball[2] - f.ball[2]) * fk);
      tq.set(f.ball[3], f.ball[4], f.ball[5], f.ball[6]).slerp(rq.set(g.ball[3], g.ball[4], g.ball[5], g.ball[6]), fk);
      this.ball.update(tv3.set(bp.x, bp.y, bp.z), tq, dt);
      this.ball.mesh.visible = live;
      this.ball.glow.visible = live && this.ball.lit;
      this.ball.shadow.visible = live;
      this.ball.mark(false, dt);
      this.ballPin.visible = false;
      for (let i = 0; i < this.views.length; i++) {
        const cf = f.cars[i];
        const cg = g.cars[i] ?? cf;
        if (!cf) continue;
        const v = this.views[i];
        v.group.visible = cf.alive;
        v.group.position.set(cf.p[0] + (cg.p[0] - cf.p[0]) * fk, cf.p[1] + (cg.p[1] - cf.p[1]) * fk, cf.p[2] + (cg.p[2] - cf.p[2]) * fk);
        v.group.quaternion.set(cf.q[0], cf.q[1], cf.q[2], cf.q[3]).slerp(rq.set(cg.q[0], cg.q[1], cg.q[2], cg.q[3]), fk);
        v.replayed(dt);
        v.boostVis = cf.boost ? 1 : v.boostVis * 0.8;
        v.showTag(false);
        if (cf.boost) this.trail(i, new V3(v.group.position.x, v.group.position.y, v.group.position.z), v.group.quaternion, new V3(), 1, Math.max(0.35, this.speedAt(i0)));
      }
      // the ball goes in again: the explosion again
      if (!live && !this.clipBoom && i0 > this.clipGi) {
        this.clipBoom = true;
        const gb = this.clip[this.clipGi].ball;
        const team = this.clipGoal?.team ?? (gb[1] > 0 ? 0 : 1);
        this.fx.goal(gb[0], gb[1], Math.max(200, gb[2]), team, this.views[this.clipGoal?.scorer ?? -1]?.loadout.boom ?? 0);
        this.stage.flash.color.set(team === 0 ? 0x4a8dff : 0xff8a3a);
        this.flashK = 1;
        this.stage.flash.position.set(gb[0] * S, Math.max(2, gb[2] * S), -gb[1] * S);
        this.audio.goal();
      }
      this.replayCamera(bp, i0, fk, dt);
    } else {
      this.clipT = 0;
      this.ballOff.scale(decay);
      bp.set(this.prevBall.x + (w.ball.pos.x - this.prevBall.x) * alpha, this.prevBall.y + (w.ball.pos.y - this.prevBall.y) * alpha, this.prevBall.z + (w.ball.pos.z - this.prevBall.z) * alpha).add(this.ballOff);
      this.ball.update(tv3.set(bp.x, bp.y, bp.z), this.ballQ, dt);
      this.ball.mesh.visible = w.phase !== 'goal' && w.phase !== 'replay';
      this.ball.glow.visible = this.ball.mesh.visible && this.ball.lit;
      this.ball.shadow.visible = this.ball.mesh.visible;
      this.landMarker(dt);
      // (no pin over the ball: the ring under it is the only marker)
      this.ballPin.visible = false;
      const sp = w.ball.vel.len();
      // Heatseeker: embers shed off the burning ball, more and brighter the hotter it is
      const hot = w.heatOn && w.heat.dir !== 0 && w.phase === 'play' && this.ball.mesh.visible;
      if (hot) {
        const lv = heatLevel(w.heat);
        const v = w.ball.vel;
        // the flame: soft puffs left behind the ball, lagging its speed so they stream out as a comet
        // tail, white-yellow at the ball going orange and red as they swell and fade
        const sp0 = Math.hypot(v.x, v.y, v.z) || 1;
        this.flameAcc += dt * (34 + 46 * lv) * (this.stage.lean ? 0.7 : 1);
        while (this.flameAcc >= 1) {
          this.flameAcc--;
          const j = () => (Math.random() - 0.5) * BALL.R * 0.9;
          const back = BALL.R * (0.3 + Math.random() * 0.5);
          const hot = Math.random();
          const life = 0.22 + 0.22 * lv + Math.random() * 0.12;
          this.fx.spark({ x: bp.x - (v.x / sp0) * back + j(), y: bp.y - (v.y / sp0) * back + j(), z: bp.z - (v.z / sp0) * back + j(), vx: v.x * 0.5 + j() * 2, vy: v.y * 0.5 + j() * 2, vz: v.z * 0.5 + j() * 2 + 60, r: 3, g: 0.8 + hot * (0.4 + lv), b: 0.1 + hot * hot * (0.2 + lv * 0.5), life: life * 1.4, size: 130 + Math.random() * 50 + 70 * lv, grow: 150 + 120 * lv, drag: 3.2, grav: -120, dark: 0, from: 0.15, sh: SH.FIRE }, true);
        }
        this.emberAcc += dt * (24 + 60 * lv);
        while (this.emberAcc >= 1) {
          this.emberAcc--;
          const a = Math.random() * Math.PI * 2;
          const u = Math.random() * 2 - 1;
          const q = Math.sqrt(1 - u * u);
          const r = BALL.R * 0.9;
          const w2 = 0.6 + Math.random() * 0.4;
          this.fx.spark({ x: bp.x + Math.cos(a) * q * r, y: bp.y + Math.sin(a) * q * r, z: bp.z + u * r, vx: -v.x * 0.12 + Math.cos(a) * q * 260, vy: -v.y * 0.12 + Math.sin(a) * q * 260, vz: -v.z * 0.12 + u * 260 + 120, r: 3 * w2, g: (0.7 + 1.5 * lv) * w2, b: (0.1 + 0.6 * lv * lv) * w2, life: 0.35 + Math.random() * 0.35, size: 20 + Math.random() * 26 * (1 + lv), drag: 2.2, grav: -260, sh: SH.ORB });
        }
      }
      // a streak of light behind a hard-hit ball, in the colour of the team that hit it (Heatseeker:
      // a trail of flame whenever it's locked on)
      if ((sp > 2000 || (hot && sp > 400)) && this.ball.mesh.visible) {
        let rb = this.ribbons.get(BALL_RIBBON);
        if (!rb) {
          rb = { r: [new Ribbon()], fx: this.fx, i: BALL_RIBBON, t: 0, at: new V3() };
          this.ribbons.set(BALL_RIBBON, rb);
        }
        // (at most 60 points a second: the streak is as long on a 144 Hz screen)
        if (this.time - rb.t > 0.0155) {
          rb.t = this.time;
          rb.r[0].push(bp.x, bp.y, bp.z, this.time);
        }
      }
      // cars
      for (let i = 0; i < w.cars.length; i++) {
        const c = w.cars[i];
        const v = this.views[i];
        const off = this.visOff[i];
        off.p.scale(decay);
        off.q.slerp(new THREE.Quaternion(), 1 - decay);
        const p = this.prev[i].p;
        const pos = tv3.set(p.x + (c.pos.x - p.x) * alpha + off.p.x, p.y + (c.pos.y - p.y) * alpha + off.p.y, p.z + (c.pos.z - p.z) * alpha + off.p.z);
        const q = carQuat(c, new THREE.Quaternion());
        q.copy(this.prev[i].q).slerp(q, alpha).premultiply(off.q);
        if (this.party) continue;
        v.update(c, pos, q, dt, this.time);
        // down off a jump: dust (or the wet) knocked out from under it, harder the harder it lands
        if (v.landed > 0) {
          const hard = v.landed;
          v.landed = 0;
          if (hard > 260 && pos.z < 60 && w.phase !== 'countdown') {
            const k = Math.min(1, hard / 1100), c0 = this.snowy ? [0.8, 0.84, 0.9] : this.wetK > 0.3 ? [0.55, 0.6, 0.66] : this.realTurf ? [0.3, 0.33, 0.2] : [0.34, 0.35, 0.38];
            this.fx.dust(pos.x, pos.y, Math.round((this.stage.lean ? 5 : 12) * (0.5 + k)), 260 + 420 * k, 36 + 34 * k, c0[0], c0[1], c0[2], 0.5 + 0.3 * k);
            if (i === this.me && this.mode !== 'attract') this.audio.bounce(hard * 0.45, 0.5, 0);
          }
        }
        v.showTag(i !== this.me);
        // (Chromebook mode: far cars drawn with their far meshes)
        if (this.stage.lean) {
          const cp = this.stage.camera.position;
          v.lod(Math.hypot(cp.x / S - pos.x, -cp.z / S - pos.y, cp.y / S - pos.z));
        }
        if (!c.alive) continue;
        const sv = new V3(pos.x, pos.y, pos.z);
        if (c.boosting) this.trail(i, sv, q, c.vel);
        this.sonic(i, sv, q, c.supersonic, c.vel);
        // a slide's smoke: only on the synthetic turf (rubber on it smokes; on grass a slide tears the
        // turf up instead, and in the snow it throws a spray: see scuff)
        // (Chromebook mode: nothing left behind a slide)
        if (!this.stage.lean && !this.realTurf && !this.snowy && c.onGround && c.handbrake > 0.5 && c.vel.len() > 500 && Math.random() < 0.5) {
          for (const sy of [-1, 1]) {
            const o = new THREE.Vector3(-34, sy * 32, -14).applyQuaternion(q);
            this.fx.smoke({ x: sv.x + o.x, y: sv.y + o.y, z: sv.z + o.z, vz: 50, r: 0.42, g: 0.43, b: 0.46, life: 0.7, size: 34, grow: 90, drag: 2 });
          }
        }
        if (c.bodyTouch && c.vel.len() > 900 && Math.random() < 0.5) this.fx.burst(sv.x, sv.y, sv.z, 4, 600, new THREE.Color(2.6, 1.8, 0.8), 14, 0.3, 650);
      }
      if (this.party) {
        this.ball.mesh.visible = this.ball.glow.visible = this.ball.shadow.visible = false;
        for (const j of this.party.update(dt, this.time, this.controls.read())) this.trail(j.i, j.pos, j.q, new V3(), 0.5);
      }
      // camera (the garage hides the match still playing behind it, its sparks too)
      this.fx.group.visible = !(this.inGarage);
      this.gfx.group.visible = !this.fx.group.visible;
      this.podium.group.visible = false;
      if (this.logo) this.logo.visible = !this.stage.map.seal;
      if (this.inGarage) this.garage(dt);
      else if (this.inStudio) this.setStudio(false);
      else if (this.dbgCam) {
        this.stage.camera.fov = this.dbgCam.fov;
        this.stage.camera.updateProjectionMatrix();
        placeCam(this.stage.camera, this.dbgCam.pos, this.dbgCam.look);
      } else if (this.party) {
        const cam = this.stage.camera, sh = this.party.shot(cam.aspect);
        cam.fov = sh.fov;
        cam.updateProjectionMatrix();
        placeCam(cam, sh.pos, sh.look);
        this.cam.pos.copy(sh.pos);
      } else if (this.mode === 'attract' || this.me < 0) this.tvCamera(bp, dt);
      else {
        const c = w.cars[this.me];
        if (c.alive) {
          const t = this.camTarget();
          t.pos.set(this.views[this.me].group.position.x, this.views[this.me].group.position.y, this.views[this.me].group.position.z);
          t.ball.copy(bp);
          // a goal: the ball itself is gone (the rules put it back on the spot), the camera stays on
          // the goal so you see it blow up, thrown about by it or not
          const gl = w.phase === 'goal' ? this.clipGoal : null;
          this.cam.watch = !!gl;
          if (gl) {
            t.ball.set(gl.x * 0.6, gl.y, 380);
            this.cam.behind = false;
            this.cam.orbit.x = this.cam.orbit.y = 0;
          }
          this.cam.update(t, dt);
          this.stage.setHFov(this.cam.fov);
        } else {
          // demolished: hold the camera, watch the ball (or the goal going up)
          if (w.phase === 'goal' && this.clipGoal) bp.set(this.clipGoal.x * 0.6, this.clipGoal.y, 380);
          this.cam.look.x += (bp.x - this.cam.look.x) * Math.min(1, dt * 3);
          this.cam.look.y += (bp.y - this.cam.look.y) * Math.min(1, dt * 3);
          this.cam.look.z += (bp.z - this.cam.look.z) * Math.min(1, dt * 3);
          if (c.demoTimer < 0.1) this.cam.snap(this.camTarget());
        }
        this.cam.apply(this.stage.camera, dt);
        this.opening();
      }
    }

    // the wall panels light up near the ball and the cars
    if (this.ball.mesh.visible) uNear.value[0].set(bp.x, bp.y, bp.z, 1);
    else uNear.value[0].set(0, 0, -99999, 1);
    for (let i = 1; i < 9; i++) {
      const v = this.views[i - 1];
      if (v && v.group.visible && (!w.cars[i - 1] || w.cars[i - 1].alive)) uNear.value[i].set(v.group.position.x, v.group.position.y, v.group.position.z, 0);
      else uNear.value[i].set(0, 0, -99999, 0);
    }
    // (the garage's car lies the grass down under it too: the first free slot)
    if (this.showcase?.group.visible) {
      const free = uNear.value.findIndex((v, k) => k > 0 && v.z < -9999);
      const sp = this.showcase.group.position;
      if (free > 0) uNear.value[free].set(sp.x, sp.y, sp.z, 0);
    }

    // effects
    // (the replay's last shot is in slow motion: the blast in it too)
    this.fx.update(replaying && this.clipBoom ? dt * Math.min(0.62, this.speedAt(this.clipGi + 2)) : dt);
    this.gfx.update(dt);
    this.wreck.update(replaying ? dt * 4 : dt);
    this.updateRibbons();
    this.flashK = Math.max(0, this.flashK - dt * 1.4);
    // the lens streaks round the edges as your car goes supersonic
    {
      const mc = this.me >= 0 ? w.cars[this.me] : undefined;
      const live = !!mc && mc.alive && this.mode !== 'attract' && w.phase !== 'replay' && w.phase !== 'goal';
      const sp = mc ? mc.vel.len() : 0;
      const target = live ? (mc!.supersonic ? 1 : THREE.MathUtils.smoothstep(sp, 1500, 2200) * 0.35) : 0;
      this.stage.speed += (target - this.stage.speed) * Math.min(1, dt * 4);
    }
    this.stage.flash.intensity = this.flashK * this.flashK * 6000;
    const nearGoal = THREE.MathUtils.smoothstep(Math.abs(w.ball.pos.y), 2500, 5000);
    this.excite = Math.max(this.excite - dt * 0.25, nearGoal * 0.5);
    this.scuff(dt);
    // Heatseeker: the hunted net pulses, the ball burns, the bar under the score follows it
    {
      const live = w.heatOn && w.phase === 'play' && this.mode !== 'attract';
      const lv = heatLevel(w.heat);
      this.arena.heatTarget(live ? w.heat.dir : 0, lv);
      this.ball.setHeat(live && w.heat.dir !== 0, lv);
      this.ui.heat(w.heatOn && this.mode !== 'attract' && !this.paused && (w.phase === 'play' || w.phase === 'countdown'), live ? w.heat.dir : 0, lv, w.ball.vel.len());
      const bp = w.ball.pos;
      const cp = this.cam.pos;
      const att = Math.min(1, 2500 / Math.max(800, Math.hypot(bp.x - cp.x, bp.y - cp.y, bp.z - cp.z)));
      this.audio.heatBurn(live && w.heat.dir ? 0.25 + 0.75 * lv : 0, att, 0);
    }
    if (this.stage.work !== this.workNow) this.arena.setWork((this.workNow = this.stage.work));
    this.arena.update(this.time, w.pads, this.excite, w.score, this.ui.clockText(w.clock, w.overtime));
    // the weather: lightning (the sky, the arena and the rain lit, thunder after), the rain's hiss
    {
      const lt = this.lightning.update(this.time, this.stormK > 0.6 && !this.inStudio);
      this.stage.lightning(lt.flash, lt.bolt, this.lightning.strike?.az ?? 0, lt.fresh?.seed);
      this.arena.flash(lt.flash);
      if (lt.fresh) this.audio.thunder(0.4 + lt.fresh.dist * 3.2, lt.fresh.dist < 0.55);
      this.audio.rain(this.inStudio ? 0 : this.rainK);
      this.audio.wind(this.inStudio ? 0 : this.windK);
    }
    this.updateBoards(dt);
    this.dayStep(dt);

    // hud + sound
    if (this.mode !== 'attract') {
      this.ui.score(w.score, w.opts.freeplay ? 0 : w.clock, w.overtime, !!w.opts.freeplay);
      {
        const team = this.me >= 0 ? w.players[this.me]?.team : undefined;
        const items = w.heatOn && team !== undefined ? w.players.map((q, i) => ({ car: i, name: q.name, me: i === this.me, bot: q.bot, on: w.keepers[team] === i, team: q.team })).filter((q) => q.team === team).map(({ team: _t, ...q }) => q) : null;
        // (any change to your team's keeper, yours or a teammate's from the host's snapshots, is announced)
        const kNow = team !== undefined && w.heatOn ? w.keepers[team] : -1;
        if (kNow !== this.seenKeeper) {
          if (this.seenKeeper !== -2 && kNow >= 0 && team !== undefined) this.keeperChanged(team);
          this.seenKeeper = kNow;
        }
        this.ui.keeper(!this.paused && this.time < this.keeperUntil && w.phase !== 'end', items, team ?? 0);
      }
      const c = w.cars[this.me];
      if (c) this.ui.drawBoost(w.devBoost(this.me), w.players[this.me].team, w.devCars.has(this.me) ? 200 : 100);
      if (this.mode === 'guest' && this.guest) {
        const age = performance.now() - this.lastSnapAt;
        const ping = this.lobby?.players.find((p) => p.id === this.myId)?.ping ?? 0;
        this.ui.net(this.guest.reconnecting ? 'RECONNECTING…' : age > 1500 ? 'CONNECTION LOST…' : ping ? `PING ${Math.round(ping)} ms` : '');
        // (nothing from the host for 5 s, though the line says it's open: a stalled line. Made again
        // (net.ts Guest2.lost), and only given up on if that fails for 45 s)
        if (age > 5000 && this.lastSnapAt > 0 && performance.now() - this.stallAt > 2500 && w.phase !== 'end' && !this.guest.reconnecting) this.guest.lost();
        // (a long time trying: how to stop, if they want to; it keeps trying otherwise)
        if (this.guest.downFor > 20000 && !this.toldStuck) {
          this.toldStuck = true;
          this.ui.toast('Still reconnecting to the host… your car is kept for you. Esc, then Leave, to stop trying.', 6000);
        } else if (!this.guest.reconnecting) this.toldStuck = false;
      } else if (this.mode === 'host') this.ui.net(`ROOM ${this.host?.code ?? ''}`);
      else this.ui.net('');
    }
    if (this.audio.ctx) {
      const camQ = this.stage.camera;
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camQ.quaternion);
      for (let i = 0; i < w.cars.length && i < 8; i++) {
        const c = w.cars[i];
        const p = this.views[i].group.position;
        const dx = p.x * S - camQ.position.x;
        const dz = -p.y * S - camQ.position.z;
        const dy = p.z * S - camQ.position.y;
        const d = Math.hypot(dx, dy, dz);
        const pan = (dx * right.x + dz * right.z) / Math.max(1, d);
        this.audio.engine(i, c.vel.dot(c.rot.f), c.input.throttle, c.boosting, c.supersonic, d, pan, c.alive && this.mode !== 'attract', i === this.me);
      }
      this.audio.crowdLevel(this.mode === 'attract' ? 0.15 : this.excite);
      // the music: full in the menus, pulled back under play
      this.audio.music?.setMood(this.mode === 'attract' ? 1 : this.paused ? 0.8 : 0.45);
    }
    shadowsEnd(this.time);
    this.arena.see(this.stage.camera.position);
    // (a light on the move: the reflections follow it, a slice a frame, a round of them every eight seconds)
    if (this.day.on && !this.stage.lean && this.capT > 8 && this.stage.recapture(this.unseen)) {
      this.capT = 0;
      if (this.reflect !== this.stage.movingEnv) this.mirrorOf(this.stage.movingEnv);
      this.carSky();
    }
    this.stage.render(dt);
    this.padsPrev.set(w.pads);
  }

  /** Heatseeker's embers owed to the next frame (fractional) */
  private emberAcc = 0;
  private flameAcc = 0;
  /** the boost ribbons per car (−1: the garage's, BALL_RIBBON: the ball's streak), one per nozzle */
  private ribbons = new Map<number, { r: Ribbon[]; fx: FX; i: number; t: number; at: V3 }>();
  /** the full-detail boost trails (normal mode; ?plaintrail draws the plain ones, to compare) */
  private readonly ribbonBatch = new RibbonBatch();

  /** the ribbon look for car i's equipped trail */
  private ribbonStyle(i: number): RibbonStyle {
    if (i === BALL_RIBBON) {
      // Heatseeker: a comet of flame, longer and whiter the hotter it is
      if (this.world.heatOn && this.world.heat.dir) {
        const lv = heatLevel(this.world.heat);
        // (a thin white-hot core streak; the flame itself is puffs, see the frame loop)
        return { head: new THREE.Color(3, 2.6, 1.9), body: new THREE.Color(3, 1.1 + lv * 0.9, 0.2 + lv * 0.4), life: 0.16 + 0.18 * lv, w0: 20 + 16 * lv, w1: 4, kind: RK.ENERGY };
      }
      const t0 = this.world.touches[0] ? this.world.players[this.world.touches[0][0]]?.team : -1;
      // (as wide as the ball, the band in it a bit under half that; muted, and stronger the faster it goes)
      const s = THREE.MathUtils.smoothstep(this.world.ball.vel.len(), 1700, 3400) * 0.6 + 0.4;
      const body = (t0 === 0 ? new THREE.Color(0.35, 0.85, 1.9) : t0 === 1 ? new THREE.Color(1.9, 0.85, 0.32) : new THREE.Color(1.1, 1.14, 1.22)).multiplyScalar(this.stage.lean ? s * 1.5 : s);
      return { head: body, body, life: 0.85, w0: BALL.R / 1.7, w1: BALL.R / 2.1, kind: RK.BALL };
    }
    const view = i < 0 ? this.showcase : this.views[i];
    const lo = view?.loadout ?? unpackLoadout(0);
    return ribbonOf(lo.trail, view?.team ?? 0, lo.accent);
  }

  /** every ribbon aged and turned to face the camera this frame */
  private updateRibbons(): void {
    const cp = this.stage.camera.position;
    const cam = new THREE.Vector3(cp.x / S, -cp.z / S, cp.y / S);
    // (every trail in one draw; the ones whose effects layer is hidden, the match's behind the garage, left out)
    const B = this.ribbonBatch;
    B.begin(this.time);
    for (const [, rb] of this.ribbons) {
      if (!rb.fx.group.visible) continue;
      const st = this.ribbonStyle(rb.i);
      for (const r of rb.r) B.add(r, this.time, cam, st);
    }
    if (this.fx.group.visible)
      for (const [i, rs] of this.sonics) {
        const team = this.world.players[i]?.team ?? 0;
        // (contrails: a thin white core, the team's colour faint in the air round it)
        const st: RibbonStyle = { head: new THREE.Color(2.6, 2.7, 2.9), body: team === 0 ? new THREE.Color(1.25, 1.6, 2.5) : new THREE.Color(2.5, 1.65, 1.2), life: 0.6, w0: 1.6, w1: 6, kind: 0 };
        for (const r of rs) B.add(r, this.time, cam, st);
      }
    B.end();
  }

  /** supersonic: thin streaks of light off the car's back corners, and a burst as it breaks through */
  private sonics = new Map<number, Ribbon[]>();
  private wasSonic: boolean[] = [];
  /** supersonic: a sonic boom as the car breaks through (a ring of light snapping out across its
   * way, streaks thrown back), then thin contrails of wind off its back corners and roof edges,
   * white with a touch of the team's colour, for as long as it holds the speed */
  private sonic(i: number, pos: V3, q: THREE.Quaternion, on: boolean, vel?: V3): void {
    if (on && !this.wasSonic[i]) {
      const team = this.world.players[i]?.team ?? 0;
      const sp = vel ? vel.len() : 0;
      const d: [number, number, number] = vel && sp > 1 ? [vel.x / sp, vel.y / sp, vel.z / sp] : (() => {
        const f = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
        return [f.x, f.y, f.z] as [number, number, number];
      })();
      this.fx.sonicBoom(pos.x - d[0] * 40, pos.y - d[1] * 40, pos.z + 30 - d[2] * 40, d, new THREE.Color(team === 0 ? 0x2f7bff : 0xff6a10));
    }
    this.wasSonic[i] = on;
    if (!on) return;
    let rs = this.sonics.get(i);
    const lean = this.stage.lean;
    if (!rs) {
      rs = lean ? [new Ribbon(), new Ribbon()] : [new Ribbon(), new Ribbon(), new Ribbon(), new Ribbon()];
      this.sonics.set(i, rs);
    }
    const pts: [number, number, number][] = [[-50, -44, 24], [-50, 44, 24], [-34, -30, 50], [-34, 30, 50]];
    rs.forEach((r, k) => {
      const o = new THREE.Vector3(...pts[k]).applyQuaternion(q);
      r.push(pos.x + o.x, pos.y + o.y, pos.z + o.z, this.time);
    });
  }

  /** a boost trail from car i's bells (i < 0: the garage's car), in the style it has equipped: a
   * ribbon of light from each and what comes off it (boosts.ts); `parts` scales how much, `lk` how long */
  private trail(i: number, pos: V3, q: THREE.Quaternion, vel: V3, lk = 1, parts = 1): void {
    const view = i < 0 ? this.showcase : this.views[i];
    const lo = view?.loadout ?? unpackLoadout(0);
    const fx = i < 0 ? this.gfx : this.fx;
    const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(q);
    const jets = view?.jets.length ? view.jets : [new THREE.Vector3(-58, 11, 8), new THREE.Vector3(-58, -11, 8)];
    let rb = this.ribbons.get(i);
    if (!rb || rb.fx !== fx || rb.r.length !== jets.length) {
      rb = { r: jets.map(() => new Ribbon()), fx, i, t: -1, at: new V3() };
      this.ribbons.set(i, rb);
    }
    const noz = jets.map((jet) => jet.clone().applyQuaternion(q).add(new THREE.Vector3(pos.x, pos.y, pos.z)));
    noz.forEach((p, k) => rb!.r[k].push(p.x, p.y, p.z, this.time));
    // (the time since it last boosted, unless that was a while ago; in a replay, its speed from that too)
    const gap = this.time - rb.t;
    const dt = gap > 0 && gap < 0.1 ? gap : 1 / 60;
    let v = vel;
    if (gap > 0 && gap < 0.1 && vel.len() < 1 && i >= 0) v = new V3((pos.x - rb.at.x) / dt, (pos.y - rb.at.y) / dt, (pos.z - rb.at.z) / dt);
    rb.t = this.time;
    rb.at.set(pos.x, pos.y, pos.z);
    const mid = noz[0].clone().lerp(noz[noz.length - 1], 0.5);
    shed(lo.trail, { fx, noz, mid, back, vel: v, team: view?.team ?? 0, accent: lo.accent, dt, time: this.time, parts, lk });
    // the glare at each bell (drawn for this one frame)
    const st = this.ribbonStyle(i);
    for (const p of noz) {
      const e = { x: p.x, y: p.y, z: p.z, r: st.head.r, g: st.head.g, b: st.head.b, life: dt * 1.5 };
      fx.spark({ ...e, size: 58 + Math.random() * 14, sh: SH.STAR, ph: 0, spin: 0 }, true);
      fx.spark({ ...e, r: st.body.r, g: st.body.g, b: st.body.b, size: 96, a: 0.55, sh: SH.GLOW }, true);
    }
  }

  /** the garage: your car on the centre spot, the camera orbiting it */
  private showcase: CarView | null = null;
  /** the menus' showroom: your car on a turntable, turning, the camera still (the garage orbits) */
  private hero = false;
  private readonly podium = buildPodium();
  /** the garage opened from an online lobby (its Back returns to the lobby) */
  private lobbyGarage = false;
  private get inGarage(): boolean {
    return !!this.showcase && (this.mode === 'attract' || this.lobbyGarage);
  }
  /** the arena and time of day, for the boards */
  private lookNames = 'Poplar Park · Afternoon';
  /** how wet the pitch is (0 dry, 0.8 rain, 1 a storm), how lit the day is, and the spray's drops */
  private wetK = 0;
  private dayK = 1;
  private ballVz = 0;
  private readonly dropCol = new THREE.Color(0.75, 0.8, 0.88);
  /** the weather now, and the storm's lightning */
  private weather: WeatherId = 'clear';
  private lightning = new Lightning();
  private logo: THREE.Object3D | null = null;
  /** the garage's car is showing off its boost trail */
  private previewTrail = false;
  /** the showroom's boost button is held */
  private showBoost = false;
  private buildShowcase(): void {
    if (this.showcase) this.field.remove(this.showcase.group);
    // (the garage's build, blue or orange, its team colour on the car)
    const t = this.ui.profile.gTeam ?? 0;
    const v = (this.showcase = new CarView(t, this.ui.carColor(t), this.ui.profile.name, this.ui.carPaint(t), false));
    v.setEnv(this.reflect);
    this.field.add(v.group);
  }
  /** the showroom (normal mode's menus and garage): the car on its turntable out on the park's
   * grass at sunset, the snow peaks and the sky behind it, whatever arena the next match is in */
  private inStudio = false;
  private setStudio(on: boolean): void {
    this.inStudio = on;
    // (out of the showroom: the bowl back before the arena's own look goes on)
    if (!on) this.arena.showroom(false);
    if (on) {
      this.setLook('park', 'sunset');
      this.arena.showroom(true);
    }
    // (back to the next match's arena: the lobby's, or your own pick)
    else if (this.lobby) this.lobbyLook(this.lobby);
    else this.myLook();
  }

  private garage(dt: number): void {
    const v = this.showcase!;
    // (the showroom: normal mode, for the menus' turntable and the garage alike)
    const studio = !this.stage.lean;
    if (studio !== this.inStudio) this.setStudio(studio);
    // (the turntable under the car on the main page, and in the garage's showroom too)
    const onTable = this.hero || studio;
    const lift = onTable ? PODIUM_H : 0;
    v.group.position.set(0, 0, v.rest + lift);
    // (the showroom: the car turns on the turntable; the garage: it stands still and the camera goes round)
    // (it sways about its best side, nose toward you: all the way round it showed its back half the time)
    if (this.hero) v.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (this.inStudio ? -Math.PI / 2 - 0.2 : -0.75) - 0.35 - 0.75 * Math.cos(this.time * 0.24));
    else v.group.quaternion.identity();
    v.group.visible = true;
    const boosting = this.previewTrail || this.showBoost;
    v.idle(this.time, dt, boosting);
    this.podium.group.visible = onTable;
    this.logo ??= this.arena.root.getObjectByName('centreLogo') ?? null;
    if (this.logo) this.logo.visible = !this.hero && !this.stage.map.seal;
    this.podium.update(this.time);
    if (boosting) this.trail(-1, new V3(0, 0, v.rest + lift), v.group.quaternion, new V3(), 0.4);
    if (this.hero) {
      // a low three-quarter shot, the car to the right of the menu, the camera breathing a little
      // (in the showroom: toward the low sun, its glow along the peaks behind the car)
      const a = (this.inStudio ? -Math.PI / 2 - 0.2 : -0.75) + Math.sin(this.time * 0.13) * 0.08;
      // (in the showroom: lower and tilted up, so the sunset and the peaks fill the top of the frame)
      // (on a tall window further off, so the whole car stays in the picture)
      const wide = Math.min(1, this.stage.camera.aspect / 1.7), far = 430 / wide;
      const cz = this.inStudio ? 58 : 64;
      const cam = new V3(Math.cos(a) * far, Math.sin(a) * far, cz + Math.sin(this.time * 0.21) * 8);
      const d = new V3(-cam.x, -cam.y, 0).norm();
      // (the look point pushed off to the left of the car, so the car sits right of centre)
      const left = new V3(-d.y, d.x, 0);
      this.stage.camera.fov = 38;
      this.stage.camera.updateProjectionMatrix();
      placeCam(this.stage.camera, cam, new V3(left.x * 92 * wide, left.y * 92 * wide, this.inStudio ? 72 : 66));
    } else {
      const a = this.time * 0.35;
      this.stage.camera.fov = 38;
      this.stage.camera.updateProjectionMatrix();
      // (offset so the car sits right of the menu)
      placeCam(this.stage.camera, new V3(Math.cos(a) * 450, Math.sin(a) * 450, 84), new V3(Math.sin(a) * 88, -Math.cos(a) * 88, 52));
    }
    if (this.dbgCam) {
      this.stage.camera.fov = this.dbgCam.fov;
      this.stage.camera.updateProjectionMatrix();
      placeCam(this.stage.camera, this.dbgCam.pos, this.dbgCam.look);
    }
    v.showTag(false);
    for (const cv of this.views) cv.group.visible = false;
    this.ball.mesh.visible = this.ball.glow.visible = this.ball.shadow.visible = false;
    this.ballPin.visible = false;
    void dt;
  }

  /** Heatseeker: until when the keeper panel stays up (game time) */
  private keeperUntil = 0;
  /** the keeper last announced (−2: none yet this match) */
  private seenKeeper = -2;

  /** in a match you're playing (not the menus, not the attract loop) */
  private inMatch(): boolean {
    return this.mode === 'offline' || this.mode === 'host' || this.mode === 'guest';
  }

  /** Heatseeker: make car your team's keeper (from its next spawn); a guest asks the host */
  pickKeeper(car: number): void {
    const w = this.world;
    const team = this.me >= 0 ? w.players[this.me]?.team : undefined;
    if (!w.heatOn || team === undefined || w.players[car]?.team !== team || w.keepers[team] === car) return;
    w.setKeeper(team, car);
    if (this.mode === 'guest') this.guest?.send({ t: 'keeper', car });
  }

  /** G: the keeper's spot goes to the next car on your team */
  private cycleKeeper(): void {
    const w = this.world;
    const team = w.players[this.me]?.team;
    if (team === undefined) return;
    const mine = w.players.map((q, i) => (q.team === team ? i : -1)).filter((i) => i >= 0);
    if (mine.length < 2) {
      this.keeperUntil = this.time + 2.5;
      return;
    }
    const at = mine.indexOf(w.keepers[team]);
    this.pickKeeper(mine[(at + 1) % mine.length]);
  }

  /** a team's keeper changed: say so to that team (the panel, the feed) */
  private keeperChanged(team: number): void {
    const w = this.world;
    if (this.me < 0 || w.players[this.me]?.team !== team) return;
    const k = w.keepers[team];
    this.keeperUntil = this.time + 3;
    this.ui.feed(`Keeper: ${k === this.me ? 'you' : (w.players[k]?.name ?? '?')} · from the next kickoff`, team);
    this.audio.ui();
  }

  /** a fixed camera for screenshots: __boost.debugCam([x,y,z],[x,y,z],fov) in sim cm */
  dbgCam: { pos: V3; look: V3; fov: number } | null = null;
  debugCam(p: number[] | null, l?: number[], fov = 60): void {
    this.dbgCam = p && l ? { pos: new V3(p[0], p[1], p[2]), look: new V3(l[0], l[1], l[2]), fov } : null;
  }

  /** before the first kickoff: round the arena from the far corner and down in behind your car as the count starts */
  private introOn = false;
  private opening(): void {
    const w = this.world, wait = w.phaseT - 3;
    const on = w.phase === 'countdown' && wait > 0 && !w.overtime && !w.opts.freeplay && !w.score[0] && !w.score[1] && w.clock > w.opts.minutes * 60 - 0.05 && !this.paused;
    if (on !== this.introOn) {
      this.introOn = on;
      const P = this.plan, L = this.stage.map, sky: string[] = [];
      if (on) {
        const t0 = TIMES[P.t0].name, t1 = TIMES[P.t1].name.toLowerCase(), w0 = WEATHERS[P.w0].name, w1 = WEATHERS[P.w1].name.toLowerCase();
        if (!L.always) sky.push(P.t0 === P.t1 ? t0 : `${t0} into ${t1}`);
        if (!L.still) sky.push(P.w0 === P.w1 ? (P.w0 === 'clear' ? 'clear skies' : w0.toLowerCase()) : `${P.w0 === 'clear' ? 'clear' : w0.toLowerCase()}, then ${P.w1 === 'clear' ? 'clearing' : w1}`);
        else sky.push(L.always === 'sunset' ? 'sundown' : 'still water');
      }
      const say = sky.join(', ');
      const of = (t: number) => w.players.filter((p) => p.team === t).map((p) => p.name);
      this.ui.intro(on ? { place: L.name, sky: say.charAt(0).toUpperCase() + say.slice(1), teams: [of(0), of(1)], me: w.players[this.me]?.name ?? '' } : null);
    }
    if (!on) return;
    const cam = this.stage.camera, me = w.cars[this.me].pos;
    const u = THREE.MathUtils.clamp(1 - wait / INTRO, 0, 1), e = THREE.MathUtils.smootherstep(u, 0, 1);
    const sy = Math.sign(me.y) || -1, sx = Math.sign(me.x) || 1;
    const at = cam.position, q = cam.quaternion, fov = cam.fov;
    // (a curve: the far corner, over the middle, in behind the car)
    const a = new THREE.Vector3(-sx * 3300 * S, 1680 * S, sy * 3700 * S), b = new THREE.Vector3(sx * 2900 * S, 1150 * S, -sy * 900 * S);
    const p = a.multiplyScalar((1 - e) * (1 - e)).addScaledVector(b, 2 * e * (1 - e)).addScaledVector(at, e * e);
    const l = new THREE.Vector3(0, 420 * S, -sy * 2600 * S).lerp(new THREE.Vector3(me.x * S, 120 * S, -me.y * S), THREE.MathUtils.smoothstep(u, 0.15, 0.8));
    const own = q.clone();
    at.copy(p);
    cam.up.set(0, 1, 0);
    cam.lookAt(l);
    q.slerp(own, THREE.MathUtils.smootherstep(u, 0.6, 1));
    cam.fov = THREE.MathUtils.lerp(62, fov, e);
    cam.updateProjectionMatrix();
  }

  /** the winners' show (party.ts), from the last whistle till the next match or the menu */
  private party: Party | null = null;
  private partyEnd: (() => void) | null = null;
  private endParty(): void {
    this.partyEnd = null;
    if (!this.party) return;
    this.party.end();
    this.party = null;
    this.ui.winners(null);
  }

  /** the broadcast camera (menu backdrop, spectating): high on the side, tracking the ball */
  private tvCam = new V3(-5200, 0, 2200);
  private tvLook = new V3();
  private tvSnap = true;
  private tvCamera(bp: V3, dt: number): void {
    const t = this.time * 0.05;
    const want = new V3(Math.cos(t) * 3300, Math.max(-3800, Math.min(3800, bp.y * 0.5 + Math.sin(t) * 1400)), 1000 + Math.sin(t * 1.7) * 350);
    const k = this.tvSnap ? 1 : Math.min(1, dt * 0.8);
    this.tvCam.x += (want.x - this.tvCam.x) * k;
    this.tvCam.y += (want.y - this.tvCam.y) * k;
    this.tvCam.z += (want.z - this.tvCam.z) * k;
    const kl = this.tvSnap ? 1 : Math.min(1, dt * 2.5);
    this.tvSnap = false;
    this.tvLook.x += (bp.x * 0.8 - this.tvLook.x) * kl;
    this.tvLook.y += (bp.y - this.tvLook.y) * kl;
    this.tvLook.z += (bp.z * 0.5 - this.tvLook.z) * kl;
    this.stage.camera.fov = 58;
    this.stage.camera.updateProjectionMatrix();
    placeCam(this.stage.camera, this.tvCam, this.tvLook);
    this.cam.pos.copy(this.tvCam);
  }

  private replayCamera(bp: V3, i0: number, fk: number, dt: number): void {
    const ci = Math.max(0, this.cuts.findIndex((c) => i0 < c.b));
    const cut = this.cuts[ci] ?? this.cuts[this.cuts.length - 1];
    const snap = ci !== this.clipCut;
    this.clipCut = ci;
    const gb = this.clip[this.clipGi].ball;
    const gy = Math.sign(this.clipGoal?.y ?? gb[1]) || 1;
    const goalY = gy * ARENA.Y;
    if (snap) this.rcSide = (gb[0] || 1) > 0 ? 1 : -1;
    const sx = this.rcSide;
    const want = new V3();
    const look = new V3().copy(bp);
    let fov = 60;
    let kp = 3;
    let kl = 7;
    // where a car or the ball is between two frames
    const at = (k: number, i: number) => {
      const f = this.clip[Math.min(this.clip.length - 1, k)];
      const g = this.clip[Math.min(this.clip.length - 1, k + 1)];
      const p = i < 0 ? f.ball : f.cars[i]?.p;
      const q = i < 0 ? g.ball : g.cars[i]?.p;
      if (!p || !q) return null;
      return new V3(p[0] + (q[0] - p[0]) * fk, p[1] + (q[1] - p[1]) * fk, p[2] + (q[2] - p[2]) * fk);
    };
    switch (cut.shot) {
      case 'wide': {
        // the broadcast camera, high on the far side
        want.set(-sx * 3900, Math.max(-3700, Math.min(3700, bp.y * 0.7)), 1350);
        look.set(bp.x * 0.7, bp.y, bp.z * 0.5);
        fov = 55;
        kp = 1.6;
        kl = 4;
        break;
      }
      case 'chase': {
        // behind the scorer, the ball ahead
        const c = this.clipWho >= 0 ? at(i0, this.clipWho) : null;
        if (!c) {
          want.set(bp.x - sx * 900, bp.y - gy * 1400, bp.z + 500);
          break;
        }
        const d = new V3(bp.x - c.x, bp.y - c.y, 0);
        if (d.len() < 1) d.set(0, gy, 0);
        d.norm();
        want.set(c.x - d.x * 560, c.y - d.y * 560, Math.max(c.z, 17) + 210);
        look.set(c.x + (bp.x - c.x) * 0.55, c.y + (bp.y - c.y) * 0.55, c.z + (bp.z - c.z) * 0.55 + 60);
        fov = 72;
        kp = 5;
        kl = 8;
        break;
      }
      case 'follow': {
        // trailing the ball towards the goal
        const p = at(Math.max(0, i0 - 3), -1) ?? bp;
        const d = new V3(bp.x - p.x, bp.y - p.y, 0);
        if (d.len() < 1) d.set(0, gy, 0);
        d.norm();
        want.set(bp.x - d.x * 900, bp.y - d.y * 900, bp.z + 300);
        look.set(bp.x + (0 - bp.x) * 0.25, bp.y + (goalY - bp.y) * 0.25, bp.z + (320 - bp.z) * 0.25);
        fov = 68;
        kp = 3.5;
        break;
      }
      case 'goal': {
        if (this.goalView === 0) {
          // inside the goal, the ball coming at the lens
          want.set(Math.max(-450, Math.min(450, gb[0] * 0.3)), gy * (ARENA.Y + 640), 420);
          fov = 78;
        } else if (this.goalView === 1) {
          // low, out beside the post, across the goal mouth
          want.set(sx * (ARENA.GOAL_W + 900), gy * (ARENA.Y - 1000), 190);
          look.set(bp.x * 0.6, bp.y + (goalY - bp.y) * 0.45, bp.z * 0.6 + 120);
          fov = 64;
        } else {
          // high on the far side, looking down across the mouth
          want.set(-sx * 2100, gy * (ARENA.Y - 1500), 1100);
          look.set(bp.x * 0.6, bp.y + (goalY - bp.y) * 0.4, bp.z * 0.6 + 130);
          fov = 60;
        }
        kp = 0;
        kl = 9;
        break;
      }
      case 'react': {
        // out in front of the goal, low: the blast filling the picture and the cars it throws coming
        // over your head, drawing back slowly as it grows
        const t = Math.min(1, (i0 - cut.a) / Math.max(1, cut.b - cut.a));
        want.set(sx * (900 + t * 350), gy * (ARENA.Y - 2350 - t * 650), 330 + t * 170);
        look.set(gb[0] * 0.35, goalY, 520);
        fov = 72;
        kp = 4;
        kl = 4;
        break;
      }
    }
    if (snap) {
      this.replayCam.copy(want);
      this.replayLook.copy(look);
    } else {
      const a = Math.min(1, dt * kp);
      const b = Math.min(1, dt * kl);
      this.replayCam.x += (want.x - this.replayCam.x) * a;
      this.replayCam.y += (want.y - this.replayCam.y) * a;
      this.replayCam.z += (want.z - this.replayCam.z) * a;
      this.replayLook.x += (look.x - this.replayLook.x) * b;
      this.replayLook.y += (look.y - this.replayLook.y) * b;
      this.replayLook.z += (look.z - this.replayLook.z) * b;
    }
    this.stage.camera.fov = fov;
    this.stage.camera.updateProjectionMatrix();
    placeCam(this.stage.camera, this.replayCam, this.replayLook);
  }

  // ------------------------------------------------------------------ boot helpers
  /** compile every shader up front so the first boost / goal doesn't hitch */
  async warm(): Promise<void> {
    // (the sky over the first arena, asked for when its look was set: worth a moment's wait)
    const again = () => {
      this.lookKey = '';
      this.setLook(...(this.lookArgs as Parameters<Game['setLook']>));
    };
    const sky = this.stage.look.sky;
    if (sky) {
      await Promise.race([fetchSky(sky.id), new Promise((ok) => setTimeout(ok, 1500))]);
      again();
    }
    this.stage.onSky = again;
    // what the menu shows compiles on the GPU's own threads. In Chromebook mode what the cars mirror doesn't need
    // the arena drawn first, so it goes on them before that: put on after, every paint was compiled twice over
    this.warmed = true;
    if (this.stage.lean) {
      this.capture();
      this.stage.leanNow();
    }
    await this.stage.compile(this.stage.scene);
    if (!this.stage.lean) this.capture();
    this.stage.render(0.016);
    // (the programs a moving light's reflections need, made now and not in a match)
    this.stage.warmMoving(this.unseen);
    this.stage.expectLit = true;
    // everything else (explosions, sparks, the other paints) compiles behind the menu, on throwaway
    // copies off the scene: the programs are shared by everything that draws the same way
    void this.warmRest();
  }

  private async warmRest(): Promise<void> {
    const g = new THREE.Group();
    const fx = new FX();
    g.add(fx.group);
    for (const [k, boom] of [0, 1, 2, 3, 4, 5].entries()) fx.preview(k * 400, 0, 300, k % 2, boom, 0.3);
    fx.goal(0, 0, 300, 0);
    fx.demo(0, 0, 100);
    // (the short-lived parts first, the goal's flares among them (0.6 s): gone by the end of the run below)
    for (let k = 0; k < 3; k++) fx.update(0.016);
    try {
      await this.stage.compile(g, this.stage.scene);
    } catch (e) {
      console.warn('[boost] background compile', e);
    }
    for (let k = 0; k < 37; k++) fx.update(0.016);
    for (const [k, finish] of [0, 1, 2, 3].entries()) {
      const v = new CarView(k % 2, packLoadout({ finish, trail: k }), 'warm');
      v.setEnv(this.reflect);
      g.add(v.group);
    }
    try {
      await this.stage.compile(g, this.stage.scene);
    } catch (e) {
      console.warn('[boost] background compile', e);
    }
  }

  /** url switches for tests and links */
  boot(): void {
    const q = new URLSearchParams(location.search);
    const join = q.get('join');
    this.attract();
    if (q.get('auto')) this.playOffline(Number(q.get('size') ?? 2), Number(q.get('skill') ?? 0.55), Number(q.get('min') ?? 5));
    else if (q.get('free')) this.freeplay();
    else if (join) {
      // (an invite link: name the car first if it hasn't been)
      this.ui.needName(() => {
        this.ui.screen('s-online');
        this.ui.setJoinCode(join.toUpperCase());
        this.joinLobby(join);
      });
    }
    void ARENA;
    void BALL;
    void makeCode;
    void TEAM_COLORS;
    void (null as unknown as LobbyPlayer);
  }
}

/** the pointer over a small ball: a yellow arrowhead pointing down at it, dark-edged so it reads on any ground */
function ballPinSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.moveTo(10, 10);
  g.lineTo(54, 10);
  g.lineTo(32, 52);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(16, 18, 32, 0.85)';
  g.stroke();
  g.fillStyle = '#ffe14a';
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
  sp.center.set(0.5, 0);
  sp.scale.set(0.06, 0.06, 1);
  sp.renderOrder = 20;
  sp.frustumCulled = false;
  sp.visible = false;
  return sp;
}

/** the LED boards' colours */
const BOARD = { white: '#e8f0ff', blue: '#4a9dff', orange: '#ff8a2a', gold: '#ffd34a', volt: '#d4ff3a' };
const teamHex = (t: number) => (t === 0 ? BOARD.blue : t === 1 ? BOARD.orange : BOARD.white);
