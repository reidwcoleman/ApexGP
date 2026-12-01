// Three short original story jobs with map markers and cash rewards.
import { PursuitAI } from './police';
import * as THREE from 'three';
import { Vehicle } from '../entities/vehicle';
import { BEACH, groundAt } from '../world/map';
import type { Game } from './game';
import { FleeAI, TrafficAI, steerTo } from './traffic';
import type { CarAI } from '../entities/vehicle';

export interface Blip {
  x: number;
  z: number;
  color: string;
  label: string;
  kind: 'mission' | 'dest' | 'target' | 'car';
}

type Status = 'running' | 'passed' | 'failed';

interface MissionDef {
  id: number;
  title: string;
  contact: string;
  start: { x: number; z: number };
  reward: number;
  color: string;
  intro: string[];
  /** the call after the job is done: where the story goes next */
  outro?: string[];
  /** the act this job opens, shown on its title card */
  act?: string;
  /** what the contact says when the job falls apart */
  failLine?: string;
  /** chatter on the way: the contact on the phone (or whoever's in the car), a line every half
   *  minute or so while the job runs, so the long drives aren't silent */
  banter?: string[];
  create(game: Game, m: Missions): ActiveMission;
}

interface ActiveMission {
  objective: string;
  timer: number | null;
  blips: Blip[];
  update(dt: number): Status;
  failReason?: string;
  cleanup(): void;
}

/** hotel security on your tail: the police chase, minus the siren, and it always knows where you
 *  are (no wanted level for it to read) */
class SecurityAI extends PursuitAI {
  constructor(private g: Game) {
    super(g);
  }
  drive(v: Vehicle, dt: number) {
    // on foot, they wait in the car (the police version would put officers out)
    if (!this.g.player.vehicle) {
      v.input.thr = 0;
      v.input.hand = true;
      return;
    }
    v.occupants = Math.max(v.occupants, 2);
    const W = this.g.wanted as unknown as { unseen: number; lastKnown: THREE.Vector3 };
    const u = W.unseen;
    W.unseen = 0;
    super.drive(v, dt);
    W.unseen = u;
    v.siren = false;
  }
}

const WALL = 0.75;
let curtain: THREE.CanvasTexture | null = null;
/** canvas top = the cylinder's top: dark there, bright at the foot, with soft vertical streaks round it */
function curtainTex(): THREE.CanvasTexture {
  if (curtain) return curtain;
  const W = 256, H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const img = x.createImageData(W, H);
  const streak = new Float32Array(W);
  for (let k = 0; k < 18; k++) {
    const cx = Math.random() * W, w = 2 + Math.random() * 9, a = 0.25 + Math.random() * 0.5;
    for (let i = 0; i < W; i++) {
      const d = Math.min(Math.abs(i - cx), W - Math.abs(i - cx));
      streak[i] += a * Math.exp(-(d * d) / (w * w));
    }
  }
  for (let j = 0; j < H; j++) {
    const v = 1 - (j + 0.5) / H;
    const up = Math.pow(1 - v, 2.6) * (1 - Math.pow(v, 6));
    for (let i = 0; i < W; i++) {
      const k = Math.round(255 * Math.min(1, up * (0.45 + 0.55 * Math.min(1, streak[i])) + Math.max(0, 0.06 - v) * 6));
      const o = (j * W + i) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = k;
      img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  curtain = new THREE.CanvasTexture(c);
  curtain.wrapS = THREE.RepeatWrapping;
  return curtain;
}

export class Marker {
  /** the camera, set by the game: a marker's glowing wall fades out as you get right up to it */
  static camera: THREE.Camera | null = null;
  group = new THREE.Group();
  private wall: THREE.MeshBasicMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  constructor(scene: THREE.Scene, color: number, radius: number, height = 6) {
    // a curtain of light rising off the ring: bright at the foot, streaked, gone by the top (it was a
    // flat tinted tube, which read as a plastic cylinder standing in the street)
    const mat = new THREE.MeshBasicMaterial({ color, map: curtainTex(), transparent: true, opacity: WALL, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.wall = mat;
    Marker.all.add(this);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28, 1, true), mat);
    cyl.position.y = height / 2;
    this.ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.8, radius, 32), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;
    this.group.add(cyl, ring);
    scene.add(this.group);
  }
  at(x: number, z: number) {
    this.group.position.set(x, groundAt(x, z), z);
    return this;
  }
  set visible(v: boolean) {
    this.group.visible = v;
  }
  setColor(c: number) {
    this.wall.color.setHex(c);
    this.ringMat.color.setHex(c);
  }
  spin(t: number) {
    this.group.rotation.y = t;
    const s = 1 + Math.sin(t * 3) * 0.04;
    this.group.scale.set(s, 1, s);
  }
  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    Marker.all.delete(this);
  }
  private static all = new Set<Marker>();
  /** every frame: seen from close by, a wall would tint half the screen, so it fades out inside ~14 m */
  static fadeNear() {
    const c = Marker.camera;
    if (!c) return;
    for (const m of Marker.all) {
      const d = Math.hypot(c.position.x - m.group.position.x, c.position.z - m.group.position.z);
      m.wall.opacity = WALL * Math.min(1, Math.max(0, (d - 5) / 9));
    }
  }
}

const near = (a: THREE.Vector3, x: number, z: number, r: number) => Math.hypot(a.x - x, a.z - z) < r;

/** checkpoints: a walk along the roads from a junction, keeping fairly straight */
function roadRoute(game: Game, start: number, n: number): THREE.Vector3[] {
  const m = game.map;
  const out: THREE.Vector3[] = [];
  const seen = new Set<number>([start]);
  let cur = m.nodes[start], pdx = 0, pdz = 0;
  for (let k = 0; k < n; k++) {
    const opts = cur.edges.map((e) => m.edges[e]).filter((e) => !e.swamp).map((e) => m.nodes[e.a === cur.id ? e.b : e.a]).filter((o) => !seen.has(o.id));
    if (!opts.length) break;
    opts.sort((a, b) => {
      const s = (o: typeof a) => ((o.x - cur.x) * pdx + (o.z - cur.z) * pdz) / (Math.hypot(o.x - cur.x, o.z - cur.z) || 1) * 0.5 + Math.random();
      return s(b) - s(a);
    });
    const nx = opts[0];
    const l = Math.hypot(nx.x - cur.x, nx.z - cur.z) || 1;
    pdx = (nx.x - cur.x) / l;
    pdz = (nx.z - cur.z) / l;
    seen.add(nx.id);
    out.push(new THREE.Vector3(nx.x, groundAt(nx.x, nx.z), nx.z));
    cur = nx;
  }
  return out;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 0,
    title: 'Bayline Exit',
    banter: ['MARISOL: Mama asked if you found work. I said catering. Do not make me a liar, cousin.', 'MARISOL: Rule one of catering: never look at the food. Rule two: never look at the police.', 'MARISOL: Harlan Gage owns that bank. He also owns the bench outside it. He charges the pigeons rent.', 'MARISOL: If anyone asks, you are my cousin from Ocala. You are my cousin from Ocala, so this is easy.'],
    failLine: 'MARISOL: The crew took the bus home. The bus. With the bag. Again, cousin.',
    contact: 'Marisol Vey',
    start: { x: 170, z: 70 },
    reward: 2500,
    color: '#ff6fa5',
    intro: [
      'MARISOL: Cousin! Welcome to Port Palmera. You said you can drive. Everyone says they can drive.',
      'MARISOL: The catering job? Today we cater to a crew leaving Bayline Savings with a bag. Small event. Very exclusive.',
      'MARISOL: Green sedan on the corner. Their usual driver got food poisoning. From us, sadly.',
    ],
    outro: [
      'MARISOL: The bag was not money. It was one page from a book. A ledger: names, numbers, debts.',
      'MARISOL: Harlan Gage’s ledger. He owns the hotel, the tower, the bank and most of the people. My friends are all on page one.',
      'MARISOL: I will make some calls. My friends will want to meet a driver who does not panic.',
    ],
    act: 'ACT I · CATERING',
    create(game, m) {
      const car = new Vehicle('sedan', 0x2f6b47);
      car.place(157, 100, 0);
      car.persistent = true;
      car.missionTag = 'getaway';
      game.addVehicle(car);
      const bank = { x: 243, z: -300 };
      const lockup = { x: -163, z: 220 };
      const dest = new Marker(game.scene, 0xffd23f, 4.5, 4).at(bank.x, bank.z);
      dest.visible = false;
      let step = 0;
      let wait = 0;
      const a: ActiveMission = {
        objective: 'Get in the green getaway sedan',
        timer: null,
        blips: [],
        update(dt) {
          dest.spin(game.elapsed);
          if (car.wrecked || car.sunk || car.burnTimer > 0) {
            a.failReason = 'The getaway car is wrecked';
            return 'failed';
          }
          const p = game.player;
          a.blips = [];
          if (step === 0) {
            a.blips.push({ x: car.pos.x, z: car.pos.z, color: '#4dd2ff', label: 'Car', kind: 'car' });
            if (p.vehicle === car) {
              step = 1;
              dest.visible = true;
              dest.at(bank.x, bank.z);
              game.hud.subtitle('MARISOL: Bayline Savings, downtown on 3rd. Park out front, engine running, and look innocent. You have the face for it.');
            }
          } else if (step === 1) {
            a.objective = 'Drive to Bayline Savings downtown';
            a.blips.push({ x: bank.x, z: bank.z, color: '#ffd23f', label: 'Bank', kind: 'dest' });
            if (p.vehicle !== car) a.objective = 'Get back in the getaway car';
            if (p.vehicle === car && near(car.pos, bank.x, bank.z, 6) && car.speed < 3) {
              wait += dt;
              a.objective = `Wait for the crew… ${Math.max(0, 3 - wait).toFixed(1)}`;
              if (wait > 3) {
                step = 2;
                game.wanted.setLevel(2);
                game.hud.subtitle('CREW: GO GO GO! Silent alarm. Lose the cops, and please, no sharp lefts, I get carsick.');
                dest.visible = false;
              }
            } else wait = 0;
          } else if (step === 2) {
            a.objective = 'Lose the cops';
            if (game.wanted.level === 0) {
              step = 3;
              dest.at(lockup.x, lockup.z);
              dest.visible = true;
              game.hud.subtitle('CREW: Nice driving, cousin. Lockup in Sabal Heights. Marisol said you were good. She said it like a warning.');
            }
          } else if (step === 3) {
            a.objective = game.wanted.level > 0 ? 'Lose the cops before going to the lockup' : 'Drop the crew at the Sabal Heights lockup';
            a.blips.push({ x: lockup.x, z: lockup.z, color: '#ffd23f', label: 'Lockup', kind: 'dest' });
            if (p.vehicle === car && near(car.pos, lockup.x, lockup.z, 6.5) && game.wanted.level === 0 && car.speed < 4) return 'passed';
          }
          return 'running';
        },
        cleanup() {
          dest.dispose(game.scene);
          car.persistent = false;
          car.missionTag = '';
        },
      };
      void m;
      return a;
    },
  },
  {
    id: 1,
    title: 'Loose Lips',
    banter: ['RAY: Fun fact: yellow cars are forty percent more likely to end up in a claim. I made that up, but it feels true.', 'RAY: Dutch has three ex-wives and four boats. The boats are on better terms with him.', 'RAY: In insurance we called this a sudden and accidental loss. In my new career we call it Tuesday.', 'RAY: Harlan once sued a hurricane. And won. It paid him in roof tiles.'],
    failLine: 'RAY: Dutch made his meeting. I will file it under acts of God. You are the God in this case.',
    contact: 'Ray Ortega',
    start: { x: 90, z: -250 },
    reward: 3000,
    color: '#5fd3ff',
    intro: [
      'RAY: Ray Ortega. Thirty years in insurance, and now I insure the uninsurable. Marisol says you drive like a claim waiting to happen.',
      'RAY: Dutch Pell is on Gage’s page one, and tonight he trades it to the feds for a deal. He’s leaving the garage in a yellow coupe.',
      'RAY: Nobody gets hurt. Cars get hurt. Cars are insured. Take the SUV and turn that coupe into a write-off.',
    ],
    outro: [
      'RAY: Dutch took a cab to the meeting. The cab was ours. He is now very lost and very safe.',
      'RAY: Funny thing. He said the ledger came into town by boat. Lou Abernathy’s boat. Go see Lou. Bring a towel.',
    ],
    create(game) {
      const suv = new Vehicle('suv', 0x1d1f22);
      suv.place(83, -230, Math.PI);
      suv.persistent = true;
      game.addVehicle(suv);
      // Dutch starts a block east, heading east
      const map = game.map;
      const from = map.nodeIndex.get('80,-180')!, to = map.nodeIndex.get('160,-180')!;
      const dutch = new Vehicle('sports', 0xffd23f);
      dutch.place(110, -177, Math.PI / 2);
      dutch.driver = 'npc';
      dutch.persistent = true;
      dutch.missionTag = 'target';
      const ai = new FleeAI(game, from, to, 20);
      dutch.ai = ai;
      dutch.spec = { ...dutch.spec, health: 700 };
      dutch.health = 700;
      game.addVehicle(dutch);
      let time = 180;
      let started = false;
      const a: ActiveMission = {
        objective: 'Wreck Dutch’s yellow sports car',
        timer: time,
        blips: [],
        update(dt) {
          const p = game.player;
          if (!started) {
            // Dutch waits until the player is in a car or close
            dutch.input.thr = 0;
            dutch.input.hand = true;
            if (p.vehicle || near(p.pos, dutch.pos.x, dutch.pos.z, 25)) started = true;
            else {
              a.blips = [{ x: dutch.pos.x, z: dutch.pos.z, color: '#ff4040', label: 'Dutch', kind: 'target' }, { x: suv.pos.x, z: suv.pos.z, color: '#4dd2ff', label: 'SUV', kind: 'car' }];
              a.objective = 'Get in a car and catch Dutch';
              dutch.ai = null;
              return 'running';
            }
          }
          if (!dutch.ai && !dutch.wrecked && dutch.burnTimer === 0 && dutch.driver === 'npc') dutch.ai = ai;
          time -= dt;
          a.timer = time;
          a.objective = 'Wreck Dutch’s yellow sports car';
          a.blips = [{ x: dutch.pos.x, z: dutch.pos.z, color: '#ff4040', label: 'Dutch', kind: 'target' }];
          const ref = p.vehicle ? p.vehicle.pos : p.pos;
          const d = Math.hypot(ref.x - dutch.pos.x, ref.z - dutch.pos.z);
          if (d > 220) a.objective = 'Dutch is getting away! Close the gap';
          if (dutch.health <= dutch.spec.health * 0.12 || dutch.wrecked || dutch.burnTimer > 0 || dutch.sunk) {
            if (dutch.driver === 'npc') game.ejectDriver(dutch, true);
            dutch.ai = null;
            return 'passed';
          }
          if (dutch.driver !== 'npc') return 'passed';
          if (d > 300) {
            a.failReason = 'Dutch got away';
            return 'failed';
          }
          if (time <= 0) {
            a.failReason = 'Out of time';
            return 'failed';
          }
          return 'running';
        },
        cleanup() {
          suv.persistent = false;
          dutch.persistent = false;
          dutch.missionTag = '';
          if (dutch.ai === ai) dutch.ai = null;
        },
      };
      game.hud.subtitle('RAY: Yellow coupe, there he goes. Hit him where the paperwork hurts.');
      return a;
    },
  },
  {
    id: 2,
    title: 'Cold Chain',
    banter: ['LOU: You hear that knocking back there? That is the crab. They know.', 'LOU: My first boat was called the Tax Shelter. My accountant made me rename it.', 'LOU: Gage tips in exposure. Last year he paid the band in a signed photograph of himself.', 'LOU: Mind the joints on the causeway. Every bump, a claw. Every claw, eleven dollars.'],
    failLine: 'LOU: That crab cost more than this truck. Which, by the way, is now also your problem.',
    contact: 'Captain Lou Abernathy',
    start: { x: 330, z: 230 },
    reward: 4000,
    color: '#7dff9a',
    intro: [
      'LOU: Captain Lou Abernathy, forty years of charter fishing. I am not a smuggler. I am logistics with a tan.',
      'LOU: Gage’s gala at the Coral Crown wants sixty pounds of stone crab, and a cooler I am legally unaware of.',
      'LOU: The ice is melting and the crab is judging you. Pickup, causeway, hotel kitchen door. Gently.',
    ],
    outro: [
      'LOU: Kitchen took the crab. The cooler had a microphone in it, so Gage’s own waiter is now carrying our bug round his gala.',
      'LOU: Nina Calloway is listening in. She’s a paralegal. Terrifying people, paralegals.',
    ],
    create(game) {
      const truck = new Vehicle('pickup', 0xece8dc);
      truck.place(323, 262, Math.PI);
      truck.persistent = true;
      truck.missionTag = 'cargo';
      game.addVehicle(truck);
      const dest = { x: 667, z: 300 };
      const front = { x: dest.x, z: dest.z };
      const mk = new Marker(game.scene, 0x7dff9a, 4.5, 4).at(dest.x, dest.z);
      let time = 115;
      let started = false;
      let twist = false;
      let sec: Vehicle | null = null;
      let caught = 0;
      let hailed = false;
      const a: ActiveMission = {
        objective: 'Get in the cooler pickup',
        timer: null,
        blips: [],
        update(dt) {
          mk.spin(game.elapsed);
          const p = game.player;
          const cond = Math.round((truck.health / truck.spec.health) * 100);
          if (truck.wrecked || truck.sunk || truck.burnTimer > 0 || cond < 45) {
            a.failReason = 'The cargo is ruined';
            return 'failed';
          }
          if (!started) {
            a.blips = [{ x: truck.pos.x, z: truck.pos.z, color: '#4dd2ff', label: 'Pickup', kind: 'car' }];
            if (p.vehicle === truck) {
              started = true;
              game.hud.subtitle('LOU: Every pothole is a crab claw off my retirement. Drive like you are carrying soup.');
            }
            return 'running';
          }
          time -= dt;
          a.timer = time;
          // the twist, a little past halfway: Gage's security is checking deliveries at the front, so
          // it's the service entrance - and a black SUV comes out of the drive to have a look at you
          if (!twist && Math.hypot(truck.pos.x - dest.x, truck.pos.z - dest.z) < 190) {
            twist = true;
            // round the far side of the hotel from the way you're coming in
            const ex = dest.x - truck.pos.x, ez = dest.z - truck.pos.z, el = Math.hypot(ex, ez) || 1;
            const n = game.map.nearestNode(dest.x + (ex / el) * 70, dest.z + (ez / el) * 70);
            dest.x = n.x;
            dest.z = n.z;
            mk.at(dest.x, dest.z);
            const f = game.map.nearestNode(front.x, front.z);
            sec = new Vehicle('suv', 0x111214);
            sec.place(f.x, f.z, Math.atan2(truck.pos.x - f.x, truck.pos.z - f.z));
            sec.persistent = true;
            sec.driver = 'npc';
            sec.ai = new SecurityAI(game);
            game.addVehicle(sec);
            game.hud.subtitle('LOU: Change of plan. Gage has security checking every delivery at the front. Go round to the service entrance.', 5.5);
            setTimeout(() => game.hud.subtitle('LOU: That black SUV is them. Do not let them look in the cooler. They will find the microphone. And my good knife.', 5.5), 6000);
          }
          if (sec) {
            const close = !sec.wrecked && Math.hypot(sec.pos.x - truck.pos.x, sec.pos.z - truck.pos.z) < 7.5;
            caught = close ? caught + dt : Math.max(0, caught - dt * 0.5);
            if (close && !hailed) {
              hailed = true;
              game.hud.subtitle('SECURITY: Pull over, sir or madam. We just want to see the crab.', 4);
            }
            if (caught > 5) {
              a.failReason = 'Security looked in the cooler';
              return 'failed';
            }
          }
          a.objective =
            p.vehicle !== truck ? 'Get back in the pickup' : sec ? `Shake hotel security · service entrance · cargo ${cond}%` : `Deliver to the Coral Crown Hotel · cargo ${cond}%`;
          a.blips = [{ x: dest.x, z: dest.z, color: '#7dff9a', label: twist ? 'Service' : 'Hotel', kind: 'dest' }];
          if (sec && !sec.wrecked) a.blips.push({ x: sec.pos.x, z: sec.pos.z, color: '#ff4d4d', label: '', kind: 'car' });
          if (p.vehicle !== truck) a.blips.push({ x: truck.pos.x, z: truck.pos.z, color: '#4dd2ff', label: 'Pickup', kind: 'car' });
          if (p.vehicle === truck && near(truck.pos, dest.x, dest.z, 6.5) && truck.speed < 4) return 'passed';
          if (time <= 0) {
            a.failReason = 'The ice melted';
            return 'failed';
          }
          return 'running';
        },
        cleanup() {
          mk.dispose(game.scene);
          truck.persistent = false;
          truck.missionTag = '';
          if (sec) {
            sec.persistent = false;
            if (sec.ai instanceof SecurityAI) sec.ai = null;
          }
        },
      };
      return a;
    },
  },
  {
    id: 3,
    title: 'Paper Route',
    banter: ['NINA: If anyone asks, you are a process server. Nobody asks process servers anything. Nobody likes them.', 'NINA: Harlan’s lawyers bill in fifteen-minute increments. One of them billed him for a sneeze.', 'NINA: My boss thinks I am at the dentist. In a sense, I am pulling teeth.', 'NINA: A notary stamp weighs more than that bike’s brakes. Brake early.'],
    failLine: 'NINA: The judge went to lunch. Judges’ lunches are geological. Again, please.',
    contact: 'Nina Calloway',
    start: { x: -232, z: 68 },
    reward: 2200,
    color: '#ffb020',
    intro: [
      'NINA: Nina Calloway. I’m the paralegal. The lawyers just take the credit.',
      'NINA: Off the gala tape: Gage moves his money at noon. I have a court order to freeze it, and it needs four signatures first.',
      'NINA: Take the bike and hit every drop point. The envelope is in the tail, so if you drop the bike you drop the case. Literally.',
    ],
    outro: [
      'NINA: Signed, stamped, filed. Gage’s accounts are frozen for one business day. Lawyers call that forever.',
      'NINA: His accountant is already running. Teo Brandt can follow anyone. Mostly he follows birds, but still.',
    ],
    act: 'ACT II · PAPERWORK',
    create(game) {
      const bike = new Vehicle('bike', 0xf2b705);
      bike.place(-237, 76, 0);
      bike.persistent = true;
      game.addVehicle(bike);
      const map = game.map;
      const cps = roadRoute(game, map.nodeIndex.get('-240,60') ?? map.nearestNode(-240, 60).id, 8);
      const mk = new Marker(game.scene, 0xffb020, 4.5, 8);
      let i = 0, time = 0, off = 0, started = false;
      const a: ActiveMission = {
        objective: 'Get on the courier bike',
        timer: null,
        blips: [],
        update(dt) {
          mk.spin(game.elapsed);
          const p = game.player;
          if (bike.wrecked || bike.sunk || bike.burnTimer > 0) {
            a.failReason = 'The bike is wrecked';
            return 'failed';
          }
          if (!started) {
            a.blips = [{ x: bike.pos.x, z: bike.pos.z, color: '#ffb020', label: 'Bike', kind: 'car' }];
            if (p.vehicle === bike) {
              started = true;
              time = 14 + cps.length * 11;
            }
            return 'running';
          }
          time -= dt;
          a.timer = time;
          const c = cps[i];
          mk.at(c.x, c.z);
          a.blips = [{ x: c.x, z: c.z, color: '#ffb020', label: '', kind: 'dest' }];
          a.objective = p.vehicle === bike ? `Drop point ${i + 1} / ${cps.length}` : 'Get back on the bike';
          off = p.vehicle === bike ? 0 : off + dt;
          if (off > 12) {
            a.failReason = 'You left the bike';
            return 'failed';
          }
          if (p.vehicle === bike && near(bike.pos, c.x, c.z, 9)) {
            i++;
            game.audio.cue('cash');
            if (i >= cps.length) return 'passed';
          }
          if (time <= 0) {
            a.failReason = 'The deal died';
            return 'failed';
          }
          return 'running';
        },
        cleanup() {
          mk.dispose(game.scene);
          bike.persistent = false;
        },
      };
      return a;
    },
  },
  {
    id: 4,
    title: 'Long Lens',
    banter: ['TEO: He is eating a sandwich at the wheel. Amateur. Professionals eat in the car with the engine off, quietly crying.', 'TEO: Oh, a roseate spoonbill on that wire. Ignore it. Do not ignore it. Ignore him. No, follow him.', 'TEO: He drives at exactly the speed limit. That is how you know he is guilty.', 'TEO: Too close and he sees you. Too far and I explain to my client why I need more money.'],
    failLine: 'TEO: He saw you. Herons, not seagulls. We talked about this.',
    contact: 'Teo Brandt',
    start: { x: 248, z: -412 },
    reward: 3500,
    color: '#c77dff',
    intro: [
      'TEO: Teo Brandt, private investigator. Bird photographer on weekends. And weekdays. Business is slow.',
      'TEO: Gage’s accountant just left in a silver sedan, hugging a briefcase like a baby.',
      'TEO: Follow him. Not close enough to be seen, not so far you lose him. Think heron, not seagull.',
    ],
    outro: [
      'TEO: The ledger is real and it is huge. They move it tomorrow, and the lockbox key lives in Gage’s car.',
      'TEO: He keeps a gold coupe on his drive like a lawn ornament. Celeste Marchetti has opinions about that coupe.',
    ],
    create(game) {
      const car = new Vehicle('sedan', 0x2a2d31);
      car.place(244, -400, 0);
      car.persistent = true;
      game.addVehicle(car);
      const map = game.map;
      const from = map.nearestNode(240, -360);
      const to = map.nodes[map.otherEnd(map.edges[from.edges[0]], from.id)];
      const mark = new Vehicle('sedan', 0xc0c4c8);
      mark.place(from.x + 2, from.z + 2, Math.atan2(to.x - from.x, to.z - from.z));
      mark.driver = 'npc';
      mark.persistent = true;
      mark.missionTag = 'target';
      const ai = new TrafficAI(game, from.id, to.id);
      ai.cruise = 9;
      game.addVehicle(mark);
      let started = false, tail = 70, close = 0, far = 0;
      const a: ActiveMission = {
        objective: 'Get in the car',
        timer: null,
        blips: [],
        update(dt) {
          const p = game.player;
          if (!started) {
            mark.input.thr = 0;
            mark.input.hand = true;
            a.blips = [{ x: car.pos.x, z: car.pos.z, color: '#4dd2ff', label: 'Car', kind: 'car' }, { x: mark.pos.x, z: mark.pos.z, color: '#c77dff', label: 'Mark', kind: 'target' }];
            if (p.vehicle) {
              started = true;
              mark.ai = ai;
              game.hud.subtitle('TEO: He is moving. Easy now. Herons are patient.');
            }
            return 'running';
          }
          if (mark.driver !== 'npc' || mark.wrecked) {
            a.failReason = 'You blew the tail';
            return 'failed';
          }
          const ref = p.vehicle ? p.vehicle.pos : p.pos;
          const d = Math.hypot(ref.x - mark.pos.x, ref.z - mark.pos.z);
          close = d < 14 ? close + dt : Math.max(0, close - dt);
          far = d > 110 ? far + dt : 0;
          tail -= dt;
          a.timer = tail;
          a.blips = [{ x: mark.pos.x, z: mark.pos.z, color: '#c77dff', label: 'Mark', kind: 'target' }];
          a.objective = d < 22 ? `Too close! Back off · ${Math.round(d)} m` : d > 85 ? `You’re losing him · ${Math.round(d)} m` : `Tail the silver sedan · ${Math.round(d)} m`;
          if (close > 3) {
            a.failReason = 'He spotted you';
            return 'failed';
          }
          if (far > 6) {
            a.failReason = 'You lost him';
            return 'failed';
          }
          if (tail <= 0) {
            game.hud.subtitle('TEO: The marina crane lot. Got him on camera with the ledger. Also a very good pelican.');
            return 'passed';
          }
          return 'running';
        },
        cleanup() {
          car.persistent = false;
          mark.persistent = false;
          mark.missionTag = '';
        },
      };
      return a;
    },
  },
  {
    id: 5,
    title: 'Gilded',
    banter: ['CELESTE: Gold paint. On a car. In Florida. He bakes it in the sun like a croissant.', 'CELESTE: Once we have the key, I will sell Harlan his own car back. At a markup. Art is about context.', 'CELESTE: The seats are ostrich. The ostrich, I am told, was also very rich.', 'CELESTE: If they shoot at it, darling, swerve. That paint is nine coats deep.'],
    failLine: 'CELESTE: Darling, that was not discreet. That was a parade.',
    contact: 'Celeste Marchetti',
    start: { x: 168, z: 148 },
    reward: 5000,
    color: '#ffd23f',
    intro: [
      'CELESTE: Celeste Marchetti. I sell art to people who should not be allowed to own it. Harlan Gage is my best client and my worst.',
      'CELESTE: His gold coupe, vulgar and magnificent, has the lockbox key in the glovebox. And a tracker in the bumper.',
      'CELESTE: The police will know the moment you sit in it. Lose them, then bring it to the marina crane lot. Not a scratch, darling.',
    ],
    outro: [
      'CELESTE: Key retrieved. I left Harlan a thank-you card on his empty drive. Unsigned. Monogrammed.',
      'CELESTE: He panicked and moved the ledger to the roof of Gage Tower. Your cousin has a helicopter idea. I gather it runs in the family.',
    ],
    create(game) {
      const prize = new Vehicle('sports', 0xd4af37);
      prize.place(-152, -330, Math.PI / 2);
      prize.persistent = true;
      prize.missionTag = 'cargo';
      game.addVehicle(prize);
      const dest = { x: 396, z: 308 };
      const mk = new Marker(game.scene, 0xffd23f, 4.5, 6).at(dest.x, dest.z);
      let taken = false;
      const a: ActiveMission = {
        objective: 'Steal the gold coupe',
        timer: null,
        blips: [],
        update() {
          mk.spin(game.elapsed);
          const p = game.player;
          const cond = Math.round((prize.health / prize.spec.health) * 100);
          if (prize.wrecked || prize.sunk || prize.burnTimer > 0 || cond < 50) {
            a.failReason = 'The coupe is ruined';
            return 'failed';
          }
          if (!taken) {
            a.blips = [{ x: prize.pos.x, z: prize.pos.z, color: '#ffd23f', label: 'Coupe', kind: 'car' }];
            if (p.vehicle === prize) {
              taken = true;
              game.wanted.setLevel(Math.max(2, game.wanted.level));
              game.hud.subtitle('CELESTE: There goes the tracker. Lose the police, darling. I am not bailing out a car.');
            }
            return 'running';
          }
          const hot = game.wanted.level > 0;
          a.objective = p.vehicle !== prize ? 'Get back in the coupe' : hot ? `Lose the police · condition ${cond}%` : `Deliver to the marina crane lot · condition ${cond}%`;
          a.blips = hot ? [] : [{ x: dest.x, z: dest.z, color: '#ffd23f', label: 'Lot', kind: 'dest' }];
          if (p.vehicle !== prize) a.blips.push({ x: prize.pos.x, z: prize.pos.z, color: '#ffd23f', label: 'Coupe', kind: 'car' });
          if (!hot && p.vehicle === prize && near(prize.pos, dest.x, dest.z, 7) && prize.speed < 4) return 'passed';
          return 'running';
        },
        cleanup() {
          mk.dispose(game.scene);
          prize.persistent = false;
          prize.missionTag = '';
        },
      };
      return a;
    },
  },
  {
    id: 6,
    title: 'High Water',
    banter: ['MARISOL: Mama thinks you work in aviation now. She is telling the whole church.', 'MARISOL: Harlan’s roof has a helipad, a pool and a statue of Harlan. The statue has a smaller helipad.', 'MARISOL: Do not look down. Or do. I cannot see you. I am not your mother.', 'MARISOL: If the alarm goes, everybody comes, including the news. Do not wave. Fine, one wave.'],
    failLine: 'MARISOL: Harlan’s security has your photo now. It is not even a good one.',
    contact: 'Marisol Vey',
    start: { x: BEACH.x0 + 12, z: -196 },
    reward: 8000,
    color: '#7fd8ff',
    intro: [
      'MARISOL: Cousin. The ledger is in a case on the helipad of Gage Tower. Harlan thinks his roof is the safest place in Port Palmera.',
      'MARISOL: The Skylark is on the sand here. You never said you can fly. But you have a flying face.',
      'MARISOL: Set down, grab the case, ignore the alarm, and bring it to the marina crane lot by air. Everyone is waiting.',
    ],
    outro: [
      'MARISOL: We opened the case. It is a decoy, full of Harlan’s poetry. It is very bad poetry.',
      'MARISOL: The real ledger goes out through the swamp tonight on an airboat. Dell Aucoin runs that swamp. He charges a toll. Even to the gators.',
    ],
    act: 'ACT III · THE LEDGER',
    create(game) {
      const pads = [...game.city.helipads].sort((a, b) => b.y0 + b.h - (a.y0 + a.h));
      const pad = pads[0];
      const pc = pad ? game.city.padAt.get(pad) ?? pad : null;
      const roof = pad && pc ? { x: pc.x, y: pad.y0 + pad.h, z: pc.z } : { x: 200, y: 120, z: -220 };
      const lot = { x: 400, z: 300 };
      const mkRoof = new Marker(game.scene, 0x7fd8ff, 5, 4);
      mkRoof.group.position.set(roof.x, roof.y + 0.2, roof.z);
      const mkLot = new Marker(game.scene, 0x7fd8ff, 7, 6).at(lot.x, lot.z);
      mkLot.group.visible = false;
      let stage: 'board' | 'pickup' | 'deliver' = 'board';
      const a: ActiveMission = {
        objective: 'Get in the Skylark on the sand',
        timer: null,
        blips: [],
        update() {
          mkRoof.spin(game.elapsed);
          mkLot.spin(game.elapsed);
          const ch = game.chopper;
          const c = ch.camera();
          if (stage === 'board') {
            const k = ch.crafts[0];
            a.blips = [{ x: k.pos.x, z: k.pos.z, color: '#7fd8ff', label: 'Skylark', kind: 'car' }];
            if (c) {
              stage = 'pickup';
              game.hud.subtitle('MARISOL: The tallest one. You cannot miss it. Please do not test that.');
            }
            return 'running';
          }
          if (!c) {
            a.objective = 'Get back in a Skylark';
            a.blips = ch.crafts.map((k) => ({ x: k.pos.x, z: k.pos.z, color: '#7fd8ff', label: 'Skylark', kind: 'car' as const }));
            return 'running';
          }
          if (stage === 'pickup') {
            a.objective = `Land on the helipad atop the tallest tower · ${Math.round(Math.hypot(c.x - roof.x, c.z - roof.z))} m`;
            a.blips = [{ x: roof.x, z: roof.z, color: '#7fd8ff', label: 'Pad', kind: 'dest' }];
            if (ch.grounded && Math.hypot(c.x - roof.x, c.z - roof.z) < 9 && c.y > roof.y) {
              stage = 'deliver';
              mkRoof.group.visible = false;
              mkLot.group.visible = true;
              game.wanted.setLevel(Math.max(3, game.wanted.level));
              game.audio.cue('pickup');
              game.hud.subtitle('MARISOL: You have it! That noise is the alarm. Also probably me, screaming. Go!');
            }
            return 'running';
          }
          a.objective = `Fly the case to the marina crane lot · ${Math.round(Math.hypot(c.x - lot.x, c.z - lot.z))} m`;
          a.blips = [{ x: lot.x, z: lot.z, color: '#7fd8ff', label: 'Lot', kind: 'dest' }];
          if (ch.grounded && Math.hypot(c.x - lot.x, c.z - lot.z) < 14) return 'passed';
          return 'running';
        },
        cleanup() {
          mkRoof.dispose(game.scene);
          mkLot.dispose(game.scene);
        },
      };
      return a;
    },
  },
];


/** the smuggler's airboat: runs pond to pond across the swamp, away from you when you're close */
class SmugglerAI implements CarAI {
  tx = 0;
  tz = 0;
  t = 99;
  constructor(private game: Game) {}
  private pick(v: Vehicle) {
    const ponds = this.game.map.flats.filter((f) => f.kind === 'pond');
    const p = this.game.player.vehicle ? this.game.player.vehicle.pos : this.game.player.pos;
    let best = ponds[0], bs = -1e9;
    for (let k = 0; k < 10; k++) {
      const f = ponds[Math.floor(Math.random() * ponds.length)];
      const dv = Math.hypot(f.x - v.pos.x, f.z - v.pos.z);
      if (dv < 30 || dv > 200) continue;
      const sc = Math.hypot(f.x - p.x, f.z - p.z) - dv * 0.3;
      if (sc > bs) { bs = sc; best = f; }
    }
    this.tx = best.x;
    this.tz = best.z;
    this.t = 0;
  }
  drive(v: Vehicle, dt: number) {
    this.t += dt;
    if (this.t > 14 || Math.hypot(this.tx - v.pos.x, this.tz - v.pos.z) < 10) this.pick(v);
    // a touch slower than yours, so a good line catches him
    v.input.thr = 0.85;
    v.input.hand = false;
    v.input.steer = steerTo(v, this.tx, this.tz);
  }
}

const sawgrass: MissionDef = {
  id: 7,
  title: 'Sawgrass',
    banter: ['DELL: Gerald is the big one. Gerald’s cousin Darlene is bigger. Do not meet Darlene.', 'DELL: The toll is twenty dollars or one good story. Harlan’s boy gave me neither.', 'DELL: Out here the mosquitoes vote, and they vote for me.', 'DELL: Watch the sawgrass. It has that name for reasons.'],
    failLine: 'DELL: He got by. Gerald is very disappointed in you.',
  contact: 'Dell Aucoin',
  start: { x: -474, z: 80 },
  reward: 4500,
  color: '#b5d36b',
  intro: [
    'DELL: Dell Aucoin. This marsh is mine, the gators are mine, and anybody crossing pays the toll. Even Harlan Gage.',
    'DELL: His courier’s running the real ledger out on a red airboat. Didn’t pay. Didn’t even wave.',
    'DELL: Take a skimmer, run him down and knock the fight out of his boat. Bring the case to my shack. And mind the gators. They have names.',
  ],
  outro: [
    'DELL: So. Everybody’s in here. Marisol, Ray, Lou, Nina, Teo, Celeste. Me, twice.',
    'MARISOL: We all hired the same driver. Nobody tell Harlan we are organised now.',
    'MARISOL: We burned our pages and mailed the rest to the feds. Port Palmera is yours, cousin. Try not to buy anything shiny.',
  ],
  create(game) {
    const ponds = game.map.flats.filter((f) => f.kind === 'pond');
    const start = ponds.filter((f) => Math.hypot(f.x + 600, f.z - 80) < 160).sort(() => Math.random() - 0.5)[0] ?? ponds[0];
    const smug = new Vehicle('airboat', 0x9a2a24);
    smug.place(start.x, start.z, Math.random() * 6.28);
    smug.persistent = true;
    smug.urgent = true;
    smug.driver = 'npc';
    const ai = new SmugglerAI(game);
    smug.ai = ai;
    game.addVehicle(smug);
    const shack = game.map.buildings.filter((b) => b.x < -490 && b.h < 6).sort((a, b) => Math.hypot(a.x + 520, a.z - 74) - Math.hypot(b.x + 520, b.z - 74))[0];
    const drop = shack ? { x: shack.x + shack.w / 2 + 3, z: shack.z } : { x: -500, z: 74 };
    const mkCase = new Marker(game.scene, 0xb5d36b, 1.6, 3);
    mkCase.group.visible = false;
    const mkDrop = new Marker(game.scene, 0xb5d36b, 4, 5).at(drop.x, drop.z);
    mkDrop.group.visible = false;
    let stage: 'board' | 'chase' | 'case' | 'deliver' = 'board';
    let time = 150;
    const cs = { x: 0, z: 0 };
    const a: ActiveMission = {
      objective: 'Take one of Dell’s airboats',
      timer: null,
      blips: [],
      update(dt) {
        mkCase.spin(game.elapsed);
        mkDrop.spin(game.elapsed);
        const p = game.player;
        const ref = p.vehicle ? p.vehicle.pos : p.pos;
        if (stage === 'board') {
          const boats = game.vehicles.filter((v) => v.type === 'airboat' && v !== smug);
          a.blips = boats.map((v) => ({ x: v.pos.x, z: v.pos.z, color: '#b5d36b', label: 'Airboat', kind: 'car' as const }));
          if (p.vehicle && p.vehicle.type === 'airboat' && p.vehicle !== smug) {
            stage = 'chase';
            game.hud.subtitle('DELL: That red one. He has seen you. Hit him hard, and do not hit Gerald.');
          }
          return 'running';
        }
        if (stage === 'chase') {
          time -= dt;
          a.timer = time;
          const d = Math.hypot(ref.x - smug.pos.x, ref.z - smug.pos.z);
          a.objective = d > 160 ? 'He is getting away! Close the gap' : 'Ram the red airboat until it gives up';
          a.blips = [{ x: smug.pos.x, z: smug.pos.z, color: '#ff4040', label: 'Smuggler', kind: 'target' }];
          if (smug.health <= smug.spec.health * 0.35 || smug.wrecked) {
            stage = 'case';
            a.timer = null;
            smug.ai = null;
            smug.driver = null;
            smug.input.thr = 0;
            cs.x = smug.pos.x + 3;
            cs.z = smug.pos.z;
            mkCase.at(cs.x, cs.z);
            mkCase.group.visible = true;
            game.audio.cue('pass');
            game.hud.subtitle('DELL: He is over the side and swimming. The case went in the shallows. Grab it before Gerald does.');
            return 'running';
          }
          if (time <= 0 || d > 320 || !game.vehicles.includes(smug)) {
            a.failReason = 'The smuggler got away';
            return 'failed';
          }
          return 'running';
        }
        if (stage === 'case') {
          a.objective = 'Pick up the case';
          a.blips = [{ x: cs.x, z: cs.z, color: '#b5d36b', label: 'Case', kind: 'dest' }];
          if (Math.hypot(ref.x - cs.x, ref.z - cs.z) < 4.5) {
            stage = 'deliver';
            mkCase.group.visible = false;
            mkDrop.group.visible = true;
            game.audio.cue('pickup');
            game.hud.subtitle('DELL: Good. Now bring it home.');
          }
          return 'running';
        }
        const dd = Math.hypot(ref.x - drop.x, ref.z - drop.z);
        a.objective = `Bring the case to Dell’s shack · ${Math.round(dd)} m`;
        a.blips = [{ x: drop.x, z: drop.z, color: '#b5d36b', label: 'Shack', kind: 'dest' }];
        return dd < 8 ? 'passed' : 'running';
      },
      cleanup() {
        mkCase.dispose(game.scene);
        mkDrop.dispose(game.scene);
        smug.persistent = false;
        smug.urgent = false;
      },
    };
    return a;
  },
};
MISSIONS.push(sawgrass);

/** Harlan Gage on the phone between jobs, once per stage of the story (keyed by jobs done): the
 *  villain was only ever talked about; now he rings you, charming, then rattled, then from custody */
const HARLAN_CALLS: { after: number; lines: string[] }[] = [
  { after: 1, lines: ['HARLAN: Hello. Harlan Gage. You don’t know me, but I own the phone you’re holding. Well, the tower it’s talking to.', 'HARLAN: Somebody took a page out of my book today. Literally. If you hear who, I pay very well for gossip. Toodle-oo.'] },
  { after: 3, lines: ['HARLAN: My crab tasted of microphone tonight. Isn’t that odd? My chef cried. He’s very sensitive.', 'HARLAN: I’ve asked about Marisol Vey’s new driver. People say you’re quiet, punctual, and terrible at hiding.'] },
  { after: 5, lines: ['HARLAN: My accountant says a car followed him all afternoon. He also says the birds were watching him. He is not well.', 'HARLAN: Let me be clear, driver. Whatever they pay you, I’ll double it. I don’t need it to make sense. I’m rich.'] },
  { after: 6, lines: ['HARLAN: You stole my car. My gold car. I had it gold so people would know it’s mine. That is the whole point of gold.', 'HARLAN: Fine. I’m moving my book somewhere nobody can reach. Up. Way up. Don’t tell anyone I told you that. Oh no.'] },
  { after: 7, lines: ['HARLAN: You read my poetry. Nobody reads my poetry. I don’t know how to feel about that.', 'HARLAN: The real book leaves tonight by the swamp. I’m only telling you because I’ve already won. Goodbye, driver.'] },
  { after: 8, lines: ['HARLAN: Harlan Gage, calling from a federal building. They have a vending machine. It takes coins. Who has coins?', 'HARLAN: Well played, driver. When I get out, I’m hiring you. Bring the cousin.'] },
];

export class Missions {
  active: ActiveMission | null = null;
  activeDef: MissionDef | null = null;
  done = new Set<number>();
  markers: Marker[] = [];
  cooldown = 0;
  private introQueue: string[] = [];
  private introT = 0;
  /** the job that just failed, and how long the offer to run it again stands */
  private retryId = -1;
  private retryT = 0;
  /** the running job's chatter: which line is next, and the wait before it */
  private banterI = 0;
  private banterT = 0;
  /** Harlan's calls already taken (saved), and how long you've been free since the last job */
  heardCalls = new Set<number>();
  private freeT = 0;

  constructor(private game: Game) {
    for (const d of MISSIONS) {
      const col = new THREE.Color(d.color).getHex();
      this.markers.push(new Marker(game.scene, col, 2.2, 7).at(d.start.x, d.start.z));
    }
    this.showNext();
  }

  /** the story's next job: the jobs run in order, one marker on the map at a time (they were eight
   *  unconnected errands, all open at once, which made the story unreadable) */
  get next(): MissionDef | null {
    return MISSIONS.find((d) => !this.done.has(d.id)) ?? null;
  }

  /** after a save loads (done is filled in afterwards) or a job ends: only the next job's marker */
  showNext() {
    const n = this.next;
    this.markers.forEach((m, i) => (m.visible = !this.active && !!n && MISSIONS[i] === n));
  }

  get blips(): Blip[] {
    const out: Blip[] = [];
    if (this.active) return this.active.blips;
    const act = this.game.activities;
    if (act && act.active) return act.blips;
    if (act) out.push(...act.blips);
    if (this.game.robbery) out.push(...this.game.robbery.blips);
    if (this.game.bodyShop) out.push(...this.game.bodyShop.blips);
    if (this.game.wardrobe) out.push(...this.game.wardrobe.blips);
    if (this.game.exports) out.push(...this.game.exports.blips);
    if (this.game.skyTours) out.push(...this.game.skyTours.blips);
    if (this.game.garages) out.push(...this.game.garages.blips);
    if (this.game.properties) out.push(...this.game.properties.blips);
    if (this.game.delivery) {
      if (this.game.delivery.active) return this.game.delivery.blips;
      out.push(...this.game.delivery.blips);
    }
    if (this.game.street) out.push(...this.game.street.blips);
    if (this.game.cashVan) out.push(...this.game.cashVan.blips);
    if (this.game.club) out.push(...this.game.club.blips);
    if (this.game.patrol) out.push(...this.game.patrol.blips);
    if (this.game.stunts) out.push(...this.game.stunts.blips);
    const n = this.next;
    if (n) out.push({ x: n.start.x, z: n.start.z, color: n.color, label: String(n.id + 1), kind: 'mission' });
    return out;
  }

  start(id: number) {
    const g = this.game;
    const d = MISSIONS[id];
    if (!d || this.active) return;
    this.activeDef = d;
    this.markers.forEach((m) => (m.visible = false));
    g.hud.bigMessage(d.title, `${d.act ? d.act + '  ·  ' : ''}A job for ${d.contact}`, d.color);
    g.audio.cue('start');
    this.introQueue = [...d.intro];
    this.introT = 0;
    this.banterI = 0;
    this.banterT = 16;
    this.freeT = 0;
    this.active = d.create(g, this);
  }

  /** back to the job's start, heat cleared, straight into it again (the intro is skipped: you've heard it) */
  retry(d: MissionDef) {
    const g = this.game;
    if (g.player.vehicle) g.exitVehicle();
    g.wanted.clear();
    g.teleport(d.start.x, d.start.z);
    this.cooldown = 0;
    this.start(d.id);
    this.introQueue = [];
    g.hud.subtitle(`${d.contact.split(' ')[0].toUpperCase()}: From the top. Quietly this time.`, 3.5);
  }

  cancel(reason: string) {
    if (!this.active || !this.activeDef) return;
    this.finish('failed', reason);
  }

  private finish(st: Status, reason = '') {
    const g = this.game;
    const d = this.activeDef!;
    this.active?.cleanup();
    this.introQueue = [];
    this.active = null;
    this.activeDef = null;
    this.cooldown = 6;
    if (st === 'passed') {
      this.done.add(d.id);
      g.addCash(d.reward);
      setTimeout(() => g.saveGame.save('Progress saved'), 3500);
      g.hud.bigMessage('JOB DONE', `+$${d.reward.toLocaleString()}`, '#7dff9a');
      g.audio.cue('pass');
      // the call afterwards: what the job turned up, and who to see next
      const outro = d.outro ?? [];
      this.introQueue = [...outro];
      this.introT = 4.5;
      if (this.done.size === MISSIONS.length) setTimeout(() => g.hud.subtitle('THE END. Every job done. Port Palmera is yours to roam.', 6), 4500 + outro.length * 5000);
    } else {
      g.hud.bigMessage('JOB FAILED', reason, '#ff5a5a');
      g.audio.cue('fail');
      // the contact's verdict, then the offer to go again from the top (a failed job left you
      // wherever it fell apart, to drive back to the marker and sit through the intro again)
      if (d.failLine) {
        this.introQueue = [d.failLine];
        this.introT = 2.6;
      }
      this.retryId = d.id;
      this.retryT = 14;
    }
    this.showNext();
  }

  update(dt: number) {
    const g = this.game;
    this.markers.forEach((m) => m.spin(g.elapsed));
    if (this.introQueue.length) {
      this.introT -= dt;
      if (this.introT <= 0) {
        g.hud.subtitle(this.introQueue.shift()!, 5);
        this.introT = 5;
      }
    }
    if (this.active && this.activeDef?.banter && !this.introQueue.length) {
      // a line every ~25 s once the briefing's done, never over a line the job itself is saying
      this.banterT -= dt;
      const b = this.activeDef.banter;
      if (this.banterT <= 0 && this.banterI < b.length && !g.hud.subtitleBusy) {
        g.hud.subtitle(b[this.banterI++], 5.5);
        this.banterT = 22 + Math.random() * 8;
      }
    }
    if (this.active) {
      const st = this.active.update(dt);
      if (st !== 'running') this.finish(st, this.active.failReason);
      return;
    }
    if (this.retryT > 0) {
      this.retryT -= dt;
      const d = MISSIONS[this.retryId];
      if (d && !g.player.dead) {
        g.hud.prompt(`<kbd>Y</kbd> Retry ${d.title}`);
        if (g.input.hit('KeyY')) {
          this.retryT = 0;
          this.retry(d);
          return;
        }
      }
    }
    // between jobs, once you've had half a minute to yourself: Harlan rings (not mid-chase, not
    // over somebody else's call)
    if (!this.introQueue.length && this.retryT <= 0 && g.wanted.level === 0 && !g.player.dead) {
      this.freeT += dt;
      const call = HARLAN_CALLS.find((c) => c.after === this.done.size && !this.heardCalls.has(c.after));
      if (call && this.freeT > 30 && !g.hud.subtitleBusy) {
        this.heardCalls.add(call.after);
        g.hud.toast('Incoming call · Unknown number');
        g.audio.cue('pickup');
        this.introQueue = [...call.lines];
        this.introT = 1.5;
      }
    } else this.freeT = 0;
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return;
    }
    const p = g.player;
    if (p.dead) return;
    const ref = p.vehicle ? p.vehicle.pos : p.pos;
    for (const d of [this.next].filter((x): x is MissionDef => !!x)) {
      if (near(ref, d.start.x, d.start.z, 2.6) && Math.abs(ref.y - groundAt(d.start.x, d.start.z)) < 3) {
        if (g.wanted.level > 0) {
          g.hud.prompt('Lose the cops before starting a job');
          return;
        }
        if (p.vehicle && p.vehicle.speed > 3) return;
        this.start(d.id);
        return;
      }
    }
  }

  get objective(): string {
    return this.active ? this.active.objective : '';
  }
  get timer(): number | null {
    return this.active ? this.active.timer : null;
  }
  get title(): string {
    return this.activeDef ? this.activeDef.title : '';
  }
}
