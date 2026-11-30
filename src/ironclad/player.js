// Kael Varr: third-person movement, jetpack, blaster, wrist rockets, camera.
import * as THREE from 'three';
import { character } from './assets.js';

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export function rotateBoneWorld(bone, qWorld) {
  bone.parent.getWorldQuaternion(_q2);
  const pinv = _q2.clone().invert();
  bone.quaternion.premultiply(pinv.multiply(qWorld).multiply(_q2));
  bone.updateMatrixWorld(true);
}

export function aimBoneAt(bone, dirWorld) {
  bone.updateMatrixWorld(true);
  bone.getWorldQuaternion(_q);
  const cur = new THREE.Vector3(0, 1, 0).applyQuaternion(_q);
  const d = new THREE.Quaternion().setFromUnitVectors(cur, dirWorld.clone().normalize());
  rotateBoneWorld(bone, d);
}

export class Player {
  constructor(game) {
    this.g = game;
    const c = character('hunter');
    Object.assign(this, c);
    this.g.scene.add(this.obj);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.camYaw = 0; this.camPitch = -0.08;
    this.hp = 100; this.armor = 100; this.fuel = 100; this.heat = 0; this.over = false;
    this.cd = { rockets: 0, pulse: 0, charge: 0, roll: 0, melee: 0, whip: 0, strafe: 0 };
    this.CD = { rockets: 9, pulse: 10, charge: 6, roll: 1.1, melee: 0.7, whip: 3.5, strafe: 40 };
    this.rollT = 0; this.rollDir = new THREE.Vector3();
    this.grounded = true; this.jetting = false;
    this.lastShot = -10; this.lastDmg = -10; this.lastGround = 0; this.t = 0;
    this.fireT = 0; this.stepT = 0;
    this.aimPoint = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.zoom = 0;
    this.dead = false;
    this.cur = null;
    this.play('Idle');
    this.bind = {};
    for (const k of ['forearmR', 'handR']) this.bind[k] = this.bones[k].quaternion.clone();
    this.target = { team: 'player', pos: this.pos, y0: 0.0, y1: 1.8, r: 0.38, head: 1.55, alive: true, hit: (d, p, dir) => this.damage(d, p, dir) };
    this.g.world.targets.add(this.target);
    // jet light
    this.jetLight = new THREE.PointLight(0xffa050, 0, 6, 2);
    this.g.scene.add(this.jetLight);
    this.knock = new THREE.Vector3();
  }
  play(name, fade = 0.2, ts = 1) {
    const a = this.actions[name];
    if (!a) return;
    a.timeScale = ts;
    if (this.cur === a) return;
    a.reset().fadeIn(fade).play();
    if (this.cur) this.cur.fadeOut(fade);
    this.cur = a;
  }
  spawn(p, yaw) {
    this.pos.copy(p);
    this.pos.y = this.g.world.ground(p.x, p.z);
    this.vel.set(0, 0, 0);
    this.yaw = this.camYaw = yaw;
    this.camPitch = -0.1;
    this.hp = 100; this.armor = 100; this.fuel = 100; this.heat = 0; this.over = false;
    this.dead = false; this.target.alive = true;
    this.obj.visible = true;
    this.play('Idle', 0);
    this.camPos.set(p.x - Math.sin(yaw) * 4, p.y + 2.5, p.z - Math.cos(yaw) * 4);
  }
  damage(d, p, dir) {
    if (this.dead || this.g.godMode) return;
    if (this.rollT > 0.05) { this.g.hud.feed?.('DODGED', 'dodge'); return; }
    if (this.shieldT > 0) { const q = p ? p.clone().sub(this.pos).setY(0).normalize() : new THREE.Vector3(1, 0, 0); this.g.fx.sparks(this.pos.clone().addScaledVector(q, 2.1).setY(this.pos.y + 1.2), 8, [0.5, 2.5, 2.3], 4); this.g.pip.bubbleHit = 0.25; return; }
    d *= this.g.difficulty ?? 1;
    this.lastDmg = this.t;
    const a = Math.min(this.armor, d);
    this.armor -= a; d -= a;
    this.hp -= d;
    this.g.audio.hit(a > 0 ? 'armor' : 'flesh', 0.6);
    this.g.hud.damageFrom(p, this);
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }
  nearMiss() {}
  die() {
    this.dead = true;
    this.target.alive = false;
    this.play('Death', 0.1);
    this.cur.setLoop(THREE.LoopOnce); this.cur.clampWhenFinished = true;
    this.g.onPlayerDeath();
  }
  update(dt, input) {
    this.t += dt;
    const W = this.g.world;
    const sens = 0.0022 * (this.g.settings.sens ?? 1) * (this.zoom > 0.5 ? 0.6 : 1);
    if (!this.dead && input.locked) {
      this.camYaw -= input.mdx * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch - input.mdy * sens, -1.2, 0.95);
    }
    const ctrl = !this.dead && !this.g.lockControls;
    for (const k of ['whip', 'strafe']) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.g.ride) {
      if (this.dead) { this.g.ride.dismount(); }
      else {
        this.cd.rockets = Math.max(0, this.cd.rockets - dt); this.cd.pulse = Math.max(0, this.cd.pulse - dt);
        this.g.ride.drive(dt, input, ctrl);
        if (ctrl && input.pressed('KeyF')) this.g.pip.tryPulse();
        if (ctrl && input.pressed('KeyQ') && this.cd.rockets <= 0) this.rockets?.();
        return;
      }
    }
    if (ctrl && input.pressed('KeyE')) { const b = this.g.nearBike?.(); if (b) { b.mount(); return; } if (this.cd.whip <= 0) this.whip(); }
    if (ctrl && input.pressed('KeyB') && this.cd.strafe <= 0) { this.cd.strafe = this.CD.strafe; this.g.strafeRun(); }
    // ---- movement
    const fwd = _v.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x).negate();
    const wish = new THREE.Vector3();
    if (ctrl) {
      if (input.key('KeyW')) wish.add(fwd);
      if (input.key('KeyS')) wish.sub(fwd);
      if (input.key('KeyD')) wish.add(right);
      if (input.key('KeyA')) wish.sub(right);
    }
    if (wish.lengthSq() > 0) wish.normalize();
    const aiming = ctrl && input.mouse(2);
    const firing = ctrl && input.mouse(0);
    const combatPose = aiming || firing || this.t - this.lastShot < 1.0;
    const sprint = ctrl && input.key('ShiftLeft') && !combatPose && wish.dot(fwd) > 0.3;
    const speed = aiming ? 3.4 : sprint ? 9.0 : 5.6;
    const acc = this.grounded ? 45 : 10;
    const hv = new THREE.Vector3(this.vel.x, 0, this.vel.z);
    const want = wish.clone().multiplyScalar(speed);
    hv.lerp(want, Math.min(1, acc * dt / Math.max(1, hv.distanceTo(want))));
    this.vel.x = hv.x; this.vel.z = hv.z;
    // ---- dodge roll: a fast tumble with a moment of invulnerability
    this.cd.roll = Math.max(0, this.cd.roll - dt);
    if (ctrl && this.grounded && this.cd.roll <= 0 && input.pressed('KeyC')) {
      this.rollDir.copy(wish.lengthSq() > 0 ? wish : fwd).normalize();
      this.rollT = 0.42; this.cd.roll = this.CD.roll;
      this.g.audio.whoosh(0.3, 500, 1600, 0.25);
      this.g.fx.puff(this.pos.clone().setY(this.pos.y + 0.1), 6, [0.72, 0.58, 0.42], 0.5, 0.3);
    }
    if (this.rollT > 0) {
      this.rollT = Math.max(0, this.rollT - dt);
      const k = 11.5 * (0.45 + 0.55 * (this.rollT / 0.42));
      this.vel.x = this.rollDir.x * k; this.vel.z = this.rollDir.z * k;
    }
    // knockback
    if (this.knock.lengthSq() > 0.01) { this.vel.add(this.knock); this.knock.set(0, 0, 0); }
    // ---- jump + jetpack
    const space = ctrl && input.key('Space');
    if (this.grounded && input.pressed('Space') && ctrl) { this.vel.y = 7.2; this.grounded = false; this.jumpT = this.t; }
    this.jetting = !this.grounded && space && this.fuel > 0 && this.t - (this.jumpT ?? -9) > 0.18;
    if (this.jetting) {
      this.vel.y = Math.min(this.vel.y + 34 * dt, 7.5);
      this.fuel = Math.max(0, this.fuel - 26 * dt);
    } else if (this.grounded && this.t - this.lastGround > 0.4) this.fuel = Math.min(100, this.fuel + 30 * dt);
    this.g.audio.setJet(this.jetting);
    this.vel.y -= 22 * dt;
    // ---- integrate
    const p = this.pos;
    W.move(p, this.vel.x * dt, this.vel.z * dt, 0.38, 1.8, this.grounded);
    p.y += this.vel.y * dt;
    const gh = W.ground(p.x, p.z, p.y);
    if (p.y <= gh + 0.02 && this.vel.y <= 0) {
      if (!this.grounded && this.vel.y < -6) {
        // landing: a ring of dust kicked out from the boots
        const k = Math.min(1, (-this.vel.y - 6) / 10);
        for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; this.g.fx.spawn(false, p.clone().setY(gh + 0.15), new THREE.Vector3(Math.cos(a) * (2.5 + k * 3), 0.4 + Math.random() * 0.6, Math.sin(a) * (2.5 + k * 3)), 0.9 + k * 0.6, 0.5 + k * 0.5, [0.62, 0.5, 0.38], { drag: 3 }); }
        this.g.audio.step(0.3);
      }
      p.y = gh; this.vel.y = 0;
      if (!this.grounded) this.lastGround = this.t;
      this.grounded = true;
    } else if (p.y > gh + 0.25 || this.vel.y > 0) this.grounded = false;
    else if (this.grounded) p.y = gh; // stick to slopes going down
    // ---- facing
    const hs = Math.hypot(this.vel.x, this.vel.z);
    let targetYaw = this.yaw;
    if (this.rollT > 0) targetYaw = Math.atan2(this.rollDir.x, this.rollDir.z);
    else if (combatPose) targetYaw = this.camYaw;
    else if (hs > 0.5) targetYaw = Math.atan2(this.vel.x, this.vel.z);
    let dy = targetYaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, dt * (this.rollT > 0 ? 30 : combatPose ? 16 : 10));
    this.obj.position.copy(p);
    this.obj.rotation.set(0, this.yaw, 0, 'YXZ');
    if (this.rollT > 0) {
      // tumble forward around the waist
      const a = (1 - this.rollT / 0.42) * Math.PI * 2;
      this.obj.rotation.x = a;
      const piv = 0.55;
      this.obj.position.y += piv - piv * Math.cos(a) - 0.25 * Math.sin(a * 0.5);
      this.obj.position.addScaledVector(this.rollDir, -piv * Math.sin(a) * 0.4);
    }
    // ---- animation
    if (!this.dead) {
      const local = new THREE.Vector3(this.vel.x, 0, this.vel.z).applyAxisAngle(UP, -this.yaw);
      if (!this.grounded) this.play('Jet', 0.25);
      else if (hs < 0.6) this.play('Idle', 0.25);
      else if (hs < 4.2) this.play('Walk', 0.2, (local.z < -0.3 ? -1 : 1) * hs / 2.4);
      else this.play('Run', 0.2, (local.z < -0.3 ? -1 : 1) * hs / 7.2);
      // footsteps
      if (this.grounded && hs > 1) {
        this.stepT -= dt * hs / (hs > 4.2 ? 2.6 : 1.4);
        if (this.stepT <= 0) {
          this.stepT = 1; this.g.audio.step(hs > 6 ? 0.12 : 0.07);
          // every footfall lifts a little sand
          const back = new THREE.Vector3(-this.vel.x, 0, -this.vel.z).multiplyScalar(0.08);
          this.g.fx.spawn(false, p.clone().setY(p.y + 0.06), back.add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.4)), 0.7 + hs * 0.06, 0.18 + hs * 0.035, [0.66, 0.54, 0.41], { drag: 2.5 });
        }
      }
    }
    this.mixer.update(dt);
    this.obj.updateMatrixWorld(true);
    // strafing: twist hips toward travel, chest back toward aim
    if (combatPose && this.grounded && hs > 1 && !this.dead) {
      const local = new THREE.Vector3(this.vel.x, 0, this.vel.z).applyAxisAngle(UP, -this.yaw);
      let a = Math.atan2(local.x, Math.abs(local.z) + 0.001) * (local.z < -0.3 ? -1 : 1);
      a = THREE.MathUtils.clamp(a, -1.0, 1.0);
      rotateBoneWorld(this.bones.hips, _q.setFromAxisAngle(UP, a));
      rotateBoneWorld(this.bones.spine, _q.setFromAxisAngle(UP, -a * 0.6));
      rotateBoneWorld(this.bones.chest, _q.setFromAxisAngle(UP, -a * 0.4));
    }
    // ---- camera
    this.zoom += ((aiming ? 1 : 0) - this.zoom) * Math.min(1, dt * 12);
    const cam = this.g.camera;
    const pivot = p.clone().add(new THREE.Vector3(0, 1.62, 0));
    const cf = new THREE.Vector3(Math.sin(this.camYaw) * Math.cos(this.camPitch), Math.sin(this.camPitch), Math.cos(this.camYaw) * Math.cos(this.camPitch));
    const cr = new THREE.Vector3(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));
    const back = THREE.MathUtils.lerp(sprint ? 3.9 : 3.4, 2.3, this.zoom);
    const side = THREE.MathUtils.lerp(0.75, 0.95, this.zoom);
    const shoulder = pivot.clone().addScaledVector(cr, side).add(new THREE.Vector3(0, 0.12, 0));
    let want2 = shoulder.clone().addScaledVector(cf, -back);
    const hit = W.segStatic(pivot, want2);
    if (hit) want2 = pivot.clone().lerp(want2, Math.max(0.1, hit.t - 0.08));
    const th = W.T.height(want2.x, want2.z) + 0.35;
    if (want2.y < th) want2.y = th;
    const C = this.g.cine;
    if (C) {
      // staged story shot: the director owns the camera
      if (C.cut) { this.camPos.copy(C.pos); C.cut = false; } else this.camPos.lerp(C.pos, Math.min(1, dt * 2.5));
      C.lk ??= C.look.clone(); C.lk.lerp(C.look, Math.min(1, dt * 3));
      cam.position.copy(this.camPos);
      if (C.drift) cam.position.addScaledVector(C.drift, Math.min(C.t = (C.t ?? 0) + dt, 8));
      cam.lookAt(C.lk);
    } else {
      this.camPos.lerp(want2, Math.min(1, dt * 22));
      cam.position.copy(this.camPos);
      cam.lookAt(this.camPos.clone().add(cf));
    }
    if (this.g.fx.shake > 0) cam.position.add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(this.g.fx.shake * 0.25));
    const fovT = C ? C.fov : THREE.MathUtils.lerp(sprint ? 76 : 70, 52, this.zoom);
    if (Math.abs(cam.fov - fovT) > 0.05) { cam.fov += (fovT - cam.fov) * Math.min(1, dt * 10); cam.updateProjectionMatrix(); }
    // ---- aim point
    const far = this.camPos.clone().addScaledVector(cf, 220);
    const st = W.segStatic(this.camPos, far);
    const tt = W.segTargets(this.camPos, far, (tg) => tg.team !== 'player', st ? st.t : 1);
    this.aimTarget = tt ? tt.target : null;
    this.aimPoint.copy(tt ? tt.point : st ? st.point : far);
    // ---- arm aim + firing
    if (combatPose && !this.dead) {
      this.bones.forearmR.quaternion.copy(this.bind.forearmR);
      this.bones.handR.quaternion.copy(this.bind.handR);
      const sh = this.bones.upperarmR.getWorldPosition(new THREE.Vector3());
      // gun sits ~0.5 below the shoulder line when the arm hangs; aim the arm chain at the target
      aimBoneAt(this.bones.upperarmR, this.aimPoint.clone().sub(sh));
      // keep the head looking down the barrel
      const hd = this.bones.head;
      hd.updateMatrixWorld(true);
    }
    this.cd.rockets = Math.max(0, this.cd.rockets - dt);
    this.cd.pulse = Math.max(0, this.cd.pulse - dt);
    if (this.t - this.lastShot > 0.25) this.heat = Math.max(0, this.heat - (this.over ? 45 : 38) * dt);
    if (this.over && this.heat < 25) this.over = false;
    this.fireT -= dt;
    if (firing && !this.over && this.fireT <= 0) this.shoot(hs);
    if (ctrl && input.pressed('KeyQ')) this.rockets();
    this.cd.charge = Math.max(0, this.cd.charge - dt);
    this.shieldT = Math.max(0, (this.shieldT ?? 0) - dt);
    this.cd.melee = Math.max(0, this.cd.melee - dt);
    if (ctrl && input.pressed('KeyV') && this.cd.melee <= 0) this.strike();
    if (ctrl && input.pressed('KeyG') && this.cd.charge <= 0) this.throwCharge();
    if (ctrl && input.pressed('KeyF')) this.g.pip.tryPulse();
    // armour regen
    if (this.t - this.lastDmg > 4 && !this.dead) this.armor = Math.min(100, this.armor + 28 * dt);
    // jet fx
    const chest = this.bones.chest;
    if (this.jetting) {
      const n = new THREE.Vector3(0, -0.05, -0.27).applyQuaternion(chest.getWorldQuaternion(_q)).add(chest.getWorldPosition(new THREE.Vector3()));
      n.y -= 0.25;
      for (let i = 0; i < 3; i++) this.g.fx.spawn(true, n, new THREE.Vector3((Math.random() - 0.5) * 1.2, -9 - Math.random() * 4, (Math.random() - 0.5) * 1.2), 0.18, 0.22, [4, 1.8, 0.5], { size1: 0.05, drag: 2 });
      this.g.fx.spawn(false, n, new THREE.Vector3((Math.random() - 0.5) * 2, -4, (Math.random() - 0.5) * 2), 1.0, 0.3, [0.6, 0.55, 0.5], { size1: 1.4, a: 0.35, drag: 2.5 });
      this.jetLight.position.copy(n);
      this.jetLight.intensity = 6 + Math.random() * 3;
      const gh2 = W.T.height(p.x, p.z);
      if (p.y - gh2 < 4 && Math.random() < 0.5) this.g.fx.puff(new THREE.Vector3(p.x, gh2 + 0.1, p.z), 1, [0.72, 0.58, 0.42], 0.6, 0.1);
    } else this.jetLight.intensity = 0;
  }
  muzzle(dir) {
    const h = this.bones.handR.getWorldPosition(new THREE.Vector3());
    return h.addScaledVector(dir, 0.32);
  }
  shoot(hs) {
    this.fireT = 0.19;
    this.lastShot = this.t;
    this.heat += 8.5;
    if (this.heat >= 100) { this.heat = 100; this.over = true; this.g.audio.whoosh(0.5, 3000, 600, 0.2); }
    // make sure the arm is already up before the first bolt leaves
    const sh = this.bones.upperarmR.getWorldPosition(new THREE.Vector3());
    const dirArm = this.aimPoint.clone().sub(sh).normalize();
    const from = this.muzzle(dirArm);
    const spread = (hs > 1 ? 0.012 : 0.004) * (this.zoom > 0.5 ? 0.4 : 1);
    const dir = this.aimPoint.clone().sub(from).normalize();
    dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread;
    this.g.combat.fire(from, dir.normalize(), { speed: 150, dmg: 26, team: 'player' });
    this.g.audio.blaster('player');
    this.g.fx.spawn(true, from, new THREE.Vector3(), 0.05, 0.35, [1, 5, 4]);
    this.g.hud.kick();
  }
  // close-range strike: a gauntlet blow that sends a soldier flying
  strike() {
    this.cd.melee = this.CD.melee;
    this.lastShot = this.t;
    const f = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    let best = null, bd = 2.9;
    for (const tg of this.g.world.targets) {
      if (!tg.alive || tg.team !== 'enemy') continue;
      const d = tg.pos.clone().sub(this.pos); d.y = 0;
      const L = d.length();
      if (L < bd && d.normalize().dot(f) > 0.25) { bd = L; best = tg; }
    }
    this.g.audio.whoosh(0.18, 900, 300, 0.25);
    this.knock.add(f.clone().multiplyScalar(best ? 4 : 6));
    if (!best) return;
    const at = best.pos.clone().setY(best.pos.y + 1.2);
    const dir = f.clone().setY(0.35).normalize();
    best.hit(75, at, dir, { splash: true, melee: true, team: 'player' });
    if (best.owner?.vel && best.owner.alive) { best.owner.vel.copy(dir).multiplyScalar(9); best.owner.air = true; best.owner.stunT = Math.max(best.owner.stunT ?? 0, 1.2); }
    this.g.fx.sparks(at, 14, [1, 0.8, 0.5], 6);
    this.g.fx.shake = Math.max(this.g.fx.shake, 0.45);
    this.g.audio.clank(0.6);
    this.g.hud.kick();
  }
  // whipcord: a wrist cable that yanks a soldier off his feet and drags him to Kael
  whip() {
    const g = this.g;
    const f = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    let best = this.aimTarget?.team === 'enemy' && this.aimTarget.owner?.vel && this.aimTarget.pos.distanceTo(this.pos) < 26 ? this.aimTarget : null;
    if (!best) {
      let bs = -1;
      for (const tg of g.world.targets) {
        if (!tg.alive || tg.team !== 'enemy' || !tg.owner?.vel || tg.owner.kind === 'bike') continue;
        const d = tg.pos.clone().sub(this.pos); const L = d.length();
        if (L > 24 || L < 1.5) continue;
        const sc = d.setY(0).normalize().dot(f) - L * 0.01;
        if (sc > 0.8 && sc > bs && g.world.los(this.pos.clone().setY(this.pos.y + 1.4), tg.pos.clone().setY(tg.pos.y + 1.2))) { bs = sc; best = tg; }
      }
    }
    if (!best) { g.audio.whoosh(0.15, 1400, 600, 0.15); return; }
    this.cd.whip = this.CD.whip;
    this.lastShot = this.t;
    const e = best.owner;
    const hand = (this.bones.handL ?? this.bones.handR).getWorldPosition(new THREE.Vector3());
    const tip = best.pos.clone().setY(best.pos.y + 1.2);
    // the cable: a taut line that snaps back
    const geo = new THREE.BufferGeometry().setFromPoints([hand, tip]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: 0.95, toneMapped: false }));
    g.scene.add(line);
    let t = 0;
    const tick = () => {
      t += 0.016;
      if (!g.scene || t > 0.45) { g.scene?.remove(line); geo.dispose(); return; }
      const h = (this.bones.handL ?? this.bones.handR).getWorldPosition(new THREE.Vector3());
      geo.setFromPoints([h, e.pos.clone().setY(e.pos.y + 1.2)]);
      line.material.opacity = 0.95 * (1 - t / 0.45);
      requestAnimationFrame(tick);
    };
    tick();
    const to = this.pos.clone().sub(e.pos).setY(0);
    const L = to.length();
    e.vel.copy(to.normalize().multiplyScalar(Math.min(16, L * 1.6))).setY(5.5);
    e.air = true;
    e.stunT = Math.max(e.stunT ?? 0, 1.6);
    e.hold = null;
    e.alert?.();
    best.hit(15, tip, to.clone().negate(), { team: 'player', whip: true });
    g.audio.whoosh(0.25, 2600, 300, 0.35); g.audio.clank(0.4);
    g.fx.sparks(tip, 8, [0.7, 0.95, 1], 4);
    g.hud.feed?.('YANKED', 'dodge');
  }
  throwCharge() {
    this.cd.charge = this.CD.charge;
    this.lastShot = this.t;
    const from = this.bones.handL.getWorldPosition(new THREE.Vector3());
    from.y += 0.25;
    const to = this.aimPoint.clone();
    const flat = to.clone().sub(from).setY(0);
    const d = Math.min(26, Math.max(4, flat.length()));
    flat.normalize();
    // lob: pick a flight time from the distance, solve the launch speed
    const T = 0.45 + d / 24;
    const dy = THREE.MathUtils.clamp(to.y - from.y, -6, 6);
    const v = flat.multiplyScalar(d / T); v.y = (dy + 0.5 * 18 * T * T) / T;
    this.g.combat.throwCharge(from, v.add(new THREE.Vector3(this.vel.x, 0, this.vel.z).multiplyScalar(0.5)));
    this.g.audio.whoosh(0.25, 700, 1800, 0.2);
  }
  rockets() {
    if (this.cd.rockets > 0) return;
    const cam = this.g.camera;
    const cf = new THREE.Vector3(); cam.getWorldDirection(cf);
    const cands = [];
    for (const tg of this.g.world.targets) {
      if (!tg.alive || tg.team === 'player' || tg.noLock) continue;
      const c = tg.pos.clone(); c.y += (tg.y0 + tg.y1) / 2;
      const d = c.distanceTo(cam.position);
      if (d > 55) continue;
      const dir = c.clone().sub(cam.position).normalize();
      if (dir.dot(cf) < 0.8) continue;
      if (!this.g.world.los(cam.position, c.clone().addScaledVector(dir, -1.2))) continue;
      cands.push({ tg, d });
    }
    cands.sort((a, b) => a.d - b.d);
    const n = 6;
    const lst = [];
    for (let i = 0; i < n; i++) lst.push(cands.length ? cands[i % cands.length].tg : null);
    this.cd.rockets = this.CD.rockets;
    this.lastShot = this.t;
    lst.forEach((tg, i) => setTimeout(() => {
      if (this.dead) return;
      const f = this.bones.forearmL.getWorldPosition(new THREE.Vector3());
      const dir = (tg ? tg.pos.clone().setY(tg.pos.y + 1).sub(f) : this.aimPoint.clone().sub(f)).normalize();
      dir.y += 0.35; dir.x += (Math.random() - 0.5) * 0.5; dir.z += (Math.random() - 0.5) * 0.5;
      this.g.combat.rocket(f, tg, dir.normalize());
      this.g.audio.rocket();
    }, i * 80));
  }
}
