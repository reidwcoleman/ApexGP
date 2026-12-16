import * as THREE from 'three';
import type { Game } from './game';

/**
 * The police helicopter: at four badges it comes in over the roofs, circles you and keeps you lit, so the cars always
 * know where you are. Get under something (a bank, a garage's deck, trees do not help) and it loses you; shoot it
 * enough and it goes down, round and round, trailing smoke.
 */
const FROM = 4, HP = 900;

export class AirUnit {
  private body: THREE.Group | null = null;
  private rotor!: THREE.Object3D;
  private tail!: THREE.Object3D;
  private beam!: THREE.Mesh;
  private pool!: THREE.Mesh;
  private lamp!: THREE.Mesh;
  readonly pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private yaw = 0;
  private a = 0;
  private dir = 1;
  health = HP;
  state: 'off' | 'in' | 'down' | 'away' = 'off';
  private t = 0;
  private wait = 0;
  private lit = new THREE.Vector3();
  private smoke = 0;
  private node: { g: GainNode; f: BiquadFilterNode; am: OscillatorNode } | null = null;

  constructor(private g: Game) {}

  private build() {
    const G = new THREE.Group(), mat = (c: number, r = 0.4, m = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const navy = mat(0x14233f), white = mat(0xe9ebee), dark = mat(0x15171a, 0.5), glass = mat(0x0c1216, 0.06, 0.4);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = true; G.add(q); return q; };
    // the cabin: an egg with a glass front, a belly, the engine housing behind the mast
    add(new THREE.SphereGeometry(1, 24, 16).scale(1.02, 1.0, 1.85), navy, 0, 0, 0);
    add(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI).scale(0.97, 0.9, 1.5), glass, 0, 0.08, 0.52);
    add(new THREE.CylinderGeometry(0.55, 0.75, 2.3, 14).rotateX(Math.PI / 2), white, 0, 0.82, -0.65);
    add(new THREE.BoxGeometry(2.08, 0.22, 2.6), white, 0, -0.28, -0.2);
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 8), dark, 0, 1.45, -0.3);
    // the boom, its fin and stabiliser
    add(new THREE.CylinderGeometry(0.17, 0.42, 4.7, 12).rotateX(-Math.PI / 2), navy, 0, 0.42, -3.9);
    add(new THREE.BoxGeometry(0.09, 1.5, 0.75), white, 0, 0.95, -6.15, 0.35);
    add(new THREE.BoxGeometry(1.9, 0.07, 0.5), white, 0, 0.45, -5.1);
    // skids
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.055, 0.055, 3.5, 8).rotateX(Math.PI / 2), dark, s * 1.05, -1.4, 0.15);
      for (const z of [-0.75, 0.95]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.8, 6), dark, s * 0.9, -1.08, z, 0, 0, s * 0.38);
    }
    this.rotor = new THREE.Group();
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 4.9).translate(0, 0, 2.55), dark); b.rotation.y = (k * Math.PI) / 2; this.rotor.add(b); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1c1f, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
    this.rotor.add(disc);
    this.rotor.position.set(0, 1.8, -0.3);
    G.add(this.rotor);
    this.tail = new THREE.Group();
    for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.7, 0.14), dark); b.rotation.x = (k * Math.PI) / 2; this.tail.add(b); }
    this.tail.position.set(0.16, 1.1, -6.2);
    G.add(this.tail);
    this.lamp = add(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, -0.85, 1.1);
    const glow = (o: number) => new THREE.MeshBasicMaterial({ color: 0xdfe9ff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    // (bright at the lamp, gone before it reaches the ground: from inside it you see no edge)
    const cone = new THREE.CylinderGeometry(0.02, 1, 1, 28, 6, true).translate(0, -0.5, 0), cp = cone.getAttribute('position'), cc = new Float32Array(cp.count * 3);
    for (let i = 0; i < cp.count; i++) cc.fill(Math.max(0, 1 + cp.getY(i) * 1.12) ** 1.8, i * 3, i * 3 + 3);
    cone.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const bm = glow(0.05);
    bm.vertexColors = true;
    this.beam = new THREE.Mesh(cone, bm);
    const ring = document.createElement('canvas');
    ring.width = ring.height = 128;
    const x = ring.getContext('2d')!, gr = x.createRadialGradient(64, 64, 4, 64, 64, 63);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.72, '#b9c4d8'); gr.addColorStop(0.9, '#39404c'); gr.addColorStop(1, '#000');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const pm = glow(0.5);
    pm.map = new THREE.CanvasTexture(ring);
    this.pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), pm);
    this.beam.frustumCulled = this.pool.frustumCulled = false;
    this.g.d.scene.add(this.beam, this.pool);
    this.body = G;
    this.g.d.scene.add(G);
  }

  private sound(vol: number) {
    const A = this.g.audio, C = A.ctx;
    if (!C) return;
    if (!this.node) {
      if (vol <= 0) return;
      // a thump of filtered noise at the blade rate over a turbine's hiss
      const n = C.createBufferSource(), b = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      n.buffer = b; n.loop = true;
      const f = C.createBiquadFilter(), am = C.createOscillator(), depth = C.createGain(), m = C.createGain(), g = C.createGain();
      f.type = 'lowpass'; f.frequency.value = 420; am.type = 'sawtooth'; am.frequency.value = 12.5; depth.gain.value = 0.55; m.gain.value = 0.5; g.gain.value = 0;
      am.connect(depth).connect(m.gain);
      n.connect(f).connect(m).connect(g).connect(A.out);
      n.start(); am.start();
      this.node = { g, f, am };
    }
    this.node.g.gain.setTargetAtTime(vol, C.currentTime, 0.15);
  }

  /** where a shot along this line meets it, or -1 */
  ray(o: THREE.Vector3, d: THREE.Vector3, r = 0): number {
    if (!this.body || this.state === 'off') return -1;
    let best = -1;
    for (const [back, R] of [[0.2, 1.75], [-3.6, 0.7]]) {
      const cx = this.pos.x + Math.sin(this.yaw) * back - o.x, cy = this.pos.y + 0.2 - o.y, cz = this.pos.z + Math.cos(this.yaw) * back - o.z, t = cx * d.x + cy * d.y + cz * d.z;
      if (t < 0) continue;
      const q = cx * cx + cy * cy + cz * cz - t * t;
      if (q < (R + r) ** 2) { const u = t - Math.sqrt((R + r) ** 2 - q); if (best < 0 || u < best) best = Math.max(0, u); }
    }
    return best;
  }
  hit(n: number) {
    if (this.state !== 'in' && this.state !== 'away') return;
    this.health -= n;
    if (this.health <= 0) {
      this.state = 'down';
      this.t = 0;
      this.g.police.crime(1, this.g.player.pos);
      this.g.hud.toast('The helicopter is going down.', 3);
    }
  }
  blast(at: THREE.Vector3, R: number) {
    if (this.body && this.state !== 'off' && this.pos.distanceTo(at) < R + 2.5) this.hit(HP);
  }

  update(dt: number) {
    const g = this.g, pol = g.police, P = g.player.pos;
    this.wait = pol.level >= FROM ? this.wait + dt : 0;
    if (this.state === 'off') {
      this.sound(0);
      if (this.wait < 7 || g.jets.flying) return;
      if (!this.body) this.build();
      this.state = 'in';
      this.health = HP;
      this.dir = Math.random() < 0.5 ? 1 : -1;
      this.a = Math.random() * 6.28;
      this.pos.set(P.x + Math.sin(this.a) * 260, 75, P.z + Math.cos(this.a) * 260);
      this.vel.set(0, 0, 0);
      this.lit.copy(P);
      this.body!.visible = true;
    }
    const B = this.body!;
    this.t += dt;
    if (this.state === 'in' && pol.level < FROM) (this.state = 'away'), (this.t = 0);
    let seen = false;
    if (this.state === 'down') {
      // round and round, and into the street
      this.vel.y -= 7 * dt;
      this.yaw += dt * Math.min(7, 1.5 + this.t * 3) * this.dir;
      this.vel.x *= 1 - dt * 0.3;
      this.vel.z *= 1 - dt * 0.3;
      this.smoke -= dt;
      if (this.smoke <= 0) (this.smoke = 0.05), g.fx.trail(this.pos.clone(), 1.6);
      this.pos.addScaledVector(this.vel, dt);
      const floor = Math.max(-0.5, g.groundY(this.pos.x, this.pos.z));
      if (this.pos.y < floor + 1.2 || g.d.city.collide.pushCircle(this.pos.x, this.pos.z, 1.2, this.pos.y)) {
        g.arsenal.blast(this.pos.clone().setY(Math.max(floor + 0.5, this.pos.y)), 7);
        this.off();
        this.wait = -50;
        return;
      }
    } else {
      // a circle round you (or round where they think you are), clear of the towers
      const C = pol.seen ? P : pol.lastKnown, R = 34, away = this.state === 'away';
      this.a += (dt * 0.3 * this.dir);
      const tx = away ? this.pos.x + Math.sin(this.yaw) * 90 : C.x + Math.sin(this.a) * R, tz = away ? this.pos.z + Math.cos(this.yaw) * 90 : C.z + Math.cos(this.a) * R;
      let ty = Math.max(0, P.y) + 30;
      const sp = Math.hypot(this.vel.x, this.vel.z) || 1;
      for (const k of [0, 14, 30]) { const x = this.pos.x + (this.vel.x / sp) * k, z = this.pos.z + (this.vel.z / sp) * k; for (const l of g.d.city.map.lots) if (Math.abs(l.x - x) < l.hw + 9 && Math.abs(l.z - z) < l.hd + 9) ty = Math.max(ty, (g.d.city.kits.buildings.objects.get(l.type)?.max.y ?? 10) + 12); }
      if (away) ty += 25;
      const want = new THREE.Vector3(tx - this.pos.x, 0, tz - this.pos.z), far = want.length(), top = Math.min(away ? 45 : 48, far * 0.9 + g.focusSpeed);
      want.multiplyScalar(top / (far || 1));
      this.vel.x += (want.x - this.vel.x) * Math.min(1, dt * 0.9);
      this.vel.z += (want.z - this.vel.z) * Math.min(1, dt * 0.9);
      this.vel.y += (THREE.MathUtils.clamp((ty - this.pos.y) * 0.8, -9, 16) - this.vel.y) * Math.min(1, dt * 1.6);
      this.pos.addScaledVector(this.vel, dt);
      const face = away ? Math.atan2(this.vel.x, this.vel.z) : Math.atan2(P.x - this.pos.x, P.z - this.pos.z) + 0.5 * this.dir;
      let d = face - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 1.4);
      if (this.state === 'away' && this.t > 12) return this.off();
      // does it see you: near enough under it, nothing of a building between, and you not indoors
      const E = P.clone().setY(P.y + 1.2), to = E.clone().sub(this.pos), L = to.length(), hl = Math.hypot(to.x, to.z) || 1e-3;
      if (this.state === 'in' && L < 110 && !g.homes.inside && !g.banks.inside(P.x, P.z)) seen = g.d.city.collide.ray(this.pos.x, this.pos.y, this.pos.z, to.x / hl, to.y / hl, to.z / hl, hl, (b) => b.kind !== 'building').t >= hl;
    }
    pol.aloft = seen;
    // ---- drawn: nose down when it runs, leaning into its turn
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), vf = this.vel.x * fx + this.vel.z * fz, vs = this.vel.x * fz - this.vel.z * fx;
    B.position.copy(this.pos);
    B.rotation.set(THREE.MathUtils.clamp(vf * 0.011, -0.25, 0.35), this.yaw, THREE.MathUtils.clamp(-vs * 0.014, -0.35, 0.35), 'YXZ');
    this.rotor.rotation.y += dt * 31;
    this.tail.rotation.x += dt * 55;
    // ---- the light: it sweeps when it has lost you
    const night = g.d.sky.night, on = this.state === 'in';
    const at = seen ? P : pol.lastKnown.clone().add(new THREE.Vector3(Math.sin(this.t * 0.7) * 17, 0, Math.cos(this.t * 0.9) * 17));
    this.lit.lerp(at, Math.min(1, dt * (seen ? 3.4 : 1.2)));
    const from = this.lamp.getWorldPosition(new THREE.Vector3()), ray = this.lit.clone().setY(Math.max(0.05, g.groundY(this.lit.x, this.lit.z))).sub(from), len = ray.length(), R = len * 0.095;
    this.beam.visible = this.pool.visible = on && night > 0.15;
    this.beam.position.copy(from);
    this.beam.scale.set(R, len, R);
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), ray.normalize());
    (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.13 * night;
    this.pool.position.set(this.lit.x, Math.max(0.2, g.groundY(this.lit.x, this.lit.z) + 0.2), this.lit.z);
    this.pool.scale.setScalar(R);
    (this.pool.material as THREE.MeshBasicMaterial).opacity = 0.42 * night;
    const cd = this.pos.distanceTo(g.d.camera.position);
    this.sound(0.5 * Math.min(1, (26 / Math.max(26, cd)) ** 1.15));
  }

  off() {
    this.state = 'off';
    this.g.police.aloft = false;
    if (this.body) this.body.visible = this.beam.visible = this.pool.visible = false;
    this.sound(0);
  }
}
