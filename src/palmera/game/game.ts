// The Game: owns the world, entities and systems, runs the frame loop.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AudioSys } from '../audio/audio';
import { Input } from '../core/input';
import { clamp, damp } from '../core/math';
import { setCarEnv, setCarNight, type CarType } from '../entities/carModels';
import { Human, HumanRenderer } from '../entities/humans';
import { Vehicle, collideVehicles, setLampGlowNight, type VehicleEvents } from '../entities/vehicle';
import { SPECS, carModel } from '../entities/carModels';
import { hullShadeGeo, hullShadeMat } from '../world/hullshade';
import { Hud } from '../ui/hud';
import { City } from '../world/city';
import { BEACH, CityMap, WATER_Y, groundAt, groundBase, isWater, regionAt, type Box } from '../world/map';
import { SkySystem } from '../world/sky';
import { Water } from '../world/water';
import { Effects } from './effects';
import { Marker, Missions } from './missions';
import { Peds } from './peds';
import { PlayerController, TUNING } from './player';
import { PursuitAI, Wanted } from './police';
import { Traffic, TrafficAI } from './traffic';
import { Weapons, emptyLoadout, type Loadout } from './weapons';
import { Post } from '../render/post';
import { SkinnedCrowd } from '../entities/skinned';
import { Shop } from './shop';
import { Life } from './life';
import { Ambient } from '../world/ambient';
import { Heli } from './heli';
import { Reactions } from './reactions';
import { Activities } from './activities';
import { Robbery } from './robbery';
import { Interiors } from './interiors';
import { SaveGame } from './save';
import { BodyShop } from './bodyshop';
import { Wardrobe } from './wardrobe';
import { Pigeons } from './pigeons';
import { Exports } from './exports';
import { Chopper } from './chopper';
import { Dogs } from './dogs';
import { SkyTours } from './skytours';
import { Parts } from './parts';
import { Garages } from './garage';
import { Properties } from './properties';
import { Delivery } from './delivery';
import { LocalReflection } from './localrefl';
import { brakeGlowMat, rearGlowGeo, setRearGlow, tailGlowMat } from './rearglow';
import { Fishing } from './fishing';
import { CashVan } from './cashvan';
import { Flamingos } from './flamingos';
import { Vendors } from './vendors';
import { FenderBenders } from './fenderbender';
import { StreetEvents } from './events';
import { PhotoMode } from './photo';
import { Club } from './club';
import { Wakes } from './wakes';
import { Patrol } from './patrol';
import { Parachute } from './parachute';
import { Gators } from './gators';
import { Herons } from './herons';
import { Stunts } from './stunts';
import { MarshPlants } from '../world/marsh';
import { Pier } from '../world/pier';
import { buildHouseFronts } from '../world/houses';
import { buildUtilityLines } from '../world/utility';
import { buildFences } from '../world/fences';
import { Fireworks } from './fireworks';
import { Phone } from '../ui/phone';
import { Rain } from '../world/rain';
import { detailUniforms } from '../render/detail';

export type Mode = 'title' | 'play' | 'paused';

export const START = { x: 677, z: -40, yaw: Math.PI };

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  map: CityMap;
  city: City;
  sky: SkySystem;
  water: Water;
  effects: Effects;
  humanR: HumanRenderer;
  input: Input;
  audio = new AudioSys();
  hud: Hud;
  player: Human;
  playerCtl: PlayerController;
  traffic: Traffic;
  peds: Peds;
  wanted: Wanted;
  weapons: Weapons;
  missions: Missions;
  vehicles: Vehicle[] = [];
  npcs: Human[] = [];
  humans: Human[] = [];
  loadout: Loadout = emptyLoadout();
  cash = 500;
  displayCash = 500;
  mode: Mode = 'title';
  started = false;
  startedAt = 0;
  elapsed = 0;
  cameraKick = 0;
  focus = new THREE.Vector3();
  localRefl = new LocalReflection(128);
  private reflAt = new THREE.Vector3();
  boat!: Vehicle;
  private frustum = new THREE.Frustum();
  private projView = new THREE.Matrix4();
  private headLight: THREE.SpotLight;
  private beamMat: THREE.MeshBasicMaterial;
  private beamGeo: THREE.PlaneGeometry;
  private overlayT = 0;
  private overlayKind: 'dead' | 'busted' | '' = '';
  private titleT = 0;
  readonly tmpBoxes: Box[] = [];
  private prTimer = 0;
  private prFrames = 0;
  private pixelRatio: number;
  stats = { kills: 0, carsStolen: 0, shots: 0 };
  private readonly tmpFwd = new THREE.Vector3();
  events: VehicleEvents;
  post: Post;
  skinned: SkinnedCrowd;
  shop!: Shop;
  life!: Life;
  ambient!: Ambient;
  heli!: Heli;
  reactions!: Reactions;
  activities!: Activities;
  robbery!: Robbery;
  bodyShop!: BodyShop;
  wardrobe!: Wardrobe;
  pigeons!: Pigeons;
  exports!: Exports;
  chopper!: Chopper;
  dogs!: Dogs;
  skyTours!: SkyTours;
  parts!: Parts;
  garages!: Garages;
  properties!: Properties;
  delivery!: Delivery;
  fishing!: Fishing;
  cashVan!: CashVan;
  flamingos!: Flamingos;
  vendors!: Vendors;
  benders!: FenderBenders;
  street!: StreetEvents;
  private speedBlurW = 0;
  photo!: PhotoMode;
  club!: Club;
  wakes!: Wakes;
  patrol!: Patrol;
  chute!: Parachute;
  gators!: Gators;
  herons!: Herons;
  stunts!: Stunts;
  marsh!: MarshPlants;
  pier!: Pier;
  fireworks!: Fireworks;
  houseFronts!: ReturnType<typeof buildHouseFronts>;
  utilityLines!: ReturnType<typeof buildUtilityLines>;
  /** real seconds of slow motion left (a stunt jump) */
  slowmo = 0;
  interiors!: Interiors;
  saveGame!: SaveGame;
  phone!: Phone;
  rain!: Rain;
  wet = 0;
  private ambLight = new THREE.Color();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    // start at native CSS resolution; adaptResolution climbs toward the screen's own ratio when there's headroom
    this.pixelRatio = 1;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.NoToneMapping; // AgX in the post chain
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 2600);
    // layer 1: the shadow stand-ins (world/city.ts) - three casts shadows only from layers this camera sees
    this.camera.layers.enable(1);
    this.scene.add(this.camera);

    this.map = new CityMap();
    // before the city: the grass map leaves out the driveways and paths it lays down
    this.houseFronts = buildHouseFronts(this.scene, this.map);
    this.utilityLines = buildUtilityLines(this.scene, this.map);
    buildFences(this.scene, this.map);
    this.city = new City(this.scene, this.map);
    this.sky = new SkySystem(this.scene, this.renderer);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.post.setSize(window.innerWidth, window.innerHeight);
    this.water = new Water(this.scene, this.sky);
    // thunder rolls in after the flash, at the speed of sound
    this.sky.onStrike = (d) => setTimeout(() => this.audio.thunder(d), Math.min(4000, (d / 343) * 1000));
    this.effects = new Effects(this.scene);
    this.humanR = new HumanRenderer(this.scene);
    this.skinned = new SkinnedCrowd(this.scene);
    this.input = new Input(canvas);
    this.player = new Human('player');
    this.player.pos.set(START.x, 0, START.z);
    this.player.yaw = START.yaw;
    this.humans = [this.player];
    this.playerCtl = new PlayerController(this);
    this.playerCtl.camYaw = START.yaw;
    this.traffic = new Traffic(this);
    this.peds = new Peds(this);
    this.wanted = new Wanted(this);
    this.weapons = new Weapons(this);
    this.shop = new Shop(this);
    this.life = new Life(this);
    this.ambient = new Ambient(this.scene);
    this.heli = new Heli(this);
    this.reactions = new Reactions(this);
    this.activities = new Activities(this);
    this.robbery = new Robbery(this);
    this.bodyShop = new BodyShop(this);
    this.wardrobe = new Wardrobe(this);
    this.pigeons = new Pigeons(this);
    this.exports = new Exports(this);
    this.chopper = new Chopper(this);
    this.dogs = new Dogs(this);
    this.skyTours = new SkyTours(this);
    this.parts = new Parts(this);
    this.garages = new Garages(this);
    this.properties = new Properties(this);
    this.delivery = new Delivery(this);
    this.fishing = new Fishing(this);
    this.cashVan = new CashVan(this);
    this.flamingos = new Flamingos(this);
    this.vendors = new Vendors(this);
    this.benders = new FenderBenders(this);
    Marker.camera = this.camera;
    this.photo = new PhotoMode(this);
    this.club = new Club(this);
    this.wakes = new Wakes(this);
    this.patrol = new Patrol(this);
    this.chute = new Parachute(this);
    this.gators = new Gators(this);
    this.marsh = new MarshPlants(this.scene, this.map);
    this.pier = new Pier(this.scene, this.map);
    this.fireworks = new Fireworks(this);
    this.herons = new Herons(this);
    this.stunts = new Stunts(this);
    this.street = new StreetEvents(this);
    this.interiors = new Interiors(this);
    this.saveGame = new SaveGame(this);
    this.phone = new Phone(this);
    this.rain = new Rain(this.scene);
    this.missions = new Missions(this);
    this.hud = new Hud(this);

    this.events = {
      onImpact: (v, speed, x, y, z, other) => this.onImpact(v, speed, x, y, z, other),
      onSink: (v) => this.onSink(v),
    };

    this.headLight = new THREE.SpotLight(0xfff1d6, 0, 70, 0.55, 0.6, 1.2);
    this.headLight.castShadow = false;
    this.scene.add(this.headLight, this.headLight.target);
    // headlights on the road: a low-beam fan that lights what it falls on (dst x (1 + light)), so pale
    // paint brightens more than dark asphalt; added light washed the road out in a flat white blob
    this.beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0x000000, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.beamGeo = new THREE.PlaneGeometry(7, 22);
    this.beamGeo.rotateX(-Math.PI / 2);

    // the player's boat at Pelican Marina + moored boats
    this.boat = new Vehicle('boat', 0xffffff);
    this.boat.place(428, 235.5, Math.PI / 2);
    this.boat.persistent = true;
    this.addVehicle(this.boat);
    // airboats at the swamp, on the bank of a pond near each swamp road
    for (const [px, pz] of [[-560, 240], [-560, -240]] as [number, number][]) {
      const f = this.map.flats.filter((q) => q.kind === 'pond').sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
      if (!f) continue;
      const a = new Vehicle('airboat');
      a.place(f.x, f.z, Math.atan2(px - f.x, pz - f.z));
      a.persistent = true;
      this.addVehicle(a);
    }
    // jet skis for hire, moored just past the surf off the main beach
    for (const [z, c] of [[-168, 0xffd23f], [-162, 0xff3b6b], [-156, 0x22c7e8]] as [number, number][]) {
      const j = new Vehicle('jetski', c);
      // the first spot out from the surf that counts as open water (a hull in the shallows is beached)
      let x = 744;
      while (!isWater(x, z) && x < 800) x += 1;
      j.place(x + 2, z, Math.PI / 2);
      j.persistent = true;
      this.addVehicle(j);
    }
    const bm = carModel('boat');
    const moored = new THREE.InstancedMesh(bm.geo, [new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), new THREE.MeshBasicMaterial({ vertexColors: true })] as unknown as THREE.Material, this.map.moored.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    this.map.moored.forEach((b, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.h);
      m4.compose(new THREE.Vector3(b.x, WATER_Y + 0.05, b.z), q, new THREE.Vector3(1, 1, 1));
      moored.setMatrixAt(i, m4);
      moored.setColorAt(i, new THREE.Color(b.color));
    });
    moored.castShadow = true;
    this.scene.add(moored);
    // the dark water round each moored hull
    {
      const sh = new THREE.InstancedMesh(hullShadeGeo(), hullShadeMat(), this.map.moored.length);
      const sp = SPECS.boat;
      this.map.moored.forEach((b, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.h);
        m4.compose(new THREE.Vector3(b.x, WATER_Y + 0.035, b.z), q, new THREE.Vector3(sp.wid * 1.5, 1, sp.len * 1.12));
        sh.setMatrixAt(i, m4);
      });
      sh.renderOrder = 1;
      this.scene.add(sh);
    }
    void this.modelMooredBoats(moored);

    window.addEventListener('resize', () => this.resize());
    this.focus.copy(this.player.pos);
    this.warmUp();
  }

  /** Compile every material once up front so new cars and effects don't stutter on first sight. */
  private warmUp() {
    const tmp: Vehicle[] = [];
    (['sedan', 'sports', 'suv', 'pickup', 'taxi', 'police'] as CarType[]).forEach((t, i) => {
      const v = new Vehicle(t);
      v.place(START.x + i * 6, START.z + 40, 0);
      v.beam = new THREE.Mesh(this.beamGeo, this.beamMat);
      v.root.add(v.beam);
      this.scene.add(v.root);
      tmp.push(v);
    });
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      /* compile is only an optimisation */
    }
    for (const v of tmp) this.scene.remove(v.root);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- entity lists
  addVehicle(v: Vehicle) {
    this.vehicles.push(v);
    this.scene.add(v.root);
  }
  removeVehicle(v: Vehicle) {
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    this.scene.remove(v.root);
    if (v.beam) v.beam = null;
  }
  /**
   * The moored boats as the Blender runabout (tools/palmera/boat.py): the painted topsides tinted
   * each boat's colour, everything else as modelled, sharing the stand-in's placements; the
   * stand-in stays if the file can't be had.
   */
  private async modelMooredBoats(stand: THREE.InstancedMesh) {
    try {
      const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/') + 'palmera/';
      const gl = await new GLTFLoader().loadAsync(base + 'boat.glb');
      gl.scene.updateMatrixWorld(true);
      const get = (name: string) => {
        let out: THREE.BufferGeometry | null = null;
        gl.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && o.name === name) {
            out = m.geometry.clone();
            out.applyMatrix4(m.matrixWorld);
          }
        });
        return out as THREE.BufferGeometry | null;
      };
      const paint = get('boat_paint'), rest = get('boat_rest');
      if (!paint || !rest) return;
      const n = stand.count;
      const pm = new THREE.InstancedMesh(paint, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.05 }), n);
      const rm = new THREE.InstancedMesh(rest, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), n);
      const m4 = new THREE.Matrix4(), c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        stand.getMatrixAt(i, m4);
        pm.setMatrixAt(i, m4);
        rm.setMatrixAt(i, m4);
        stand.getColorAt(i, c);
        pm.setColorAt(i, c);
      }
      for (const m of [pm, rm]) {
        m.castShadow = true;
        m.receiveShadow = true;
        this.scene.add(m);
      }
      this.scene.remove(stand);
    } catch (e) {
      console.warn('palmera: boat.glb failed, keeping the stand-in boats', e);
    }
  }

  addNpc(h: Human) {
    this.npcs.push(h);
    this.humans.push(h);
  }
  removeNpc(h: Human) {
    let i = this.npcs.indexOf(h);
    if (i >= 0) this.npcs.splice(i, 1);
    i = this.humans.indexOf(h);
    if (i >= 0) this.humans.splice(i, 1);
  }
  /** true once the opening seconds (when the world fills in around the player) are over */
  get settled(): boolean {
    return this.started && this.elapsed - this.startedAt > 4;
  }

  get police(): Vehicle[] {
    return this.vehicles.filter((v) => v.police);
  }

  setDesired(h: Human, vx: number, vz: number) {
    h.dvx = vx;
    h.dvz = vz;
  }

  private viewPt = new THREE.Vector3();
  inView(x: number, y: number, z: number): boolean {
    return this.frustum.containsPoint(this.viewPt.set(x, y, z));
  }

  addCash(n: number) {
    this.cash += n;
    this.audio.cue('cash');
  }

  nearestVehicle(pos: THREE.Vector3, range: number): Vehicle | null {
    let best: Vehicle | null = null, bd = range;
    for (const v of this.vehicles) {
      if (v.wrecked || v.sinking || v.driver === 'player') continue;
      if (Math.abs(v.pos.y - pos.y) > 3) continue;
      const c = Math.cos(v.heading), s = Math.sin(v.heading);
      const dx = pos.x - v.pos.x, dz = pos.z - v.pos.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ex = Math.max(0, Math.abs(lx) - v.spec.wid / 2), ez = Math.max(0, Math.abs(lz) - v.spec.len / 2);
      const d = Math.hypot(ex, ez);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // ---------------------------------------------------------------- vehicle entry
  ejectDriver(v: Vehicle, flee: boolean) {
    if (v.driver !== 'npc') return;
    const door = v.doorPos(new THREE.Vector3());
    const cop = v.police && v.occupants > 0;
    const h = new Human(cop ? 'cop' : 'ped');
    h.pos.set(door.x, groundAt(door.x, door.z, v.pos.y + 1), door.z);
    h.yaw = v.heading + Math.PI / 2;
    if (cop) {
      h.weapon = 'pistol';
      h.state = 'chase';
      v.occupants = 0;
    } else {
      h.health = h.maxHealth = 60;
      h.state = 'flee';
      h.stateT = 8;
      h.fleeFrom.copy(this.player.pos);
      h.down = flee ? 0 : 0.6;
    }
    this.addNpc(h);
    v.driver = null;
    v.ai = null;
    v.input.thr = 0;
    v.input.hand = true;
    if (!flee) {
      this.wanted.crime(v.police ? 'copCar' : 'jack', v.pos.x, v.pos.z, true);
      this.stats.carsStolen++;
    }
  }

  enterVehicle(v: Vehicle) {
    if (!v.isBoat && this.audio.radio.station > 0) setTimeout(() => this.hud.toast(this.audio.radio.tune(0) + '  ·  Q / E to change'), 700);
    const p = this.player;
    if (v.wrecked || v.sinking) return;
    if (v.driver === 'npc') this.ejectDriver(v, false);
    else if (!v.persistent && !v.missionTag && v !== this.boat) this.wanted.crime(v.police ? 'copCar' : 'steal', v.pos.x, v.pos.z, v.police);
    p.vehicle = v;
    p.swimming = false;
    p.vx = p.vz = 0;
    p.aim = 0;
    v.driver = 'player';
    v.ai = null;
    v.despawnable = false;
    this.playerCtl.camYaw = v.heading;
    this.audio.punch();
  }

  exitVehicle() {
    const p = this.player;
    const v = p.vehicle;
    if (!v) return;
    const fast = v.speed > 12;
    const out = new THREE.Vector3();
    let placed = false;
    const tries: [number, number][] = [[-1, 0.3], [1, 0.3], [-1, -1.2], [1, -1.2], [0, 1], [0, -1]];
    const c = Math.cos(v.heading), s = Math.sin(v.heading);
    for (const dist of v.isBoat ? [1.9, 3.0, 4.2] : [1.0]) {
      for (const [side, fwd] of tries) {
        const lx = side * (v.spec.wid / 2 + 0.7) * dist, lz = side === 0 ? fwd * (v.spec.len / 2 + 0.8) * dist : fwd;
        // local x axis is (-cos h, sin h) for the right side
        const x = v.pos.x + -c * lx + s * lz, z = v.pos.z + s * lx + c * lz;
        const gy = groundAt(x, z, v.pos.y + 1);
        if (v.isBoat && gy < WATER_Y - 0.3) continue;
        if (this.map.colliders.resolveCircle(x, z, 0.4, gy + 0.3, gy + 1.8, this.tmpBoxes)) continue;
        out.set(x, gy, z);
        placed = true;
        break;
      }
      if (placed) break;
    }
    if (!placed) {
      if (v.isBoat) {
        out.set(v.pos.x - c * 2, WATER_Y - 1.35, v.pos.z + s * 2);
        p.swimming = true;
      } else out.set(v.pos.x, v.pos.y + 1.5, v.pos.z);
    }
    p.vehicle = null;
    p.pos.copy(out);
    p.yaw = v.heading;
    p.vx = fast ? v.vx * 0.5 : 0;
    p.vz = fast ? v.vz * 0.5 : 0;
    p.vy = 0;
    if (fast) {
      p.down = 1.4;
      p.hurt(10, v.pos.x, v.pos.z, 0);
      this.playerCtl.lastDamage = this.elapsed;
    }
    v.driver = null;
    v.input.thr = 0;
    v.input.steer = 0;
    v.input.hand = true;
    v.despawnable = true;
    this.audio.setEngine(false, 0, 0, false);
    this.audio.setHorn(false);
    this.audio.setScreech(0);
    this.playerCtl.camYaw = v.heading;
  }

  // ---------------------------------------------------------------- crime and danger
  alertDanger(pos: THREE.Vector3, radius: number, gunshot: boolean, horn = false) {
    for (const h of this.npcs) {
      if (h.kind !== 'ped' || h.dead) continue;
      const d = Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z);
      if (d < radius) {
        if (horn && d > 10) continue;
        this.peds.scare(h, pos.x, pos.z, horn ? 3 : 8);
      }
    }
    if (gunshot) {
      for (const v of this.vehicles) {
        if (v.ai instanceof TrafficAI && !v.police && Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z) < radius) v.ai.panic = 10;
      }
      if (this.player.weapon !== 'fist' && Math.hypot(this.player.pos.x - pos.x, this.player.pos.z - pos.z) < 2) {
        this.stats.shots++;
        this.reactions.witness(pos.x, pos.z);
        this.wanted.crime('shots', pos.x, pos.z, false);
      }
    }
  }

  onHumanHurt(h: Human, attacker: Human, killed: boolean, how: 'punch' | 'gun' | 'car') {
    if (h === this.player) {
      this.playerCtl.lastDamage = this.elapsed;
      const d = document.getElementById('damage');
      if (d) {
        d.style.boxShadow = 'inset 0 0 140px rgba(255,0,0,0.55)';
        setTimeout(() => (d.style.boxShadow = 'inset 0 0 120px rgba(255,0,0,0)'), 160);
      }
      return;
    }
    if (h.kind === 'ped') this.peds.scare(h, attacker.pos.x, attacker.pos.z, 10);
    this.alertDanger(h.pos, how === 'gun' ? 30 : 16, false);
    if (attacker === this.player) {
      if (killed) this.stats.kills++;
      if (how === 'punch' && !killed) this.reactions.punched(h);
      this.reactions.witness(h.pos.x, h.pos.z);
      if (how !== 'punch' || h.kind === 'cop') this.hud.hitT = 0.15;
      if (h.kind === 'cop') {
        this.wanted.crime(killed ? 'copKill' : 'copAssault', h.pos.x, h.pos.z, true);
        h.state = 'chase';
      } else this.wanted.crime(killed ? 'kill' : 'assault', h.pos.x, h.pos.z, true);
      if (killed && h.kind === 'ped' && Math.random() < 0.6) {
        const amt = 10 + Math.floor(Math.random() * 40);
        this.addCash(amt);
        this.hud.toast(`+$${amt}`);
      }
    }
  }

  onVehicleAttacked(v: Vehicle) {
    if (v.police && (v.occupants > 0 || v.driver === 'npc')) this.wanted.crime('copCar', v.pos.x, v.pos.z, true);
    if (v.ai instanceof TrafficAI) v.ai.panic = 10;
  }

  honkAt(v: Vehicle) {
    this.audio.honk(v.pos.distanceTo(this.camera.position));
  }

  private onImpact(v: Vehicle, speed: number, x: number, y: number, z: number, other: Vehicle | null) {
    const camD = this.camera.position.distanceTo(v.pos);
    // a hit reported at the car's centre (a wall, a drop): it took it on the nose or the tail
    if (Math.abs(x - v.pos.x) < 0.01 && Math.abs(z - v.pos.z) < 0.01) {
      const s = v.forwardSpeed >= 0 ? 1 : -1;
      x += v.fwdX() * v.spec.len * 0.5 * s;
      z += v.fwdZ() * v.spec.len * 0.5 * s;
      y = v.pos.y + 0.6;
    }
    if (camD < 160 && speed > 4) {
      v.dent(x, y, z, speed);
      other?.dent(x, y, z, speed);
      // bumpers hang off and tear away
      this.parts.hit(v, speed, x, z);
      if (other) this.parts.hit(other, speed, x, z);
      if (speed > 9) {
        // glass and trim fly off
        this.effects.debris(x, y, z, speed, v.color);
      }
    }
    if (camD < 120) {
      this.effects.sparks(x, y, z, Math.min(20, Math.floor(speed)));
      this.audio.crash(speed, camD);
    }
    const pv = this.player.vehicle;
    if (pv && (v === pv || other === pv)) {
      this.cameraKick += Math.min(0.03, speed * 0.002);
      const o = v === pv ? other : v;
      if (o) {
        if (o.police && speed > 4) this.wanted.crime('copCar', o.pos.x, o.pos.z, true);
        // a getaway car (a chase, a patrol suspect) is fair game: no heat, and it keeps fleeing
        else if (o.urgent) {
          /* nothing */
        } else if (o.ai instanceof TrafficAI) {
          o.ai.panic = 8;
          if (speed > 8) this.wanted.crime('vehicle', o.pos.x, o.pos.z, false);
          // some drivers get out to have a word
          else if (speed > 3 && !o.persistent && Math.random() < 0.25) {
            const oo = o;
            setTimeout(() => {
              if (oo.driver !== 'npc' || oo.wrecked) return;
              this.ejectDriver(oo, true);
              const h = this.npcs[this.npcs.length - 1];
              if (h && h.kind === 'ped') {
                h.down = 0;
                h.state = 'fight';
                h.clip = '';
                h.stateT = 14;
                h.fireT = 0.8;
                h.rage = true;
                this.hud.subtitle(['DRIVER: Hey! Are you blind?!', 'DRIVER: You just hit my car!', 'DRIVER: Get out here, right now!', 'DRIVER: Unbelievable. Unbelievable!'][Math.floor(Math.random() * 4)], 3);
              }
            }, 900);
          }
        }
      }
    }
  }

  private onSink(v: Vehicle) {
    this.effects.puff(v.pos.x, WATER_Y, v.pos.z, 'splash');
    for (let i = 0; i < 8; i++) this.effects.puff(v.pos.x + Math.random() * 3 - 1.5, WATER_Y, v.pos.z + Math.random() * 3 - 1.5, 'splash');
    this.audio.splash();
    if (v.driver === 'player') {
      const p = this.player;
      this.exitVehicle();
      p.pos.set(v.pos.x, WATER_Y - 1.35, v.pos.z);
      p.swimming = true;
      this.hud.toast('Your ride is sleeping with the fishes');
    } else if (v.driver === 'npc') {
      v.driver = null;
      v.ai = null;
    }
  }

  // ---------------------------------------------------------------- death / arrest
  busted() {
    if (this.overlayKind) return;
    this.overlayKind = 'busted';
    this.overlayT = 3.5;
    const fee = Math.min(this.cash, 300);
    this.hud.bigMessage('CUFFED', `Booked by Palmera PD · -$${fee}`, '#5fa8ff');
    this.audio.cue('fail');
    if (this.player.vehicle) this.exitVehicle();
    this.player.down = 4;
  }

  private die() {
    if (this.overlayKind) return;
    this.overlayKind = 'dead';
    this.overlayT = 4;
    const fee = Math.min(this.cash, 250);
    this.hud.bigMessage('FLATLINED', `Palmera General patched you up · -$${fee}`, '#ff5a5a');
    this.audio.cue('fail');
  }

  private respawn() {
    const kind = this.overlayKind;
    this.overlayKind = '';
    const p = this.player;
    if (p.vehicle) this.exitVehicle();
    const spot = kind === 'busted' ? this.map.policeHQ : this.map.hospital;
    this.cash -= Math.min(this.cash, kind === 'busted' ? 300 : 250);
    this.displayCash = this.cash;
    if (kind === 'busted') {
      this.loadout.owned.clear();
      p.weapon = 'fist';
    }
    this.missions.cancel(kind === 'busted' ? 'You got cuffed' : 'You flatlined');
    this.wanted.clear();
    for (const v of [...this.vehicles]) if (v.police && v.ai instanceof PursuitAI) this.removeVehicle(v);
    for (const h of [...this.npcs]) if (h.kind === 'cop') this.removeNpc(h);
    this.teleport(spot.x, spot.z);
    p.health = p.maxHealth;
    p.dead = false;
    p.down = 0;
    p.fall = 0;
    p.swimming = false;
  }

  teleport(x: number, z: number) {
    const p = this.player;
    if (p.vehicle) {
      const v = p.vehicle;
      v.place(x, z, v.heading);
      v.pos.y = v.isBoat ? WATER_Y : groundAt(x, z);
    } else {
      p.pos.set(x, groundAt(x, z), z);
      p.vx = p.vz = p.vy = 0;
      p.swimming = groundBase(x, z) < WATER_Y - 1.2 && groundAt(x, z) < WATER_Y;
      if (p.swimming) p.pos.y = WATER_Y - 1.35;
    }
    this.focus.set(x, 0, z);
  }

  spawnCar(type: CarType, x: number, z: number, h: number): Vehicle {
    const v = new Vehicle(type);
    v.place(x, z, h);
    this.addVehicle(v);
    return v;
  }

  setPaused(p: boolean) {
    if (this.mode === 'title') return;
    this.mode = p ? 'paused' : 'play';
    this.hud.showPause(p);
    if (p) {
      this.audio.quietAll();
      document.exitPointerLock?.();
    }
  }

  start() {
    this.mode = 'play';
    this.started = true;
    this.startedAt = this.elapsed;
    this.hud.showTitle(false);
    this.audio.init();
    this.player.hidden = false;
    this.focus.copy(this.player.pos);
    this.hud.subtitle('Welcome to Port Palmera. Three jobs are waiting — check the map with M.', 6);
  }

  // ---------------------------------------------------------------- physics for people
  private stepHumans(dt: number) {
    const tb = this.tmpBoxes;
    for (const h of this.humans) {
      if (h.vehicle) {
        h.pos.copy(h.vehicle.pos);
        h.vx = h.vz = 0;
        continue;
      }
      if (h.hidden || h.vaultU >= 0) continue;
      const isP = h === this.player;
      const incap = h.dead || h.down > 0;
      if (incap) {
        const f = h.onGround ? Math.exp(-5 * dt) : 1;
        h.vx *= f;
        h.vz *= f;
      } else {
        const acc = (h.onGround || h.swimming ? TUNING.groundAccel : TUNING.airAccel) * dt;
        h.vx += clamp(h.dvx - h.vx, -acc, acc);
        h.vz += clamp(h.dvz - h.vz, -acc, acc);
        if (!isP && (h.dvx || h.dvz)) {
          const want = Math.atan2(h.dvx, h.dvz);
          let d = want - h.yaw;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          if (h.aim < 0.5) h.yaw += d * clamp(10 * dt, 0, 1);
        }
      }
      h.pos.x += h.vx * dt;
      h.pos.z += h.vz * dt;
      // vertical
      const g = groundAt(h.pos.x, h.pos.z, h.pos.y + 0.6);
      if (h.swimming) {
        h.pos.y = WATER_Y - 1.35;
        h.vy = 0;
        h.onGround = false;
        if (g > WATER_Y - 1.35 + 0.2 && g < WATER_Y + 1.2) {
          h.swimming = false;
          h.pos.y = g;
          h.onGround = true;
        } else if (g >= WATER_Y + 1.2) {
          h.pos.x -= h.vx * dt;
          h.pos.z -= h.vz * dt;
        }
      } else {
        if (h.pos.y > g + 0.02 || h.vy > 0) {
          h.vy -= TUNING.gravity * dt;
          h.pos.y += h.vy * dt;
          h.onGround = false;
          if (h.pos.y <= g) {
            if (h.vy < -13 && !h.dead) {
              const killed = h.hurt((-h.vy - 13) * 12, h.pos.x, h.pos.z);
              if (isP) this.onHumanHurt(h, h, killed, 'car');
            }
            h.pos.y = g;
            h.vy = 0;
            h.onGround = true;
          }
        } else {
          h.pos.y = g;
          h.vy = 0;
          h.onGround = true;
        }
        if (g < WATER_Y - 1.2 && h.pos.y < WATER_Y - 0.9 && groundBase(h.pos.x, h.pos.z) < WATER_Y - 0.5) {
          h.swimming = true;
          h.pos.y = WATER_Y - 1.35;
          this.effects.puff(h.pos.x, WATER_Y, h.pos.z, 'splash');
          if (isP) this.audio.splash();
        }
      }
      // wading through a swamp pond: heavy going, and it splashes
      if (h.onGround && !h.swimming && h.pos.x < -470 && h.pos.y < -0.2) {
        // you can't run in water to the thighs
        const ws = Math.hypot(h.vx, h.vz), cap = 3.2;
        if (ws > cap) {
          h.vx *= cap / ws;
          h.vz *= cap / ws;
        }
        if (Math.hypot(h.vx, h.vz) > 1.2 && Math.random() < dt * (isP ? 7 : 2) && h.pos.distanceToSquared(this.camera.position) < 60 * 60) this.effects.puff(h.pos.x, 0.06, h.pos.z, 'splash');
      }
      // buildings and props
      const res = this.map.colliders.resolveCircle(h.pos.x, h.pos.z, 0.35, h.pos.y + 0.35, h.pos.y + 1.8, tb);
      if (res) {
        h.pos.x = res.x;
        h.pos.z = res.z;
        const vn = h.vx * res.nx + h.vz * res.nz;
        if (vn < 0) {
          h.vx -= vn * res.nx;
          h.vz -= vn * res.nz;
        }
        // people walk round a planter or bin rather than into it: step aside the nearer way
        if (res.small && !isP) {
          let tx = -res.nz, tz = res.nx;
          const side = tx * h.dvx + tz * h.dvz;
          if (side < 0 || (Math.abs(side) < 0.2 && h.id % 2)) { tx = -tx; tz = -tz; }
          const want = Math.max(1.2, Math.hypot(h.dvx, h.dvz));
          h.vx += tx * want * 0.6;
          h.vz += tz * want * 0.6;
        }
      }
    }
    // people vs people (cheap push)
    const list = this.humans;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.vehicle || a.hidden || a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.vehicle || b.hidden || b.dead) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.49 || d2 < 1e-6 || Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
        const d = Math.sqrt(d2);
        const push = (0.7 - d) * 0.5;
        a.pos.x -= (dx / d) * push;
        a.pos.z -= (dz / d) * push;
        b.pos.x += (dx / d) * push;
        b.pos.z += (dz / d) * push;
      }
    }
  }

  /** Cars hitting people and people walking into cars. */
  private carsVsPeople() {
    for (const v of this.vehicles) {
      const c = Math.cos(v.heading), s = Math.sin(v.heading);
      const hw = v.spec.wid / 2 + 0.3, hl = v.spec.len / 2 + 0.3;
      const sp = v.speed;
      for (const h of this.humans) {
        if (h.vehicle || h.hidden) continue;
        const dx = h.pos.x - v.pos.x, dz = h.pos.z - v.pos.z;
        if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
        if (h.pos.y > v.pos.y + v.spec.hgt || h.pos.y + 1.7 < v.pos.y - (v.isBoat ? 1 : 0)) continue;
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) > hw || Math.abs(lz) > hl) continue;
        // relative velocity of the car towards the person
        const vrel = Math.hypot(v.vx - h.vx, v.vz - h.vz);
        // only a moving vehicle knocks people down (running into a parked one, or wading up to a jet ski, does not)
        if (vrel > 4.5 && Math.hypot(v.vx, v.vz) > 3 && !h.dead) {
          const dmg = vrel * (h === this.player ? 3.5 : 6.5);
          const killed = h.hurt(dmg, v.pos.x - v.vx, v.pos.z - v.vz, 0);
          h.vx = v.vx * 0.9 + (Math.random() - 0.5) * 3;
          h.vz = v.vz * 0.9 + (Math.random() - 0.5) * 3;
          h.vy = Math.min(8, vrel * 0.35);
          h.onGround = false;
          h.down = Math.max(h.down, 2.5);
          h.pos.y += 0.1;
          this.audio.punch();
          this.effects.puff(h.pos.x, h.pos.y + 1, h.pos.z, 'blood');
          v.vx *= 0.93;
          v.vz *= 0.93;
          v.damage(vrel * 2);
          if (v.driver === 'player') this.onHumanHurt(h, this.player, killed, 'car');
          else if (h === this.player) this.onHumanHurt(h, h, killed, 'car');
          else this.alertDanger(h.pos, 15, false);
        } else {
          // push the person out of the car footprint
          const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
          let ox = 0, oz = 0;
          if (px < pz) ox = Math.sign(lx) * px;
          else oz = Math.sign(lz) * pz;
          // back to world (local x axis = (cos h, -sin h), local z = (sin h, cos h))
          h.pos.x += ox * c + oz * s;
          h.pos.z += -ox * s + oz * c;
        }
      }
    }
  }

  // ---------------------------------------------------------------- vehicles
  private stepVehicles(dt: number) {
    const night = this.sky.night;
    const cam = this.camera.position;
    for (const v of this.vehicles) {
      if (v.driver === 'npc' && v.ai) v.ai.drive(v, dt);
      else if (v.driver !== 'player') {
        v.input.thr = 0;
        v.input.steer = 0;
        v.input.hand = true;
      }
      v.update(dt, this.map.colliders, this.events, this.elapsed);
      v.updateLod(cam, v.driver === 'player');
      // a car in a swamp pond bogs down and throws up spray
      // the airboat's fan: idling, roaring with the throttle
      if (v.fan) v.fan.rotation.z += dt * (v.driver ? 14 + 50 * Math.abs(v.input.thr) : 0);
      if (v.type === 'airboat' && v.pos.x < -470 && groundAt(v.pos.x, v.pos.z) < -0.1 && v.speed > 4 && Math.random() < dt * 18 && v.pos.distanceToSquared(cam) < 120 * 120)
        this.effects.puff(v.pos.x - v.fwdX() * 2.4 + (Math.random() - 0.5) * 2, 0.1, v.pos.z - v.fwdZ() * 2.4 + (Math.random() - 0.5) * 2, 'splash');
      if (!v.isBoat && v.type !== 'airboat' && !v.airborne && v.pos.x < -470 && v.pos.y < -0.2) {
        const f = Math.exp(-1.1 * dt);
        v.vx *= f;
        v.vz *= f;
        const ws = Math.hypot(v.vx, v.vz);
        if (ws > 9) {
          v.vx *= 9 / ws;
          v.vz *= 9 / ws;
        }
        if (v.speed > 3 && Math.random() < dt * 14 && v.pos.distanceToSquared(cam) < 90 * 90) {
          const s = Math.random() < 0.5 ? 1 : -1;
          this.effects.puff(v.pos.x + v.fwdZ() * s * v.spec.wid * 0.5, 0.1, v.pos.z - v.fwdX() * s * v.spec.wid * 0.5, 'splash');
        }
      }
      v.setSirenVisual(this.elapsed);
      // burning and explosions
      if (v.burnTimer > 0 && !v.wrecked) {
        v.burnTimer += dt;
        if (Math.random() < dt * 30) this.effects.fire(v.pos.x + v.fwdX() * v.spec.len * 0.3, v.pos.y + 1, v.pos.z + v.fwdZ() * v.spec.len * 0.3);
        if (v.driver === 'npc' && v.burnTimer > 0.5) this.ejectDriver(v, true);
        if (v.driver === 'player') this.hud.prompt('<kbd>F</kbd> Get out — it’s going to blow!');
        if (v.burnTimer > 4.5) this.explode(v);
      }
      // smoke from damaged engines
      const hf = v.health / v.spec.health;
      if (!v.sunk && v.type !== 'bicycle' && (hf < 0.45 || v.wrecked)) {
        v.smokeT -= dt;
        if (v.smokeT <= 0) {
          v.smokeT = v.wrecked ? 0.25 : hf < 0.2 ? 0.06 : 0.14;
          const front = v.spec.len * 0.35;
          this.effects.puff(v.pos.x + v.fwdX() * front, v.pos.y + v.spec.hgt * 0.8, v.pos.z + v.fwdZ() * front, hf < 0.2 || v.wrecked ? 'dark' : 'smoke');
        }
      }
      // drift smoke
      if (!v.isBoat && v.type !== 'airboat' && v.type !== 'bicycle' && v.slip > 4 && v.speed > 6 && !v.airborne && Math.random() < dt * 25) {
        const back = -v.spec.wheelZ;
        this.effects.puff(v.pos.x + v.fwdX() * back, v.pos.y + 0.2, v.pos.z + v.fwdZ() * back, 'tire');
      }
      if (v.isBoat && v.speed > 4 && Math.random() < dt * 20) this.effects.puff(v.pos.x - v.fwdX() * 3.6, WATER_Y + 0.1, v.pos.z - v.fwdZ() * 3.6, 'splash');
      // LOD: shadows and wheels by distance
      const d = Math.hypot(v.pos.x - cam.x, v.pos.z - cam.z);
      v.updateLights(d < 140, this.elapsed);
      v.body.castShadow = d < 70;
      const showWheels = d < 110;
      for (const w of v.wheels) w.visible = showWheels;
      v.root.visible = d < 700;
      // headlight beams at night
      // cars far off don't need their own shadow (AO grounds them); it saves a lot of shadow-pass draws
      const cast = d < 80 || v.driver === 'player';
      if (v.body.castShadow !== cast) {
        v.body.castShadow = cast;
        for (const wm of v.wheels) wm.castShadow = cast;
      }
      // beyond 60 m the wheels (four draw calls a car, mostly hidden under the body) aren't drawn at all
      const wheelsOn = d < 60 || v.driver === 'player' || v.airborne || v.wrecked;
      if (v.wheels.length && v.wheels[0].visible !== wheelsOn) for (const wm of v.wheels) wm.visible = wheelsOn;
      v.showCalipers(d < 30 || v.driver === 'player');
      const beamOn = night > 0.15 && !v.wrecked && v.driver !== null && d < 160 && !v.isBoat;
      if (beamOn && !v.beam) {
        v.beam = new THREE.Mesh(this.beamGeo, this.beamMat);
        v.beam.position.set(0, 0.08, v.spec.len / 2 + 10.6);
        v.beam.renderOrder = 3;
        v.root.add(v.beam);
      }
      if (v.beam) v.beam.visible = beamOn;
      // and the tail lights' red on the road behind, brighter under braking
      if (beamOn && !v.rearGlow) {
        v.rearGlow = new THREE.Mesh(rearGlowGeo, tailGlowMat);
        v.rearGlow.scale.set(v.spec.wid + 1.6, 1, 4.2);
        v.rearGlow.position.set(0, 0.07, -v.spec.len / 2 - 2.0);
        v.rearGlow.renderOrder = 3;
        v.root.add(v.rearGlow);
      }
      if (v.rearGlow) {
        v.rearGlow.visible = beamOn && d < 110;
        v.rearGlow.material = v.brakeLit ? brakeGlowMat : tailGlowMat;
      }
    }
    collideVehicles(this.vehicles, this.events);
    {
      const k = clamp((night - 0.1) / 0.6, 0, 1) * 3.2;
      this.beamMat.color.setRGB(k, k * 0.95, k * 0.82);
    }
    setCarNight(night);
    setLampGlowNight(night);
    setRearGlow(night);
    // the local capture is already lit like the scene, so it goes in at its own brightness
    if (this.localRefl.ready) setCarEnv(this.localRefl.rt.texture, 1, true);
    else setCarEnv(this.sky.refl, this.scene.environmentIntensity);
    // the player's headlights
    const pv = this.player.vehicle;
    if (pv && night > 0.1 && !pv.isBoat && !pv.wrecked) {
      this.headLight.intensity = night * 60;
      this.headLight.position.set(pv.pos.x + pv.fwdX() * 2, pv.pos.y + 0.9, pv.pos.z + pv.fwdZ() * 2);
      this.headLight.target.position.set(pv.pos.x + pv.fwdX() * 20, pv.pos.y - 1, pv.pos.z + pv.fwdZ() * 20);
      this.headLight.target.updateMatrixWorld();
    } else this.headLight.intensity = 0;
  }

  private explode(v: Vehicle) {
    v.wreck();
    v.burnTimer = 0;
    const p = v.pos;
    if (v.driver === 'player') {
      this.exitVehicle();
      this.player.hurt(200, p.x, p.z, 8);
    }
    this.blast(p, 8, 140, null, v);
    v.vy += 5;
  }

  /** an explosion: fireball, shake, sound; hurts people, wrecks and shoves cars (chain reactions) */
  blast(p: THREE.Vector3, radius: number, dmg: number, by: Human | null, skip: Vehicle | null = null) {
    this.effects.explosion(p.x, p.y, p.z);
    this.effects.scorch(p.x, p.z);
    this.audio.explosion(this.camera.position.distanceTo(p));
    this.cameraKick += 0.05 * Math.max(0, 1 - this.camera.position.distanceTo(p) / 60);
    for (const h of this.humans) {
      if (h.vehicle) continue;
      const d = h.pos.distanceTo(p);
      if (d < radius) {
        const killed = h.hurt(dmg * (1 - d / radius), p.x, p.z, 10 * (1 - d / radius));
        if (by) this.onHumanHurt(h, by, killed, 'gun');
        else if (h === this.player) this.onHumanHurt(h, h, killed, 'car');
      }
    }
    for (const u of this.vehicles) {
      if (u === skip) continue;
      const d = u.pos.distanceTo(p);
      if (d < radius + 1) {
        u.damage(600 * (1 - d / (radius + 1)));
        const k = (1 - d / (radius + 1)) * 9;
        u.vx += ((u.pos.x - p.x) / (d || 1)) * k;
        u.vz += ((u.pos.z - p.z) / (d || 1)) * k;
        if (by === this.player) this.onVehicleAttacked(u);
      }
    }
    this.alertDanger(p, 60, true);
  }

  // ---------------------------------------------------------------- frame
  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 1 / 20);
    this.camera.updateMatrixWorld();
    this.projView.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);

    // photo mode: the world stands still, only the free camera moves
    if (this.photo?.active) {
      this.photo.update(dt);
      this.input.endFrame();
      this.render();
      return;
    }
    if (this.mode === 'paused') {
      if (this.input.hit('Escape') || this.input.hit('KeyM') || this.input.hit('KeyP')) this.setPaused(false);
      this.input.endFrame();
      this.render();
      return;
    }
    let sdt = dt;
    if (this.overlayKind) sdt = dt * 0.35;
    else if (this.slowmo > 0) {
      sdt = dt * 0.3;
      this.slowmo -= dt;
    }
    this.elapsed += sdt;
    const p = this.player;

    if (this.mode === 'title') {
      this.titleT += dt;
      p.hidden = true;
      // slow drone shot from the sea towards the beach, hotels and the downtown skyline
      const t = this.titleT;
      const cz = -40 + Math.sin(t * 0.03) * 260;
      this.focus.set(640, 0, cz);
      this.camera.position.set(880 + Math.sin(t * 0.05) * 20, 34 + Math.sin(t * 0.07) * 6, cz + 120);
      this.camera.lookAt(560, 14, cz - 90);
      if (this.camera.fov !== 55) {
        this.camera.fov = 55;
        this.camera.updateProjectionMatrix();
      }
    } else {
      if (this.input.hit('KeyO') && this.mode === 'play') {
        this.photo.toggle();
        this.input.endFrame();
        return;
      }
      if (this.input.hit('Escape') || this.input.hit('KeyP')) {
        this.setPaused(true);
        this.input.endFrame();
        return;
      }
      if (this.input.hit('KeyM')) {
        this.setPaused(true);
        this.input.endFrame();
        return;
      }
      if (!this.overlayKind && !this.chopper?.flying && !this.pier?.riding) this.playerCtl.update(sdt);
      else if (this.chopper?.flying || this.pier?.riding) this.playerCtl.look(sdt);
      else this.setDesired(p, 0, 0);
      this.focus.copy(p.vehicle ? p.vehicle.pos : p.pos);
    }

    this.traffic.update(sdt);
    this.peds.update(sdt);
    this.life.update(sdt);
    if (this.mode === 'play') this.wanted.update(sdt);
    this.stepVehicles(sdt);
    this.chute?.update(sdt);
    this.stepHumans(sdt);
    this.carsVsPeople();
    for (const h of this.humans) this.humanR.animate(h, sdt);
    if (this.mode === 'play') {
      this.weapons.update(sdt, this.elapsed);
      this.shop.update();
      this.heli.update(sdt, this.elapsed);
      this.chopper.update(sdt);
      this.skyTours.update(sdt);
      this.parts.update(sdt);
      this.garages.update(sdt);
      this.properties.update(sdt);
      this.delivery.update(sdt);
      this.fishing.update(sdt);
      this.cashVan.update(sdt);
      this.flamingos.update(sdt);
      this.vendors.update(sdt);
      this.benders.update(sdt);
      this.street.update(sdt);
      this.club.update(sdt);
      this.wakes.update(sdt);
      this.patrol.update(sdt);
      this.gators.update(sdt);
      this.marsh.update(this.camera.position);
      this.pier.update(sdt, this.sky.night, this);
      this.fireworks.update(sdt);
      this.houseFronts.update(this.camera.position, this.sky.night);
      this.utilityLines.update(this.camera.position);
      this.herons.update(sdt);
      this.stunts.update(sdt, dt);
      this.reactions.update(sdt);
      this.activities.update(sdt);
      this.robbery.update(sdt);
      this.bodyShop.update(sdt);
      this.wardrobe.update(sdt);
      this.pigeons.update(sdt);
      this.dogs.update(sdt);
      this.exports.update(sdt);
      this.saveGame.update(sdt);
      this.interiors.update(sdt);
      this.phone.update();
      this.missions.update(sdt);
      this.playerCtl.updateCamera(dt);
      if (p.health <= 0 && !this.overlayKind) this.die();
      if (this.overlayKind) {
        this.overlayT -= dt;
        if (this.overlayT <= 0) this.respawn();
      }
      // world edge
      if (Math.abs(p.pos.x - 50) > 1100 || Math.abs(p.pos.z) > 1000) {
        this.hud.prompt('You’re heading out to open sea');
      }
    }
    this.displayCash = damp(this.displayCash, this.cash, 6, dt);
    if (Math.abs(this.displayCash - this.cash) < 1) this.displayCash = this.cash;

    // world systems
    const cam = this.camera.position;
    this.sky.update(sdt, this.focus, cam, this.renderer, this.elapsed);
    this.water.update(this.elapsed, this.sky, cam);
    this.city.update(cam, this.sky.night, this.elapsed, this.sky.time);
    this.effects.update(sdt, this.renderer.domElement.height, this.camera.fov);
    // the rain, and the streets drying after it
    this.rain.update(this.elapsed, cam, this.sky.rain, 0.2 + 0.8 * this.sky.day);
    this.wet += ((this.sky.rain > 0.15 ? 1 : 0) - this.wet) * Math.min(1, sdt * (this.sky.rain > 0.15 ? 0.15 : 0.02));
    detailUniforms.dWet.value = this.wet;
    this.post.wet = this.wet;
    Vehicle.wet = this.wet;
    this.audio.setRain(this.sky.rain);
    this.audio.radio.setOn((!!this.player.vehicle || !!this.club?.inside) && this.mode === 'play' && !this.player.dead);
    const dl = (0.08 + 0.92 * this.sky.day) * (1 - 0.4 * this.sky.rain);
    this.ambient.update(sdt, this.elapsed, this.focus, this.sky.day, this.ambLight.setRGB(dl, dl, dl * 0.97));
    this.skinned.update(dt, this.humans, cam, this.camera.getWorldDirection(this.tmpFwd));
    this.skinned.updateDrivers(dt, this.vehicles, cam, this.player);
    this.humanR.render(this.humans, cam, 150, this.skinned.taken);
    if (this.mode === 'play') {
      this.hud.update(dt);
      this.updateAudio(dt);
    }
    this.input.endFrame();
    this.render();
    this.adaptResolution(dtRaw);
  }

  private updateAudio(dt: number) {
    const a = this.audio;
    if (!a.ctx) return;
    const p = this.player;
    const v = p.vehicle;
    if (v) {
      a.setEngine(!v.wrecked && !v.sunk, v.rpm, v.input.thr, v.isBoat);
      a.setScreech(!v.isBoat && v.type !== 'bicycle' && v.slip > 4 && v.speed > 6 ? clamp((v.slip - 4) / 6, 0, 1) : 0);
    } else {
      a.setEngine(false, 0, 0, false);
      a.setScreech(0);
    }
    let siren = 0;
    for (const u of this.vehicles) if (u.siren) siren = Math.max(siren, 1 - u.pos.distanceTo(this.camera.position) / 160);
    a.setSiren(siren);
    const ref = v ? v.pos : p.pos;
    const beach = clamp(1 - Math.abs(ref.x - (BEACH.x0 + 50)) / 90, 0, 1) * (regionAt(ref.x, ref.z) === 'ocean' ? 0.5 : 1);
    const r = regionAt(ref.x, ref.z);
    const city = r === 'downtown' || r === 'harbor' ? 1 : r === 'suburb' || r === 'island' ? 0.6 : 0.2;
    a.ambient(dt, this.sky.night, beach, city);
  }

  /** draw one frame now (photo mode saves it straight after) */
  renderOnce() {
    this.render();
  }

  private render() {
    // the street round the player, for the cars' paint and glass to reflect (a face a frame)
    {
      const pv = this.player.vehicle;
      this.reflAt.copy(this.focus);
      this.reflAt.y = (pv ? pv.pos.y + 1.7 : this.player.pos.y + 2.3);
      // and the cars close round it: a car a few metres off filled half the capture and then mirrored
      // itself - its own red bonnet as an orange slab in its own windscreen - and loomed huge in every
      // other car's flank
      const hide: (THREE.Object3D | null)[] = [pv ? pv.root : null, this.skinned.rootOf(this.player.id)];
      for (const v of this.vehicles) {
        if (v !== pv && (v.pos.x - this.reflAt.x) ** 2 + (v.pos.z - this.reflAt.z) ** 2 < 144) hide.push(v.root);
      }
      this.localRefl.update(this.renderer, this.scene, this.reflAt, hide);
    }
    this.post.shafts.set(this.camera, this.sky.sunDir, this.sky.sunColor, this.sky.day, this.sky.sunset);
    Marker.fadeNear();
    // speed blur from about 50 mph, full by 110
    const pv = this.player.vehicle;
    this.speedBlurW += ((pv && !pv.isBoat ? Math.min(1, Math.max(0, (Math.abs(pv.speed) - 22) / 27)) : 0) - this.speedBlurW) * 0.07;
    this.post.speedBlur.set(this.speedBlurW);
    // golden hour in the grade: while the sun is low and still up, less under cloud and rain
    const sk = this.sky;
    const gold = sk.sunset * sk.day * (1 - sk.night) * (1 - Math.min(1, sk.rain * 1.5)) * 0.85;
    this.post.render(this.elapsed, sk.night, sk.exposure, gold);
  }

  private prLockUntil = 0;
  private prRaisedAt = -1;
  /**
   * Keep the frame rate up by moving the render resolution: measured every second, down fast when the
   * frame rate sags (further when it collapses), up in small steps only while it holds 60, and if a
   * step up costs frames, back down and no more climbing for half a minute.
   */
  private adaptResolution(dt: number) {
    this.prTimer += dt;
    this.prFrames++;
    if (this.prTimer < 1) return;
    const fps = this.prFrames / this.prTimer;
    this.prTimer = 0;
    this.prFrames = 0;
    if (document.hidden) return;
    let pr = this.pixelRatio;
    const maxPr = Math.min(window.devicePixelRatio || 1, 1.5);
    const now = this.elapsed;
    if (fps < 55 && pr > 0.65) {
      pr = Math.max(0.65, pr - (fps < 38 ? 0.2 : 0.1));
      if (this.prRaisedAt >= 0 && now - this.prRaisedAt < 3) this.prLockUntil = now + 30;
      this.prRaisedAt = -1;
    } else if (fps > 58.5 && pr < maxPr && now > this.prLockUntil) {
      pr = Math.min(maxPr, pr + 0.05);
      this.prRaisedAt = now;
    }
    if (Math.abs(pr - this.pixelRatio) > 1e-3) {
      this.pixelRatio = pr;
      this.renderer.setPixelRatio(pr);
      this.resize();
    }
  }

}

/**
 * A low-beam pattern on the road, seen from above: v = 1 at the bumper, 0 at 22 m. Two lamp lobes
 * 1.5 m apart merge into a fan that widens to ~7 m, brightest 3-8 m out and falling away with distance,
 * soft at the sides.
 */
function beamTexture(): THREE.Texture {
  const W = 64, H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) {
    const d = ((j + 0.5) / H) * 22; // metres ahead of the bumper (canvas top = v 1 = the car)
    // dipped beams: dim at the bumper, building over the first few metres and carrying well up the
    // road (it used to peak 3 m out - a torch disc in front of the car)
    const along = (1 - Math.exp(-d / 3.2)) ** 2 / (1 + (d / 15) ** 2);
    const half = 0.9 + d * 0.28; // half-width of the fan
    for (let i = 0; i < W; i++) {
      const xm = ((i + 0.5) / W - 0.5) * 7;
      const lobe = Math.max(Math.exp(-(((xm - 0.75) / (0.5 + d * 0.16)) ** 2)), Math.exp(-(((xm + 0.75) / (0.5 + d * 0.16)) ** 2)));
      const fan = Math.max(0, 1 - Math.max(0, Math.abs(xm) - half * 0.55) / (half * 0.45));
      const v = along * (0.55 * lobe + 0.45 * fan * fan) * (1 - Math.max(0, (d - 18) / 4));
      const o = (j * W + i) * 4;
      const b = Math.round(255 * Math.min(1, v));
      img.data[o] = img.data[o + 1] = img.data[o + 2] = b;
      img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  // a falloff, read as linear (as sRGB it was squared and the pool died out 8 m ahead)
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
