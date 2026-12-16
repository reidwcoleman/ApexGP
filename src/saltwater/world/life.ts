import * as THREE from 'three';
import type { City } from './city';
import type { KitObject } from '../assets/kit';
import { makeKitMaterial } from '../render/kitMaterial';
import { noFarShadow } from './sky';
import { LITE } from '../lite/lite';
import { mural, towel, banner, MURALS } from './murals';
import { VenueMusic } from '../audio/music';
import type { Audio } from '../audio/audio';

/**
 * The parts of the city's life that move or are made here rather than modelled: the big wheel going round, towels and
 * volleyball nets, strings of bulbs, the lights over the stages, murals, gulls, the plane with the banner, airliners
 * going over, boats under way, balloons over the Glades, and the music each place plays (world/venues.ts says where).
 */
export class Life {
  readonly group = new THREE.Group();
  private wheel: THREE.Object3D | null = null;
  private cabins: THREE.InstancedMesh | null = null;
  private bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  private beams: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; k: number; hours: [number, number] }[] = [];
  private gulls: THREE.InstancedMesh | null = null;
  private birds: { x: number; z: number; r: number; h: number; a: number; v: number }[] = [];
  private plane: THREE.Group | null = null;
  private prop: THREE.Mesh | null = null;
  private liner: THREE.Object3D | null = null;
  private linerT = -20;
  private linerWay = { x: 0, z: 0, dx: 1, dz: 0, h: 200 };
  private boats: { m: THREE.Object3D; x0: number; z0: number; x1: number; z1: number; s: number; v: number }[] = [];
  private balloons: THREE.Object3D[] = [];
  private t = 0;
  readonly music: VenueMusic;

  constructor(private city: City, scene: THREE.Scene, audio: Audio) {
    scene.add(this.group);
    this.group.name = 'life';
    const P = city.map.places;
    this.music = new VenueMusic(audio, P.music);
    this.fair(P.fair);
    this.nets(P.nets);
    this.towels(P.towels);
    this.strings(P.bulbs);
    this.stages(P.stages);
    this.murals();
    this.sky();
    this.water();
  }

  /** one of the imported pieces, as a mesh of its own (or many) */
  private piece(name: string, n = 0): THREE.Mesh | THREE.InstancedMesh | null {
    const ko = this.city.kits.props.objects.get(name) as KitObject | undefined;
    if (!ko) return null;
    const tx = ko.set ? this.city.tex.sets! : this.city.tex;
    const mat = makeKitMaterial({ albedo: tx.albedo, normal: tx.normal, ao: ko.ao, tex: ko.set });
    if (ko.two) mat.side = THREE.DoubleSide;
    const m = n ? new THREE.InstancedMesh(ko.geometry, mat, n) : new THREE.Mesh(ko.geometry, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  private fair(f: { x: number; z: number; rot: number }) {
    const w = this.piece('ferris_wheel'), c = this.piece('ferris_cabin', 10) as THREE.InstancedMesh | null;
    if (!w || !c) return;
    const g = new THREE.Group();
    g.position.set(f.x, Math.min(0, this.city.map.heightAt(f.x, f.z)), f.z);
    g.rotation.y = f.rot;
    w.position.set(0, 14.1, -1.37);
    c.frustumCulled = false;
    g.add(w, c);
    // lights round the rim after dark
    const n = LITE ? 30 : 60, rim = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 5), this.bulbMat, n), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; rim.setMatrixAt(i, M.makeTranslation(Math.sin(a) * 11.2, Math.cos(a) * 11.2, (i % 2 ? 1 : -1) * 1.7)); }
    w.add(rim);
    this.group.add(g);
    this.wheel = w;
    this.cabins = c;
  }

  private nets(list: { x: number; z: number; rot: number; len: number }[]) {
    if (!list.length) return;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const x = cv.getContext('2d')!;
    x.strokeStyle = '#f2f2ee';
    x.lineWidth = 9;
    x.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(52, 6);
    const net = new THREE.InstancedMesh(new THREE.PlaneGeometry(8.4, 1), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.9 }), list.length);
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 10), new THREE.MeshStandardMaterial({ color: 0x3a6ea5, roughness: 0.5 }), list.length * 2);
    const tape = new THREE.InstancedMesh(new THREE.BoxGeometry(8.4, 0.07, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), list.length);
    const line = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f7fc4, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), list.length * 4);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    list.forEach((n, i) => {
      const y = this.city.map.heightAt(n.x, n.z);
      q.setFromAxisAngle(Y, Math.PI / 2);
      net.setMatrixAt(i, M.compose(p.set(n.x, y + 1.95, n.z), q, s));
      tape.setMatrixAt(i, M.compose(p.set(n.x, y + 2.45, n.z), q, s));
      for (const k of [0, 1]) post.setMatrixAt(i * 2 + k, M.makeTranslation(n.x, y + 1.3, n.z + (k ? 4.3 : -4.3)));
      q.identity();
      const L = (k: number, x0: number, z0: number, w: number, d: number) => line.setMatrixAt(i * 4 + k, M.compose(p.set(n.x + x0, y + 0.02, n.z + z0), q, new THREE.Vector3(w, 1, d)));
      L(0, 0, -4, 16, 0.08);
      L(1, 0, 4, 16, 0.08);
      L(2, -8, 0, 0.08, 8);
      L(3, 8, 0, 0.08, 8);
    });
    for (const m of [net, post, tape, line]) (m.castShadow = m !== line), (m.receiveShadow = true), noFarShadow(m), m.computeBoundingSphere(), this.group.add(m);
  }

  private towels(list: { x: number; z: number; y: number; rot: number; hue: number }[]) {
    const by = LITE ? 1 : 4, M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    const geo = new THREE.PlaneGeometry(0.95, 1.95, 1, 1).rotateX(-Math.PI / 2);
    for (let k = 0; k < by; k++) {
      const mine = list.filter((_, i) => i % by === k);
      if (!mine.length) continue;
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: towel(k), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), mine.length);
      const c = new THREE.Color();
      mine.forEach((t, i) => {
        m.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, t.y + 0.035, t.z), q.setFromAxisAngle(Y, t.rot), s));
        m.setColorAt(i, c.setHSL(t.hue, 0.75, 0.62));
      });
      m.receiveShadow = true;
      m.computeBoundingSphere();
      this.group.add(m);
    }
  }

  private strings(list: { x0: number; z0: number; x1: number; z1: number; h: number }[]) {
    const pts: number[] = [], wire: number[] = [], posts = new Map<string, [number, number, number, number]>();
    for (const b of list) {
      const L = Math.hypot(b.x1 - b.x0, b.z1 - b.z0), n = Math.max(3, Math.round(L / (LITE ? 1.8 : 0.9))), y0 = Math.max(this.city.map.heightAt(b.x0, b.z0), -1), y1 = Math.max(this.city.map.heightAt(b.x1, b.z1), -1);
      let px = 0, py = 0, pz = 0;
      for (let i = 0; i <= n; i++) {
        const k = i / n, x = b.x0 + (b.x1 - b.x0) * k, z = b.z0 + (b.z1 - b.z0) * k, y = y0 + (y1 - y0) * k + b.h - Math.sin(k * Math.PI) * Math.min(0.9, L * 0.05);
        pts.push(x, y - 0.06, z);
        if (i) wire.push(px, py, pz, x, y, z);
        (px = x), (py = y), (pz = z);
      }
      for (const [x, z, y] of [[b.x0, b.z0, y0], [b.x1, b.z1, y1]]) posts.set(`${x.toFixed(1)},${z.toFixed(1)}`, [x, y, z, b.h]);
    }
    // (in squares, so a street's bulbs are only sent when that street is in view)
    const cells = new Map<string, number[]>();
    for (let i = 0; i < pts.length; i += 3) { const k = `${Math.floor(pts[i] / 110)},${Math.floor(pts[i + 2] / 110)}`; let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(pts[i], pts[i + 1], pts[i + 2]); }
    const M = new THREE.Matrix4(), ball = new THREE.SphereGeometry(0.055, 5, 4);
    for (const l of cells.values()) {
      const m = new THREE.InstancedMesh(ball, this.bulbMat, l.length / 3);
      for (let i = 0; i < l.length / 3; i++) m.setMatrixAt(i, M.makeTranslation(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]));
      m.computeBoundingSphere();
      this.group.add(m);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    this.group.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x15161a })));
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.045, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.5, metalness: 0.6 }), posts.size);
    [...posts.values()].forEach(([x, y, z, h], i) => pm.setMatrixAt(i, M.makeScale(1, h, 1).setPosition(x, y, z)));
    pm.castShadow = true;
    noFarShadow(pm);
    pm.computeBoundingSphere();
    this.group.add(pm);
  }

  /** the lights over a stage and a club's door: beams that swing about after dark */
  private screen: THREE.ShaderMaterial | null = null;
  private stages(list: { x: number; z: number; rot: number }[]) {
    if (list[0]) {
      // the screen behind the band
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 192;
      const q = c.getContext('2d')!;
      q.fillStyle = '#fff';
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.font = "400 92px 'Bungee', Impact, sans-serif";
      q.fillText('SANDBAR', 256, 70, 490);
      q.font = "400 50px 'Bungee', Impact, sans-serif";
      q.fillText('SESSIONS', 256, 142, 400);
      this.screen = new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, beat: { value: 0 }, on: { value: 0 }, txt: { value: new THREE.CanvasTexture(c) } },
        vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 u; uniform float t, beat, on; uniform sampler2D txt;
          void main() {
            vec2 p = u * vec2(10.4, 4.6), px = floor(p * 14.0) / 14.0; vec2 q = px / vec2(10.4, 4.6);
            float b = floor(q.x * 26.0), h = 0.18 + 0.5 * abs(sin(b * 1.7 + t * 3.1) * sin(b * 0.6 - t * 1.9)) * (0.5 + 0.5 * beat);
            vec3 sky = 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + q.x * 0.35 + t * 0.06 + 0.2 * sin(q.y * 3.0 + t)));
            vec3 c = sky * 0.34 + step(q.y, h) * step(0.15, fract(q.x * 26.0)) * vec3(1.0, 0.35 + q.y, 0.75) * 0.8;
            c = mix(c, vec3(1.5), texture2D(txt, q).a * (0.6 + 0.4 * beat));
            c *= 0.75 + 0.25 * step(0.2, fract(p.x * 14.0)) * step(0.2, fract(p.y * 14.0));
            gl_FragColor = vec4(c * on, 1.0);
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 4.6), this.screen), s = list[0];
      m.position.set(s.x - Math.sin(s.rot) * 2.1, 4.1, s.z - Math.cos(s.rot) * 2.1);
      m.rotation.y = s.rot;
      this.group.add(m);
    }
    const cv = document.createElement('canvas');
    cv.width = 4;
    cv.height = 64;
    const x = cv.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 64);
    const map = new THREE.CanvasTexture(cv), cone = new THREE.ConeGeometry(1.5, 15, 14, 1, true).translate(0, -7.5, 0);
    list.forEach((s, i) => {
      const big = i === 0, n = big ? (LITE ? 4 : 8) : 2;
      for (let k = 0; k < n; k++) {
        const mat = new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setHSL((k / n + i * 0.17) % 1, 1, 0.55), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        const m = new THREE.Mesh(cone, mat), w = big ? 5.4 : 1.6, off = ((k + 0.5) / n - 0.5) * 2 * w;
        m.position.set(s.x + Math.cos(s.rot) * off + Math.sin(s.rot) * (big ? 1.4 : 0.4), big ? 7.2 : 5.2, s.z - Math.sin(s.rot) * off + Math.cos(s.rot) * (big ? 1.4 : 0.4));
        m.rotation.order = 'YXZ';
        m.userData.rot = s.rot;
        this.group.add(m);
        this.beams.push({ m, mat, k: k + i * 3, hours: big ? [18, 5] : [20, 5] });
      }
    });
  }

  /** painted walls: the side of a shop nobody has built against */
  private murals() {
    const lots = this.city.map.lots, open = this.city.map.places.walls.filter((w) => {
      for (const d of [0.8, 3, 6]) { const x = w.x + Math.sin(w.rot) * d, z = w.z + Math.cos(w.rot) * d; if (lots.some((l) => Math.abs(l.x - x) < l.hw - 0.1 && Math.abs(l.z - z) < l.hd - 0.1)) return false; }
      return true;
    });
    const by: { x: number; z: number; rot: number; w: number; h: number }[][] = Array.from({ length: MURALS }, () => []);
    open.forEach((w, i) => (i * 7) % 10 < 7 && by[i % MURALS].push(w));
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    by.forEach((l, k) => {
      if (!l.length) return;
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: mural(k), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), l.length);
      l.forEach((w, i) => {
        const W = Math.min(w.w * 0.9, 13), H = Math.min(w.h * 0.72, W * 0.5), W2 = H * 2;
        m.setMatrixAt(i, M.compose(new THREE.Vector3(w.x + Math.sin(w.rot) * 0.14, H / 2 + 0.35, w.z + Math.cos(w.rot) * 0.14), q.setFromAxisAngle(Y, w.rot), new THREE.Vector3(W2, H, 1)));
      });
      m.receiveShadow = true;
      m.computeBoundingSphere();
      this.group.add(m);
    });
  }

  private sky() {
    const n = LITE ? 10 : 34;
    this.gulls = this.piece('gullfly', n) as THREE.InstancedMesh | null;
    if (this.gulls) {
      this.gulls.frustumCulled = false;
      this.gulls.castShadow = false;
      for (let i = 0; i < n; i++) this.birds.push({ x: 640 + Math.random() * 110, z: -540 + Math.random() * 1080, r: 8 + Math.random() * 22, h: 7 + Math.random() * 20, a: Math.random() * 6.28, v: (0.16 + Math.random() * 0.2) * (Math.random() < 0.5 ? 1 : -1) });
      this.group.add(this.gulls);
    }
    // a little yellow plane towing an advertisement up and down the beach
    const g = new THREE.Group(), y = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.4 }), d = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.5 });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m; };
    const body = new THREE.CylinderGeometry(0.62, 0.22, 6.4, 12).rotateX(Math.PI / 2);
    add(body, y, 0, 0, 0);
    add(new THREE.SphereGeometry(0.62, 12, 8).scale(1, 1, 0.8), d, 0, 0, 3.2);
    add(new THREE.BoxGeometry(10.4, 0.14, 1.5), y, 0, 0.75, 0.9);
    add(new THREE.BoxGeometry(3.2, 0.1, 0.9), y, 0, 0.1, -3);
    add(new THREE.BoxGeometry(0.1, 1.3, 1), y, 0, 0.7, -3);
    add(new THREE.BoxGeometry(0.95, 0.6, 1.5), d, 0, 0.45, 1);
    this.prop = add(new THREE.BoxGeometry(2.3, 0.14, 0.05), d, 0, 0, 3.75);
    const words = banner(), flag = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.4, 26, 1).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: words }));
    // (lettered on both sides: the back is the same cloth with its picture turned round)
    const back = new THREE.Mesh(flag.geometry.clone(), new THREE.MeshBasicMaterial({ map: words, side: THREE.BackSide })), uv = back.geometry.attributes.uv;
    back.geometry.setAttribute('position', flag.geometry.attributes.position);
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    flag.add(back);
    flag.position.set(0, -0.4, -24);
    g.add(flag);
    g.userData.flag = flag;
    this.plane = g;
    this.group.add(g);
    // an airliner goes over now and then
    this.liner = this.piece('jet_a');
    if (this.liner) (this.liner.visible = false), this.group.add(this.liner);
    for (const [x, z, h] of LITE ? [[-980, 80, 150]] : [[-980, 80, 150], [-1230, -260, 210], [-860, 420, 120]]) {
      const b = this.piece('balloon');
      if (!b) break;
      b.position.set(x, h, z);
      b.userData = { x, z, h };
      this.group.add(b);
      this.balloons.push(b);
    }
  }

  private water() {
    const way: [string, number, number, number, number, number][] = [
      ['yacht', 262, -300, 262, 300, 5], ['sailboat', 820, -520, 900, 560, 3.2], ['sailboat', 760, 520, 830, -480, 2.8], ['yacht', 900, 900, 960, -900, 7], ['fisher', 300, 280, 190, -290, 3], ['boat_a', 330, -290, 320, 300, 11], ['boat_b', 780, 380, 770, -430, 13],
    ];
    for (const [n, x0, z0, x1, z1, v] of LITE ? way.slice(0, 4) : way) {
      const m = this.piece(n);
      if (!m) continue;
      this.group.add(m);
      this.boats.push({ m, x0, z0, x1, z1, v, s: Math.random() });
    }
  }

  static on(h: [number, number], hour: number) {
    const [a, b] = [h[0] % 24, h[1] % 24];
    return a < b ? hour >= a && hour < b : hour >= a || hour < b;
  }

  /** what stands still, with how far off it is worth drawing */
  private still: { m: THREE.Object3D; x: number; z: number; r: number }[] | null = null;
  private stillT = 0;

  update(dt: number, P: THREE.Vector3, cam: THREE.Camera, hour: number, night: number, quiet: number) {
    this.t += dt;
    if ((this.stillT -= dt) < 0) {
      this.stillT = 0.4;
      this.still ??= this.group.children.filter((m) => (m as THREE.InstancedMesh).isInstancedMesh && (m as THREE.InstancedMesh).boundingSphere && m !== this.gulls).map((m) => { const s = (m as THREE.InstancedMesh).boundingSphere!; return { m, x: s.center.x, z: s.center.z, r: s.radius }; });
      for (const s of this.still) s.m.visible = Math.hypot(s.x - cam.position.x, s.z - cam.position.z) < s.r + (LITE ? 85 : 190);
    }
    const t = this.t;
    this.bulbMat.color.setRGB(1, 0.78, 0.46).multiplyScalar(0.55 + night * 2.4);
    if (this.wheel && this.cabins && cam.position.distanceToSquared(this.wheel.getWorldPosition(_p)) < 1.2e6) {
      const run = Life.on([10, 2], hour) ? 1 : 0;
      this.wheel.rotation.z += dt * 0.11 * run;
      const a0 = this.wheel.rotation.z;
      for (let i = 0; i < 10; i++) { const a = a0 + (i * Math.PI) / 5; this.cabins.setMatrixAt(i, _m.makeRotationZ(Math.sin(t * 1.3 + i) * 0.03).setPosition(Math.sin(a) * -10.64, 14.1 + Math.cos(a) * 10.64 - 0.2, -1.4)); }
      this.cabins.instanceMatrix.needsUpdate = true;
    }
    if (this.screen) {
      const u = this.screen.uniforms;
      u.t.value = t;
      u.beat.value = 0.5 + 0.5 * Math.cos(this.music.beat * Math.PI * 2);
      u.on.value = Life.on([13, 4], hour) ? 0.75 + night * 0.5 : 0.02;
    }
    for (const b of this.beams) {
      const on = Life.on(b.hours, hour) ? Math.max(night, 0.0) : 0;
      b.m.visible = on > 0.05 && Math.hypot(b.m.position.x - P.x, b.m.position.z - P.z) < 260;
      if (!b.m.visible) continue;
      const beat = 0.5 + 0.5 * Math.cos(this.music.beat * Math.PI * 2);
      b.mat.opacity = on * (0.1 + 0.13 * beat);
      b.m.rotation.set(-0.75 - Math.sin(t * 0.9 + b.k * 1.7) * 0.5, b.m.userData.rot + Math.sin(t * 0.7 + b.k * 2.1) * 0.8, 0);
    }
    if (this.gulls) {
      this.birds.forEach((b, i) => {
        b.a += b.v * dt;
        const x = b.x + Math.sin(b.a) * b.r, z = b.z + Math.cos(b.a) * b.r * 1.6, s = Math.sign(b.v);
        _e.set(Math.sin(t * 0.8 + i) * 0.08, b.a + (s > 0 ? Math.PI / 2 : -Math.PI / 2), s * 0.35, 'YXZ');
        this.gulls!.setMatrixAt(i, _m.compose(_p.set(x, b.h + Math.sin(t * 0.5 + i * 2) * 1.4, z), _q.setFromEuler(_e), _s.setScalar(1)));
      });
      this.gulls.instanceMatrix.needsUpdate = true;
    }
    if (this.plane) {
      const T = 110, k = (t % T) / T, up = k < 0.5, s = up ? k * 2 : 2 - k * 2, z = -900 + s * 1800;
      this.plane.visible = night < 0.7;
      // (it turns well beyond the ends of the beach)
      this.plane.position.set(775 + (up ? 0 : 60), 46 + Math.sin(t * 0.4) * 1.5, z);
      this.plane.rotation.set(0, up ? 0 : Math.PI, Math.sin(t * 0.5) * 0.06);
      this.prop!.rotation.z = t * 40;
      const f = this.plane.userData.flag as THREE.Mesh, pa = f.geometry.attributes.position as THREE.BufferAttribute;
      if (this.plane.visible && cam.position.distanceToSquared(this.plane.position) < 4e5) {
        for (let i = 0; i < pa.count; i++) pa.setX(i, Math.sin(pa.getZ(i) * 0.45 + t * 5) * 0.35);
        pa.needsUpdate = true;
      }
    }
    if (this.liner) {
      this.linerT += dt;
      const L = this.linerWay;
      if (this.linerT > 34) {
        this.linerT = -25 - Math.random() * 40;
        const a = Math.random() * 6.28;
        Object.assign(L, { dx: Math.sin(a), dz: Math.cos(a), x: P.x - Math.sin(a) * 1400 + (Math.random() - 0.5) * 300, z: P.z - Math.cos(a) * 1400 + (Math.random() - 0.5) * 300, h: 190 + Math.random() * 130 });
      }
      this.liner.visible = this.linerT > 0;
      if (this.liner.visible) {
        this.liner.position.set(L.x + L.dx * this.linerT * 85, L.h + this.linerT * 2.4, L.z + L.dz * this.linerT * 85);
        this.liner.rotation.set(-0.07, Math.atan2(L.dx, L.dz), 0, 'YXZ');
      }
    }
    for (const b of this.boats) {
      const L = Math.hypot(b.x1 - b.x0, b.z1 - b.z0);
      b.s = (b.s + (b.v * dt) / L) % 2;
      const k = b.s < 1 ? b.s : 2 - b.s, w = b.s < 1 ? 1 : -1;
      b.m.position.set(b.x0 + (b.x1 - b.x0) * k, -0.9 + Math.sin(t * 0.9 + b.x0) * 0.12, b.z0 + (b.z1 - b.z0) * k);
      b.m.rotation.set(Math.sin(t * 0.7 + b.x0) * 0.025, Math.atan2((b.x1 - b.x0) * w, (b.z1 - b.z0) * w), Math.sin(t * 0.8 + b.z0) * 0.03, 'YXZ');
    }
    for (const b of this.balloons) b.position.set(b.userData.x + Math.sin(t * 0.02 + b.userData.z) * 60, b.userData.h + Math.sin(t * 0.05 + b.userData.x) * 8, b.userData.z + Math.cos(t * 0.017) * 50);
    this.music.update(dt, P, hour, quiet);
  }
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
