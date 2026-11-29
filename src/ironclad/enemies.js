// Dominion Legion soldiers, Wardens (elites), probe drones, turrets and power generators.
import * as THREE from 'three';
import { character, prop } from './assets.js';
import { rotateBoneWorld } from './player.js';

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
let uid = 0;

export class Soldier {
  constructor(game, x, z, opts = {}) {
    this.g = game;
    this.id = uid++;
    this.kind = opts.warden ? 'warden' : 'grunt';
    Object.assign(this, character('legion'));
    const W = this.kind === 'warden';
    this.scale = W ? 1.12 : 1;
    this.obj.scale.setScalar(this.scale);
    if (W) this.obj.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.name === 'Tabard') o.material.color.setRGB(0.5, 0.33, 0.04);
      if (o.material.name === 'LegionArmor') { o.material.color.setRGB(0.2, 0.05, 0.04); o.material.metalness = 0.7; }
    });
    game.scene.add(this.obj);
    this.pos = new THREE.Vector3(x, game.world.ground(x, z), z);
    this.home = this.pos.clone();
    this.yaw = opts.yaw ?? Math.random() * 6.28;
    this.hp = this.maxHp = W ? 190 : 70;
    this.state = opts.alert ? 'combat' : 'idle';
    this.patrol = opts.patrol;
    this.pi = 0;
    this.t = Math.random() * 3;
    this.dest = null;
    this.burst = 0; this.shotT = 1 + Math.random() * 2; this.moveT = 0;
    this.stunT = 0; this.downT = 0;
    this.vel = new THREE.Vector3();
    this.alive = true;
    this.cur = null;
    this.play('Idle');
    this.target = { team: 'enemy', owner: this, pos: this.pos, y0: 0, y1: 1.8 * this.scale, r: 0.4 * this.scale, head: 1.5 * this.scale, alive: true, hit: (d, p, dir, o) => this.damage(d, p, dir, o) };
    game.world.targets.add(this.target);
    this.flashT = 0;
    this.mats = [];
    this.obj.traverse((o) => { if (o.isMesh) this.mats.push(o.material); });
    this.tag = opts.tag;
    this.aimErr = W ? 0.018 : 0.034;
    this.pulseRange = 20;
  }
  play(name, fade = 0.2, ts = 1, once = false) {
    const a = this.actions[name];
    if (!a) return;
    a.timeScale = ts;
    if (this.cur === a) return;
    a.reset().fadeIn(fade).play();
    if (once) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat);
    if (this.cur) this.cur.fadeOut(fade);
    this.cur = a;
  }
  alert() {
    if (this.state === 'idle' || this.state === 'patrol') {
      this.state = 'combat';
      this.shotT = 0.6 + Math.random() * 0.8;
      this.g.onAlert?.(this);
      for (const e of this.g.enemies) if (e !== this && e.alive && e.alert && e.pos.distanceTo(this.pos) < 26 && e.state === 'idle') setTimeout(() => e.alert(), 300 + Math.random() * 500);
    }
  }
  damage(d, p, dir, o = {}) {
    if (!this.alive) return;
    this.hp -= d;
    this.flashT = 0.08;
    this.g.hud.hit(this.hp <= 0, o.head);
    this.g.audio.hit('armor', 0.35);
    this.alert();
    if (this.hp <= 0) return this.die(dir, o);
    if (this.stunT <= 0 && Math.random() < 0.5) { this.hitT = 0.3; }
  }
  pulse(dir, d) {
    if (!this.alive) return;
    this.alert();
    this.vel.copy(dir).multiplyScalar(14 * (1 - d / 24) + 4);
    this.vel.y = 5;
    this.air = true;
    this.stunT = 3.2;
    this.damage(this.kind === 'warden' ? 40 : 30, this.pos, dir, {});
    if (this.alive) this.play('Death', 0.1, 1.4, true);
  }
  die(dir, o) {
    this.alive = false;
    this.target.alive = false;
    this.g.world.targets.delete(this.target);
    this.play('Death', 0.1, 1, true);
    if (dir) { this.vel.copy(dir).setY(0).multiplyScalar(o?.rocket || o?.splash ? 7 : 2.5); if (o?.rocket || o?.splash) { this.vel.y = 4; this.air = true; } }
    this.deadT = 0;
    this.g.onKill?.(this, o);
    if (Math.random() < (this.kind === 'warden' ? 0.8 : 0.28)) this.g.dropPickup?.(this.pos.clone());
  }
  update(dt) {
    this.t += dt;
    const g = this.g, W = g.world, P = g.player;
    // physics (knockback, falling)
    if (this.air || this.vel.lengthSq() > 0.01) {
      W.move(this.pos, this.vel.x * dt, this.vel.z * dt, 0.4, 1.8, !this.air);
      this.pos.y += this.vel.y * dt;
      this.vel.y -= 20 * dt;
      const gh = W.ground(this.pos.x, this.pos.z, this.pos.y + 0.5);
      if (this.pos.y <= gh) { this.pos.y = gh; this.vel.y = 0; this.air = false; this.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); }
    }
    if (!this.alive) {
      this.deadT += dt;
      this.mixer.update(dt);
      this.obj.position.copy(this.pos);
      if (this.deadT > 20) { this.obj.position.y -= (this.deadT - 20) * 0.3; if (this.deadT > 24) { g.scene.remove(this.obj); this.removed = true; } }
      return;
    }
    if (this.flashT > 0) { this.flashT -= dt; }
    for (const m of this.mats) {
      if (m.name === 'RedSlit') continue;
      m.userData.c0 ??= m.color.clone();
      if (this.flashT > 0) m.color.copy(m.userData.c0).multiplyScalar(2.2); else m.color.copy(m.userData.c0);
    }
    if (this.hold !== undefined && this.hold !== null) {
      this.yaw = this.hold;
      this.play(this.holdAnim ?? 'Idle', 0.3);
      this.mixer.update(dt);
      this.obj.position.copy(this.pos);
      this.obj.rotation.y = this.yaw;
      return;
    }
    const toP = P.pos.clone().sub(this.pos);
    const dist = toP.length();
    const eye = this.pos.clone().setY(this.pos.y + 1.6 * this.scale);
    const pc = P.pos.clone().setY(P.pos.y + 1.3);
    // perception
    this.losT = (this.losT ?? 0) - dt;
    if (this.losT <= 0) { this.losT = 0.25 + Math.random() * 0.15; this.canSee = !P.dead && dist < 70 && W.los(eye, pc); }
    if ((this.state === 'idle' || this.state === 'patrol') && this.canSee && (dist < 38 || (dist < 60 && toP.normalize().dot(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))) > 0.5))) this.alert();
    let move = new THREE.Vector3();
    let speed = 0;
    if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.stunT <= 0) this.getUpT = 0.9;
      this.mixer.update(dt);
      this.obj.position.copy(this.pos);
      this.obj.rotation.y = this.yaw;
      return;
    }
    if (this.getUpT > 0) {
      this.getUpT -= dt;
      this.play('Death', 0.05, -1.3, true);
      if (this.getUpT <= 0) this.play('Idle', 0.3);
      this.mixer.update(dt);
      this.obj.position.copy(this.pos);
      return;
    }
    let faceYaw = this.yaw;
    if (this.state === 'idle') {
      if (this.patrol) {
        const wp = this.patrol[this.pi];
        const d = new THREE.Vector3(wp[0] - this.pos.x, 0, wp[1] - this.pos.z);
        if (d.length() < 1.2) this.pi = (this.pi + 1) % this.patrol.length;
        else { move = d.normalize(); speed = 1.6; faceYaw = Math.atan2(move.x, move.z); }
      } else faceYaw = this.yaw + Math.sin(this.t * 0.3) * 0.004;
    } else if (this.state === 'combat') {
      faceYaw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
      this.moveT -= dt;
      if (this.moveT <= 0 || (this.dest && this.dest.distanceTo(this.pos) < 0.8)) {
        this.moveT = 1.6 + Math.random() * 2.4;
        const want = this.kind === 'warden' ? 12 : 17;
        const side = new THREE.Vector3(-toP.z, 0, toP.x).normalize().multiplyScalar((Math.random() - 0.5) * 14);
        const radial = toP.clone().setY(0).normalize().multiplyScalar(dist - want + (Math.random() - 0.5) * 6);
        this.dest = Math.random() < 0.25 ? null : this.pos.clone().add(side).add(radial);
      }
      if (this.dest) {
        const d = this.dest.clone().sub(this.pos).setY(0);
        if (d.length() > 0.8) { move = d.normalize(); speed = this.burst > 0 ? 2.0 : 3.8; }
      }
      // shooting
      this.shotT -= dt;
      if (this.canSee && !P.dead && dist < 65) {
        if (this.burst > 0 && this.shotT <= 0) {
          this.burst--;
          this.shotT = this.burst > 0 ? 0.17 : 1.4 + Math.random() * 1.6 - (this.kind === 'warden' ? 0.6 : 0);
          this.shoot(pc, dist);
        } else if (this.burst <= 0 && this.shotT <= 0) {
          this.burst = this.kind === 'warden' ? 5 : 3;
          this.shotT = 0.25;
        }
      }
    }
    // keep a little personal space from other soldiers
    for (const o of g.enemies) {
      if (o === this || !o.alive || !(o instanceof Soldier)) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
      if (d2 < 2.2 && d2 > 1e-4) { const d = Math.sqrt(d2); move.x += dx / d * (1.5 - d); move.z += dz / d * (1.5 - d); speed = Math.max(speed, 1.5); }
      else if (d2 <= 1e-4) { move.x += Math.random() - 0.5; move.z += Math.random() - 0.5; speed = Math.max(speed, 1.5); }
    }
    if (move.lengthSq() > 1) move.normalize();
    // locomotion
    const v = move.multiplyScalar(speed);
    if (speed > 0) W.move(this.pos, v.x * dt, v.z * dt, 0.4, 1.8, true);
    const gh = W.ground(this.pos.x, this.pos.z, this.pos.y + 0.6);
    if (!this.air) this.pos.y += (gh - this.pos.y) * Math.min(1, dt * 14);
    let dy = Math.atan2(Math.sin(faceYaw - this.yaw), Math.cos(faceYaw - this.yaw));
    this.yaw += dy * Math.min(1, dt * 7);
    this.obj.position.copy(this.pos);
    this.obj.rotation.y = this.yaw;
    if (this.hitT > 0) { this.hitT -= dt; }
    if (speed > 2.5) this.play('Run', 0.25, speed / 5.5);
    else if (speed > 0.3) this.play('Walk', 0.25, speed / 1.6);
    else this.play('Idle', 0.3);
    this.mixer.update(dt);
    // aim the upper body (rifle is on the chest): pitch + strafe twist
    if (this.state === 'combat') {
      this.obj.updateMatrixWorld(true);
      const local = v.clone().applyAxisAngle(UP, -this.yaw);
      if (speed > 0.3) {
        const a = THREE.MathUtils.clamp(Math.atan2(local.x, Math.abs(local.z) + 0.01) * (local.z < -0.2 ? -1 : 1), -1, 1);
        rotateBoneWorld(this.bones.hips, _q.setFromAxisAngle(UP, a));
        rotateBoneWorld(this.bones.spine, _q.setFromAxisAngle(UP, -a));
      }
      const pitch = Math.atan2(pc.y - eye.y, Math.hypot(pc.x - eye.x, pc.z - eye.z));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      rotateBoneWorld(this.bones.spine, _q.setFromAxisAngle(right, -pitch * 0.8));
      if (this.hitT > 0) rotateBoneWorld(this.bones.chest, _q.setFromAxisAngle(right, -0.25 * Math.sin(this.hitT / 0.3 * Math.PI)));
    }
  }
  shoot(pc, dist) {
    const g = this.g;
    const chest = this.bones.chest;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const from = chest.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 0.85 * this.scale).addScaledVector(right, 0.1).add(new THREE.Vector3(0, -0.12, 0));
    const P = g.player;
    // lead the target a little, then miss by a human amount
    const lead = P.vel.clone().multiplyScalar(dist / 42 * 0.5);
    const aim = pc.clone().add(lead);
    const dir = aim.sub(from).normalize();
    const err = this.aimErr * (P.vel.length() > 6 ? 1.6 : 1) * (P.grounded ? 1 : 1.5);
    dir.x += (Math.random() - 0.5) * err * 2; dir.y += (Math.random() - 0.5) * err; dir.z += (Math.random() - 0.5) * err * 2;
    g.combat.fire(from, dir.normalize(), { speed: 46, dmg: this.kind === 'warden' ? 9 : 7, team: 'enemy' });
    const cam = g.camera.position;
    g.audio.blaster('enemy', from.distanceTo(cam), panOf(g, from));
  }
}

export function panOf(g, p) {
  const r = new THREE.Vector3(); g.camera.getWorldDirection(r);
  const right = new THREE.Vector3(-r.z, 0, r.x).normalize();
  return p.clone().sub(g.camera.position).normalize().dot(right);
}

// ---------------------------------------------------------------- probe drone
export class Probe {
  constructor(game, x, z, opts = {}) {
    this.g = game;
    this.obj = prop('Probe');
    this.obj.scale.setScalar(1.1);
    game.scene.add(this.obj);
    this.pos = new THREE.Vector3(x, game.world.T.height(x, z) + 6, z);
    this.hp = 45; this.alive = true; this.state = opts.alert ? 'combat' : 'idle';
    this.t = Math.random() * 10; this.shotT = 2;
    this.vel = new THREE.Vector3();
    this.target = { team: 'enemy', owner: this, pos: this.pos, y0: -0.6, y1: 0.6, r: 0.6, alive: true, hit: (d, p, dir) => this.damage(d, dir) };
    game.world.targets.add(this.target);
    this.light = new THREE.PointLight(0xff3010, 2, 5, 2);
    this.obj.add(this.light);
    this.pulseRange = 22;
  }
  alert() { this.state = 'combat'; }
  pulse(dir) { this.vel.copy(dir).multiplyScalar(18); this.damage(60, dir); }
  damage(d, dir) {
    if (!this.alive) return;
    this.hp -= d;
    this.g.hud.hit(this.hp <= 0);
    this.alert();
    this.g.fx.sparks(this.pos, 8);
    if (this.hp <= 0) {
      this.alive = false; this.target.alive = false; this.g.world.targets.delete(this.target);
      this.fall = 0;
      this.g.onKill?.(this);
    }
  }
  update(dt) {
    const g = this.g, P = g.player;
    this.t += dt;
    if (!this.alive) {
      this.fall += dt;
      this.pos.y -= dt * (3 + this.fall * 12);
      this.obj.rotation.x += dt * 4;
      if (Math.random() < 0.5) g.fx.spawn(false, this.pos, new THREE.Vector3(0, 1, 0), 1.2, 0.4, [0.1, 0.1, 0.1], { size1: 1.5, a: 0.7 });
      if (this.pos.y < g.world.T.height(this.pos.x, this.pos.z) + 0.3) {
        g.fx.explosion(this.pos, 0.6); g.audio.explosion(this.pos.distanceTo(g.camera.position), 0.6);
        g.scene.remove(this.obj); this.removed = true;
      }
      this.obj.position.copy(this.pos);
      return;
    }
    const toP = P.pos.clone().sub(this.pos);
    const dist = toP.length();
    if (this.state === 'idle' && dist < 45) this.state = 'combat';
    let want;
    if (this.state === 'combat') {
      const a = this.t * 0.35 + this.target.pos.x * 0.01;
      want = P.pos.clone().add(new THREE.Vector3(Math.cos(a) * 14, 6 + Math.sin(this.t * 0.8) * 1.5, Math.sin(a) * 14));
    } else want = this.pos.clone().add(new THREE.Vector3(Math.sin(this.t * 0.4) * 0.3, Math.sin(this.t) * 0.05, Math.cos(this.t * 0.4) * 0.3));
    const gh = g.world.T.height(want.x, want.z) + 3;
    if (want.y < gh) want.y = gh;
    this.vel.lerp(want.sub(this.pos).clampLength(0, 7), dt * 1.5);
    this.pos.addScaledVector(this.vel, dt);
    this.obj.position.copy(this.pos);
    this.obj.lookAt(P.pos.x, this.pos.y, P.pos.z);
    this.obj.rotateY(Math.PI);
    this.obj.rotation.z = Math.sin(this.t * 1.3) * 0.1;
    if (this.state === 'combat' && !P.dead) {
      this.shotT -= dt;
      if (this.shotT <= 0 && dist < 50 && g.world.los(this.pos, P.pos.clone().setY(P.pos.y + 1.2))) {
        this.shotT = 1.4 + Math.random();
        const dir = P.pos.clone().setY(P.pos.y + 1.2).sub(this.pos).normalize();
        dir.x += (Math.random() - 0.5) * 0.05; dir.z += (Math.random() - 0.5) * 0.05;
        g.combat.fire(this.pos.clone().addScaledVector(dir, 0.7), dir, { speed: 40, dmg: 6, team: 'enemy' });
        g.audio.blaster('enemy', dist, panOf(g, this.pos));
      }
    }
  }
}

// ---------------------------------------------------------------- turret
export class Turret {
  constructor(game, x, z, opts = {}) {
    this.g = game;
    this.base = prop('TurretBase');
    this.head = prop('TurretHead');
    const y = opts.y ?? game.world.ground(x, z);
    this.base.position.set(x, y, z);
    this.head.position.set(x, y + 1.45, z);
    game.scene.add(this.base, this.head);
    this.pos = new THREE.Vector3(x, y, z);
    this.hp = 170; this.alive = true; this.shotT = 2; this.burst = 0; this.yaw = opts.yaw ?? 0;
    this.target = { team: 'enemy', owner: this, pos: this.pos, y0: 0.9, y1: 2.5, r: 1.0, alive: true, hit: (d) => this.damage(d) };
    game.world.targets.add(this.target);
    game.world.addCyl(x, z, 1.0, y, y + 1.4);
    this.state = 'idle';
    this.tag = opts.tag;
  }
  alert() { this.state = 'combat'; }
  pulse() { this.stun = 4; this.damage(20); }
  damage(d) {
    if (!this.alive) return;
    this.hp -= d;
    this.g.hud.hit(this.hp <= 0);
    this.g.audio.hit('armor', 0.3);
    this.g.fx.sparks(this.head.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 4);
    if (this.hp <= 0) {
      this.alive = false; this.target.alive = false; this.g.world.targets.delete(this.target);
      const p = this.head.position.clone().add(new THREE.Vector3(0, 0.5, 0));
      this.g.fx.explosion(p, 1.0); this.g.audio.explosion(p.distanceTo(this.g.camera.position), 1);
      this.head.rotation.x = 0.6; this.head.position.y -= 0.6;
      this.head.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color?.multiplyScalar(0.25); if (o.material.emissive) o.material.emissiveIntensity = 0; } });
      this.smoke = 30;
      this.g.onKill?.(this);
    }
  }
  update(dt) {
    const g = this.g, P = g.player;
    if (!this.alive) {
      if (this.smoke > 0) { this.smoke -= dt; if (Math.random() < 0.3) g.fx.spawn(false, this.head.position.clone().add(new THREE.Vector3(0, 0.6, 0)), new THREE.Vector3(0, 1.5, 0), 3, 0.5, [0.08, 0.08, 0.08], { size1: 3, a: 0.6 }); }
      return;
    }
    if (this.stun > 0) { this.stun -= dt; this.head.rotation.z = Math.sin(this.stun * 20) * 0.05; if (Math.random() < 0.2) g.fx.sparks(this.head.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 2, [0.4, 1, 0.9]); return; }
    const muzzle = this.head.position.clone().add(new THREE.Vector3(0, 0.45, 0));
    const pc = P.pos.clone().setY(P.pos.y + 1.2);
    const dist = pc.distanceTo(muzzle);
    this.losT = (this.losT ?? 0) - dt;
    if (this.losT <= 0) { this.losT = 0.3; this.canSee = !P.dead && dist < 60 && g.world.los(muzzle.clone().add(pc.clone().sub(muzzle).normalize().multiplyScalar(1.6)), pc); }
    if (this.canSee) this.state = 'combat';
    if (this.state !== 'combat') { this.head.rotation.y = this.yaw + Math.sin(performance.now() * 0.0004) * 0.8; return; }
    const want = Math.atan2(pc.x - muzzle.x, pc.z - muzzle.z) + Math.PI;
    let dy = Math.atan2(Math.sin(want - this.head.rotation.y), Math.cos(want - this.head.rotation.y));
    this.head.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), dt * 1.8);
    this.shotT -= dt;
    if (this.canSee && Math.abs(dy) < 0.15 && this.shotT <= 0) {
      if (this.burst <= 0) { this.burst = 4; }
      this.burst--;
      this.shotT = this.burst > 0 ? 0.14 : 2.0;
      const yaw = this.head.rotation.y + Math.PI;
      const side = (this.burst % 2 ? 0.3 : -0.3);
      const from = muzzle.clone().add(new THREE.Vector3(Math.sin(yaw) * 1.9 + Math.cos(yaw) * side, 0, Math.cos(yaw) * 1.9 - Math.sin(yaw) * side));
      const dir = pc.clone().sub(from).normalize();
      dir.x += (Math.random() - 0.5) * 0.04; dir.y += (Math.random() - 0.5) * 0.02; dir.z += (Math.random() - 0.5) * 0.04;
      g.combat.fire(from, dir.normalize(), { speed: 52, dmg: 8, team: 'enemy', kind: 'heavy' });
      g.audio.blaster('heavy', dist, panOf(g, from));
    }
  }
}

// ---------------------------------------------------------------- generator (objective)
export class Generator {
  constructor(game, x, z, opts = {}) {
    this.g = game;
    this.obj = prop('Generator');
    this.obj.scale.setScalar(1.3);
    const y = game.world.ground(x, z);
    this.obj.position.set(x, y, z);
    game.scene.add(this.obj);
    this.pos = new THREE.Vector3(x, y, z);
    this.hp = this.maxHp = 320; this.alive = true;
    this.core = [];
    this.obj.traverse((o) => { if (o.isMesh && o.material.name === 'EngineGlow') { o.material = o.material.clone(); this.core.push(o.material); } });
    this.light = new THREE.PointLight(0xffa060, 18, 16, 2);
    this.light.position.set(x, y + 2.6, z);
    game.scene.add(this.light);
    this.target = { team: 'enemy', owner: this, pos: this.pos, y0: 0.5, y1: 4.6, r: 1.1, alive: true, noLock: false, hit: (d) => this.damage(d) };
    game.world.targets.add(this.target);
    game.world.addCyl(x, z, 1.6, y, y + 0.8);
    this.t = Math.random() * 5;
  }
  damage(d) {
    if (!this.alive) return;
    this.hp -= d;
    this.g.hud.hit(this.hp <= 0);
    this.g.fx.sparks(this.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 5, [1, 0.7, 0.3]);
    if (this.hp <= 0) {
      this.alive = false; this.target.alive = false; this.g.world.targets.delete(this.target);
      const p = this.pos.clone().add(new THREE.Vector3(0, 2.5, 0));
      this.g.fx.explosion(p, 1.6);
      setTimeout(() => this.g.fx.explosion(p.clone().add(new THREE.Vector3(1, 1, 0)), 0.8), 250);
      this.g.audio.explosion(p.distanceTo(this.g.camera.position), 1.4);
      for (const m of this.core) { m.emissiveIntensity = 0; m.color.setRGB(0.05, 0.05, 0.05); }
      this.light.intensity = 0;
      this.smoke = 60;
      this.g.fireColumn?.(this.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 2.4, 90);
      this.g.onKill?.(this);
    }
  }
  update(dt) {
    this.t += dt;
    if (this.alive) {
      const k = 1 - Math.max(0, this.hp / this.maxHp);
      const fl = 1 + Math.sin(this.t * 9) * 0.1 + (Math.random() < k * 0.3 ? -0.6 : 0);
      for (const m of this.core) m.emissiveIntensity = fl;
      this.light.intensity = 18 * fl;
      if (Math.random() < k * 0.2) this.g.fx.sparks(this.pos.clone().add(new THREE.Vector3(0, 1 + Math.random() * 3, 0)), 3);
    } else if (this.smoke > 0) {
      this.smoke -= dt;
      if (Math.random() < 0.4) this.g.fx.spawn(false, this.pos.clone().add(new THREE.Vector3(0, 4, 0)), new THREE.Vector3((Math.random() - 0.5), 2, (Math.random() - 0.5)), 4, 0.8, [0.06, 0.06, 0.06], { size1: 5, a: 0.7 });
    }
  }
}
