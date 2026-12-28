import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import { vnoise } from './sim';
import { HOME, HOUSE, KEYS, SHOTS as CITY, type Frame, type Shot } from './title_paths';
/** The live picture behind the title: a reel of long shots (title_paths.ts) with a black cut between them. The car stands on Ocean Drive all the while; only the first shot has it, so `Drive` goes on from there without a cut */
export class Title {
  /** seconds into the shot; which one */ private t = 0; shot = 0; /** where the city has to be loaded: not the car */ spot: { x: number; z: number } | null = null; private look = new THREE.Vector3(); /** ?reel=1 starts with the second */ constructor(private c: Ctx, private p: any) { this.shot = Number(c.q.get('reel') ?? 0) % CITY.length; if (this.shot) queueMicrotask(() => this.set(this.shot)); }
  /** the reel of the city, or that of the Keys (as many shots) */ private get shots(): Shot[] { return this.p.home?.begins ? KEYS : CITY; }
  /** short = without the flight (coming back from the garage) */
  start(short = false) { if (this.p.screen !== 'title') return; /* (?drive=1: the loading screen calls this too) */ this.set(0); this.t = short ? this.shots[0].arrive : 0; if (short) this.p.cams.cut(); }
  private set(k: number) { const s = this.shots[k]; this.shot = k; if (this.p.home?.begins) { /* nobody at the wheel: he sleeps upstairs */ this.p.outside(); this.p.foot?.seen(false); } this.t = 0; this.spot = s.focus ? { x: s.focus[0], z: s.focus[1] } : null; this.c.env.hour = s.hour ?? (this.c.q.has('hour') ? Number(this.c.q.get('hour')) : this.p.settings.hour); }
  /** the car's own hour and place again; true = it was somewhere else and a cut is needed */ home(): boolean { const was = this.shot; if (was) this.set(0); return !!was; }
  camera(dt: number) {
    const SHOTS = this.shots, H = this.p.home?.begins ? HOUSE : HOME, s = SHOTS[this.shot], cam = this.c.camera, base = this.p.sim, here = this.p.screen === 'title'; if (here || this.t < s.arrive) this.t += Math.min(dt, .05);
    if (here && this.t > s.length && !this.p.fade) { const n = (this.shot + 1) % SHOTS.length; this.p.black(async () => { if (this.p.screen !== 'title') return; this.set(n); this.p.follow(); await new Promise((r) => setTimeout(r, SHOTS[n].focus || s.focus ? 900 : 250)); }); }
    const f: Frame = s.at(this.t, Math.hypot(base.x - H.x, base.z - H.z) < 40 ? { x: base.x, y: base.y, z: base.z, yaw: base.yaw } : H), wide = cam.aspect > 1.2 ? Math.min(1, (cam.aspect - .9) / .85) : 0; cam.position.set(f.p[0] + vnoise(this.t * .5, 1) * .02, f.p[1] + vnoise(this.t * .6, 9) * .02, f.p[2]); this.look.set(f.to[0], f.to[1], f.to[2]);
    // the name is on the left: what matters stands right of the middle
    const d = Math.hypot(f.to[0] - f.p[0], f.to[2] - f.p[2]) || 1, off = wide * f.aside * d; this.look.x += (f.to[2] - f.p[2]) / d * off; this.look.z -= (f.to[0] - f.p[0]) / d * off; if (!wide) this.look.y += .55 * f.aside * 4; cam.up.set(0, 1, 0); cam.lookAt(this.look); if (Math.abs(cam.fov - f.fov) > .01 || cam.near !== .12) { cam.fov = f.fov; cam.near = .12; cam.updateProjectionMatrix(); }
  }
}
