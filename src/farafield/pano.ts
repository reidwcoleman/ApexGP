// Far Afield: the 360° viewer. One inside-out sphere wearing the equirectangular photo; drag to
// look, wheel or pinch to zoom. A photo arrives as a quick 1280 px copy and sharpens to 3840 px.
// Arrows on the road walk the player along the photo's sequence, with a short cross-fade.
//
// Angles: `yaw` is the camera's own angle; the middle of the photo sits at yaw -90°, so the
// "photo yaw" (0 = the middle of the photo) is yaw + 90. Each photo also has a heading (the compass
// direction its middle faces, the direction of travel), so the view's compass heading is
// heading + photo yaw.
import * as THREE from 'three';
import { chromebook, chromebookBadge } from '../core/chromebook';

chromebookBadge('Far Afield');

/** The quick copy shown first: Commons' 1280 px thumb, or Panoramax's 2048 px "sd" derivative. */
export const lowRes = (url: string) => (url.includes('wikimedia.org') ? url.replace('/3840px-', '/1280px-') : url.replace('/images/', '/derivates/').replace(/\.jpg$/, '/sd.jpg'));
export interface Arrow { bearing: number; go: () => void }

export class Pano {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(78, 1, 0.1, 100);
  private mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private fadeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  private sphere: THREE.Mesh;
  private fadeSphere: THREE.Mesh;
  private yaw = 0;
  private pitch = 0;
  private fov = 78;
  private fovKick = 0;
  private vYaw = 0;
  private vPitch = 0;
  private turnTo: number | null = null;
  private dragging = false;
  private autoSpin = 0; // deg/s, for the title screen
  private last = performance.now();
  private loader = new THREE.ImageLoader();
  private cache = new Map<string, Promise<HTMLImageElement>>();
  private current?: THREE.Texture;
  private showId = 0;
  private fadeT = 1;
  /** compass direction the middle of the current photo faces; null when unknown */
  heading: number | null = null;
  private arrowGroup = new THREE.Group();
  private arrows: { mesh: THREE.Object3D; hit: THREE.Mesh; arrow: Arrow; photoYaw: number }[] = [];
  private hover: THREE.Mesh | null = null;
  private ray = new THREE.Raycaster();
  /** the ring on the road under the pointer, where a click would walk to */
  private ring: THREE.Mesh;
  private ringArrow: Arrow | null = null;
  /** a step's glide: the old photo slides back past the camera, the new one settles in */
  private glide: { dir: THREE.Vector3; t: number } | null = null;
  enabled = true;
  /** look but don't touch: no turning or zooming (the hardest setting); render only */
  frozen = false;
  onFirstLook?: () => void;
  /** every frame, with the view's compass heading (or null) */
  onView?: (heading: number | null) => void;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // (Chromebook mode: one pixel per CSS pixel; the photo is the picture, the panel's extra pixels cost the GPU most)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, chromebook() ? 1 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.SphereGeometry(50, 96, 64);
    geo.scale(-1, 1, 1);
    this.sphere = new THREE.Mesh(geo, this.mat);
    this.fadeSphere = new THREE.Mesh(geo, this.fadeMat);
    this.fadeSphere.scale.setScalar(0.98);
    this.fadeSphere.renderOrder = 1;
    this.fadeMat.depthTest = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
    this.ring.renderOrder = 4;
    this.ring.visible = false;
    this.scene.add(this.sphere, this.fadeSphere, this.arrowGroup, this.ring);
    this.arrowGroup.renderOrder = 2;
    this.loader.setCrossOrigin('anonymous');
    this.bindInput();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  load(url: string): Promise<HTMLImageElement> {
    let p = this.cache.get(url);
    if (!p) {
      p = new Promise<HTMLImageElement>((res, rej) => this.loader.load(url, res, undefined, rej));
      p.catch(() => this.cache.delete(url));
      this.cache.set(url, p);
      if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value!);
    }
    return p;
  }
  /** warm both sizes of a photo */
  warm(url: string) { this.load(lowRes(url)).catch(() => {}); this.load(url).catch(() => {}); }

  private texture(img: HTMLImageElement) {
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }
  private put(tex: THREE.Texture, fade: boolean) {
    if (fade && this.current) {
      // the old photo stays on top and fades out
      this.fadeMat.map?.dispose();
      this.fadeMat.map = this.current;
      this.fadeMat.needsUpdate = true;
      this.fadeT = 0;
    } else this.current?.dispose();
    this.mat.map = tex;
    this.mat.needsUpdate = true;
    this.current = tex;
  }

  /**
   * Show a photo. Resolves once something is on screen (the quick copy, or the full one if it is
   * already cached); the full-size copy replaces it when it arrives. `walk` keeps the compass
   * direction the player was facing and cross-fades.
   */
  async show(url: string, opts: { yaw?: number; spin?: number; heading?: number | null; walk?: boolean; bearing?: number } = {}) {
    const id = ++this.showId;
    const worldView = this.viewHeading();
    const yaw0 = this.yaw;
    const full = this.load(url);
    const quick = this.load(lowRes(url)).catch(() => null);
    const first = await Promise.race([full.then((img) => ({ img, full: true })), quick.then((img) => (img ? { img, full: false } : full.then((f) => ({ img: f, full: true }))))]);
    if (id !== this.showId) return;
    this.put(this.texture(first.img), !!opts.walk);
    this.heading = opts.heading ?? null;
    if (opts.walk && worldView !== null && this.heading !== null) this.yaw = worldView - this.heading - 90;
    else if (!opts.walk) {
      this.glide = null;
      this.yaw = opts.yaw ?? Math.random() * 360;
      this.pitch = 0;
      this.fov = 78;
    }
    this.vYaw = this.vPitch = 0;
    this.turnTo = null;
    this.autoSpin = opts.spin ?? 0;
    if (opts.walk) {
      // the old photo keeps its place on screen while it fades (it is in its own photo's frame)
      this.fadeSphere.rotation.y = ((yaw0 - this.yaw) * Math.PI) / 180;
      if (opts.bearing !== undefined && this.heading !== null) {
        const y = ((opts.bearing - this.heading - 90) * Math.PI) / 180;
        this.glide = { dir: new THREE.Vector3(Math.sin(y), 0, -Math.cos(y)), t: 0 };
      }
    }
    if (!first.full) full.then((img) => { if (id === this.showId) this.put(this.texture(img), false); }).catch(() => {});
  }

  setSpin(degPerSec: number) { this.autoSpin = degPerSec; }
  zoomBy(f: number) { this.fov = Math.min(100, Math.max(22, this.fov * f)); }
  /** a quick push forward, for a step */
  kick() { this.fovKick = -8; }

  /** the compass heading the camera faces, if this photo has a heading */
  viewHeading(): number | null {
    if (this.heading === null) return null;
    return (((this.heading + this.yaw + 90) % 360) + 360) % 360;
  }
  /** face a compass heading at once */
  lookToward(bearing: number) { if (this.heading !== null) { this.yaw = bearing - this.heading - 90; this.turnTo = null; } }
  /** turn (animated) to face a compass heading */
  face(bearing: number) {
    if (this.heading === null) return;
    let target = bearing - this.heading - 90;
    target = this.yaw + ((((target - this.yaw) % 360) + 540) % 360) - 180;
    this.turnTo = target;
  }

  // ---------------------------------------------------------------- arrows

  setArrows(list: Arrow[]) {
    for (const a of this.arrows) this.arrowGroup.remove(a.mesh);
    this.arrows = [];
    this.hover = null;
    this.canvas.classList.remove('walk');
    if (this.heading === null) return;
    for (const arrow of list) {
      const photoYaw = arrow.bearing - this.heading;
      const mesh = makeArrow();
      const y = ((photoYaw - 90) * Math.PI) / 180;
      const dir = new THREE.Vector3(Math.sin(y), 0, -Math.cos(y));
      mesh.position.copy(dir.multiplyScalar(3.2)).setY(-1.6);
      mesh.rotation.y = -y;
      this.arrowGroup.add(mesh);
      this.arrows.push({ mesh, hit: mesh.userData.hit, arrow, photoYaw });
    }
  }
  /** the arrow closest to where the camera looks (W / up arrow) */
  stepForward(back = false) {
    if (!this.arrows.length) return false;
    const view = this.yaw + 90 + (back ? 180 : 0);
    let best = this.arrows[0], bd = 999;
    for (const a of this.arrows) {
      const d = Math.abs(((((a.photoYaw - view) % 360) + 540) % 360) - 180);
      if (d < bd) { bd = d; best = a; }
    }
    if (bd > 100) return false;
    best.arrow.go();
    return true;
  }
  private pick(clientX: number, clientY: number) {
    if (!this.arrows.length) return null;
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.cam);
    const hit = this.ray.intersectObjects(this.arrows.map((a) => a.hit), false)[0];
    return hit ? this.arrows.find((a) => a.hit === hit.object) ?? null : null;
  }
  /** A point on the road (below the horizon): the arrow pointing that way, within 45°, and where. */
  private road(clientX: number, clientY: number) {
    if (!this.arrows.length) return null;
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.cam);
    const d = this.ray.ray.direction;
    if (d.y > -0.1) return null;
    const photoYaw = (Math.atan2(d.x, -d.z) * 180) / Math.PI + 90;
    let best: (typeof this.arrows)[number] | null = null, bd = 45;
    for (const a of this.arrows) {
      const diff = Math.abs(((((a.photoYaw - photoYaw) % 360) + 540) % 360) - 180);
      if (diff < bd) { bd = diff; best = a; }
    }
    if (!best) return null;
    const k = Math.min(6, 1.6 / -d.y);
    return { arrow: best.arrow, at: new THREE.Vector3(d.x * k, -1.6, d.z * k) };
  }

  // ---------------------------------------------------------------- input

  private bindInput() {
    const c = this.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch0 = 0, fov0 = 78, moved = 0;
    c.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragging = true; moved = 0;
      this.vYaw = this.vPitch = 0;
      this.turnTo = null;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = this.fov; }
    });
    c.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) {
        if (this.enabled && e.pointerType === 'mouse') {
          const a = this.pick(e.clientX, e.clientY);
          const m = a ? (a.mesh.userData.face as THREE.Mesh) : null;
          const rd = m ? null : this.road(e.clientX, e.clientY);
          this.ringArrow = rd?.arrow ?? null;
          if (rd) this.ring.position.copy(rd.at);
          this.ring.visible = !!rd;
          if (m !== this.hover) this.hover = m;
          c.classList.toggle('walk', !!m || !!rd);
        }
        return;
      }
      if (!this.enabled || this.frozen) return;
      this.ring.visible = false;
      if (pts.size === 2) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) this.fov = Math.min(100, Math.max(22, fov0 * (pinch0 / d)));
        moved += 10;
        return;
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 3) { c.classList.add('grab'); if (!this.onFirstLookDone) { this.onFirstLookDone = true; this.onFirstLook?.(); } }
      const k = this.fov / innerHeight; // degrees per pixel, roughly
      this.yaw -= dx * k * 1.05;
      this.pitch = Math.max(this.minPitch(), Math.min(80, this.pitch + dy * k * 1.05));
      this.vYaw = -dx * k * 60;
      this.vPitch = dy * k * 60;
      this.autoSpin = 0;
    });
    const up = (e: PointerEvent) => {
      const had = pts.has(e.pointerId);
      pts.delete(e.pointerId);
      if (pts.size === 0) { this.dragging = false; c.classList.remove('grab'); if (moved <= 3) this.vYaw = this.vPitch = 0; }
      pinch0 = 0;
      // a tap (not a drag) on an arrow walks
      // (or a tap on the road that way)
      if (had && moved <= 6 && this.enabled && e.type === 'pointerup') (this.pick(e.clientX, e.clientY)?.arrow ?? this.road(e.clientX, e.clientY)?.arrow)?.go();
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.ring.visible = false; });
    c.addEventListener('wheel', (e) => { if (!this.enabled || this.frozen) return; e.preventDefault(); this.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.enabled || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key;
      if (this.frozen && !/^(ArrowUp|ArrowDown|w|W|s|S)$/.test(k)) return;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.vYaw = -110;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.vYaw = 110;
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') this.stepForward();
      else if (k === 'ArrowDown' || k === 's' || k === 'S') this.stepForward(true);
      else if (k === '=' || k === '+') this.zoomBy(0.85);
      else if (k === '-') this.zoomBy(1.18);
      else return;
      this.autoSpin = 0;
      this.turnTo = null;
      e.preventDefault();
    });
  }
  private onFirstLookDone = false;
  resetFirstLook() { this.onFirstLookDone = false; }

  /** Never low enough to see the bottom ~20° of the photo: that is the car roof, and the stickers
   *  on it often name the country. */
  private minPitch() { return -70 + this.cam.fov / 2; }

  private frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.dragging) {
      if (this.turnTo !== null) {
        const d = this.turnTo - this.yaw;
        this.yaw += d * Math.min(1, dt * 7);
        if (Math.abs(d) < 0.2) this.turnTo = null;
      }
      this.yaw += (this.vYaw + this.autoSpin) * dt;
      this.pitch = Math.max(this.minPitch(), Math.min(80, this.pitch + this.vPitch * dt));
      const damp = Math.exp(-dt * 4.5);
      this.vYaw *= damp; this.vPitch *= damp;
    }
    this.fovKick += (0 - this.fovKick) * Math.min(1, dt * 5);
    const fov = this.fov + this.fovKick;
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov += (fov - this.cam.fov) * Math.min(1, dt * 14); this.cam.updateProjectionMatrix(); }
    if (this.fadeT < 1) {
      this.fadeT = Math.min(1, this.fadeT + dt / 0.5);
      const e = 1 - (1 - this.fadeT) ** 2;
      this.fadeMat.opacity = 1 - e;
      this.fadeSphere.visible = this.fadeT < 1;
    } else this.fadeSphere.visible = false;
    // the glide: the old photo slides back past the camera (what is ahead swells), the new one arrives
    // from a little behind
    if (this.glide) {
      const g = this.glide;
      g.t = Math.min(1, g.t + dt / 0.55);
      const e = 1 - (1 - g.t) ** 3;
      this.fadeSphere.position.copy(g.dir).multiplyScalar(-26 * e);
      this.sphere.position.copy(g.dir).multiplyScalar(9 * (1 - e));
      if (g.t >= 1) { this.glide = null; this.sphere.position.set(0, 0, 0); this.fadeSphere.position.set(0, 0, 0); }
    }
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(now / 260) * 0.25;
    // arrows: a gentle bob, the hovered one lit
    const bob = Math.sin(now / 380) * 0.05;
    for (const a of this.arrows) {
      a.mesh.position.y = -1.6 + bob;
      const face = a.mesh.userData.face as THREE.Mesh;
      (face.material as THREE.MeshBasicMaterial).color.setHex(face === this.hover ? 0xf4c542 : 0xffffff);
    }
    this.arrowGroup.visible = this.enabled && this.fadeT >= 1;
    if (!this.arrowGroup.visible || !this.ringArrow) this.ring.visible = this.ring.visible && this.arrowGroup.visible;
    const r = Math.PI / 180;
    const y = this.yaw * r, p = this.pitch * r;
    this.cam.lookAt(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    this.renderer.render(this.scene, this.cam);
    this.onView?.(this.viewHeading());
  }
}

/** A chevron lying on the road, pointing away from the camera, with a dark rim and a big hit area. */
function makeArrow() {
  // a fat chevron on a soft dark disc, lying on the road, tip away from the camera
  const s = new THREE.Shape();
  s.moveTo(0, 0.46); s.lineTo(0.46, 0.02); s.lineTo(0.46, -0.27); s.lineTo(0, 0.17); s.lineTo(-0.46, -0.27); s.lineTo(-0.46, 0.02); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0b1d17, transparent: true, opacity: 0.42, depthTest: false }));
  disc.position.y = -0.01;
  const rim = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0b1d17, transparent: true, opacity: 0.5, depthTest: false }));
  rim.scale.setScalar(1.2);
  rim.position.z = 0.02;
  const face = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.97, depthTest: false }));
  face.position.y = 0.01;
  const hit = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
  const grp = new THREE.Group();
  grp.add(disc, rim, face, hit);
  grp.userData = { face, hit };
  // (drawn in this order: the disc, the dark rim, then the white face on top)
  disc.renderOrder = 2;
  rim.renderOrder = 3;
  face.renderOrder = 4;
  return grp;
}
