import * as THREE from 'three';
import { BeanRig, type Outfit } from './bean.ts';
import { Marble } from './physics.ts';

/**
 * Portraits of beans for the skins screen: each outfit drawn as a little 3D bean (the same rig as
 * in the game), face on, in soft studio light, on a transparent background. One small renderer of
 * its own does them a few at a time, so opening the screen never stalls the game; each picture is
 * kept (as a data URL) for as long as the page is open.
 */
export class Thumbs {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  private body = new Marble(-1);
  private cache = new Map<string, string>();
  private queue: { key: string; o: Outfit; done: ((url: string) => void)[] }[] = [];
  private busy = false;
  private failed = false;

  constructor(private size = 176) {
    this.scene.add(new THREE.HemisphereLight(0xfff4e8, 0x8a6a9a, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(1.6, 3, 3.2);
    const rim = new THREE.DirectionalLight(0xbfe0ff, 1.2);
    rim.position.set(-2.5, 1.5, -2);
    this.scene.add(key, rim);
    // (face on, a touch from above and to the side: the hat and the face both read)
    this.camera.position.set(0.8, 1.4, 3.7);
    this.camera.lookAt(0, 0.86, 0);
    this.body.pos.set(0, 0.5, 0);
    this.body.groundT = 0;
    this.body.yaw = 0.32;
  }

  static key(o: Outfit) {
    return `${o.a}.${o.b}.${o.limb ?? ''}.${o.pat}.${o.hat}.${o.h1 ?? ''}.${o.h2 ?? ''}`;
  }

  /** the picture of this outfit: straight away if it's been drawn, else when it has (null: it can't be) */
  get(o: Outfit, done: (url: string) => void): string | null {
    const key = Thumbs.key(o);
    const hit = this.cache.get(key);
    if (hit) return hit;
    if (this.failed) return null;
    const q = this.queue.find((x) => x.key === key);
    if (q) q.done.push(done);
    else this.queue.push({ key, o, done: [done] });
    this.pump();
    return null;
  }

  /** forget what's waiting (the screen closed): what's drawn stays */
  cancel() {
    this.queue.length = 0;
  }

  private pump() {
    if (this.busy || !this.queue.length) return;
    this.busy = true;
    requestAnimationFrame(() => {
      this.busy = false;
      const t0 = performance.now();
      // (a few each frame, never more than ~8 ms of it)
      while (this.queue.length && performance.now() - t0 < 8) {
        const job = this.queue.shift()!;
        const url = this.draw(job.o);
        if (!url) {
          this.failed = true;
          this.queue.length = 0;
          return;
        }
        this.cache.set(job.key, url);
        for (const d of job.done) d(url);
      }
      this.pump();
    });
  }

  private draw(o: Outfit): string | null {
    try {
      if (!this.renderer) {
        const c = document.createElement('canvas');
        c.width = c.height = this.size;
        const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
        r.setPixelRatio(1);
        r.setSize(this.size, this.size, false);
        r.setClearColor(0x000000, 0);
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.NoToneMapping;
        this.renderer = r;
      }
      const rig = new BeanRig(o);
      rig.update(this.body, 1 / 60, 0);
      // (settled: the springs given a moment so it stands still and upright)
      for (let k = 0; k < 20; k++) rig.update(this.body, 1 / 60, 0);
      this.scene.add(rig.root);
      this.renderer.render(this.scene, this.camera);
      const url = this.renderer.domElement.toDataURL('image/png');
      this.scene.remove(rig.root);
      rig.dispose();
      return url;
    } catch {
      return null;
    }
  }

  /** the renderer goes (a fresh one is made if more are wanted later) */
  release() {
    this.cancel();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
  }
}
