import * as THREE from 'three';
import { chromebook } from '../core/chromebook';
import { Sun, MOVER } from './sun.ts';
import { buildCasters } from './casters.ts';
import { PRE } from './post.ts';
import type { PeopleKit } from '../people/Humans.ts';
import { Planar, Post } from './post.ts';
import { MAP_ID, loadVolume, loadWorld, type Door, type Loaded, type MapData } from './world.ts';
import { slabGap, move, type Mover } from './collide.ts';
import { Rovers } from './rover.ts';
import { Phys } from './physics.ts';
import { LF, applyLF } from './lighting.ts';
import { AIR, Fx } from './fx.ts';
import { Sound } from './audio.ts';
import { Nav } from './nav.ts';
import { Bot } from './bots.ts';
import { Match, type BodyState } from './match.ts';
import { Input, LocalPlayer, type PlayerCtx } from './player.ts';
import { Soldier, angleDiff, loadArms, loadGear, loadGuns, preparePeople } from './soldier.ts';
import { stepNade, type NadeSim } from './nade.ts';
import { Rats } from './vermin.ts';
import { F, MAX_PEOPLE, STRIDE, WEAPONS, WEAPON_LIST, W_BOOT, ZONE, ZONE_NAME, solo, type Ev, type MatchConfig, type NadeKind, type Phase, type PlayerInfo, type Req, type WeaponId, flaresAt, type FlareNow , BOARDS, SIEGE , STAGE_LEASH, oneLife , ATK_KITS, DEF_KITS, DEFAULT_KITS, KITS, kitCharges, kitSheets, type KitId, UPLINK, SMOKE, ROVER } from './shared.ts';
import { UplinkView } from './uplink.ts';
import { Walls, chargeMesh, chargeModel, siteAt, siteMid, siteOf, siteArr, sitesTouch, type Site } from './walls.ts';
import { Gear } from './gear.ts';
import { EnvCube } from './envcube.ts';
import { Barricade, openingsOf } from './fort.ts';

/** how far from the room its defenders may go before the round is on, metres */
const PREP_LEASH = 20;
/** the last one of a round falls slowly: how long the picture runs slow for, seconds, and how slow */
const SLOW_T = 1.5, SLOW_K = 0.38;
import { Guest_, Host, type Down } from './net.ts';
import { Hud } from './ui.ts';
import { Shafts } from './shafts.ts';
import { Graffiti, graffitiFonts, markUp, storeSigns, trenchSigns } from './graffiti.ts';

/** how thick the air is with dust, by location */
const SHAFT_GAIN: Record<string, number> = { ward: 0.3, store: 0.3 };
import type { Body } from './hitbox.ts';
import { skipEmptyInstances, updateVisibleWorld } from '../core/perf';

interface Snap { t: number; x: number; y: number; z: number; yaw: number; pitch: number; lean: number; flags: number; w: number }

class Actor {
  soldier: Soldier | null = null;
  buf: Snap[] = [];
  /** their clock against mine (mine minus theirs, at the quickest the line has been), and how far arrivals stray from it */
  off = NaN;
  jit = 0;
  /** the spacing their samples come at, and how far behind them they are drawn */
  gap = 1 / 30;
  delay = 0.1;
  /** where they were last put down, until their own machine catches up with it */
  spawnAt: number[] | null = null;
  spawnT = 0;
  /** drawn here; the line says there */
  tx = 0;
  ty = -50;
  tz = 0;
  x = 0;
  y = -50;
  z = 0;
  yaw = 0;
  pitch = 0;
  lean = 0;
  flags = 0;
  w = 0;
  speed = 0;
  moveYaw = 0;
  step = 0;
  /** corpse stays where it fell */
  deadAt = -1;
  /** a trail behind the wounded */
  dripD = 0;
  lx = 0;
  lz = 0;
  constructor(public info: PlayerInfo) {}
}

export type Role = 'solo' | 'host' | 'guest';

const CAM_STEP = 1 / 30;

/** what each level of picture costs. dpr and maxW: the screen's own pixels; mp: how many the scene is drawn with (millions),
 * never more than ss times the screen's; own and others: every how many frames each weapon light's shadows are redrawn */
export const TIERS = [
  { name: 'Low', dpr: 1, maxW: 1920, mp: 1.0, ss: 1, shadow: 512, own: 2, others: 3, ssr: false, blur: true, reach: 0.7, aniso: 2 },
  { name: 'Medium', dpr: 1.5, maxW: 2560, mp: 1.4, ss: 1, shadow: 1024, own: 1, others: 2, ssr: false, blur: true, reach: 0.85, aniso: 4 },
  { name: 'High', dpr: 2, maxW: 2560, mp: 2.4, ss: 1.3, shadow: 1024, own: 1, others: 1, ssr: true, blur: true, reach: 1, aniso: 8 },
  { name: 'Ultra', dpr: 2, maxW: 3072, mp: 4.4, ss: 1.5, shadow: 2048, own: 1, others: 1, ssr: true, blur: true, reach: 1.4, aniso: 16 },
];

/** three's soft shadow turns five lookups round a random angle at every pixel: that is trigonometry per tap and a stipple in
 *  every shadow's edge. Four lookups on a fixed square cost half as much and have no grain in them (each is already the
 *  card's own blend of four texels) */
let softened = false;
function softShadows() {
  if (softened) return;
  softened = true;
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  const a = src.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;');
  const b = src.indexOf(') * 0.2;', a);
  if (a < 0 || b < 0) return;
  THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + `vec2 lfO = vec2( 0.62 ) * max( radius, texelSize.x );
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + lfO, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy - lfO, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( lfO.x, -lfO.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( -lfO.x, lfO.y ), shadowCoord.z ) )
				) * 0.25;` + src.slice(b + ') * 0.2;'.length);
}

/** a first guess from the name of the graphics card; the frame rate corrects it within a few seconds either way */
function guessTier(r: THREE.WebGLRenderer) {
  let s = '';
  try {
    const gl = r.getContext();
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    if (e) s = String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL));
  } catch { /* hidden */ }
  if (/SwiftShader|llvmpipe|Software|Basic Render|Mali|Adreno|PowerVR|HD Graphics|UHD Graphics [1-6]\d\d\b/i.test(s)) return 0;
  if (/Apple M\d+ (Pro|Max|Ultra)|Apple M[3-9]|RTX|RX [5-9]\d{3}|GTX 1[06-9]\d\d|GTX 10[6-8]0|Arc\(TM\) A[57]/i.test(s)) return 2;
  return 1;
}

export class Game {
  readonly r: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(84, 16 / 9, 0.045, 900);
  readonly post: Post;
  readonly planar: Planar;
  /** the room as the wearer's own kit reflects it */
  readonly env: EnvCube;
  readonly sound = new Sound();
  readonly hud: Hud;
  L!: Loaded;
  kit!: PeopleKit;
  fx!: Fx;
  phys!: Phys;
  nav!: Nav;
  input: Input;
  me = new LocalPlayer();
  mySlot = -1;
  match: Match | null = null;
  role: Role = 'solo';
  host: Host | null = null;
  /** people loading the location, to come in when it has loaded */
  private arriving = new Map<string, { name: string; primary: WeaponId }>();
  /** what the match says next goes to this browser alone */
  private only: string | null = null;
  guest: Guest_ | null = null;
  actors = new Map<number, Actor>();
  private shafts: Shafts | null = null;
  phase: Phase = 'warmup';
  clock = 0;
  score: [number, number] = [0, 0];
  round = 1;
  cfg: MatchConfig | null = null;
  inMatch = false;
  private mySoldier: Soldier | null = null;
  private spot: THREE.SpotLight;
  private others: THREE.SpotLight[] = [];
  private flashPoint: THREE.PointLight;
  /** where my beam lands, lighting the room back: a soft fill with no shadow */
  private bounce = new THREE.PointLight(0xf2ead8, 0, 8, 2);
  private bounceK = 0;
  /** the arms and the gun lit a little from the front, as a lens sees them in any light */
  private fill = new THREE.PointLight(0xdfe3ea, 0, 2.1, 2);
  /** someone's light pointed straight at the lens */
  private glares: THREE.Sprite[] = [];
  /** other people's beams, seen in the dust from the side */
  private beams: THREE.Mesh[] = [];
  /** how much of each glare's lens can be seen: eased, so a stray hit doesn't make it blink */
  private glareVis = [0, 0];
  /** star shells: lights and the burning magnesium you see, and the clock they run off */
  private flareLights: THREE.PointLight[] = [];
  private flareSprites: THREE.Sprite[] = [];
  private flareNow: FlareNow[] = [];
  private flareSeen = new Set<number>();
  private matchT = 0;
  private flashK = 0;
  private time = 0;
  private last = performance.now();
  private netT = 0;
  /** when this match began, on this browser's clock */
  private net0 = performance.now();
  private dead = -1;
  private deadFrom = new THREE.Vector3();
  private dropLight: { x: number; y: number; z: number; vy: number; yaw: number; pitch: number } | null = null;
  private killYaw = 0;
  private killer = '';
  private frozen = false;
  private rats: Rats | null = null;
  /** rooms the rain has got into */
  private soaked = new Set<string>();
  private drips: { x: number; y: number; z: number; vy: number; floor: number }[] = [];
  private dripAcc = 0;
  private breathT = 2;
  private caBase = 0.0012;
  private whiteout = 0;
  private hurt = 0;
  private lensBlood = 0;
  /** how fast the camera is turning, for the rolling shutter */
  private lastYaw = 0;
  private lastPitch = 0;
  private turnRate = new THREE.Vector2();
  /** the storm and the building at night */
  private thunderT = 12;
  private flashes: number[] = [];
  private creakT = 9;
  private nades: (NadeSim & { id: number; kind: NadeKind; mesh: THREE.Mesh; left: number })[] = [];
  private nadeGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.1, 12);
  private nadeMat = applyLF(new THREE.MeshStandardMaterial({ color: 0x3a4036, roughness: 0.5, metalness: 0.4 }));
  private attract = 0;
  private scale = 1;
  private fpsAcc = 0;
  private fpsN = 0;
  private bodyList: [number, Body][] = [];
  private tmp = new THREE.Vector3();
  private spect = -1;
  private spectT = 0;
  private pending: { p: [number, number, number]; yaw: number; primary: WeaponId } | null = null;
  private lastPos = new Map<number, THREE.Vector3>();
  looseGroup: THREE.Group | null = null;
  private doorHoles: THREE.Object3D[] = [];
  private lampT = 0;
  private liteK = 0;
  private wet = 1;
  private floorY = 0;
  /** what was asked for: -1 leaves it to the machine, 0 to 3 is a level chosen by hand */
  gfx = -1;
  /** the level in force */
  tier = 1;
  private loN = 0;
  private hiN = 0;
  private settle = 2;
  private probe = 0;
  private upFail = 0;
  private frameN = 0;
  holdZone = 0;
  private get cbLow() {
    return this.tier === 0 && chromebook();
  }

  constructor(canvas: HTMLCanvasElement) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.setPixelRatio(1);
    skipEmptyInstances(r);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    softShadows();
    this.post = new Post(r);
    this.planar = new Planar(r);
    this.env = new EnvCube(r);
    this.hud = new Hud(this);
    this.input = new Input(canvas, () => document.pointerLockElement === canvas || this.autoInput);
    // the building is heard from the first click anywhere, menu included: a browser allows no sound before one
    const hear = () => this.sound.start();
    window.addEventListener('pointerdown', hear, { once: true });
    window.addEventListener('keydown', hear, { once: true });
    // the flashlight: the one light in the map that casts a live shadow
    // a weapon light is an LED: cold white, a hard hot spot, the reflector's ring, a wide dim spill
    const s = (this.spot = new THREE.SpotLight(0xeef1ff, 0, 38, 0.85, 0.18, 1.7));
    // the cookie costs a texture unit, and the daylight shaders have none to spare (the sun's maps)
    const cookie = LF.sunOn ? null : beamCookie();
    if (cookie) s.map = cookie;
    s.castShadow = true;
    s.shadow.mapSize.set(1024, 1024);
    s.shadow.camera.near = 0.25;
    // the lamp sits a hand's width from the lens, so what it cannot reach the lens cannot see either: past a room's length
    // its shadows are a sliver behind each edge, and drawing the whole building into the map for them was a third of it
    s.shadow.camera.far = 20;
    {
      // (three sets the map's far plane from the light's reach every frame: it is told the shorter one while it does)
      const sh = s.shadow, um = sh.updateMatrices.bind(sh);
      sh.updateMatrices = (l: THREE.SpotLight) => {
        const d = l.distance;
        l.distance = Math.min(d, 20);
        um(l);
        l.distance = d;
      };
    }
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.02;
    this.scene.add(s, s.target);
    for (let i = 0; i < 2; i++) {
      // theirs are the same lights as mine: the same pattern on the wall, and the nearest one throws shadows
      const o = new THREE.SpotLight(0xeef1ff, 0, 30, 0.8, 0.22, 1.7);
      if (cookie) o.map = cookie;
      if (i === 0 && cookie) {
        o.castShadow = true;
        o.shadow.mapSize.set(512, 512);
        o.shadow.camera.near = 0.3;
        o.shadow.camera.far = 28;
        o.shadow.bias = -0.0008;
        o.shadow.normalBias = 0.03;
      }
      this.others.push(o);
      // one of theirs lights the room: the nearest. The second still has its beam in the air and its glare in the lens, but
      // as a light it was a whole lamp worked out at every pixel in the building for a patch on a far wall
      if (i === 0) this.scene.add(o, o.target);
      const beam = new THREE.Mesh(beamGeo(), beamMat());
      beam.visible = false;
      beam.frustumCulled = false;
      beam.renderOrder = 5;
      this.beams.push(beam);
      this.scene.add(beam);
    }
    this.flashPoint = new THREE.PointLight(0xffc08a, 0, 13, 1.8);
    // these three never go in the scene: the surface shader takes them as plain numbers (LF.softP)
    const gt = glareTex();
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: new THREE.Color(3.0, 3.2, 3.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      sp.visible = false;
      this.glares.push(sp);
      this.scene.add(sp);
    }
    // star shells: in the scene from the start (at nothing), so one going up never recompiles a shader
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xfff1de, 0, 140, 1.0);
      this.flareLights.push(l);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color: new THREE.Color(14, 12.5, 10.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      sp.visible = false;
      this.flareSprites.push(sp);
    }
  }

  sun: Sun | null = null;
  /** a shop's sun: in the bake for what stands still, live for what doesn't */
  sunIn: Sun | null = null;
  private sunRest: { obj: THREE.Object3D; at: THREE.Vector3 }[] = [];
  private sunBake: (() => void) | null = null;
  private sunSettle = 0;
  private sunSkip: Set<THREE.Object3D> | null = null;
  private undo: (() => void) | null = null;
  private undoDown: (() => void) | null = null;
  private downFrom = 0;
  private downCheck = 0;
  private downAcc = 0;
  private noDown = false;
  private tmpV = new THREE.Vector3();
  private rideM = new THREE.Matrix4();
  private rideQ = new THREE.Quaternion();
  private rideE = new THREE.Euler();
  private rideV = new THREE.Vector3();
  private rideS = new THREE.Vector3(1, 1, 1);
  /** boats on their moorings: up with the swell, leaning into it, and nodding round the buoy */
  private ride(t: number) {
    for (const f of this.L.floats) {
      f.base.forEach((b, i) => {
        const x = f.x[i], z = f.z[i], k = x * 0.07 + z * 0.05;
        const lift = Math.sin(t * 0.95 + k) * 0.13 + Math.sin(t * 1.7 + k * 2) * 0.05;
        this.rideE.set(Math.sin(t * 0.8 + k) * 0.05, f.yaw[i] + Math.sin(t * 0.13 + k) * 0.1, Math.sin(t * 1.1 + k * 1.3) * 0.075, 'YXZ');
        this.rideQ.setFromEuler(this.rideE);
        this.rideV.setFromMatrixPosition(b);
        this.rideV.y += lift;
        this.rideM.compose(this.rideV, this.rideQ, this.rideS);
        f.mesh.setMatrixAt(i, this.rideM);
      });
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private flareK = 0;
  private flareV = new THREE.Vector3();
  /** where the sun falls on the frame, and whether anything stands in front of it */
  private lensFlare(dt: number) {
    const u = this.post.mFinal.uniforms.flare.value as THREE.Vector3;
    const d = LF.sunDir.value, p = this.cam.position, v = this.flareV;
    v.copy(p).addScaledVector(d, 60).project(this.cam);
    let want = 0;
    if (v.z < 1 && Math.abs(v.x) < 1.3 && Math.abs(v.y) < 1.3) {
      const clear = !this.L.world.ray(p.x, p.y, p.z, d.x, d.y, d.z, 320);
      want = clear ? 1 - Math.max(0, Math.max(Math.abs(v.x), Math.abs(v.y)) - 0.9) / 0.4 : 0;
    }
    this.flareK += (want - this.flareK) * Math.min(1, dt * 9);
    u.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, this.flareK);
  }

  /** test tools: hold the camera somewhere else for a look */
  camHold: number[] | null = null;
  /** test tools drive the game without pointer lock */
  autoInput = false;
  noDraw = false;

  /** the map loads behind the menu: what's done, and a promise for the rest */
  loaded = false;
  loadF = 0;
  loadWhat = 'Loading';
  private readyRes!: () => void;
  readonly whenReady = new Promise<void>((r) => (this.readyRes = r));

  async load(progress0: (f: number, what: string) => void) {
    const progress = (f: number, what: string) => {
      this.loadF = Math.max(this.loadF, f);
      this.loadWhat = what;
      progress0(this.loadF, what);
    };
    const [L, kit, phys] = await Promise.all([loadWorld(this.r, progress), preparePeople(), Phys.create(), loadGuns(), loadGear(), loadVolume(), graffitiFonts(), loadArms()]);
    this.L = L;
    for (const f of L.flicks) this.flickOf.set(f.l, f);
    this.phys = phys;
    this.buildPhysics();
    this.kit = kit as PeopleKit;
    this.scene.add(L.group);
    // every doorway that can take boards has them ready, switched off
    this.forts = openingsOf(L.map.openings, L.world).map((o) => new Barricade(o, L.world, L.plankMat));
    for (const f of this.forts) this.scene.add(f.group);
    this.ctx.forts = this.forts;
    // only a field with star shells pays for their lights in every shader
    if (L.map.flares) this.scene.add(...this.flareLights, ...this.flareSprites);
    L.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m.material as THREE.Material).transparent) {
        m.castShadow = !m.userData.small && !m.userData.stock && !m.userData.fine;
        m.receiveShadow = true;
        const mt = m.material as THREE.Material;
        if (!Array.isArray(mt) && mt.alphaTest === 0 && mt.depthWrite && m.name !== 'veg' && m.name !== 'sky' && !m.userData.small && !m.userData.fine) {
          m.layers.enable(mt.side === THREE.DoubleSide ? PRE + 1 : PRE);
        }
      }
    });
    // what never moves throws its shadows, and lays its depth, from a few merged blocks (casters.ts)
    this.scene.add(buildCasters(L.group, new Set<THREE.Object3D>(L.doors.map((d) => d.pivot))));
    // how hard the textures are filtered at a slant is set once, before any of them has gone to the card
    const an = Math.min(TIERS[this.tier].aniso, this.r.capabilities.getMaxAnisotropy());
    L.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m || Array.isArray(m)) return;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t && t.anisotropy !== an) t.anisotropy = an;
    });
    const sunInfo = L.map.weather?.sun;
    if (sunInfo) {
      const sun = (this.sun = new Sun(this.r, this.scene, sunInfo));
      const doorParts = new Set<THREE.Object3D>();
      for (const d of L.doors) d.pivot.traverse((o) => { o.layers.enable(MOVER); doorParts.add(o); });
      const glass = new Set<THREE.Object3D>(L.panes.map((p) => p.mesh));
      const lim = L.map.terrain!.limit;
      const c = new THREE.Vector3((lim[0] + lim[2]) / 2, 14, (lim[1] + lim[3]) / 2);
      sun.bake(c, Math.hypot(lim[2] - lim[0], lim[3] - lim[1]) / 2 + 26, (o) => o.name === 'sky' || o.name === 'sea' || o.name === 'grass' || doorParts.has(o) || glass.has(o) || (o as THREE.Light).isLight === true, (o) => o.name === 'veg');
    }
    if (LF.shadeOn && !sunInfo) {
      const sh = LF.shade.value;
      const sun = (this.sunIn = new Sun(this.r, this.scene, { dir: [sh.x, sh.y, sh.z], power: sh.w, color: [1, 0.95, 0.86], sky: 1 }, 16, 2048));
      const skip = new Set<THREE.Object3D>(L.panes.map((p) => p.mesh));
      for (const d of L.doors) d.pivot.traverse((o) => { o.layers.enable(MOVER); skip.add(o); });
      // what can be knocked over stands in the big map with the building until somebody knocks it: a hundred crates and
      // bags that never move were being drawn into the movers' map every frame. The first time one shifts it joins the
      // movers, and the big map is drawn again without it
      for (const l of L.loose) l.obj.traverse((o) => { o.layers.enable(MOVER); skip.add(o); });
      this.sunSettle = 150;
      // the building, and a little of the yard the sun crosses to get in
      const bb = new THREE.Box3();
      for (const z of L.map.zones) bb.expandByPoint(new THREE.Vector3(z.a[0], z.a[1], z.a[2])).expandByPoint(new THREE.Vector3(z.b[0], z.b[1], z.b[2]));
      const c = bb.getCenter(new THREE.Vector3());
      this.sunBake = () => this.withLooseShown(() => sun.bake(c, bb.getSize(new THREE.Vector3()).length() / 2 + 3, (o) => o.name === 'sky' || skip.has(o) || (o.parent === this.scene && o !== L.group && o !== this.looseGroup) || (o as THREE.Light).isLight === true || ((o as THREE.Mesh).material as THREE.Material | undefined)?.transparent === true, () => false));
      this.sunSkip = skip;
      this.sunBake();
    }
    // what keeps the rain off; a tunnel under open ground doesn't
    // what has a roof keeps the rain off: buildings, and dug-in rooms with their roof at the ground (a dugout's top is below 0)
    const roofs: THREE.Vector4[] = L.map.zones.filter((z) => z.b[1] > -1).map((z) => {
      // (a little over, so no rain comes down the thickness of the wall between one room and the next)
      const x0 = Math.min(z.a[0], z.b[0]) - 0.4, x1 = Math.max(z.a[0], z.b[0]) + 0.4, z0 = Math.min(z.a[2], z.b[2]) - 0.4, z1 = Math.max(z.a[2], z.b[2]) + 0.4;
      return new THREE.Vector4(x0, z0, x1, z1);
    });
    if (!roofs.length) roofs.push(new THREE.Vector4(1e6, 1e6, 1e6 + 1, 1e6 + 1));
    this.fx = new Fx(roofs, phys, L.glassMat);
    const wb = L.map.weather?.wb;
    if (wb) (this.post.mFinal.uniforms.wb.value as THREE.Vector3).set(wb[0], wb[1], wb[2]);
    this.fx.rainOn = L.map.weather?.rain ?? 1;
    this.sound.rainK = L.map.weather?.rain ?? 1;
    // the shop still has a live circuit: its freezers and a few tubes; the hospital only a generator somewhere
    this.sound.humK = MAP_ID === 'store' ? 1 : 0.45;
    if (L.map.weather?.key) this.post.exposureKey = L.map.weather.key;
    if (L.map.night) {
      // a shut building by day is still a shut building, but nobody is hidden by the dark in it
      Bot.night = !L.map.weather?.day;
      if (L.map.weather?.day) this.post.exposureHi = 0.37;
      // the dark is still dark, but the sensor is a better one: it opens further and brings far less noise up with it
      this.post.exposureMax = 7.5;
      // a small sensor's colour: most of it gone, the way this kind of footage always looks
      this.post.mFinal.uniforms.satK.value = 0.86;
      this.post.mFinal.uniforms.grainK.value = 0.2;
    }
    if (sunInfo) {
      this.post.mFinal.uniforms.caK.value = this.caBase = 0.0015;
      this.post.mFinal.uniforms.satK.value = 0.97;
      this.sound.coast = true;
    }
    // the map's mood on top of its bake: light taken down, the sun gone behind cloud, a duller sky, a camera that
    // can only open so far, colour drained
    const wx = L.map.weather;
    if (wx?.dim !== undefined) {
      LF.worldLight.value = wx.dim;
      LF.skyK.value *= wx.dim;
    }
    if (wx?.sunK !== undefined) {
      LF.sunC.value.multiplyScalar(wx.sunK);
      LF.disc.value = 0;
    }
    if (wx?.skyTint) this.scene.traverse((o) => { const u = (o as THREE.Mesh).material && ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms; if (u?.tint && u.disc) (u.tint.value as THREE.Vector3).set(wx.skyTint![0], wx.skyTint![1], wx.skyTint![2]); });
    if (wx?.expMax) this.post.exposureMax = wx.expMax;
    if (wx?.sat) this.post.mFinal.uniforms.satK.value = wx.sat;
    this.fx.groundAt = (x, y, z) => L.world.floorAt(x, y, z, 0.01, 0.05, true);
    // what blood can land on: any wall, thin or thick, but not a door that will swing away or a pane that will break
    this.fx.rayAt = (x, y, z, dx, dy, dz, far) => {
      const h = L.world.ray(x, y, z, dx, dy, dz, far, false, true);
      return h && (h.box.tag === 'door' || h.box.tag === 'glass') ? L.world.ray(x, y, z, dx, dy, dz, far, true, true) : h;
    };
    this.fx.lensHit = (k) => {
      this.lensBlood = Math.min(1.2, this.lensBlood + k);
      this.post.splat();
    };
    // old blood, where the map says
    for (const s of L.map.stains ?? []) this.fx.stain(s[0], s[1], s[2], s[3], s[4], s[5], s[6]);
    // what people wrote on the walls, and the rooms where it went worst
    const signs = (L.map as unknown as { signs?: number[][] }).signs;
    if (signs?.length) this.scene.add(MAP_ID === 'store' ? storeSigns(signs) : trenchSigns(signs));
    if (!LF.sunOn) {
      const gr = new Graffiti();
      this.scene.add(gr.group);
      const seed = [...MAP_ID].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7);
      const out = markUp(L.map.rooms as never, L.world, this.fx, gr, seed);
      this.soaked = new Set(out.soakedRooms);
      if (location.search.includes('dev=1')) console.log('[lf] graffiti', out.pieces, 'posters', out.posters, 'papers', out.papers, 'soaked rooms', out.soaked, out.soakedRooms.join(' '));
      (this as unknown as { graffiti: Graffiti }).graffiti = gr;
    }
    this.fx.outside = (x, z) => this.zone(x, 1, z) === 'street';
    this.scene.add(this.fx.group);
    this.post.airScene = this.fx.air;
    // light through the windows, into the dust
    this.shafts = new Shafts(L.map as never, (x, y, z, dx, dy, dz, far) => L.world.ray(x, y, z, dx, dy, dz, far), SHAFT_GAIN[MAP_ID], L.doors);
    this.fx.air.add(this.shafts.group);
    this.post.airScale = (s) => this.fx.setScale(s);
    progress(0.95, 'Paths');
    const seeds = [...L.map.spawns.a, ...L.map.spawns.b, ...L.map.spawns.ffa];
    this.nav = new Nav(L.world, seeds, (x, y, z) => this.zone(x, y, z) !== 'street');
    const casters = this.scene.getObjectByName('casters');
    this.walls = new Walls(L.world, this.nav, casters ? [L.group, casters] : [L.group], this.scene, {
      plaster: applyLF(new THREE.MeshStandardMaterial({ color: 0x8d887c, roughness: 0.96, metalness: 0, side: THREE.DoubleSide })),
      timber: L.plankMat,
      steel: applyLF(new THREE.MeshStandardMaterial({ color: 0x6f7478, roughness: 0.58, metalness: 0.3 })),
      rail: applyLF(new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.7, metalness: 0.2 })),
    });
    this.gear = new Gear(this.scene);
    if (L.map.night && this.L.map.rooms?.length) {
      this.rats = new Rats(this.nav.nodes);
      this.rats.onBolt = (p) => this.sound.squeak(p);
      this.scene.add(this.rats.group);
    }
    addEventListener('resize', () => this.resize());
    this.resize();
    // the building never moves: its matrices are worked out once, not composed again by every pass of every frame
    L.group.updateMatrixWorld(true);
    {
      const hinged = new Set<THREE.Object3D>(L.doors.map((d) => d.pivot));
      const still = (o: THREE.Object3D) => {
        if (hinged.has(o)) return;
        o.matrixAutoUpdate = false;
        for (const c of o.children) still(c);
      };
      still(L.group);
    }
    // every lamp is seen by every pass, whatever layers that pass draws: a pass that counted fewer lights than the last made
    // the renderer look every material's program up again, on every frame, for the same answer
    this.scene.traverse((o) => { if ((o as THREE.Light).isLight) o.layers.enableAll(); });
    await this.warm();
    progress(1, 'Ready');
    this.attract = 0.001;
    this.loaded = true;
    this.readyRes();
    this.keepAlive();
    requestAnimationFrame(this.loop);
  }

  private buildPhysics() {
    const { L, phys } = this;
    phys.addMap(L.map);
    if (L.world.terrain) {
      const q = L.map.terrain!.inner;
      phys.addTerrain(L.world.terrain, q[0], q[1], q[2], q[3]);
    }
    for (const d of L.doors) {
      phys.addDoor(d);
      d.onThud = (door, v) => this.sound.impact(door.leafCentre, v > 2 ? 'wood' : 'wood');
    }
    for (const p of L.panes) phys.addPane(p.id, p.box.min, p.box.max);
    const group = new THREE.Group();
    this.scene.add(group);
    this.looseGroup = group;
    for (const q of L.loose) {
      group.add(q.obj);
      phys.addLoose(q.obj, q.def, q.x, q.y, q.z, q.rot);
    }
    // (perf) ~750 nodes whose matrices were rebuilt every frame though nearly all of them lie still: each prop's
    // matrix is set here once, and again by the physics only while its body is awake (physics.ts)
    group.updateMatrixWorld(true);
    group.traverse((o) => (o.matrixAutoUpdate = false));
    group.matrixAutoUpdate = true;
    phys.onKnock = (x, y, z, surf, v) => {
      const p = this.tmp.set(x, y, z);
      if (p.distanceToSquared(this.cam.position) > 900) return;
      if (surf === 'cart') this.sound.trolley(p);
      else if (surf === 'brass' || surf === 'shard') this.sound.tink(p);
      else this.sound.impact(p, surf === 'metal' ? 'metal' : surf === 'flesh' ? 'flesh' : 'wood');
      void v;
    };
  }

  /** what a round knocks off a shelf: a few tins, bottles and cartons, thrown out into the aisle and left on the floor */
  private stockGeo: THREE.BufferGeometry[] | null = null;
  private stockMat: THREE.MeshStandardMaterial[] = [];
  private stockN = 0;
  private knockOff(x: number, y: number, z: number, nx: number, nz: number) {
    if (this.stockN > 70 || !this.looseGroup) return;
    if (!this.stockGeo) {
      this.stockGeo = [new THREE.CylinderGeometry(0.037, 0.037, 0.11, 10), new THREE.CylinderGeometry(0.03, 0.034, 0.2, 10), new THREE.BoxGeometry(0.07, 0.19, 0.07), new THREE.BoxGeometry(0.16, 0.22, 0.06)];
      for (const c of [0x8a1f1a, 0x1f4a7a, 0xb08a1e, 0x2f6a38, 0xb9b4a6, 0x6a3a1c, 0x3a3f46]) {
        const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.1 });
        m.color.multiplyScalar(0.55);
        this.stockMat.push(applyLF(m, {}) as THREE.MeshStandardMaterial);
      }
    }
    const len = Math.hypot(nx, nz), ox = len > 0.3 ? nx / len : 0, oz = len > 0.3 ? nz / len : 0;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Math.random() * this.stockGeo.length);
      const geo = this.stockGeo[k];
      const mesh = new THREE.Mesh(geo, this.stockMat[Math.floor(Math.random() * this.stockMat.length)]);
      this.looseGroup.add(mesh);
      mesh.layers.enable(MOVER);
      this.sunSkip?.add(mesh);
      geo.computeBoundingBox();
      const b = geo.boundingBox!.max;
      const p = new THREE.Vector3(x + ox * 0.12 + (Math.random() - 0.5) * 0.3 * Math.abs(oz), y + (Math.random() - 0.3) * 0.12, z + oz * 0.12 + (Math.random() - 0.5) * 0.3 * Math.abs(ox));
      const v = new THREE.Vector3(ox * (0.7 + Math.random() * 1.6) + (Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 1.4, oz * (0.7 + Math.random() * 1.6) + (Math.random() - 0.5) * 0.8);
      this.stockN++;
      this.phys.drop(mesh, [b.x, b.y, b.z], new THREE.Vector3(), p, new THREE.Quaternion(), v, 14, 0.4, 45, k < 2 ? 'metal' : 'wood');
      setTimeout(() => this.stockN--, 45000);
    }
  }

  /**
   * (perf) the loose props (bottles, boxes, chairs, extinguishers: a draw for every part of each) are left out
   * past a distance that grows with the prop and the quality tier: 40 m for a chair on High, ~25 m on Low,
   * less for a bottle. Every one in view was drawn before, through the walls of every room behind (~40 % of
   * the main view's draws on the ward). Only a prop this hid is shown again by it.
   */
  /**
   * (Chromebook mode on Low) the level's own props, one by one (a chair, a trolley, a sign: a draw or several each, and
   * nothing culled them by distance) go out of sight past 14 m (rooms and corridors: most of what that hides is behind a wall anyway). Not the building, its joinery, or anything big.
   */
  private propList: { m: THREE.Object3D; x: number; y: number; z: number; r: number }[] | null = null;
  private propTick = 0;
  private cullProps(cp: THREE.Vector3) {
    if (!this.propList) {
      const list: { m: THREE.Object3D; x: number; y: number; z: number; r: number }[] = [];
      const veg = new Set<THREE.Object3D>(this.L.vegCells.map((v) => v.mesh));
      const bs = new THREE.Sphere();
      this.L.group.updateMatrixWorld(true);
      // the clutter (bottles, plaster crumbs, door plates, the finest bits: instanced sets each spread over half
      // the building, ~120 draws whatever the view) stays out altogether: what a low setting leaves out first.
      // Nothing walks into it: the colliders are the map's own boxes
      this.L.group.traverse((o) => {
        const im = o as THREE.InstancedMesh;
        if (im.isInstancedMesh && !veg.has(im) && (im.userData.small || im.userData.fine || /rubble|debris|trash|litter|paper|leaves|crumb/i.test(im.name))) im.visible = false;
      });
      this.L.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || veg.has(m) || !m.visible || !m.frustumCulled) return;
        if (m.userData.arch || m.userData.small || m.userData.patch) return;
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        bs.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld);
        if (bs.radius > 3) return;
        list.push({ m, x: bs.center.x, y: bs.center.y, z: bs.center.z, r: bs.radius });
      });
      this.propList = list;
    }
    // (a few frames apart: walking, nothing comes much closer in a tenth of a second)
    if (++this.propTick % 6) return;
    for (const q of this.propList) q.m.visible = Math.hypot(q.x - cp.x, q.y - cp.y, q.z - cp.z) - q.r < 14;
  }

  private cullLoose(cp: THREE.Vector3, reach: number) {
    const g = this.looseGroup;
    if (!g) return;
    const R = 40 * reach;
    for (const o of g.children) {
      const u = o.userData as { cullR?: number; farHid?: boolean };
      if (u.cullR === undefined) {
        const box = new THREE.Box3().setFromObject(o);
        const size = box.isEmpty() ? 0.4 : box.getSize(this.tmp).length() / 2;
        u.cullR = THREE.MathUtils.clamp(size / 0.4, 0.6, 2.5);
      }
      const far = o.position.distanceToSquared(cp) > (R * u.cullR) ** 2;
      if (far) {
        if (o.visible) {
          o.visible = false;
          u.farHid = true;
        }
      } else if (u.farHid) {
        o.visible = true;
        u.farHid = false;
      }
    }
  }

  /** runs f with every prop the distance cull hid shown (the sun's bake draws what is visible) */
  private withLooseShown(f: () => void) {
    const hid = this.looseGroup?.children.filter((o) => o.userData.farHid) ?? [];
    for (const o of hid) o.visible = true;
    try {
      f();
    } finally {
      for (const o of hid) o.visible = false;
    }
  }

  /** the light capture only wants the architecture */
  hideLoose() {
    if (this.looseGroup) this.looseGroup.visible = false;
    this.fx.group.visible = false;
  }

  /** first-use shaders stall a frame for seconds: pay for them behind the loader */
  private async warm() {
    const s = new Soldier(this.kit, 0, 0), t = new Soldier(this.kit, 1, 1);
    s.setWeapon('carbine');
    t.setWeapon('shotgun');
    this.scene.add(s.root, t.root);
    s.update(0.016, 40, 0, -5, 0, 0, 0, F.alive, 0, 0);
    t.update(0.016, 41, 0, -5, 0, 0, 0, F.alive, 0, 0);
    this.cam.position.set(40, 1.6, -8);
    this.cam.updateMatrixWorld();
    this.spot.intensity = 0.01;
    this.others[0].intensity = 0.01;
    this.flashPoint.intensity = 0.01;
    this.bounce.intensity = 0.01;
    this.fill.intensity = 0.01;
    // the shaders build on the driver's own threads while the page stays live, instead of one blocking link after another
    await this.r.compileAsync(this.scene, this.cam).catch(() => this.r.compile(this.scene, this.cam));
    this.post.render(this.scene, this.cam, 0.016, 0);
    await new Promise((r) => setTimeout(r));
    s.dispose();
    t.dispose();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    const T = TIERS[this.tier];
    // the screen gets its own pixels, as many as the level allows; the picture is drawn at the size the level pays for and
    // laid onto them. On a strong machine that is more than the screen has, which is what keeps the middle of a wide lens sharp
    const dpr = Math.min(devicePixelRatio || 1, T.dpr);
    const ck = Math.min(1, T.maxW / (w * dpr)) * dpr;
    const cw = Math.max(2, Math.round(w * ck)), ch = Math.max(2, Math.round(h * ck));
    // (Chromebook mode on Low: about half the scene pixels of Low, laid onto the screen's)
    const mp = chromebook() && this.tier === 0 ? 0.55 : T.mp;
    const k = Math.min(T.ss, Math.sqrt((mp * 1e6) / (cw * ch))) * this.scale;
    const W = Math.max(2, Math.round(cw * k)), H = Math.max(2, Math.round(ch * k));
    this.r.setSize(cw, ch, false);
    this.r.domElement.style.width = '100%';
    this.r.domElement.style.height = '100%';
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.post.resize(W, H, cw, ch);
    // a picture laid onto more pixels than it has is sharpened less, not more: the edge filter was turning every stair-step
    // and every frame's sub-pixel wobble into grit
    this.post.mFinal.uniforms.sharpK.value = k < 0.95 ? 0.22 : 0.38;
    this.planar.resize(W, H);
  }

  /** a level chosen in the menu, or -1 to let the machine find its own */
  setGfx(v: number) {
    this.gfx = v;
    this.loN = this.hiN = this.probe = this.upFail = this.downCheck = 0;
    this.noDown = false;
    this.scale = 1;
    this.post.lite = false;
    let t = v;
    if (t < 0) {
      t = guessTier(this.r);
      try {
        const kept = localStorage.getItem('lf.tier');
        if (kept !== null && kept !== '') t = THREE.MathUtils.clamp(Number(kept) | 0, 0, 3);
      } catch { /* private window */ }
      // (Chromebook mode: always from Low; the frame rate may still lift it)
      if (chromebook()) t = 0;
    }
    this.setTier(t);
  }

  private setTier(t: number) {
    this.tier = THREE.MathUtils.clamp(t, 0, TIERS.length - 1);
    const T = TIERS[this.tier];
    this.post.ssrOn = T.ssr;
    this.post.motionBlur = T.blur;
    // (Chromebook mode on Low: no motion blur, the lite post chain from the start)
    if (chromebook() && this.tier === 0) {
      this.post.motionBlur = false;
      this.post.lite = true;
    }
    const sh = this.spot.shadow;
    if (sh.mapSize.x !== T.shadow) {
      sh.mapSize.set(T.shadow, T.shadow);
      sh.map?.dispose();
      sh.map = null as never;
    }
    this.sound.hq = this.tier >= 2;
    // the low level keeps everyone's mesh as it came and the sun's edges on four taps, redrawn every other frame
    Soldier.detail = this.tier >= 1 ? 1 : 0;
    LF.sunQ.value = this.tier >= 1 ? 1 : 0;
    // laying the depth down first saves shading what ends up hidden, and costs every solid thing a second draw: short of
    // the top level only the building itself goes down first, which is most of the saving for a twentieth of the draws
    this.post.depthFirst = this.tier >= 3 ? 2 : 1;
    if (this.sunIn) this.sunIn.every = this.tier >= 1 ? 1 : 2;
    this.settle = 2;
    this.resize();
    if (this.gfx < 0) {
      try {
        localStorage.setItem('lf.tier', String(this.tier));
      } catch { /* private window */ }
    }
  }

  zone(x: number, y: number, z: number): 'street' | 'small' | 'hall' {
    for (const q of this.L.map.zones) {
      if (x > q.a[0] && x < q.b[0] && z > q.a[2] && z < q.b[2] && y < q.b[1]) return q.kind === 'hall' ? 'hall' : 'small';
    }
    return 'street';
  }

  surfaceAt(x: number, y: number, z: number): string {
    const k = this.zone(x, y + 1, z);
    if (this.L.grass && k === 'street') return y < 0.02 ? 'wet' : Math.abs(y - this.L.world.ground(x, z)) > 0.12 ? 'hard' : this.L.grass.surface(x, z);
    if (y > 2.6 && y < 3.4 && (k === 'hall' || k === 'street')) return 'metal';
    if (k === 'street') return y < -0.05 ? 'wet' : 'grit';
    return k === 'small' ? (Math.floor((x + z) * 0.11) % 2 ? 'wood' : 'hard') : 'hard';
  }

  // ------------------------------------------------------------------ sessions
  startSolo(cfg: MatchConfig, name: string, team: number, primary: WeaponId) {
    this.role = 'solo';
    this.begin(cfg);
    const p = this.match!.addHuman('me', name, team, primary);
    this.mySlot = p.slot;
    this.match!.handle(p.slot, { t: 'kits', kits: this.kits });
    this.match!.start();
  }

  /** host side: lobby is in ui.ts; here the match starts */
  startHosted(host: Host, cfg: MatchConfig, humans: { id: string; name: string; team: number; primary: WeaponId }[]) {
    this.role = 'host';
    this.host = host;
    this.begin(cfg);
    for (const h of humans) {
      const p = this.match!.addHuman(h.id, h.name, h.team, h.primary);
      if (h.id === 'me') this.mySlot = p.slot;
    }
    this.match!.fillBots();
    host.all({ t: 'start', cfg, players: this.match!.players });
    this.match!.handle(this.mySlot, { t: 'kits', kits: this.kits });
    host.onReq = (from, m) => {
      const p = this.match?.players.find((q) => q.id === from);
      if (m.t === 'hello') {
        // someone with the invite link, in the middle of it. They are told which location to load; the bot whose place
        // they will take plays on until they say it has loaded
        if (!p) this.arriving.set(from, { name: m.name, primary: m.primary });
        host.send(from, { t: 'welcome', slot: p?.slot ?? -1, cfg: this.cfg!, players: [], inGame: true, code: host.code });
        return;
      }
      if (m.t === 'ready') {
        const a = this.arriving.get(from);
        this.arriving.delete(from);
        if (a || p) this.lateJoin(from, a?.name ?? p!.name, a?.primary ?? p!.primary);
        return;
      }
      if (p) this.match!.handle(p.slot, m);
    };
    host.onState = (from, s) => {
      const p = this.match?.players.find((q) => q.id === from);
      if (p) this.remoteState(s, p.slot);
    };
    host.onLeave = (id) => {
      this.arriving.delete(id);
      const name = this.match?.players.find((q) => q.id === id)?.name;
      if (name === undefined) return;
      this.match!.removeHuman(id);
      this.hud.toast(`${name} left. A bot has taken over.`);
    };
    this.match!.start();
  }

  /** someone arrives by invite link in the middle of a match */
  private lateJoin(id: string, name: string, primary: WeaponId) {
    const m = this.match, h = this.host;
    if (!m || !h) return;
    // the same browser asking twice is the same person
    const was = m.players.find((q) => q.id === id);
    const count = [0, 1].map((t) => m.players.filter((q) => q.team === t && !q.bot).length);
    const team = count[0] <= count[1] ? 0 : 1, nm = name.slice(0, 14) || 'Guest';
    const room = m.players.filter((q) => !q.bot).length < MAX_PEOPLE;
    // a bot's place if there is one; with no bots in the match, a place of their own
    const p = was ?? (room ? m.seat(id, nm, primary, team) ?? (m.players.length < 16 ? m.addHuman(id, nm, team, primary) : null) : null);
    if (!p) {
      h.kick(id, 'That room is full.');
      return;
    }
    h.send(id, { t: 'start', cfg: m.cfg, players: m.players });
    if (!was) m.emit({ t: 'roster', players: m.players });
    // how things stand, to them alone: the round, the room and what has been done to it, the lamps shot out, and where
    // they are standing if the bot whose place this was is still on its feet
    this.only = id;
    m.emit({ t: 'roster', players: m.players });
    m.resync();
    const out = this.L.flicks.map((f, k) => (f.dead ? k : -1)).filter((k) => k >= 0);
    if (out.length) m.emit({ t: 'lamps', out });
    if (p.alive) m.joinNow(p);
    this.only = null;
    // not on their feet: back in with everyone told, where the rules have people coming back
    if (!p.alive) m.joinNow(p);
  }

  /** same teams, same rules, from the top */
  rematch() {
    const m = this.match;
    if (!m || !this.cfg) return;
    const humans = m.players.filter((p) => !p.bot).map((p) => ({ id: p.id, name: p.name, team: p.team, primary: p.primary }));
    const cfg = { ...this.cfg, seed: Math.floor(Math.random() * 1000) };
    if (this.role === 'solo') {
      const me = humans[0];
      this.startSolo(cfg, me.name, me.team, me.primary);
    } else if (this.host) this.startHosted(this.host, cfg, humans);
  }

  /** `early`: what the host said between starting the match and this browser being ready to hear it */
  startGuest(guest: Guest_, cfg: MatchConfig, players: PlayerInfo[], slot: number, early: Ev[] = []) {
    this.role = 'guest';
    this.guest = guest;
    this.begin(cfg);
    this.mySlot = slot;
    this.roster(players);
    this.req({ t: 'kits', kits: this.kits });
    guest.onDown = (m: Down) => {
      if (m.t === 'ev') this.onEv(m.e);
      else if (m.t === 'end') this.leave();
      else if (m.t === 'start') {
        // the host called a rematch
        const me = m.players.find((p) => p.id === guest.peer.id);
        this.startGuest(guest, m.cfg, m.players, me?.slot ?? slot);
      }
    };
    // what was said while this browser was still loading: what happened is heard, the noise of it is not
    for (const e of early) if (e.t !== 'shot' && e.t !== 'chat' && e.t !== 'nade' && e.t !== 'boom' && e.t !== 'spot') this.onEv(e);
    guest.onState = (s) => this.remoteState(s, -1);
    guest.onClose = (why) => {
      this.leave();
      this.hud.toast(why || 'Room closed');
    };
  }

  private begin(cfg: MatchConfig) {
    this.cfg = cfg;
    this.matchT = 0;
    this.net0 = performance.now();
    this.flareSeen.clear();
    this.inMatch = true;
    this.attract = 0;
    this.score = [0, 0];
    this.round = 1;
    this.dead = -1;
    this.frozen = false;
    // no boards left over from the last match
    for (const f of this.forts) {
      f.set(0);
      if (f.charge) this.scene.remove(f.charge);
      f.charge = null;
    }
    this.obj = null;
    this.secureProg = 0;
    this.secureN = [0, 0];
    this.uplink = { carrier: -1, at: null, planted: false, work: null };
    this.upView?.set(null, false);
    this.walls.reset();
    this.gear.reset();
    this.gear.setCams([], 0);
    for (const c of this.wallCharges) this.scene.remove(c.mesh);
    this.wallCharges = [];
    this.spots = [];
    this.endView();
    this.me.down = false;
    for (const a of this.actors.values()) a.soldier?.dispose();
    this.actors.clear();
    this.mySoldier = null;
    for (const d of this.L.doors) d.toggle(null, 0);
    for (const p of this.L.panes) {
      p.broken = false;
      p.box.off = false;
      p.mesh.visible = true;
      p.mend();
    }
    this.phys.resetPanes();
    this.phys.resetLoose();
    // every lamp back on
    for (const f of this.L.flicks) {
      f.dead = false;
      f.dying = 0;
      f.k = 0;
      f.mesh.visible = true;
      f.mat.color.copy(f.base);
    }
    if (this.role !== 'guest') {
      this.match = new Match(cfg, this.L.world, this.L.map, this.L.doors, this.L.panes, this.nav, (e) => {
        // for one browser's ears only (someone being told how things stand)
        if (this.only) {
          this.host?.send(this.only, { t: 'ev', e });
          return;
        }
        this.onEv(e);
        this.host?.all({ t: 'ev', e });
      });
    }
    this.hud.enter();
    this.sound.start();
    if (!document.pointerLockElement) this.lock();
  }

  lock() {
    if (this.autoInput) return;
    // refused without a click (a guest's match starts by itself), or too soon after Esc
    const p = this.r.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
    p?.catch?.(() => this.hud.pause());
  }

  leave() {
    this.host?.close();
    this.guest?.close();
    this.host = null;
    this.guest = null;
    this.match = null;
    this.inMatch = false;
    this.me.alive = false;
    this.mySlot = -1;
    for (const a of this.actors.values()) a.soldier?.dispose();
    this.actors.clear();
    this.mySoldier = null;
    this.frozen = false;
    this.dead = -1;
    this.attract = 0.001;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.leave();
  }

  private req(r: Req) {
    if (this.role === 'guest') this.guest?.send(r);
    else this.match?.handle(this.mySlot, r);
  }

  private actor(p: PlayerInfo): Actor {
    let a = this.actors.get(p.slot);
    if (!a) {
      a = new Actor(p);
      this.actors.set(p.slot, a);
    }
    a.info = p;
    return a;
  }

  private body(a: Actor): Soldier {
    if (!a.soldier || a.soldier.team !== Math.min(1, a.info.team === 2 ? a.info.slot % 2 : a.info.team)) {
      a.soldier?.dispose();
      const team = a.info.team === 2 ? a.info.slot % 2 : a.info.team;
      a.soldier = new Soldier(this.kit, team, a.info.slot);
      this.scene.add(a.soldier.root);
      if (a.info.slot === this.mySlot) {
        a.soldier.setFirstPerson(true);
        this.mySoldier = a.soldier;
      }
    }
    return a.soldier;
  }

  private roster(list: PlayerInfo[]) {
    const seen = new Set<number>();
    for (const p of list) {
      seen.add(p.slot);
      this.actor(p);
    }
    for (const [s, a] of this.actors) {
      if (!seen.has(s)) {
        a.soldier?.dispose();
        this.actors.delete(s);
      }
    }
    this.hud.board(list);
  }

  // ------------------------------------------------------------------ events
  private onEv(e: Ev) {
    switch (e.t) {
      case 'roster':
        this.roster(e.players);
        break;
      case 'spawn': {
        const a = this.actors.get(e.s);
        if (!a) break;
        a.info.alive = true;
        a.info.hp = 100;
        a.info.primary = e.primary;
        a.x = e.p[0];
        a.y = e.p[1];
        a.z = e.p[2];
        a.yaw = e.yaw;
        a.flags = F.alive;
        a.buf.length = 0;
        a.spawnAt = e.p;
        a.spawnT = performance.now() / 1000;
        a.tx = a.x;
        a.ty = a.y;
        a.tz = a.z;
        a.deadAt = -1;
        a.w = WEAPON_LIST.indexOf(e.primary);
        const s = this.body(a);
        s.revive();
        s.setWeapon(e.primary);
        s.root.visible = true;
        if (e.s === this.mySlot) {
          this.me.slot = e.s;
          this.me.spawn(e.p[0], e.p[1], e.p[2], e.yaw, e.primary);
          this.applyKit();
          if (this.L.map.night && !this.L.map.weather?.day) this.me.light = true;
          this.lensBlood = 0;
          this.dead = -1;
          this.frozen = false;
          this.spect = -1;
          this.mySoldier?.setFirstPerson(true);
          this.post.cutExposure = true;
          this.hud.alive();
          this.sound.beep();
        }
        break;
      }
      case 'shot': {
        this.rats?.startle();
        if (e.s === this.mySlot) {
          this.landShots(e, false);
          break;
        }
        const a = this.actors.get(e.s);
        const muz = this.tmp.set(e.o[0], e.o[1], e.o[2]).clone();
        if (a?.soldier) {
          a.soldier.muzzle(muz);
          a.soldier.kick = 1;
          const dir = new THREE.Vector3(e.e[0] - muz.x, e.e[1] - muz.y, e.e[2] - muz.z).normalize();
          const id = WEAPON_LIST[e.w];
          this.fx.muzzle(muz, dir, id === 'pistol' ? 0.7 : id === 'carbine' ? 1 : 1.5);
          const dist = this.cam.position.distanceTo(muz);
          if (dist < 34) this.muzzleLight(muz, 3, dir);
          this.fx.tracerLine(muz, e.e[0], e.e[1], e.e[2]);
          // a round past the ear
          const ab = new THREE.Vector3(e.e[0], e.e[1], e.e[2]).sub(muz);
          const t = THREE.MathUtils.clamp(this.cam.position.clone().sub(muz).dot(ab) / ab.lengthSq(), 0, 1);
          const miss = muz.clone().addScaledVector(ab, t).distanceTo(this.cam.position);
          if (miss < 2.2 && t > 0.05 && t < 0.98 && this.me.alive && this.foe(e.s)) {
            if (miss < 1.1) this.sound.snap(this.cam.position.clone().add(new THREE.Vector3(0.4, 0, 0)));
            this.me.suppress(1 - miss / 2.2);
          }
        }
        const muffled = !this.L.world.sees(this.cam.position, muz);
        this.sound.shot(e.w, muz, muffled);
        this.landShots(e, true);
        break;
      }
      case 'hit': {
        const a = this.actors.get(e.s);
        if (a) a.info.hp = e.hp;
        if (e.s === this.mySlot) this.me.hp = e.hp;
        if (a?.soldier && e.s !== this.mySlot) a.soldier.flinch(e.zone, this.tmp.set(e.dir[0], e.dir[1], e.dir[2]));
        if (a?.soldier && e.zone !== ZONE.blast && e.dmg > 0) a.soldier.wound(e.zone, this.tmp.set(e.dir[0], e.dir[1], e.dir[2]));
        if (e.s === this.mySlot) {
          this.hurt = Math.min(1, this.hurt + 0.42 + e.dmg / 90);
          this.me.hurt(e.dir, e.zone, e.dmg, e.bleed ?? 0);
          this.sound.hurt();
          this.hud.damage(e.dir, this.cam, e.hp);
          this.hud.wound(e.zone);
        } else if (e.by === this.mySlot) this.hud.hitTick(false);
        break;
      }
      case 'hp': {
        const a = this.actors.get(e.s);
        if (a) a.info.hp = e.hp;
        if (e.s === this.mySlot) {
          this.me.hp = e.hp;
          this.me.bleed = e.bleed;
          if (e.healed) this.me.healed();
        }
        break;
      }
      case 'die': {
        const a = this.actors.get(e.s);
        if (!a) break;
        a.info.alive = false;
        a.flags &= ~F.alive;
        a.deadAt = this.time;
        const d = new THREE.Vector3(...e.dir);
        const s = a.soldier;
        if (s) {
          // the body keeps what it was doing, plus what the round brought
          const running = new THREE.Vector3(-Math.sin(a.moveYaw), 0, -Math.cos(a.moveYaw)).multiplyScalar(a.speed);
          if (e.s === this.mySlot) running.set(this.me.m.vx, this.me.m.vy, this.me.m.vz);
          const spec = e.w >= 0 ? WEAPONS[WEAPON_LIST[e.w]] : null;
          const shove = spec ? spec.shove * (spec.pellets > 1 ? 9 : 1) * (e.dist < 6 ? 1.5 : 1) * 3 : 60;
          if (e.zone !== ZONE.blast) s.wound(e.zone, d, 1.5);
          s.kill(this.phys, running, e.zone, d, shove);
          const y = e.zone === 0 ? 1.62 : e.zone === 4 ? 0.7 : 1.2;
          // what the round carries past lands on whatever is behind them
          const h = this.fx.rayAt(a.x, a.y + y, a.z, d.x, d.y * 0.4 - 0.1, d.z, 3.2);
          this.fx.blood(a.x, a.y + y, a.z, d.x, d.y, d.z, h ? { x: a.x + d.x * h.t, y: a.y + y + (d.y * 0.4 - 0.1) * h.t, z: a.z + d.z * h.t, nx: h.nx, ny: h.ny, nz: h.nz } : undefined, e.zone === 0 ? 2.2 : 1.6);
          // it runs out of them onto the floor, then pools
          const died = a.deadAt;
          this.fx.bleed(() => (a.deadAt === died ? s.head : null));
          window.setTimeout(() => {
            if (a.deadAt < 0 || !s.head) return;
            // the floor right under them: searched from just above the head, so a table or a bed beside them doesn't catch it
            let fy = this.L.world.floorAt(s.head.x, s.head.y + 0.15, s.head.z, 0.05, 0.05, true);
            if (!(fy > s.head.y - 0.6)) fy = s.head.y - 0.12;
            this.fx.pool(s.head.x, fy, s.head.z);
          }, 900);
        }
        const by = this.actors.get(e.by);
        this.hud.feed(by?.info.name ?? '?', a.info.name, e.w, e.zone, by?.info.team ?? 2, a.info.team, e.by === this.mySlot || e.s === this.mySlot);
        if (e.by === this.mySlot && e.s !== this.mySlot) {
          this.hud.hitTick(true);
          this.hud.killed(a.info.name, e.zone, e.dist);
        }
        if (e.s === this.mySlot) {
          this.me.alive = false;
          this.dead = 0;
          this.deadFrom.set(a.x, a.y, a.z);
          this.dropLight = this.me.light ? { x: this.me.lightPos.x, y: this.me.lightPos.y, z: this.me.lightPos.z, vy: 0, yaw: Math.atan2(-this.me.barrel.x, -this.me.barrel.z) + (Math.random() - 0.5) * 1.4, pitch: Math.asin(Math.max(-1, Math.min(1, this.me.barrel.y))) } : null;
          this.killYaw = Math.atan2(e.dir[0], e.dir[2]);
          this.killer = by && e.by !== e.s ? by.info.name : 'yourself';
          this.hud.down(this.killer, ZONE_NAME[e.zone], e.dist, e.w, oneLife(this.cfg?.mode));
          this.sound.deafen(1.2);
        }
        break;
      }
      case 'door': {
        const d = this.L.doors[e.i];
        if (d) {
          const was = d.want > 0;
          if (e.blast !== undefined) d.blown(e.dir, e.blast);
          else d.toggle(null, e.open ? e.dir : 0);
          if (was !== e.open > 0) this.sound.door(d.centre, e.open > 0);
        }
        break;
      }
      case 'pane': {
        const p = this.L.panes[e.i];
        if (p && !p.broken) {
          p.broken = true;
          p.box.off = true;
          p.mesh.visible = false;
          p.breakTeeth(this.L.glassMat);
          this.phys.breakPane(p.id);
          const c = p.mesh.position;
          const at = e.at ? new THREE.Vector3(...e.at) : c.clone();
          // it goes the way the round or the blast was going
          const push = at.clone().sub(this.cam.position).setY(0).normalize();
          if (e.at && at.distanceTo(c) > 1.6) push.copy(c).sub(at).setY(0).normalize().multiplyScalar(2.4);
          this.fx.shatter(p.mesh, at, push);
          this.sound.impact(c, 'glass');
        }
        break;
      }
      case 'nade': {
        const mesh = new THREE.Mesh(this.nadeGeo, this.nadeMat);
        this.scene.add(mesh);
        this.nades.push({ id: e.id, kind: e.kind, x: e.o[0], y: e.o[1], z: e.o[2], vx: e.v[0], vy: e.v[1], vz: e.v[2], rest: false, mesh, left: e.fuse });
        break;
      }
      case 'boom': {
        const i = this.nades.findIndex((n) => n.id === e.id);
        if (i >= 0) {
          this.scene.remove(this.nades[i].mesh);
          this.nades.splice(i, 1);
        }
        const p = new THREE.Vector3(...e.p);
        if (e.kind === 'smoke') {
          // a pop and a long hiss, and the cloud
          this.fx.smoke(p, SMOKE.life);
          this.sound.tink(p);
          this.sound.spray(p, 3.5);
          break;
        }
        const inside = this.zone(p.x, p.y, p.z) !== 'street';
        this.fx.burst(p, e.kind, inside);
        this.sound.boom(p, e.kind === 'flash');
        this.muzzleLight(p, 12);
        const d = this.cam.position.distanceTo(p);
        const sees = (x: number, y: number, z: number) => this.L.world.sees({ x: p.x, y: p.y + 0.15, z: p.z }, { x, y, z });
        this.phys.blast(p, e.kind === 'frag' ? 120 : 18, e.kind === 'frag' ? 9 : 4, sees);
        if (this.me.alive) this.me.shake(THREE.MathUtils.clamp((e.kind === 'frag' ? 1.2 : 0.5) * (1 - d / 26), 0, 1));
        if (this.me.alive) {
          const sees = this.L.world.sees(this.cam.position, p.clone().setY(p.y + 0.2));
          if (e.kind === 'flash' && d < 22 && sees) {
            const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion);
            const facing = f.dot(p.clone().sub(this.cam.position).normalize());
            this.whiteout = Math.max(this.whiteout, THREE.MathUtils.clamp((1 - d / 22) * (0.5 + facing * 0.9) * 2.4, 0.15, 2.4));
            this.sound.deafen(1.6 + this.whiteout);
          } else if (d < 9) this.sound.deafen(0.9);
        }
        break;
      }
      case 'clk':
        this.clock = e.clock;
        for (const [slot, ms] of e.pings) {
          const a = this.actors.get(slot);
          if (a) a.info.ping = ms;
        }
        break;
      case 'lamps':
        for (const k of e.out) this.lampOut(k, false);
        break;
      case 'phase':
        this.phase = e.phase;
        this.clock = e.clock;
        this.score = [e.score[0], e.score[1]];
        this.round = e.round;
        if (e.hold !== undefined) this.holdZone = e.hold;
        if (e.atk !== undefined) this.siegeAtk = e.atk;
        if (e.obj) {
          this.obj = e.obj;
          this.objName = e.objName ?? '';
        }
        // the attackers wait where they were put: a few steps either way, no further, until the clock goes
        if (e.phase === 'prep') this.stageAt.set(this.me.m.x, 0, this.me.m.z);
        // a round that ends with someone falling ends slowly
        if ((e.phase === 'between' || e.phase === 'over') && e.last && oneLife(this.cfg?.mode) && /eliminated/i.test(e.msg ?? '')) this.slowT = SLOW_T;
        if (e.phase === 'warmup') {
          this.secureProg = 0;
          this.roverGone.clear();
          this.drive = -1;
          this.walls.reset();
          this.gear.reset();
          for (const c of this.wallCharges) this.scene.remove(c.mesh);
          this.wallCharges = [];
          this.spots = [];
          this.endView();
          this.me.down = false;
          for (const a of this.actors.values()) a.info.down = false;
          this.r.shadowMap.needsUpdate = true;
          if (e.atk !== undefined) this.applyKit();
        }
        this.hud.phase(e);
        break;
      case 'bar': {
        const f = this.forts[e.i];
        if (!f) break;
        const was = f.boards;
        const gone = f.set(e.boards);
        const at = new THREE.Vector3(f.o.x, f.o.y + 1.1, f.o.z);
        if (e.boards && !was) {
          // nailed up, a board at a time
          f.nailUp((_k, c) => this.sound.hammer(c));
        }
        if (f.charge && (e.blast || !e.boards)) {
          this.scene.remove(f.charge);
          f.charge = null;
        }
        // each board that went: its two halves on the floor the far side of whoever did it, splinters in the air
        const nx = f.o.alongX ? 0 : 1, nz = f.o.alongX ? 1 : 0;
        const from = e.by !== undefined && e.by >= 0 ? this.actors.get(e.by) : undefined;
        const away = from ? Math.sign(f.o.alongX ? f.o.z - from.z : f.o.x - from.x) || 1 : 1;
        let dropped = 0;
        for (let k = 0; k < BOARDS; k++) {
          if (!(gone >> k & 1)) continue;
          const c = f.centre(k, new THREE.Vector3());
          for (let n = 0; n < (e.blast ? 5 : 3); n++) {
            const off = (Math.random() - 0.5) * f.o.w * 0.8;
            const px = c.x + (f.o.alongX ? off : 0), pz = c.z + (f.o.alongX ? 0 : off), sd = n % 2 ? 1 : -1;
            this.fx.impact(px + nx * sd * 0.04, c.y, pz + nz * sd * 0.04, nx * sd, 0.2, nz * sd, 'wood');
          }
          this.sound.impact(c, 'wood');
          if (dropped++ > 7) continue;
          for (const half of [-1, 1]) {
            const len = f.o.w * (0.3 + Math.random() * 0.22);
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.13, 0.024), this.L.plankMat);
            mesh.castShadow = true;
            this.scene.add(mesh);
            const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.o.alongX ? 0 : Math.PI / 2, (Math.random() - 0.5) * 0.5));
            const along = half * f.o.w * 0.25;
            const p = new THREE.Vector3(c.x + (f.o.alongX ? along : nx * away * 0.08), c.y, c.z + (f.o.alongX ? nz * away * 0.08 : along));
            const sp = e.blast ? 4.5 + Math.random() * 3 : 1.6 + Math.random() * 1.6;
            const v = new THREE.Vector3(nx * away * sp + (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * (e.blast ? 2.6 : 1.2), nz * away * sp + (Math.random() - 0.5) * 1.2);
            this.phys.drop(mesh, [len / 2, 0.065, 0.012], new THREE.Vector3(), p, q, v, e.blast ? 16 : 7, 0.5, 40, 'wood');
          }
        }
        if (gone && !e.blast) this.sound.tink(at);
        break;
      }
      case 'charge': {
        const f = this.forts[e.i];
        if (!f) break;
        if (e.s === this.mySlot) this.myCharges = Math.max(0, this.myCharges - 1);
        if (f.charge) this.scene.remove(f.charge);
        const m = chargeMesh(Math.min(0.62, f.o.w * 0.4), 0.8);
        m.position.set(f.o.x + (f.o.alongX ? 0 : e.side * 0.045), f.o.y + 0.7, f.o.z + (f.o.alongX ? e.side * 0.045 : 0));
        m.rotation.y = f.o.alongX ? (e.side > 0 ? 0 : Math.PI) : (e.side > 0 ? Math.PI / 2 : -Math.PI / 2);
        f.charge = m;
        this.scene.add(m);
        this.fuse(m.position.clone().setY(f.o.y + 1.1), e.fuse, () => f.charge === m);
        break;
      }
      case 'down': {
        const a = this.actors.get(e.s);
        if (!a) break;
        a.info.down = true;
        a.flags |= F.down;
        this.downUntil.set(e.s, this.time + e.secs);
        const by = this.actors.get(e.by);
        this.hud.feed(by?.info.name ?? '?', a.info.name, e.w, e.zone, by?.info.team ?? 2, a.info.team, e.by === this.mySlot || e.s === this.mySlot, true);
        a.soldier?.flinch(e.zone, this.tmp.set(e.dir[0], e.dir[1], e.dir[2]).clone());
        if (e.by === this.mySlot && e.s !== this.mySlot) {
          this.hud.hitTick(true);
          this.hud.note(`${a.info.name} is down`, 'Not dead. Someone can still get them up.');
        }
        if (e.s === this.mySlot) {
          this.me.down = true;
          this.downLeft = e.secs;
          this.liftBy = '';
          this.endView();
          this.sound.hurt();
          this.sound.deafen(0.8);
        }
        break;
      }
      case 'lift':
        if (e.s === this.mySlot) this.liftBy = e.on ? this.actors.get(e.by)?.info.name ?? 'Someone' : '';
        break;
      case 'up': {
        const a = this.actors.get(e.s);
        if (!a) break;
        a.info.down = false;
        a.info.hp = e.hp;
        a.flags &= ~F.down;
        this.downUntil.delete(e.s);
        if (e.s === this.mySlot) {
          this.me.down = false;
          this.me.hp = e.hp;
          this.hud.note('On your feet', `${this.actors.get(e.by)?.info.name ?? 'Someone'} got you up.`);
          this.liftBy = '';
          this.sound.cloth();
        }
        break;
      }
      case 'wcharge': {
        const st = siteOf(e.site);
        if (!st) break;
        if (e.s === this.mySlot) this.myCharges = Math.max(0, this.myCharges - 1);
        const m = chargeModel(st, e.side);
        this.scene.add(m);
        this.wallCharges.push({ site: st, mesh: m });
        this.fuse(m.position.clone().setY(st.y0 + 1.1), e.fuse, () => !!m.parent);
        break;
      }
      case 'wall': {
        const st = siteOf(e.site);
        if (!st) break;
        const c = siteMid(st), at = new THREE.Vector3(c.x, st.y0 + 1.1, c.z);
        if (e.kind === 'hole') {
          for (let k = this.wallCharges.length - 1; k >= 0; k--) if (sitesTouch(this.wallCharges[k].site, st)) {
            this.scene.remove(this.wallCharges[k].mesh);
            this.wallCharges.splice(k, 1);
          }
          this.walls.hole(st, e.side);
          this.r.shadowMap.needsUpdate = true;
          // plaster in the air on the side it went to
          const nx = st.ax ? 0 : e.side, nz = st.ax ? e.side : 0;
          for (let k = 0; k < 14; k++) {
            const u = st.u0 + Math.random() * (st.u1 - st.u0), y = st.y0 + Math.random() * (st.y1 - st.y0);
            this.fx.impact(st.ax ? u : st.c + nx * 0.1, y, st.ax ? st.c + nz * 0.1 : u, nx, 0.15, nz, 'plaster');
          }
          this.sound.crumble(at);
          // what was the wall, across the floor on the far side
          for (let k = 0; k < 12; k++) {
            const a = 0.1 + Math.random() * 0.26, c2 = 0.08 + Math.random() * 0.2;
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(a, 0.0125, c2), this.walls.mats.plaster);
            mesh.castShadow = true;
            this.scene.add(mesh);
            const u = st.u0 + 0.1 + Math.random() * (st.u1 - st.u0 - 0.2), y = st.y0 + 0.2 + Math.random() * (st.y1 - st.y0 - 0.3);
            const p = new THREE.Vector3(st.ax ? u : st.c + nx * 0.12, y, st.ax ? st.c + nz * 0.12 : u);
            const sp = 3 + Math.random() * 5;
            const v = new THREE.Vector3(nx * sp + (Math.random() - 0.5) * 2.5, 0.5 + Math.random() * 3, nz * sp + (Math.random() - 0.5) * 2.5);
            this.phys.drop(mesh, [a / 2, 0.00625, c2 / 2], new THREE.Vector3(), p, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3)), v, 18, 0.3, 45, 'plaster');
          }
        } else {
          if (e.by === this.mySlot) this.mySheets = Math.max(0, this.mySheets - 1);
          this.walls.reinforce(st, e.side);
          this.sound.steel(at);
          for (let k = 0; k < 3; k++) window.setTimeout(() => this.sound.drill(at), 260 + k * 330);
        }
        break;
      }
      case 'rovers': {
        this.rovers.set(e.list, this.driveId());
        // the one I am driving is gone: back to my own eyes
        if (this.drive >= 0 && this.rovers.list.get(this.driveId())?.dead) {
          this.drive = -1;
          this.rovers.hide(-1);
          this.hud.toast('Rover lost');
          this.sound.zap(this.cam.position);
        }
        for (const id of [0, 1].map((n) => this.mySlot * 2 + n)) if (this.rovers.list.get(id)?.dead) this.roverGone.add(id % 2);
        break;
      }
      case 'cams': {
        const went = this.gear.setCams(e.list, e.alive);
        for (const i of went) {
          const c = this.gear.cams[i].pos;
          this.sound.zap(c);
          this.fx.impact(c.x, c.y, c.z, 0, -1, 0, 'glass');
        }
        if (this.camView >= 0 && this.gear.cams[this.camView]?.dead !== false) this.endView();
        break;
      }
      case 'trip': {
        const f = this.forts[e.i];
        if (!f) break;
        const was = this.gear.setTrip(e.i, e.on, f.o);
        if (e.on && e.s === this.mySlot) this.myTrips = Math.max(0, this.myTrips - 1);
        if (e.on) this.sound.wire(new THREE.Vector3(f.o.x, f.o.y + 0.3, f.o.z));
        else if (was) this.sound.wire(was);
        break;
      }
      case 'spot': {
        if (e.team !== (this.player(this.mySlot)?.team ?? 0)) break;
        for (const p of e.at) {
          const old = this.spots.find((q) => Math.hypot(q.x - p[0], q.z - p[2]) < 1.2);
          if (old) Object.assign(old, { x: p[0], y: p[1], z: p[2], until: this.time + 4 });
          else this.spots.push({ x: p[0], y: p[1], z: p[2], until: this.time + 4 });
        }
        break;
      }
      case 'secure':
        this.secureProg = e.prog;
        this.secureN = [e.n[0], e.n[1]];
        break;
      case 'uplink': {
        const was = this.uplink;
        this.uplink = { carrier: e.carrier, at: e.at, planted: e.planted, work: e.work };
        (this.upView ??= new UplinkView(this.scene)).set(e.at, e.planted);
        if (e.planted && !was.planted && e.at) {
          const at = new THREE.Vector3(e.at[0], e.at[1] + 0.2, e.at[2]);
          this.sound.pip(at, true);
          window.setTimeout(() => this.sound.pip(at, true), 160);
          this.hud.alert(this.attacking() ? 'UPLINK PLANTED. HOLD IT' : 'UPLINK PLANTED. CUT IT', 2.6);
        } else if (e.carrier === this.mySlot && was.carrier !== this.mySlot && this.phase === 'live') this.hud.alert('YOU HAVE THE UPLINK. PLANT IT IN THE ROOM', 2.6);
        else if (e.work && !was.work && e.work[0] !== this.mySlot && e.at && e.work[1] === 1 && this.attacking()) this.hud.alert('THEY ARE CUTTING THE UPLINK', 2);
        break;
      }
      case 'arm': {
        const a = this.actors.get(e.s);
        if (!a) break;
        a.info.primary = e.primary;
        if (e.s === this.mySlot) {
          if (this.me.alive && this.mySoldier) this.me.rearm(e.primary, this.mySoldier, this.sound);
          this.hud.gun(e.primary, e.step);
        } else if (a.info.alive) a.soldier?.setWeapon(e.primary);
        break;
      }
      case 'hold':
        this.score = [e.score[0], e.score[1]];
        this.hud.hold(e);
        break;
      case 'chat':
        if (e.team !== undefined && e.team !== this.actors.get(this.mySlot)?.info.team) break;
        this.hud.chat(e.from, e.text, e.team !== undefined);
        if (e.team !== undefined) this.sound.radio();
        break;
    }
  }

  /**
   * What still moves in an empty building: moths round whatever is still lit, and water coming through the ceilings of
   * the rooms the rain has got into, a drop at a time, each one landing
   */
  private stirring(dt: number) {
    if (!this.L.map.night) return;
    const c = this.cam.position, v = this.tmp, t = this.time, me = this.me;
    let n = 0;
    for (const f of this.L.flicks) {
      if (f.dead || f.l.power <= 0 || (f.l.kind !== 'area' && f.l.kind !== 'point')) continue;
      f.mesh.getWorldPosition(v);
      const d = Math.hypot(v.x - c.x, v.y - c.y, v.z - c.z);
      // too near and the lens turns each one into a ball of light
      if (d > 14 || d < 2.4) continue;
      const seed = v.x * 12.9 + v.z * 78.2;
      const many = 3 + (Math.floor(Math.abs(seed)) % 4);
      for (let k = 0; k < many; k++) {
        // round and round, never the same way twice, now and then straight into the glass
        const a = t * (2.6 + k * 0.9) + seed + k * 2.1 + Math.sin(t * 1.7 + k * 5 + seed) * 1.4;
        const r = 0.12 + 0.24 * (0.5 + 0.5 * Math.sin(t * 2.3 + k * 3.3 + seed)) + 0.06 * Math.sin(t * 11 + k);
        this.fx.mote(v.x + Math.cos(a) * r, v.y - 0.14 + Math.sin(t * 3.1 + k * 1.9) * 0.13, v.z + Math.sin(a) * r, 0.013, 0.6, 0.56, 0.46, 0.9);
      }
      if (++n >= 8) break;
    }
    // and into the beam of your own torch: two or three always find it
    if (me.alive && me.light) {
      for (let k = 0; k < 3; k++) {
        const ph = t * (3.1 + k * 0.8) + k * 2.4 + Math.sin(t * 1.3 + k * 4) * 1.6;
        const out = 1.9 + k * 0.8 + Math.sin(t * 0.7 + k) * 0.35, r = 0.07 + 0.05 * out + 0.04 * Math.sin(t * 9 + k);
        v.copy(me.lightPos).addScaledVector(me.barrel, out);
        this.fx.mote(v.x + Math.cos(ph) * r, v.y + Math.sin(ph * 1.3) * r, v.z + Math.sin(ph) * r, 0.007, 0.5, 0.47, 0.4, 0.9);
      }
    }
    // drips: everywhere a little, in the rooms the rain has got into a lot
    this.dripAcc += dt * 9;
    while (this.dripAcc > 1) {
      this.dripAcc -= 1;
      const a = Math.random() * 6.28, r = 0.8 + Math.random() * 8;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      const room = this.zone(x, c.y, z);
      if (room === 'street') continue;
      const wet = this.soaked.has(room) || /flood|tunnel|branch|boiler|cold|scrub|kitchen|plant|cor|atrium|sales|stock|loft/.test(room);
      if (!wet && Math.random() > 0.25) continue;
      const floor = this.L.world.floorAt(x, c.y + 0.3, z, 0.05);
      const up = this.L.world.ray(x, floor + 1.2, z, 0, 1, 0, 6);
      if (!up || floor < c.y - 3 || this.drips.length > 60) continue;
      this.drips.push({ x, y: floor + 1.2 + up.t - 0.02, z, vy: 0, floor });
    }
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      d.vy -= 9.8 * dt;
      d.y += d.vy * dt;
      if (d.y <= d.floor) {
        this.fx.spatter(d.x, d.floor, d.z, 1);
        if (Math.hypot(d.x - c.x, d.z - c.z) < 5 && Math.random() < 0.5) this.sound.drip(v.set(d.x, d.floor, d.z));
        this.drips.splice(i, 1);
      } else {
        this.fx.mote(d.x, d.y, d.z, 0.012, 0.62, 0.66, 0.7, 0.8);
        this.fx.mote(d.x, d.y - d.vy * 0.012, d.z, 0.009, 0.62, 0.66, 0.7, 0.5);
      }
    }
    this.pipes(dt);
    // breath shows in the cold rooms, in the cellars and out in the rain: everyone's, yours from just under the lens
    this.breathT -= dt;
    if (this.breathT <= 0) {
      this.breathT = 2.6 + Math.random() * 0.8;
      for (const [s, a] of this.actors) {
        if (!a.info.alive) continue;
        const mine = s === this.mySlot;
        const x = mine ? c.x : a.x, y = mine ? c.y - 0.02 : a.y + ((a.flags & F.crouch) ? 1.05 : 1.6), z = mine ? c.z : a.z;
        if (Math.hypot(x - c.x, z - c.z) > 16) continue;
        const room = this.zone(x, y, z);
        if (!(room === 'street' || y < -1 || /cold|morgue|plant|flood|tunnel|branch|boiler|stock/.test(room))) continue;
        const yaw = mine ? me.yaw : a.yaw;
        this.fx.breath(x, y, z, -Math.sin(yaw), -Math.cos(yaw), mine ? 0.7 : 1);
      }
    }
  }

  /**
   * The sprinkler main under the corridor ceilings has been holding pressure for years. Every couple of minutes a
   * coupling somewhere along it lets go: a bang, and water comes down hard for a quarter of a minute, then less, then drips.
   * It happens down the corridor from whoever is watching, never on top of them, and the bots go to see what the noise was
   */
  private pipe = { at: 55 + Math.random() * 50, t: 0, x: 0, y: 0, z: 0, floor: 0 };
  private pipes(dt: number) {
    const P = this.pipe, c = this.cam.position;
    const shop = !!this.L.map.rooms?.some((r) => r.name === 'backcor');
    if (!shop && !this.L.map.rooms?.some((r) => r.name === 'scor')) return;
    if (P.t <= 0) {
      if (!this.inMatch || this.time < P.at) return;
      P.at = this.time + 80 + Math.random() * 90;
      const fy = c.y > 2.6 && !shop ? 3.6 : 0;
      if (c.y < -1.5 || (shop && c.y > 2.6)) return;
      // the hospital has a main down each corridor on both floors; the shop has one, under the back corridor's ceiling
      const z = shop ? -30.5 : Math.abs(c.z + 6.5) < Math.abs(c.z + 25.5) ? -6.5 : -25.5;
      const heads: number[] = [];
      for (let x = shop ? 0 : 0.5; x + 3 < (shop ? 30.1 : 51.7); x += 3) for (const h of [0.75, 2.25]) if (Math.abs(x + h - c.x) > 5 && Math.abs(x + h - c.x) < 15) heads.push(x + h);
      if (!heads.length) return;
      const x = heads[Math.floor(Math.random() * heads.length)];
      const up = this.L.world.ray(x, fy + 1.4, z, 0, 1, 0, 4);
      if (!up) return;
      Object.assign(P, { t: 34, x, y: fy + 1.4 + up.t - 0.46, z, floor: this.L.world.floorAt(x, fy + 1, z, 0.05) });
      this.sound.spray(this.tmp.set(P.x, P.y, P.z), 15);
      this.match?.noise({ x: P.x, y: fy, z: P.z }, 32);
      this.rats?.startle();
      return;
    }
    P.t -= dt;
    // full bore for fourteen seconds, then the pressure goes
    const k = P.t > 20 ? 1 : P.t > 14 ? (P.t - 14) / 6 * 0.85 + 0.15 : 0.12 * (P.t / 14);
    this.fx.jet(P.x, P.y, P.z, k, dt);
    const hits = Math.ceil(dt * 60 * k);
    for (let i = 0; i < hits; i++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * (0.4 + 2.2 * k);
      this.fx.spatter(P.x + Math.cos(a) * r, P.floor, P.z + Math.sin(a) * r, 1);
    }
    // stand under it and the lens is running with water
    if (Math.hypot(P.x - c.x, P.z - c.z) < 2.4 && Math.abs(c.y - P.floor) < 2.5) this.wet = Math.max(this.wet, 0.9 * k);
  }

  /** every head the camera can see, followed the way redaction software follows one: a beat behind, and generous */
  private tracks = new Map<number, { x: number; y: number; r: number; w: number }>();
  private redact(dt: number) {
    const cam = this.cam, post = this.post, v = this.tmp;
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const found: [number, number][] = [];
    for (const [s, a] of this.actors) {
      const sol = a.soldier;
      let tr = this.tracks.get(s);
      let seen = false, x = 0, y = 0, r = 0, dist = 0;
      if (sol && sol.root.visible && !(s === this.mySlot && this.me.alive) && a.y > -20 && (a.info.alive || sol.dead >= 0)) {
        const h = sol.head;
        dist = cam.position.distanceTo(h);
        v.copy(sol.faceAt(this.tmpV)).project(cam);
        if (v.z < 1 && dist > 0.25 && dist < 60 && Math.abs(v.x) < 1.25 && Math.abs(v.y) < 1.25) {
          x = v.x * 0.5 + 0.5;
          y = v.y * 0.5 + 0.5;
          r = 0.15 / (2 * dist * tan);
          seen = this.L.world.sees(cam.position, { x: h.x, y: h.y + 0.05, z: h.z });
        }
      }
      if (!tr) {
        if (!seen) continue;
        this.tracks.set(s, (tr = { x, y, r, w: 0 }));
      }
      if (seen) {
        const k = Math.min(1, dt * 26);
        tr.x += (x - tr.x) * k;
        tr.y += (y - tr.y) * k;
        tr.r += (r - tr.r) * Math.min(1, dt * 14);
      }
      tr.w = Math.max(0, Math.min(1, tr.w + (seen ? dt * 7 : -dt * 4)));
      if (tr.w <= 0) this.tracks.delete(s);
      else found.push([dist || 99, s]);
    }
    found.sort((p, q) => p[0] - q[0]);
    let n = 0;
    for (const [, s] of found) {
      if (n >= post.faces.length) break;
      const tr = this.tracks.get(s)!;
      post.faces[n++].set(tr.x, tr.y, Math.max(0.008, tr.r), tr.w);
    }
    post.mFinal.uniforms.faceN.value = n;
  }

  /** lightning, thunder, and the noises an empty building makes */
  private night(dt: number, outside: boolean) {
    this.sound.dread(this.cam.position, this.cam.position.y < -1, dt, this.inMatch);
    this.thunderT -= dt;
    if (this.thunderT <= 0 && (this.L.map.weather?.rain ?? 1) > 0) {
      // now and then, one sheet of it a long way off: not a strobe
      this.thunderT = 70 + Math.random() * 110;
      const near = Math.random() * 0.6;
      this.sound.thunder(0.4 + (1 - near) * 3.2, near);
    }
    let f = 0;
    for (let i = 0; i < this.flashes.length; i += 3) {
      const t0 = this.flashes[i], len = this.flashes[i + 1], k = this.flashes[i + 2];
      if (this.time >= t0 && this.time < t0 + len) f = Math.max(f, k * (1 - (this.time - t0) / len));
    }
    if (this.flashes.length && this.time > this.flashes[this.flashes.length - 3] + 1) this.flashes.length = 0;
    LF.skyFlash.value = f;
    // indoors too: the rooms jump out of the dark for a blink, and the windows throw beams across the floor
    const sf = Math.min(1.2, f / 8);
    LF.flash.value.set(0.55, 0.62, 0.9).multiplyScalar(sf * 0.03);
    if (this.shafts) this.shafts.bolt = sf;
    if (f > 0 && outside) this.whiteout = Math.max(this.whiteout, f * 0.006);
    this.creakT -= dt;
    if (this.creakT <= 0 && this.inMatch) {
      this.creakT = 14 + Math.random() * 26;
      // somewhere off in the dark, not where anyone is
      const c = this.cam.position;
      const a = Math.random() * 6.283, d = 14 + Math.random() * 18;
      const p = new THREE.Vector3(c.x + Math.cos(a) * d, c.y + (Math.random() - 0.4) * 3, c.z + Math.sin(a) * d);
      const r = Math.random();
      // in the shop: a trolley moves, something comes off a shelf
      if (MAP_ID === 'store' && r > 0.62) {
        p.y = 0.4;
        if (r > 0.82) this.sound.trolley(p);
        else this.sound.tin(p);
      } else if (r < 0.15) this.sound.groan(p);
      else if (r < 0.5) this.sound.creak(p);
      else if (r < 0.8) this.sound.impact(p, Math.random() < 0.5 ? 'metal' : 'wood');
      else this.sound.door(p, Math.random() < 0.5);
    }
  }

  private landShots(e: Extract<Ev, { t: 'shot' }>, sounds: boolean) {
    this.lampShots(e);
    const spec = WEAPONS[WEAPON_LIST[e.w]];
    const shove = spec.shove;
    for (let i = 0; i < e.surf.length; i++) {
      const o = i * 6;
      const s = e.surf[i];
      if (!s) continue;
      const x = e.e[o], y = e.e[o + 1], z = e.e[o + 2], nx = e.e[o + 3], ny = e.e[o + 4], nz = e.e[o + 5];
      // ~ is a skip: sparks, a whine, and the next point is where it went
      const skip = s[0] === '~';
      const surf = skip ? s.slice(1) : s;
      if (skip) {
        this.fx.skip(x, y, z, nx, ny, nz);
        this.fx.tracerLine(this.tmp.set(x, y, z), e.e[o + 6], e.e[o + 7], e.e[o + 8]);
        this.sound.ricochet(this.tmp.set(x, y, z));
      }
      // the far side of a wall: the normal runs with the round
      const out = i > 0 && e.surf[i - 1] === s && Math.abs(e.e[o - 6] - x) + Math.abs(e.e[o - 4] - z) < 1.8 && nx * e.e[o - 3] + ny * e.e[o - 2] + nz * e.e[o - 1] < -0.1;
      if (this.sun && surf === 'soil' && y < 0.06) {
        // the bed is under water: what shows is the surface
        this.fx.impact(x, 0.04, z, 0, 1, 0, 'water');
        this.sound.impact(this.tmp.set(x, 0, z), 'water');
        continue;
      }
      this.fx.impact(x, y, z, nx, ny, nz, surf, out);
      // a round into stocked shelving: something on it bursts, and something else goes on the floor
      if (MAP_ID === 'store' && surf !== 'flesh' && y > 0.15 && y < 2.1 && x > 15 && x < 45 && z < -10.8 && z > -25.8 && Math.abs(x - (16 + 4 * Math.round((x - 16) / 4))) < 0.75) {
        this.fx.spatter(x, y - 0.03, z, 1.5);
        this.knockOff(x, y, z, nx, nz);
        if (Math.random() < 0.4) this.sound.tin(this.tmp.set(x, 0.3, z));
        else if (Math.random() < 0.3) this.sound.impact(this.tmp.set(x, y, z), 'glass');
      }
      if (surf === 'flesh') this.fx.blood(x, y, z, -nx, -ny, -nz);
      if (i === e.surf.length - 1 || sounds) this.sound.impact(this.tmp.set(x, y, z), surf);
      if (surf === 'wood') this.doorHit(x, y, z, nx, nz, shove);
    }
    // whatever isn't bolted down and lies along the line gets the round's push
    const O = e.o;
    for (let i = 0; i < e.surf.length; i++) {
      const o = i * 6;
      const dx = e.e[o] - O[0], dy = e.e[o + 1] - O[1], dz = e.e[o + 2] - O[2], d = Math.hypot(dx, dy, dz) || 1;
      if (d > 120) continue;
      const hit = this.phys.shot(O[0], O[1], O[2], dx / d, dy / d, dz / d, d, shove * 2.8);
      if (hit) {
        this.fx.impact(hit.x, hit.y, hit.z, -dx / d, -dy / d, -dz / d, hit.surf === 'flesh' ? 'flesh' : hit.surf);
        this.sound.impact(this.tmp.set(hit.x, hit.y, hit.z), hit.surf === 'metal' ? 'metal' : hit.surf === 'flesh' ? 'flesh' : 'wood');
        if (hit.surf === 'flesh') this.fx.blood(hit.x, hit.y, hit.z, dx / d, dy / d, dz / d);
      }
    }
  }

  /** a hole in a door stays in the door */
  private doorHit(x: number, y: number, z: number, nx: number, nz: number, shove: number) {
    for (const d of this.L.doors) {
      const b = d.box;
      if (x < b.min[0] - 0.1 || x > b.max[0] + 0.1 || z < b.min[2] - 0.1 || z > b.max[2] + 0.1 || y < b.min[1] || y > b.max[1]) continue;
      if (Math.abs(slabGap(b, x, z).d) > 0.05) continue;
      d.shot(-nx, -nz, shove * 0.09);
      this.holeIn(d, x, y, z, nx, nz);
      return;
    }
  }

  private holeIn(d: Door, x: number, y: number, z: number, nx: number, nz: number) {
    const m = this.fx.holeMesh('wood');
    m.position.set(x + nx * 0.008, y, z + nz * 0.008);
    m.lookAt(x + nx, y, z + nz);
    d.pivot.attach(m);
    this.doorHoles.push(m);
    if (this.doorHoles.length > 40) this.doorHoles.shift()!.removeFromParent();
  }

  /** dir: for a shot, the way the barrel points. The flash is a ball of burning gas out in front of the muzzle, not a
   *  lamp at the crown: lit from where it really is, it throws its light on the room ahead and does not bleach the
   *  gun, the hands and the chest of whoever fired it */
  muzzleLight(p: THREE.Vector3, k = 3, dir?: THREE.Vector3) {
    this.flashPoint.position.copy(p);
    if (dir) {
      const hit = this.L.world.ray(p.x, p.y, p.z, dir.x, dir.y, dir.z, 1.3);
      this.flashPoint.position.addScaledVector(dir, hit ? Math.max(0.05, hit.t - 0.2) : 1.1);
    }
    this.flashK = k;
  }

  // ------------------------------------------------------------------ net state
  /** seconds on this browser's own clock since the match began: what every position sample is stamped with */
  private stamp() {
    return (performance.now() - this.net0) / 1000;
  }

  private remoteState(s: Float32Array, only: number) {
    const now = this.stamp();
    for (let o = 0; o + STRIDE <= s.length; o += STRIDE) {
      const slot = only >= 0 ? only : s[o];
      if (slot === this.mySlot) continue;
      const a = this.actors.get(slot);
      if (!a) continue;
      const t = s[o + 9], x = s[o + 1], y = s[o + 2], z = s[o + 3];
      if (!(x === x && y === y && z === z && t === t)) continue;
      // from someone whose own machine has them off their feet (dead, or not yet told where they have been put): where
      // that machine thinks they are is nowhere anybody is
      if (only >= 0 && !(s[o + 7] & F.alive)) continue;
      // just put down somewhere new: until their own machine has heard, it still says where they fell
      if (a.spawnAt) {
        if (Math.hypot(x - a.spawnAt[0], z - a.spawnAt[2]) > 3 && performance.now() / 1000 - a.spawnT < 1.5) continue;
        a.spawnAt = null;
      }
      const d = now - t;
      const last = a.buf.length ? a.buf[a.buf.length - 1] : null;
      if (!(a.off === a.off) || Math.abs(d - a.off) > 1.5) {
        // the first word from them, or a clock that started again (a rematch)
        a.off = d;
        a.jit = 0;
        a.buf.length = 0;
      } else {
        // the same sample twice (the host passes on what it has, 30 times a second, whether or not a new one has come), or
        // one that was overtaken on the way
        if (last && t <= last.t) continue;
        a.jit += (Math.abs(d - a.off) - a.jit) * 0.06;
        a.off += (d - a.off) * (d < a.off ? 0.25 : 0.012);
        if (last && t - last.t < 0.25) a.gap += (t - last.t - a.gap) * 0.08;
      }
      // moved further than legs could: put there, not slid there
      if (last && Math.hypot(x - last.x, z - last.z) > 6) a.buf.length = 0;
      a.buf.push({ t, x, y, z, yaw: s[o + 4], pitch: s[o + 5], lean: s[o + 6], flags: s[o + 7], w: s[o + 8] });
      if (a.buf.length > 24) a.buf.shift();
      if (only >= 0 && this.match) {
        const b = this.match.bodies[slot];
        // on my clock, so that the others can be told when this was
        if (b) Object.assign(b, { x, y, z, yaw: s[o + 4], pitch: s[o + 5], lean: s[o + 6], crouch: (s[o + 7] & F.crouch) !== 0, flags: s[o + 7], w: s[o + 8], t: t + a.off });
      }
    }
  }

  private sendState() {
    const me = this.me, now = this.stamp();
    if (this.role === 'guest') {
      const b = new Float32Array(STRIDE);
      const lean = me.leanK;
      b.set([this.mySlot, me.m.x, me.m.y, me.m.z, me.yaw, me.pitch, lean, me.alive ? me.flags() : 0, WEAPON_LIST.indexOf(me.weapon), now]);
      this.guest?.state(b);
    } else if (this.role === 'host' && this.match) {
      const ps = this.match.players;
      const b = new Float32Array(ps.length * STRIDE);
      ps.forEach((p, i) => {
        const s = this.match!.bodies[p.slot];
        // a bot and I are where we are now; one of the others was there when they said so
        const t = p.bot || p.slot === this.mySlot ? now : s.t ?? now;
        b.set([p.slot, s.x, s.y, s.z, s.yaw, s.pitch, s.lean, s.flags, s.w, t], i * STRIDE);
      });
      this.host?.states(b);
    }
  }

  private* bodies(): Iterable<[number, Body]> {
    for (const [s, a] of this.actors) {
      if (!a.info.alive || s === this.mySlot) continue;
      yield [s, { x: a.x, y: a.y, z: a.z, yaw: a.yaw, lean: a.lean, crouch: (a.flags & F.crouch) !== 0, down: !!a.info.down }];
    }
  }

  private ctx: PlayerCtx = {
    world: null as never, sound: this.sound, fx: null as never, doors: [], phys: null as never, scene: this.scene,
    bodies: () => this.bodies(),
    surfaceAt: (x, y, z) => this.surfaceAt(x, y, z),
    send: {
      shot: (w, o, e, surf) => this.req({ t: 'shot', w, o, e, surf }),
      hit: (to, dmg, zone, w, dir, dist) => this.req({ t: 'hit', to, dmg, zone, w, dir, dist }),
      door: (i, from) => this.req({ t: 'door', i, from }),
      kick: (i, from) => this.req({ t: 'kick', i, from }),
      heal: () => this.req({ t: 'heal' }),
      pane: (i, at) => this.req({ t: 'pane', i, at }),
      nade: (kind, o, v, fuse) => this.req({ t: 'nade', kind, o, v, fuse }),
      bar: (i) => this.req({ t: 'bar', i }),
      barhit: (ids, k) => this.req({ t: 'barhit', ids, k }),
      barkick: (i) => this.req({ t: 'barkick', i }),
      charge: (i, side) => this.req({ t: 'charge', i, side }),
      wcharge: (site, side) => this.req({ t: 'wcharge', site, side }),
      reinf: (site, side) => this.req({ t: 'reinf', site, side }),
      revive: (to) => this.req({ t: 'revive', to }),
      plant: () => this.req({ t: 'plant' }),
      cut: () => this.req({ t: 'cut' }),
      upwork: (on) => this.req({ t: 'upwork', on }),
      lift: (to, on) => this.req({ t: 'lift', to, on }),
      trip: (i) => this.req({ t: 'trip', i }),
    },
    forts: [],
    siege: () => {
      const on = this.cfg?.mode === 'siege', attacker = this.attacking();
      return { on, attacker, act: this.phase === 'live' || (this.phase === 'prep' && !attacker), charges: this.myCharges, sheets: this.mySheets, trips: this.myTrips, kit: this.myKit(), tripAt: (i: number) => this.gear.trips.has(i), up: this.upState() };
    },
    wallAt: (ex, ey, ez, dx, dy, dz, fy) => {
      const taken = this.walls.holes.map((h) => h.s);
      const st = siteAt(this.L.world, ex, ey, ez, dx, dy, dz, fy, taken);
      if (!st) return null;
      const m = siteMid(st);
      return { site: siteArr(st), side: (st.ax ? Math.sign(ez - m.z) : Math.sign(ex - m.x)) || 1, sheeted: this.walls.sheeted(st), charged: this.wallCharges.some((q) => sitesTouch(q.site, st)) };
    },
    fallen: () => {
      const out: { slot: number; x: number; y: number; z: number; name: string }[] = [];
      const myTeam = this.player(this.mySlot)?.team ?? 0;
      for (const a of this.actors.values()) if (a.info.alive && a.info.down && a.info.team === myTeam && a.info.slot !== this.mySlot) out.push({ slot: a.info.slot, x: a.x, y: a.y, z: a.z, name: a.info.name });
      return out;
    },
    gearShot: (o, e) => {
      if (this.cfg?.mode !== 'siege') return;
      const hit = { cams: [] as number[], trips: [] as number[] };
      this.gear.shot(o, e, hit);
      for (const i of hit.cams) this.req({ t: 'camhit', i });
      for (const i of hit.trips) this.req({ t: 'triphit', i });
      if (!this.attacking()) {
        const rv: number[] = [];
        this.rovers.shot(o, e, rv);
        for (const id of rv) this.req({ t: 'roverhit', id });
      }
    },
    muzzleLight: (p, dir) => this.muzzleLight(p, 3, dir),
    prompt: (s, k) => this.hud.prompt(s, k),
    hitMark: () => {},
  };

  // ------------------------------------------------------------------ the frame
  /** bench tools stop the loop and call tick themselves */
  halt = false;
  /** seconds of slow picture left */
  slowT = 0;
  private stageAt = new THREE.Vector3();
  // ---- the attack-and-defend game, as this screen knows it
  walls!: Walls;
  gear!: Gear;
  private wallCharges: { site: Site; mesh: THREE.Object3D }[] = [];
  /** looking through a camera (which), or the scope (through which doorway); and where the look is turned to */
  camView = -1;
  scopeView = -1;
  private viewYaw = 0;
  private viewPitch = 0;
  private scopeBase = { x: 0, y: 0, z: 0, yaw: 0 };
  private spotT = 0;
  private wasViewing = false;
  /** the other side, as a scope saw them: where, and until when it is worth showing */
  spots: { x: number; y: number; z: number; until: number }[] = [];
  /** what I carry attacking, and defending */
  kits: [KitId, KitId] = [...DEFAULT_KITS];
  private mySheets = 0;
  private myTrips = 0;
  /** seconds left on the floor, who is getting me up, and when each of the fallen runs out */
  downLeft = 0;
  liftBy = '';
  readonly downUntil = new Map<number, number>();
  /** each side as a row of marks: 2 standing, 1 on the floor, 0 gone. Mine first */
  pips(): [number[], number[]] {
    const my = this.player(this.mySlot)?.team ?? 0;
    const out: [number[], number[]] = [[], []];
    for (const a of [...this.actors.values()].sort((p, q) => p.info.slot - q.info.slot)) {
      if (a.info.team > 1) continue;
      out[a.info.team === my ? 0 : 1].push(!a.info.alive ? 0 : a.info.down ? 1 : 2);
    }
    return out;
  }
  /** what I carry this round, for the corner of the screen */
  kitLine(): string {
    if (this.cfg?.mode !== 'siege') return '';
    const k = this.myKit(), atk = this.attacking();
    const parts = [KITS[k].name.toUpperCase()];
    if (atk) parts.push(`charges ${this.myCharges}`);
    else parts.push(`steel ${this.mySheets}`);
    if (k === 'trapper' && !atk) parts.push(`wires ${this.myTrips}`);
    if (k === 'scout' && atk) parts.push('scope X');
    if (k === 'smoke' && atk) parts.push(`smoke ${this.me.nades.smoke} V`);
    if (atk) parts.push(`rovers ${ROVER.n - this.roverGone.size} B`);
    if (!atk) parts.push('cameras B');
    if (atk && this.uplink.carrier === this.mySlot) parts.push('UPLINK');
    return parts.join('   ');
  }
  /** teammates on the floor, where they are on the screen and how long they have */
  fallenMarks(): { x: number; y: number; name: string; secs: number; dist: number }[] {
    const out: { x: number; y: number; name: string; secs: number; dist: number }[] = [];
    const my = this.player(this.mySlot)?.team ?? 0;
    for (const a of this.actors.values()) {
      if (!a.info.alive || !a.info.down || a.info.team !== my || a.info.slot === this.mySlot) continue;
      const d = Math.hypot(a.x - this.cam.position.x, a.z - this.cam.position.z);
      const p = this.project(a.x, a.y + 0.6, a.z);
      if (p) out.push({ x: p.x, y: p.y, name: a.info.name, secs: Math.max(0, (this.downUntil.get(a.info.slot) ?? this.time) - this.time), dist: d });
    }
    return out;
  }
  /** what my kit puts in my hands for this round: charges, steel, wire, and the grenades it says it brings */
  private applyKit() {
    if (this.cfg?.mode !== 'siege') return;
    const kit = this.myKit();
    this.myCharges = kitCharges(kit);
    this.mySheets = kitSheets(kit);
    this.myTrips = kit === 'trapper' ? SIEGE.trips : 0;
    this.me.nades = { frag: kit === 'point' ? 2 : 1, flash: kit === 'scout' ? 3 : kit === 'smoke' ? 0 : 1, smoke: kit === 'smoke' && this.attacking() ? 3 : 0 };
  }

  /** before a round starts: another kit for the side I am on in it (the first, second or third of that side's three) */
  pickKit(n: number) {
    if (this.cfg?.mode !== 'siege' || this.phase !== 'warmup') return false;
    const atk = this.attacking(), k = (atk ? ATK_KITS : DEF_KITS)[n];
    if (!k || k === this.myKit()) return false;
    this.kits = atk ? [k, this.kits[1]] : [this.kits[0], k];
    this.req({ t: 'kits', kits: this.kits });
    this.applyKit();
    this.sound.cloth();
    return true;
  }

  myKit(): KitId {
    return this.kits[this.attacking() ? 0 : 1];
  }
  /** what a view through a lens says in its corner */
  viewLabel(): string {
    if (this.camView >= 0) return `CAM ${this.camView + 1} / ${this.gear.cams.length}   click: next   B: back`;
    if (this.scopeView >= 0) return 'SCOPE   X: back';
    if (this.drive >= 0) return `ROVER ${this.drive + 1}   WASD: drive   mouse: look   B: back`;
    return '';
  }
  /** a charge counting itself down: slow, then quick, then the long one */
  private fuse(at: THREE.Vector3, secs: number, live: () => boolean) {
    let t = 0, gap = 0.5;
    while (t < secs - 0.05) {
      const hi = secs - t < 0.75;
      window.setTimeout(() => { if (live()) this.sound.pip(at, hi); }, t * 1000);
      t += gap;
      gap = Math.max(0.085, gap * 0.76);
    }
  }
  private endView() {
    this.camView = -1;
    this.scopeView = -1;
    if (this.drive >= 0) {
      this.drive = -1;
      this.rovers.hide(-1);
    }
  }
  /** B, X and the mouse while a lens is up; opening one */
  private lenses(me: LocalPlayer) {
    const i = this.input;
    const live = this.cfg?.mode === 'siege' && me.alive && !me.down && (this.phase === 'live' || this.phase === 'prep');
    if (!live) {
      this.endView();
      return;
    }
    if (this.drive >= 0) return this.roverDrive(this.frameDt);
    const viewing = this.camView >= 0 || this.scopeView >= 0;
    if (viewing) {
      this.viewYaw = THREE.MathUtils.clamp(this.viewYaw - i.dx * 0.0016, -1.15, 1.15);
      this.viewPitch = THREE.MathUtils.clamp(this.viewPitch - i.dy * 0.0016, -0.6, 0.6);
      i.dx = i.dy = 0;
      if (i.take('KeyB') || i.take('KeyX') || i.take('Escape') || i.keys.has('KeyW') || i.keys.has('KeyS') || i.keys.has('KeyA') || i.keys.has('KeyD')) return this.endView();
      if (this.camView >= 0 && i.firePressed) {
        const n = this.gear.cams.length;
        for (let k = 1; k <= n; k++) if (!this.gear.cams[(this.camView + k) % n].dead) {
          this.camView = (this.camView + k) % n;
          this.viewYaw = this.viewPitch = 0;
          this.sound.beep(false);
          break;
        }
      }
      if (this.camView >= 0 && this.gear.cams[this.camView]?.dead !== false) this.endView();
      if (this.scopeView >= 0 && !this.forts[this.scopeView]?.boards) this.endView();
      // what the scope sees, the side is told
      this.spotT -= 0.016;
      if (this.scopeView >= 0 && this.spotT <= 0) {
        this.spotT = 0.4;
        const eye = this.cam.position, fw = this.tmp.set(0, 0, -1).applyQuaternion(this.cam.quaternion).clone();
        const myTeam = this.player(this.mySlot)?.team ?? 0;
        const seen: number[] = [];
        for (const a of this.actors.values()) {
          if (!a.info.alive || a.info.team === myTeam) continue;
          const dx = a.x - eye.x, dy = a.y + 0.9 - eye.y, dz = a.z - eye.z, d = Math.hypot(dx, dy, dz) || 1;
          if (d < 25 && (dx * fw.x + dy * fw.y + dz * fw.z) / d > 0.72 && this.L.world.sees(eye, { x: a.x, y: a.y + 0.9, z: a.z })) seen.push(a.info.slot);
        }
        if (seen.length) this.req({ t: 'spot', slots: seen });
      }
      return;
    }
    if (this.attacking() && i.take('KeyB')) this.roverStart(me);
    if (i.take('KeyB') && !this.attacking()) {
      const k = this.gear.cams.findIndex((c) => !c.dead);
      if (k >= 0) {
        this.camView = k;
        this.viewYaw = this.viewPitch = 0;
        this.sound.beep(false);
      } else this.hud.toast('No cameras left');
    }
    if (this.myKit() === 'scout' && this.attacking() && this.phase === 'live' && i.take('KeyX')) {
      const m = me.m;
      let best = -1, bd = 2;
      for (const f of this.forts) {
        const d = Math.hypot(f.o.x - m.x, f.o.z - m.z);
        if (f.boards && d < bd && Math.abs(f.o.y - m.y) < 1.2) {
          bd = d;
          best = f.o.i;
        }
      }
      if (best >= 0) {
        const o = this.forts[best].o;
        const side = -(o.alongX ? Math.sign(m.z - o.z) : Math.sign(m.x - o.x)) || 1;
        this.scopeBase = { x: o.x + (o.alongX ? 0 : side * 0.32), y: o.y + 0.3, z: o.z + (o.alongX ? side * 0.32 : 0), yaw: o.alongX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2) };
        this.scopeView = best;
        this.viewYaw = 0;
        this.viewPitch = 0.25;
        this.spotT = 0;
      } else this.hud.toast('The scope goes through a barricade');
    }
  }
  /** the picture from the lens instead of from the vest */
  private lensCam() {
    if (this.drive >= 0) {
      const m = this.driveM;
      this.cam.position.set(m.x - Math.sin(this.driveYaw) * 0.12, m.y + 0.16, m.z - Math.cos(this.driveYaw) * 0.12);
      this.cam.rotation.set(this.drivePitch, this.driveYaw, 0, 'YXZ');
    } else if (this.camView >= 0) {
      const c = this.gear.cams[this.camView];
      this.cam.position.copy(c.pos);
      this.cam.rotation.set(c.pitch + this.viewPitch, c.yaw + this.viewYaw, 0, 'YXZ');
    } else {
      this.cam.position.set(this.scopeBase.x, this.scopeBase.y, this.scopeBase.z);
      this.cam.rotation.set(this.viewPitch, this.scopeBase.yaw + this.viewYaw, 0, 'YXZ');
    }
    if (this.cam.fov !== 78) {
      this.cam.fov = 78;
      this.cam.updateProjectionMatrix();
    }
    this.cam.updateMatrixWorld();
  }
  forts: Barricade[] = [];
  siegeAtk = 0;
  obj: number[] | null = null;
  objName = '';
  secureProg = 0;
  secureN: [number, number] = [0, 0];
  /** the uplink, as the host last said: who carries it, where it is, planted, and who is working on it */
  uplink: { carrier: number; at: [number, number, number] | null; planted: boolean; work: [number, number] | null } = { carrier: -1, at: null, planted: false, work: null };
  private upView: UplinkView | null = null;
  // ---- the rovers: everyone's, as the host says, and the one I am driving (which of my two; -1 none)
  readonly rovers = new Rovers(this.scene);
  drive = -1;
  private driveM: Mover = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, height: 0.2, stepEase: 0 };
  private driveYaw = 0;
  private drivePitch = 0;
  private driveSend = 0;
  /** which of my two have been shot this round */
  private roverGone = new Set<number>();
  private frameDt = 1 / 60;
  private driveId() {
    return this.drive >= 0 ? this.mySlot * 2 + this.drive : -1;
  }
  /** B as an attacker: back into a rover of mine that is still going, or a new one put down at my feet */
  private roverStart(me: LocalPlayer) {
    for (let n = 0; n < ROVER.n; n++) {
      const r = this.rovers.list.get(this.mySlot * 2 + n);
      if (r && !r.dead) {
        this.drive = n;
        Object.assign(this.driveM, { x: r.x, y: r.y, z: r.z, vx: 0, vy: 0, vz: 0 });
        this.driveYaw = r.yaw;
        this.drivePitch = 0.05;
        this.rovers.hide(this.driveId());
        this.sound.beep(false);
        return;
      }
    }
    const n = [0, 1].find((k) => !this.roverGone.has(k) && !this.rovers.list.has(this.mySlot * 2 + k));
    if (n === undefined) {
      this.hud.toast('No rovers left this round');
      return;
    }
    // put down a step in front, rolling the way I face
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
    const x = me.m.x + fx * 0.5, z = me.m.z + fz * 0.5;
    const blocked = this.L.world.blocked(x, me.m.y + 0.05, z, 0.12, 0.15);
    Object.assign(this.driveM, { x: blocked ? me.m.x : x, y: me.m.y, z: blocked ? me.m.z : z, vx: 0, vy: 0, vz: 0, grounded: false });
    this.driveYaw = me.yaw;
    this.drivePitch = 0.05;
    this.drive = n;
    this.driveSend = 0;
    this.req({ t: 'rover', n, p: [this.driveM.x, this.driveM.y, this.driveM.z], yaw: this.driveYaw });
    this.sound.cloth();
    this.sound.beep(false);
  }
  /** driving: WASD rolls it (W the way the camera faces), the mouse looks, B or Esc gets out */
  private roverDrive(dt: number) {
    const i = this.input, m = this.driveM;
    this.driveYaw -= i.dx * 0.0022;
    this.drivePitch = THREE.MathUtils.clamp(this.drivePitch - i.dy * 0.0018, -0.5, 0.75);
    i.dx = i.dy = 0;
    if (i.take('KeyB') || i.take('Escape')) {
      this.drive = -1;
      this.rovers.hide(-1);
      return;
    }
    const f = (i.keys.has('KeyW') ? 1 : 0) - (i.keys.has('KeyS') ? 1 : 0), s = (i.keys.has('KeyD') ? 1 : 0) - (i.keys.has('KeyA') ? 1 : 0);
    const fx = -Math.sin(this.driveYaw), fz = -Math.cos(this.driveYaw);
    const sp = ROVER.speed * (i.keys.has('ShiftLeft') ? 1.25 : 1);
    const tx = (fx * f + -fz * s) * sp, tz = (fz * f + fx * s) * sp;
    const k = Math.min(1, dt * 8);
    m.vx += (tx - m.vx) * k;
    m.vz += (tz - m.vz) * k;
    move(this.L.world, m, dt);
    this.driveSend -= dt;
    if (this.driveSend <= 0 && (Math.hypot(m.vx, m.vz) > 0.05 || this.driveSend < -0.5)) {
      this.driveSend = 0.1;
      this.req({ t: 'rover', n: this.drive, p: [+m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2)], yaw: +this.driveYaw.toFixed(2) });
    }
    // a faint whine while it moves
    if (Math.hypot(m.vx, m.vz) > 0.4 && Math.random() < dt * 3) this.sound.squeak(this.cam.position);
  }
  /** do I carry it / am I standing where I could plant it / beside it planted, on the side that cuts it */
  upState() {
    const u = this.uplink, m = this.me.m;
    const up = this.me.alive && !this.me.down && this.phase === 'live' && this.cfg?.mode === 'siege';
    const o = this.obj;
    const inObj = !!o && m.x > o[0] && m.x < o[3] && m.z > o[2] && m.z < o[5] && m.y > o[1] - 0.6 && m.y < o[1] + 2.4;
    const mine = u.carrier === this.mySlot;
    return {
      mine,
      plant: up && mine && !u.planted && inObj,
      cut: up && u.planted && !!u.at && !this.attacking() && Math.hypot(m.x - u.at[0], m.z - u.at[2]) < UPLINK.reach && Math.abs(m.y - u.at[1]) < 1.2,
    };
  }
  /** the uplink on the screen, when it is worth a mark: dropped (to the attackers), planted (to everyone) */
  upMark(): { x: number; y: number; dist: number; label: string } | null {
    const u = this.uplink;
    if (!u.at || this.cfg?.mode !== 'siege' || this.phase !== 'live' || (!u.planted && !this.attacking())) return null;
    const p = this.project(u.at[0], u.at[1] + 0.35, u.at[2]);
    if (!p) return null;
    const c = this.cam.position;
    return { x: p.x, y: p.y, dist: Math.hypot(u.at[0] - c.x, u.at[2] - c.z), label: u.planted ? 'UPLINK' : 'UPLINK (DROPPED)' };
  }
  /** who has it, for the line under the clock */
  upCarrier() {
    return this.uplink.carrier >= 0 ? this.player(this.uplink.carrier)?.name ?? '' : '';
  }
  private myCharges = SIEGE.charges;
  /** is this player on the attacking side this round? */
  attacking() {
    return (this.player(this.mySlot)?.team ?? 0) === this.siegeAtk;
  }
  /** a point of the building on the screen (0..1), or null behind the lens */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = this.tmp.set(x, y, z).project(this.cam);
    if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return null;
    return { x: v.x * 0.5 + 0.5, y: -v.y * 0.5 + 0.5 };
  }
  /** where the objective is on the screen (0..1), whether it is in front, and how far off */
  objMark(out: { x: number; y: number; on: boolean; dist: number; inside: boolean }) {
    out.on = false;
    const o = this.obj;
    if (!o || this.cfg?.mode !== 'siege') return out;
    const c = this.cam.position;
    out.inside = c.x > o[0] && c.x < o[3] && c.z > o[2] && c.z < o[5] && c.y > o[1] - 0.5 && c.y < o[1] + 2.8;
    const v = new THREE.Vector3((o[0] + o[3]) / 2, o[1] + 1.4, (o[2] + o[5]) / 2);
    out.dist = v.distanceTo(c);
    v.project(this.cam);
    if (v.z > 1) return out;
    out.x = Math.min(0.96, Math.max(0.04, v.x * 0.5 + 0.5));
    out.y = Math.min(0.92, Math.max(0.1, -v.y * 0.5 + 0.5));
    out.on = true;
    return out;
  }
  private loop = () => {
    requestAnimationFrame(this.loop);
    if (this.halt) return;
    const n = performance.now();
    const raw = (n - this.last) / 1000;
    let dt = Math.min(0.05, raw);
    if (this.slowT > 0) {
      // the match itself keeps the wall clock; what is seen of it runs slow, and comes back up to speed at the end
      this.slowT -= raw;
      const back = Math.min(1, Math.max(0, this.slowT) / 0.5), into = Math.min(1, (SLOW_T - this.slowT) / 0.12);
      const full = dt;
      dt *= 1 - (1 - SLOW_K) * back * into;
      // (what every machine works out from the match's own clock, the star shells, is not held back with the picture)
      if (this.inMatch) this.matchT += full - dt;
    }
    this.last = n;
    this.rafAt = n;
    this.time += dt;
    this.govern(raw);
    this.tick(dt, Math.min(0.5, raw));
    (window as unknown as { __frames: number }).__frames = ((window as unknown as { __frames: number }).__frames | 0) + 1;
  };

  /** The match is everybody's, but it runs in the host's browser, and a browser stops drawing a tab nobody is looking at.
   *  When the picture has not been drawn for a quarter of a second the match is kept going from here instead, off a timer
   *  in a worker (those are not slowed down in a hidden tab): the bots, the clock, and where everyone is, to everyone. */
  private rafAt = performance.now();
  private keepAlive() {
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
      w.onmessage = () => this.unseen();
    } catch {
      // no workers here: a hidden host stalls the match, as it always did
    }
  }

  private unseen() {
    const n = performance.now();
    if (this.halt || this.role !== 'host' || !this.match || !this.inMatch || n - this.rafAt < 250) return;
    const raw = Math.min(0.5, (n - this.last) / 1000);
    this.last = n;
    this.clock -= raw;
    for (const d of this.L.doors) d.update(raw);
    this.stepMatch(raw);
    this.sendState();
  }

  /** the match moves on by what the clock on the wall says, in steps no longer than it was built for: a slow frame on the
   *  host's machine is not a slow second for everyone else */
  private stepMatch(raw: number) {
    const m = this.match;
    if (!m) return;
    for (let left = raw, n = 0; left > 1e-5 && n < 16 && this.match === m; n++) {
      const h = Math.min(left, 1 / 30);
      m.update(h);
      left -= h;
    }
  }

  private govern(raw: number) {
    this.fpsAcc += raw;
    this.fpsN++;
    if (this.fpsAcc < 1.6) return;
    const fps = this.fpsN / this.fpsAcc;
    this.fpsAcc = 0;
    this.fpsN = 0;
    this.hud.fps(fps);
    // a level chosen by hand is left alone
    if (this.autoInput || this.gfx >= 0 || !this.inMatch || document.hidden) return;
    if (this.settle > 0) {
      this.settle--;
      return;
    }
    // just stepped down: if that bought nothing (the processor is the limit, not the picture) it is given back, and the
    // picture is left alone from then on. Worse-looking and no faster is the one thing this must never settle on
    if (this.downCheck > 0) {
      this.downAcc += fps;
      if (--this.downCheck === 0 && this.downAcc / 2 < this.downFrom * 1.08) {
        this.undoDown?.();
        this.noDown = true;
      }
      return;
    }
    // just stepped up: unless it holds the frame rate it had, it goes straight back, and after two tries it stops asking
    if (this.probe > 0) {
      if (fps < 55) {
        this.probe = 0;
        this.upFail++;
        this.undo?.();
      } else this.probe--;
      return;
    }
    if (fps < 45) {
      this.loN++;
      this.hiN = 0;
    } else if (fps > 57) {
      this.hiN++;
      this.loN = 0;
    } else this.loN = this.hiN = 0;
    // most of a frame here is the processor handing the scene over, and fewer pixels don't make that any quicker: a soft
    // picture is the last thing tried, not the first. The level comes down, then the air and the occlusion go, and only then
    // does the picture shrink
    if (this.loN >= 2) {
      this.loN = 0;
      if (this.noDown) return;
      if (this.tier > 0) {
        this.setTier(this.tier - 1);
        this.undoDown = () => this.setTier(this.tier + 1);
      } else if (!this.post.lite) {
        this.post.lite = true;
        this.undoDown = () => { this.post.lite = false; };
      } else if (this.scale > 0.72) {
        const was = this.scale;
        this.scale = Math.max(0.72, this.scale - 0.14);
        this.undoDown = () => { this.scale = was; this.settle = 1; this.resize(); };
        this.settle = 1;
        this.resize();
      } else return;
      this.downFrom = fps;
      this.downCheck = 2;
      this.downAcc = 0;
    } else if (this.hiN >= 8) {
      this.hiN = 0;
      // every step back up is a trial: taken back at once if the frame rate goes with it, and not asked for a third time
      if (this.upFail >= 2) return;
      if (this.scale < 1) {
        const was = this.scale;
        this.scale = Math.min(1, this.scale + 0.14);
        this.undo = () => { this.scale = was; this.settle = 1; this.resize(); };
        this.settle = 1;
        this.resize();
      } else if (this.post.lite) {
        this.post.lite = false;
        this.undo = () => { this.post.lite = true; };
      } else if (this.tier < TIERS.length - 1) {
        this.setTier(this.tier + 1);
        this.undo = () => this.setTier(this.tier - 1);
      } else return;
      this.probe = 3;
    }
  }

  tick(dt: number, raw = dt) {
    const L = this.L;
    this.ctx.world = L.world;
    this.ctx.fx = this.fx;
    this.ctx.doors = L.doors;
    this.ctx.phys = this.phys;
    LF.time.value = this.time;
    this.clock -= raw;
    for (const d of L.doors) d.update(dt);
    this.stepMatch(raw);
    if (this.attract > 0) this.attractCam(dt);
    // ---- me
    const me = this.me;
    const mine = this.actors.get(this.mySlot);
    if (this.inMatch && mine) {
      if (me.alive) {
        const sol = this.body(mine);
        const freeze = this.phase === 'warmup' && oneLife(this.cfg?.mode) || this.phase === 'over';
        const staging = this.phase === 'prep' && this.cfg?.mode === 'siege' && this.attacking();
        // the briefing is where the kit for the round is chosen
        if (this.phase === 'warmup') for (let k = 0; k < 4; k++) if (this.input.take(`Digit${k + 1}`) && this.pickKit(k)) this.hud.kitPicked();
        // damage sticks in the attack-and-defend game: nothing to bandage with
        if (this.cfg?.mode === 'siege' && this.myKit() !== 'medic') me.wraps = 0;
        this.frameDt = dt;
        this.lenses(me);
        const viewing = this.camView >= 0 || this.scopeView >= 0 || this.drive >= 0;
        me.safe = staging;
        me.update(dt, this.input, this.ctx, this.cam, sol, freeze || viewing);
        if (staging) {
          const dx = me.m.x - this.stageAt.x, dz = me.m.z - this.stageAt.z, d = Math.hypot(dx, dz);
          if (d > STAGE_LEASH) {
            me.m.x = this.stageAt.x + (dx / d) * STAGE_LEASH;
            me.m.z = this.stageAt.z + (dz / d) * STAGE_LEASH;
            const out = (me.m.vx * dx + me.m.vz * dz) / d;
            if (out > 0) {
              me.m.vx -= (dx / d) * out;
              me.m.vz -= (dz / d) * out;
            }
            this.hud.prompt('Hold here until the clock goes');
          }
        }
        if (viewing) {
          this.lensCam();
          this.hud.prompt('');
        }
        // through a lens there is no vest in the picture, and no camera in front of its own glass
        if (viewing !== this.wasViewing) {
          this.wasViewing = viewing;
          this.mySoldier?.setDrawn(!viewing);
        }
        this.gear.cams.forEach((c, k) => (c.mesh.visible = k !== this.camView));
        if (me.down) this.downLeft = Math.max(0, this.downLeft - dt);
        if (this.spots.length) this.spots = this.spots.filter((q) => q.until > this.time);
        this.walls.update(dt);
        // getting the room ready is done at the room: nobody goes to wait where the other side comes in
        if (this.phase === 'prep' && this.cfg?.mode === 'siege' && !this.attacking() && this.obj) {
          const o = this.obj, cx = (o[0] + o[3]) / 2, cz = (o[2] + o[5]) / 2;
          const dx = me.m.x - cx, dz = me.m.z - cz, d = Math.hypot(dx, dz);
          if (d > PREP_LEASH) {
            me.m.x = cx + (dx / d) * PREP_LEASH;
            me.m.z = cz + (dz / d) * PREP_LEASH;
            const out = (me.m.vx * dx + me.m.vz * dz) / d;
            if (out > 0) {
              me.m.vx -= (dx / d) * out;
              me.m.vz -= (dz / d) * out;
            }
            this.hud.prompt('Stay by the room until they come');
          }
        }
        mine.x = me.m.x;
        mine.y = me.m.y;
        mine.z = me.m.z;
        mine.yaw = me.yaw;
        mine.pitch = me.pitch;
        mine.lean = me.leanK;
        mine.flags = me.flags();
        const v = Math.hypot(me.m.vx, me.m.vz);
        sol.setWeapon(me.weapon);
        // the camera rides on the vest, 13 cm under the eyes: the body I see goes down with it, or the shoulders loom over the lens
        this.cam.updateMatrixWorld();
        sol.view = this.cam;
        sol.update(dt, me.m.x, me.m.y - 0.13, me.m.z, me.yaw, me.pitch, me.leanK, mine.flags, v, Math.atan2(-me.m.vx, -me.m.vz));
        const b = this.match?.bodies[this.mySlot];
        if (b) Object.assign(b, { x: me.m.x, y: me.m.y, z: me.m.z, yaw: me.yaw, pitch: me.pitch, lean: me.leanK, crouch: me.crouch, flags: mine.flags, w: WEAPON_LIST.indexOf(me.weapon) });
      } else if (this.dead >= 0) this.deadCam(dt, mine);
      this.input.take('Tab');
      this.hud.scoreboard(this.input.keys.has('Tab'));
    }
    this.input.endFrame();
    // ---- everyone else
    const now = this.stamp();
    for (const [s, a] of this.actors) {
      if (s === this.mySlot && me.alive) continue;
      if (s === this.mySlot && this.dead >= 0) {
        a.soldier?.update(dt, a.x, a.y, a.z, a.yaw, a.pitch, 0, a.flags, 0, 0);
        continue;
      }
      this.moveActor(a, s, dt, now);
    }
    // people don't block each other: you walk through a friend (or a foe) in a doorway rather than stick
    let cap = 0;
    const post = this.post;
    for (const [s, a] of this.actors) {
      const body = s === this.mySlot && me.alive ? me.m : a;
      const alive = a.info.alive;
      if (alive) {
        const md = Math.hypot(body.x - a.lx, body.z - a.lz);
        a.lx = body.x;
        a.lz = body.z;
        const bleeding = s === this.mySlot ? me.bleed > 0 : a.info.hp < 55;
        if (bleeding && md < 2) {
          a.dripD += md + dt * 0.12;
          if (a.dripD > 0.85) {
            a.dripD = 0;
            this.fx.drip(body.x, body.y + 0.9, body.z, s === this.mySlot ? me.m.vx : -Math.sin(a.moveYaw) * a.speed, s === this.mySlot ? me.m.vz : -Math.cos(a.moveYaw) * a.speed);
          }
        }
      }
      if (a.y > -20) this.phys.setActor(s, body.x, body.y, body.z, 1.7, alive);
      if (cap >= post.capA.length || !a.soldier?.root.visible) continue;
      const crouch = (a.flags & F.crouch) !== 0;
      const dead = !alive && a.soldier.dead >= 0;
      if (dead) {
        const h = a.soldier.head;
        const y = L.world.floorAt(h.x, h.y + 0.3, h.z, 0.1);
        post.capA[cap].set(h.x, y + 0.14, h.z, 0.26);
        post.capB[cap++].set(h.x, y + 0.2, h.z, 0);
      } else if (alive) {
        post.capA[cap].set(body.x, body.y + 0.14, body.z, 0.19);
        post.capB[cap++].set(body.x, body.y + (crouch ? 1.1 : 1.58), body.z, 0);
      }
    }
    post.capN = cap;
    LF.capN.value = cap;
    // (nobody's face is blurred: this is not footage)
    this.phys.step(dt);
    this.lights(dt);
    this.fxNades(dt);
    this.stirring(dt);
    this.rats?.update(dt, this.cam.position);
    this.fx.update(dt, this.time, this.cam, this.zone(this.cam.position.x, this.cam.position.y, this.cam.position.z) !== 'street');
    this.netT += dt;
    if (this.netT >= CAM_STEP && this.inMatch) {
      this.netT = 0;
      this.sendState();
    }
    this.sound.listen(this.cam, this.zone(this.cam.position.x, this.cam.position.y, this.cam.position.z));
    if (this.sun) {
      const c = this.cam.position, shore = -46 + 70 * Math.exp(-(((c.x - 12) / 42) ** 2));
      this.sound.shore(Math.max(0, -c.z - shore), this.zone(c.x, c.y, c.z) !== 'street', c.y, dt);
    }
    // ---- post values
    const u = this.post.mFinal.uniforms;
    this.whiteout = Math.max(0, this.whiteout - dt * 0.75);
    this.hurt = Math.max(0, this.hurt - dt * 0.34);
    const hp = mine?.info.hp ?? 100;
    u.whiteout.value = Math.min(1.4, this.whiteout);
    u.hurt.value = Math.min(1, this.hurt * 0.7 + (me.alive ? Math.max(0, (45 - hp) / 45) * 0.5 + me.supK * 0.3 : 0.12));
    // (a clean eye, not a body camera's wide lens)
    u.fish.value = 0;
    u.cover.value = me.alive ? me.fixK : 0;
    const outside = this.zone(this.cam.position.x, this.cam.position.y, this.cam.position.z) === 'street';
    this.wet += ((outside ? 1 : 0) - this.wet) * Math.min(1, dt * (outside ? 0.5 : 0.8));
    const wx = this.L.map.weather;
    u.lensWet.value = this.wet * (wx?.wet ?? 1);
    // blood on the lens dries slowly; rain washes it faster
    this.lensBlood = Math.max(0, this.lensBlood - dt * (0.035 + this.wet * 0.08));
    u.lensBlood.value = this.lensBlood;
    (u.bloodSeed.value as THREE.Vector3).z += dt;
    LF.rain.value = (outside ? 1 : 0.6) * (wx?.rain ?? 1);
    const fog = wx?.fog ?? 1;
    this.post.density += ((outside ? 0.0065 : 0.0095) * fog - this.post.density) * Math.min(1, dt * 2);
    if (this.dead >= 0 && this.spect >= 0 && this.actors.get(this.spect)?.info.alive) {
      // someone else's camera now, and that one is working: a clean picture
      u.glitch.value = Math.max(0, u.glitch.value - dt * 1.5);
      u.caK.value = this.caBase;
    } else if (this.dead >= 0) {
      // the feed tears at every knock, stutters now and then, and breaks up for good at the end
      const d = this.dead, j = this.dc.jolt;
      u.glitch.value = Math.min(0.5, j * j * j * 0.3 + (d > 3.9 ? ((d - 3.9) / 0.55) ** 2 * 0.09 : 0) + (d > 1.2 && Math.sin(d * 7.3) * Math.sin(d * 2.9) > 0.93 ? 0.12 : 0));
      u.caK.value = this.caBase + j * 0.05 + Math.min(0.03, d * 0.007);
    } else {
      u.glitch.value = 0;
      u.caK.value = this.caBase;
    }
    if (this.L.map.night) this.night(dt, outside);
    {
      const e = new THREE.Euler().setFromQuaternion(this.cam.quaternion, 'YXZ');
      const dy = Math.atan2(Math.sin(e.y - this.lastYaw), Math.cos(e.y - this.lastYaw)), dp = e.x - this.lastPitch;
      this.lastYaw = e.y;
      this.lastPitch = e.x;
      const k = dt > 1e-4 ? 1 / dt : 0;
      this.turnRate.x += (THREE.MathUtils.clamp(dy * k, -9, 9) - this.turnRate.x) * Math.min(1, dt * 20);
      this.turnRate.y += (THREE.MathUtils.clamp(dp * k, -9, 9) - this.turnRate.y) * Math.min(1, dt * 20);
      (u.shutter.value as THREE.Vector2).set(this.turnRate.x * 0.0042, -this.turnRate.y * 0.0042);
    }
    this.rovers.update(dt);
    // the uplink's light, and its beep once it is in
    if (this.upView?.update(dt, this.uplink.planted && this.phase === 'live' ? this.timer() : -1) && this.uplink.at) {
      const at = this.uplink.at;
      this.sound.pip(new THREE.Vector3(at[0], at[1] + 0.2, at[2]), this.timer() < 10);
    }
    this.hud.update(dt);
    if (this.camHold) {
      this.cam.position.set(this.camHold[0], this.camHold[1], this.camHold[2]);
      this.cam.rotation.set(this.camHold[4], this.camHold[3], 0, 'YXZ');
      if (this.cam.fov !== 50) {
        this.cam.fov = 50;
        this.cam.updateProjectionMatrix();
      }
      this.cam.updateMatrixWorld();
    }
    if (!this.frozen) {
      const out = !this.L.map.terrain && !this.post.lite && this.zone(this.cam.position.x, this.cam.position.y, this.cam.position.z) === 'street' && this.cam.position.y < 12;
      // indoors, on a machine with frames to spare, the floor underfoot is the mirror: polished lino and tile show the room
      let floor: number | null = null;
      if (!out && this.tier >= 2 && !this.post.lite && this.inMatch && !this.L.map.terrain) {
        const cp0 = this.cam.position;
        const fy = this.L.world.floorAt(cp0.x, cp0.y, cp0.z, 0.05, 0.05, true);
        if (Number.isFinite(fy) && cp0.y - fy < 2.6) this.floorY = fy;
        floor = this.floorY;
      }
      // (perf) the scene's world matrices once a frame, here, not at every render() of it: the mirror, the
      // reflection cube, the sun's view, the depth prepasses and the view each walked all ~3,000 objects
      // again (a fifth of a slow processor's frame). Back on after the frame
      // (and what's hidden is skipped: the bodies out of sight, the pools, the props left out: perf.ts)
      updateVisibleWorld(this.scene);
      this.scene.matrixWorldAutoUpdate = false;
      if (floor !== null) {
        const h = this.hideList;
        h.length = 0;
        h.push(this.fx.group);
        if (this.mySoldier) h.push(this.mySoldier.root);
        this.planar.render(this.scene, this.cam, h, true, floor);
      } else this.planar.render(this.scene, this.cam, this.planarHide(), out);
      // what the gun and the gloves reflect: a side of it every few frames, more often on a machine with frames to spare
      if (this.inMatch && this.me.alive) {
        const h = this.hideList;
        h.length = 0;
        h.push(this.fx.group);
        if (this.mySoldier) h.push(this.mySoldier.root);
        // (Chromebook mode on Low: a side every 30 frames, the gun's reflection barely changes walking)
        this.env.update(this.scene, this.cam.position, h, this.tier >= 2 ? 4 : this.tier === 1 ? 6 : this.cbLow ? 30 : 10);
      }
      // after the mirror, which puts back whatever it hid
      const cp = this.cam.position;
      // (Chromebook mode on Low: the props' and the plants' reach cut back again: they were most of the draws)
      const rk = TIERS[this.tier].reach * (this.cbLow ? 0.45 : 1);
      for (const v of this.L.vegCells) v.mesh.visible = Math.hypot(v.x - cp.x, v.z - cp.z) < v.reach * rk;
      if (this.cbLow) this.cullProps(cp);
      // (Chromebook mode on Low: the loose props closer in still: dozens of parts each)
      this.cullLoose(cp, this.cbLow ? rk * 0.7 : rk);
      if (this.sunSettle > 0 && --this.sunSettle === 0 && this.sunBake) {
        // everything has dropped the last inch onto its shelf by now: from here it stands in the big map
        this.sunRest = this.L.loose.map((l) => ({ obj: l.obj, at: l.obj.position.clone() }));
        for (const q of this.sunRest) q.obj.traverse((o) => { o.layers.disable(MOVER); this.sunSkip!.delete(o); });
        this.sunBake();
      }
      if (this.sunRest.length && this.sunBake) {
        let woke = false;
        for (let i = this.sunRest.length - 1; i >= 0; i--) {
          const q = this.sunRest[i];
          if (q.obj.position.distanceToSquared(q.at) < 0.0009) continue;
          q.obj.traverse((o) => { o.layers.enable(MOVER); this.sunSkip!.add(o); });
          this.sunRest.splice(i, 1);
          woke = true;
        }
        if (woke) this.sunBake();
      }
      this.sunIn?.update(this.cam.position, this.time);
      if (this.sun) {
        this.sun.update(this.cam.position, this.time);
        this.L.grass?.update(this.cam);
        this.ride(this.time);
        this.lensFlare(dt);
      }
      // tests of the network run several browsers on one machine: they need the match, not the picture
      // (nothing since has moved an object: the sun draws its own view, the ride writes instance matrices, the
      // flare a uniform)
      try {
        if (!this.noDraw) this.post.render(this.scene, this.cam, dt, this.time);
      } finally {
        this.scene.matrixWorldAutoUpdate = true;
      }
    }
  }

  private hideList: THREE.Object3D[] = [];
  /** the street can't see indoors, and the wearer's own arms don't reflect */
  private planarHide() {
    const h = this.hideList;
    h.length = 0;
    h.push(this.fx.group);
    if (this.mySoldier) h.push(this.mySoldier.root);
    for (const o of this.L.indoors) h.push(o);
    return h;
  }

  /** Is any of this body where the lens could see it? Inside the wide cone of the lens, and with no wall between: five lines
   *  to it (head, chest, feet, either shoulder), every other frame, and a body last seen under half a
   *  second ago still counts, so nobody arrives in a doorway a frame late */
  private sightAt = new Map<number, number>();
  private inSight(a: Actor, s: number): boolean {
    const c = this.cam.position;
    const dx = a.x - c.x, dy = a.y + 1 - c.y, dz = a.z - c.z;
    const d = Math.hypot(dx, dy, dz);
    const last = this.sightAt.get(s) ?? -1;
    let fresh = last < 0 || d < 5;
    if (!fresh && (this.frameN + s) % 2 === 0) {
      const f = this.tmpV.set(0, 0, -1).applyQuaternion(this.cam.quaternion);
      // the lens takes in well over a right angle, and a turn of the head is quicker than the look comes round again
      if ((dx * f.x + dy * f.y + dz * f.z) / (d || 1) > -0.25 && d < 140) {
        const w = this.L.world, px = (-dz / (d || 1)) * 0.42, pz = (dx / (d || 1)) * 0.42;
        fresh = w.open(c.x, c.y, c.z, a.x, a.y + 1.62, a.z) || w.open(c.x, c.y, c.z, a.x, a.y + 1.05, a.z) || w.open(c.x, c.y, c.z, a.x, a.y + 0.15, a.z)
          || w.open(c.x, c.y, c.z, a.x + px, a.y + 1.2, a.z + pz) || w.open(c.x, c.y, c.z, a.x - px, a.y + 1.2, a.z - pz);
      }
    }
    if (fresh) this.sightAt.set(s, this.time);
    const shown = fresh || this.time - last < 0.5;
    if (shown) a.soldier?.setFar(d > (a.soldier.isFar ? 9 : 11));
    return shown;
  }

  private moveActor(a: Actor, s: number, dt: number, now: number) {
    const b = this.match?.bodies[s];
    const bot = this.match?.bots.get(s);
    const ox = a.x, oz = a.z;
    if (bot && b) {
      a.x = b.x;
      a.y = b.y;
      a.z = b.z;
      a.yaw = b.yaw;
      a.pitch = b.pitch;
      a.lean = b.lean;
      a.flags = b.flags;
      a.w = b.w;
    } else if (a.buf.length) {
      // drawn a little behind what has arrived, far enough that there is nearly always a sample either side of the moment:
      // two samples' worth, and more on a line that wobbles
      const want = THREE.MathUtils.clamp(2 * a.gap + 2.5 * a.jit, 0.08, 0.32);
      a.delay += THREE.MathUtils.clamp(want - a.delay, -dt * 0.04, dt * 0.25);
      const rt = now - a.off - a.delay;
      const n = a.buf.length, q0 = a.buf[n - 1];
      let tx: number, ty: number, tz: number;
      if (rt >= q0.t || n < 2) {
        // nothing newer has come: carry on the way they were going for a moment, then stand
        const p0 = n >= 2 ? a.buf[n - 2] : q0;
        const span = q0.t - p0.t;
        const ahead = THREE.MathUtils.clamp(rt - q0.t, 0, 0.14);
        let vx = 0, vz = 0;
        if (span > 0.005 && span < 0.2) {
          vx = (q0.x - p0.x) / span;
          vz = (q0.z - p0.z) / span;
          const v = Math.hypot(vx, vz);
          if (v > 7) {
            vx *= 7 / v;
            vz *= 7 / v;
          }
        }
        tx = q0.x + vx * ahead;
        ty = q0.y;
        tz = q0.z + vz * ahead;
        a.yaw = q0.yaw;
        a.pitch = q0.pitch;
        a.lean = q0.lean;
        a.flags = q0.flags;
        a.w = q0.w;
      } else {
        let i = n - 1;
        while (i > 0 && a.buf[i - 1].t > rt) i--;
        const p = a.buf[Math.max(0, i - 1)], q = a.buf[i];
        const k = q.t > p.t ? THREE.MathUtils.clamp((rt - p.t) / (q.t - p.t), 0, 1) : 1;
        tx = p.x + (q.x - p.x) * k;
        ty = p.y + (q.y - p.y) * k;
        tz = p.z + (q.z - p.z) * k;
        a.yaw = p.yaw + Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw)) * k;
        a.pitch = p.pitch + (q.pitch - p.pitch) * k;
        a.lean = p.lean + (q.lean - p.lean) * k;
        a.flags = q.flags;
        a.w = q.w;
      }
      // a guess put right is eased into, not jumped to; a real jump (put down somewhere new) is a jump
      const far = Math.hypot(tx - a.x, tz - a.z) > 2.5 || Math.abs(ty - a.y) > 2.5;
      const e = far ? 1 : 1 - Math.exp(-dt * 45);
      a.x += (tx - a.x) * e;
      a.y += (ty - a.y) * e;
      a.z += (tz - a.z) * e;
    }
    if (a.y < -20) return;
    const dx = a.x - ox, dz = a.z - oz;
    const sp = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    a.speed += (Math.min(sp, 7) - a.speed) * Math.min(1, dt * 10);
    if (sp > 0.2) a.moveYaw = Math.atan2(-dx, -dz);
    if (!a.info.alive && a.deadAt < 0) return;
    const sol = this.body(a);
    if (a.w >= 0 && a.w < 4) sol.setWeapon(WEAPON_LIST[a.w]);
    // a body the lens cannot see is not drawn, and while it stands it is not posed either
    const shown = this.inSight(a, s);
    sol.setDrawn(shown);
    if (!shown && a.info.alive && a.deadAt < 0) return;
    sol.update(dt, a.x, a.y, a.z, a.yaw, a.pitch, a.lean, a.flags, a.speed, a.moveYaw);
    if (a.deadAt >= 0 && this.time - a.deadAt > 14) sol.root.visible = false;
    // their boots
    a.step += a.speed * dt;
    if (a.info.alive && a.speed > 0.6) {
      const stride = a.speed > 4 ? 1.65 : 1.25;
      if (a.step > stride) {
        a.step = 0;
        const quiet = (a.flags & F.crouch) ? 0.25 : 1;
        this.sound.step(this.tmp.set(a.x, a.y, a.z), this.surfaceAt(a.x, a.y, a.z), a.speed, quiet * 1.6);
        this.fx.tread(s, a.x, a.y, a.z, a.moveYaw);
      }
    }
  }

  private flickOf = new Map<MapData['lights'][number], Loaded['flicks'][number]>();
  /** a round through a lamp puts it out: every screen works it out from the same shot, so it's dark for everyone */
  private lampShots(e: Extract<Ev, { t: 'shot' }>) {
    const fl = this.L.flicks;
    for (let i = 0; i < e.surf.length; i++) {
      const o = i * 6;
      // every point is somewhere along a round's way from the muzzle (pellets each have their own), except the one after
      // a skip, which starts where the round glanced off
      const skipped = i > 0 && e.surf[i - 1]?.[0] === '~';
      const ax = skipped ? e.e[o - 6] : e.o[0], ay = skipped ? e.e[o - 5] : e.o[1], az = skipped ? e.e[o - 4] : e.o[2];
      const bx = e.e[o], by = e.e[o + 1], bz = e.e[o + 2];
      const dx = bx - ax, dy = by - ay, dz = bz - az, len2 = dx * dx + dy * dy + dz * dz;
      if (len2 > 1e-6 && len2 < 160 * 160) {
        for (let k = 0; k < fl.length; k++) {
          const f = fl[k];
          if (f.dead) continue;
          const p = f.l.pos;
          // nearest the round came to the lamp, and for a tube nearest to anywhere along it
          const t = THREE.MathUtils.clamp(((p[0] - ax) * dx + (p[1] - ay) * dy + (p[2] - az) * dz) / len2, 0, 1);
          const qx = ax + dx * t - p[0], qy = ay + dy * t - p[1], qz = az + dz * t - p[2];
          const ex = Math.max(0, Math.abs(qx) - f.half[0]), ez = Math.max(0, Math.abs(qz) - f.half[1]);
          const r = f.l.kind === 'spot' ? 0.24 : f.l.kind === 'area' ? 0.14 : 0.17;
          if (ex * ex + qy * qy + ez * ez > r * r) continue;
          this.lampOut(k, true);
        }
      }
    }
  }

  lampOut(k: number, fx: boolean) {
    const f = this.L.flicks[k];
    if (!f || f.dead) return;
    f.dead = true;
    f.dying = 0.5;
    this.match?.lampOut(this.L.map.lights.indexOf(f.l));
    if (!fx) return;
    const p = this.tmp.set(f.l.pos[0], f.l.pos[1], f.l.pos[2]).clone();
    this.fx.impact(p.x, p.y, p.z, 0, -1, 0, 'metal');
    this.fx.impact(p.x, p.y - 0.03, p.z, 0, -1, 0, 'glass');
    this.fx.skip(p.x, p.y, p.z, 0, -1, 0);
    this.sound.impact(p, 'glass');
    this.sound.tink(p);
    if (p.distanceTo(this.cam.position) < 30) this.muzzleLight(p, 2.2);
  }

  /** the bake has no glints: the nearest lamps the camera can see lend theirs to the shader */
  /** tubes on their last legs and candles in a draught: each frame, the nearest four */
  private flicker(dt: number) {
    const fl = this.L.flicks;
    if (!fl.length) return;
    const c = this.cam.position;
    for (const f of fl) {
      const a = f.l.flicker ?? 0;
      f.t -= dt;
      if (f.dead) {
        // the filament's last word: a couple of blinks, then nothing
        f.dying = Math.max(0, f.dying - dt);
        f.k = 1;
        f.mesh.visible = f.k < 1;
      } else if (a <= 0) {
        continue;
      } else if (a > 0.3) {
        // a tube on its last legs: it used to stutter and go out, over and over, and that's all anyone saw of the place.
        // Now it only wavers, slowly, a few parts in a hundred
        f.k = Math.max(0, 0.035 + 0.035 * Math.sin(performance.now() * 0.0011 + f.base.r * 40) + 0.02 * Math.sin(performance.now() * 0.0047 + f.base.g * 23)) * Math.min(1, a);
      } else {
        // a flame: never out, never still
        const n = Math.sin(performance.now() * 0.0031 + f.base.g * 31) * 0.5 + Math.sin(performance.now() * 0.0073 + f.base.b * 17) * 0.5;
        f.k = Math.max(0, n * a * 0.22 + 0.1 * a);
      }
      f.mat.color.copy(f.base).multiplyScalar(1 - f.k * 0.94);
    }
    // eight places in the shaders: the nearest lamps that are down at all, or could be at any moment
    const near = fl.filter((f) => f.dead || f.l.flicker).map((f) => [Math.hypot(f.l.pos[0] - c.x, f.l.pos[1] - c.y, f.l.pos[2] - c.z), f] as [number, typeof fl[number]]).sort((p, q) => p[0] - q[0]);
    for (let i = 0; i < 8; i++) {
      const e = near[i];
      const P = LF.flickP.value[i];
      if (!e || e[0] > 40) {
        P.w = 0;
        continue;
      }
      const l = e[1].l;
      // how far the lamp's own light reaches in the bake, roughly
      // a lamp that's out for good takes more of the room with it than one that only stutters
      const reach = (l.reach ?? (l.kind === 'spot' ? 7 : l.kind === 'area' ? 5.5 : Math.max(1.6, Math.sqrt(l.power) * 1.6))) * (e[1].dead ? 1.55 : 1);
      // a spot's light is out in front of it, where it points
      const ax = l.aim ? l.aim[0] : 0, ay = l.aim ? l.aim[1] : -1, az = l.aim ? l.aim[2] : 0, al = Math.hypot(ax, ay, az) || 1;
      const push = l.kind === 'spot' ? Math.min(2.6, reach * 0.3) : 0.4;
      P.set(l.pos[0] + (l.kind === 'spot' ? (ax / al) * push : 0), l.pos[1] + (l.kind === 'spot' ? (ay / al) * push : -0.4), l.pos[2] + (l.kind === 'spot' ? (az / al) * push : 0), reach);
      LF.flickA.value[i] = e[1].k;
    }
  }

  /** star shells over the field: each a hard white light swinging under its parachute, flickering as it burns */
  private flares(dt: number) {
    const spec = this.L.map.flares;
    if (this.inMatch) this.matchT += dt;
    const now = spec ? flaresAt(this.inMatch ? this.matchT : this.time, spec, this.flareNow) : this.flareNow;
    let glow = 0;
    this.flareLights.forEach((l, i) => {
      const f = now[i];
      const sp = this.flareSprites[i];
      if (!f) {
        l.intensity = 0;
        sp.visible = false;
        return;
      }
      const sway = Math.sin(this.time * 1.7 + f.id) * 0.9;
      const fl = 0.86 + 0.1 * Math.sin(this.time * 23 + f.id * 3) + 0.06 * Math.sin(this.time * 41 + f.id);
      l.position.set(f.x + sway, f.y, f.z + Math.cos(this.time * 1.3 + f.id) * 0.6);
      l.intensity = 50 * f.k * fl;
      sp.visible = f.k > 0.01;
      sp.position.copy(l.position);
      sp.material.opacity = Math.min(1, f.k * 1.4);
      sp.scale.setScalar(2.2 + f.k * 1.8);
      glow = Math.max(glow, f.k * Math.min(1, f.y / 20));
      // the thump of the pistol that fired it, from the line it came from
      if (!this.flareSeen.has(f.id) && f.k < 0.13 && f.y < spec!.h * 0.3) {
        this.flareSeen.add(f.id);
        const d = Math.hypot(f.x - this.cam.position.x, f.z - this.cam.position.z);
        this.sound.thunder(0.05 + d / 340, Math.max(0, 1 - d / 60) * 0.25);
      }
    });
    // the low cloud takes some of it
    if (glow > 0) LF.skyFlash.value = Math.max(LF.skyFlash.value, glow * 1.6);
  }

  private lamps(dt: number) {
    this.flicker(dt);
    this.lampT -= dt;
    if (this.lampT > 0) return;
    this.lampT = 0.2;
    const c = this.cam.position;
    const near: [number, MapData['lights'][number]][] = [];
    for (const l of this.L.map.lights) {
      const d = Math.hypot(l.pos[0] - c.x, l.pos[1] - c.y, l.pos[2] - c.z);
      if (d < 48) near.push([d, l]);
    }
    near.sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (const [d, l] of near) {
      if (n >= 6) break;
      if (d > 3 && !this.L.world.sees(c, { x: l.pos[0], y: l.pos[1] - 0.25, z: l.pos[2] })) continue;
      const big = l.kind === 'spot';
      LF.lampP.value[n].set(l.pos[0], l.pos[1], l.pos[2], big ? 26 : 11);
      const fk = this.flickOf.get(l)?.k ?? 0;
      const p = (big ? Math.min(l.power, 800) / 800 * 90 : l.power * 1.1) * (1 - fk);
      LF.lampC.value[n].set(l.color[0] * p, l.color[1] * p, l.color[2] * p);
      n++;
    }
    for (; n < 6; n++) LF.lampP.value[n].w = 0;
  }

  /** a lamp's shadow map is drawn only while the lamp is lit, and every `every` frames. (The map itself has to stay bound:
   *  a shader with a shadow sampler and no depth texture behind it is an invalid draw, and the browser drops it) */
  private shade(l: THREE.SpotLight, every: number, phase: number) {
    const sh = l.shadow;
    sh.autoUpdate = false;
    sh.needsUpdate = !sh.map || (l.intensity > 0.05 && this.frameN % every === phase);
  }

  private lights(dt: number) {
    const me = this.me;
    const s = this.spot;
    this.lamps(dt);
    this.flares(dt);
    // the air sees the same flashlight and the same flash
    if (me.alive && me.light) {
      AIR.beamP.value.set(me.lightPos.x, me.lightPos.y, me.lightPos.z, s.intensity * 0.12);
      AIR.beamD.value.copy(me.barrel);
    } else if (!(this.dead >= 0 && me.light && this.dropLight)) AIR.beamP.value.w = 0;
    this.shafts?.update(this.time, this.cam, (l) => { const f = this.flickOf.get(l as never); return f ? (f.dead ? 1 - f.k : 1 - f.k * 0.94) : 1; });
    const fp = this.flashPoint.position;
    AIR.spark.value.set(fp.x, fp.y, fp.z, this.flashK * 0.022);
    if (me.alive && me.light) {
      const hit = this.L.world.ray(me.lightPos.x, me.lightPos.y, me.lightPos.z, me.barrel.x, me.barrel.y, me.barrel.z, 16);
      let t = hit ? hit.t : 16;
      // someone stood in the beam is nearer than the wall behind them: the lamp is turned down for them as it is for a wall,
      // or a figure at arm's length is a white shape with nothing on it
      for (const [k, a] of this.actors) {
        if (k === this.mySlot || !a.soldier?.root.visible) continue;
        const dx = a.x - me.lightPos.x, dy = a.y + 1.1 - me.lightPos.y, dz = a.z - me.lightPos.z;
        const al = dx * me.barrel.x + dy * me.barrel.y + dz * me.barrel.z;
        if (al > 0.3 && al < t && Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - al * al)) < 0.25 + al * 0.3) t = Math.min(t, al * 1.4 + 1.1);
      }
      const wantI = 30 * Math.min(1, Math.pow(Math.min(t, 7) / 5.5, 1.6) + 0.04);
      s.intensity += (wantI - s.intensity) * Math.min(1, dt * 9);
      s.position.copy(me.lightPos);
      s.target.position.copy(me.lightPos).addScaledVector(me.barrel, 5);
      // the beam's flux is the same at any range; what comes back off the wall is a fraction of it, spread over the room.
      // Stood off the wall on the near side, so the light it gives is all on this side of it
      const b = this.bounce;
      if (hit) {
        const p = this.tmp.copy(me.lightPos).addScaledVector(me.barrel, t);
        p.x += hit.nx * 0.7;
        p.y += hit.ny * 0.7;
        p.z += hit.nz * 0.7;
        if (this.bounceK < 0.01) b.position.copy(p);
        else b.position.lerp(p, Math.min(1, dt * 14));
      }
      const want = hit ? 1.5 * Math.min(1, t / 1.2) : 0;
      this.bounceK += (want - this.bounceK) * Math.min(1, dt * 10);
      b.intensity = this.bounceK * (s.intensity / 30) * 0.8;
    } else if (this.dead >= 0 && me.light && this.dropLight) {
      // the gun went down with its light still on: it lies where it fell and throws a long low fan across the floor
      const d = this.dropLight, fl = this.L.world.floorAt(d.x, d.y + 0.3, d.z, 0.05) + 0.07;
      d.vy -= 9.8 * dt;
      d.y = Math.max(fl, d.y + d.vy * dt);
      if (d.y <= fl) d.vy = 0, d.pitch += (0.05 - d.pitch) * Math.min(1, dt * 8);
      s.intensity += (16 - s.intensity) * Math.min(1, dt * 6);
      s.position.set(d.x, d.y, d.z);
      const cp = Math.cos(d.pitch);
      s.target.position.set(d.x - Math.sin(d.yaw) * cp * 5, d.y + Math.sin(d.pitch) * 5, d.z - Math.cos(d.yaw) * cp * 5);
      AIR.beamP.value.set(d.x, d.y, d.z, s.intensity * 0.12);
      AIR.beamD.value.set(-Math.sin(d.yaw) * cp, Math.sin(d.pitch), -Math.cos(d.yaw) * cp);
      this.bounceK = 0;
      this.bounce.intensity = 0;
    } else {
      s.intensity = 0;
      this.bounceK = 0;
      this.bounce.intensity = 0;
    }
    // other people's lights: the nearest three
    const lit: [number, Actor][] = [];
    for (const [k, a] of this.actors) {
      if (k === this.mySlot || !a.info.alive || !(a.flags & F.light) || !a.soldier) continue;
      lit.push([Math.hypot(a.x - this.cam.position.x, a.z - this.cam.position.z), a]);
    }
    lit.sort((p, q) => p[0] - q[0]);
    this.others.forEach((o, i) => {
      const a = lit[i]?.[1];
      if (!a) {
        o.intensity = 0;
        return;
      }
      o.intensity = 22;
      const yaw = a.yaw, cp = Math.cos(a.pitch);
      const f = this.tmp.set(-Math.sin(yaw) * cp, Math.sin(a.pitch), -Math.cos(yaw) * cp);
      // the light is on the gun: forward of the chest, a little to the right, a little low
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      o.position.set(a.x + f.x * 0.62 + rx * 0.12, a.y + ((a.flags & F.crouch) ? 0.92 : 1.36) + f.y * 0.62, a.z + f.z * 0.62 + rz * 0.12);
      o.target.position.copy(o.position).addScaledVector(f, 5);
    });
    // their beams in the air: as far as the first wall, brighter near the lens
    this.beams.forEach((bm, i) => {
      const o = this.others[i];
      if (!o || o.intensity <= 0.01) { bm.visible = false; return; }
      const dx = o.target.position.x - o.position.x, dy = o.target.position.y - o.position.y, dz = o.target.position.z - o.position.z;
      const dl = Math.hypot(dx, dy, dz) || 1;
      const hit = this.L.world.ray(o.position.x, o.position.y, o.position.z, dx / dl, dy / dl, dz / dl, BEAM_L, true);
      bm.visible = true;
      bm.position.copy(o.position);
      bm.lookAt(o.target.position);
      bm.scale.setScalar(Math.max(0.3, hit ? hit.t : BEAM_L) / BEAM_L);
      const u = (bm.material as THREE.ShaderMaterial).uniforms;
      u.time.value = this.time;
      u.axis.value.set(dx / dl, dy / dl, dz / dl);
    });
    // a lamp that is off draws no shadow map, and a slow machine draws them less often: a frame late on a light is nothing
    const T = TIERS[this.tier];
    this.frameN++;
    // a lamp that is off still has its shadow map looked up at every pixel in its cone: with no reach it has no cone
    s.distance = s.intensity > 0.05 ? 38 : 0.01;
    for (const o of this.others) o.distance = o.intensity > 0.05 ? 30 : 0.01;
    this.shade(s, T.own, 0);
    if (this.others[0].castShadow) this.shade(this.others[0], T.others, 1 % T.others);
    this.flashPoint.intensity = this.flashK * 5.5;
    this.flashK = Math.max(0, this.flashK - dt * 110);
    // the fill stands behind and above the lens: from there the near arm and the far hand get much the same of it,
    // where a light among the arms burnt whatever passed closest white
    const cf = this.tmp.set(0.05, 0.22, 0.7).applyQuaternion(this.cam.quaternion);
    this.fill.position.copy(this.cam.position).add(cf);
    this.fill.intensity = me.alive ? 0.11 : 0;
    [this.flashPoint, this.bounce, this.fill].forEach((l, i) => {
      LF.softP.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity > 0.002 ? l.distance : 0.01);
      LF.softC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity);
    });
    // a light aimed at the lens blooms across it, if nothing's between
    this.others.forEach((o, i) => {
      const g = this.glares[i];
      if (!g) return;
      if (o.intensity <= 0.01) { g.visible = false; return; }
      const to = this.tmp.copy(this.cam.position).sub(o.position);
      const d = to.length();
      to.divideScalar(d || 1);
      const fx = o.target.position.x - o.position.x, fy = o.target.position.y - o.position.y, fz = o.target.position.z - o.position.z;
      const fl = Math.hypot(fx, fy, fz) || 1;
      const al = (to.x * fx + to.y * fy + to.z * fz) / fl;
      // the lens itself glints from anywhere in front of it; looking down the beam, it whites the picture out
      const k = THREE.MathUtils.smoothstep(al, 0.86, 0.995);
      const kw = Math.pow(THREE.MathUtils.smoothstep(al, -0.15, 1.0), 3);
      const blocked = kw > 0 && !!this.L.world.ray(this.cam.position.x, this.cam.position.y, this.cam.position.z, -to.x, -to.y, -to.z, Math.max(0, d - 0.6), true);
      this.glareVis[i] += ((blocked ? 0 : 1) - this.glareVis[i]) * Math.min(1, dt * 3.5);
      g.visible = kw > 0.003 && this.glareVis[i] > 0.01;
      if (!g.visible) return;
      g.position.copy(o.position);
      // a torch in the lens is a soft bloom, not a searchlight: it must never take the picture
      g.material.opacity = Math.min(0.5, kw * 0.3 + k * 0.4) * this.glareVis[i];
      g.scale.setScalar((0.08 + kw * 0.16 + k * 0.36) * Math.min(1.2, d / 3 + 0.45));
    });
  }

  private fxNades(dt: number) {
    for (const n of this.nades) {
      const v = stepNade(this.L.world, n, dt);
      if (v > 1.1) this.sound.tink(this.tmp.set(n.x, n.y, n.z));
      n.mesh.position.set(n.x, n.y + 0.012, n.z);
      // it spins as fast as it travels, and lies on its side when it stops
      const sp = Math.hypot(n.vx, n.vz);
      if (!n.rest) {
        n.mesh.rotation.x += dt * (6 + sp * 3);
        n.mesh.rotation.y = Math.atan2(n.vx, n.vz);
      } else n.mesh.rotation.x += (Math.PI / 2 - (n.mesh.rotation.x % Math.PI)) * Math.min(1, dt * 14);
      n.left -= dt;
    }
  }

  /**
   * Dropped. The camera is still clipped to the vest, so it does what the chest does: it folds, twists and goes down with
   * the body, the picture set by where the shoulders and the head are, not by any animation. Half the time the fall
   * knocks it off its clip: it bounces, skids and comes to rest on its side on the floor, looking back along the
   * boards at the man who was wearing it. It records for another four seconds, tearing at each knock, and then it stops.
   */
  private dc = { loose: false, will: false, hit: false, jolt: 0, side: 1, lt: 0, beat: 0, yaw: null as number | null, w: new THREE.Vector3(), ground: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), last: new THREE.Vector3() };
  private deadCam(dt: number, mine: Actor) {
    const was = this.dead;
    this.dead += dt;
    const t = this.dead;
    const sol = mine.soldier, dc = this.dc, cam = this.cam, W = this.L.world;
    if (was === 0) {
      Object.assign(dc, { loose: false, hit: false, will: Math.random() < 0.5, jolt: 1, side: Math.random() < 0.5 ? 1 : -1, lt: 0, beat: 0, yaw: null });
      dc.last.copy(cam.position);
      // the round that did it: a jerk the way it was going, and some of you on the glass
      dc.v.set(Math.sin(this.killYaw), 0, Math.cos(this.killYaw));
      this.lensBlood = Math.min(1.2, this.lensBlood + 0.4);
      this.post.splat();
    }
    dc.jolt = Math.max(0, dc.jolt - dt * 2.4);
    const P = sol?.person;
    if (!dc.loose && sol && P) {
      const chest = P.worldOf('Bip01_Spine2', new THREE.Vector3());
      const up = new THREE.Vector3().copy(sol.head).sub(chest);
      if (up.lengthSq() < 1e-4) up.set(0, 1, 0);
      up.normalize();
      const side = P.worldOf('Bip01_R_UpperArm', new THREE.Vector3()).sub(P.worldOf('Bip01_L_UpperArm', new THREE.Vector3()));
      const front = new THREE.Vector3().crossVectors(up, side);
      if (front.lengthSq() < 1e-4) front.set(-Math.sin(mine.yaw), 0, -Math.cos(mine.yaw));
      front.normalize();
      const z = front.clone().negate();
      const x = new THREE.Vector3().crossVectors(up, z).normalize();
      const y = new THREE.Vector3().crossVectors(z, x);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      const pos = chest.addScaledVector(front, 0.15).addScaledVector(up, 0.06);
      const floor = W.floorAt(pos.x, pos.y + 0.3, pos.z, 0.05);
      const low = pos.y < floor + 0.42;
      pos.y = Math.max(pos.y, floor + 0.07);
      const vel = new THREE.Vector3().copy(pos).sub(dc.last).divideScalar(Math.max(dt, 1e-3));
      dc.last.copy(pos);
      cam.position.lerp(pos, Math.min(1, dt * 30));
      cam.quaternion.slerp(q, Math.min(1, dt * (6 + t * 14)));
      if (!dc.hit && t > 0.25 && low) {
        // the floor
        dc.hit = true;
        dc.jolt = 1;
        this.sound.step(null, this.surfaceAt(pos.x, pos.y, pos.z), 6, 1.5);
        if (dc.will) {
          dc.loose = true;
          dc.p.copy(cam.position);
          dc.v.copy(vel).multiplyScalar(0.5).addScaledVector(front, 1.1 + Math.random() * 0.9).addScaledVector(x, (Math.random() - 0.5) * 1.6);
          dc.v.y = 1.5 + Math.random();
          // it leaves spinning
          dc.w.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize().multiplyScalar(7 + Math.random() * 6);
          dc.ground = 0;
          this.sound.clack(null, 'mag_out');
        }
      }
    } else if (dc.loose) {
      dc.lt += dt;
      const p = dc.p, v = dc.v;
      v.y -= 9.8 * dt;
      const hs = Math.hypot(v.x, v.z);
      if (hs > 0.05) {
        // a wall stops it dead
        const h = W.ray(p.x, p.y + 0.03, p.z, v.x / hs, 0, v.z / hs, hs * dt + 0.08);
        if (h) {
          // off the wall: it keeps a third of its speed along it and comes back off it with less
          const into = v.x * h.nx + v.z * h.nz;
          v.x -= h.nx * into * 1.35;
          v.z -= h.nz * into * 1.35;
          v.x *= 0.6;
          v.z *= 0.6;
          dc.w.multiplyScalar(0.6).add(this.tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5));
          dc.jolt = Math.max(dc.jolt, 0.6);
          this.sound.clack(null, 'mag_in');
        }
      }
      p.addScaledVector(v, dt);
      const floor = W.floorAt(p.x, p.y + 0.25, p.z, 0.04) + 0.045;
      if (p.y < floor) {
        p.y = floor;
        if (v.y < -0.9) {
          // a bounce: each one lower, each one knocking the spin somewhere new
          const hit = -v.y;
          v.y *= -0.36;
          dc.w.multiplyScalar(0.5).add(this.tmp.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).multiplyScalar(hit * 2.6));
          dc.jolt = Math.max(dc.jolt, Math.min(1, hit * 0.3));
          this.sound.clack(null, 'mag_in');
        } else {
          v.y = 0;
          dc.ground += dt;
        }
        // a plastic box on a hard floor: it slides, and the floor takes the spin out of it
        const f = Math.exp(-dt * 3.2);
        v.x *= f;
        v.z *= f;
        dc.w.multiplyScalar(Math.exp(-dt * 5));
      }
      // turning over as a thing in the air does: about whatever axis it left with
      const wl = dc.w.length();
      if (wl > 0.05) cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.tmp.copy(dc.w).divideScalar(wl), wl * dt));
      cam.position.copy(p);
      // end over end while it flies, then on its side, lens back toward the body
      const body = sol ? sol.head : this.deadFrom;
      if (dc.yaw === null && dc.lt > 0.35) {
        // where it ends up pointing: back at the body if there's a clear look at it, else down the longest stretch of floor
        const toBody = Math.atan2(-(body.x - p.x), -(body.z - p.z)) + dc.side * 0.32;
        let best = toBody, bs = -1;
        for (let k = 0; k < 9; k++) {
          const a = k === 0 ? toBody : (k / 8) * Math.PI * 2;
          const h = W.ray(p.x, p.y + 0.06, p.z, -Math.sin(a), 0.03, -Math.cos(a), 7);
          const sc = (h ? h.t : 7) + (k === 0 ? 2.5 : 0);
          if (sc > bs) {
            bs = sc;
            best = a;
          }
        }
        dc.yaw = best;
      }
      const yaw = dc.yaw ?? Math.atan2(-(body.x - p.x), -(body.z - p.z));
      // once it has stopped bouncing it rocks over onto its flat side and stays there
      const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, yaw, dc.side * 1.34, 'YXZ'));
      const settle = Math.min(1, dc.ground / 0.45);
      cam.quaternion.slerp(rest, Math.min(1, dt * 9 * settle * settle));
    } else if (sol) cam.position.lerp(this.tmp.copy(sol.head).setY(Math.max(sol.head.y, mine.y + 0.1)), Math.min(1, dt * 24));
    // every knock shakes the housing
    if (dc.jolt > 0.02) {
      const j = dc.jolt * dc.jolt * 0.11;
      cam.rotateX((Math.random() - 0.5) * j);
      cam.rotateZ((Math.random() - 0.5) * j * 1.6);
    }
    // the mic is against the chest: a heart that is stopping
    const beats = [0.3, 0.95, 1.8, 2.95];
    if (dc.beat < beats.length && t >= beats[dc.beat]) this.sound.heart(1 - dc.beat * 0.24), dc.beat++;
    if (this.cam.fov !== 92) {
      this.cam.fov = 92;
      this.cam.updateProjectionMatrix();
    }
    this.cam.updateMatrixWorld();
    if (was < 4.3 && t >= 4.3) {
      this.sound.cut();
      this.hud.lost();
    }
    if (t >= 4.45) {
      this.frozen = true;
      if (oneLife(this.cfg?.mode) && t > 6) this.spectate(dt);
    }
  }

  /** rounds: watch a teammate's feed */
  private spectate(dt: number) {
    this.spectT -= dt;
    const mates = [...this.actors.values()].filter((a) => a.info.alive && a.info.team === this.actors.get(this.mySlot)?.info.team && a.soldier);
    if (!mates.length) return;
    if (this.spect < 0 || !this.actors.get(this.spect)?.info.alive || this.input.firePressed) {
      const i = mates.findIndex((a) => a.info.slot === this.spect);
      this.spect = mates[(i + 1) % mates.length].info.slot;
      this.hud.spectating(this.actors.get(this.spect)!.info.name);
    }
    this.frozen = false;
    const a = this.actors.get(this.spect)!;
    const f = this.tmp.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw));
    this.cam.position.set(a.x + f.x * 0.16, a.y + ((a.flags & F.crouch) ? 1.08 : 1.66), a.z + f.z * 0.16);
    this.cam.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    this.cam.updateMatrixWorld();
  }

  /** behind the menu: a slow walk past the block */
  private attractCam(dt: number) {
    this.attract += dt * 0.022;
    const t = this.attract % 1;
    const pts = this.L.map.attract;
    const a = pts ? new THREE.Vector3(...(pts[0] as [number, number, number])) : new THREE.Vector3(36, 1.55, -6.2), b = pts ? new THREE.Vector3(...(pts[1] as [number, number, number])) : new THREE.Vector3(58, 1.6, -7.4);
    this.cam.position.lerpVectors(a, b, 0.5 - 0.5 * Math.cos(t * Math.PI * 2));
    this.cam.position.y += Math.sin(this.time * 1.7) * 0.012;
    this.cam.rotation.set(0.02 + Math.sin(this.time * 0.6) * 0.012, -1.32 + Math.sin(this.time * 0.23) * 0.1, Math.sin(this.time * 0.9) * 0.006, 'YXZ');
    this.cam.updateMatrixWorld();
  }

  /** teammates' heads on screen, through the same lens the picture goes through */
  mates(out: { x: number; y: number; name: string }[]) {
    out.length = 0;
    const my = this.actors.get(this.mySlot);
    if (!my || !this.me.alive || solo(this.cfg?.mode)) return;
    const v = this.tmp;
    const aspect = this.cam.aspect;
    const T = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    const rd = Math.hypot(aspect, 1), thd = Math.atan(rd * T);
    const fish = this.post.mFinal.uniforms.fish.value as number;
    const mark = (x: number, y: number, z: number, name: string) => {
      v.set(x, y, z).project(this.cam);
      if (v.z > 1) return;
      const px = v.x * aspect, py = v.y;
      const rin = Math.hypot(px, py) || 1e-4;
      // what the final pass does, turned round: from the flat picture to the bent one
      const rho = (Math.atan(rin * T) / thd) * rd;
      const r = rin + (rho - rin) * fish;
      const k = r / rin;
      out.push({ x: 0.5 + (px * k) / (2 * aspect), y: 0.5 - (py * k) / 2, name });
    };
    for (const [s, a] of this.actors) {
      if (s === this.mySlot || !a.info.alive || a.info.team !== my.info.team) continue;
      const eye = { x: a.x, y: a.y + 1.65, z: a.z };
      if (Math.hypot(a.x - this.cam.position.x, a.z - this.cam.position.z) > 45 || !this.L.world.sees(this.cam.position, eye)) continue;
      mark(a.x, a.y + 1.95, a.z, a.info.name);
    }
    if (this.cfg?.mode === 'hold') {
      const c = this.L.map.hold[this.holdZone];
      if (c) mark(c[0], c[1] + 1.6, c[2], 'Hold');
    }
  }

  /** seconds of match left, for the HUD */
  timer() {
    return this.clock;
  }

  player(slot: number) {
    return this.actors.get(slot)?.info;
  }
  /** on the other side from me */
  private foe(slot: number) {
    const a = this.actors.get(slot)?.info, b = this.actors.get(this.mySlot)?.info;
    return !!a && !!b && (a.team === 2 || a.team !== b.team);
  }
  weaponName(w: number) {
    return w >= 0 ? WEAPONS[WEAPON_LIST[w]].name : w === W_BOOT ? 'Boot' : 'Blast';
  }
  bodiesFor(s: number): BodyState | undefined {
    return this.match?.bodies[s];
  }
}

/** what a weapon light throws: a hot core, the reflector's ring round it, and a wide dim spill */
/** a soft round glow with a hot centre and short streaks, for a light seen head-on */
const BEAM_L = 14;
/** a cone from the lens forward, BEAM_L long, opening as the light does */
function beamGeo() {
  const r = Math.tan(0.2) * BEAM_L;
  const g = new THREE.ConeGeometry(r, BEAM_L, 28, 8, true);
  g.translate(0, -BEAM_L / 2, 0);
  g.rotateX(-Math.PI / 2);
  return g;
}
/** light in dusty air: brightest down the middle and near the lens, gone at the cone's edge, drifting motes in it */
function beamMat() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, col: { value: new THREE.Color(0.9, 0.93, 1.0) }, axis: { value: new THREE.Vector3(0, 0, 1) } },
    vertexShader: `varying float vA; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4( position, 1.0 );
        vW = w.xyz;
        vA = position.z / ${BEAM_L.toFixed(1)};
        vN = normalize( mat3( modelMatrix ) * normal );
        vV = normalize( cameraPosition - w.xyz );
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float time; uniform vec3 col; uniform vec3 axis; varying float vA; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      float h( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
      float n3( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( mix( h( i ), h( i + vec3( 1, 0, 0 ) ), f.x ), mix( h( i + vec3( 0, 1, 0 ) ), h( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                    mix( mix( h( i + vec3( 0, 0, 1 ) ), h( i + vec3( 1, 0, 1 ) ), f.x ), mix( h( i + vec3( 0, 1, 1 ) ), h( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
      void main() {
        float c = abs( dot( normalize( vN ), normalize( vV ) ) );
        float core = pow( c, 3.0 );
        float along = clamp( vA, 0.0, 1.0 );
        float fall = smoothstep( 0.0, 0.05, along ) * pow( 1.0 - along, 2.2 ) / ( 0.25 + along * 3.0 );
        float dust = 0.65 + 0.7 * n3( vW * 2.2 + vec3( 0.0, time * 0.12, time * 0.05 ) );
        // seen end-on it's the glare's job, and right at the lens it's nothing: no fog wall in the face
        float endOn = 1.0 - pow( abs( dot( normalize( vV ), axis ) ), 3.0 );
        float near = smoothstep( 0.4, 2.2, distance( cameraPosition, vW ) );
        float a = core * fall * dust * endOn * near * 0.2;
        gl_FragColor = vec4( col * a, 1.0 );
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

function glareTex(): THREE.Texture {
  // an LED straight into a small lens: a white-hot core, a soft halo, the aperture's starburst, a streak across
  const N = 256, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const h = N / 2;
  // exponential, not stepped: under a night exposure any kink in the falloff shows as the edge of a disc
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const r = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h;
      const v = Math.exp(-((r / 0.025) ** 2)) + 0.22 * Math.exp(-r / 0.045) + 0.035 * Math.exp(-r / 0.16);
      const e = v * (1 - smooth(0.7, 1.0, r));
      const i = (y * N + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, Math.round(e * 255));
    }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'lighter';
  g.translate(h, h);
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i / 6) * Math.PI * 2 + 0.26);
    const sp = g.createLinearGradient(0, 0, h, 0);
    sp.addColorStop(0, 'rgba(255,255,255,0.14)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp;
    g.beginPath();
    g.moveTo(0, -2.2);
    g.lineTo(h, 0);
    g.lineTo(0, 2.2);
    g.fill();
    g.restore();
  }
  const st = g.createLinearGradient(-h, 0, h, 0);
  st.addColorStop(0, 'rgba(200,215,255,0)');
  st.addColorStop(0.5, 'rgba(225,235,255,0.12)');
  st.addColorStop(1, 'rgba(200,215,255,0)');
  g.fillStyle = st;
  g.fillRect(-h, -1.5, N, 3);
  return new THREE.CanvasTexture(c);
}

function beamCookie(): THREE.Texture {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (x + 0.5) / N - 0.5, dy = (y + 0.5) / N - 0.5;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      // the hot spot, its corona, the reflector's bright ring at the corona's edge, then a wide flat spill
      let v = Math.exp(-((r / 0.06) ** 2)) * 1.1 + Math.exp(-((r / 0.15) ** 2)) * 0.3;
      v += Math.exp(-(((r - 0.175) / 0.018) ** 2)) * 0.1;
      v += 0.11 * (1 - smooth(0.32, 0.5, r));
      // the reflector isn't perfect
      v *= 1 + 0.06 * Math.sin(a * 7 + r * 40) * smooth(0.05, 0.2, r);
      const k = Math.min(255, Math.round(Math.max(0, v) / 1.33 * 255));
      const i = (y * N + x) * 4;
      img.data[i] = k;
      img.data[i + 1] = Math.round(k * 0.97);
      img.data[i + 2] = Math.round(k * 0.9);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
