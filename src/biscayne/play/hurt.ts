/**
 * What a blow does to the way a car drives. `Wreck` (damage.ts) bends the sheet metal that is seen; this bends what is underneath: a wheel knocked out of line pulls the car
 * to one side and grips less, a kerb or a wall taken hard on the wheel lets its tyre down, a pushed-in nose loses water and the engine gets hot, a blow on the engine costs power,
 * a missing bumper drags. Small knocks do nothing. The car's own physics reads these numbers; nothing here pushes it about.
 */
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x),
  sm = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
/** how hard each thing is on what it meets */
export const HARD: Record<string, number> = { tyre: 0.3, rail: 0.7, car: 0.62, twig: 0, sign: 0.1, post: 0.45 };
const WHERE = ['Front left', 'Front right', 'Rear left', 'Rear right'];
export class Hurt {
  /** false: crashes are only seen */ on = true;
  /** how much of it reaches this car, 0..1 */ share = 1;
  /** how hard a bent wheel pulls */ pull = 1;
  /** each wheel, front left, front right, rear left, rear right: how far out of line, 0..1; is its tyre down */ bend = [0, 0, 0, 0];
  flat = [0, 0, 0, 0];
  /** how far each end has been pushed in (m): front, rear, left, right; bumpers gone */ worn = [0, 0, 0, 0];
  lost = [0, 0];
  /** water getting out, 0..1; how hot it has got, 0..1 (1: it has had enough) */ leak = 0;
  heat = 0;
  private block = 0;
  private cooked = false;
  /** it does not drive any more */ dead = false;
  /** the way each wheel points off straight (rad, + right) */ toe = [0, 0, 0, 0];
  /** share of its grip each wheel still has */ grip = [1, 1, 1, 1];
  drag = 1;
  lift = 1;
  get any() {
    return this.worn[0] + this.worn[1] + this.worn[2] + this.worn[3] > 0.02;
  }
  /** share of the engine that is left */
  get power() {
    return this.dead ? 0 : this.on ? (1 - 0.38 * this.block * this.share) * (this.cooked ? 0.55 : 1 - 0.15 * sm(0.8, 1, this.heat)) : 1;
  }
  /** how fast it can still be driven, against a whole one */
  get pace() {
    return Math.sqrt(Math.min(...this.grip)) * (0.75 + 0.25 * this.power);
  }
  /** 0 whole .. 1 finished, for the little drawing: front, rear, left, right */
  get state() {
    return [clamp(this.worn[0] / 0.85, 0, 1), clamp(this.worn[1] / 0.85, 0, 1), clamp(this.worn[2] / 0.34, 0, 1), clamp(this.worn[3] / 0.34, 0, 1)];
  }
  /** struck at (x, z) (x left, z forward), pushed along (nx, nz), v m/s straight in, D m deep. `at` is where the wheels are, `eng` 1 when the engine sits behind the driver. Says in words what has gone */
  take(x: number, z: number, nx: number, nz: number, v: number, what: string, D: number, off: number[], at: { x: number; z: number }[], eng: number): string[] {
    const say: string[] = [],
      hard = HARD[what] ?? 1,
      side = Math.abs(nx) > Math.abs(nz),
      end = side ? (nx < 0 ? 2 : 3) : nz < 0 ? 0 : 1;
    this.worn[end] += D;
    for (const o of off) if (o < 2) this.lost[o] = 1;
    if (!hard) return say;
    if (v > 4)
      for (let a = 0; a < 4; a++) {
        const d = Math.hypot(at[a].x - x, at[a].z - z),
          near = 1 - sm(0.45, 1.05, d);
        if (near <= 0) continue;
        const was = this.bend[a];
        this.bend[a] = clamp(was + (v - 4) * 0.034 * hard * near, 0, 1);
        if (was < 0.22 && this.bend[a] >= 0.22) say.push(`${a < 2 ? 'Steering' : 'Rear wheel'} bent`);
        if (!this.flat[a] && v > 15.5 && hard > 0.6 && near > 0.4) {
          this.flat[a] = 1;
          say.push(`${WHERE[a]} tyre down`);
        }
      }
    const w = this.worn;
    if (w[0] > 0.3) {
      const l = sm(0.26, 0.8, w[0]) * (hard > 0.4 ? 1 : 0.4);
      if (l > 0.1 && this.leak <= 0.1) say.push('Radiator leaking');
      this.leak = Math.max(this.leak, l);
    }
    const b = sm(0.34, 0.9, w[eng]);
    if (b > 0.15 && this.block <= 0.15) say.push('Engine damaged');
    this.block = Math.max(this.block, b);
    if (this.on && !this.dead && this.share > 0.5 && (w[0] > 0.86 || w[1] > 0.88)) {
      this.dead = true;
      say.push('Wrecked: press R');
    }
    this.sum();
    return say;
  }
  private sum() {
    const k = this.on ? this.share : 0;
    for (let a = 0; a < 4; a++) {
      const q = this.bend[a];
      /* pushed in at the front of the arch or the side, a wheel ends up toed the way it was shoved */ this.toe[a] =
        (a & 1 ? -1 : 1) * q * (a < 2 ? 0.048 : 0.03) * k * this.pull;
      this.grip[a] = (1 - 0.22 * q * k) * (this.flat[a] ? 1 - 0.42 * k : 1);
    }
    this.drag = 1 + (0.1 * this.lost[0] + 0.05 * this.lost[1] + 0.1 * this.state[0]) * k;
    this.lift = 1 - (0.45 * this.lost[0] + 0.2 * this.lost[1]) * k;
  }
  /** work: 0..1, how hard the engine is being used; back true once, when it gives up */
  step(dt: number, work: number, v: number): boolean {
    if (!this.on || !this.leak) return false;
    this.heat = clamp(this.heat + dt * (this.leak * (0.006 + 0.03 * work) - 0.01 * (1 - work) * sm(2, 25, v)), 0, 1);
    if (!this.cooked && this.heat >= 1) {
      this.cooked = true;
      return true;
    }
    return false;
  }
  set(on: boolean) {
    this.on = on;
    this.sum();
  }
  mend() {
    this.bend.fill(0);
    this.flat.fill(0);
    this.worn.fill(0);
    this.lost.fill(0);
    this.leak = this.heat = this.block = 0;
    this.cooked = this.dead = false;
    this.sum();
  }
}
