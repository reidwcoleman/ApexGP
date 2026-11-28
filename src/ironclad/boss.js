// The Ravager: Overseer Kreel's two-legged assault walker. Procedural IK gait, shields that only
// Pip's pulse can break, cannon bursts, missile salvos, stomps and reinforcements.
import * as THREE from 'three';
import { A } from './assets.js';
import { panOf } from './enemies.js';

const L1 = 3.1, L2 = 2.9;

export class Walker {
  constructor(game, x, z, yaw = 0) {
    this.g = game;
    this.obj = A.models.walker.scene.clone(true);
    this.obj.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; } });
    game.scene.add(this.obj);
    this.n = {};
    this.obj.traverse((o) => { this.n[o.name] = o; });
    this.pelvis = this.n.WalkerPelvis; this.head = this.n.WalkerHead;
    this.pos = new THREE.Vector3(x, game.world.ground(x, z), z);
    this.yaw = yaw;
    this.hp = this.maxHp = 2000;
    this.shield = true; this.stunT = 0;
    this.alive = true; this.active = false;
    this.t = 0;
    this.legs = ['L', 'R'].map((s, i) => ({
      s, hip: this.n['WalkerHip' + s], knee: this.n['WalkerKnee' + s], ank: this.n['WalkerAnkle' + s],
      side: i === 0 ? 1 : -1, foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), step: -1,
    }));
    for (const L of this.legs) { L.foot.copy(this.footHome(L)); L.foot.y = game.world.T.height(L.foot.x, L.foot.z); }
    this.bodyH = 5.3;
    this.target = { team: 'enemy', owner: this, pos: new THREE.Vector3(), y0: 0, y1: 3.2, r: 2.0, alive: true, hit: (d, p, dir, o) => this.damage(d, p, o) };
    game.world.targets.add(this.target);
    this.fireT = 3; this.burst = 0; this.salvoT = 12; this.stompT = 0; this.phase = 1;
    this.missiles = [];
    this.slit = [];
    this.obj.traverse((o) => { if (o.isMesh && o.material.name === 'RedGlow') this.slit.push(o.material); });
    this.eye = new THREE.PointLight(0xff2010, 30, 22, 2);
    this.head.add(this.eye); this.eye.position.set(0, 1.1, 2.2);
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(2.9, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.4, 2.4), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.head.add(this.shieldMesh); this.shieldMesh.position.set(0, 1.0, 0);
    this.pulseRange = 34;
    this.update(0.001);
  }
  footHome(L, ahead = 0) {
    const f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    return this.pos.clone().addScaledVector(r, L.side * 1.15).addScaledVector(f, ahead);
  }
  pulse(dir, d) {
    if (!this.alive) return;
    this.stunT = 6.5;
    this.shield = false;
    this.g.audio.clank(0.9);
    this.g.onBossStun?.();
  }
  damage(d, p, o = {}) {
    if (!this.alive || !this.active) return;
    let k = 1;
    if (this.shield) {
      k = o.rocket ? 0.22 : 0.06;
      if (p) { this.g.fx.sparks(p, 4, [0.4, 0.8, 1], 4); }
      this.shieldFlash = 0.15;
    } else if (o.rocket) k = 1.4;
    this.hp -= d * k;
    this.g.hud.hit(false, false, this.shield);
    if (this.hp < this.maxHp * 0.66 && this.phase === 1) { this.phase = 2; this.g.onBossPhase?.(2); }
    if (this.hp < this.maxHp * 0.33 && this.phase === 2) { this.phase = 3; this.g.onBossPhase?.(3); }
    if (this.hp <= 0) this.die();
  }
  die() {
    this.alive = false; this.target.alive = false; this.g.world.targets.delete(this.target);
    this.dieT = 0;
    this.g.onBossDead?.();
  }
  update(dt) {
    this.t += dt;
    const g = this.g, P = g.player, T = g.world.T;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (this.shieldFlash > 0) this.shieldFlash -= dt;
    this.shieldMesh.visible = this.shield;
    this.shieldMesh.material.opacity = 0.08 + (this.shieldFlash > 0 ? 0.25 : 0) + Math.sin(this.t * 6) * 0.02;
    let moveDir = null, speed = 0;
    if (!this.alive) {
      this.dieT += dt;
      this.bodyH = Math.max(1.6, 5.3 - this.dieT * 2.2);
      this.head.rotation.x = Math.min(0.5, this.dieT * 0.3);
      if (Math.random() < 0.3 && this.dieT < 5) {
        const p = this.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3));
        g.fx.explosion(p, 0.5 + Math.random() * 0.6);
        if (Math.random() < 0.4) g.audio.explosion(p.distanceTo(g.camera.position), 0.7);
      }
      for (const m of this.slit) m.emissiveIntensity = Math.max(0, 1 - this.dieT * 0.4) * (Math.random() < 0.3 ? 0.2 : 1);
      this.eye.intensity = 0;
    } else if (this.stunT > 0) {
      this.stunT -= dt;
      if (this.stunT <= 0) { this.shield = true; g.onBossRecover?.(); }
      for (const m of this.slit) m.emissiveIntensity = Math.random() < 0.5 ? 0.1 : 0.7;
      this.eye.intensity = Math.random() * 20;
      if (Math.random() < 0.3) g.fx.sparks(this.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1 + Math.random(), 0)), 4, [0.4, 1, 0.9], 5);
      this.bodyH += (4.7 - this.bodyH) * dt * 2;
      this.head.rotation.x += (0.28 - this.head.rotation.x) * dt * 3;
    } else if (this.active) {
      for (const m of this.slit) m.emissiveIntensity = 1;
      this.eye.intensity = 30;
      this.bodyH += (5.3 - this.bodyH) * dt * 2;
      this.head.rotation.x += (0 - this.head.rotation.x) * dt * 3;
      const toP = P.pos.clone().sub(this.pos).setY(0);
      const dist = toP.length();
      const want = Math.atan2(toP.x, toP.z);
      let dy = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += Math.sign(dy) * Math.min(Math.abs(dy), dt * 0.6);
      const keep = this.phase === 3 ? 16 : 22;
      if (dist > keep + 4) { moveDir = fwd.clone(); speed = 2.6; }
      else if (dist < keep - 8 && dist > 9) { moveDir = fwd.clone().negate(); speed = 1.6; }
      // head tracks the player
      const hd = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.head.rotation.y += (THREE.MathUtils.clamp(hd, -0.9, 0.9) - this.head.rotation.y) * dt * 2;
      // cannons
      this.fireT -= dt;
      if (this.fireT <= 0 && !P.dead) {
        if (this.burst <= 0) this.burst = this.phase === 3 ? 8 : 6;
        this.burst--;
        this.fireT = this.burst > 0 ? (this.phase === 3 ? 0.13 : 0.18) : 2.6;
        this.cannon(this.burst % 2 ? 1 : -1);
      }
      // missile salvo
      this.salvoT -= dt;
      if (this.phase >= 2 && this.salvoT <= 0) { this.salvoT = this.phase === 3 ? 9 : 13; this.salvo(); }
      // stomp
      this.stompT -= dt;
      if (dist < 9 && this.stompT <= 0) { this.stompT = 3.5; this.stomp(); }
    }
    // walk
    if (moveDir) this.pos.addScaledVector(moveDir, speed * dt);
    // keep inside the arena
    const b = T.def.arena;
    if (b) { const d = Math.hypot(this.pos.x - b.x, this.pos.z - b.z); if (d > b.r) { this.pos.x = b.x + (this.pos.x - b.x) / d * b.r; this.pos.z = b.z + (this.pos.z - b.z) / d * b.r; } }
    this.pos.y = T.height(this.pos.x, this.pos.z);
    // feet: step when a foot falls too far behind its home
    const stepping = this.legs.some((L) => L.step >= 0);
    for (const L of this.legs) {
      const home = this.footHome(L, moveDir ? (speed > 2 ? 1.6 : -1.2) * Math.sign(moveDir.dot(fwd)) : 0);
      home.y = T.height(home.x, home.z);
      if (L.step >= 0) {
        L.step += dt / 0.75;
        const k = Math.min(1, L.step);
        const e = k * k * (3 - 2 * k);
        L.foot.lerpVectors(L.from, L.to, e);
        L.foot.y += Math.sin(k * Math.PI) * 1.3;
        if (k >= 1) {
          L.step = -1;
          if (this.alive) {
            const dcam = L.foot.distanceTo(g.camera.position);
            g.audio.clank(Math.min(0.9, 20 / (dcam + 5)));
            g.fx.shake = Math.max(g.fx.shake, Math.min(0.5, 6 / (dcam + 4)));
            g.fx.puff(L.foot.clone().setY(L.foot.y + 0.2), 6, [0.62, 0.5, 0.38], 0.9, 0.3);
          }
        }
      } else if (!stepping && this.alive && L.foot.distanceTo(home) > (this.stunT > 0 ? 99 : 1.4)) {
        L.step = 0; L.from.copy(L.foot); L.to.copy(home);
        break;
      }
    }
    // body: centred between the feet, bobbing with steps
    const bob = this.legs.some((L) => L.step >= 0) ? -0.15 : 0;
    this.obj.position.copy(this.pos);
    this.obj.rotation.y = this.yaw;
    this.pelvis.position.y = this.bodyH + bob + Math.sin(this.t * 1.2) * 0.04;
    this.pelvis.rotation.z = (this.legs[0].foot.y - this.legs[1].foot.y) * 0.05;
    this.obj.updateMatrixWorld(true);
    for (const L of this.legs) this.ik(L);
    // target capsule follows the cab
    const hw = this.head.getWorldPosition(new THREE.Vector3());
    this.target.pos.set(hw.x, hw.y - 0.4, hw.z);
    // keep the player out of the legs
    for (const L of this.legs) {
      const d = new THREE.Vector3(P.pos.x - L.foot.x, 0, P.pos.z - L.foot.z);
      if (d.length() < 1.6 && P.pos.y < L.foot.y + 3) { d.normalize(); P.pos.x = L.foot.x + d.x * 1.6; P.pos.z = L.foot.z + d.z * 1.6; }
    }
    this.updateMissiles(dt);
  }
  ik(L) {
    const hipW = L.hip.getWorldPosition(new THREE.Vector3());
    const inv = new THREE.Matrix4().copy(this.obj.matrixWorld).invert();
    const h = hipW.clone().applyMatrix4(inv);
    const ankleTarget = L.foot.clone().add(new THREE.Vector3(0, 0.32, 0)).applyMatrix4(inv);
    const f = ankleTarget.z - h.z, d = h.y - ankleTarget.y;
    let D = Math.hypot(f, d);
    D = Math.min(D, L1 + L2 - 0.02);
    const a = Math.atan2(f, d);
    const beta = Math.acos(THREE.MathUtils.clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const p1 = a - beta; // knee behind the line: reverse-jointed
    const kx = L1 * Math.sin(p1), ky = L1 * Math.cos(p1);
    const p2 = Math.atan2(f - kx, d - ky);
    L.hip.rotation.x = -p1;
    L.knee.rotation.x = -(p2 - p1);
    L.ank.rotation.x = p2;
  }
  cannon(side) {
    const g = this.g, P = this.g.player;
    const yaw = this.yaw + this.head.rotation.y;
    const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const from = this.head.getWorldPosition(new THREE.Vector3()).addScaledVector(r, side * 1.7).addScaledVector(f, 2.9).add(new THREE.Vector3(0, 0.75, 0));
    const pc = P.pos.clone().setY(P.pos.y + 1.0).add(P.vel.clone().multiplyScalar(0.35));
    const dir = pc.sub(from).normalize();
    dir.x += (Math.random() - 0.5) * 0.05; dir.y += (Math.random() - 0.5) * 0.02; dir.z += (Math.random() - 0.5) * 0.05;
    g.combat.fire(from, dir.normalize(), { speed: 55, dmg: 13, team: 'enemy', kind: 'heavy', splash: 1.5 });
    g.audio.blaster('heavy', from.distanceTo(g.camera.position), panOf(g, from));
    g.fx.flash(from, 0xff5020, 50, 0.08, 10);
  }
  salvo() {
    const g = this.g, P = g.player;
    g.audio.whoosh(1.2, 300, 2000, 0.4);
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        if (!this.alive) return;
        const from = this.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 2.2, 0));
        const tgt = P.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 9, 0, (Math.random() - 0.5) * 9));
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1, 0.3), toneMapped: false }));
        m.position.copy(from);
        g.scene.add(m);
        const v = new THREE.Vector3((Math.random() - 0.5) * 6, 16 + Math.random() * 4, (Math.random() - 0.5) * 6);
        this.missiles.push({ p: from, v, tgt, m, t: 0 });
        // ground marker
        const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.4, 0.1), transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
        ring.position.copy(tgt).setY(g.world.T.height(tgt.x, tgt.z) + 0.1);
        g.scene.add(ring);
        this.missiles[this.missiles.length - 1].ring = ring;
      }, i * 140);
    }
  }
  updateMissiles(dt) {
    const g = this.g;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const M = this.missiles[i];
      M.t += dt;
      if (M.t > 0.7) {
        const want = M.tgt.clone().sub(M.p).normalize().multiplyScalar(26);
        M.v.lerp(want, Math.min(1, dt * 3));
      } else M.v.y -= 10 * dt;
      M.p.addScaledVector(M.v, dt);
      M.m.position.copy(M.p);
      M.ring.material.opacity = 0.3 + 0.3 * Math.sin(M.t * 20);
      g.fx.spawn(false, M.p, new THREE.Vector3(0, 0.5, 0), 1.0, 0.25, [0.5, 0.45, 0.42], { size1: 1.2, a: 0.5 });
      g.fx.spawn(true, M.p, new THREE.Vector3(), 0.08, 0.4, [5, 1.2, 0.3]);
      if (M.p.y < g.world.T.height(M.p.x, M.p.z) + 0.2 || M.t > 6) {
        g.fx.explosion(M.p, 0.7);
        g.audio.explosion(M.p.distanceTo(g.camera.position), 0.6);
        const P = g.player;
        const d = P.pos.clone().setY(P.pos.y + 1).distanceTo(M.p);
        if (d < 4) { P.damage(20 * (1 - d / 4) + 6, M.p); P.knock.add(P.pos.clone().sub(M.p).setY(0).normalize().multiplyScalar(5)).setY(3); }
        g.scene.remove(M.m); g.scene.remove(M.ring);
        this.missiles.splice(i, 1);
      }
    }
  }
  stomp() {
    const g = this.g, P = g.player;
    const L = this.legs.reduce((a, b) => (a.foot.distanceTo(P.pos) < b.foot.distanceTo(P.pos) ? a : b));
    L.step = 0; L.from.copy(L.foot); L.to.copy(L.foot.clone().lerp(P.pos, 0.4)); L.to.y = g.world.T.height(L.to.x, L.to.z);
    setTimeout(() => {
      if (!this.alive) return;
      g.fx.explosion(L.to.clone().setY(L.to.y + 0.3), 0.5);
      g.fx.puff(L.to, 20, [0.65, 0.52, 0.4], 1.2, 0.5);
      g.audio.explosion(L.to.distanceTo(g.camera.position), 0.8);
      const d = P.pos.distanceTo(L.to);
      if (d < 7.5) { P.damage(22 * (1 - d / 8) + 6, L.to); P.knock.copy(P.pos.clone().sub(L.to).setY(0).normalize().multiplyScalar(9)); P.vel.y = 6; P.grounded = false; }
    }, 700);
  }
}
