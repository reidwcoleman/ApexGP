import type { Track } from '../world/Track.ts';
import { CarPhysics, F1_SPEC, DMG, wetGrip, circuitSpec, type CarSpec, type DriveInput, type DamageMode } from '../sim/CarPhysics.ts';
import { AIDriver, MISTAKE, VSC_SPEED, type Neighbour } from '../sim/AIDriver.ts';
import { RacingProfile } from '../sim/RacingProfile.ts';
import { AILearning, CornerClock, eliteLevel } from '../sim/AILearning.ts';
import { TEAMS, type Entry } from './Teams.ts';
import { PitLane, fitTyres, newPitState, DRY_COMPOUNDS, COMPOUNDS, isDry, tyreTypeFor, type Compound, type PitState, type PitNeighbour } from './Pit.ts';
import { Weather, type WeatherPlan, type WeatherState } from '../world/Weather.ts';

/**
 * Race session: grid, start lights, the physics/AI step, timing & scoring,
 * DRS, car-to-car contact, finish.
 */

export type RacePhase = 'grid' | 'lights' | 'racing' | 'finished';
/**
 * Track limits: 'strict' — all four wheels off at speed is an offence, three
 * warnings then +5 s; 'lenient' (default) — only a clear excursion (well past the
 * kerb, not a brief moment) that gained time counts, five warnings before a
 * penalty; 'off' — never.
 */
export type TrackLimitsMode = 'off' | 'lenient' | 'strict';
export type RaceMode = 'race' | 'timetrial';

export interface RaceOptions {
  mode: RaceMode;
  laps: number;
  /** multiplies every AI's pace (0.9 easy … 1.0 legend) */
  difficulty: number;
  playerEntry: Entry;
  /** 0-based grid slot for the player */
  playerGrid: number;
  entries: Entry[];
  /** the player's starting compound ('auto' = the team picks for the conditions; AI choose their own) */
  playerCompound?: Compound | 'auto';
  /** the session's forecast */
  weather: WeatherPlan;
  /** starting order from qualifying (overrides playerGrid) */
  gridOrder?: Entry[];
  /** crash damage (default full) */
  damage?: DamageMode;
  /** the player's car (career upgrades); AI cars run the base spec */
  playerSpec?: CarSpec;
  /** the rivals' car (the career develops it through the season); the base car when absent */
  aiSpec?: CarSpec;
  /** Dynamic difficulty: the AI's pace drifts (±2.5%) toward the player's during the race */
  dynamicAI?: boolean;
  /**
   * The AI drivers bring what they learned of this circuit (and their development) from earlier
   * races (localStorage, see AILearning) and keep what they learn today (`saveLearning`). Without it
   * they still learn the circuit during the race, from scratch.
   */
  learning?: boolean;
  /** track-limit rules (default lenient) */
  trackLimits?: TrackLimitsMode;
  /**
   * The race's randomness (launches, mistakes, strategy calls, failures, pit
   * stops): the same seed replays the same race; omit it for a fresh one.
   */
  seed?: number;
  /**
   * The weekend: every driver's form and the qualifying spread. Pass the same
   * value to the qualifying session and the race so they agree (default: from seed).
   */
  formSeed?: number;
  /**
   * An online race (src/online): the cars of the entries `remote` says are driven elsewhere — the
   * other players' cars, and on a guest's machine the host's AI too — are moved by the network, not
   * simulated here. `contact` false: the network's cars ghost through everyone.
   */
  online?: { remote: (e: Entry) => boolean; contact: boolean };
}

/** an online race's hook: runs at the start and the end of every Race.update */
export interface RaceNet {
  before(race: Race, dt: number): void;
  after(race: Race, dt: number): void;
}

/** a small fast seeded generator (0 … 1) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function strHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** a roughly normal number (mean 0, sd ≈ 1, within ±3) */
function gauss(r: () => number): number {
  return (r() + r() + r() - 1.5) * 2;
}

/**
 * An AI driver's pace factor: difficulty × car × driver. The car and driver
 * spreads are compressed so the field covers ~2% like a real grid, not ~6%
 * (around the grid's mean deficit, ~2.8%, so the field as a whole is as quick
 * as before the squeeze: the packs stay together instead of stringing out).
 */
export function aiPace(entry: Entry, difficulty: number): number {
  const car = 1 - (1 - entry.team.pace) * 0.36 - 0.0025;
  const driver = 0.988 + entry.driver.skill * 0.012;
  return difficulty * car * driver;
}

/**
 * The fastest pace (fraction of the speed profile) a solo AI can hold at each circuit without
 * overdriving: above it the car runs wide, lifts and loses time (at Suzuka 1.0 is a second slower
 * than 0.97). Measured with `tools/aipace.mjs <track> 0.95,…,1.03` (best of laps 2–3, nothing off
 * the road); re-run after a change to the physics, the profile or the AI's driving.
 */
export const LIMIT_PACE: Record<string, number> = {
  monza: 1.03, spa: 1.0, silverstone: 1.0, suzuka: 0.97, montreal: 0.98, melbourne: 1.03, spielberg: 1.03,
  zandvoort: 0.97, austin: 0.98, interlagos: 0.97, hungaroring: 0.97, sakhir: 1.02, mexico: 1.02, yasmarina: 0.98,
  // the scenic road courses (measured 2026-10-20 with the rubbered-line physics)
  serena: 1.0, bergsee: 1.03, redmesa: 1.02,
};
/**
 * A pace as the AI drives it at this circuit: unchanged in the midfield of the difficulties, and the
 * top of the range (Elite, Legend) mapped onto the circuit's limit — a Legend at 1.0 drives the
 * fastest the car can be driven there, never past it into a slower, scrappier lap.
 */
export function limitedPace(pace: number, circuit: string): number {
  const L = LIMIT_PACE[circuit] ?? 1;
  const knee = Math.min(L, 1) - 0.045;
  return pace <= knee ? pace : knee + ((pace - knee) * (L - knee)) / (1 - knee);
}

/**
 * AI qualifying laps at Monza: fitted to the AI's own flying laps on softs with
 * low fuel (T ≈ 26.9 + 50.8 / pace s in the dry), scaled for the conditions by
 * the speed profile at the grip the right tyre would have, plus a little
 * randomness. `gripNow` is that grip (1 = dry).
 */
export function aiQualifyingTime(entry: Entry, difficulty: number, wetFactor = 1, trackScale = 1): number {
  const pace = aiPace(entry, difficulty);
  const g = (Math.random() + Math.random() + Math.random() - 1.5) * 0.25;
  // fitted at Monza; other circuits scale by their speed-profile lap relative to Monza's
  return (26.9 + 50.8 / pace - 0.15) * trackScale * wetFactor + g;
}

export interface Competitor {
  id: number;
  entry: Entry;
  car: CarPhysics;
  ai: AIDriver | null;
  isPlayer: boolean;
  /** dynamic difficulty: 0 … 1, how hard this car is chasing a player who broke away from it */
  chaseBoost: number;
  /** 0..1: the player has caught this car — its dynamic lift is set aside so it can be passed */
  passWin: number;
  /** laps completed (−1 until the first crossing of the line from the grid) */
  laps: number;
  lapDist: number;
  raceDist: number;
  lapStart: number;
  lastLap: number;
  bestLap: number;
  lapTimes: number[];
  sector: number;
  sectorStart: number;
  sectorTimes: [number, number, number];
  lastSectors: [number, number, number];
  bestSectors: [number, number, number];
  position: number;
  gapLeader: number;
  gapAhead: number;
  finished: boolean;
  finishTime: number;
  drsEligible: boolean;
  drsZone: number;
  lapValid: boolean;
  penalty: number;
  /** track-limit warnings this race (reset after each penalty) */
  warnings: number;
  limitsOff: boolean;
  /** lenient track limits: the current excursion — time off, the time the stretch should have taken, went well past the kerb */
  exT: number;
  exExpect: number;
  exFar: boolean;
  exS: number;
  compound: Compound;
  compoundsUsed: Compound[];
  pit: PitState;
  /** AI: lap on which to stop (−1 = no stop planned) */
  pitLap: number;
  /** AI: the race's planned stops (laps, ascending; the next one is mirrored in pitLap) */
  pitPlan: number[];
  /** the planned stop is a weather call (cancelled if conditions swing back) */
  weatherCall: boolean;
  stops: number;
  /** seconds left of pit-exit protection: no contact with cars on the track while merging */
  pitGhost: number;
  /** metres of pit-exit protection left (through the first corners after the exit) */
  pitGhostM: number;
  /** wants to pit and is closing on the pit entry (moves to the pit side; no contact near the entry) */
  pitApproach: boolean;
  /** laps completed at the last stop (−9: none yet) */
  pitLastLap: number;
  /** ring of checkpoint pass times (every CP metres) for timing gaps */
  cpTimes: Float64Array;
  cpIndex: number;
  contactTimer: number;
  /** being lapped by a car close behind: blue flags */
  blueFlag: boolean;
  /** out of the race (car destroyed or broken): DNF */
  retired: boolean;
  /** race time of the retirement */
  retiredAt: number;
  /** the marshals have craned the wreck away: no longer on the track */
  removed: boolean;
  /** seconds a retired car has sat still */
  stopTimer: number;
  /** today's form: pace multiplier for this race weekend (AI; ≈1 ± 1%) */
  form: number;
  /** AI: race distance (laps) at which a mechanical failure strikes (−1: a reliable day), and seconds it limps before stopping */
  failLap: number;
  failT: number;
  failDur: number;
  /** the lap the strategist last looked at an undercut / overcut */
  stratLap: number;
  /** a mistake already reported (so each is announced once) */
  errSeen: number;
  /** seconds of no car-to-car contact after being put back on the track */
  resetGhost: number;
  /** online: the network moves this car (another player's, or the host's AI on a guest) */
  remote: boolean;
  /** online: the owner says it's in the pit lane / reset (no contact) */
  netGhost: boolean;
}

export interface RaceEvent {
  kind:
    | 'fastest-lap'
    | 'personal-best'
    | 'sector'
    | 'drs-enabled'
    | 'track-limits'
    | 'penalty'
    | 'final-lap'
    | 'finish'
    | 'lap'
    | 'contact'
    | 'lights-out'
    | 'pit-in'
    | 'pit-forced'
    | 'pit-stop'
    | 'pit-out'
    | 'box-now'
    | 'blue-flag'
    | 'retired'
    | 'damage'
    | 'vsc'
    | 'vsc-ending'
    | 'vsc-end'
    | 'mistake';
  car: number;
  value?: number;
  sector?: number;
  valid?: boolean;
  color?: 'purple' | 'green' | 'yellow';
  /** a penalty's reason ('track limits' when absent) */
  reason?: string;
}

/** fuel for a lap of Monza at racing speed (kg) */
export const FUEL_PER_LAP = 1.8;
/** races this long have pit stops (a mandatory one for everyone); anything shorter is run without a single stop */
export const PIT_RACE_LAPS = 10;

/** Dynamic difficulty: where a new player starts and the range the rating can move in (fraction of the limit) */
export const AI_SKILL = { start: 0.96, min: 0.86, max: 1.08 };
/**
 * Dynamic difficulty during a race, lopsided on purpose: the field finds a lot more when you're
 * getting away (up to +DYN_UP: grip, power and commitment), and gives back only a touch when you're
 * struggling (−DYN_DOWN). It climbs in seconds and eases off slowly.
 */
const DYN_UP = 0.07;
const DYN_DOWN = 0.012;
/** (the old symmetric range: the hold value of the signal is kept in its units) */
const DYN_TRIM = DYN_UP;

function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const a = xs.slice().sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/** driver mistakes per second of racing for a par driver, before pressure / wet / wear */
const MISTAKE_RATE = 0.0004;

const CP = 20;
/** lenient track limits: metres the car's centre must go past the outer kerb edge, and the shortest excursion (s) that counts */
const LENIENT_MARGIN = 2.3;
const LENIENT_MIN_TIME = 0.4;
const CP_RING = 1024;
const SUBSTEPS = 4;

export class Race {
  /** how many physics substeps go by between an AI driver's decisions (1: every one). Chromebook mode sets 4:
   *  a decision a frame (still 60 a second) instead of 240, the AI was a twentieth of a slow processor's frame */
  static aiEvery = 1;
  readonly track: Track;
  readonly opts: RaceOptions;
  readonly profile: RacingProfile;
  readonly cars: Competitor[] = [];
  readonly player: Competitor;
  phase: RacePhase = 'grid';
  /** seconds since the session started */
  time = 0;
  /** race clock since lights out */
  raceTime = 0;
  lightsLit = 0;
  private lightsTimer = 0;
  private lightsHold = 0;
  bestLap = Infinity;
  bestLapCar = -1;
  bestSectors: [number, number, number] = [Infinity, Infinity, Infinity];
  leaderLaps = 0;
  finishOrder: number[] = [];
  events: RaceEvent[] = [];
  playerInput: DriveInput = { throttle: 0, brake: 0, steer: 0, ers: false, shiftUp: false, shiftDown: false };
  /** player's DRS button edge */
  playerDrsRequest = false;
  /** DRS assist: open automatically whenever allowed */
  playerDrsAuto = false;
  /** player asked the team to box this lap */
  playerPitRequest = false;
  /** compound the player will get at the next stop (null = the team picks) */
  playerPitCompound: Compound | null = null;
  readonly pitLane: PitLane;
  /** races this long must use two dry compounds (F1 rule, as in the game) */
  readonly twoCompoundRule: boolean;
  /** pit stops are part of this race (PIT_RACE_LAPS or more): every car stops at least once; shorter races are flat out, no AI stops at all */
  readonly pitStops: boolean;
  /** the player's mandatory stop is being called in by the team (can't be cancelled) */
  playerPitForced = false;
  /** live delta to the player's best lap (s, NaN until there is one) */
  playerDelta = NaN;
  private deltaCur = new Float32Array(1).fill(-1);
  private deltaBest: Float32Array | null = null;
  private sectorLapDist: [number, number];
  private drsLapDist: { detect: number; start: number; end: number }[];
  private neighbours: Neighbour[] = [];
  /** cars in the pit lane this substep (queueing, safe release) */
  private pitCars: PitNeighbour[] = [];
  private gridStartDist: number[] = [];
  /** the session's weather; `weatherState` is the same object as weather.state (flashbacks snapshot it) */
  readonly weather: Weather;
  weatherState: WeatherState;
  private strategyTimer = 0;
  /** the seed this race's randomness came from (see RaceOptions.seed) */
  readonly seed: number;
  /** generator state (a number, so a flashback rewinds it with everything else) */
  private rs = 0;
  /** every entry's form this weekend, the car's suitability for this circuit and a qualifying spread (s) */
  private forms = new Map<Entry, { form: number; suit: number; quali: number }>();
  /** what made this race different, for the tools and the broadcast */
  incidents = { mistakes: 0, spins: 0, failures: 0, vsc: 0, undercuts: 0, overcuts: 0, badStarts: 0, goodStarts: 0, contacts: 0, hardContacts: 0 };
  /** race time of each pair's last counted contact (a rub that lasts counts once) */
  private pairContact = new Map<number, number>();

  constructor(track: Track, opts: RaceOptions) {
    this.track = track;
    this.opts = opts;
    this.seed = opts.seed ?? ((Math.random() * 2 ** 31) | 0);
    this.rs = this.seed >>> 0;
    const fs = opts.formSeed ?? this.seed;
    opts.entries.forEach((e, i) => {
      const r = mulberry32((fs ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0);
      // some cars suit some circuits: fixed per team and track, like a real season
      const t = mulberry32(strHash(`${track.def.id}/${e.team.id}`));
      this.forms.set(e, { form: 1 + Math.max(-0.013, Math.min(0.013, gauss(r) * 0.0055)), suit: 1 + gauss(t) * 0.0018, quali: gauss(r) * 0.12 });
    });
    // (each circuit's aero package: CarPhysics AERO_TRIM)
    const cid = track.def.id;
    if (opts.aiSpec) opts = { ...opts, aiSpec: circuitSpec(opts.aiSpec, cid) };
    if (opts.playerSpec) opts = { ...opts, playerSpec: circuitSpec(opts.playerSpec, cid) };
    this.opts = opts;
    this.profile = RacingProfile.for(track, opts.aiSpec ?? circuitSpec(F1_SPEC, cid));
    this.learning = new AILearning(track.def.id, this.profile, opts.difficulty, !!opts.learning && opts.mode === 'race');
    this.weather = new Weather(opts.weather);
    this.weatherState = this.weather.state;
    this.deltaCur = new Float32Array(Math.ceil(track.length / 10) + 2).fill(-1);
    this.sectorLapDist = [track.lapDistance(track.sectorS[0]), track.lapDistance(track.sectorS[1])];
    this.drsLapDist = track.drs.map((z) => ({ detect: track.lapDistance(z.detect), start: track.lapDistance(z.start), end: track.lapDistance(z.end) }));

    const entries = opts.mode === 'timetrial' ? [opts.playerEntry] : opts.entries;
    // grid order: from qualifying if we have it, else AI by pace with the player
    // dropped into their chosen slot
    let order: Entry[];
    if (opts.gridOrder && opts.mode === 'race') order = opts.gridOrder.slice();
    else {
      const ai = entries.filter((e) => e !== opts.playerEntry);
      // a simulated qualifying: the quick cars are at the front, but form and a scrappy lap shuffle it
      ai.sort((a, b) => this.qualifyingTime(a, opts.difficulty) - this.qualifyingTime(b, opts.difficulty));
      order = ai.slice();
      const pSlot = opts.mode === 'timetrial' ? 0 : Math.max(0, Math.min(order.length, opts.playerGrid));
      order.splice(pSlot, 0, opts.playerEntry);
    }

    this.playerStart = order.indexOf(opts.playerEntry) + 1;
    order.forEach((entry, i) => {
      const isPlayer = entry === opts.playerEntry;
      const remote = !isPlayer && !!opts.online?.remote(entry);
      const car = new CarPhysics(isPlayer && opts.playerSpec ? opts.playerSpec : !isPlayer && opts.aiSpec ? opts.aiSpec : circuitSpec(F1_SPEC, cid));
      car.weather = this.weather;
      car.damageMode = opts.damage ?? 'full';
      if (opts.mode === 'timetrial') {
        car.fuel = 5;
        car.burnFuel = false;
      } else car.fuel = opts.laps * FUEL_PER_LAP + 1.5;
      if (opts.mode === 'timetrial') {
        // flying lap: start on the pit straight behind the line at speed
        car.placeOnTrack(track, track.startS - 420, track.racingLineAt(track.startS - 420));
      } else {
        const g = track.gridSlot(i);
        car.placeOnTrack(track, g.s, g.lateral);
      }
      let aiDriver: AIDriver | null = null;
      const f = this.forms.get(entry);
      if (!isPlayer && !remote) {
        const pace = limitedPace(aiPace(entry, opts.difficulty) * (f?.form ?? 1) * (f?.suit ?? 1) * this.learning.devPace(entry.driver.code), track.def.id);
        aiDriver = new AIDriver(pace, entry.driver.aggression, () => this.rand());
        // what this driver knows of the circuit (learned here before, or new to it) — and learns today
        aiDriver.know = this.learning.knowledgeOf(entry.driver);
        aiDriver.bench = this.learning;
        aiDriver.startFrom(car, track);
        this.launch(aiDriver, entry);
        car.allowReverse = false;
      }
      // a rare mechanical failure somewhere in the race (AI only, and only with full damage)
      const pFail = !isPlayer && !remote && opts.mode === 'race' && (opts.damage ?? 'full') === 'full' ? Math.min(0.04, 0.0016 * opts.laps) : 0;
      const failLap = this.rand() < pFail ? opts.laps * (0.1 + 0.85 * this.rand()) : -1;
      const c: Competitor = {
        id: i,
        entry,
        car,
        ai: aiDriver,
        isPlayer,
        laps: -1,
        lapDist: track.lapDistance(car.s),
        raceDist: 0,
        lapStart: 0,
        lastLap: 0,
        bestLap: Infinity,
        lapTimes: [],
        chaseBoost: 0,
        passWin: 0,
        sector: 0,
        sectorStart: 0,
        sectorTimes: [0, 0, 0],
        lastSectors: [0, 0, 0],
        bestSectors: [Infinity, Infinity, Infinity],
        position: i + 1,
        gapLeader: 0,
        gapAhead: 0,
        finished: false,
        finishTime: 0,
        drsEligible: false,
        drsZone: -1,
        lapValid: true,
        penalty: 0,
        warnings: 0,
        limitsOff: false,
        exT: 0,
        exExpect: 0,
        exFar: false,
        exS: 0,
        compound: 'medium',
        compoundsUsed: [],
        pit: newPitState(),
        pitLap: -1,
        pitPlan: [],
        weatherCall: false,
        stops: 0,
        pitGhost: 0,
        pitGhostM: 0,
        pitApproach: false,
        pitLastLap: -9,
        cpTimes: new Float64Array(CP_RING).fill(-1),
        cpIndex: -1,
        contactTimer: 0,
        blueFlag: false,
        retired: false,
        retiredAt: 0,
        removed: false,
        stopTimer: 0,
        form: isPlayer ? 1 : (f?.form ?? 1),
        failLap,
        failT: 0,
        failDur: 5 + this.rand() * 12,
        stratLap: -1,
        errSeen: 0,
        resetGhost: 0,
        remote,
        netGhost: false,
      };
      c.raceDist = c.laps * track.length + c.lapDist;
      this.cars.push(c);
      this.gridStartDist.push(c.lapDist);
    });
    this.player = this.cars.find((c) => c.isPlayer)!;

    // tyres & strategy
    this.pitLane = new PitLane(track);
    this.pitLane.trackSpeed = (s) => this.profile.at(s);
    this.pitLane.mergeBusy = (ps, tRel) => this.mergeBusy(ps, tRel);
    this.pitStops = opts.mode === 'race' && opts.laps >= PIT_RACE_LAPS;
    this.twoCompoundRule = this.pitStops;
    const startType = tyreTypeFor(this.weather.wetnessAt(0, 0));
    for (const c of this.cars) {
      let start: Compound;
      const pick = c.isPlayer ? (opts.playerCompound ?? 'auto') : 'auto';
      if (pick !== 'auto') start = pick;
      else if (startType === 1) start = 'inter';
      else if (startType === 2) start = 'wet';
      else if (opts.mode === 'timetrial' || opts.laps < 5) start = 'soft';
      else if (opts.laps < PIT_RACE_LAPS) start = c.isPlayer || this.rand() > 0.18 ? 'soft' : 'medium';
      else if (c.isPlayer) start = opts.laps >= 10 ? 'medium' : 'soft';
      else {
        // strategies differ: the brave start on softs, the back of the grid gambles on hards
        const r = this.rand();
        const soft = 0.16 + 0.16 * c.entry.driver.aggression;
        const hard = c.id >= 10 ? 0.32 : 0.16;
        start = r < soft ? 'soft' : r < soft + hard ? 'hard' : 'medium';
      }
      c.compound = start;
      c.compoundsUsed = [start];
      fitTyres(c.car, start);
      if (!c.isPlayer && !c.remote && opts.mode === 'race') {
        c.pitPlan = this.planStops(start, c.id);
        c.pitLap = c.pitPlan.length ? c.pitPlan[0] : -1;
      }
    }
    if (opts.mode === 'timetrial') {
      this.player.car.setSpeed(60);
      this.player.car.gear = 7;
      // a flying lap with no out-lap: the tyre pressures are up already (CarPhysics.warmCarcass)
      this.player.car.warmCarcass();
      this.player.laps = -1;
      this.phase = 'racing';
    }
  }

  get isTimeTrial() {
    return this.opts.mode === 'timetrial';
  }

  /** the race's random numbers: seeded, and rewound by a flashback with everything else */
  rand(): number {
    this.rs = (this.rs + 0x6d2b79f5) >>> 0;
    let t = this.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * An AI qualifying lap this weekend (s): the driver's pace with today's form and
   * the car's suitability for the circuit, plus a scrappy-lap spread — the same
   * numbers the race is run with. Fitted at Monza (see aiQualifyingTime).
   */
  qualifyingTime(entry: Entry, difficulty: number, wetFactor = 1, trackScale = 1): number {
    const f = this.forms.get(entry);
    // (and what the driver has learned: their development, and the circuit if they know it better than a practice session teaches)
    const code = entry.driver.code;
    const pace = limitedPace(aiPace(entry, difficulty) * (f?.form ?? 1) * (f?.suit ?? 1) * this.learning.devPace(code), this.track.def.id) * Math.max(1, this.learning.knowledgePace(code));
    return (26.9 + 50.8 / pace - 0.15) * trackScale * wetFactor + (f?.quali ?? 0);
  }

  /** this weekend's form for an entry (1 = par; the player's car is always 1) */
  formOf(entry: Entry): number {
    return entry === this.opts.playerEntry ? 1 : (this.forms.get(entry)?.form ?? 1);
  }

  /**
   * Launches: most drivers react in 0.15–0.27 s; a few get a great one, and a
   * few (more of them in the wet, fewer of the best drivers) are slow away or bog down.
   */
  private launch(ai: AIDriver, entry: Entry) {
    const sk = Math.max(0, Math.min(1, (entry.driver.skill - 0.95) / 0.05));
    const wet = this.weather.wetnessAt(0, 0);
    const r = this.rand();
    ai.reaction = 0.15 + this.rand() * 0.12;
    ai.bog = 0;
    // (an Elite / Legend field rarely fluffs a start)
    const el = eliteLevel(this.opts.difficulty);
    if (r < (0.05 + 0.04 * (1 - sk) + 0.06 * wet) * (1 - 0.65 * el)) {
      ai.reaction += 0.2 + this.rand() * 0.35;
      if (this.rand() < 0.5) ai.bog = 0.6 + this.rand() * 0.8;
      this.incidents.badStarts++;
    } else if (r > 0.9 - 0.05 * sk - 0.15 * el) {
      ai.reaction = 0.1 + this.rand() * 0.05;
      this.incidents.goodStarts++;
    }
  }

  /**
   * An autopilot that drives the player's car (a simulated race) races like the
   * rest of the field: seeded randomness, a launch, mistakes, the VSC.
   */
  adoptPlayerAI(ai: AIDriver | null) {
    this.playerAI = ai;
    if (!ai) return;
    ai.rand = () => this.rand();
    this.launch(ai, this.player.entry);
  }
  private playerAI: AIDriver | null = null;

  /** the AI driving a competitor (the player's car too, in a simulated race) */
  private driverOf(c: Competitor): AIDriver | null {
    return c.ai ?? (c.isPlayer ? this.playerAI : null);
  }

  // ------------------------------------------------------------------ the life of a race

  private lifeTimer = 0;

  /**
   * Twice a second: every driver's rhythm drifts (a slow random walk, ±~0.5%,
   * so battles ebb and flow), and now and then someone makes a mistake — a
   * lock-up, an exit too fast, rarely a spin. More of them under pressure (a car
   * within a second either side), on the first lap, on worn tyres, in the wet,
   * and from the less polished drivers.
   */
  private driverLife(dt: number) {
    if (this.phase !== 'racing' || this.isTimeTrial) return;
    this.lifeTimer -= dt;
    if (this.lifeTimer > 0) return;
    const step = 0.5;
    this.lifeTimer = step;
    const wet = this.lineWetness;
    for (const c of this.cars) {
      const ai = this.driverOf(c);
      if (!ai || c.retired || c.finished || c.pit.phase !== 'none') continue;
      ai.rhythm += -ai.rhythm * (step / 40) + gauss(() => this.rand()) * 0.004 * Math.sqrt((2 * step) / 40);
      ai.rhythm = Math.max(-0.01, Math.min(0.01, ai.rhythm));
      if (this.vsc !== 'none' || this.raceTime < 5 || ai.err !== 0) continue;
      const d = c.entry.driver;
      const behind = this.cars.find((o) => o.position === c.position + 1);
      const pressed = (c.gapAhead > 0 && c.gapAhead < 0.8) || (!!behind && !behind.retired && behind.gapAhead > 0 && behind.gapAhead < 0.6);
      // (pressure builds over a long fight; experience and knowing the circuit calm a driver down)
      const stress = 1 + 1.5 * Math.max(pressed ? 0.5 : 0, ai.pressure);
      const calm = (1 - 0.25 * Math.min(1, this.learning.experience(d.code) / 60)) * (1.05 - 0.1 * (ai.know ? ai.know.familiarity() : 1));
      // (Legend drivers are metronomes: a third of the mistakes, and none of the rookie extra)
      const el = eliteLevel(this.opts.difficulty);
      const rate =
        (1 - 0.65 * el) *
        MISTAKE_RATE * (1 + (1 - d.skill) * 12) * (0.8 + 0.5 * d.aggression) * stress * calm * (c.laps < 1 ? 1.6 : 1) * (1 + 2.5 * wet) * (1 + this.wearOf(c));
      if (this.rand() >= rate * step) continue;
      const r = this.rand();
      const spin = 0.045 + 0.1 * wet;
      const kind = r < spin ? MISTAKE.SPIN : r < spin + 0.45 ? MISTAKE.LOCKUP : MISTAKE.WIDE;
      ai.mistake(kind, this.rand());
    }
  }

  /** mistakes as they happen (not when they're armed), once each */
  private watchMistakes() {
    for (const c of this.cars) {
      const ai = this.driverOf(c);
      if (!ai) continue;
      if (ai.err !== 0 && ai.errOn === 1 && c.errSeen === 0) {
        c.errSeen = 1;
        this.incidents.mistakes++;
        if (ai.err === MISTAKE.SPIN) this.incidents.spins++;
        this.events.push({ kind: 'mistake', car: c.id, value: ai.err });
      } else if (ai.err === 0) c.errSeen = 0;
    }
  }

  // ------------------------------------------------------------------ virtual safety car

  /** 'deployed': everyone to the VSC speed, no overtaking; 'ending': the last seconds before green */
  vsc: 'none' | 'deployed' | 'ending' = 'none';
  vscSince = 0;
  vscEndAt = 0;
  /** the car it's out for */
  vscCause = -1;
  /** the player against the VSC delta (s; + = running too fast, over 1.5 s is a penalty) */
  vscDelta = 0;

  /** a stranded car may bring out the VSC (never on the leader's last lap) */
  private maybeVsc(c: Competitor, p: number) {
    if (this.opts.online) return;
    if (this.vsc !== 'none' || this.isTimeTrial || this.phase !== 'racing' || this.raceTime < 3) return;
    if (this.leaderLaps >= this.opts.laps - 1) return;
    // (at most two a race, and not straight after the last one)
    if (this.incidents.vsc >= 2 || (this.incidents.vsc > 0 && this.raceTime - this.vscEndAt < 60)) return;
    if (this.rand() >= p) return;
    this.vsc = 'deployed';
    this.vscSince = this.raceTime;
    this.vscCause = c.id;
    this.vscDelta = 0;
    this.incidents.vsc++;
    for (const o of this.cars) o.drsEligible = false;
    this.events.push({ kind: 'vsc', car: c.id });
  }

  private updateVsc(dt: number) {
    const on = this.vsc !== 'none';
    for (const c of this.cars) {
      const ai = this.driverOf(c);
      if (ai) ai.vsc = on;
    }
    if (!on) return;
    if (this.phase !== 'racing') {
      this.vsc = 'none';
      return;
    }
    const t = this.raceTime - this.vscSince;
    if (this.vsc === 'deployed') {
      const cause = this.cars[this.vscCause];
      // over once the marshals have cleared the car (or it has sat safely off the road a while)
      const clear = !cause || cause.removed || (cause.isPlayer && t > 25);
      if ((clear && t > 18) || t > 70) {
        this.vsc = 'ending';
        this.vscEndAt = this.raceTime + 6;
        this.events.push({ kind: 'vsc-ending', car: this.vscCause });
      }
    } else if (this.raceTime >= this.vscEndAt) {
      this.vsc = 'none';
      for (const c of this.cars) {
        const ai = this.driverOf(c);
        if (ai) ai.vsc = false;
      }
      this.events.push({ kind: 'vsc-end', car: this.vscCause });
      return;
    }
    // the player's delta: time gained on a lap at the VSC reference speed
    const p = this.player;
    if (!this.playerAI && !p.finished && !p.retired && p.pit.phase === 'none' && p.car.vx > 5) {
      const vRef = Math.max(15, this.profile.atGrip(p.car.s, p.car.gripFactor) * VSC_SPEED);
      this.vscDelta = Math.max(-1.5, this.vscDelta + dt * (p.car.vx / vRef - 1));
      if (this.vscDelta > 1.5) {
        p.penalty += 5;
        this.vscDelta = 0;
        this.events.push({ kind: 'penalty', car: p.id, value: 5, reason: 'VSC delta' });
      }
    }
  }

  /** begin the start-light sequence */
  startLights(hold?: number) {
    if (this.phase !== 'grid') return;
    this.phase = 'lights';
    this.lightsLit = 0;
    this.lightsTimer = 0;
    this.lightsHold = hold ?? 0.6 + this.rand() * 2.2;
  }
  /** online: the lights and the race clock follow the session's clock (s since the lights started) */
  syncLights(t: number, out: number) {
    if (this.phase === 'lights') this.lightsTimer = Math.max(this.lightsTimer, Math.min(t, 5 + this.lightsHold));
    else if ((this.phase === 'racing' || this.phase === 'finished') && out > 0) this.raceTime = out;
  }
  /** online: the network hook (src/online/RaceSync.ts) */
  net: RaceNet | null = null;
  /** events from outside the step (the network's cars) for the next update's list */
  readonly pendingEvents: RaceEvent[] = [];

  update(dt: number) {
    this.events.length = 0;
    if (this.pendingEvents.length) {
      this.events.push(...this.pendingEvents);
      this.pendingEvents.length = 0;
    }
    this.net?.before(this, dt);
    this.time += dt;
    // the track rubbers in through the race (practice and qualifying laid most of it down; a time
    // trial runs on a rubbered track), and rain washes it off
    if (this.isTimeTrial) CarPhysics.rubber = 0.9;
    else {
      const target = 0.72 + 0.28 * (1 - Math.exp(-this.raceTime / 700));
      CarPhysics.rubber = Math.max(0.35, Math.min(target, CarPhysics.rubber + dt * 0.002) - this.weather.state.rain * dt * 0.0015);
    }
    this.weather.update(dt, this.phase === 'racing' ? 1 : 0.2);
    this.strategyTimer -= dt;
    if (this.strategyTimer <= 0) {
      this.strategyTimer = 1;
      this.weatherStrategy();
    }

    if (this.phase === 'lights') {
      this.lightsTimer += dt;
      const lit = Math.min(5, Math.floor(this.lightsTimer / 1.0) + 1);
      if (lit !== this.lightsLit && this.lightsTimer < 5) {
        this.lightsLit = lit;
      }
      if (this.lightsTimer >= 5 + this.lightsHold) {
        this.lightsLit = 0;
        this.phase = 'racing';
        this.raceTime = 0;
        for (const c of this.cars) {
          c.lapStart = 0;
          c.sectorStart = 0;
        }
        for (const c of this.cars) c.car.reverse = false;
        this.events.push({ kind: 'lights-out', car: this.player.id });
      }
    }

    const racing = this.phase === 'racing' || this.phase === 'finished';
    if (racing) this.raceTime += dt;

    this.aeroWake();
    if (racing && !this.isTimeTrial) this.blueFlags();

    const h = dt / SUBSTEPS;
    for (let k = 0; k < SUBSTEPS; k++) {
      this.neighbours.length = 0;
      this.pitCars.length = 0;
      for (const c of this.cars) {
        if (c.removed) continue;
        const pit = this.pitFlag(c);
        // (a car still behind the pit wall: racing cars keep clear of the edge it's about to join at)
        const pitLat = pit !== 0 ? pit * Math.min(c.car.lateral * pit, this.track.halfWidthAt(c.car.s)) : undefined;
        this.neighbours.push({ id: c.id, s: c.car.s, lateral: c.car.lateral, speed: c.car.vx, pit, pitLat, hazard: this.hazardOf(c) });
        if (c.pit.phase !== 'none') this.pitCars.push({ id: c.id, ps: c.pit });
      }
      for (const c of this.cars) {
        if (c.removed) continue;
        const zone = this.drsLapDist[c.drsZone];
        const inZone = !!zone && c.drsEligible && this.vsc === 'none' && this.inRange(c.lapDist, zone.start, zone.end);
        // (online: moved by the network)
        if (c.remote) continue;
        // pit assist: requested stop + crossing the takeover point → scripted pit lane
        if (this.pitStep(c, h)) continue;
        if (c.isPlayer) {
          const inp = this.playerInput;
          if ((this.playerDrsRequest || this.playerDrsAuto) && inZone) c.car.drsOpen = true;
          if (!inZone) c.car.drsOpen = false;
          if (this.phase === 'grid' || this.phase === 'lights') {
            // held on the grid; the throttle only revs the engine
            c.car.step(h, { ...inp, hold: true }, this.track, false);
          } else c.car.step(h, inp, this.track, inZone);
        } else if (c.ai) {
          const aiRacing = this.phase === 'racing' || this.phase === 'finished';
          const every = Race.aiEvery;
          const reset = k % every === 0 ? c.ai.update(h * every, c.car, this.track, this.profile, aiRacing, this.neighbours, c.id) : false;
          // on the grid with the lights coming on, every driver holds the revs up on the clutch (~10,000
          // rpm: the scream before the lights go out), each at their own level, the right foot never
          // quite still — not twenty cars idling
          if (this.phase === 'lights' && !aiRacing) {
            const lt = this.raceTime + this.lightsTimer;
            const own = 0.7 + 0.18 * ((c.id * 0.6180339) % 1);
            const foot = 0.05 * Math.sin(lt * (2.1 + (c.id % 5) * 0.37) + c.id * 1.7) + 0.03 * Math.sin(lt * (5.3 + (c.id % 3)) + c.id);
            c.ai.input.throttle = Math.min(1, Math.max(0, (own + foot) * Math.min(1, this.lightsTimer * 1.5)));
          }
          if (reset && !c.retired) this.resetCar(c);
          c.car.drsOpen = inZone && this.inRange(c.lapDist, zone!.start + 10, zone!.end - 60);
          c.car.step(h, c.ai.input, this.track, inZone);
        }
      }
      this.collideCars();
    }
    this.playerDrsRequest = false;
    // the player's passes through the corners: the AI sees where there's time to find
    const p = this.player;
    if (racing && !this.isTimeTrial) this.playerClock.step(this.learning, p.car.s, this.raceTime, !p.car.offTrack && p.pit.phase === 'none' && !p.retired && !p.finished, p.id);
    this.retirements(dt);
    this.pitGhosts(dt);
    this.driverLife(dt);
    this.watchMistakes();
    this.updateVsc(dt);

    for (const c of this.cars) this.scoreCar(c, dt);
    this.rankCars();
    this.dynamicPace(dt);
    this.battles();
    this.net?.after(this, dt);
  }

  /**
   * Damage outcomes: a destroyed car is out on the spot; an AI car with a broken
   * wheel parks it; a broken front wing sends an AI car into the pits for a new
   * nose. Stopped wrecks are craned away after a while.
   */
  private retirements(dt: number) {
    if (this.phase !== 'racing' && this.phase !== 'finished') return;
    for (const c of this.cars) {
      const car = c.car;
      if (c.remote) continue;
      if (!c.retired && !c.finished) {
        const broken = !c.isPlayer && car.susp.some((d) => d >= 0.999) && car.damageMode === 'full';
        // a mechanical failure: smoke and a loss of power first, then it's over
        if (c.ai && c.failLap >= 0 && c.pit.phase === 'none' && c.raceDist / this.track.length >= c.failLap) {
          if (c.failT === 0) {
            c.ai.trouble = 0.82;
            car.dmg[DMG.ENGINE] = Math.max(car.dmg[DMG.ENGINE], 0.75);
            this.incidents.failures++;
          }
          c.failT += dt;
        }
        const mech = c.failT > c.failDur;
        if (car.destroyed || broken || mech) {
          c.retired = true;
          c.retiredAt = this.raceTime;
          c.drsEligible = false;
          car.drsOpen = false;
          if (c.ai) {
            // coast off the racing line onto the verge on the nearer side
            c.ai.parkSide = car.lateral >= 0 ? 1 : -1;
          }
          this.events.push({ kind: 'retired', car: c.id, value: car.destroyed ? 1 : mech && !broken ? 2 : 0 });
          this.maybeVsc(c, car.destroyed ? 0.85 : broken ? 0.6 : 0.3);
        } else if (c.ai && this.pitStops && c.pitLap < 0 && car.wingDamage > 0.45 && car.damageMode === 'full') {
          // a new nose at the end of this lap
          c.pitLap = c.laps + 1;
        }
        if (c.isPlayer && car.wingDamage > 0.45 && !this.warnedWing) {
          this.warnedWing = true;
          this.events.push({ kind: 'damage', car: c.id, value: car.wingDamage });
        }
        if (c.isPlayer && car.wingDamage < 0.1) this.warnedWing = false;
      }
      if (c.retired && !c.removed && !c.isPlayer) {
        if (car.speed < 1) c.stopTimer += dt;
        if (c.stopTimer > 14) c.removed = true;
      }
    }
  }
  private warnedWing = false;

  /**
   * Slipstream and dirty air from the car directly ahead on the road:
   * tow (less drag) builds from ~50 m and peaks close behind; dirty air (less
   * downforce) only matters within ~25 m and mostly in corners.
   */
  private aeroWake() {
    const cars = this.cars;
    // overtake mode (the 2026 rules' manual override): within a second of the car ahead, the battery
    // deploys harder — how a train breaks up without DRS doing it all
    const otOn = this.phase === 'racing' && !this.isTimeTrial && this.vsc === 'none' && this.raceTime > 30;
    for (const c of cars) {
      let tow = 0;
      let dirty = 0;
      let near = Infinity;
      for (const o of cars) {
        if (o === c || o.pit.phase !== 'none' || c.pit.phase !== 'none' || o.removed) continue;
        const ds = this.track.delta(c.car.s, o.car.s);
        if (ds > 2 && ds < near && !o.retired) near = ds;
        if (ds <= 2 || ds > 55) continue;
        const dl = Math.abs(o.car.lateral - c.car.lateral);
        if (dl > 3.2) continue;
        const align = 1 - dl / 3.2;
        const speed = Math.min(1, Math.max(0, (c.car.vx - 30) / 40));
        tow = Math.max(tow, align * speed * Math.min(1, (55 - ds) / 40));
        dirty = Math.max(dirty, align * Math.max(0, 1 - ds / 26));
      }
      c.car.tow = tow;
      c.car.dirty = dirty;
      c.car.overtake = otOn && !c.retired && near < Math.max(25, c.car.vx * 1.0) ? 1 : 0;
    }
  }

  /** how much slower than dry a lap is right now on the tyre the conditions call for */
  conditionsLapFactor(): number {
    const wet = this.lineWetness;
    if (wet < 0.02) return 1;
    const type = tyreTypeFor(wet);
    const g = wetGrip(type, wet) * (type === 0 ? 1 : 0.985);
    return this.profile.lapTimeAt(g) / this.profile.lapTimeAt(1);
  }

  /** water level on the racing line right now */
  get lineWetness(): number {
    return this.weather.wetnessAt(0, 0);
  }

  /** the tyre type the conditions call for, looking `ahead` seconds into the forecast for rain arriving */
  conditionsType(): 0 | 1 | 2 {
    return tyreTypeFor(this.lineWetness);
  }

  /** the dry-race two-compound rule still applies (no inters/wets used) and isn't met yet */
  owesSecondCompound(c: Competitor): boolean {
    if (!this.twoCompoundRule) return false;
    if (c.compoundsUsed.some((k) => !isDry(k))) return false;
    return new Set(c.compoundsUsed).size < 2;
  }

  /**
   * Blue flags: a car about to be lapped (the car close behind is a lap or more
   * ahead in the race) is shown blue; the AI moves off the line and lifts a
   * touch on the next straight to let it by.
   */
  private blueFlags() {
    const L = this.track.length;
    for (const c of this.cars) {
      let blue = false;
      if (!c.finished && !c.retired && c.pit.phase === 'none') {
        for (const o of this.cars) {
          if (o === c || o.finished || o.retired || o.pit.phase !== 'none') continue;
          if (o.raceDist - c.raceDist < L * 0.6) continue;
          const behind = this.track.delta(o.car.s, c.car.s);
          if (behind > 0 && behind < 70) {
            blue = true;
            break;
          }
        }
      }
      if (blue && !c.blueFlag && c.isPlayer) this.events.push({ kind: 'blue-flag', car: c.id });
      c.blueFlag = blue;
      if (c.ai) c.ai.yieldSide = blue ? -Math.sign(this.track.racingLineAt(c.car.s + 60) || 1) : 0;
    }
  }

  /** the compound the player gets at the next stop: their pick, else one that suits conditions and rules */
  playerNextCompound(): Compound {
    const p = this.player;
    if (this.playerPitCompound) return this.playerPitCompound;
    return this.nextCompoundFor(p);
  }

  private nextCompoundFor(c: Competitor): Compound {
    const type = this.conditionsType();
    if (type === 1) return 'inter';
    if (type === 2) return 'wet';
    const lapsLeft = this.opts.laps - Math.max(0, c.laps);
    const want: Compound = lapsLeft > 12 ? 'hard' : lapsLeft > 7 ? 'medium' : 'soft';
    if (this.owesSecondCompound(c) && want === c.compound) {
      const others = DRY_COMPOUNDS.filter((k) => k !== c.compound);
      return lapsLeft > 12 && others.includes('hard') ? 'hard' : others.includes('medium') ? 'medium' : others[0];
    }
    return want;
  }

  private aiNextCompound(c: Competitor): Compound {
    return this.nextCompoundFor(c);
  }

  /**
   * AI weather calls, once a second: when the conditions want a different kind
   * of tyre (slick ↔ inter ↔ wet), box at the next opportunity — with a little
   * spread between drivers so they don't all come in on the same lap.
   */
  private weatherStrategy() {
    if (this.isTimeTrial || this.phase !== 'racing') return;
    this.mandatoryStop();
    // short races (quick races, sprints): nobody from the AI comes in, whatever the weather or the tyres
    if (!this.pitStops) return;
    const N = this.opts.laps;
    const wet = this.lineWetness;
    for (const c of this.cars) {
      if (c.isPlayer || c.finished || c.retired || c.pit.phase !== 'none') continue;
      const have = COMPOUNDS[c.compound].type;
      // the tyre the conditions call for, with some hysteresis around the crossovers (0.2 / 0.72) so
      // nobody flaps between inters and wets while the water level hovers at the line
      const want: 0 | 1 | 2 = have === 0 ? (wet < 0.25 ? 0 : wet < 0.8 ? 1 : 2) : have === 1 ? (wet < 0.14 ? 0 : wet < 0.8 ? 1 : 2) : wet < 0.12 ? 0 : wet < 0.62 ? 1 : 2;
      const lapsLeft = N - Math.max(0, c.laps);
      // just stopped: only a tyre that's badly wrong brings a car straight back in
      const fresh = c.laps - c.pitLastLap < 2 && Math.abs(want - have) < 2;
      if (have === want || lapsLeft < 1) {
        if (c.pitLap >= 0 && c.weatherCall) {
          // the conditions swung back: back to the planned stops
          c.weatherCall = false;
          c.pitLap = this.nextPlanned(c);
        }
      } else {
        // how wrong is the tyre? a gamble on slicks in a drizzle, never slicks in a downpour
        const gap = Math.abs(want - have);
        const brave = c.entry.driver.aggression;
        if (!fresh && (c.pitLap < 0 || c.pitLap > c.laps + 1)) {
          if (gap >= 2 || this.rand() < 0.08 + (1 - brave) * 0.12) {
            c.pitLap = c.laps + 1;
            c.weatherCall = true;
          }
        }
      }
      if (c.weatherCall || lapsLeft < 1) continue;
      // tyres going off: box this lap rather than on the planned one
      if (lapsLeft >= 3 && this.wearOf(c) > 0.6 && (c.pitLap < 0 || c.pitLap > c.laps + 1)) c.pitLap = c.laps + 1;
      // races of ten laps or more: everyone stops at least once (the two-compound rule, fresh wets in the rain)
      if (N >= 10 && c.stops === 0 && c.pitLap < 0 && lapsLeft <= 3) c.pitLap = c.laps + 1;
      this.undercut(c, lapsLeft);
    }
  }

  /**
   * Once a lap, the strategist looks at the car ahead. Stuck within 1.5 s of it
   * with our own stop due in the next few laps: come in now for the undercut.
   * It has just pitted and our tyres are still good: stay out a lap or two
   * longer for the overcut.
   */
  private undercut(c: Competitor, lapsLeft: number) {
    if (this.opts.laps < 8 || c.laps < 2 || c.stratLap === c.laps || this.vsc !== 'none') return;
    const ahead = this.cars.find((o) => o.position === c.position - 1);
    if (!ahead || ahead.retired) return;
    c.stratLap = c.laps;
    const planned = c.pitLap;
    const moveTo = (lap: number) => {
      c.pitPlan = c.pitPlan.map((l) => (l === planned ? lap : l));
      c.pitLap = lap;
    };
    if (planned > c.laps + 1 && planned <= c.laps + 3 && ahead.stops === c.stops && c.gapAhead > 0 && c.gapAhead < 1.2 && this.rand() < 0.12 + 0.25 * c.entry.driver.aggression) {
      moveTo(c.laps + 1);
      this.incidents.undercuts++;
    } else if (planned === c.laps + 1 && ahead.stops > c.stops && ahead.pitLastLap >= c.laps - 1 && this.wearOf(c) < 0.45 && lapsLeft > 4 && this.rand() < 0.4) {
      moveTo(c.laps + 2 + (this.rand() < 0.4 ? 1 : 0));
      this.incidents.overcuts++;
    }
  }

  // ------------------------------------------------------------------ pit stops

  /**
   * An AI car's stops for the race: races of 10+ laps get one stop (a few long
   * races two), placed by the life of the starting compound against the next
   * one's, spread over a few laps between drivers; 8–9 lap races an optional
   * single stop as before. Weather calls and worn tyres move stops later on.
   */
  private planStops(start: Compound, id: number): number[] {
    const N = this.opts.laps;
    if (!this.pitStops) return [];
    const r = () => this.rand();
    const cl = (x: number) => Math.max(2, Math.min(N - 2, Math.round(x)));
    const life: Record<Compound, number> = { soft: 0.62, medium: 1, hard: 1.55, inter: 0.95, wet: 1.1 };
    // a per-driver spread so the stops don't all fall on the same lap
    const spread = (((id * 7) % 5) - 2) * 0.35 + (r() - 0.5) * 1.6;
    const two = N >= 12 && r() < (N >= 30 ? 0.55 : N >= 24 ? 0.4 : N >= 18 ? 0.25 : 0.14);
    if (!two) {
      const next: Compound = !isDry(start) ? start : start === 'hard' ? 'medium' : start === 'soft' ? 'hard' : r() < 0.6 ? 'hard' : 'soft';
      return [cl((N * life[start]) / (life[start] + life[next]) + spread)];
    }
    const mid: Compound = !isDry(start) ? start : start === 'medium' ? 'hard' : 'medium';
    const last: Compound = !isDry(start) ? start : 'soft';
    const w = life[start] + life[mid] + life[last];
    const a = cl((N * life[start]) / w + spread);
    const b = Math.max(a + 3, cl((N * (life[start] + life[mid])) / w + spread * 0.6));
    return b <= N - 2 ? [a, b] : [a];
  }

  /** races with pit stops: a player who hasn't stopped by the second-to-last lap is called in (no cancelling) */
  private mandatoryStop() {
    const p = this.player;
    if (!this.pitStops || p.stops > 0 || p.finished || p.retired || p.pit.phase !== 'none' || p.laps < 0) return;
    if (this.opts.laps - p.laps > 2 || this.playerPitForced) return;
    this.playerPitForced = true;
    this.playerPitRequest = true;
    this.events.push({ kind: 'pit-forced', car: p.id });
  }

  /** the player still owes the race's mandatory stop */
  owesStop(c: Competitor): boolean {
    return this.pitStops && c.stops === 0;
  }

  /** the next planned stop still to come (−1: none) */
  private nextPlanned(c: Competitor): number {
    for (const l of c.pitPlan) if (l >= c.laps + 1) return l;
    return -1;
  }

  /** a team-mate is in the pit lane on the way to (or in) the shared box */
  private mateInPits(c: Competitor): boolean {
    for (const o of this.cars) if (o !== c && o.entry.team === c.entry.team && (o.pit.phase === 'in' || o.pit.phase === 'stop')) return true;
    return false;
  }

  /** side of the road a car is entering the pits on / merging from (0: racing) — the AI gives it that side */
  private pitFlag(c: Competitor): number {
    const ps = c.pit, p = this.track.pit;
    if (ps.phase === 'in') return ps.s < p.sStart + 5 ? p.side : 0;
    // (flagged from well before the end of the lane, so the traffic is already over when it joins)
    if (ps.phase === 'out') return ps.s > p.sEnd - 140 ? p.side : 0;
    if (c.pitGhost > 0) return p.side;
    if (c.pitApproach && this.pitLane.toTakeover(c.car.s) < 220) return p.side;
    return 0;
  }

  /** a racing car would catch the car leaving the pits before it's released (the pit side of the road) */
  private mergeBusy(ps: PitState, tRelease: number): boolean {
    const t = this.track, P = this.pitLane;
    // (whichever side of the road it's on now: the line into the next corner may cross to the pit side)
    const toRelease = P.releaseS - ps.s;
    for (const o of this.cars) {
      if (o.removed || o.retired || o.pit.phase !== 'none') continue;
      // metres behind the exit car along the road (negative: already past it)
      const behind = t.delta(o.car.s, t.wrap(ps.s));
      if (behind < -4 || behind > 700) continue;
      const tR = (behind + toRelease) / Math.max(10, o.car.vx);
      if (tR < tRelease + 0.8) return true;
    }
    return false;
  }

  /** no car-to-car contact: in the pit lane (its own queueing keeps cars apart), entering, or merging back */
  private isPitGhost(c: Competitor): boolean {
    return c.netGhost || c.pit.phase !== 'none' || c.pitGhost > 0 || c.resetGhost > 0 || (c.pitApproach && this.pitLane.toTakeover(c.car.s) < 160);
  }

  private pitGhosts(dt: number) {
    for (const c of this.cars) if (c.resetGhost > 0) c.resetGhost -= dt;
    for (const c of this.cars) {
      if (c.pitGhost <= 0) continue;
      c.pitGhost -= dt;
      // protected until clear of the merge and the first corner after the exit
      c.pitGhostM -= Math.max(0, c.car.vx) * dt;
      if (c.pitGhostM > 0) c.pitGhost = Math.max(c.pitGhost, 0.1);
      if (c.pitGhost > 0) continue;
      // solid again as soon as it isn't overlapping anyone (never pop two cars apart; lingering
      // longer only lets racing cars side by side drive through each other)
      for (const o of this.cars) {
        if (o === c || o.removed || o.pit.phase !== 'none') continue;
        if (Math.abs(this.track.delta(c.car.s, o.car.s)) < 5.9 && Math.abs(o.car.lateral - c.car.lateral) < 2.2) {
          c.pitGhost = 0.05;
          break;
        }
      }
    }
  }

  /**
   * The pits for one car this substep: the takeover when a stop is wanted, then
   * the scripted drive. Returns true while the pit script drives the car.
   */
  private pitStep(c: Competitor, h: number): boolean {
    const racing = this.phase === 'racing' || this.phase === 'finished';
    if (c.pit.phase === 'none') {
      c.pitApproach = false;
      if (!racing || c.finished || c.retired) return false;
      const want = c.isPlayer ? this.playerPitRequest : this.pitStops && c.pitLap >= 0 && c.laps + 1 >= c.pitLap;
      if (!want) return false;
      const ahead = this.pitLane.toTakeover(c.car.s);
      if (ahead > 0) {
        if (ahead < 420) {
          c.pitApproach = true;
          // AI: over to the pit side of the road in good time
          if (c.ai && ahead < 380) c.ai.yieldSide = this.track.pit.side;
        }
        return false;
      }
      if (ahead < -30) return false;
      // AI: don't stack behind a team-mate already in the pit lane (unless the weather is turning)
      if (!c.isPlayer && !c.weatherCall && this.mateInPits(c) && c.laps + 2 <= this.opts.laps - 1) {
        c.pitLap = c.laps + 2;
        c.pitPlan = c.pitPlan.map((l) => (l <= c.laps + 1 ? c.laps + 2 : l));
        return false;
      }
      const teamIdx = TEAMS.indexOf(c.entry.team);
      this.pitLane.begin(c.pit, c.car, this.pitLane.boxFor(teamIdx), c.isPlayer ? this.playerNextCompound() : this.aiNextCompound(c));
      // a clean stop is 2.1–2.6 s; now and then a sticky wheel nut costs a second or so
      const slow = this.rand() < (c.isPlayer ? 0.05 : 0.12);
      c.pit.stopTime = 2.1 + this.rand() * 0.45 + (slow ? 0.6 + this.rand() * 0.9 : 0);
      c.pit.slow = slow ? Math.floor(this.rand() * 4) : -1;
      c.pit.prev = c.compound;
      if (c.isPlayer) this.events.push({ kind: 'pit-in', car: c.id });
    }
    const wasStopped = c.pit.phase === 'stop';
    const released = this.pitLane.update(h, c.pit, c.car, this.pitCars, {
      onStop: () => {
        c.car.repairFrontWing();
        c.stops++;
        c.pitLastLap = c.laps;
        if (c.isPlayer) this.playerPitRequest = this.playerPitForced = false;
        else {
          c.weatherCall = false;
          c.pitPlan = c.pitPlan.filter((l) => l > c.laps + 2);
          c.pitLap = c.pitPlan.length ? c.pitPlan[0] : -1;
        }
      },
      onTyres: () => {
        // the old set is off: a brand-new set goes on (100 % life, out of the blankets), and with
        // the wheels off the crew straightens any suspension bent in contact
        fitTyres(c.car, c.pit.next);
        c.car.repairSuspension();
        c.compound = c.pit.next;
        if (!c.compoundsUsed.includes(c.pit.next)) c.compoundsUsed.push(c.pit.next);
      },
      onRelease: () => {
        c.ai?.startFrom(c.car, this.track);
        // (the exit waited for a gap: a short tail of protection while it blends in, then racing as usual)
        c.pitGhost = 2.5;
        c.pitGhostM = 160;
      },
    });
    if (wasStopped && c.pit.phase === 'out' && c.isPlayer) this.events.push({ kind: 'pit-stop', car: c.id, value: c.pit.timer });
    if (released && c.isPlayer) this.events.push({ kind: 'pit-out', car: c.id });
    return true;
  }

  /** mean tyre wear of a competitor, 0..1 */
  wearOf(c: Competitor): number {
    return (c.car.wear[0] + c.car.wear[1] + c.car.wear[2] + c.car.wear[3]) / 4;
  }

  resetCar(c: Competitor) {
    const s = c.car.s - 15;
    // back on at the side of the road away from the racing line (the others steer round a slow car;
    // dropping it on the line would have them drive through it while it's a ghost)
    const line = this.track.racingLineAt(s);
    const edge = -(Math.sign(line) || 1) * (this.track.halfWidthAt(s) - 1.6);
    c.car.placeOnTrack(this.track, s, edge);
    c.car.setSpeed(8);
    c.car.gear = 2;
    c.ai?.startFrom(c.car, this.track);
    // back on the road at low speed: no contact until it's moving again
    c.resetGhost = 2.5;
  }

  private inRange(d: number, a: number, b: number) {
    return a <= b ? d >= a && d <= b : d >= a || d <= b;
  }

  private scoreCar(c: Competitor, dt: number) {
    const track = this.track;
    const L = track.length;
    const prev = c.lapDist;
    const d = track.lapDistance(c.car.s);
    c.lapDist = d;
    if (c.remote) {
      // (the owner counts the laps, sectors and the flag: RaceSync sets laps and finished; here only
      // the distance, and the checkpoint clock the gaps are timed with)
      c.raceDist = c.laps * L + d;
      if (this.phase === 'racing' || this.phase === 'finished') {
        const cp = Math.floor(c.raceDist / CP);
        if (cp !== c.cpIndex && cp >= 0) {
          for (let k = Math.max(c.cpIndex + 1, cp - 5); k <= cp; k++) c.cpTimes[((k % CP_RING) + CP_RING) % CP_RING] = this.raceTime;
          c.cpIndex = cp;
        }
      }
      return;
    }
    const racing = this.phase === 'racing' || this.phase === 'finished';
    if (!racing) {
      c.raceDist = c.laps * L + d;
      return;
    }
    const t = this.raceTime;
    // (after the flag the cool-down lap doesn't count)
    const crossedLine = prev > L - 60 && d < 60 && !c.finished;
    const crossedBack = prev < 60 && d > L - 60 && !c.finished;
    if (crossedBack) c.laps--;
    if (crossedLine) {
      c.laps++;
      if (c.laps >= 1) {
        const lapTime = t - c.lapStart;
        c.lastLap = lapTime;
        c.lapTimes.push(lapTime);
        // sector 3 closes with the lap
        this.closeSector(c, 2, t);
        const valid = c.lapValid;
        if (valid && lapTime < c.bestLap) {
          c.bestLap = lapTime;
          if (c.isPlayer) {
            this.deltaBest = this.deltaCur.slice();
            this.deltaBest[this.deltaBest.length - 1] = lapTime;
          }
          if (lapTime < this.bestLap) {
            this.bestLap = lapTime;
            this.bestLapCar = c.id;
            this.events.push({ kind: 'fastest-lap', car: c.id, value: lapTime });
          } else if (c.isPlayer) this.events.push({ kind: 'personal-best', car: c.id, value: lapTime });
        }
        if (c.isPlayer) this.events.push({ kind: 'lap', car: c.id, value: lapTime, valid });
      }
      c.lapStart = t;
      c.sectorStart = t;
      c.sector = 0;
      c.lapValid = true;
      if (!this.isTimeTrial) {
        if (c.laps > this.leaderLaps) this.leaderLaps = c.laps;
        if (c.isPlayer && c.laps === this.opts.laps - 1) this.events.push({ kind: 'final-lap', car: c.id });
        if (!c.finished && !c.retired && (c.laps >= this.opts.laps || (this.phase === 'finished' && c.laps >= 1))) {
          c.finished = true;
          // mandatory stop / two-compound rule: finishing a long race without a stop or on one compound costs 30 s
          if (this.owesStop(c) || this.owesSecondCompound(c)) {
            c.penalty += 30;
            if (c.isPlayer) this.events.push({ kind: 'penalty', car: c.id, value: 30, reason: this.owesStop(c) ? 'no pit stop' : 'one compound only' });
          }
          c.finishTime = t + c.penalty;
          // cool-down lap (nothing to learn from it)
          if (c.ai) {
            c.ai.pace *= 0.72;
            c.ai.learnOn = false;
          }
          this.finishOrder.push(c.id);
          if (this.phase !== 'finished') this.phase = 'finished';
          this.events.push({ kind: 'finish', car: c.id });
        }
      }
    }
    // sectors
    if (c.laps >= 0) {
      if (c.sector === 0 && this.crossed(prev, d, this.sectorLapDist[0])) this.closeSector(c, 0, t);
      else if (c.sector === 1 && this.crossed(prev, d, this.sectorLapDist[1])) this.closeSector(c, 1, t);
    }
    this.trackLimits(c, dt);
    // DRS detection
    for (let zi = 0; zi < this.drsLapDist.length; zi++) {
      const z = this.drsLapDist[zi];
      if (this.crossed(prev, d, z.detect)) {
        const allowed = this.isTimeTrial || (c.laps >= 1 && this.vsc === 'none' && !this.cars.some((o) => o.finished));
        const gap = this.gapToAhead(c);
        const was = c.drsEligible;
        c.drsEligible = allowed && (this.isTimeTrial || (gap > 0 && gap < 1.0));
        c.drsZone = zi;
        if (c.isPlayer && c.drsEligible && !was) this.events.push({ kind: 'drs-enabled', car: c.id });
      }
      if (c.drsZone === zi && this.crossed(prev, d, z.end)) {
        c.drsEligible = false;
      }
    }
    // live delta to the player's best lap (lap time sampled every 10 m)
    if (c.isPlayer && c.laps >= 0) {
      if (crossedLine) this.deltaCur.fill(-1);
      const lt = t - c.lapStart;
      const k = Math.min(this.deltaCur.length - 2, Math.floor(d / 10));
      if (this.deltaCur[k] < 0) this.deltaCur[k] = lt;
      const ref = this.deltaBest;
      if (ref && ref[k] >= 0 && ref[k + 1] >= 0) {
        const f = d / 10 - Math.floor(d / 10);
        this.playerDelta = lt - (ref[k] + (ref[k + 1] - ref[k]) * f);
      } else this.playerDelta = NaN;
    }
    // checkpoint timing for gaps
    const cp = Math.floor((c.laps * L + d) / CP);
    if (cp !== c.cpIndex && cp >= 0) {
      for (let k = Math.max(c.cpIndex + 1, cp - 5); k <= cp; k++) c.cpTimes[((k % CP_RING) + CP_RING) % CP_RING] = t;
      c.cpIndex = cp;
    }
    c.raceDist = c.laps * L + d;
  }

  /** track-limit warnings allowed before the next offence is a 5 s penalty */
  get limitWarnings(): number {
    return this.limitsMode === 'strict' ? 3 : 5;
  }

  get limitsMode(): TrackLimitsMode {
    return this.opts.trackLimits ?? 'lenient';
  }

  /**
   * Track limits, F1-game style. Strict: all four wheels off at speed is an
   * offence the moment it happens. Lenient: the excursion is judged when the car
   * is back on the road — it counts only if the car went well past the kerb, for
   * more than a moment, and covered that stretch faster than a clean lap at the
   * limit would (cutting a chicane, running wide flat out); running wide and
   * losing time is its own punishment. An offence deletes the lap; in a race it
   * is a warning, and after `limitWarnings` of them the next is +5 s.
   */
  private trackLimits(c: Competitor, dt: number) {
    const mode = this.limitsMode;
    const car = c.car;
    if (mode === 'off' || c.laps < 0 || c.pit.phase !== 'none' || c.retired) {
      c.limitsOff = false;
      c.exT = 0;
      return;
    }
    if (mode === 'strict') {
      const off = car.offTrack && car.speed > 15;
      if (off && !c.limitsOff) {
        c.limitsOff = true;
        this.limitsOffence(c);
      }
      if (!car.offTrack) c.limitsOff = false;
      return;
    }
    // lenient: track the excursion while all four wheels are off
    if (car.offTrack && car.speed > 15) {
      if (!c.limitsOff) {
        c.limitsOff = true;
        c.exT = 0;
        c.exExpect = 0;
        c.exFar = false;
        c.exS = car.s;
      }
      c.exT += dt;
      // how far past the kerb the car's centre is (all four wheels off ≈ 0.8 m)
      const side = car.lateral >= 0 ? 1 : -1;
      const past = Math.abs(car.lateral) - this.track.halfWidthAt(car.s) - this.track.kerbAt(car.s, side);
      if (past > LENIENT_MARGIN) c.exFar = true;
      // the time a clean lap at ~the limit takes over the ground covered
      const ds = Math.max(0, this.track.delta(c.exS, car.s));
      c.exS = car.s;
      c.exExpect += ds / Math.max(10, this.profile.atGrip(car.s, car.gripFactor) * 0.94);
    } else if (c.limitsOff) {
      c.limitsOff = false;
      const gained = c.exT < c.exExpect;
      if (c.exFar && c.exT > LENIENT_MIN_TIME && gained) this.limitsOffence(c);
      c.exT = 0;
    }
  }

  private limitsOffence(c: Competitor) {
    c.lapValid = false;
    if (this.isTimeTrial) {
      if (c.isPlayer) this.events.push({ kind: 'track-limits', car: c.id, value: 0 });
      return;
    }
    c.warnings++;
    if (c.warnings > this.limitWarnings) {
      c.warnings = 0;
      c.penalty += 5;
      if (c.isPlayer) this.events.push({ kind: 'penalty', car: c.id, value: 5 });
    } else if (c.isPlayer) this.events.push({ kind: 'track-limits', car: c.id, value: c.warnings });
  }

  private crossed(prev: number, cur: number, mark: number) {
    if (prev <= cur) return prev < mark && cur >= mark;
    return prev < mark || cur >= mark; // wrapped
  }

  private closeSector(c: Competitor, idx: number, t: number) {
    const st = t - c.sectorStart;
    c.sectorTimes[idx] = st;
    c.lastSectors[idx] = st;
    c.sectorStart = t;
    c.sector = idx + 1;
    if (c.laps < 0) return;
    let color: 'purple' | 'green' | 'yellow' = 'yellow';
    if (c.lapValid && st < this.bestSectors[idx]) {
      this.bestSectors[idx] = st;
      c.bestSectors[idx] = Math.min(c.bestSectors[idx], st);
      color = 'purple';
    } else if (c.lapValid && st < c.bestSectors[idx]) {
      c.bestSectors[idx] = st;
      color = 'green';
    }
    if (c.isPlayer) this.events.push({ kind: 'sector', car: c.id, sector: idx, value: st, color });
  }

  /** time gap to the car directly ahead on the road (s), 0 if none */
  gapToAhead(c: Competitor): number {
    const ahead = this.cars.find((o) => o.position === c.position - 1);
    if (!ahead) return 0;
    return this.timeGap(c, ahead);
  }

  private timeGap(c: Competitor, ahead: Competitor): number {
    if (c.cpIndex < 0) return 0;
    const k = c.cpIndex;
    if (ahead.cpIndex < k) return 0;
    if (ahead.cpIndex - k >= CP_RING - 10) return 999;
    const ta = ahead.cpTimes[((k % CP_RING) + CP_RING) % CP_RING];
    const tc = c.cpTimes[((k % CP_RING) + CP_RING) % CP_RING];
    if (ta < 0 || tc < 0) return 0;
    return Math.max(0, tc - ta);
  }

  private rankCars() {
    const sorted = this.cars.slice().sort((a, b) => {
      // finished cars: more laps first, then total time including penalties
      // retired cars drop behind everyone still running, in the order they got furthest
      if (a.retired !== b.retired) return a.retired ? 1 : -1;
      if (a.retired && b.retired) return b.raceDist - a.raceDist;
      if (a.finished && b.finished) return b.laps - a.laps || a.finishTime - b.finishTime;
      if (a.finished !== b.finished) {
        // a finished car is ahead of anyone on the same or fewer laps
        return a.finished ? -1 : 1;
      }
      return b.raceDist - a.raceDist;
    });
    const leader = sorted[0];
    sorted.forEach((c, i) => {
      c.position = i + 1;
      if (i === 0) {
        c.gapLeader = 0;
        c.gapAhead = 0;
      } else {
        const ahead = sorted[i - 1];
        const lapsDown = Math.floor((leader.raceDist - c.raceDist) / this.track.length);
        c.gapLeader = lapsDown >= 1 && !c.finished ? -lapsDown : c.finished && leader.finished ? c.finishTime - leader.finishTime : this.timeGap(c, leader);
        c.gapAhead = this.timeGap(c, ahead);
      }
    });
  }

  /**
   * Car-to-car contact: each car is three discs along its centreline (nose,
   * middle, gearbox). Overlaps are separated and resolved with an impulse at the
   * contact point — including rotation and tyre-on-tyre friction — so a tap on
   * the rear wheel turns a car around and a side-by-side rub just scrubs speed.
   */
  private collideCars() {
    const cars = this.cars;
    const R = 0.86;
    const OFFS = [1.75, 0, -1.8];
    for (let i = 0; i < cars.length; i++) {
      const A = cars[i].car;
      // cars in, entering or merging from the pit lane don't touch anyone
      if (this.isPitGhost(cars[i]) || cars[i].removed) continue;
      for (let j = i + 1; j < cars.length; j++) {
        if (this.isPitGhost(cars[j]) || cars[j].removed) continue;
        // online: a network car is moved by its owner, who sees the same contact from their side and
        // takes their own half of it — here only the car simulated here reacts (and no contact at all
        // when the session ghosts the cars)
        const rA = cars[i].remote, rB = cars[j].remote;
        if (rA && rB) continue;
        if ((rA || rB) && this.opts.online && !this.opts.online.contact) continue;
        const kA = rA ? 0 : rB ? 1.2 : 1;
        const kB = rB ? 0 : rA ? 1.2 : 1;
        const B = cars[j].car;
        const dxc = A.x - B.x;
        const dzc = A.z - B.z;
        if (dxc * dxc + dzc * dzc > 36) continue;
        // a figure of eight (Suzuka): the car on the bridge and the one under it never touch
        if (Math.abs(this.track.delta(A.s, B.s)) > 60) continue;
        const sa = Math.sin(A.yaw), ca = Math.cos(A.yaw);
        const sb = Math.sin(B.yaw), cb = Math.cos(B.yaw);
        // deepest disc pair
        let best = 0, nx = 0, nz = 0, px = 0, pz = 0;
        for (const oa of OFFS) {
          const ax = A.x + sa * oa, az = A.z + ca * oa;
          for (const ob of OFFS) {
            const bx = B.x + sb * ob, bz = B.z + cb * ob;
            const ddx = ax - bx, ddz = az - bz;
            const d = Math.hypot(ddx, ddz);
            const pen = R * 2 - d;
            if (pen > best && d > 1e-4) {
              best = pen;
              nx = ddx / d;
              nz = ddz / d;
              px = (ax + bx) / 2;
              pz = (az + bz) / 2;
            }
          }
        }
        if (best <= 0) continue;
        // separate (equal masses)
        A.x += nx * best * 0.5 * kA;
        A.z += nz * best * 0.5 * kA;
        B.x -= nx * best * 0.5 * kB;
        B.z -= nz * best * 0.5 * kB;
        // relative velocity at the contact point (n points from B to A)
        const [avx, avz] = A.pointVelocity(px, pz);
        const [bvx, bvz] = B.pointVelocity(px, pz);
        const rvx = avx - bvx, rvz = avz - bvz;
        const vn = rvx * nx + rvz * nz;
        cars[i].contactTimer = 0.3;
        cars[j].contactTimer = 0.3;
        if (vn >= 0) continue;
        const m = A.spec.mass;
        const I = A.spec.iz;
        const rAn = (pz - A.z) * nx - (px - A.x) * nz;
        const rBn = (pz - B.z) * nx - (px - B.x) * nz;
        const e = 0.18;
        const jn = (-(1 + e) * vn) / (2 / m + (rAn * rAn) / I + (rBn * rBn) / I);
        // friction along the tangent (tyre on tyre / bodywork rub)
        let tx = rvx - vn * nx, tz = rvz - vn * nz;
        const vt = Math.hypot(tx, tz);
        let jt = 0;
        if (vt > 1e-3) {
          tx /= vt;
          tz /= vt;
          const rAt = (pz - A.z) * tx - (px - A.x) * tz;
          const rBt = (pz - B.z) * tx - (px - B.x) * tz;
          jt = Math.min(0.35 * jn, vt / (2 / m + (rAt * rAt) / I + (rBt * rBt) / I));
        }
        const jx = nx * jn - tx * jt;
        const jz = nz * jn - tz * jt;
        if (kA) A.applyImpulse(px, pz, jx * kA, jz * kA);
        if (kB) B.applyImpulse(px, pz, -jx * kB, -jz * kB);
        const strength = -vn;
        const pk = i * 64 + j;
        if (this.raceTime - (this.pairContact.get(pk) ?? -9) > 1.5) {
          this.incidents.contacts++;
          if (strength > 4.5) this.incidents.hardContacts++;
        }
        this.pairContact.set(pk, this.raceTime);
        // a rub or a nudge isn't news: only a proper hit is reported
        if (strength > 4.5 && (cars[i].isPlayer || cars[j].isPlayer)) this.events.push({ kind: 'contact', car: cars[i].isPlayer ? i : j, value: strength });
        // bodywork damage on both cars where they touched (carbon on carbon, glancing: much softer than a wall)
        const localA = [(px - A.x) * sa + (pz - A.z) * ca, (px - A.x) * ca - (pz - A.z) * sa];
        const localB = [(px - B.x) * sb + (pz - B.z) * cb, (px - B.x) * cb - (pz - B.z) * sb];
        if (kA) A.addImpact(localA[0], localA[1], strength * 0.75, px, pz, -nx, -nz);
        if (kB) B.addImpact(localB[0], localB[1], strength * 0.75, px, pz, nx, nz);
      }
    }
  }

  // ------------------------------------------------------------------ learning

  /** what the AI drivers know of this circuit and learn during the race (AILearning) */
  readonly learning: AILearning;
  private readonly playerClock = new CornerClock();

  /**
   * After the race: what the AI drivers learned of the circuit, and a race's more experience for
   * each who took part, is kept for next time (with `opts.learning`; once per race).
   */
  saveLearning() {
    if (this.isTimeTrial) return;
    this.learning.save(this.cars.filter((c) => c.ai && c.laps >= 1).map((c) => c.entry.driver.code));
  }

  // ------------------------------------------------------------------ dynamic difficulty

  /** Dynamic AI: the pace trim every AI car runs right now (1 ± DYN_TRIM) */
  aiTrim = 1;
  private aiTrimTarget = 1;
  private dynTimer = 0;
  /** time-weighted trim over the race (the post-race rating allows for it) */
  private trimSum = 0;
  private trimTime = 0;

  /**
   * Dynamic difficulty during the race: once a second, judge whether the player
   * is quicker or slower than the cars around them (last-lap pace against the
   * cars within three places, and whether they're alone out front or dropped off
   * the back), and ease every AI's pace by at most ±1.5%, over ~15 s. All the
   * cars move together, so the order among the AI never shuffles.
   */
  private dynamicPace(dt: number) {
    if (!this.opts.dynamicAI || this.isTimeTrial) return;
    if (this.phase === 'racing') {
      this.trimSum += this.aiTrim * dt;
      this.trimTime += dt;
    }
    this.dynTimer -= dt;
    if (this.dynTimer <= 0) {
      this.dynTimer = 1;
      const sig = this.paceSignal();
      this.aiTrimTarget = 1 + (sig > 0 ? DYN_UP * sig : DYN_DOWN * sig);
    }
    // quick to find pace (the full range in ~8 s), slow to give it back (~1 % a minute)
    const d = this.aiTrimTarget - this.aiTrim;
    const step = (d > 0 ? DYN_UP / 8 : DYN_DOWN / 60) * dt;
    this.aiTrim += Math.max(-step, Math.min(step, d));
    // the cars just behind you, when you've broken away from them, dig deeper still: never a lonely lead
    const p = this.player;
    const live = this.phase === 'racing' && !p.finished && !p.retired;
    for (const c of this.cars) {
      if (!c.ai) continue;
      let chase = 0;
      if (live && c.position > p.position && c.position <= p.position + 3 && !c.retired && c.pit.phase === 'none') {
        const gap = (p.raceDist - c.raceDist) / Math.max(25, c.car.vx);
        chase = Math.max(0, Math.min(1, (gap - 1.2) / 4)) * (c.position === p.position + 1 ? 1 : 0.6);
      }
      c.chaseBoost += (chase - c.chaseBoost) * Math.min(1, dt * (chase > c.chaseBoost ? 0.5 : 0.15));
      let b = this.aiTrim - 1 + 0.03 * c.chaseBoost;
      // …but a pass is always on: the cars just ahead that you've caught run as built (no dynamic lift),
      // and a touch under it once you're right on their gearbox — the boost was what made a car you'd
      // caught impossible to get by (it found the pace you brought with you)
      if (live && c.position < p.position && c.position >= p.position - 3 && !c.retired && c.pit.phase === 'none') {
        const gapAhead = (c.raceDist - p.raceDist) / Math.max(25, p.car.vx);
        if (gapAhead < 3) {
          c.passWin += (1 - c.passWin) * Math.min(1, dt * 0.8);
          const close = 1 - Math.max(0, Math.min(1, (gapAhead - 0.4) / 1.6));
          b = Math.min(b, 0) * (1 - c.passWin) + (c.passWin * -0.012 * close);
        } else c.passWin *= Math.max(0, 1 - dt * 0.3);
      } else c.passWin *= Math.max(0, 1 - dt * 0.3);
      // above the car as built: more grip and power (what the profile follows), a little more commitment;
      // below it: just a touch less commitment
      c.ai.trim = b > 0 ? 1 + b * 0.3 : 1 + b;
      c.car.perfGrip = 1 + Math.max(0, b) * 1.5;
      c.car.perfPower = 1 + Math.max(0, b) * 2.6;
    }
  }

  /**
   * A stricken car the others must steer round (a yellow flag): retired, spun or sliding sideways,
   * or in the middle of a spin. Crawling cars are spotted by the drivers themselves (speed against the line).
   */
  private hazardOf(c: Competitor): number {
    if (c.retired) return 1;
    if (this.phase !== 'racing' && this.phase !== 'finished') return 0;
    if (c.pit.phase !== 'none' || c.removed) return 0;
    // sliding sideways or going backwards (not merely pointing across the road through a chicane), or stopped
    const car = c.car;
    if (car.speed > 3 && Math.abs(Math.atan2(car.vy, Math.max(0.1, car.vx))) > 0.45) return 1;
    if (car.vx < 4 && this.raceTime > 8) return 1;
    const ai = this.driverOf(c);
    return ai && ai.err === MISTAKE.SPIN && ai.errOn === 1 ? 1 : 0;
  }

  /** the cars racing on the road (not in the pits, retired or finished), in road order: battles() */
  private roadOrder: Competitor[] = [];

  /**
   * Who is racing whom, for every car: in road order, the car ahead within 1.2 s (and on the same
   * lap — lapped traffic gets blue flags instead) is the one to attack, the car behind within a
   * second the one to defend from. The AI uses it to slipstream, pull out, out-brake, cover the
   * inside and cut back (AIDriver). Fights with the player are fought a little harder: both cars
   * find some extra pace while they last (a touch for AI-vs-AI fights, so a train isn't faster than
   * the cars in it).
   */
  private battles() {
    const p = this.player;
    const L = this.track.length;
    const live = this.phase === 'racing' && !this.isTimeTrial && this.vsc === 'none';
    const playerLive = live && !p.finished && !p.retired && p.pit.phase === 'none';
    const run = this.roadOrder;
    run.length = 0;
    for (const c of this.cars) if (!c.retired && !c.finished && !c.removed && c.pit.phase === 'none') run.push(c);
    run.sort((a, b) => b.raceDist - a.raceDist);
    // (every AI-driven car: the field, and the autopilot in the player's seat in a simulated race)
    for (const c of this.cars) {
      const ai = this.driverOf(c);
      if (!ai) continue;
      ai.attackId = ai.defendId = -1;
    }
    for (let i = 0; i < run.length; i++) {
      const c = run[i];
      const ai = this.driverOf(c);
      if (!ai || !live) continue;
      const gapTo = (a: Competitor, b: Competitor) => (a.raceDist - b.raceDist) / Math.max(20, b.car.vx);
      const ahead = run[i - 1];
      const behind = run[i + 1];
      if (ahead && ahead.raceDist - c.raceDist < L * 0.5 && gapTo(ahead, c) < 1.2) ai.attackId = ahead.id;
      if (behind && c.raceDist - behind.raceDist < L * 0.5 && gapTo(c, behind) < 1.0) ai.defendId = behind.id;
    }
    for (const c of this.cars) {
      const ai = this.driverOf(c);
      if (ai && !c.ai) {
        ai.defend = ai.defendId >= 0 ? 1 : 0;
        ai.attack = ai.attackId >= 0 ? 1 : 0;
      }
      if (!c.ai) continue;
      const defend = c.ai.defendId >= 0 ? 1 : 0;
      const attack = c.ai.attackId >= 0 ? 1 : 0;
      c.ai.defend = defend;
      c.ai.attack = attack;
      // (the player: by position, as the timing screen shows it)
      const vsPlayer = playerLive && !c.finished && !c.retired && c.pit.phase === 'none';
      const defP = vsPlayer && c.position === p.position - 1 && p.gapAhead < 1.0 ? 1 : 0;
      const attP = vsPlayer && c.position === p.position + 1 && c.gapAhead < 1.2 ? 1 : 0;
      // (defending against the player: a little more commitment, not a wall)
      const want = 1 + (defP ? 0.002 : 0.0015 * defend) + (attP ? 0.009 : 0.0025 * attack);
      c.ai.push += (want - c.ai.push) * 0.02;
    }
  }

  /** −1 … 1: + = the player is getting away from the AI around them (they should be a touch quicker) */
  private paceSignal(): number {
    const p = this.player;
    const t1 = this.aiTrimTarget - 1;
    const hold = t1 > 0 ? t1 / DYN_UP : t1 / DYN_DOWN;
    if (this.phase !== 'racing' || this.raceTime < 12 || p.finished || p.retired || p.pit.phase !== 'none') return hold;
    const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    // last-lap pace against the cars around (clean-ish laps only: no pit stops or big moments)
    let ePace = 0;
    let havePace = false;
    const fair = (c: Competitor) => c.laps >= 2 && c.lastLap > 0 && c.lastLap < Math.min(c.bestLap, 1e6) * 1.1;
    if (fair(p) || (p.laps >= 2 && !isFinite(p.bestLap) && p.lastLap > 0)) {
      const around = this.cars.filter((o) => o.ai && !o.retired && Math.abs(o.position - p.position) <= 3 && fair(o)).map((o) => o.lastLap);
      if (around.length >= 2) {
        const med = median(around);
        ePace = clamp((med - p.lastLap) / (med * 0.02), -1, 1);
        havePace = true;
      }
    }
    // gaps: leading and pulling away, or last and dropping away (seconds, capped)
    const ahead = this.cars.find((o) => o.position === p.position - 1);
    const behind = this.cars.find((o) => o.position === p.position + 1 && !o.retired && !o.finished);
    const gA = Math.min(30, p.gapAhead);
    const gB = behind ? Math.min(30, behind.gapAhead) : 0;
    let eGap = 0;
    // (leading: the field answers from a second's lead and is all-in by six; never a lonely lead)
    if (!ahead && behind) eGap = clamp((gB - 1) / 5, 0, 1);
    else if (ahead && !behind) eGap = -clamp((gA - 3) / 10, 0, 1);
    else if (ahead && behind) {
      const x = gB - gA;
      eGap = Math.sign(x) * clamp((Math.abs(x) - 3) / 10, 0, 1) * 0.6;
    }
    // (up at the front the field always has something to find)
    const front = p.position <= 3 ? 0.2 : 0;
    // quicker than the cars round you or pulling away: the big weight; slower: only the gaps decide
    const sig = havePace ? (ePace > 0 ? 0.65 * ePace + 0.35 * Math.max(eGap, 0) : 0.4 * ePace + 0.6 * eGap) : eGap;
    return clamp(sig + front, -1, 1);
  }

  /**
   * Dynamic difficulty after the race: the AI level (fraction of the limit) for
   * the next one. Mostly the lap-time comparison — the player's typical clean lap
   * against the field's, converted to the pace that would match it — plus a
   * nudge from the result. Can rise up to 7% in one race, fall at most 1.2%.
   */
  rateAiSkill(): number {
    const old = this.opts.difficulty;
    const p = this.player;
    const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    // typical clean racing lap: no standing start, no cool-down lap, nothing 7% off the best
    const clean = (c: Competitor) => {
      const laps = c.lapTimes.slice(1, this.opts.laps);
      if (!laps.length) return NaN;
      const best = Math.min(...laps);
      return median(laps.filter((t) => t < best * 1.07));
    };
    const n = this.cars.length;
    const result = p.retired ? -0.012 : clamp((n * 0.4 - p.position) * 0.0025, -0.025, 0.02);
    let next = old + result;
    const mine = clean(p);
    const field = this.cars.filter((c) => c.ai).map(clean).filter((t) => isFinite(t));
    if (isFinite(mine) && field.length >= 3) {
      const trim = this.trimTime > 0 ? this.trimSum / this.trimTime : 1;
      // a lap ≈ fixed part + a pace-sensitive part (~65% at the limit) / pace
      const ratio = mine / median(field);
      const match = old * trim * (1 - (ratio - 1) / 0.65);
      next = old + (match - old) * 0.75 + result * 0.5;
    }
    // (lopsided like the in-race trim: up to 7 % quicker for the next race, never more than 1.2 % easier)
    return clamp(old + clamp(next - old, -0.012, 0.07), AI_SKILL.min, AI_SKILL.max);
  }

  /** classification rows for the results screen */
  /** the player's grid position (1 = pole) */
  playerStart = 1;

  classification() {
    const L = this.track.length;
    return this.cars
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((c) => ({
        pos: c.position,
        entry: c.entry,
        isPlayer: c.isPlayer,
        laps: Math.max(0, c.laps),
        time: c.finished ? c.finishTime : NaN,
        gap: c.position === 1 ? 0 : c.gapLeader,
        best: c.bestLap,
        penalty: c.penalty,
        fastest: c.id === this.bestLapCar,
        raceDist: c.raceDist / L,
        dnf: c.retired,
      }));
  }
}

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
