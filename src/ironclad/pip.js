// Pip: the floating foundling. Rides at Kael's shoulder, chirps, and unleashes the psionic pulse.
import * as THREE from 'three';
import { character } from './assets.js';

export class Pip {
  constructor(game) {
    this.g = game;
    Object.assign(this, character('pip'));
    this.obj.scale.setScalar(1.25);
    game.scene.add(this.obj);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.t = 0;
    this.cur = null;
    this.play('Idle');
    this.glow = [];
    this.obj.traverse((o) => { if (o.isMesh && (o.material.name === 'PsiGlow' || o.material.emissiveMap)) { o.material.userData.e0 = o.material.emissiveIntensity || 1; this.glow.push(o.material); } });
    this.light = new THREE.PointLight(0x66ffe8, 1.5, 4, 2);
    game.scene.add(this.light);
    this.chirpT = 6;
    this.pulsing = 0;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.2, 2.0), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    game.scene.add(this.ring);
  }
  play(name, fade = 0.3) {
    const a = this.actions[name];
    if (!a || this.cur === a) return;
    a.reset().fadeIn(fade).play();
    if (name === 'Pulse') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    if (this.cur) this.cur.fadeOut(fade);
    this.cur = a;
  }
  place(p) { this.pos.copy(p); this.obj.position.copy(p); }
  tryPulse() {
    const P = this.g.player;
    if (P.cd.pulse > 0 || this.pulsing > 0) { if (P.cd.pulse > 0) this.g.audio.pip('worry'); return; }
    P.cd.pulse = P.CD.pulse;
    this.pulsing = 1.3;
    this.play('Pulse', 0.1);
    this.g.audio.pip('coo');
    setTimeout(() => this.blast(), 260);
  }
  blast() {
    const g = this.g, P = g.player;
    g.audio.pulse();
    const cf = new THREE.Vector3(); g.camera.getWorldDirection(cf); cf.y = 0; cf.normalize();
    const origin = this.pos.clone();
    this.ring.position.copy(origin);
    this.ringT = 0;
    g.fx.shake = Math.max(g.fx.shake, 0.35);
    g.fx.flash(origin, 0x66ffe8, 60, 0.4, 20);
    const v = new THREE.Vector3();
    for (let i = 0; i < 60; i++) {
      v.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize().multiplyScalar(14 + Math.random() * 6);
      if (v.dot(cf) < 0) v.multiplyScalar(0.3);
      g.fx.spawn(true, origin, v, 0.6, 0.2, [0.6, 3, 2.6], { drag: 2.5 });
    }
    for (const tg of g.world.targets) {
      if (!tg.alive || tg.team === 'player' || !tg.owner?.pulse) continue;
      const c = tg.pos.clone().setY(tg.pos.y + 1);
      const d = c.distanceTo(P.pos);
      const dir = c.clone().sub(P.pos).setY(0).normalize();
      const inCone = dir.dot(cf) > 0.45 && d < (tg.owner.pulseRange ?? 20);
      if (inCone || d < 6) tg.owner.pulse(dir, d);
    }
  }
  update(dt) {
    this.t += dt;
    const P = this.g.player;
    const yaw = P.camYaw;
    const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const want = P.pos.clone().addScaledVector(right, -0.85).addScaledVector(fwd, -0.35);
    want.y += 1.7 + Math.sin(this.t * 2.1) * 0.06 + (P.jetting ? -0.2 : 0);
    if (P.dead) want.copy(P.pos).add(new THREE.Vector3(0.3, 0.6, 0.3));
    // stay above ground
    const gh = this.g.world.T.height(want.x, want.z) + 0.6;
    if (want.y < gh) want.y = gh;
    const k = Math.min(1, dt * 5.5);
    this.pos.lerp(want, k);
    this.obj.position.copy(this.pos);
    // face where Kael aims; glance at the nearest enemy now and then
    let ty = yaw;
    if (this.look && this.t < this.lookT) ty = Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z);
    let dy = Math.atan2(Math.sin(ty - this.obj.rotation.y), Math.cos(ty - this.obj.rotation.y));
    this.obj.rotation.y += dy * Math.min(1, dt * 4);
    this.obj.rotation.z = THREE.MathUtils.lerp(this.obj.rotation.z, -dy * 0.3, dt * 3);
    if (this.pulsing > 0) { this.pulsing -= dt; if (this.pulsing <= 0) this.play('Idle', 0.4); }
    this.mixer.update(dt);
    // glow tracks pulse readiness
    const ready = P.cd.pulse <= 0;
    const e = this.pulsing > 0 ? 30 : ready ? 9 + Math.sin(this.t * 4) * 2 : 2 + 4 * (1 - P.cd.pulse / P.CD.pulse);
    for (const m of this.glow) m.emissiveIntensity = m.userData.e0 * e / 9;
    this.light.position.copy(this.pos).add(new THREE.Vector3(0, 0.3, 0));
    this.light.intensity = this.pulsing > 0 ? 8 : ready ? 1.5 : 0.6;
    // shockwave sphere
    if (this.ringT !== undefined && this.ringT < 0.6) {
      this.ringT += dt;
      const s = 0.5 + this.ringT * 34;
      this.ring.scale.setScalar(s);
      this.ring.position.y = this.pos.y - 0.9;
      this.ring.material.opacity = 0.9 * (1 - this.ringT / 0.6);
    } else this.ring.material.opacity = 0;
    // idle chirps
    this.chirpT -= dt;
    if (this.chirpT <= 0) { this.chirpT = 9 + Math.random() * 14; if (!this.g.inCombat) this.g.audio.pip(Math.random() < 0.5 ? 'coo' : 'happy'); }
  }
  setLook(p, dur = 2) { this.look = p.clone(); this.lookT = this.t + dur; }
}
