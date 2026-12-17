import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Game } from './game';
import type { Vehicle } from '../entities/vehicle';
import type { Human } from '../entities/human';
import type { AiDriver } from './traffic';
import { rayCapsule, rayCar, rayBody } from './rays';
import { Dogfight } from './dogfight';

/**
 * The fighter: a twin-engined delta jet parked at the west end of the airport runway (and one more
 * anywhere: type "jet" in the chat). Mouse-aim flying: look where you want to go and the jet banks
 * and pulls round to it; W/S throttle, Shift afterburner, A/D roll. Left mouse the cannon, right mouse
 * a homing missile, Space drops a bomb. Land it gently on anything flat; fly it into a building and
 * it is over. F on the ground gets out; F in the air ejects. Up there, somebody comes to fight you (dogfight.ts).
 */

export interface Jet {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  q: THREE.Quaternion;
  speed: number;
  throttle: number;
  grounded: boolean;
  /** vertical sink speed (stall) */
  sink: number;
  burners: THREE.Mesh[];
  gear: THREE.Object3D;
  /** flying with nobody in it (ejected): it goes down */
  empty: boolean;
  dead: boolean;
  side: number;
  /** your jet's health (0..100), and seconds since it was last hit */
  hp: number;
  hitT: number;
  /** shot down: trailing fire all the way to the ground */
  burning: boolean;
}
type Foe = Dogfight['foes'][number];
interface Missile { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; target: Vehicle | null; foe: Foe | null; dodged?: boolean }
interface Bomb { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number }

const GEAR_H = 1.55;
const RUNWAY = { x: -640, z: -1567, yaw: Math.PI / 2 };
/** two more on the flight line beside it */
const LINE = [{ x: -628, z: -1512, yaw: Math.PI }, { x: -602, z: -1512, yaw: Math.PI }];
const UP = new THREE.Vector3(0, 1, 0);

interface G {
  shake: number;
  camYaw: number;
  camPitch: number;
}

export class Jets {
  readonly list: Jet[] = [];
  piloted: Jet | null = null;
  private missiles: Missile[] = [];
  private bombs: Bomb[] = [];
  private gunT = 0;
  private missileT = 0;
  private bombT = 0;
  private el: HTMLDivElement;
  private nose: HTMLDivElement;
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();
  private readonly qi = new THREE.Quaternion();
  private crashT = 0;
  readonly fight: Dogfight;

  constructor(private g: Game) {
    this.spawn(RUNWAY.x, RUNWAY.z, RUNWAY.yaw);
    for (const l of LINE) this.spawn(l.x, l.z, l.yaw);
    this.fight = new Dogfight(g, this);
    const css = document.createElement('style');
    css.textContent = `
#sw-jet { position: fixed; left: 24px; bottom: 300px; z-index: 12; font: 700 15px/1.5 'Barlow Condensed', 'Barlow', sans-serif; color: #e8fff0; text-shadow: 0 1px 2px #000; letter-spacing: .06em; display: none; pointer-events: none; }
#sw-jet b { color: #7dffb0; font-size: 22px; }
#sw-jet .bar { width: 150px; height: 6px; background: rgba(255,255,255,.15); border-radius: 3px; overflow: hidden; margin: 2px 0 6px; }
#sw-jet .hp i { background: linear-gradient(90deg, #ff6b4a, #7dffb0) !important; }
#sw-jet .bar i { display: block; height: 100%; background: linear-gradient(90deg, #7dffb0, #ffd166, #ff6b4a); }
#sw-jet .warn { color: #ff6b6b; animation: swjw .5s steps(2) infinite; }
@keyframes swjw { 50% { opacity: .2; } }
#sw-nose { position: fixed; width: 26px; height: 26px; margin: -13px 0 0 -13px; border: 2px solid rgba(125,255,176,.9); border-radius: 50%; z-index: 12; pointer-events: none; display: none; box-shadow: 0 0 6px rgba(0,0,0,.6); }
#sw-nose::after { content: ''; position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; background: #7dffb0; border-radius: 50%; }
`;
    document.head.appendChild(css);
    this.el = document.createElement('div');
    this.el.id = 'sw-jet';
    document.body.appendChild(this.el);
    this.nose = document.createElement('div');
    this.nose.id = 'sw-nose';
    document.body.appendChild(this.nose);
  }

  /** a jet on the ground at (x, z) facing yaw */
  spawn(x: number, z: number, yaw: number): Jet {
    const j = this.make(new THREE.Vector3(x, this.g.groundY(x, z) + GEAR_H, z), yaw);
    j.grounded = true;
    this.list.push(j);
    return j;
  }

  /** one in the air (not on the list of jets you can take) */
  make(pos: THREE.Vector3, yaw: number, look: 'grey' | 'bandit' | 'ace' = 'grey'): Jet {
    const { group, burners, gear } = jetMesh(look);
    const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    group.position.copy(pos);
    group.quaternion.copy(q);
    group.userData.far = look !== 'grey'; // (the light renderer draws these however far off)
    this.g.d.scene.add(group);
    for (const b of burners) b.scale.set(1, 1, 0.001); // (cold: flying lights them)
    return { mesh: group, pos, q, speed: 0, throttle: 0, grounded: false, sink: 0, burners, gear, empty: false, dead: false, side: 1, hp: 100, hitT: 9, burning: false };
  }
  missileMesh() {
    return missileMesh();
  }

  /** you were hit */
  hurt(n: number, at: THREE.Vector3) {
    const j = this.piloted, g = this.g;
    if (!j || j.dead) return;
    j.hp -= n;
    j.hitT = 0;
    const G = g as unknown as G;
    G.shake = Math.max(G.shake, Math.min(0.8, 0.12 + n * 0.015));
    g.fx.sparks(j.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4)), 8);
    g.audio.burst('impact', Math.min(1, 0.3 + n * 0.03), 0);
    void at;
    if (j.hp <= 0) {
      g.hud.banner('SHOT DOWN', 'There is another jet at the airport', '#ff6b6b', 4.5);
      this.crash(j, true);
    }
  }
  mend(n: number) {
    if (this.piloted) this.piloted.hp = Math.min(100, this.piloted.hp + n);
  }

  /** (the chat's "jet") one in the air above you, flying, and you in it */
  callIn() {
    const g = this.g;
    if (this.piloted) return;
    if (g.inCar) {
      g.inCar.vel.set(0, 0);
      g.exit();
    }
    const P = g.me.pos;
    const yaw = g.camYaw + Math.PI;
    const j = this.spawn(P.x, P.z, yaw);
    j.pos.y = Math.max(160, g.groundY(P.x, P.z) + 160);
    j.grounded = false;
    j.speed = 95;
    j.throttle = 0.75;
    this.enter(j);
    g.hud.toast('Your <b>jet</b>. Look where you want to go. <kbd>W</kbd>/<kbd>S</kbd> throttle · <kbd>Shift</kbd> burner · <kbd>LMB</kbd> cannon · <kbd>RMB</kbd> missile · <kbd>Space</kbd> bomb · <kbd>F</kbd> eject', 8);
  }

  /** walk up to the jets at the airport */
  goTo() {
    const g = this.g;
    if (g.inCar) {
      g.inCar.vel.set(0, 0);
      g.exit();
    }
    for (const [k, l] of [RUNWAY, ...LINE].entries()) if (!this.list.some((j) => !j.dead && !j.empty && Math.hypot(j.pos.x - l.x, j.pos.z - l.z) < 12)) void this.spawn(l.x, l.z, l.yaw), void k;
    g.me.pos.set(RUNWAY.x + 2.5, 0, RUNWAY.z + 6);
    g.me.vel.set(0, 0);
    g.camYaw = 0.35;
  }

  near(p: THREE.Vector3): Jet | null {
    for (const j of this.list) if (!j.dead && !j.empty && j !== this.piloted && j.grounded && j.pos.distanceTo(p) < 8.5) return j;
    return null;
  }

  enter(j: Jet) {
    const g = this.g;
    this.piloted = j;
    g.me.state = 'car';
    g.me.root.visible = false;
    g.me.vehicle = null;
    const f = this.v1.set(0, 0, 1).applyQuaternion(j.q);
    g.camYaw = Math.atan2(-f.x, -f.z);
    g.camPitch = Math.asin(THREE.MathUtils.clamp(f.y, -1, 1));
    g.hud.area('Fighter jet', j.grounded ? 'W to throttle up, pull up past 120 mph' : 'Coral Bay Air Guard');
    this.el.style.display = 'block';
  }

  /** out: on the ground beside it, or (in the air) ejected down to the ground below */
  exit(eject = false) {
    const g = this.g;
    const j = this.piloted;
    if (!j) return;
    this.piloted = null;
    g.me.state = 'idle';
    g.me.root.visible = true;
    this.el.style.display = 'none';
    this.nose.style.display = 'none';
    const r = this.v1.set(1, 0, 0).applyQuaternion(j.q).setY(0).normalize();
    const x = j.pos.x + r.x * 5, z = j.pos.z + r.z * 5;
    const gy = g.groundY(x, z);
    g.me.pos.set(x, gy < -2 ? -1.2 : Math.max(gy, g.kerbY(x, z)), z);
    g.me.vel.set(0, 0);
    if (eject) {
      j.empty = true;
      g.hud.toast('Ejected. Your jet is going down somewhere.', 4);
      g.audio.gun('whoosh', 1, 0);
      this.offshore(x, z);
    }
  }

  private adrift = 0;
  /** down in the sea with no land in reach: the coast guard comes */
  private offshore(x: number, z: number) {
    const g = this.g;
    for (let k = 0; k < 16; k++) {
      const a = (k / 8) * Math.PI * 2, r = k < 8 ? 60 : 150;
      if (g.groundY(x + Math.cos(a) * r, z + Math.sin(a) * r) > -2) return;
    }
    this.adrift = 4;
  }

  /** the pilot's controls and the flight (call instead of the foot / car update) */
  pilotUpdate(dt: number, alive: boolean) {
    const g = this.g;
    const j = this.piloted!;
    const i = g.input;
    const G = g as unknown as G;
    if (!alive) {
      this.exit(true);
      return;
    }
    // throttle
    if (i.down('KeyW') || i.down('ArrowUp')) j.throttle = Math.min(1, j.throttle + dt * 0.7);
    if (i.down('KeyS') || i.down('ArrowDown')) j.throttle = Math.max(0, j.throttle - dt * 0.9);
    const burner = (i.down('ShiftLeft') || i.down('ShiftRight')) && j.throttle > 0.6;
    // where the camera looks is where we want to go
    const cp = Math.cos(G.camPitch);
    const aim = this.v2.set(-Math.sin(G.camYaw) * cp, Math.sin(G.camPitch), -Math.cos(G.camYaw) * cp).normalize();
    const roll = (i.down('KeyA') ? 1 : 0) - (i.down('KeyD') ? 1 : 0);
    this.fly(j, dt, aim, roll, burner);
    // getting out
    if (i.hit('KeyF')) {
      if (j.grounded && j.speed < 8) {
        this.mend(100);
        this.exit(false);
      } else this.exit(true);
      return;
    }
    // guns
    this.gunT -= dt;
    this.missileT -= dt;
    this.bombT -= dt;
    if (i.locked && i.mouse(0) && this.gunT <= 0) {
      this.gunT = 0.045;
      this.cannon(j);
    }
    if (i.locked && i.mouse(2) && this.missileT <= 0) {
      this.missileT = 0.7;
      this.fireMissile(j);
    }
    if (i.hit('Space') && this.bombT <= 0 && !j.grounded) {
      this.bombT = 0.35;
      this.dropBomb(j);
    }
    // the readout
    const alt = Math.max(0, j.pos.y - Math.max(0, g.groundY(j.pos.x, j.pos.z)));
    const stall = !j.grounded && j.speed < 52;
    j.hitT += dt;
    if (j.hitT > 5) j.hp = Math.min(100, j.hp + dt * 2.5);
    if (j.hp < 45) g.fx.trail(this.nozzle(j, 0), 1.2, j.hp < 25 ? 0.12 : 0.4);
    this.el.innerHTML = `<div class="bar hp"><i style="width:${Math.round(Math.max(0, j.hp))}%"></i></div><b>${Math.round(j.speed * 1.944)}</b> KT &nbsp; <b>${Math.round(alt * 3.281)}</b> FT<div class="bar"><i style="width:${Math.round(j.throttle * 100)}%"></i></div>${burner ? 'AFTERBURNER' : j.grounded ? (j.speed > 55 ? 'PULL UP' : 'THROTTLE UP') : ''}${stall ? '<div class="warn">STALL</div>' : alt < 60 && !j.grounded && j.speed > 60 ? '<div class="warn">PULL UP</div>' : ''}`;
    // where the nose points, on screen
    const np = this.v1.set(0, 0, 400).applyQuaternion(j.q).add(j.pos).project(g.d.camera);
    if (np.z < 1) {
      this.nose.style.display = 'block';
      this.nose.style.left = `${((np.x + 1) / 2) * innerWidth}px`;
      this.nose.style.top = `${((1 - np.y) / 2) * innerHeight}px`;
    } else this.nose.style.display = 'none';
    g.me.pos.copy(j.pos);
  }

  /** one step of flight for jet j: steer towards aim (mouse-aim), throttle, lift, stall, the ground */
  fly(j: Jet, dt: number, aim: THREE.Vector3 | null, rollIn: number, burner: boolean, agility = 1) {
    const g = this.g;
    const fwd = this.v1.set(0, 0, 1).applyQuaternion(j.q);
    // speed: thrust, drag, climbing costs speed and diving gains it
    const thrust = j.throttle * (burner ? 46 : 30);
    const drag = (j.grounded ? 0.0024 : 0.0019) * j.speed * j.speed + (j.grounded && j.throttle < 0.05 ? 6 : 0);
    j.speed = Math.max(0, j.speed + (thrust - drag - 9.8 * fwd.y * 0.9) * dt);
    if (burner) for (let k = 0; k < 2; k++) g.fx.flame(this.nozzle(j, k), fwd, 1.4);
    // steering
    this.qi.copy(j.q).invert();
    const auth = THREE.MathUtils.clamp(j.speed / 70, 0.15, 1.2) * agility;
    if (j.grounded) {
      // taxiing and the take-off roll: turn on the nosewheel, pull up when fast enough
      const la = aim ? aim.clone().applyQuaternion(this.qi) : new THREE.Vector3(0, 0, 1);
      const yawErr = Math.atan2(la.x, la.z);
      const steer = THREE.MathUtils.clamp(yawErr * 1.2 + rollIn * 0.6, -0.7, 0.7) * Math.min(1, j.speed / 6 + 0.25);
      j.q.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, steer * dt));
      // keep it level on the ground
      const f2 = this.v1.set(0, 0, 1).applyQuaternion(j.q);
      const yaw = Math.atan2(f2.x, f2.z);
      j.q.setFromAxisAngle(UP, yaw);
      fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
      const pitchErr = Math.atan2(la.y, la.z);
      if (j.speed > 55 && pitchErr > 0.04) {
        j.grounded = false;
        j.sink = 0;
        j.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.08));
        g.audio.gun('whoosh', 0.6, 0);
      }
    } else if (aim) {
      const la = aim.clone().applyQuaternion(this.qi);
      const pitchErr = Math.atan2(la.y, Math.hypot(la.z, la.x * 0.3));
      const yawErr = Math.atan2(la.x, la.z);
      // bank into the turn, pull towards the aim, a touch of rudder
      const wul = this.v2.copy(UP).applyQuaternion(this.qi);
      const bank = Math.atan2(wul.x, wul.y);
      const wantBank = THREE.MathUtils.clamp(yawErr * 2.2, -1.3, 1.3);
      const rollRate = rollIn !== 0 ? rollIn * 3.2 : THREE.MathUtils.clamp((wantBank - bank) * 3.5, -2.6, 2.6);
      const pitchRate = THREE.MathUtils.clamp(pitchErr * 3.2, -1.4, 1.4) * auth;
      const yawRate = THREE.MathUtils.clamp(yawErr * 0.9, -0.5, 0.5) * auth;
      const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitchRate * dt, yawRate * dt, rollRate * dt, 'YXZ'));
      j.q.multiply(dq).normalize();
    } else {
      // nobody flying it: the nose drops, it rolls over
      const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25 * dt, 0, 0.6 * dt, 'YXZ'));
      j.q.multiply(dq).normalize();
    }
    fwd.set(0, 0, 1).applyQuaternion(j.q);
    // stall: too slow, it sinks and the nose falls
    if (!j.grounded) {
      const lack = Math.max(0, 58 - j.speed) / 58;
      j.sink = Math.min(30, j.sink + lack * 14 * dt) * (lack > 0 ? 1 : Math.max(0, 1 - dt * 2));
      if (lack > 0.2) j.q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.v2.set(fwd.z, 0, -fwd.x).normalize(), -lack * 0.8 * dt));
    }
    const vel = fwd.clone().multiplyScalar(j.speed);
    vel.y -= j.sink;
    // what's in the way: buildings
    const step = vel.length() * dt;
    if (step > 0.01) {
      const L = Math.hypot(vel.x, vel.z) / vel.length() || 1e-6;
      const d = vel.clone().normalize();
      const hit = g.d.city.collide.ray(j.pos.x, j.pos.y - 0.6, j.pos.z, d.x / L, d.y / L, d.z / L, (step + 4.5) * L);
      if (hit.t < Infinity && j.speed > 12) {
        this.crash(j);
        return;
      }
    }
    j.pos.addScaledVector(vel, dt);
    // the ground
    const gy = g.groundY(j.pos.x, j.pos.z);
    const water = gy < -2;
    const floor = (water ? -0.4 : gy) + GEAR_H;
    if (j.grounded) {
      if (water) {
        this.crash(j);
        return;
      }
      j.pos.y = floor;
    } else if (j.pos.y < floor) {
      const wul = this.v2.copy(UP).applyQuaternion(this.qi.copy(j.q).invert());
      const bank = Math.abs(Math.atan2(wul.x, wul.y));
      const pitch = Math.asin(THREE.MathUtils.clamp(fwd.y, -1, 1));
      const vy = vel.y;
      if (!water && !j.empty && vy > -8 && bank < 0.4 && pitch > -0.22 && pitch < 0.45 && j.speed < 110) {
        // touchdown
        j.grounded = true;
        j.sink = 0;
        j.pos.y = floor;
        g.audio.burst('thud', 0.8, 0);
        (g as unknown as G).shake = Math.max((g as unknown as G).shake, 0.25);
        g.hud.toast('Down. <kbd>S</kbd> to stop, <kbd>F</kbd> to get out.', 3);
      } else {
        this.crash(j);
        return;
      }
    }
    // heights the map can't fly over: the sky has a ceiling
    if (j.pos.y > 2400) j.pos.y = 2400;
    j.mesh.position.copy(j.pos);
    j.mesh.quaternion.copy(j.q);
    j.gear.visible = j.grounded || j.pos.y - floor < 25;
    const glow = 0.35 + j.throttle * 0.9 + (burner ? 1.2 : 0);
    for (const b of j.burners) {
      b.scale.set(1, 1, glow);
      (b.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.3 + glow * 0.35);
    }
    // the cars and people it rolls into on the ground
    if (j.grounded && j.speed > 6) {
      for (const h of [...g.peds.list, ...g.police.officers, ...g.story.gangHumans, ...g.gangs.humans]) {
        if (!h.alive || h.pos.distanceTo(j.pos) > 4) continue;
        h.knock(fwd.x, fwd.z, 8, true);
        g.gore.carHit(h, { pos: j.pos, vel: new THREE.Vector2(fwd.x * j.speed, fwd.z * j.speed), speed: j.speed, yaw: Math.atan2(fwd.x, fwd.z), halfL: 6 }, null);
      }
    }
  }

  private nozzle(j: Jet, k: number) {
    return new THREE.Vector3(k ? 0.55 : -0.55, 0.05, -5.9).applyQuaternion(j.q).add(j.pos);
  }

  private crash(j: Jet, shot = false) {
    const g = this.g;
    const at = j.pos.clone();
    const gy = g.groundY(at.x, at.z);
    at.y = Math.max(at.y, (gy < -2 ? -0.5 : gy) + 0.5);
    if (j === this.piloted && this.fight.on) this.fight.end();
    // (the pilot is thrown clear: the blast is for everyone else)
    const mine = j === this.piloted;
    if (mine) g.me.pos.set(at.x, -500, at.z);
    g.arsenal.blast(at, 16, gy < -2);
    for (let k = 0; k < 3; k++) g.fx.explode(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 4, (Math.random() - 0.5) * 8)));
    g.fx.debris(at, [0.45, 0.47, 0.5], 60);
    g.audio.burst('boom', 1, 0);
    (g as unknown as G).shake = Math.max((g as unknown as G).shake, Math.max(0.3, 1.2 - at.distanceTo(g.d.camera.position) / 200));
    if (mine) {
      this.exit(false);
      g.me.pos.set(at.x, gy < -2 ? -1.2 : Math.max(gy, g.kerbY(at.x, at.z)), at.z);
      g.hurt(45, at);
      this.offshore(at.x, at.z);
      if (g.health > 0 && !shot) g.hud.banner('CRASHED', 'You walked away from that. Somehow.', '#ff9f43', 3.5);
    }
    j.dead = true;
    j.mesh.removeFromParent();
    if (this.list.includes(j)) this.list.splice(this.list.indexOf(j), 1);
    if (!this.list.some((x) => !x.dead && x.grounded && x.pos.distanceTo(new THREE.Vector3(RUNWAY.x, x.pos.y, RUNWAY.z)) < 30)) this.crashT = 25;
  }

  // ------------------------------------------------------------------ weapons
  private cannon(j: Jet) {
    const g = this.g;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(j.q);
    const dir = fwd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.012, (Math.random() - 0.5) * 0.012, (Math.random() - 0.5) * 0.012)).normalize();
    const from = new THREE.Vector3(j.side * 0.9, 0.3, 4.6).applyQuaternion(j.q).add(j.pos);
    j.side = -j.side;
    let best = 600;
    const L = Math.hypot(dir.x, dir.z) || 1e-6;
    const sh = g.d.city.collide.ray(from.x, from.y, from.z, dir.x / L, dir.y / L, dir.z / L, best * L);
    if (sh.t < Infinity) best = sh.t / L;
    if (dir.y < 0) {
      const gy = Math.max(-0.5, g.groundY(from.x + dir.x * 50, from.z + dir.z * 50));
      const tg = (gy - from.y) / dir.y;
      if (tg > 0 && tg < best) best = tg;
    }
    // the other jets (a little help: they are small and quick)
    let foe: Foe | null = null;
    for (const b of this.fight.foes) {
      const x = b.j.pos.clone().sub(from), t = x.dot(dir);
      if (t < 5 || t > 1100 || x.addScaledVector(dir, -t).length() > 5 + t * 0.011) continue;
      if (!foe || t < best) {
        foe = b;
        best = t;
      }
    }
    let ped: Human | null = null, car: Vehicle | null = null;
    if (!foe) for (const h of [...g.peds.list, ...g.police.officers, ...g.story.gangHumans, ...g.gangs.humans]) {
      if (!h.alive) continue;
      const t = h.rag ? rayBody(from, dir, h.rag.p, 0.7) : rayCapsule(from, dir, h.pos, 1.8, 0.9);
      if (t > 0 && t < best) {
        best = t;
        ped = h;
        car = null;
      }
    }
    if (!foe) for (const v of g.allVehicles) {
      const t = rayCar(from, dir, v);
      if (t > 0 && t < best) {
        best = t;
        car = v;
        ped = null;
      }
    }
    const end = foe ? foe.j.pos.clone() : from.clone().addScaledVector(dir, best);
    g.fx.tracer(from, end);
    g.fx.muzzle(from, dir);
    g.audio.gun('cannon', 0.9);
    if (foe) {
      g.fx.sparks(end, 7);
      this.fight.hit(foe, 8);
      return;
    }
    if (ped) {
      g.gore.burst(ped, dir.clone().multiplyScalar(14), 0.9);
      g.police.crime(g.police.officers.includes(ped) ? 0.6 : 0.4, j.pos);
    } else if (car) {
      car.damage(380);
      g.fx.sparks(end, 12);
      if (car.driver === 'ai' && car.ai) (car.ai as AiDriver).fleeing = true;
      if (car.driver === 'police') g.police.crime(0.3, j.pos);
    } else if (best < 600) {
      g.fx.sparks(end, 8);
      g.fx.debris(end, [0.5, 0.48, 0.44], 5);
    }
    g.peds.scare(end.x, end.z, 40);
  }

  private fireMissile(j: Jet) {
    const g = this.g;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(j.q);
    // the target: the car closest to the nose
    const foe = this.fight.locked;
    let target: Vehicle | null = null, bd = 0.35;
    if (!foe) for (const v of g.allVehicles) {
      if (v.health <= 0) continue;
      this.v1.copy(v.pos).sub(j.pos);
      const d = this.v1.length();
      if (d > 700 || d < 20) continue;
      const a = Math.acos(THREE.MathUtils.clamp(this.v1.normalize().dot(fwd), -1, 1));
      if (a < bd) {
        bd = a;
        target = v;
      }
    }
    const from = new THREE.Vector3(j.side * 2.6, -0.4, 0.5).applyQuaternion(j.q).add(j.pos);
    j.side = -j.side;
    const m = missileMesh();
    m.userData.far = true;
    m.position.copy(from);
    g.d.scene.add(m);
    this.missiles.push({ mesh: m, pos: from, vel: fwd.clone().multiplyScalar(j.speed + 30), t: 0, target, foe });
    g.audio.gun('launch', 1);
    if (foe) g.hud.toast('Fox two!', 1.2);
    else if (target) g.hud.toast(`Missile locked: <b>${target.spec.name}</b>`, 1.2);
  }

  private dropBomb(j: Jet) {
    const g = this.g;
    const from = new THREE.Vector3(0, -1.0, 0).applyQuaternion(j.q).add(j.pos);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(j.q);
    const m = bombMesh();
    m.position.copy(from);
    m.quaternion.copy(j.q);
    g.d.scene.add(m);
    this.bombs.push({ mesh: m, pos: from, vel: fwd.multiplyScalar(j.speed * 0.95).add(new THREE.Vector3(0, -3, 0)), t: 0 });
    g.audio.gun('throw', 0.8);
  }

  // ------------------------------------------------------------------ the world's part
  update(dt: number) {
    // (the ones on the ground, from across the bay: not drawn)
    for (const j of this.list) j.mesh.visible = j === this.piloted || j.mesh.position.distanceToSquared(this.g.d.camera.position) < 900 * 900;
    const g = this.g;
    // jets with nobody in them, flying: going down
    for (const j of [...this.list]) if (j.empty && !j.grounded && !j.dead) {
      this.fly(j, dt, null, 0, false);
      if (!j.burning || j.dead) continue;
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(j.q);
      g.fx.flame(j.pos.clone().addScaledVector(f, -3), f, 3);
      g.fx.trail(j.pos.clone().addScaledVector(f, -5), 2.6, 0.08);
    }
    if (this.adrift > 0 && (this.adrift -= dt) <= 0 && g.health > 0 && !this.piloted) {
      this.goTo();
      g.hud.toast('The coast guard fished you out and dropped you at the airport. There is another jet.', 5);
    }
    this.fight.update(dt);
    // a new jet on the runway a while after the last one went
    if (this.crashT > 0) {
      this.crashT -= dt;
      if (this.crashT <= 0 && Math.hypot(g.player.pos.x - RUNWAY.x, g.player.pos.z - RUNWAY.z) > 60) this.spawn(RUNWAY.x, RUNWAY.z, RUNWAY.yaw);
      else if (this.crashT <= 0) this.crashT = 5;
    }
    for (let k = this.missiles.length - 1; k >= 0; k--) {
      const m = this.missiles[k];
      m.t += dt;
      const foe = m.foe && this.fight.foes.includes(m.foe) ? m.foe : null;
      if (foe && m.t > 0.04) {
        const d = foe.j.pos.distanceTo(m.pos);
        if (d < 190 && !m.dodged) {
          m.dodged = true;
          if (this.fight.dodge(foe)) m.foe = null;
        }
        const want = this.v1.copy(foe.j.pos).sub(m.pos).normalize().multiplyScalar(Math.max(200, m.vel.length()));
        m.vel.lerp(want, Math.min(1, dt * 5));
        if (d < 12) {
          g.fx.explode(m.pos, 1.4);
          this.fight.hit(foe, foe.ace ? 130 : 170);
          m.mesh.removeFromParent();
          this.missiles.splice(k, 1);
          continue;
        }
      } else if (m.target && g.allVehicles.includes(m.target) && m.t > 0.04) {
        const want = this.v1.copy(m.target.pos).setY(m.target.pos.y + 0.7).sub(m.pos).normalize().multiplyScalar(Math.max(140, m.vel.length()));
        m.vel.lerp(want, Math.min(1, dt * 4));
      }
      m.vel.setLength(Math.min(foe ? 290 : 190, m.vel.length() + (foe ? 170 : 90) * dt));
      const dir = m.vel.clone().normalize();
      const next = m.pos.clone().addScaledVector(m.vel, dt);
      g.fx.flame(m.pos.clone().addScaledVector(dir, -0.8), dir, 0.9);
      g.fx.trail(m.pos.clone().addScaledVector(dir, -1), 1.2);
      // hits: a car close by, a building, the ground
      let hit = false;
      for (const v of g.allVehicles) if (v.pos.distanceTo(next) < 3.2) {
        g.extras.blowUp(v);
        hit = true;
      }
      const L = Math.hypot(dir.x, dir.z) || 1e-6;
      const step = m.vel.length() * dt;
      if (!hit && g.d.city.collide.ray(m.pos.x, m.pos.y, m.pos.z, dir.x / L, dir.y / L, dir.z / L, step * L).t < Infinity) hit = true;
      const gy = g.groundY(next.x, next.z);
      if (next.y < Math.max(-0.5, gy)) hit = true;
      if (hit || m.t > 7) {
        g.arsenal.blast(next.setY(Math.max(next.y, Math.max(-0.5, gy) + 0.3)), 11, gy < -2);
        m.mesh.removeFromParent();
        this.missiles.splice(k, 1);
        continue;
      }
      m.pos.copy(next);
      m.mesh.position.copy(m.pos);
      m.mesh.lookAt(this.v2.copy(m.pos).add(dir));
    }
    for (let k = this.bombs.length - 1; k >= 0; k--) {
      const b = this.bombs[k];
      b.t += dt;
      b.vel.y -= 9.8 * dt;
      b.vel.multiplyScalar(1 - dt * 0.08);
      const next = b.pos.clone().addScaledVector(b.vel, dt);
      const gy = g.groundY(next.x, next.z);
      const dir = b.vel.clone().normalize();
      const L = Math.hypot(dir.x, dir.z) || 1e-6;
      const wall = g.d.city.collide.ray(b.pos.x, b.pos.y, b.pos.z, dir.x / L, dir.y / L, dir.z / L, b.vel.length() * dt * L).t < Infinity;
      if (wall || next.y < Math.max(-0.5, gy) + 0.2) {
        const at = next.setY(Math.max(next.y, Math.max(-0.5, gy) + 0.4));
        g.arsenal.blast(at, 15, gy < -2);
        for (let n = 0; n < 2; n++) g.fx.explode(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 7, Math.random() * 3, (Math.random() - 0.5) * 7)));
        b.mesh.removeFromParent();
        this.bombs.splice(k, 1);
        continue;
      }
      b.pos.copy(next);
      b.mesh.position.copy(b.pos);
      b.mesh.lookAt(this.v2.copy(b.pos).add(dir));
    }
  }

  /** the chase camera: behind and above, looking where you aim */
  camera(dt: number) {
    const g = this.g;
    const G = g as unknown as G;
    const j = this.piloted!;
    const cam = g.d.camera;
    const cp = Math.cos(G.camPitch);
    const look = this.v1.set(-Math.sin(G.camYaw) * cp, Math.sin(G.camPitch), -Math.cos(G.camYaw) * cp).normalize();
    const pos = j.pos.clone().addScaledVector(look, -26).add(new THREE.Vector3(0, 6.5, 0));
    const gy = g.groundY(pos.x, pos.z);
    pos.y = Math.max(pos.y, Math.max(-0.5, gy) + 1.2);
    if (G.shake > 0) {
      pos.x += (Math.random() - 0.5) * G.shake;
      pos.y += (Math.random() - 0.5) * G.shake;
      G.shake = Math.max(0, G.shake - dt * 1.2);
    }
    cam.position.copy(pos);
    cam.lookAt(this.v2.copy(j.pos).addScaledVector(look, 60).add(new THREE.Vector3(0, 2, 0)));
    const fov = 68 + Math.min(14, j.speed * 0.08);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
    cam.updateProjectionMatrix();
    this.fight.draw();
  }

  /** jets parked on the ground, for the radar */
  blips() {
    return [
      ...this.list.filter((j) => j !== this.piloted && !j.dead && !j.empty).map((j) => ({ x: j.pos.x, z: j.pos.z, kind: 'jet' as const })),
      ...this.fight.foes.map((b) => ({ x: b.j.pos.x, z: b.j.pos.z, kind: 'bandit' as const })),
    ];
  }

  get flying() {
    return !!this.piloted;
  }
}

// ------------------------------------------------------------------ the jet's model (nose +z)
const grey = new THREE.MeshStandardMaterial({ color: 0x7e8792, metalness: 0.55, roughness: 0.42 });
const darkGrey = new THREE.MeshStandardMaterial({ color: 0x3a4048, metalness: 0.5, roughness: 0.5 });
const coral = new THREE.MeshStandardMaterial({ color: 0xff6b6b, metalness: 0.3, roughness: 0.45 });
const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3a2a10, metalness: 0.9, roughness: 0.06, envMapIntensity: 1.6 });
const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x2a2826, metalness: 0.85, roughness: 0.35 });
const tyre = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
const white = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4, metalness: 0.2 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** a flat plate from an outline in the (x, z) plane, t thick */
function plate(pts: [number, number][], t: number) {
  const s = new THREE.Shape();
  pts.forEach(([x, z], k) => (k ? s.lineTo(x, z) : s.moveTo(x, z)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: t * 0.4, bevelSize: t * 0.5, bevelSegments: 1 });
  // shape (x, y) -> (x, z), extruded along y
  g.rotateX(Math.PI / 2);
  g.translate(0, t / 2, 0);
  return g;
}

const LOOKS = {
  grey: { skin: grey, trim: coral },
  bandit: { skin: new THREE.MeshStandardMaterial({ color: 0x2b2f38, metalness: 0.55, roughness: 0.4 }), trim: new THREE.MeshStandardMaterial({ color: 0xc8102e, metalness: 0.3, roughness: 0.4, emissive: 0x500008 }) },
  ace: { skin: new THREE.MeshStandardMaterial({ color: 0xa80f1c, metalness: 0.45, roughness: 0.32 }), trim: new THREE.MeshStandardMaterial({ color: 0xffb02e, metalness: 0.6, roughness: 0.3, emissive: 0x4a2a00 }) },
};

/** everything standing still in a group, made one mesh per material (a jet was thirty-odd draws, times every shadow map) */
function fuse(g: THREE.Group) {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const o of [...g.children]) {
    const m = o as THREE.Mesh, mat = m.material as THREE.Material;
    if (!m.isMesh || mat.transparent) continue;
    m.updateMatrix();
    const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n);
    by.set(mat, [...(by.get(mat) ?? []), q]);
    m.geometry.dispose();
    g.remove(m);
  }
  for (const [mat, list] of by) g.add(mesh(mergeGeometries(list), mat));
}

function jetMesh(look: keyof typeof LOOKS = 'grey'): { group: THREE.Group; burners: THREE.Mesh[]; gear: THREE.Group } {
  const g = new THREE.Group();
  const { skin: grey, trim: coral } = LOOKS[look];
  // the fuselage: a lathe along z (radius by station)
  const prof: [number, number][] = [[0, 6.4], [0.18, 6.0], [0.42, 5.2], [0.62, 4.2], [0.78, 3.0], [0.86, 1.5], [0.9, 0], [0.92, -2.5], [0.9, -4.6], [0.82, -5.6], [0.7, -5.9]];
  const lathe = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 28);
  // (the lathe's axis is +y: turned onto +z, the nose at z 6.4)
  lathe.rotateX(Math.PI / 2);
  lathe.scale(1.05, 0.82, 1);
  const body = mesh(lathe, grey);
  g.add(body);
  // spine and intakes
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.5, 6.2), grey, 0, 0.45, -1.6));
  for (const s of [-1, 1]) {
    const intake = mesh(new THREE.BoxGeometry(0.7, 0.9, 3.4), grey, s * 1.05, -0.15, 0.6);
    g.add(intake);
    g.add(mesh(new THREE.BoxGeometry(0.62, 0.78, 0.06), darkGrey, s * 1.05, -0.15, 2.32));
  }
  // canopy
  const can = mesh(new THREE.SphereGeometry(0.55, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), canopyMat, 0, 0.45, 2.7);
  can.scale.set(0.95, 0.9, 2.6);
  g.add(can);
  // wings: a cropped delta each side, a coral tip
  for (const s of [-1, 1]) {
    const w = mesh(plate([[0.6 * s, 1.6], [5.2 * s, -2.6], [5.2 * s, -3.4], [0.6 * s, -3.6]], 0.14), grey, 0, -0.1, 0);
    g.add(w);
    g.add(mesh(new THREE.BoxGeometry(0.12, 0.16, 0.9), coral, 5.2 * s, -0.04, -3.0));
    // tailplanes
    g.add(mesh(plate([[0.8 * s, -4.2], [3.0 * s, -5.6], [3.0 * s, -6.1], [0.8 * s, -6.1]], 0.1), grey, 0, 0.0, 0));
    // twin fins, canted out
    const fin = mesh(plate([[0, -3.6], [0, -6.0], [2.6, -6.4], [2.6, -5.2]].map(([y, z]) => [y, z] as [number, number]), 0.1), grey);
    fin.rotation.z = Math.PI / 2 - s * 0.32;
    fin.position.set(s * 0.75, 0.35, 0);
    g.add(fin);
    const stripe = mesh(new THREE.BoxGeometry(0.13, 0.5, 1.1), coral, s * (0.75 + 2.1 * Math.sin(0.32)), 0.35 + 2.1 * Math.cos(0.32), -5.8);
    stripe.rotation.z = s * 0.32;
    g.add(stripe);
    // missiles on the wings
    const ms = mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 10).rotateX(Math.PI / 2), white, s * 2.9, -0.4, -1.4);
    g.add(ms);
    g.add(mesh(new THREE.ConeGeometry(0.11, 0.4, 10).rotateX(Math.PI / 2), white, s * 2.9, -0.4, 0.1));
  }
  // engines: two nozzles and their burner flames
  const burners: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.9, 18, 1, true).rotateX(Math.PI / 2), nozzleMat, s * 0.55, 0.05, -5.95));
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 3.2, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.75, 2.2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    flame.position.set(s * 0.55, 0.05, -6.3);
    g.add(flame);
    burners.push(flame);
  }
  // landing gear
  const gear = new THREE.Group();
  for (const [x, z] of [[0, 4.1], [-1.4, -1.2], [1.4, -1.2]] as [number, number][]) {
    gear.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8), darkGrey, x, -0.95, z));
    const wh = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14).rotateZ(Math.PI / 2), tyre, x, -1.25, z);
    gear.add(wh);
  }
  g.add(gear);
  fuse(g);
  fuse(gear);
  return { group: g, burners, gear };
}

function missileMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.4, 10).rotateX(Math.PI / 2), white));
  g.add(mesh(new THREE.ConeGeometry(0.11, 0.4, 10).rotateX(Math.PI / 2), white, 0, 0, 1.4));
  return g;
}

function bombMesh(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CapsuleGeometry(0.22, 1.4, 6, 12).rotateX(Math.PI / 2), darkGrey));
  for (let k = 0; k < 4; k++) {
    const fin = mesh(new THREE.BoxGeometry(0.02, 0.4, 0.35), darkGrey, 0, 0, -0.9);
    fin.rotation.z = (k / 4) * Math.PI * 2;
    g.add(fin);
  }
  return g;
}
