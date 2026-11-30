// Speeder bikes: Kael rides Maro's through the north pass while Legion riders chase, shoot and get sideswiped.
import * as THREE from 'three';
import { A, character } from './assets.js';
import { aimBoneAt } from './player.js';

const UP = new THREE.Vector3(0, 1, 0);
const V = () => new THREE.Vector3();

function makeBike(g, legion) {
  const obj = A.models.speeder.scene.clone(true);
  const glows = [];
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    o.material = o.material.clone();
    if (/Glow/.test(o.name)) { o.material.toneMapped = false; glows.push(o.material); }
    else if (legion) o.material.color.setRGB(0.42, 0.22, 0.2);
  });
  g.scene.add(obj);
  return { obj, glows };
}

// sit a rider on the saddle: thighs forward, shins down, hands on the grips
function seat(rig, bikeObj) {
  const b = rig.bones;
  const q = bikeObj.quaternion;
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q), right = new THREE.Vector3(-1, 0, 0).applyQuaternion(q), down = new THREE.Vector3(0, -1, 0).applyQuaternion(q);
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    if (b['thigh' + s]) aimBoneAt(b['thigh' + s], fwd.clone().multiplyScalar(0.85).addScaledVector(down, 0.45).addScaledVector(right, -sx * 0.12));
    if (b['shin' + s]) aimBoneAt(b['shin' + s], down.clone().addScaledVector(fwd, -0.35));
    const grip = new THREE.Vector3(sx * 0.33, 1.06, 0.42).applyMatrix4(bikeObj.matrixWorld);
    if (b['upperarm' + s]) aimBoneAt(b['upperarm' + s], grip.clone().sub(b['upperarm' + s].getWorldPosition(V())).addScaledVector(down, 0.25));
    if (b['forearm' + s]) aimBoneAt(b['forearm' + s], grip.clone().sub(b['forearm' + s].getWorldPosition(V())));
  }
  if (b.spine) aimBoneAt(b.spine, UP.clone().applyQuaternion(q).addScaledVector(fwd, 0.45));
}

class Hover {
  constructor(g, x, z, yaw, legion) {
    this.g = g;
    Object.assign(this, makeBike(g, legion));
    this.pos = new THREE.Vector3(x, g.terrain.height(x, z), z);
    this.vel = V();
    this.yaw = yaw; this.lean = 0; this.pitch = 0; this.t = Math.random() * 10;
    this.place(0);
  }
  ground(x, z) { return this.g.terrain.height(x, z); }
  // keep off the canyon walls: push back along the wall normal and bleed speed
  walls(dt) {
    const T = this.g.terrain, p = this.pos;
    const d = T.open(p.x, p.z);
    if (d > -1.6) {
      const e = 0.6;
      const n = new THREE.Vector3(T.open(p.x + e, p.z) - T.open(p.x - e, p.z), 0, T.open(p.x, p.z + e) - T.open(p.x, p.z - e)).normalize();
      p.addScaledVector(n, -(d + 1.6));
      const into = this.vel.dot(n);
      if (into > 0) { this.vel.addScaledVector(n, -into * 1.6); this.scrape = Math.min(1, into / 12); }
      return true;
    }
    this.g.world.resolve(p, 0.8, 1.6);
    return false;
  }
  place(dt) {
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const hf = this.ground(this.pos.x + fwd.x * 1.6, this.pos.z + fwd.z * 1.6), hr = this.ground(this.pos.x - fwd.x * 1.4, this.pos.z - fwd.z * 1.4);
    const h = Math.max(hf, hr, this.ground(this.pos.x, this.pos.z));
    this.pos.y += (h - this.pos.y) * Math.min(1, dt * 12 || 1);
    this.pitch += (Math.atan2(hr - hf, 3.0) - this.pitch) * Math.min(1, dt * 6 || 1);
    this.t += dt;
    this.obj.position.copy(this.pos).setY(this.pos.y + Math.sin(this.t * 3.1) * 0.04);
    this.obj.rotation.set(this.pitch, this.yaw, this.lean, 'YXZ');
    this.obj.updateMatrixWorld(true);
  }
  dust(speed) {
    if (speed > 6 && Math.random() < 0.5) {
      const back = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.g.fx.spawn(false, this.pos.clone().addScaledVector(back, 1.6).setY(this.pos.y + 0.15), back.multiplyScalar(speed * 0.15).add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.6, (Math.random() - 0.5) * 2)), 1.2, 0.6 + speed * 0.02, [0.66, 0.54, 0.41], { drag: 2 });
    }
  }
}

// ---------------------------------------------------------------- the player's bike
export class PlayerBike extends Hover {
  constructor(g, x, z, yaw) {
    super(g, x, z, yaw, false);
    this.speed = 0; this.riding = false; this.fireT = 0; this.heat = 0;
  }
  mount() {
    const g = this.g, P = g.player;
    this.riding = true; g.ride = this;
    P.camYaw = this.yaw; P.camPitch = -0.12;
    this.camPos = this.pos.clone().add(new THREE.Vector3(-Math.sin(this.yaw) * 6, 2.6, -Math.cos(this.yaw) * 6));
    g.audio.whoosh(0.6, 200, 900, 0.4);
    g.pip.place(this.pos.clone().add(new THREE.Vector3(0, 1.9, 0)));
  }
  dismount() {
    const g = this.g, P = g.player;
    this.riding = false; g.ride = null;
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    P.pos.copy(this.pos.clone().addScaledVector(side, 1.2));
    P.pos.y = g.world.ground(P.pos.x, P.pos.z);
    P.yaw = this.yaw;
    P.obj.rotation.set(0, this.yaw, 0);
    P.obj.position.copy(P.pos);
    this.speed = 0; this.vel.set(0, 0, 0);
    P.vel.set(0, 0, 0);
    P.play('Idle', 0.2);
  }
  // called by Player.update while riding; returns after setting the camera
  drive(dt, input, ctrl) {
    const g = this.g, P = g.player;
    // steer toward the camera heading, A/D slide
    let dy = Math.atan2(Math.sin(P.camYaw - this.yaw), Math.cos(P.camYaw - this.yaw));
    const turn = THREE.MathUtils.clamp(dy, -1, 1) * 2.6 * dt;
    this.yaw += turn;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), right = new THREE.Vector3(-fwd.z, 0, fwd.x).negate();
    const boost = ctrl && input.key('ShiftLeft') && P.fuel > 0;
    const want = ctrl ? (input.key('KeyS') ? 4 : input.key('KeyW') ? 34 : 22) * (boost ? 1.45 : 1) : 0;
    if (boost) P.fuel = Math.max(0, P.fuel - dt * 22); else P.fuel = Math.min(100, P.fuel + dt * 12);
    this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? 0.9 : 2.2));
    let slide = 0;
    if (ctrl && input.key('KeyD')) slide += 1;
    if (ctrl && input.key('KeyA')) slide -= 1;
    const lat = right.clone().multiplyScalar(slide * 9);
    const wantV = fwd.clone().multiplyScalar(this.speed).add(lat);
    this.vel.lerp(wantV, Math.min(1, dt * 3.5));
    this.pos.addScaledVector(this.vel, dt);
    this.scrape = 0;
    if (this.walls(dt) && this.scrape > 0.2) {
      g.fx.sparks(this.pos.clone().setY(this.pos.y + 0.6), 10, [1, 0.7, 0.4], 6);
      g.fx.shake = Math.max(g.fx.shake, this.scrape * 0.5);
      this.speed *= 1 - this.scrape * 0.5;
      if (this.scrape > 0.6) P.damage(4 * this.scrape, this.pos);
    }
    this.lean += ((-slide * 0.32 - dy * 0.5) - this.lean) * Math.min(1, dt * 5);
    this.place(dt);
    this.dust(this.speed);
    for (const m of this.glows) m.emissiveIntensity = 2 + this.speed * 0.15 + (boost ? 4 : 0);
    g.audio.setJet?.(this.speed > 8);
    // rider
    P.pos.copy(this.pos);
    P.yaw = this.yaw;
    P.obj.position.copy(new THREE.Vector3(0, 0.98, 0.25).applyMatrix4(this.obj.matrixWorld)).add(new THREE.Vector3(0, -0.98, 0));
    P.obj.quaternion.copy(this.obj.quaternion);
    P.play('Idle', 0.2);
    P.mixer.update(dt);
    P.obj.updateMatrixWorld(true);
    seat(P, this.obj);
    // camera: low chase cam, wider with speed
    const cf = new THREE.Vector3(Math.sin(P.camYaw) * Math.cos(P.camPitch), Math.sin(P.camPitch), Math.cos(P.camYaw) * Math.cos(P.camPitch));
    const want2 = this.pos.clone().add(new THREE.Vector3(0, 2.3, 0)).addScaledVector(cf, -(5.2 + this.speed * 0.05));
    const th = g.terrain.height(want2.x, want2.z) + 0.6;
    if (want2.y < th) want2.y = th;
    this.camPos.lerp(want2, Math.min(1, dt * 10));
    const cam = g.camera;
    cam.position.copy(this.camPos);
    if (g.fx.shake > 0) cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(g.fx.shake * 0.25));
    cam.lookAt(this.camPos.clone().add(cf));
    const fovT = 68 + this.speed * 0.35 + (boost ? 6 : 0);
    cam.fov += (fovT - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix();
    // nose blasters: fire where the camera looks
    const W = g.world;
    const far = this.camPos.clone().addScaledVector(cf, 200);
    const st = W.segStatic(this.camPos, far);
    const tt = W.segTargets(this.camPos, far, (tg) => tg.team !== 'player', st ? st.t : 1);
    P.aimPoint.copy(tt ? tt.point : st ? st.point : far);
    P.aimTarget = tt ? tt.target : null;
    this.fireT -= dt;
    this.heat = Math.max(0, this.heat - dt * 30);
    if (ctrl && input.mouse(0) && this.fireT <= 0 && this.heat < 95) {
      this.fireT = 0.11; this.heat += 7;
      this.gun = (this.gun ?? 1) * -1;
      const from = new THREE.Vector3(this.gun * 0.12, 0.6, 2.2).applyMatrix4(this.obj.matrixWorld);
      const dir = P.aimPoint.clone().sub(from).normalize();
      dir.x += (Math.random() - 0.5) * 0.01; dir.y += (Math.random() - 0.5) * 0.01;
      g.combat.fire(from, dir.normalize(), { speed: 170, dmg: 20, team: 'player' });
      g.audio.blaster('player');
      g.fx.spawn(true, from, V(), 0.05, 0.3, [1, 5, 4]);
      P.lastShot = P.t;
    }
    P.heat = this.heat;
    // sideswipe: lean into a Legion bike at speed to knock it into the wall
    for (const e of g.bikes ?? []) {
      if (!e.alive || e === this) continue;
      const d = e.pos.clone().sub(this.pos); d.y = 0;
      const L = d.length();
      if (L < 2.3) {
        const n = d.normalize();
        const rel = this.vel.clone().sub(e.vel).dot(n);
        e.pos.addScaledVector(n, 2.3 - L); e.vel.addScaledVector(n, Math.max(6, rel * 1.4));
        if (rel > 5) { e.damage(200, e.pos.clone().setY(e.pos.y + 1), n, { team: 'player', ram: true }); g.hud.feed?.('SIDESWIPE', 'combo'); g.fx.shake = 0.6; }
        else { g.fx.sparks(this.pos.clone().addScaledVector(n, 1.1).setY(this.pos.y + 0.7), 12, [1, 0.7, 0.4], 6); g.audio.clank(0.5); }
      }
    }
  }
}

// ---------------------------------------------------------------- Legion riders
export class EnemyBike extends Hover {
  constructor(g, x, z, yaw, opts = {}) {
    super(g, x, z, yaw, true);
    this.rider = character('legion');
    this.rider.obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.rider.actions.Idle.play();
    g.scene.add(this.rider.obj);
    this.hp = 70; this.alive = true; this.speed = 20;
    this.side = opts.side ?? (Math.random() < 0.5 ? -1 : 1);
    this.lead = opts.lead ?? (4 + Math.random() * 8);
    this.shotT = 1.5 + Math.random() * 1.5; this.burst = 0;
    this.target = { team: 'enemy', owner: this, pos: this.pos, y0: 0.3, y1: 1.9, r: 0.9, head: 1.75, alive: true, hit: (d, p, dir, o) => this.damage(d, p, dir, o) };
    g.world.targets.add(this.target);
    this.kind = 'bike';
  }
  damage(d, p, dir, o = {}) {
    if (!this.alive) return;
    this.hp -= d;
    this.flash = 0.1;
    this.g.fx.sparks(p ?? this.pos.clone().setY(this.pos.y + 1), 8, [1, 0.6, 0.3], 6);
    if (this.hp <= 0) this.die(dir, o);
  }
  die(dir, o) {
    const g = this.g;
    this.alive = false; this.target.alive = false;
    g.world.targets.delete(this.target);
    g.fx.explosion(this.pos.clone().setY(this.pos.y + 0.8), 1.1);
    g.audio.explosion(this.pos.distanceTo(g.camera.position), 1);
    this.spin = new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6);
    this.vel.y = 6;
    this.deadT = 0;
    // the rider is thrown clear and goes limp
    this.rider.actions.Death?.reset().setLoop(THREE.LoopOnce).play(); if (this.rider.actions.Death) { this.rider.actions.Death.clampWhenFinished = true; this.rider.actions.Idle.stop(); }
    this.riderVel = this.vel.clone().multiplyScalar(0.6).add(new THREE.Vector3(0, 7, 0));
    g.onKill?.(this, o);
  }
  update(dt) {
    const g = this.g, P = g.player;
    this.rider.mixer.update(dt);
    if (!this.alive) {
      if (this.deadT === undefined) return;
      this.deadT += dt;
      // tumbling wreck, then burning in the sand
      if (this.deadT < 4) {
        this.vel.y -= 20 * dt; this.vel.x *= 1 - dt * 0.6; this.vel.z *= 1 - dt * 0.6;
        this.pos.addScaledVector(this.vel, dt);
        const gh = this.ground(this.pos.x, this.pos.z);
        if (this.pos.y < gh) { this.pos.y = gh; this.vel.y = Math.abs(this.vel.y) * 0.3; this.spin.multiplyScalar(0.5); if (!this.burned) { this.burned = true; g.fireColumn?.(this.pos.clone(), 0.9, 14); } }
        this.obj.position.copy(this.pos);
        this.obj.rotation.x += this.spin.x * dt; this.obj.rotation.y += this.spin.y * dt; this.obj.rotation.z += this.spin.z * dt;
        this.riderVel.y -= 20 * dt;
        this.rider.obj.position.addScaledVector(this.riderVel, dt);
        const rh = this.ground(this.rider.obj.position.x, this.rider.obj.position.z);
        if (this.rider.obj.position.y < rh) { this.rider.obj.position.y = rh; this.riderVel.set(0, 0, 0); }
      }
      return;
    }
    // chase: hold a slot beside and a little ahead of Kael, then cut in to shoot
    const pf = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), pr = new THREE.Vector3(-pf.z, 0, pf.x);
    const slot = P.pos.clone().addScaledVector(pf, this.lead).addScaledVector(pr, this.side * 5.5);
    const T = g.terrain;
    if (T.open(slot.x, slot.z) > -3) slot.lerp(P.pos.clone().addScaledVector(pf, this.lead), 0.7);
    const to = slot.clone().sub(this.pos); to.y = 0;
    const dist = to.length();
    const wantYaw = dist > 1 ? Math.atan2(to.x, to.z) : P.yaw;
    let dy = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.yaw += THREE.MathUtils.clamp(dy, -1, 1) * 2.4 * dt;
    const pSpeed = g.ride ? g.ride.speed : 6;
    const want = THREE.MathUtils.clamp(pSpeed + (to.dot(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))) * 0.9), 4, 46);
    this.speed += (want - this.speed) * Math.min(1, dt * 1.5);
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.vel.lerp(fwd.multiplyScalar(this.speed), Math.min(1, dt * 3));
    this.pos.addScaledVector(this.vel, dt);
    this.scrape = 0;
    if (this.walls(dt) && this.scrape > 0.85) this.damage(18, this.pos.clone().setY(this.pos.y + 0.7));
    this.lean += ((-dy * 0.6) - this.lean) * Math.min(1, dt * 4);
    this.place(dt);
    this.dust(this.speed);
    for (const m of this.glows) m.emissiveIntensity = 2 + this.speed * 0.12;
    if (this.flash > 0) this.flash -= dt;
    // rider
    this.rider.obj.position.copy(new THREE.Vector3(0, 0.98, 0.25).applyMatrix4(this.obj.matrixWorld)).add(new THREE.Vector3(0, -0.98, 0));
    this.rider.obj.quaternion.copy(this.obj.quaternion);
    this.rider.obj.updateMatrixWorld(true);
    seat(this.rider, this.obj);
    // shoot in bursts when Kael is in front of the gun arc
    this.shotT -= dt;
    const toP = P.pos.clone().sub(this.pos);
    const dP = toP.length();
    if (this.shotT <= 0 && dP < 60 && !P.dead) {
      if (this.burst <= 0) this.burst = 3;
      this.burst--;
      this.shotT = this.burst > 0 ? 0.16 : 1.3 + Math.random() * 1.4;
      const from = this.pos.clone().setY(this.pos.y + 1.4);
      const lead = (g.ride ? g.ride.vel : P.vel).clone().multiplyScalar(dP / 60 * 0.8);
      const dir = P.pos.clone().setY(P.pos.y + 1.1).add(lead).sub(from).normalize();
      dir.x += (Math.random() - 0.5) * 0.05; dir.y += (Math.random() - 0.5) * 0.03; dir.z += (Math.random() - 0.5) * 0.05;
      g.combat.fire(from, dir.normalize(), { speed: 60, dmg: 5, team: 'enemy' });
      g.audio.blaster('enemy', dP * 0.1, 0);
    }
  }
  remove() {
    this.g.scene.remove(this.obj); this.g.scene.remove(this.rider.obj);
    this.g.world.targets.delete(this.target);
  }
}
