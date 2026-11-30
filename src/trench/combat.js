// Bolts and wrist rockets: travel, hit tests, damage.
import * as THREE from 'three';

const _n = new THREE.Vector3();

export class Combat {
  constructor(game) {
    this.g = game;
    this.bolts = [];
    this.rockets = [];
    this.charges = [];
    this.smokeT = 0;
  }
  // thermal charge: an arcing, bouncing grenade with a blinking fuse
  throwCharge(from, vel) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.9, roughness: 0.35 })));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.4, 0.2), toneMapped: false }));
    led.position.y = 0.09; g.add(led);
    g.position.copy(from);
    this.g.scene.add(g);
    this.charges.push({ p: from.clone(), v: vel.clone(), fuse: 1.7, mesh: g, led, spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9) });
  }
  // a real explosion: hurts everyone in range (the player less), throws bodies, sets off fuel drums
  blast(p, rad, dmg, { from = 'player', playerScale = 0.5 } = {}) {
    const fx = this.g.fx;
    fx.explosion(p, rad / 4.5);
    this.g.audio.explosion(p.distanceTo(this.g.camera.position), 1.1);
    fx.shake = Math.max(fx.shake, Math.max(0, 1.2 - p.distanceTo(this.g.camera.position) / 30));
    for (const tg of [...this.g.world.targets]) {
      if (!tg.alive) continue;
      const c = tg.pos.clone(); c.y += (tg.y0 + tg.y1) / 2;
      const d = c.distanceTo(p);
      if (d > rad + tg.r) continue;
      const k = 1 - d / (rad + tg.r + 0.01);
      const amt = dmg * k * (tg.team === 'player' ? playerScale : 1);
      tg.hit(amt, c, c.clone().sub(p).setY(0.4).normalize(), { splash: true, team: tg.team === 'player' ? 'enemy' : from, blast: true });
      if (tg.team === 'player' && this.g.player) this.g.player.knock.add(c.clone().sub(p).setY(0.6).normalize().multiplyScalar(9 * k));
    }
  }
  fire(from, dir, { speed = 140, dmg = 25, team = 'player', kind = team, range = 160, splash = 0 } = {}) {
    const mesh = this.g.fx.bolt(from, dir, speed, kind);
    this.bolts.push({ p: from.clone(), v: dir.clone().normalize().multiplyScalar(speed), dmg, team, kind, life: range / speed, mesh, splash });
    this.g.fx.flash(from, team === 'player' ? 0x66ffe0 : 0xff4422, 14, 0.06, 7);
  }
  rocket(from, target, dir) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.8, roughness: 0.4 }));
    mesh.position.copy(from);
    this.g.scene.add(mesh);
    this.rockets.push({ p: from.clone(), v: dir.clone().multiplyScalar(14), target, life: 4, mesh, t: 0 });
  }
  clear() {
    for (const b of this.bolts) this.g.fx.removeBolt(b.mesh);
    for (const r of this.rockets) this.g.scene.remove(r.mesh);
    for (const c of this.charges) this.g.scene.remove(c.mesh);
    this.bolts = []; this.rockets = []; this.charges = [];
  }
  update(dt) {
    const W = this.g.world, fx = this.g.fx;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      const a = b.p.clone();
      const e = b.p.clone().addScaledVector(b.v, dt);
      b.life -= dt;
      let hitS = W.segStatic(a, e);
      const hitT = W.segTargets(a, e, (tg) => tg.team !== b.team, hitS ? hitS.t : 1);
      // enemy bolts can also hit the player (who is a target with team 'player')
      if (hitT) {
        const tg = hitT.target;
        tg.hit(b.dmg * (hitT.head ? 2 : 1), hitT.point, b.v.clone().normalize(), { head: hitT.head, team: b.team, kind: b.kind });
        fx.impact(hitT.point, null, b.team !== 'player');
        if (b.splash) this.splash(hitT.point, b.splash, b.dmg * 0.6, b.team);
        this._kill(i);
        continue;
      }
      if (hitS) {
        fx.impact(hitS.point, hitS.normal, b.team !== 'player');
        if (hitS.col?.tag?.hit) hitS.col.tag.hit(b.dmg, hitS.point, b.v.clone().normalize(), { team: b.team });
        if (b.splash) this.splash(hitS.point, b.splash, b.dmg * 0.6, b.team);
        if (b.team === 'enemy' && this.g.player) this.g.player.nearMiss(hitS.point);
        this._kill(i);
        continue;
      }
      // near-miss whizz for the player
      if (b.team === 'enemy' && this.g.player && !b.whizz) {
        const pp = this.g.player.pos;
        const d = pp.clone().setY(pp.y + 1.2).distanceTo(e);
        if (d < 2.2) { b.whizz = true; this.g.audio.whoosh(0.18, 1200, 3500, 0.12); }
      }
      b.p.copy(e);
      b.mesh.position.copy(e);
      if (b.life <= 0) this._kill(i);
    }
    this.updateCharges(dt);
    // rockets: home in, leave smoke
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt; r.life -= dt;
      if (r.target && r.target.alive) {
        const aim = r.target.pos.clone(); aim.y += (r.target.y0 + r.target.y1) * 0.5;
        const want = aim.sub(r.p).normalize().multiplyScalar(30);
        r.v.lerp(want, Math.min(1, dt * (r.t < 0.25 ? 1 : 5)));
      } else r.v.y -= 2 * dt;
      if (r.t < 0.25) r.v.y += 10 * dt;
      const a = r.p.clone(), e = r.p.clone().addScaledVector(r.v, dt);
      const hs = W.segStatic(a, e);
      const ht = W.segTargets(a, e, (tg) => tg.team !== 'player', hs ? hs.t : 1);
      r.p.copy(e);
      r.mesh.position.copy(e);
      r.mesh.lookAt(e.clone().add(r.v));
      fx.spawn(false, e, _n.set(0, 0.3, 0), 1.2, 0.18, [0.75, 0.72, 0.68], { size1: 0.9, a: 0.5, drag: 2 });
      fx.spawn(true, e, _n.set(0, 0, 0), 0.08, 0.25, [4, 2, 0.6]);
      if (ht || hs || r.life <= 0) {
        const p = ht ? ht.point : hs ? hs.point : e;
        fx.explosion(p, 0.45);
        this.g.audio.explosion(p.distanceTo(this.g.camera.position), 0.5);
        if (ht) ht.target.hit(55, p, r.v.clone().normalize(), { rocket: true, team: 'player' });
        this.splash(p, 3.5, 30, 'player', ht?.target);
        this.g.scene.remove(r.mesh);
        this.rockets.splice(i, 1);
      }
    }
  }
  updateCharges(dt) {
    const W = this.g.world;
    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i];
      c.fuse -= dt;
      c.v.y -= 18 * dt;
      const a = c.p.clone(), e = c.p.clone().addScaledVector(c.v, dt);
      const hs = W.segStatic(a, e);
      if (hs) {
        const n = hs.normal ?? new THREE.Vector3(0, 1, 0);
        e.copy(hs.point).addScaledVector(n, 0.08);
        c.v.reflect(n).multiplyScalar(0.4);
        if (c.v.length() > 2) this.g.audio.clank?.(0.25);
      }
      const gh = W.ground(e.x, e.z, e.y);
      if (e.y < gh + 0.08) {
        e.y = gh + 0.08;
        if (c.v.y < 0) { if (c.v.y < -3) this.g.audio.clank?.(0.2); c.v.y *= -0.35; c.v.x *= 0.6; c.v.z *= 0.6; }
      }
      c.p.copy(e);
      c.mesh.position.copy(e);
      c.mesh.rotation.x += c.spin.x * dt; c.mesh.rotation.z += c.spin.z * dt;
      c.spin.multiplyScalar(Math.max(0, 1 - dt * 1.5));
      const blink = c.fuse < 0.6 ? 14 : 5;
      c.led.visible = Math.sin(c.fuse * blink * Math.PI) > 0;
      if (c.fuse <= 0) {
        this.g.scene.remove(c.mesh);
        this.charges.splice(i, 1);
        this.blast(c.p.clone().setY(c.p.y + 0.3), 6.5, 140);
      }
    }
  }
  splash(p, rad, dmg, team, skip) {
    for (const tg of this.g.world.targets) {
      if (!tg.alive || tg.team === team || tg === skip) continue;
      const c = tg.pos.clone(); c.y += (tg.y0 + tg.y1) / 2;
      const d = c.distanceTo(p);
      if (d < rad + tg.r) tg.hit(dmg * (1 - d / (rad + tg.r + 0.01)), c, c.clone().sub(p).normalize(), { splash: true, team });
    }
  }
  _kill(i) {
    this.g.fx.removeBolt(this.bolts[i].mesh);
    this.bolts.splice(i, 1);
  }
}
