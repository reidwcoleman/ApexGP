import * as THREE from 'three';
import { updateVisibleWorld } from '../../core/perf';
import { installGrade } from './lite';
import { drawTwins, Shaders, twin } from './twins';

/**
 * The light renderer's frame: the scene straight to the screen, no passes after it. It keeps the frame rate by itself
 * (`adapt`): first the resolution gives, then how much is out on the street (`crowd`), each coming back only when there
 * is room to spare, and never again soon after it was too much.
 */
export class LitePipeline {
  readonly renderer: THREE.WebGLRenderer;
  ao = null;
  speedBlur = 0;
  /** run before each frame is drawn (the ground's shadow picture) */
  before: (() => void)[] = [];
  /** 1 = the full street, down to 0.4: how many cars, people and parked cars there are */
  crowd = 1;
  /** render pixels per screen pixel */
  private scale = 0.8;
  private stale = false;
  private away: THREE.Object3D[] = [];
  readonly shaders: Shaders;
  /** which graphics chip (for the debug line and the starting resolution) */
  readonly gpu: string;

  constructor(canvas: HTMLCanvasElement, readonly scene: THREE.Scene, readonly camera: THREE.PerspectiveCamera) {
    installGrade();
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, alpha: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = false;
    r.info.autoReset = false;
    // (asking the driver whether each shader is sound waits for it to be built: only when looking for a fault)
    r.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug');
    drawTwins(r, (this.shaders = new Shaders(r)));
    this.renderer = r;
    // a graphics chip known to be small (the Celerons' and the Arm Chromebooks') starts lower; the frame rate moves it from there
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
    if (/Mali-(G5[0-9]|G3|T)|PowerVR|Adreno.{0,8}[3-5]\d\d|HD Graphics (4\d\d|5\d\d|[45]\d{3})|UHD Graphics 60\d|SwiftShader|llvmpipe/i.test(this.gpu)) this.scale = 0.6;
    const fixed = parseFloat(new URLSearchParams(location.search).get('scale') ?? '');
    if (fixed) {
      this.scale = fixed;
      this.adapt = () => undefined;
    }
    scene.matrixWorldAutoUpdate = false;
    this.resize();
    addEventListener('resize', () => (this.stale = true));
  }

  set exposure(v: number) {
    this.renderer.toneMappingExposure = v;
  }

  // ---------------------------------------------------------------- holding the frame rate
  private slow = 0;
  private good = 0;
  /** the highest resolution and street that held, and until when not to try past them */
  private capS = 1;
  private capC = 1;
  private wait = 0;
  private age = 0;
  private lastUp: 's' | 'c' | null = null;
  /** every half second, with the frame rate and the script's share of a frame (ms) */
  adapt(fps: number, busy = 0) {
    this.wait -= 0.5;
    this.age += 0.5;
    if (fps < 55) {
      this.good = 0;
      if (++this.slow < (fps < 45 ? 1 : 2)) return;
      this.slow = 0;
      // what was just given back was too much: leave it off for a minute
      if (this.lastUp === 's') this.capS = this.scale - 0.02;
      if (this.lastUp === 'c') this.capC = this.crowd - 0.02;
      if (this.lastUp) this.wait = 60;
      this.lastUp = null;
      // (while the rest of the game is still coming in, a slow moment says nothing about the street)
      const cpu = busy > 11 && this.age > 25;
      if (cpu && this.crowd > 0.4) this.crowd = Math.max(0.4, this.crowd - 0.2);
      else if (this.scale > (cpu ? 0.6 : 0.4)) this.setScale(Math.max(0.4, this.scale - (fps < 40 ? 0.15 : 0.08)));
      else if (this.age > 25) this.crowd = Math.max(0.4, this.crowd - 0.2);
    } else {
      this.slow = 0;
      if (fps < 58.5 || ++this.good < 8) return;
      this.good = 0;
      this.lastUp = null;
      if (this.wait <= 0) this.capS = this.capC = 1;
      if (this.crowd < this.capC - 0.01 && busy < 10.5) {
        this.crowd = Math.min(this.capC, this.crowd + 0.1);
        this.lastUp = 'c';
      } else if (this.scale < this.capS - 0.01) {
        this.setScale(Math.min(this.capS, this.scale + 0.06));
        this.lastUp = 's';
      }
    }
  }
  /** (resizing empties the canvas: it waits for the start of the next frame) */
  setScale(s: number) {
    this.scale = s;
    this.stale = true;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1) * this.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** build the shaders of everything in a scene, hidden or not (as the twins they are drawn with) */
  async compile(root: THREE.Object3D = this.scene) {
    const was: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.material) return;
      was.push([m, m.material]);
      m.material = Array.isArray(m.material) ? m.material.map(twin) : twin(m.material);
    });
    const p = this.renderer.compileAsync(root, this.camera, this.scene);
    for (const [m, mat] of was) m.material = mat;
    // (a driver that won't say when it's finished must not hold the game up)
    await Promise.race([p, new Promise((r) => setTimeout(r, 6000))]);
  }

  render(_dt: number) {
    if (this.stale) {
      this.stale = false;
      this.resize();
    }
    // things standing about the county (flamingos, boats, rings, jets) are left out until you are near them
    const cam = this.camera.position, away = this.away;
    away.length = 0;
    for (const o of this.scene.children) {
      const p = o.position;
      if (o.visible && (p.x !== 0 || p.z !== 0) && o.name !== 'water' && !o.userData.far && (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 420 * 420) {
        o.visible = false;
        away.push(o);
      }
    }
    updateVisibleWorld(this.scene);
    if (this.camera.parent === null) this.camera.updateMatrixWorld();
    this.renderer.info.reset();
    for (const f of this.before) f();
    this.renderer.render(this.scene, this.camera);
    if (this.shaders.live) this.shaders.tick(this.camera, this.scene);
    for (const o of away) o.visible = true;
  }
}
