// Far Afield: the 360° viewer. One inside-out sphere wearing the equirectangular photo; drag to
// look, wheel or pinch to zoom. Loads one image at a time and can warm the next round's.
import * as THREE from 'three';

export class Pano {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(78, 1, 0.1, 100);
  private mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private sphere: THREE.Mesh;
  private yaw = 0;
  private pitch = 0;
  private fov = 78;
  private vYaw = 0;
  private vPitch = 0;
  private dragging = false;
  private autoSpin = 0; // deg/s, for the title screen
  private last = performance.now();
  private loader = new THREE.ImageLoader();
  private cache = new Map<string, Promise<HTMLImageElement>>();
  private current?: THREE.Texture;
  enabled = true;
  onFirstLook?: () => void;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.SphereGeometry(50, 96, 64);
    geo.scale(-1, 1, 1);
    this.sphere = new THREE.Mesh(geo, this.mat);
    this.scene.add(this.sphere);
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
      if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value!);
    }
    return p;
  }

  async show(url: string, opts: { yaw?: number; spin?: number } = {}) {
    const img = await this.load(url);
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    this.mat.map = tex;
    this.mat.needsUpdate = true;
    this.current?.dispose();
    this.current = tex;
    this.yaw = opts.yaw ?? Math.random() * 360;
    this.pitch = 0;
    this.fov = 78;
    this.vYaw = this.vPitch = 0;
    this.autoSpin = opts.spin ?? 0;
  }

  setSpin(degPerSec: number) { this.autoSpin = degPerSec; }

  zoomBy(f: number) { this.fov = Math.min(100, Math.max(22, this.fov * f)); }

  private bindInput() {
    const c = this.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch0 = 0, fov0 = 78, moved = false;
    c.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dragging = true; moved = false;
      this.vYaw = this.vPitch = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = this.fov; }
      c.classList.add('grab');
    });
    c.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p || !this.enabled) return;
      if (pts.size === 2) {
        p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0) this.fov = Math.min(100, Math.max(22, fov0 * (pinch0 / d)));
        return;
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 1) { moved = true; if (!this.onFirstLookDone) { this.onFirstLookDone = true; this.onFirstLook?.(); } }
      const k = this.fov / innerHeight; // degrees per pixel, roughly
      this.yaw -= dx * k * 1.05;
      this.pitch = Math.max(this.minPitch(), Math.min(80, this.pitch + dy * k * 1.05));
      this.vYaw = -dx * k * 60;
      this.vPitch = dy * k * 60;
      this.autoSpin = 0;
    });
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size === 0) { this.dragging = false; c.classList.remove('grab'); if (!moved) this.vYaw = this.vPitch = 0; }
      pinch0 = 0;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (!this.enabled) return; e.preventDefault(); this.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.enabled || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft' || e.key === 'a') this.vYaw = 90;
      else if (e.key === 'ArrowRight' || e.key === 'd') this.vYaw = -90;
      else if (e.key === 'ArrowUp' || e.key === 'w') this.vPitch = 60;
      else if (e.key === 'ArrowDown' || e.key === 's') this.vPitch = -60;
      else if (e.key === '=' || e.key === '+') this.zoomBy(0.85);
      else if (e.key === '-') this.zoomBy(1.18);
      else return;
      // keys turn the view, not the page
      this.autoSpin = 0;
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
      this.yaw += (this.vYaw + this.autoSpin) * dt;
      this.pitch = Math.max(this.minPitch(), Math.min(80, this.pitch + this.vPitch * dt));
      const damp = Math.exp(-dt * 4.5);
      this.vYaw *= damp; this.vPitch *= damp;
    }
    if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov += (this.fov - this.cam.fov) * Math.min(1, dt * 14); this.cam.updateProjectionMatrix(); }
    const r = Math.PI / 180;
    const y = this.yaw * r, p = this.pitch * r;
    this.cam.lookAt(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    this.renderer.render(this.scene, this.cam);
  }
}
