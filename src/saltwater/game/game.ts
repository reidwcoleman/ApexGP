import * as THREE from 'three';
import type { Kit } from '../assets/kit';
import type { City, Textures } from '../world/city';
import type { Sky } from '../world/sky';
import type { Pipeline } from '../render/post';
import { Input } from '../input';
import { Vehicle, CAR_SPECS } from '../entities/vehicle';
import { Human } from '../entities/human';
import { ParkedCars } from '../world/parked';
import { Traffic, type AiDriver } from './traffic';
import { Peds } from './peds';
import { Crowd } from '../world/crowd';
import { Life } from '../world/life';
import { Fleet } from '../world/fleet';
import { Guide } from './guide';
import { Crew } from './crew';
import { Events } from './events';
import { Armed } from './armed';
import { AirUnit } from './airunit';
import { Police } from './police';
import { Missions, MISSIONS, CHAPTERS, whereIn, type MissionAPI } from './missions';
import { Director, CAST, type Shot } from './story';
import { makeKitMaterial } from '../render/kitMaterial';
import { Hud, type Blip } from '../ui/hud';
import { Audio } from '../audio/audio';
import { Fx } from '../render/fx';
import { Extras } from './extras';
import { Arsenal, WEAPONS } from './arsenal';
import { GunShop } from './gunshop';
import { inStory, mode, readSave, writeSave, type Mode } from './mode';
import { Fishing } from './fishing';
import { Gore } from './gore';
import { Jets } from './jet';
import { INSANE } from './insane';
import { Garage } from './garage';
import { Gather } from './gather';
import { Drift } from './drift';
import { Wallet } from './wallet';
import { Banks } from './bank';
import { Homes } from './homes';
import { Fronts } from './fronts';
import { Casinos } from './casino';
import { Gangs } from './gangs';
import { Holdups } from './holdups';
import { Market } from './market';
import { Valet } from './valet';
import { Phone } from '../ui/phone';
import { accountStrip } from '../ui/account';
import { account } from '../account';
import { Apocalypse } from './apocalypse';
import { Chat } from '../ui/chat';
import { LampPools } from '../render/lampPools';
import { LooseProps } from '../world/loose';
import { Skids } from '../render/skids';
import { boxContact } from '../physics/collide';
import { LITE, L } from '../lite/lite';
import { Contacts } from '../lite/contacts';
import type { PeopleKit } from '../../people/Humans';
import { onRoad, inShore, type Lot } from '../world/map';

export interface GameDeps {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pipe: Pipeline;
  sky: Sky;
  city: City;
  cars: Kit;
  tex: Textures;
  canvas: HTMLCanvasElement;
  params: URLSearchParams;
  people: PeopleKit;
}

const AREA_NAMES: Record<string, [string, string]> = {
  deco: ['Ocean Beach', 'Seawall Avenue'],
  island: ['Coral Island', 'Marisol Avenue'],
  downtown: ['Downtown', 'Coral Bay'],
  calle: ['La Calle', 'Coral Bay'],
  suburb: ['Tamarind Heights', 'Coral Bay'],
  port: ['Port of Coral Bay', 'Cold storage & docks'],
  swamp: ['Mangrove Edge', 'Coral Bay'],
  airport: ['Coral Bay International', 'The airport'],
  grove: ['Kingfisher Grove', 'Coral Bay'],
  estate: ['The Estates', 'Kingfisher Grove'],
  glades: ['The Glades', 'Sawgrass country'],
  key: ['Coquina Key', 'The end of the road'],
  overseas: ['Overseas Bridge', 'Out over the open water'],
  bay: ['Coral Bay', 'Open water'],
};

const HOSPITAL = { x: 20, z: -60 };
const STATION = { x: -180, z: 100 };

export class Game implements MissionAPI {
  readonly input: Input;
  readonly focus = new THREE.Vector3();
  paused = true;
  fps = 60;
  /** 0.4 .. 1: how busy the street is (the light renderer eases off when it is short of time) */
  crowd = 1;
  private contacts: Contacts | null = null;
  private fleet: Fleet | null = null;
  readonly hud: Hud;
  readonly audio = new Audio();
  readonly fx: Fx;
  readonly skids: Skids;
  readonly traffic: Traffic;
  readonly peds: Peds;
  readonly police: Police;
  readonly missions: Missions;
  /** the story's cast, gunmen and cutscenes */
  readonly story: Director;
  /** map + GPS, stunts, combos, wrecks, boats, flamingos, races */
  readonly extras: Extras;
  private itemMesh: THREE.Mesh | null = null;
  private boat: { mesh: THREE.Mesh; t: number; going: boolean } | null = null;
  private retryT = 0;
  private creditsEl: HTMLDivElement | null = null;
  private carMats = new Map<string, THREE.MeshStandardMaterial>();
  /** cars nobody is driving (left by the player, mission cars) */
  readonly parked: Vehicle[] = [];
  /** the instanced cars parked along the kerbs (a real Vehicle once taken) */
  readonly kerbside: ParkedCars;
  readonly me: Human;
  inCar: Vehicle | null = null;
  health = 100;
  armour = 0;
  money = 250;
  /** the guns (arsenal.ts) */
  readonly arsenal: Arsenal;
  /** rod, float and the fight (fishing.ts) */
  readonly fishing: Fishing;
  /** blood, bodies thrown, guts (gore.ts) */
  readonly gore: Gore;
  /** the fighter jets (jet.ts) */
  readonly jets: Jets;
  readonly garage: Garage;
  readonly gather: Gather;
  /** what happens when you say the wrong thing in the chat */
  readonly apocalypse: Apocalypse;
  readonly chat: Chat;
  /** drift trials (drift.ts) */
  readonly drift: Drift;
  /** what you own (wallet.ts), and where it comes from: the bank jobs, homes, cars, the phone (P) */
  readonly wallet: Wallet;
  readonly banks: Banks;
  readonly homes: Homes;
  readonly fronts: Fronts;
  readonly casinos: Casinos;
  readonly gangs: Gangs;
  readonly holdups: Holdups;
  readonly market: Market;
  readonly valet: Valet;
  readonly phone: Phone;
  /** what to do next (guide.ts), who is with you (crew.ts), what the city is up to (events.ts) */
  readonly guide: Guide;
  readonly crew: Crew;
  readonly events: Events;
  camYaw = 0;
  camPitch = -0.18;
  private camDist = 4.4;
  private camLookT = 0;
  private camPull = 0;
  aiming = false;
  shake = 0;
  private hurtT = 0;
  private deadT = 0;
  private bustedT = 0;
  private markerMesh: THREE.Mesh;
  markerOn = false;
  readonly markerPos = new THREE.Vector3();
  private startMarker: THREE.Mesh;
  private carArrow: THREE.Mesh;
  private radioOn = true;
  private signalMesh: THREE.InstancedMesh;
  private signalInfo: { node: number; vertical: boolean; color: number; x: number; y: number; z: number }[] = [];
  private signalT = 0;
  private lampPools: LampPools;
  private headlight: THREE.SpotLight;
  private helpT = 0;
  private pickups: { mesh: THREE.Object3D; x: number; z: number; amount: number; t: number }[] = [];
  private raceState: { racers: Vehicle[]; pts: { x: number; z: number }[]; k: number[]; finished: number[] } | null = null;
  private title: HTMLElement | null = null;
  private pauseEl: HTMLElement | null = null;
  private saveT = 0;
  private started = false;
  /** the Stiletto a new game starts in */
  myCar: Vehicle | null = null;
  /** everybody further off (world/crowd.ts) */
  crowd2!: Crowd;
  /** the fair, the murals, the music, the sky (world/life.ts) */
  life!: Life;
  private tmpV = new THREE.Vector3();
  private beaconAt = new THREE.Vector3();

  constructor(readonly d: GameDeps) {
    this.input = new Input(d.canvas);
    const { scene, city } = d;
    this.hud = new Hud(city.map);
    this.fx = new Fx(scene);
    const gy = (x: number, z: number) => city.groundY(x, z);
    this.traffic = new Traffic(city.map, d.cars, d.tex, this.carMats, scene, city.collide, gy);
    this.traffic.onHonk = (v, angry) => {
      const far = v.pos.distanceTo(this.focus);
      this.audio.burst('horn', 0.7, far);
      if (angry) setTimeout(() => this.audio.burst('horn', 0.8, far), 520);
    };
    this.kerbside = new ParkedCars(city.map.parked, d.cars, d.tex, city.collide);
    scene.add(this.kerbside.group);
    if (!LITE) {
      const fleet = (this.fleet = new Fleet(d.cars, d.tex, Object.keys(CAR_SPECS).filter((t) => d.cars.objects.has(t + '_lod'))));
      scene.add(fleet.mesh);
      this.kerbside.fleet = (l) => fleet.kerbside(l);
    }
    // (parked cars out of view are not drawn: picked right after the city's own view test, each frame)
    if (!LITE) {
      this.kerbside.seen = (x, y, z, r) => city.visible(x, y, z, r);
      city.alsoCull.push(() => this.kerbside.place());
    }
    this.skids = new Skids(scene);
    if (LITE) scene.add((this.contacts = new Contacts()).mesh);
    // what cars drive on: kerbs have a height, sand and grass give way
    Vehicle.surface = (x, z) => Math.max(city.groundY(x, z), this.kerbY(x, z));
    Vehicle.gripAt = (x, z) => (this.softGround(x, z) ? 0.68 : 1) * (this.arsenal?.insane.grip(x, z) ?? 1);
    Vehicle.unpark = (i) => this.unpark(i);
    // street furniture that has been hit flies, tumbles and lands (world/loose.ts)
    const loose = (city.loose = new LooseProps(city, scene, city.collide, (x, z) => Math.max(city.groundY(x, z), this.kerbY(x, z))));
    loose.onHit = (at, sp) => {
      this.audio.burst('impact', Math.min(0.7, sp / 14), at.distanceTo(this.focus));
      if (sp > 5) this.fx.dust(at, 0, 0, false);
    };
    loose.gush = (at) => this.fx.splash(at.setY(0.3 + Math.random() * 0.2), 1.4);
    this.peds = new Peds(city.map, d.people, scene, city.collide, gy, (x, z) => this.kerbY(x, z));
    this.crowd2 = this.peds.crowd = new Crowd(city.map, d.people, scene, city.collide, gy);
    this.crowd2.place(city.map.places.spots);
    this.life = new Life(city, scene, this.audio);
    this.police = new Police(city.map, d.cars, d.tex, this.carMats, d.people, scene, city.collide, gy, this.traffic);
    this.police.onShoot = (a, b, hit) => {
      this.fx.muzzle(a, b.clone().sub(a).normalize());
      this.fx.tracer(a, hit ? b : b.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2)));
      this.audio.burst('shot', 0.7, a.distanceTo(this.me.pos));
      this.peds.scare(a.x, a.z, 30);
    };
    this.story = new Director(d.people, scene, city.collide, gy, (x, z) => this.kerbY(x, z));
    this.story.onShoot = (a, b, hit) => {
      this.fx.muzzle(a, b.clone().sub(a).normalize());
      this.fx.tracer(a, hit ? b : b.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2)));
      this.audio.burst('shot', 0.8, a.distanceTo(this.me.pos));
      this.peds.scare(a.x, a.z, 30);
    };
    this.police.onLost = () => {
      this.hud.toast('You lost them.', 3);
      this.audio.burst('pass', 0.6);
    };
    this.heli = new AirUnit(this);
    this.missions = new Missions(this);
    // the player: Nico Vega
    this.me = new Human(d.people, { female: false, body: 'Male_Adult_08', tone: 0.42, hair: 'none', hairColor: 0x1a120c, top: 'tshirt', topColor: 0xf4f1ea, tint: 0.15, bottom: 'none', bottomColor: 0x22252b, height: 1.0, build: 1.0 });
    scene.add(this.me.root);
    // markers
    const mm = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.markerMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2.2, 40, 1, true), mm);
    this.markerMesh.visible = false;
    scene.add(this.markerMesh);
    this.startMarker = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xff5d8f, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    scene.add(this.startMarker);
    this.carArrow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.8, 1.6) }));
    this.carArrow.rotation.x = Math.PI;
    this.carArrow.visible = false;
    scene.add(this.carArrow);
    // signal lamps
    this.signalMesh = this.buildSignals();
    // street lamps: painted pools of light (lampPools.ts), not lights; one spot for your own headlights
    this.lampPools = new LampPools(city.lamps, (x, z) => city.groundY(x, z));
    scene.add(this.lampPools.mesh);
    this.headlight = new THREE.SpotLight(0xfff1d6, 0, 70, 0.62, 0.5, 1.4);
    scene.add(this.headlight, this.headlight.target);
    mode.now = d.params.has('mission') || d.params.get('mode') === 'story' ? 'story' : 'free';
    account.beforeSnapshot = () => this.saveNow();
    this.wallet = new Wallet(d.params.has('fresh'));
    this.extras = new Extras(this);
    this.gore = new Gore(this);
    this.peds.onCarHit = (h, c) => {
      const v = this.allVehicles.find((x) => x === (c as unknown as Vehicle)) ?? null;
      this.gore.carHit(h, c, v);
      if (v && v === this.inCar) {
        this.peds.scare(h.pos.x, h.pos.z, 40);
        if (this.police.watching(h.pos, 60)) this.police.crime(c.speed > 13 ? 0.5 : 0.25, h.pos);
      }
    };
    this.arsenal = new Arsenal(this);
    this.fishing = new Fishing(this);
    this.jets = new Jets(this);
    this.apocalypse = new Apocalypse(this);
    this.drift = new Drift(this);
    this.crew = new Crew(this);
    this.events = new Events(this);
    this.banks = new Banks(this);
    this.homes = new Homes(this);
    this.fronts = new Fronts(this);
    this.casinos = new Casinos(this);
    this.gangs = new Gangs(this);
    this.holdups = new Holdups(this);
    this.market = new Market(this);
    this.valet = new Valet(this);
    this.phone = new Phone(this);
    this.guide = new Guide(this);
    this.homes.onSale = (id) => this.phone.show('home', id);
    this.fronts.onSale = (id) => this.phone.show('front', id);
    this.phone.onClose = () => this.relock();
    this.police.bystanders = (at) => !this.homes.inside && (this.peds.list.some((h) => h.alive && h.pos.distanceTo(at) < 38) || this.traffic.cars.some((c) => c.ai && c.pos.distanceTo(at) < 34) || this.crowd2.folk.some((f) => Math.hypot(f.x - at.x, f.z - at.z) < 38));
    this.police.through = (a, b) => this.banks.through(a, b);
    this.police.kerb = (p) => this.banks.kerb(p);
    this.chat = new Chat();
    this.chat.onSay = (t) => this.said(t);
    this.chat.onClose = () => this.relock();
    this.garage = new Garage(this);
    this.shop = new GunShop(this);
    this.gather = new Gather(this);
    // start position: outside the Seaglass
    const f = this.front(this.lot('deco_a', { x: 560, z: -60 }), 3.5);
    this.me.pos.set(f.x - Math.sin(f.yaw) * 0.5, 0.15, f.z + 6);
    this.me.heading = f.yaw + Math.PI;
    // camera behind him, looking at the hotel
    this.camYaw = f.yaw;
    const p = d.params;
    // (the title asks which of the two lives it is; a test link says)
    this.live(mode.now);
    // test hooks
    // ?at=x,z,yaw: start somewhere else
    const at = (p.get('at') ?? '').split(',').map(Number);
    const atOk = at.length >= 2 && at.every((n) => !isNaN(n));
    if (atOk) {
      this.me.pos.set(at[0], 0.15, at[1]);
      this.camYaw = at[2] ?? 0;
    }
    if (p.get('test') === 'drive') {
      // on Seawall Avenue heading north (or at ?at)
      const v = atOk ? this.spawnCar(p.get('car') ?? 'sports', at[0], at[1], (at[2] ?? 0) + Math.PI) : this.spawnCar(p.get('car') ?? 'sports', 603, f.z, Math.PI);
      this.enter(v);
    }
    // a new game starts behind the wheel of your own Stiletto, in the lane outside the Seaglass (clear of the
    // parked row: the first press of W should go somewhere)
    if (!p.has('test') && !p.has('mission') && !atOk && !p.has('onfoot')) {
      this.startAt = { x: 601.8, z: f.z };
      if (p.has('play')) this.startCar();
    }
    // cruisers at the kerb outside the station
    for (const dx of [0, 14, -14]) this.parkedCar({ x: STATION.x + dx, z: STATION.z }, 'police', 0x101214);
    if (p.has('wanted')) this.heat(parseInt(p.get('wanted')!));
    this.peds.view = d.camera;
    this.peds.prewarm(10);
    this.keys();
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'F1') return;
      e.preventDefault();
      this.helpT = this.helpT > 0 ? 0 : 600;
    });
    if (p.has('play') || p.has('test') || p.has('mission')) this.startPlay();
    else this.showTitle();
    // ?mission=id: jump the story to a mission and start it (testing)
    const mid = p.get('mission');
    const mi = MISSIONS.findIndex((x) => x.id === mid);
    if (mi >= 0) {
      this.missions.index = mi;
      this.startMission(MISSIONS[mi]);
    }
    if (p.has('nohud')) {
      this.hud.root.style.visibility = 'hidden';
      this.startMarker.visible = false;
    }
  }

  shop!: GunShop;
  private startAt: { x: number; z: number } | null = null;
  private keys() {
    const key = (k: string, t: string) => `<div><span>${k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}</span>${t}</div>`;
    this.hud.help(`<h4>Keys</h4><section>${key('W A S D', 'Move, drive')}${key('Shift', 'Run')}${key('F', 'Get in, get out')}${key('E', 'Do the thing in front of you')}${inStory() ? key('J', 'Next story job') : ''}${key('P', 'Phone: banks, homes, cars, business, market, casino')}${key('M', 'Map')}${key('T', 'Chat (say help)')}</section><section>${key('Right-mouse', 'Aim')}${key('Left-mouse', 'Shoot')}${key('1 - 0', 'Weapons')}${inStory() ? '' : key('X', 'The insane ones')}${key('R', 'Reload')}${key('Space', 'Handbrake, drift')}${key('V', inStory() ? 'Garage: mod your car' : 'Mod your car, or your guns')}${key('Q', 'Radio')}${key('H', 'Horn')}${key('C', 'Fish, at the water')}</section><p><kbd>F1</kbd> shows and hides this</p>`);
  }
  /** pick up one of the two lives where it was left (mode.ts) */
  private live(m: Mode) {
    mode.now = m;
    const fresh = this.d.params.has('fresh');
    this.missions.off = m === 'free';
    this.load(fresh);
    this.wallet.load(fresh);
    this.market?.load();
    this.garage.load(fresh);
    this.arsenal.load(fresh);
    this.homes.dress();
    if (m === 'story' && !fresh && !readSave('save') && !this.wallet.cars.length) this.wallet.cars.push({ type: 'retro', paint: 0x2c8a8f });
  }
  /** behind the wheel outside the Seaglass: of what you modded last, or the supercar (Free Play), or the old banger (Story) */
  private startCar() {
    const at = this.startAt;
    if (!at || this.inCar) return;
    const v = this.spawnCar(this.garage.mine ?? (inStory() ? 'retro' : 'stiletto'), at.x, at.z, Math.PI, inStory() ? 0x2c8a8f : 0x1f8fff);
    this.garage.fit(v);
    this.enter(v);
    this.myCar = v;
  }

  /** the mouse back on the camera (after typing, the phone) */
  relock() {
    try {
      void this.d.canvas.requestPointerLock?.()?.catch?.(() => undefined);
    } catch {
      /* the canvas asks again on mousedown */
    }
  }

  // ------------------------------------------------------------------- title / pause / save
  private showTitle() {
    const story = this.storySave(), free = readSave<{ money?: number }>('save', 'free');
    const el = document.createElement('div');
    el.className = 'sw-title';
    el.innerHTML = `<style>
      .sw-title { position: fixed; inset: 0; z-index: 15; display: grid; place-items: center; background: linear-gradient(180deg, rgba(10,6,20,.15), rgba(10,6,20,.65)); color: #fff; font-family: 'Barlow', sans-serif; }
      .sw-title .t { font: 400 clamp(64px, 12vw, 170px)/1.05 'Bungee', 'Barlow', sans-serif; text-align: center; background: linear-gradient(180deg, #ffe29a 0%, #ff8fa3 55%, #c86bfa 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 6px 0 rgba(40,10,50,.6)); }
      .sw-title .s { text-align: center; margin-top: 12px; font: 600 16px/1.5 'Barlow', sans-serif; letter-spacing: .32em; text-transform: uppercase; opacity: .9; }
      .sw-title button { display: block; margin: 34px auto 0; padding: 14px 46px; border: 0; border-radius: 999px; font: 800 20px/1 'Barlow', sans-serif; letter-spacing: .12em; color: #2b1036; background: #ffd166; cursor: pointer; box-shadow: 0 8px 30px rgba(255,140,160,.45); }
      .sw-title button:hover { background: #fff0b8; }
      .sw-title .two { display: flex; gap: 18px; justify-content: center; margin-top: 34px; }
      .sw-title .two button { display: flex; flex-direction: column; width: min(370px, 43vw); margin: 0; padding: 22px 24px 20px; border-radius: 18px; text-align: left; letter-spacing: 0; background: rgba(20,12,30,.74); color: #fff; box-shadow: 0 12px 40px rgba(0,0,0,.35); transition: transform .14s, background .14s; }
      .sw-title .two button:hover { background: rgba(20,12,30,.9); transform: translateY(-3px); }
      .sw-title .two button:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
      .sw-title .two b { font: 400 29px/1.1 'Bungee', 'Barlow', sans-serif; }
      .sw-title .two .st b { color: #ffd166; } .sw-title .two .fr b { color: #ff8fb4; }
      .sw-title .two p { flex: 1; margin: 10px 0 14px; font: 500 16px/1.45 'Barlow', sans-serif; color: rgba(255,255,255,.88); }
      .sw-title .two i { font: 700 14.5px/1.3 'Barlow', sans-serif; font-style: normal; color: rgba(255,255,255,.72); }
      @media (prefers-reduced-motion: reduce) { .sw-title .two button { transition: none; } }
      @media (max-height: 700px) { .sw-title .t { font-size: 84px; } .sw-title .two { margin-top: 18px; } .sw-title .k { margin-top: 14px; } }
      .sw-title .k span { margin: 0 11px; white-space: nowrap; }
      .sw-title .k kbd { padding: 3px 7px; margin-right: 3px; border-radius: 5px; background: rgba(255,255,255,.9); color: #24142e; font: 800 12px/1 'Barlow', sans-serif; }
      .sw-title .k { margin-top: 26px; text-align: center; font: 500 14px/1.9 'Barlow', sans-serif; opacity: .8; }
    </style><div><div class="t">SALTWATER</div><div class="s">Coral Bay</div><div class="two">
      <button class="st" data-story><b>Story</b><p>An old car, one pistol and a job parking other people’s. Earn it, buy your guns, fit them out, and work up to the bank.</p><i>${story.n >= MISSIONS.length ? 'Finished' : story.n ? `Next: ${MISSIONS[story.n].title}` : 'Starts on the night shift'}${story.n ? ` · ${story.n} of ${MISSIONS.length} jobs · $${story.money.toLocaleString()}` : ''}</i></button>
      <button class="fr" data-free><b>Free Play</b><p>The whole city and everything in it: every car, every gun, the crazy ones too, and no story to get on with.</p><i>${free ? `$${(free.money ?? 0).toLocaleString()} in your pocket` : 'Starts with $100,000'}</i></button></div>
      <div class="k"><span><kbd>W A S D</kbd> move</span><span><kbd>F</kbd> get in a car</span><span><kbd>Mouse</kbd> look, aim, shoot</span><span><kbd>J</kbd> next story job</span><span><kbd>P</kbd> phone</span><span><kbd>F1</kbd> every key</span><span><a href="saltwater-credits.html" target="_blank" rel="noopener" style="color:inherit;opacity:.8">Credits</a></span></div></div>`;
    el.querySelector('.k')!.before(accountStrip(() => this.hud.toast(`Signed in as ${account.name}. Your progress is saved to your account.`, 5)));
    document.body.appendChild(el);
    this.hud.root.style.display = 'none';
    const go = (m: Mode) => {
      this.live(m);
      this.keys();
      this.startCar();
      this.startPlay();
      // (the first night starts by itself; after that the card and the pink light say where)
      if (m === 'story' && this.missions.index === 0) this.startMission(this.missions.next!);
    };
    el.querySelector('[data-story]')!.addEventListener('click', () => go('story'));
    el.querySelector('[data-free]')!.addEventListener('click', () => go('free'));
    this.title = el;
    // a slow orbit behind the title
    this.paused = true;
  }

  private startPlay() {
    this.title?.remove();
    this.title = null;
    this.hud.root.style.display = '';
    this.paused = false;
    this.started = true;
    this.audio.start();
    try {
      void this.d.canvas.requestPointerLock?.()?.catch?.(() => undefined);
    } catch {
      /* needs a click: the canvas asks again on mousedown */
    }
    this.hud.area(...AREA_NAMES.deco);
    this.helpT = this.missions.index === 0 ? 14 : 0;
  }

  private togglePause() {
    if (!this.started) return;
    this.paused = !this.paused;
    if (this.paused) {
      // (nothing of the game's own shows through the menu)
      this.helpT = 0;
      this.hud.helpOn = false;
      this.hud.prompt(null);
      const el = document.createElement('div');
      const rows = MISSIONS.map((ms, k) => {
        const head = k === 0 || MISSIONS[k - 1].chapter !== ms.chapter ? `<div class="ch">Chapter ${['', 'One', 'Two', 'Three'][ms.chapter]} · ${CHAPTERS[ms.chapter]}</div>` : '';
        const doneM = k < this.missions.index;
        const cur = k === this.missions.index;
        const right = doneM ? `<button data-replay="${ms.id}">Replay</button>` : cur ? `<button data-start="${ms.id}">Start</button>` : '<i>locked</i>';
        return `${head}<div class="row ${doneM ? 'done' : cur ? 'cur' : 'lock'}"><span>${k + 1}. ${ms.title}</span>${right}</div>`;
      }).join('');
      const todo = [['P', 'Plan a bank job, buy a home or a car'], ['V', 'Mod your car. On foot: your guns'], ['X', 'The insane guns, and back'], ['T', 'Chat: say <b>help</b>, <b>everyone</b>, <b>dogfight</b>'], ['M', 'Map: races, drift zones, stunts'], ['C', 'Fish, at the water']].map(([k, t]) => `<div class="row"><span><kbd style="display:inline-block;min-width:26px;margin-right:12px;padding:4px 0;border-radius:6px;background:#fff;color:#14181f;font:800 14px/1.2 Barlow;text-align:center">${k}</kbd>${t}</span></div>`).join('');
      el.innerHTML = `<style>
        .sw-pause { position: fixed; inset: 0; z-index: 16; display: grid; place-items: center; background: rgba(8,10,16,.6); color: #fff; font-family: Barlow, sans-serif; }
        .sw-pause .box { display: grid; grid-template-columns: auto 340px; gap: 56px; align-items: center; }
        .sw-pause .ch { margin: 14px 0 6px; font: 800 12px/1 Barlow; letter-spacing: .22em; text-transform: uppercase; color: #c86bfa; }
        .sw-pause .row { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 8px; font: 600 16px/1.3 Barlow; }
        .sw-pause .row.done { background: rgba(255,255,255,.06); }
        .sw-pause .row.cur { background: rgba(255,209,102,.16); color: #ffd166; }
        .sw-pause .row.lock { opacity: .4; }
        .sw-pause .row i { font: 500 13px Barlow; opacity: .8; }
        .sw-pause button { border: 0; border-radius: 999px; padding: 5px 14px; font: 800 12px Barlow; letter-spacing: .08em; background: #ffd166; color: #2b1036; cursor: pointer; }
      </style><div class="sw-pause"><div class="box">
        <div style="text-align:center"><div style="font:900 64px/1 Bungee,Barlow,sans-serif">PAUSED</div>
        <div style="margin-top:14px;font:600 15px/1.8 Barlow;opacity:.85">$${this.money.toLocaleString()} ${inStory() ? `· ${this.missions.index}/${MISSIONS.length} missions ` : ''}· ${this.d.sky.hourLabel}</div>
        <div style="margin-top:22px;font:500 14px/1.9 Barlow;opacity:.75">Click anywhere to resume</div><div style="margin-top:8px;font:500 14px Barlow"><a href="saltwater-credits.html" target="_blank" rel="noopener" style="color:inherit;opacity:.8">Credits</a></div><div class="acct"></div><div style="margin-top:22px"><button data-mode>${inStory() ? 'Switch to Free Play' : 'Switch to Story'}</button></div></div>
        <div>${inStory() ? `<div style="font:400 24px/1 Bungee,Barlow">Story</div>${rows}` : `<div style="font:400 24px/1 Bungee,Barlow;margin-bottom:12px">Free Play</div>${todo}`}</div></div></div>`;
      el.querySelector('.acct')!.replaceWith(accountStrip(() => this.hud.toast(`Signed in as ${account.name}. Your progress is saved to your account.`, 5)));
      document.body.appendChild(el);
      el.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-mode]')) {
          // (the title again, the other life waiting)
          this.save();
          location.reload();
          return;
        }
        const b = (e.target as HTMLElement).closest('[data-replay]') as HTMLElement | null, go = (e.target as HTMLElement).closest('[data-start]');
        this.togglePause();
        if (go) return void setTimeout(() => this.guide.jump(), 30);
        if (b) {
          const ms = MISSIONS.find((x) => x.id === b.dataset.replay);
          if (ms && !this.missions.active) this.startMission(ms, true);
          else if (ms) this.hud.toast('Finish or fail the current mission first.', 4);
        }
      });
      this.pauseEl = el;
      document.exitPointerLock?.();
    } else {
      this.pauseEl?.remove();
      this.pauseEl = null;
      try {
        void this.d.canvas.requestPointerLock?.()?.catch?.(() => undefined);
      } catch {
        /* the canvas asks again on mousedown */
      }
    }
  }

  /** how far the story has got. From before it had a save of its own: as far as the one game had, with what those jobs paid */
  private storySave(): { n: number; money: number; hour?: number } {
    const s = readSave<{ money?: number; missions?: number; mv?: number; hour?: number }>('save', 'story');
    if (s) return { n: whereIn(s.missions ?? 0, s.mv), money: s.money ?? 300, hour: s.hour };
    const old = readSave<{ missions?: number; mv?: number }>('save', 'free'), n = old?.missions ? whereIn(old.missions, old.mv) : 0;
    return { n, money: 300 + MISSIONS.slice(0, n).reduce((a, m) => a + m.reward, 0) };
  }
  private load(fresh: boolean) {
    const s = fresh ? null : inStory() ? this.storySave() : readSave<{ money?: number; missions?: number; mv?: number; hour?: number }>('save');
    this.money = s?.money ?? (inStory() ? 300 : 100000);
    this.missions.index = !s ? 0 : 'n' in s ? s.n : whereIn(s.missions ?? 0, s.mv);
    if (s?.hour !== undefined && !this.d.params.has('time')) this.d.sky.hour = s.hour;
  }
  private save() {
    if (this.d.params.has('fresh') || !this.started) return;
    writeSave('save', { money: this.money, missions: this.missions.index, mv: 3, hour: this.d.sky.hour });
    this.arsenal.save();
    this.wallet.save();
    this.extras?.save();
  }

  // ------------------------------------------------------------------- world helpers
  /** sidewalk height under (x, z): 0.15 on a sidewalk, 0 on a road or elsewhere */
  kerbY(x: number, z: number) {
    const f = this.banks?.floor(x, z);
    if (f) return f;
    const m = this.d.city.map;
    for (const rd of m.roads) {
      if (rd.bridge) continue;
      const q = onRoad(rd, x, z);
      if (q.s < -rd.width / 2 || q.s > q.len + rd.width / 2) continue;
      const d = Math.abs(q.off);
      if (d < rd.width / 2) return 0;
      if (d < rd.width / 2 + rd.walk) {
        // not inside a junction's road area
        if (m.roadAt(x, z)) return 0;
        return 0.15;
      }
    }
    return 0;
  }

  groundY = (x: number, z: number) => this.homes?.floor(x, z) ?? this.casinos?.floor(x, z) ?? this.d.city.groundY(x, z);

  /** sand or grass (not a road, a pavement or concrete) */
  softGround(x: number, z: number) {
    const m = this.d.city.map;
    for (const q of m.rects) if ((q.kind === 'sand' || q.kind === 'green' || q.kind === 'park' || q.kind === 'swamp') && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) return !m.roadAt(x, z) && this.kerbY(x, z) === 0;
    if (m.shores.some((q) => inShore(q, x, z))) return !m.roadAt(x, z) && this.kerbY(x, z) === 0;
    return false;
  }

  /** a parked car somebody has driven into: from now on it's a real one, and it moves */
  private unpark(i: number) {
    const p = this.kerbside.at(i);
    if (!p) return;
    this.kerbside.take(i);
    const v = this.spawnCar(p.type, p.x, p.z, p.rot, p.paint);
    v.handbrake = true;
    v.hazards = true; // (the alarm)
    setTimeout(() => (v.hazards = false), 9000);
    this.loosened.push(v);
    // the oldest ones out of sight are cleared away
    while (this.loosened.length > 14) {
      const k = this.loosened.findIndex((o) => o !== this.inCar && o.pos.distanceTo(this.focus) > 90);
      if (k < 0) break;
      const [o] = this.loosened.splice(k, 1);
      const j = this.parked.indexOf(o);
      if (j >= 0) {
        this.parked.splice(j, 1);
        o.dispose();
      }
    }
  }
  private loosened: Vehicle[] = [];

  /** line of sight between two points (no building in between) */
  los = (a: THREE.Vector3, b: THREE.Vector3) => {
    const dx = b.x - a.x, dz = b.z - a.z, dy = b.y + 1.2 - (a.y + 1.2);
    const L = Math.hypot(dx, dz);
    if (L < 1) return true;
    const h = this.d.city.collide.ray(a.x, a.y + 1.4, a.z, dx / L, dy / L, dz / L, L, (bx) => bx.kind !== 'building');
    return h.t >= L;
  };

  /** every car there is. (Asked for twenty times a frame: the list is made once, and again when one comes or goes) */
  get allVehicles(): Vehicle[] {
    const t = this.traffic.cars, c = this.police.cops, p = this.parked, o = this.allV;
    const key = t.length * 1e6 + c.length * 1e4 + p.length;
    if (o.frame !== this.frameNo || o.key !== key || o.car !== this.inCar || o.last !== p[p.length - 1]) {
      const out = [...t, ...this.police.vehicles, ...p];
      if (this.inCar && !out.includes(this.inCar)) out.push(this.inCar);
      this.allV = { frame: this.frameNo, key, car: this.inCar, last: p[p.length - 1], list: out };
    }
    return this.allV.list;
  }
  private frameNo = 0;
  private allV: { frame: number; key: number; car: Vehicle | null; last: Vehicle | undefined; list: Vehicle[] } = { frame: -1, key: 0, car: null, last: undefined, list: [] };

  /** the list of keys goes away when something starts */
  quietHelp() {
    this.helpT = 0;
  }
  saveNow() {
    this.save();
  }
  /** a cab: there in a blink */
  cab(to: { x: number; z: number }) {
    this.homes.blink(() => {
      if (this.inCar) {
        this.inCar.vel.set(0, 0);
        this.exit();
      }
      this.me.pos.set(to.x, this.kerbY(to.x, to.z), to.z);
      this.me.vel.set(0, 0);
      this.d.sky.hour = (this.d.sky.hour + 0.3) % 24;
    }, 0.5);
  }

  // ------------------------------------------------------------------- MissionAPI
  get player() {
    return { pos: this.jets?.piloted ? this.jets.piloted.pos : this.inCar ? this.inCar.pos : this.me.pos, inCar: this.inCar, alive: this.health > 0 };
  }

  /** something said in the chat: a few words do things */
  private said(text: string) {
    const t = text.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    const sys = (m: string) => this.chat.line('Coral Bay', m, true);
    if (t.includes('reid sucks') || t.includes('reidsucks')) {
      this.apocalypse.start();
      return;
    }
    if (inStory()) {
      // the cheats are Free Play's
      if ((t === 'mod' || t === 'mods' || t === 'garage') && this.inCar) return void setTimeout(() => this.garage.show(), 60);
      if (t.length > 2 && (/^(jet|fighter jet|plane|airport|dogfight|dog fight|bandits|boom|blow them up|nuke|explode|cash|money|rich|cars|insane|crazy|crazy guns|no cops|lose cops|clear|guns|ammo|arsenal|heal|health|help|mods?|garage|my car|mycar)$/.test(t) || /(street|gather|everyone|everybody|all the ai)/.test(t) || Object.entries(CAR_SPECS).some(([k, c]) => t === k || c.name.toLowerCase() === t))) sys('That only works in Free Play: Esc, then Switch to Free Play.');
      return;
    }
    if (t === 'jet' || t === 'fighter jet' || t === 'plane') {
      if (this.missions.active) return sys('Not in the middle of a job.');
      if (this.jets.flying) return sys('You are already flying one.');
      this.jets.callIn();
      return sys('A fighter jet, on its way. You are in it.');
    }
    if (t === 'airport') {
      if (this.missions.active) return sys('Not in the middle of a job.');
      if (this.jets.flying) this.jets.exit(false);
      this.jets.goTo();
      return sys('The airport. Those fighter jets are yours: F to climb in.');
    }
    if (t === 'dogfight' || t === 'dog fight' || t === 'bandits') {
      if (this.missions.active) return sys('Not in the middle of a job.');
      if (!this.jets.flying) this.jets.callIn();
      this.jets.fight.begin();
      return;
    }
    if (t === 'boom' || t === 'blow them up' || t === 'nuke' || t === 'explode') {
      if (!this.gather.boom()) this.arsenal.insane.nukeAt(this.arsenal.insane.aimPoint(220), 0.6);
      return;
    }
    // everybody to the end of the street
    if (/(street|gather|everyone|everybody|every one|party|line up|lineup|come here|meet|all the ai|crowd)/.test(t)) {
      if (this.jets.flying) return sys('Nobody can hear you up here.');
      const d = this.gather.start();
      return sys(`They are all on their way to the end of the street, ${d} m ahead: the pink light. Say "boom" when you are ready, or use your own.`);
    }
    if (t === 'cash' || t === 'money' || t === 'rich') {
      this.pay(100000);
      return sys('$100,000. Do not ask where from.');
    }
    if (t === 'mod' || t === 'mods' || t === 'garage' || t === 'my car' || t === 'mycar') {
      if (this.jets.flying || this.story.cut) return sys('Not right now.');
      if (!this.inCar) this.callCar(this.garage.mine ?? 'stiletto');
      this.inCar!.vel.set(0, 0);
      setTimeout(() => this.garage.show(), 60);
      return;
    }
    if (t === 'cars') return sys(Object.values(CAR_SPECS).map((c) => c.name).join(' · '));
    if (t === 'insane' || t === 'crazy' || t === 'crazy guns') {
      for (const id of INSANE) this.arsenal.give(id, WEAPONS[id].max);
      this.arsenal.refill();
      if (!this.inCar) this.arsenal.select('nuke');
      return sys('The insane arsenal, full. X swaps it in and out, 1 to 0 pick.');
    }
    if (t === 'no cops' || t === 'lose cops' || t === 'clear') {
      this.police.reset();
      return sys('They have gone home.');
    }
    if (t.length > 2) {
      // a car by name
      const hit = Object.entries(CAR_SPECS).find(([k, c]) => t === k || c.name.toLowerCase().replace(/[^a-z0-9 ]/g, '') === t) ?? Object.entries(CAR_SPECS).find(([, c]) => c.name.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').includes(t));
      if (hit && !this.jets.flying && !this.story.cut) {
        this.callCar(hit[0]);
        return sys(`${hit[1].name}. Yours.`);
      }
    }
    if (t === 'guns' || t === 'ammo' || t === 'arsenal') {
      for (const id of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) this.arsenal.give(id, WEAPONS[id].max);
      this.arsenal.refill();
      return sys('Every gun, full.');
    }
    if (t === 'heal' || t === 'health') {
      this.health = 100;
      this.armour = 100;
      return sys('Patched up.');
    }
    if (t === 'help') {
      sys('everyone to the end of the street · boom · dogfight · airport · jet');
      sys('garage · cars (then say one) · insane · guns · cash · heal · lose cops');
    }
  }

  /** a car of this kind, with you in it */
  private callCar(type: string) {
    if (this.inCar) {
      this.inCar.vel.set(0, 0);
      this.garage.swap(type);
      return;
    }
    const P = this.me.pos, y = this.camYaw + Math.PI;
    const v = this.spawnCar(type, P.x, P.z, y);
    this.garage.fit(v);
    this.enter(v);
  }

  /** after the end of the world: everyone back, you at the hospital */
  afterApocalypse() {
    if (this.jets.flying) this.jets.exit(false);
    this.health = 1;
    this.respawn(HOSPITAL, 0);
    setTimeout(() => this.hud.banner('REBUILT', 'Coral Bay is back. Watch what you say.', '#ffd166', 4), 1800);
  }
  spawnCar(type: string, x: number, z: number, yaw: number, paint?: number): Vehicle {
    const v = new Vehicle(this.d.cars, type, this.d.tex, this.carMats, paint);
    v.place(x, z, yaw);
    this.d.scene.add(v.group);
    this.parked.push(v);
    return v;
  }
  removeCar(v: Vehicle) {
    const i = this.parked.indexOf(v);
    if (i >= 0) this.parked.splice(i, 1);
    this.traffic.remove(v);
    if (this.inCar === v) return;
    v.dispose();
  }
  say(who: string, text: string, secs = 5) {
    this.hud.say(who, text, secs);
  }
  objective(html: string) {
    this.hud.objective(html);
  }
  marker(x: number, z: number, r = 3, color = 0xffd166) {
    this.markerOn = true;
    this.markerPos.set(x, 0, z);
    this.markerMesh.scale.set(r, 1, r);
    (this.markerMesh.material as THREE.MeshBasicMaterial).color.set(color);
  }
  clearMarker() {
    this.markerOn = false;
  }
  timer(secs: number | null) {
    this.hud.timer(secs);
  }
  heat(level: number) {
    const at = this.player.pos;
    while (this.police.level < level) this.police.crime(1, at);
  }
  get heatLevel() {
    return this.police.level;
  }
  pay(n: number) {
    this.money += n;
    this.audio.burst('cash');
    this.save();
  }
  toast(html: string) {
    this.hud.toast(html, 4);
  }
  get inCut() {
    return !!this.story.cut;
  }
  play(shots: Shot[]) {
    this.story.play(shots);
  }
  parkedCar(near: { x: number; z: number }, type: string, paint: number): Vehicle {
    const pk = this.kerbside.nearest(near.x, near.z, 600);
    if (!pk) return this.spawnCar(type, near.x, near.z, 0, paint);
    this.kerbside.take(pk.index);
    return this.spawnCar(type, pk.car.x, pk.car.z, pk.car.rot, paint);
  }
  routed(car: Vehicle, dest: { x: number; z: number }, cruise: number, runReds = false) {
    const i = this.parked.indexOf(car);
    if (i >= 0) this.parked.splice(i, 1);
    const ai = this.traffic.addRouted(car, dest, cruise, runReds);
    return ai?.dest ?? null;
  }
  ashore(x: number, z: number) {
    const m = this.d.city.map;
    if (m.isLand(x, z)) return { x, z };
    let best = { x, z }, bd = Infinity;
    for (const e of m.edgesNear(x, z, 400)) {
      const a = m.nodes[e.a], s = THREE.MathUtils.clamp((x - a.x) * e.dx + (z - a.z) * e.dz, 4, Math.max(4, e.len - 4)), px = a.x + e.dx * s, pz = a.z + e.dz * s, d = Math.hypot(px - x, pz - z);
      if (d < bd) (bd = d), (best = { x: px, z: pz });
    }
    return best;
  }
  item(x: number, z: number) {
    if (!this.itemMesh) {
      this.itemMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a5a2a, emissive: 0xffb347, emissiveIntensity: 0.9, roughness: 0.6 }));
      this.d.scene.add(this.itemMesh);
    }
    this.itemMesh.visible = true;
    this.itemMesh.position.set(x, this.kerbY(x, z) + 0.5, z);
  }
  clearItem() {
    if (this.itemMesh) this.itemMesh.visible = false;
  }
  giveAmmo(n: number) {
    this.arsenal.give('pistol', n);
    this.arsenal.select('pistol');
  }
  hour(h: number) {
    this.d.sky.hour = h;
  }
  chapter(n: number, title: string) {
    this.hud.banner(`CHAPTER ${['', 'ONE', 'TWO', 'THREE'][n] ?? n}`, title, '#c86bfa', 5);
  }
  boatMoored(x: number, z: number) {
    if (this.boat) return;
    const ko = this.d.city.kits.props.objects.get('boat_a');
    if (!ko) return;
    const mat = makeKitMaterial({ albedo: this.d.tex.albedo, normal: this.d.tex.normal, ao: ko.ao });
    const mesh = new THREE.Mesh(ko.geometry, mat);
    mesh.position.set(x, -0.85, z);
    mesh.castShadow = true;
    this.d.scene.add(mesh);
    this.boat = { mesh, t: 0, going: false };
  }
  boatAway(x: number, z: number) {
    this.boatMoored(x, z);
    if (this.boat) this.boat.going = true;
  }
  crewUp(ids: string[]) {
    this.crew.dismiss();
    if (ids.length) this.crew.hire(ids, this.me.pos);
  }
  bankJob(id: string, way: 'loud' | 'drill' | 'quiet', crew: string[]) {
    const b = this.banks.branches.find((q) => q.id === id) ?? this.banks.branches[0];
    this.banks.result = null;
    this.banks.start(b, way, crew, true);
    return { x: b.x, z: b.z };
  }
  get gunShop() {
    return this.shop.shops[0];
  }
  gift(k: string) {
    this.shop.gift = k;
  }
  fitted(id: 'pistol') {
    return this.arsenal.fitted[id] ?? {};
  }
  get bankResult() {
    return this.banks.result;
  }
  bankDrop() {
    if (!this.banks.job) this.banks.drop();
    else this.banks.lose();
  }
  toJet() {
    this.homes.blink(() => this.jets.goTo(), 0.4);
  }
  airFight(waves: number) {
    this.jets.fight.begin(waves);
  }
  get air() {
    const j = this.jets.piloted;
    return { flying: !!j, up: !!j && !j.grounded && j.pos.y > 60, won: this.jets.fight.beat, fighting: this.jets.fight.on };
  }
  credits() {
    const el = document.createElement('div');
    const sec = (h: string, ...lines: string[]) => `<h3>${h}</h3>${lines.map((l) => `<p>${l}</p>`).join('')}`;
    el.innerHTML = `<style>
      .sw-credits { position: fixed; inset: 0; z-index: 14; overflow: hidden; background: linear-gradient(180deg, rgba(8,6,16,.92), rgba(30,10,40,.9)); color: #fff; font-family: Barlow, sans-serif; text-align: center; cursor: pointer; }
      .sw-credits .roll { position: absolute; left: 0; right: 0; top: 100%; animation: sw-roll 46s linear forwards; }
      .sw-credits .t { font: 400 clamp(56px, 10vw, 130px)/1 Bungee, Barlow, sans-serif; background: linear-gradient(180deg, #ffe29a, #ff8fa3 55%, #c86bfa); -webkit-background-clip: text; background-clip: text; color: transparent; }
      .sw-credits h3 { margin: 56px 0 10px; font: 800 14px/1 Barlow; letter-spacing: .3em; color: #ffd166; text-transform: uppercase; }
      .sw-credits p { margin: 6px 0; font: 500 19px/1.4 Barlow; opacity: .9; }
      .sw-credits .end { margin-top: 90px; font: 800 26px/1.4 Barlow; letter-spacing: .2em; }
      .sw-credits .hint { position: fixed; right: 20px; bottom: 16px; font: 600 13px Barlow; opacity: .55; }
      @keyframes sw-roll { to { transform: translateY(calc(-100% - 100vh)); } }
    </style><div class="sw-credits"><div class="roll"><div class="t">SALTWATER</div><p style="letter-spacing:.3em;opacity:.7">CORAL BAY</p>
      ${sec('Starring', 'Nico Vega, the valet', 'Dahlia Reyes, the night manager', 'Teo, who has a boat', 'Bram, who has a garage', 'Silas Crane and the Harbor Kings')}
      ${sec('The city', 'Buildings modelled in Blender and Kiln', 'Textures and skies: Poly Haven CC0 scans', 'People: Microsoft Rocketbox avatars', '<a href="saltwater-credits.html" target="_blank" rel="noopener" style="color:#ffd166">Cars and street life: everybody who made them</a>')}
      ${sec('Built with', 'three.js and postprocessing', 'Blender 5 and Cycles', 'An original radio station, Coral 88.3, made of synthesisers')}
      ${sec('Chapters', ...CHAPTERS.slice(1).map((c, i) => `${['One', 'Two', 'Three'][i]}: ${c}`))}
      <div class="end">THE END</div><p style="margin-top:16px;opacity:.75">Coral Bay is still yours. Replay any mission from the pause menu.</p></div><div class="hint">click to skip</div></div>`;
    document.body.appendChild(el);
    this.creditsEl = el;
    const close = () => {
      el.remove();
      this.creditsEl = null;
    };
    el.addEventListener('click', close);
    setTimeout(close, 47000);
  }
  /** (asked for every frame by the next mission's marker; buildings don't move) */
  private lotOf = new Map<string, Lot>();
  lot(type: string, near: { x: number; z: number }): Lot {
    const key = `${type} ${near.x} ${near.z}`;
    let l = this.lotOf.get(key);
    if (!l) this.lotOf.set(key, (l = this.findLot(type, near)));
    return l;
  }
  private findLot(type: string, near: { x: number; z: number }): Lot {
    let best: Lot | null = null, bd = Infinity;
    for (const l of this.d.city.map.lots) {
      if (l.type !== type) continue;
      const dd = Math.hypot(l.x - near.x, l.z - near.z);
      if (dd < bd) {
        bd = dd;
        best = l;
      }
    }
    return best ?? this.d.city.map.lots[0];
  }
  /** the point in front of a lot's facade (out metres from its front), facing the street */
  front(l: Lot, out = 6) {
    const fx = Math.sin(l.rot), fz = Math.cos(l.rot);
    const depth = Math.abs(fx) > 0.5 ? l.hw : l.hd;
    return { x: l.x + fx * (depth + out), z: l.z + fz * (depth + out), yaw: l.rot };
  }
  race(start: { x: number; z: number; yaw: number }, pts: { x: number; z: number }[]) {
    const racers: Vehicle[] = [];
    // three rivals from the fast ones, a different field each time
    const pool = ['tarpon', 'stiletto', 'sports', 'vortex', 'ta', 'gt', 'muscle', 'rally'];
    const types: string[] = [];
    while (types.length < 3) {
      const t = pool[Math.floor(Math.random() * pool.length)];
      if (!types.includes(t)) types.push(t);
    }
    const paints = types.map((t) => CAR_SPECS[t].paints[Math.floor(Math.random() * CAR_SPECS[t].paints.length)]);
    for (let i = 0; i < 3; i++) {
      const side = (i % 2 ? 1 : -1) * 3.6;
      const back = 7 * (i + 1) * 0.6;
      const fx = Math.sin(start.yaw), fz = Math.cos(start.yaw);
      const v = this.spawnCar(types[i], start.x - fx * back + fz * side, start.z - fz * back - fx * side, start.yaw, paints[i]);
      v.driver = 'ai';
      racers.push(v);
    }
    const st = { racers, pts, k: racers.map(() => 0), finished: [] as number[] };
    this.raceState = st;
    const self = this;
    return {
      racers,
      place() {
        const me = self.inCar;
        if (!me) return 4;
        // progress = checkpoints done + nearness to the next
        const prog = (v: Vehicle, k: number) => k - (k < pts.length ? Math.hypot(v.pos.x - pts[k].x, v.pos.z - pts[k].z) / 1000 : 0);
        const myK = (self.missions.state.k as number | undefined) ?? 0;
        const mine = prog(me, myK);
        let place = 1;
        racers.forEach((r, i) => {
          if (st.finished.includes(i) || prog(r, st.k[i]) > mine) place++;
        });
        return place;
      },
      done() {
        return st.finished.length >= racers.length;
      },
      cleanup() {
        for (const r of racers) self.removeCar(r);
        self.raceState = null;
      },
    };
  }

  // ------------------------------------------------------------------- vehicles
  private nearestCar(maxD: number): Vehicle | null {
    let best: Vehicle | null = null, bd = maxD;
    for (const v of this.allVehicles) {
      if (v.sinking > 0) continue;
      const door = v.doorPos(this.tmpV);
      const d = Math.min(door.distanceTo(this.me.pos), v.pos.distanceTo(this.me.pos) - v.halfW);
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }

  enter(v: Vehicle) {
    // take it from traffic (the driver jumps out and runs)
    if (v.driver === 'ai' && this.traffic.cars.includes(v)) {
      if (v.type === 'police') this.police.crime(1, v.pos);
      this.traffic.release(v);
      this.parked.push(v);
      this.peds.scare(v.pos.x, v.pos.z, 15);
      this.audio.burst('glass', 0.5, 0);
      if (this.police.watching(v.pos, 50)) this.police.crime(1, v.pos);
    }
    if (v.driver === 'police') {
      // a cruiser: a serious crime
      const i = this.police.cops.findIndex((c) => c.car === v);
      if (i >= 0) {
        this.police.cops[i].officer?.dispose();
        this.police.cops[i].mate?.dispose();
        this.police.cops.splice(i, 1);
        this.parked.push(v);
      }
      this.police.crime(1, v.pos);
    }
    v.driver = 'player';
    v.ai = null;
    this.inCar = v;
    this.me.state = 'car';
    this.me.vehicle = v;
    v.body.add(this.me.root);
    v.seatLocal(this.me.root.position);
    this.me.root.rotation.set(0, 0, 0);
    this.camYaw = v.yaw + Math.PI;
    this.hud.area(CAR_SPECS[v.type].name, v.type === 'police' ? 'Police cruiser' : 'Get in, drive');
  }

  exit() {
    const v = this.inCar!;
    if (v.speed > 4) return;
    v.driver = null;
    v.throttle = 0;
    v.brake = 1;
    v.handbrake = true;
    v.siren = false;
    this.inCar = null;
    this.d.scene.add(this.me.root);
    this.me.state = 'idle';
    this.me.vehicle = null;
    const door = v.doorPos();
    this.me.pos.copy(door);
    this.me.pos.y = 0.15;
    this.me.heading = v.yaw + Math.PI / 2;
    if (!this.parked.includes(v)) this.parked.push(v);
  }

  // ------------------------------------------------------------------- combat (the guns are in arsenal.ts)
  punch() {
    const fx = Math.sin(this.me.heading), fz = Math.cos(this.me.heading);
    this.audio.burst('punch', 0.6, 0);
    for (const h of [...this.peds.list, ...this.police.officers, ...this.story.gangHumans, ...this.gangs.humans]) {
      if (!h.alive || h.state === 'down') continue;
      const dx = h.pos.x - this.me.pos.x, dz = h.pos.z - this.me.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.6 && (dx * fx + dz * fz) / (d || 1) > 0.4) {
        h.knock(dx, dz, 3);
        this.audio.burst('thud', 0.8, 0);
        this.peds.scare(this.me.pos.x, this.me.pos.z, 12);
        if (this.police.watching(this.me.pos, 40) || this.police.officers.includes(h)) this.police.crime(0.5, this.me.pos);
        break;
      }
    }
  }

  dropCash(x: number, z: number, amount: number) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.16), new THREE.MeshStandardMaterial({ color: 0x5cbf6a, emissive: 0x2a8a3a, emissiveIntensity: 1.2 }));
    m.position.set(x, 0.3, z);
    this.d.scene.add(m);
    this.pickups.push({ mesh: m, x, z, amount, t: 30 });
  }

  hurt(n: number, from?: THREE.Vector3) {
    if (this.health <= 0 || this.apocalypse?.active) return;
    let k = n;
    if (this.armour > 0) {
      const a = Math.min(this.armour, k * 0.7);
      this.armour -= a;
      k -= a;
    }
    this.health -= k;
    this.hurtT = 0.6;
    if (from) this.shake = Math.max(this.shake, 0.08);
    if (this.health <= 0) {
      this.health = 0;
      this.deadT = 4.5;
      this.hud.banner('TAKEN DOWN', 'Coral Bay General will patch you up', '#ff6b6b', 4);
      if (this.inCar) this.exit();
      if (this.jets.flying) this.jets.exit(true);
      this.me.kill(Math.random() - 0.5, Math.random() - 0.5);
    }
  }

  private respawn(where: { x: number; z: number }, cost: number) {
    this.banks.lose();
    this.homes.leave(true);
    this.casinos?.leave(true);
    this.phone.close();
    this.money = Math.max(0, this.money - cost);
    this.health = 100;
    this.police.reset();
    if (this.inCar) this.exit();
    if (this.jets.flying) this.jets.exit(false);
    this.extras.eject();
    this.me.state = 'idle';
    this.me.health = 100;
    this.me.revive();
    this.me.root.quaternion.identity();
    this.me.pos.set(where.x, 0.15, where.z);
    if (inStory()) this.arsenal.scrape();
    else this.arsenal.refill();
    if (this.missions.active) {
      this.hud.toast(`Mission failed: ${this.missions.fail('You went down.')} Press <kbd>Enter</kbd> to retry.`, 7);
      this.story.clearAll();
      this.retryT = 14;
    }
    this.save();
  }

  heli!: AirUnit;
  /** how fast whoever the camera is on is going */
  get focusSpeed() {
    return this.inCar ? this.inCar.speed : this.me.vel.length();
  }
  /** guns in the hands of everybody who shoots: the Kings and the police */
  private arms = new Map<Human, Armed>();
  private armUp(dt: number) {
    const P = this.player.pos, cam = this.d.camera.position, at = P.clone().setY(P.y + 1.2);
    const use = (h: Human, kind: 'pistol' | 'carbine' | 'smg', up: boolean) => {
      let a = this.arms.get(h);
      if (!a) this.arms.set(h, (a = new Armed(h, kind)));
      a.pose(dt, this.d.scene, this.arsenal, up ? at : null, cam);
    };
    this.story.gang.forEach((g, i) => use(g.h, g.boss ? 'carbine' : i % 3 === 1 ? 'smg' : 'pistol', g.alert));
    for (const m of this.gangs.members) if (m.h.alive) use(m.h, m.gun, m.alert);
    for (const o of this.police.officers) use(o, this.police.level > 3 ? 'carbine' : 'pistol', o.state !== 'cower');
    for (const [h, a] of this.arms) if (!h.root.parent || !h.alive) a.dispose(), this.arms.delete(h);
  }

  /** start a mission where it begins (retry, replay): walk Nico there and put the giver beside him */
  startMission(ms: (typeof MISSIONS)[number], replay = false) {
    if (this.missions.active) return;
    this.events.clear();
    if (this.missions.index > 0) this.helpT = 0;
    if (!this.banks.job) this.banks.drop();
    this.homes.leave(true);
    this.casinos?.leave(true);
    this.police.reset();
    if (this.inCar) {
      this.inCar.vel.set(0, 0);
      this.exit();
    }
    this.story.clearAll();
    const w = ms.where(this);
    this.me.pos.set(w.x - 1.2, this.kerbY(w.x - 1.2, w.z), w.z);
    this.health = Math.max(this.health, 100);
    const st = ms.stand?.(this) ?? { x: w.x + 1.4, z: w.z + 0.9 };
    this.story.place(ms.giver, st.x, st.z, 0);
    this.missions.begin(ms, replay);
  }

  // ------------------------------------------------------------------- signals
  private buildSignals(): THREE.InstancedMesh {
    const city = this.d.city;
    const lamps = city.kits.props.objects.get('signal')?.lamps ?? [];
    const sigs = city.signals;
    const n = sigs.length * lamps.length;
    // (perf) a light sphere, and only the bulbs near the camera are drawn (updateSignals): all 7.5k of them at
    // 160 triangles were a million triangles a frame
    const geo = new THREE.SphereGeometry(0.11, 7, 5);
    const mat = new THREE.MeshBasicMaterial({ color: LITE ? new THREE.Color(0.85, 0.85, 0.85) : new THREE.Color(6, 6, 6), toneMapped: true });
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
    const m4 = new THREE.Matrix4();
    let i = 0;
    for (const s of sigs) {
      // which junction, which axis it faces
      let node = 0, bd = Infinity;
      for (const nd of city.map.nodes) {
        const dd = Math.hypot(nd.x - s.x, nd.z - s.z);
        if (dd < bd) {
          bd = dd;
          node = nd.id;
        }
      }
      const c = Math.cos(s.rot), sn = Math.sin(s.rot);
      const fx = sn, fz = c; // heads face local +z
      const vertical = Math.abs(fz) > Math.abs(fx);
      for (const [bx, by, bz] of lamps) {
        // Blender (x, y, z) -> game local (x, z, -y)
        const lx = bx, ly = bz, lz = -by + 0.06;
        const wx = s.x + lx * c + lz * sn, wz = s.z - lx * sn + lz * c;
        m4.makeTranslation(wx, ly, wz);
        im.setMatrixAt(i, m4);
        // which bulb: top red, middle amber, bottom green (by height within the head)
        const row = Math.round((6.35 - ly) / 0.35);
        this.signalInfo.push({ node, vertical, color: Math.max(0, Math.min(2, row)), x: wx, y: ly, z: wz });
        i++;
      }
    }
    im.count = i;
    im.frustumCulled = false;
    this.d.scene.add(im);
    return im;
  }

  private updateSignals() {
    const col = new THREE.Color();
    const m4 = new THREE.Matrix4();
    const nodes = this.d.city.map.nodes;
    const cp = this.d.camera.position;
    let i = 0;
    for (const s of this.signalInfo) {
      if (Math.abs(s.x - cp.x) > 260 || Math.abs(s.z - cp.z) > 260) continue;
      this.signalMesh.setMatrixAt(i, m4.makeTranslation(s.x, s.y, s.z));
      const st = this.traffic.signal(nodes[s.node], s.vertical);
      const lit = (st === 'r' && s.color === 0) || (st === 'a' && s.color === 1) || (st === 'g' && s.color === 2);
      if (!lit) col.setRGB(0.02, 0.02, 0.02);
      else if (s.color === 0) col.setRGB(1, 0.05, 0.03);
      else if (s.color === 1) col.setRGB(1, 0.5, 0.02);
      else col.setRGB(0.1, 1, 0.45);
      this.signalMesh.setColorAt(i, col);
      i++;
    }
    this.signalMesh.count = i;
    // (upload only the part in use)
    const im = this.signalMesh.instanceMatrix, ic = this.signalMesh.instanceColor;
    im.clearUpdateRanges();
    im.addUpdateRange(0, i * 16);
    im.needsUpdate = true;
    if (ic) {
      ic.clearUpdateRanges();
      ic.addUpdateRange(0, i * 3);
      ic.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------------- update
  update(dt: number) {
    const i = this.input;
    this.frameNo++;
    this.kerbside.update(dt, this.d.camera.position, this.d.camera);
    // the big map holds the world still
    if (this.extras.mapOpen) {
      if (i.hit('KeyM') || i.hit('Escape')) this.extras.closeMap();
      i.endFrame();
      return;
    }
    if (i.hit('KeyM') && this.started && !this.paused && !this.story.cut) {
      this.extras.openMap();
      i.endFrame();
      return;
    }
    if ((i.hit('KeyT') || i.hit('Slash')) && this.started && !this.paused && !this.chat.open && !this.story.cut) {
      this.chat.show();
      i.endFrame();
      return;
    }
    if (this.shop.open) {
      if (i.hit('Escape') || i.hit('KeyV') || this.health <= 0 || this.story.cut) this.homes.blink(() => this.shop.close(), 0.16);
    } else if (this.garage.open) {
      if (i.hit('Escape') || i.hit('KeyV') || !this.garage.canOpen()) this.garage.close();
    } else if (i.hit('KeyV') && this.started && !this.paused && !this.story.cut && !this.jets.flying && !this.homes.inside) {
      this.phone.close();
      if (this.inCar) this.garage.show();
      else if (!inStory()) this.shop.show();
      else {
        const s = this.shop.nearest(this.me.pos.x, this.me.pos.z);
        if (!this.missions.active) this.extras.waypoint = { x: s.x, z: s.z };
        this.hud.toast(`Guns are fitted at a gun shop. <b>${s.name}</b> is ${Math.round(Math.hypot(s.x - this.me.pos.x, s.z - this.me.pos.z))} m away${this.missions.active ? '' : ', on your radar'}.`, 5);
      }
    } else if (this.started && !this.paused && !this.story.cut && i.hit('KeyP')) this.phone.toggle();
    else if (this.phone.open && (i.hit('Escape') || (i.locked && this.phone.age > 0.6) || this.story.cut || this.health <= 0)) this.phone.close();
    else if (i.hit('Escape')) this.togglePause();
    this.phone.update(dt);
    if (this.paused) {
      // the title: a slow drift along the beach strip
      if (!this.started) {
        const t = performance.now() / 1000;
        const z = -300 + ((t * 3) % 600);
        this.d.camera.position.set(680 + Math.sin(t * 0.05) * 20, 24 + Math.sin(t * 0.07) * 4, z);
        this.d.camera.lookAt(560, 8, z + 70);
        this.focus.copy(this.d.camera.position).setY(0);
      }
      i.endFrame();
      return;
    }
    // slow motion (stunt jumps): the world runs slower than the clock
    const realDt = dt;
    dt *= this.extras.timeScale;
    const city = this.d.city;
    const world = city.collide;
    // ---------------- look
    const sens = 0.0023;
    if (i.locked) {
      this.camYaw -= i.mouseDX * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - i.mouseDY * sens, -1.2, this.jets.flying ? 1.3 : 0.6);
      if (Math.abs(i.mouseDX) + Math.abs(i.mouseDY) > 0) this.camLookT = 1.6;
    }
    this.camYaw -= i.lookX * 2.4 * dt;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch - i.lookY * 1.6 * dt, -1.2, this.jets.flying ? 1.3 : 0.6);
    if (i.wheel && (this.inCar || this.extras.ride)) this.camDist = THREE.MathUtils.clamp(this.camDist + i.wheel * 0.6, 2.5, 9);
    this.camLookT -= dt;
    // ---------------- death / arrest
    if (this.health <= 0) {
      this.deadT -= dt;
      this.me.move(dt, new THREE.Vector2(), world, this.groundY);
      // (home, if there is one, and no bill)
      const bed = this.homes.bed();
      if (this.deadT <= 0) this.respawn(bed ?? HOSPITAL, bed ? 0 : 150);
    } else if (this.police.bustT > 3.5 && this.bustedT <= 0) {
      this.bustedT = 4;
      this.hud.banner('IN CUFFS', 'A night in the county lockup', '#7cc6ff', 4);
    }
    if (this.bustedT > 0) {
      this.bustedT -= dt;
      if (this.bustedT <= 0) this.respawn(STATION, 300);
    }
    const alive = this.health > 0 && this.bustedT <= 0 && !this.garage.open && !this.shop.open;
    // (prompts are set afresh each frame by whatever is near)
    if (this.inCar || this.jets.flying) this.hud.prompt(null);
    // ---------------- player (a cutscene holds him still and owns the camera)
    if (this.story.cut) {
      if (i.hit('Space') || i.hit('Enter') || i.hit('KeyE')) this.story.skip();
      else this.story.updateCut(dt, this.d.camera);
      if (this.inCar) {
        const v = this.inCar;
        v.throttle = 0;
        v.brake = 1;
        v.handbrake = true;
        v.step(dt, world, this.groundY);
      } else this.me.move(dt, new THREE.Vector2(), world, this.groundY);
      this.hud.prompt(null);
    } else if (this.jets.flying) this.jets.pilotUpdate(dt, alive);
    else if (this.inCar) this.driveUpdate(dt, alive);
    else if (this.extras.ride) this.extras.rideUpdate(dt, alive);
    else {
      if (this.fishing.busy) {
        this.aiming = false;
        this.fishing.update(dt);
      } else {
        this.footUpdate(dt, alive);
        if (alive && !this.homes.inside) this.fishing.offer();
      }
      this.arsenal.pose(dt);
    }
    if (this.extras.ride || this.story.cut || this.jets.flying) this.arsenal.carInput(0, false);
    this.hud.root.style.opacity = this.story.cut || this.garage.open || this.shop.open ? '0' : '';
    // ---------------- other vehicles + people
    let P = this.player.pos;
    // (a cutscene somewhere else: the street there is the one that is busy)
    const cp0 = this.d.camera.position;
    if (this.story.cut && Math.hypot(cp0.x - P.x, cp0.z - P.z) > 45) {
      const e = this.d.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, o = Math.min(40, cp0.y * 2);
      P = new THREE.Vector3(cp0.x - (e[8] / l) * o, 0, cp0.z - (e[10] / l) * o);
    }
    this.focus.copy(P);
    const obstacles: { x: number; z: number; r: number }[] = [];
    if (!this.inCar) obstacles.push({ x: this.me.pos.x, z: this.me.pos.z, r: 0.5 });
    for (const h of this.peds.list) if (h.alive && this.kerbY(h.pos.x, h.pos.z) === 0) obstacles.push({ x: h.pos.x, z: h.pos.z, r: 0.5 });
    const all = this.allVehicles;
    // high in the jet: the streets below can be quieter
    const high = this.jets.flying && P.y - Math.max(0, this.groundY(P.x, P.z)) > 60;
    const crowd = this.gather.at ? (LITE ? 8 : 14) : 0;
    this.traffic.max = LITE ? Math.round((high ? 8 : 15) * this.crowd) : high ? 12 : this.fps < 30 ? 30 : this.fps < 42 ? 44 : 62;
    this.traffic.update(dt, P, obstacles, this.d.sky.night, all);
    this.peds.max = LITE ? Math.round((high ? 4 : 13) * this.crowd) : high ? 6 : this.fps < 40 ? 18 : 30;
    this.peds.max += crowd;
    this.kerbside.crowd = this.crowd;
    this.peds.alert = !!(this.aiming || this.police.level > 0 || this.arsenal.hot > 0);
    this.peds.update(dt, P, all);
    this.crowd2.much = (LITE ? this.crowd : this.fps < 32 ? 0.45 : this.fps < 42 ? 0.7 : 1) * (this.gather.at ? 0.5 : 1);
    this.crowd2.update(dt, P, this.d.sky.hour, this.d.camera, high);
    this.life.update(dt, P, this.d.camera, this.d.sky.hour, this.d.sky.night, high ? 0 : this.inCar ? 0.45 : 1);
    P = this.player.pos;
    this.police.night = this.d.sky.night;
    this.police.threat = this.arsenal.hot > 0 || (this.aiming && this.arsenal.crosshairOn);
    this.police.update(dt, { pos: P, vel: this.inCar ? this.inCar.vel : this.me.vel, inCar: this.inCar, alive: this.health > 0 }, this.los, (n, from) => this.hurt(n, from), all);
    this.heli.update(dt);
    this.story.update(dt, { pos: P, inCar: this.inCar, alive: this.health > 0, speed: this.inCar ? this.inCar.speed : this.me.vel.length() }, this.los, (n, from) => this.hurt(n, from), all);
    if (this.boat) {
      // Teo's boat heads out across the bay
      const b = this.boat;
      if (b.going) b.t += dt;
      const sp = b.going ? Math.min(11, b.t * 0.7) : 0;
      const yaw = b.t > 14 ? Math.min(0.5, (b.t - 14) * 0.04) : 0;
      b.mesh.rotation.y = yaw;
      b.mesh.position.x += Math.cos(yaw) * sp * dt;
      b.mesh.position.z -= Math.sin(yaw) * sp * dt;
      b.mesh.position.y = -0.85 + Math.sin(performance.now() / 770) * 0.04;
      b.mesh.rotation.z = Math.sin(b.t * 0.9) * 0.02;
      b.mesh.rotation.x = -Math.min(0.06, sp * 0.006);
      if (b.t > 90) {
        this.d.scene.remove(b.mesh);
        this.boat = null;
      }
    }
    for (const v of this.parked) if (v !== this.inCar) {
      v.throttle = 0;
      // left on the handbrake: it stays put, but a good shove moves it (the foot brake is reverse gear at a standstill)
      const racer = !!this.raceState?.racers.includes(v);
      v.brake = racer ? 1 : 0;
      v.handbrake = !racer;
      v.step(dt, world, this.groundY);
    }
    this.updateRace(dt);
    this.carCollisions(dt);
    this.tyreFx(dt);
    this.extras.update(realDt, dt);
    this.arsenal.update(dt);
    this.gore.update(dt);
    this.jets.update(dt);
    this.drift.update(dt);
    this.gather.update(dt);
    this.banks.update(dt);
    this.crew.update(dt);
    this.events.update(dt);
    this.guide.update(dt);
    this.armUp(dt);
    this.homes.update(dt);
    this.fronts.update(dt);
    this.casinos.update(dt);
    this.gangs.update(dt);
    this.holdups.update(dt);
    this.market.update(dt);
    this.shop.update();
    this.valet.update(dt);
    this.apocalypse.update(realDt);
    // cruisers knocked out of a chase are parked cars now (take one), the fallen stay a while
    while (this.police.abandoned.length) {
      const v = this.police.abandoned.pop()!;
      if (!this.parked.includes(v)) this.parked.push(v);
    }
    while (this.police.fallen.length > 10) this.police.fallen.shift()!.dispose();
    // people hit by cars: police see it
    // ---------------- missions
    const r = this.missions.update(dt);
    if (r?.passed) {
      if (!this.missions.replaying) this.market.storyDone(r.passed.title);
      const pay = this.missions.replaying ? Math.round(r.passed.reward / 4) : r.passed.reward;
      if (!r.chain && r.passed !== MISSIONS[MISSIONS.length - 1]) this.hud.banner('MISSION PASSED', `${r.passed.title} · +$${pay.toLocaleString()}`, '#ffd166', 4.5);
      this.audio.burst('pass');
      this.story.clearAll();
      if (!r.chain && r.passed !== MISSIONS[MISSIONS.length - 1]) this.hud.objective('');
      if (r.chain) this.missions.begin(r.chain);
      this.save();
    } else if (r?.failed) {
      this.hud.banner('MISSION FAILED', r.failed, '#ff6b6b', 4.5);
      this.story.clearAll();
      this.retryT = 14;
      this.hud.toast('Press <kbd>Enter</kbd> to retry the mission', 6);
    }
    if (this.retryT > 0) {
      this.retryT -= dt;
      if (i.hit('Enter') && this.health > 0 && this.missions.lastFailed && !this.missions.active) {
        this.retryT = 0;
        this.startMission(this.missions.lastFailed, this.missions.replaying);
      }
    }
    const sp = this.missions.startPoint();
    this.startMarker.visible = !!sp && !this.d.params.has('nohud');
    if (sp && !this.missions.active && !this.story.cut) {
      // the mission's giver waits by the marker
      const nm = this.missions.next!;
      const gid = nm.giver;
      const a = this.story.actor(gid);
      const st = nm.stand?.(this) ?? { x: sp.x + 1.4, z: sp.z + 0.9 };
      const gx = st.x, gz = st.z;
      if (!a || Math.hypot(a.pos.x - gx, a.pos.z - gz) > 4) this.story.place(gid, gx, gz, 0);
    }
    if (sp) {
      this.startMarker.position.set(sp.x, 1.3 + Math.sin(performance.now() / 400) * 0.08, sp.z);
      const d = Math.hypot(P.x - sp.x, P.z - sp.z);
      if (d < 2.5 && !this.inCar) {
        this.hud.prompt(`<kbd>E</kbd>${this.missions.next!.title} · ${CAST[this.missions.next!.giver]?.name ?? ''}`);
        if (i.hit('KeyE') && this.police.level === 0) this.missions.begin();
      }
    }
    this.markerMesh.visible = this.markerOn && !!this.missions.active && !this.story.cut;
    if (this.story.cut) this.startMarker.visible = false;
    if (this.markerMesh.visible) this.markerMesh.position.set(this.markerPos.x, 1.1 + this.groundY(this.markerPos.x, this.markerPos.z), this.markerPos.z);
    // ---------------- pickups
    for (let k = this.pickups.length - 1; k >= 0; k--) {
      const pk = this.pickups[k];
      pk.t -= dt;
      pk.mesh.rotation.y += dt * 3;
      pk.mesh.position.y = 0.35 + Math.sin(performance.now() / 300) * 0.06;
      if (Math.hypot(P.x - pk.x, P.z - pk.z) < 1.4) {
        this.money += pk.amount;
        this.audio.burst('cash', 0.6);
        pk.t = 0;
      }
      if (pk.t <= 0) {
        pk.mesh.removeFromParent();
        this.pickups.splice(k, 1);
      }
    }
    // ---------------- signals, lamps, headlights
    this.signalT -= dt;
    if (this.signalT <= 0) {
      this.signalT = 0.25;
      this.updateSignals();
    }
    const night = this.d.sky.night;
    this.lampPools.update(night);
    const hv = this.inCar;
    const s = this.headlight;
    if (this.shop.open) this.shop.light(s);
    else if (!hv || night < 0.35) s.intensity = 0;
    else {
      const fx = Math.sin(hv.yaw), fz = Math.cos(hv.yaw);
      s.position.set(hv.pos.x + fx * hv.halfL, hv.pos.y + 0.75, hv.pos.z + fz * hv.halfL);
      s.target.position.set(hv.pos.x + fx * 30, hv.pos.y, hv.pos.z + fz * 30);
      s.target.updateMatrixWorld();
      s.intensity = 280;
    }
    // ---------------- HUD
    const fast = this.inCar ? this.inCar.speed : this.extras.ride ? Math.abs(this.extras.ride.speed) : 0;
    // (a shaken camera is not speed: a crash would smear its own smoke into bars)
    this.d.pipe.speedBlur = this.story.cut || this.shake > 0.02 ? 0 : this.jets.flying ? THREE.MathUtils.clamp((this.jets.piloted!.speed - 90) / 80, 0, 0.45) : THREE.MathUtils.clamp((fast - 24) / 30, 0, 1) * (this.inCar?.airborne ? 0.5 : 1);
    if (this.helpT > 0) this.helpT -= realDt;
    this.hud.root.classList.toggle('flying', this.jets.flying);
    this.hud.helpOn = this.helpT > 0 && !this.story.cut && !this.phone.open;
    this.updateHud(dt);
    // the nearest light bar sweeps the street round it
    let bar: Vehicle | null = null, barD = 70;
    for (const v of this.allVehicles) {
      const dd = v.siren ? v.pos.distanceTo(P) : Infinity;
      if (dd < barD) {
        barD = dd;
        bar = v;
      }
    }
    this.fx.beacon = bar ? { at: this.beaconAt.set(bar.pos.x, bar.pos.y + 2.1, bar.pos.z), phase: bar.sirenPhase, k: 18 + night * 48 } : null;
    this.fx.update(dt);
    this.d.city.loose?.update(dt, this.d.camera.position, (x, y, z, r) => this.d.city.inView(x, y, z, r));
    // ---------------- camera
    if (this.apocalypse.active) this.apocalypse.camera(realDt);
    else if (this.jets.flying) this.jets.camera(dt);
    else if (this.garage.open) this.garage.camera(dt);
    else if (this.shop.open) this.shop.camera(dt);
    else if (!this.story.cut) this.updateCamera(dt);
    // cars swap to their light versions a little way off
    const cp = this.d.camera.position;
    for (const v of this.allVehicles) v.setLod(Math.abs(v.pos.x - cp.x) + Math.abs(v.pos.z - cp.z) > (LITE ? 24 : 42));
    if (this.fleet) {
      this.fleet.update(this.allVehicles, this.d.sky.night, (x, y, z, r) => this.d.city.inView(x, y, z, r));
    }
    if (this.contacts) this.lite();
    // ---------------- audio
    let sirenD = Infinity, sirenPh = 0;
    for (const c of this.police.cops) {
      if (!c.car.siren) continue;
      const d = c.car.pos.distanceTo(P);
      if (d < sirenD) {
        sirenD = d;
        sirenPh = c.car.sirenPhase;
      }
    }
    this.audio.update(dt, { inCar: !!this.inCar, speed: this.inCar?.speed ?? 0, throttle: this.inCar?.throttle ?? 0, slip: this.inCar?.slip ?? 0, sirenD, sirenPhase: sirenPh, beachD: Math.abs(P.x - 690), radio: this.radioOn, night, superCar: this.inCar?.type === 'stiletto' || this.inCar?.type === 'tarpon' || this.inCar?.type === 'vortex', rpm: this.inCar?.drive.rpm, shifting: (this.inCar?.drive.shift ?? 0) > 0, jet: this.jets.flying ? this.jets.piloted!.throttle + (i.down('ShiftLeft') ? 0.5 : 0) : -1 });
    // ---------------- save now and then
    this.saveT -= dt;
    if (this.saveT <= 0) {
      this.saveT = 20;
      this.save();
    }
    i.endFrame();
  }

  /** the light renderer's own: everybody's contact shadow in one draw, your headlights, the flash of a shot */
  private lite() {
    const c = this.contacts!;
    c.start();
    for (const v of this.allVehicles) if (v.sinking === 0 && !v.airborne && !v.tumble && Math.abs(v.pos.x - this.focus.x) + Math.abs(v.pos.z - this.focus.z) < 190) c.add(v.pos.x, v.pos.y + 0.04, v.pos.z, v.yaw, v.halfW * 2.44, v.halfL * 2.2);
    // (people have none: a dark square under their feet looked like a box they stood on)
    c.done();
    const s = this.headlight;
    if (s.intensity > 0) {
      L.uHeadAt.value.copy(s.position);
      L.uHeadDir.value.subVectors(s.target.position, s.position).normalize().multiplyScalar(this.shop.open ? 1.6 : 34);
    } else L.uHeadDir.value.set(0, 0, 0);
    const f = this.fx.flash;
    L.uFlash.value.set(f.position.x, f.position.y, f.position.z, f.intensity * 0.25);
    L.uFlashC.value.copy(f.color);
  }

  private footUpdate(dt: number, alive: boolean) {
    const i = this.input;
    const me = this.me;
    const want = new THREE.Vector2();
    this.arsenal.footInput(dt, alive);
    if (alive && me.state !== 'down' && me.state !== 'dead') {
      const fwd = new THREE.Vector2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
      const right = new THREE.Vector2(-fwd.y, fwd.x);
      want.addScaledVector(fwd, i.moveY).addScaledVector(right, i.moveX);
      if (want.lengthSq() > 1) want.normalize();
      const run = i.down('ShiftLeft') || i.down('ShiftRight');
      want.multiplyScalar((this.aiming ? 1.6 : run ? 6.2 : 2.0) * this.arsenal.speedK);
      // the jet: climb in
      const own = this.banks.foot() ?? this.homes.foot() ?? this.casinos.foot() ?? this.fronts.foot() ?? this.shop.foot() ?? this.holdups.foot();
      const jn = own ? null : this.jets.near(me.pos);
      if (jn) {
        this.hud.prompt('<kbd>F</kbd>Fly the fighter jet');
        if (i.hit('KeyF')) {
          this.jets.enter(jn);
          this.hud.toast('Look where you want to go. <kbd>W</kbd> throttle up, past ~120 mph look up to take off. <kbd>Shift</kbd> burner · <kbd>LMB</kbd> cannon · <kbd>RMB</kbd> missile · <kbd>Space</kbd> bomb', 8);
          i.endFrame();
          return;
        }
      }
      // car: get in
      const near = jn || own ? null : this.nearestCar(2.4);
      if (own) this.hud.prompt(own);
      else if (near && near.sinking <= 0) {
        this.hud.prompt(`<kbd>F</kbd>${near.driver === 'ai' ? 'Take the car' : near.driver === 'police' ? 'Take the cruiser' : 'Get in'} · ${CAR_SPECS[near.type].name}`);
        if (i.hit('KeyF')) {
          this.enter(near);
          i.endFrame();
          return;
        }
      } else if (this.kerbside.nearest(me.pos.x, me.pos.z, 1.6)) {
        const pk = this.kerbside.nearest(me.pos.x, me.pos.z, 1.6)!;
        this.hud.prompt(`<kbd>F</kbd>Break in · ${CAR_SPECS[pk.car.type].name}`);
        if (i.hit('KeyF')) {
          this.kerbside.take(pk.index);
          const v = this.spawnCar(pk.car.type, pk.car.x, pk.car.z, pk.car.rot, pk.car.paint);
          this.audio.burst('glass', 0.5, 0);
          this.peds.scare(v.pos.x, v.pos.z, 12);
          this.enter(v);
          i.endFrame();
          return;
        }
      } else if (this.extras.boatNear()) {
        this.hud.prompt('<kbd>F</kbd>Take the speedboat');
        if (i.hit('KeyF')) {
          this.extras.board(this.extras.boatNear()!);
          i.endFrame();
          return;
        }
      } else if (!this.missions.startPoint() || Math.hypot(me.pos.x - this.missions.startPoint()!.x, me.pos.z - this.missions.startPoint()!.z) > 2.5) this.hud.prompt(null);
      // face the aim
      if (this.aiming || this.arsenal.crosshairOn || (i.mouse(0) && this.arsenal.weapon !== 'fists')) me.heading = this.camYaw + Math.PI;
      // knocked by cars
      for (const v of this.allVehicles) {
        if (v.speed < 3) continue;
        const dx = me.pos.x - v.pos.x, dz = me.pos.z - v.pos.z;
        const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
        const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
        if (Math.abs(along) < v.halfL + 0.3 && Math.abs(side) < v.halfW + 0.3) {
          me.knock(v.vel.x, v.vel.y, Math.min(8, v.speed * 0.5));
          this.hurt(v.speed * 2.2);
        }
      }
      // push through crowds
      for (const h of this.peds.list) {
        const dx = me.pos.x - h.pos.x, dz = me.pos.z - h.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.7 && d > 1e-4 && h.alive) {
          me.pos.x += (dx / d) * (0.7 - d) * 0.5;
          me.pos.z += (dz / d) * (0.7 - d) * 0.5;
          h.pos.x -= (dx / d) * (0.7 - d) * 0.5;
          h.pos.z -= (dz / d) * (0.7 - d) * 0.5;
        }
      }
    }
    me.kerb = this.kerbY(me.pos.x, me.pos.z);
    // water: swim (slowly) back to land
    if (this.groundY(me.pos.x, me.pos.z) < -2) {
      want.multiplyScalar(0.4);
      me.pos.y = -1.2;
      me.kerb = -1.2;
    }
    me.move(dt, want, this.d.city.collide, (x, z) => Math.max(-1.2, this.groundY(x, z)));
  }

  private seatT = 1;
  private driveUpdate(dt: number, alive: boolean) {
    const i = this.input;
    const v = this.inCar!;
    this.arsenal.carInput(dt, alive);
    if (this.aiming) this.camLookT = Math.max(this.camLookT, 0.4);
    if (!alive) {
      v.throttle = v.brake = 0;
    } else {
      const steerIn = i.steer;
      v.steer += (steerIn - v.steer) * Math.min(1, dt * (steerIn === 0 ? 6 : 3.2));
      const vf = v.vf;
      // S brakes, then reverses
      v.throttle = i.throttle;
      v.brake = i.brake;
      if (vf < 0.8 && i.brake > 0 && i.throttle === 0) {
        v.throttle = 0;
      }
      v.handbrake = i.down('Space');
      v.lights = this.d.sky.night > 0.35;
      if (i.hit('KeyH')) this.audio.burst('horn', 1, 0);
      if (i.hit('KeyQ')) {
        this.radioOn = !this.radioOn;
        this.hud.toast(this.radioOn ? 'Coral 88.3 · synth-pop all night' : 'Radio off', 2);
      }
      if (i.hit('KeyG') && v.hasSiren) v.siren = !v.siren;
      this.garage.hint(v);
      if (i.hit('KeyF') && v.speed < 4) {
        this.exit();
        return;
      }
    }
    this.garage.drive(dt, v, alive);
    v.step(dt, this.d.city.collide, this.groundY);
    if (v.impact > 3) {
      this.audio.burst('impact', Math.min(1, v.impact / 15), 0);
      this.shake = Math.max(this.shake, Math.min(0.35, v.impact * 0.02));
      if (v.impact > 5) this.fx.sparks(v.hitAt, Math.min(26, Math.floor(v.impact * 1.4)));
      if (v.impact > 10) this.fx.debris(v.hitAt, [v.paint.r, v.paint.g, v.paint.b], 10);
      if (v.impact > 12) this.audio.burst('glass', 0.5, 0);
    }
    if (v.health < 300 && Math.random() < dt * (8 + (300 - v.health) * 0.05)) this.fx.smoke(v.pos.clone().add(new THREE.Vector3(Math.sin(v.yaw) * v.halfL * 0.7, 1.0, Math.cos(v.yaw) * v.halfL * 0.7)), 1 - v.health / 300);
    if (v.health <= 0 && Math.random() < dt * 40) this.fx.fire(v.pos.clone().add(new THREE.Vector3(Math.sin(v.yaw) * v.halfL * 0.6, 0.9, Math.cos(v.yaw) * v.halfL * 0.6)));
    // in the sea
    if (v.sinking > 2.5) {
      this.exit();
      this.me.pos.copy(v.pos).setY(-1.2);
    }
    // knocking over breakables
    if (v.speed > 4) {
      for (const b of this.d.city.collide.near(v.pos.x, v.pos.z, v.halfL + 1)) {
        if (b.kind !== 'breakable' || !b.alive) continue;
        const dx = b.x - v.pos.x, dz = b.z - v.pos.z;
        if (Math.hypot(dx, dz) < v.halfL) {
          b.alive = false;
          // it takes off a little faster than the car, up and over the bonnet
          const sp = v.speed;
          this.d.city.knock(b.ref as Parameters<City['knock']>[0], new THREE.Vector3(v.vel.x * 1.15 + (Math.random() - 0.5) * 2, 1.5 + sp * 0.22, v.vel.y * 1.15 + (Math.random() - 0.5) * 2));
          this.fx.debris(new THREE.Vector3(b.x, 0.6, b.z), [0.8, 0.7, 0.2], 6);
          this.audio.burst('impact', 0.5, 0);
          // (a bench or a bin takes a little out of the car)
          v.vel.multiplyScalar(0.96);
        }
      }
    }
    this.me.root.visible = true;
    // (the light renderer: the driver behind dark glass breathes ten times a second)
    if (!LITE || (this.seatT += dt) > 0.1) {
      this.me.seated(LITE ? this.seatT : dt);
      this.seatT = 0;
    }
  }

  /** every car that is working its tyres: smoke, rubber on the road, dust and turf off it */
  private tyreFx(dt: number) {
    const P = this.focus;
    for (const v of this.allVehicles) {
      const d = v.drive;
      if (v.driver === 'ai' && (v.ai as AiDriver | null)?.loose === 0) continue;
      if (!v.tumble && v.speed < 0.4 && d.spin < 0.1) continue;
      if (v.tumble) {
        if (v.impact > 2.5) {
          this.fx.sparks(v.hitAt, Math.min(24, Math.floor(v.impact * 2)));
          if (v.impact > 6) this.fx.debris(v.hitAt, [v.paint.r, v.paint.g, v.paint.b], 8);
          this.audio.burst('impact', Math.min(1, v.impact / 12), v.pos.distanceTo(P));
          if (v === this.inCar) this.shake = Math.max(this.shake, Math.min(0.4, v.impact * 0.03));
        }
        if (v.health < 300 && Math.random() < dt * 12) this.fx.smoke(v.pos.clone().setY(v.pos.y + 1), 1 - v.health / 300);
        continue;
      }
      if (v.airborne || v.sinking > 0 || v.pos.distanceTo(P) > 110) {
        for (let i = 0; i < 4; i++) this.skids.lay(v, i, 0, 0, 0, 1, 0, 0, 0);
        continue;
      }
      const sp = v.speed;
      const locked = v.brake > 0.85 && v.vf > 9 ? 0.4 : 0;
      const rear = Math.max(d.slideR, d.drifting ? 0.45 + Math.min(0.5, Math.abs(d.beta)) : 0, v.handbrake && sp > 3 ? 0.9 : 0, d.spin * 0.8, locked * 0.6);
      const front = Math.max(d.slideF * 0.8, d.drifting ? 0.2 : 0, locked);
      if (rear < 0.1 && front < 0.1 && sp < 6) {
        for (let i = 0; i < 4; i++) this.skids.lay(v, i, 0, 0, 0, 1, 0, 0, 0);
        continue;
      }
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const soft = this.softGround(v.pos.x, v.pos.z);
      const T = v.meta.wheels;
      for (let i = 0; i < 4; i++) {
        const k = i < 2 ? front : rear;
        const x = v.pos.x + fz * T[i][0] - fx * T[i][1], z = v.pos.z - fx * T[i][0] - fz * T[i][1];
        if (soft) {
          // off the road: it throws the ground up behind it
          this.skids.lay(v, i, x, v.pos.y, z, v.vel.x, v.vel.y, 0.24, Math.max(k, sp > 2 ? 0.3 : 0));
          if (i > 1 && Math.random() < dt * (sp * 0.9 + k * 30)) this.fx.dust(this.tmpV.set(x, v.pos.y, z), v.vel.x, v.vel.y, x > 600 || z > 500);
          continue;
        }
        this.skids.lay(v, i, x, v.pos.y, z, v.vel.x || fx, v.vel.y || fz, 0.23, k);
        if (i > 1 && k > 0.42 && Math.random() < dt * 34 * k) this.fx.tyreSmoke(this.tmpV.set(x, v.pos.y, z), Math.min(1, k));
      }
    }
  }

  /** car against car: turned boxes, an impulse where they touch (so a clipped corner spins), friction along the panels */
  private carCollisions(dt: number) {
    const cars = this.allVehicles.filter((v) => v.pos.distanceTo(this.focus) < 120);
    for (let a = 0; a < cars.length; a++) {
      const A = cars[a];
      for (let b = a + 1; b < cars.length; b++) {
        const B = cars[b];
        if (Math.abs(A.pos.x - B.pos.x) > 7 || Math.abs(A.pos.z - B.pos.z) > 7 || Math.abs(A.pos.y - B.pos.y) > 1.3) continue;
        const c = boxContact(A.pos.x, A.pos.z, A.yaw, A.halfW * 0.96, A.halfL * 0.97, B.pos.x, B.pos.z, B.yaw, B.halfW * 0.96, B.halfL * 0.97);
        if (!c) continue;
        const { nx, nz } = c;
        const kinA = A.driver === 'ai' && (A.ai as AiDriver | null)?.loose === 0;
        const kinB = B.driver === 'ai' && (B.ai as AiDriver | null)?.loose === 0;
        const ax = c.x - A.pos.x, az = c.z - A.pos.z, bx = c.x - B.pos.x, bz = c.z - B.pos.z;
        const wA = kinA ? 0 : A.yawRate, wB = kinB ? 0 : B.yawRate;
        const rvx = A.vel.x + wA * az - B.vel.x - wB * bz, rvz = A.vel.y - wA * ax - B.vel.y + wB * bx;
        const vn = rvx * nx + rvz * nz;
        // whose fault: the one closing faster before the hit (they ram you too)
        const inA = -(A.vel.x * nx + A.vel.y * nz), inB = B.vel.x * nx + B.vel.y * nz;
        const blame = A === this.inCar ? inA > inB : inB > inA;
        // a hard hit knocks traffic loose
        // (two drivers touching bumpers stop and go on; it takes a proper hit to put them out of it)
        const hard = vn < (kinA && kinB ? -6.5 : -2.2);
        if (kinA && kinB && !hard && vn < 0) {
          // whoever is behind gives way
          const back = (B.pos.x - A.pos.x) * Math.sin(A.yaw) + (B.pos.z - A.pos.z) * Math.cos(A.yaw) > 0 ? A : B;
          (back.ai as AiDriver).speed = 0;
          continue;
        }
        if (kinA && hard && A.ai) (A.ai as AiDriver).loose = 4;
        if (kinB && hard && B.ai) (B.ai as AiDriver).loose = 4;
        const ma = kinA && !hard ? 1e7 : A.spec.mass, mb = kinB && !hard ? 1e7 : B.spec.mass;
        const wa = mb / (ma + mb), wb = ma / (ma + mb);
        const out = c.depth * 0.8;
        A.pos.x += nx * out * wa;
        A.pos.z += nz * out * wa;
        B.pos.x -= nx * out * wb;
        B.pos.z -= nz * out * wb;
        if (vn < 0) {
          const la = az * nx - ax * nz, lb = bz * nx - bx * nz;
          const e = vn < -8 ? 0.12 : 0.25;
          const j = (-(1 + e) * vn) / ((1 + (la * la) / A.inertia) / ma + (1 + (lb * lb) / B.inertia) / mb);
          const tx = -nz, tz = nx;
          const vt = rvx * tx + rvz * tz;
          const jt = THREE.MathUtils.clamp(-vt / (1.6 / ma + 1.6 / mb), -0.3 * j, 0.3 * j);
          const jx = nx * j + tx * jt, jz = nz * j + tz * jt;
          A.push(jx / ma, jz / ma, c.x, c.z);
          B.push(-jx / mb, -jz / mb, c.x, c.z);
          const imp = -vn;
          if (imp > 3) {
            A.dent(c.x, c.z, imp * 0.013 * wa * 1.6);
            B.dent(c.x, c.z, imp * 0.013 * wb * 1.6);
          }
          if (imp > 4) {
            A.damage(imp ** 1.7 * 0.7);
            B.damage(imp ** 1.7 * 0.7);
            const mine = A === this.inCar || B === this.inCar;
            const at = new THREE.Vector3(c.x, Math.max(A.pos.y, B.pos.y) + 0.55, c.z);
            this.fx.sparks(at, Math.min(26, Math.floor(imp * 1.5)));
            if (imp > 9) this.fx.debris(at, [B.paint.r, B.paint.g, B.paint.b], 10);
            if (!mine) this.audio.burst('impact', Math.min(0.8, imp / 16), at.distanceTo(this.focus));
            // hit hard in the side, a car goes over
            for (const [V, m, s] of [[A, wa, 1], [B, wb, -1]] as const) {
              const side = Math.abs(nx * Math.cos(V.yaw) - nz * Math.sin(V.yaw));
              const k = imp * m;
              if (V.tumble || side < 0.72 || k < (V === this.inCar ? 15 : 8.5)) continue;
              const sp = Math.min(6, k * 0.34) * s;
              V.rollOver(V.vel.x, 1.6 + k * 0.16, V.vel.y, -nz * sp, V.yawRate * 0.6, nx * sp);
            }
            if (mine) {
              this.audio.burst('impact', Math.min(1, imp / 14), 0);
              if (imp > 11) this.audio.burst('glass', 0.6, 0);
              this.shake = Math.max(this.shake, Math.min(0.35, imp * 0.022));
              const other = A === this.inCar ? B : A;
              if (other.type === 'police' && (other.driver === 'police' || other.driver === 'ai')) {
                if (blame) this.police.crime(this.police.level ? 0.34 : 1, this.focus);
              }
              else if (imp > 8 && this.police.watching(this.focus, 50)) this.police.crime(0.34, this.focus);
            }
          }
        }
        if (!A.tumble) A.sync(0);
        if (!B.tumble) B.sync(0);
      }
    }
    void dt;
  }

  private updateRace(dt: number) {
    const st = this.raceState;
    if (!st) return;
    st.racers.forEach((v, k) => {
      if (st.finished.includes(k)) {
        v.throttle = 0;
        v.brake = 1;
        v.step(dt, this.d.city.collide, this.groundY);
        return;
      }
      const p = st.pts[st.k[k]];
      let ang = Math.atan2(p.x - v.pos.x, p.z - v.pos.z) - v.yaw;
      ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      v.steer = THREE.MathUtils.clamp(ang * 2.4, -1, 1);
      const turnSlow = Math.abs(ang) > 0.5 && Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < 40;
      v.throttle = turnSlow && v.speed > 18 ? 0 : 0.92 - k * 0.04;
      v.brake = turnSlow && v.speed > 22 ? 0.6 : 0;
      v.handbrake = false;
      v.step(dt, this.d.city.collide, this.groundY);
      if (Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < 12) {
        st.k[k]++;
        if (st.k[k] >= st.pts.length) st.finished.push(k);
      }
    });
  }

  private updateCamera(dt: number) {
    const cam = this.d.camera;
    const world = this.d.city.collide;
    let target: THREE.Vector3, dist: number, height: number, yaw: number, pitch: number;
    const ride = this.inCar ?? this.extras.ride;
    if (ride) {
      const v = ride;
      // behind the car, drifting back behind it when you stop looking around
      // (in a slide it follows where the car is going, so you see it sideways and can read the angle)
      const slide = this.inCar && !this.inCar.tumble && this.inCar.speed > 6 ? THREE.MathUtils.clamp(this.inCar.drive.beta, -0.9, 0.9) * 0.62 : 0;
      const behind = v.yaw - slide + Math.PI;
      if (this.camLookT <= 0 && !this.inCar?.tumble) {
        let d = behind - this.camYaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.camYaw += d * Math.min(1, dt * (2 + Math.abs(v.speed) * 0.11));
        this.camPitch += (-0.16 - this.camPitch) * Math.min(1, dt * 2);
      }
      target = v.pos.clone().add(new THREE.Vector3(0, this.inCar ? 1.3 : 2.1, 0));
      // it falls back as you pull away and closes up under braking
      const want = THREE.MathUtils.clamp((this.inCar?.drive.ax ?? 0) * 0.05, -0.6, 0.6);
      this.camPull += (want - this.camPull) * Math.min(1, dt * 3);
      dist = v.meta.L * 0.9 + 3.2 + Math.abs(v.speed) * 0.035 + this.camPull;
      height = 0.95;
      yaw = this.camYaw;
      pitch = this.camPitch;
      const fov = 60 + Math.min(16, Math.abs(v.speed) * 0.22);
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      cam.updateProjectionMatrix();
    } else {
      target = this.me.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
      dist = this.aiming ? 1.9 : this.camDist;
      height = 0.25;
      yaw = this.camYaw;
      pitch = this.camPitch;
      if (this.aiming) {
        // over the right shoulder
        target.add(new THREE.Vector3(Math.cos(yaw) * 0.55, 0.05, -Math.sin(yaw) * 0.55));
      }
      const fov = this.aiming ? this.arsenal.aimFov : 60;
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 8);
      cam.updateProjectionMatrix();
    }
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // pull in against walls
    const hl = Math.hypot(dir.x, dir.z) || 1e-6;
    const hit = world.ray(target.x, target.y, target.z, dir.x / hl, dir.y / hl, dir.z / hl, dist * hl + 0.3, (b) => b.kind !== 'building');
    const dd = hit.t < Infinity ? Math.max(0.6, hit.t / hl - 0.35) : dist;
    const pos = target.clone().addScaledVector(dir, dd);
    pos.y += height * (dd / dist);
    pos.y = Math.max(pos.y, this.groundY(pos.x, pos.z) + 0.3);
    // under a ceiling
    if (!ride) pos.y = Math.min(pos.y, this.homes.inside ? this.homes.roof : this.casinos.inside ? this.casinos.roof : this.banks.inside(target.x, target.z) ? 4.4 : Infinity);
    if (this.shake > 0) {
      pos.x += (Math.random() - 0.5) * this.shake;
      pos.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.2);
    }
    cam.position.copy(pos);
    cam.lookAt(target.x, target.y + (this.inCar ? 0.2 : 0), target.z);
    const cp = (this.d.params.get('cam') ?? '').split(',').map(Number);
    if (cp.length === 6 && cp.every((n) => !isNaN(n))) {
      cam.position.set(cp[0], cp[1], cp[2]);
      cam.lookAt(cp[3], cp[4], cp[5]);
    }
    if (this.d.params.has('top')) {
      const h = parseFloat(this.d.params.get('top') || '220');
      cam.position.set(target.x, h, target.z + 0.01);
      cam.lookAt(target.x, 0, target.z);
    }
    // the arrow over a mission car
    this.carArrow.visible = false;
  }

  private updateHud(dt: number) {
    const h = this.hud;
    h.money = this.money;
    h.clock = this.d.sky.hourLabel;
    h.heat(this.police.level, this.police.searching);
    const pol = this.police;
    h.search = pol.searching ? { x: pol.lastKnown.x, z: pol.lastKnown.z, r: pol.searchR } : null;
    h.weapon = this.jets.flying ? 'Cannon · Missiles · Bombs' : this.inCar && !this.aiming ? (this.radioOn ? 'Coral 88.3' : '') : this.arsenal.label;
    h.bars(this.health, this.armour);
    const boat = this.extras.ride;
    h.speed(this.jets.flying ? null : this.inCar ? this.inCar.speed * 2.237 : boat ? Math.abs(boat.speed) * 2.237 : null, this.inCar ? CAR_SPECS[this.inCar.type].name + (this.inCar.mods?.nitro ? ` · N₂O ${Math.round(this.inCar.nitro * 100)}%` : '') : boat ? 'Speedboat' : '');
    h.crosshair(this.arsenal.crosshairOn && this.health > 0, this.arsenal.hitMarker, this.arsenal.crossGap);
    this.hurtT = Math.max(0, this.hurtT - dt);
    h.hurt(this.hurtT + (this.health < 30 ? 0.25 + Math.sin(performance.now() / 300) * 0.1 : 0));
    // district names
    const P = this.player.pos;
    const zone = this.d.city.map.zoneAt(P.x, P.z);
    const rd = this.d.city.map.roadAt(P.x, P.z);
    if (this.homes.inside) h.area(this.homes.inside.name, this.homes.inside.area);
    else if (rd?.bridge) h.area(rd.name, rd.name.startsWith('Overseas') ? 'Out over the open water' : 'Over the bay');
    else if (P.x > 640) h.area('Ocean Beach', 'The sand');
    else if (AREA_NAMES[zone]) h.area(...AREA_NAMES[zone]);
    // blips
    const blips: Blip[] = [];
    for (const c of this.police.cops) blips.push({ x: c.car.pos.x, z: c.car.pos.z, kind: 'police' });
    if (this.heli.state === 'in') blips.push({ x: this.heli.pos.x, z: this.heli.pos.z, kind: 'police' });
    const sp = this.missions.startPoint();
    if (sp) blips.push({ x: sp.x, z: sp.z, kind: 'mission', label: '' });
    let way: { x: number; z: number } | null = null;
    if (this.markerOn && this.missions.active) {
      blips.push({ x: this.markerPos.x, z: this.markerPos.z, kind: 'dest' });
      way = { x: this.markerPos.x, z: this.markerPos.z };
    }
    const jf = this.jets.piloted ? new THREE.Vector3(0, 0, 1).applyQuaternion(this.jets.piloted.q) : null;
    const heading = jf ? Math.atan2(jf.x, jf.z) : this.inCar ? this.inCar.yaw : this.me.heading;
    blips.push(...this.extras.blips(), ...this.jets.blips(), ...this.drift.blips(), ...this.gather.blips(), ...(this.missions.active ? [] : this.banks.blips()), ...this.homes.blips(), ...this.casinos.blips(), ...this.gangs.blips(), ...this.fronts.blips(), ...this.shop.blips(), ...this.events.blips());
    if (this.banks.plan?.car && !this.inCar) blips.push({ x: this.banks.plan.car.pos.x, z: this.banks.plan.car.pos.z, kind: 'dest' });
    h.zoomOut = THREE.MathUtils.clamp(((this.inCar?.speed ?? Math.abs(this.extras.ride?.speed ?? 0)) - 10) / 30, 0, 1);
    h.update(dt, P.x, P.z, this.camYaw, heading, blips, way, this.extras.route);
  }
}
