import { V3 } from './math.ts';

/**
 * The ball as the game reads it (filled from RocketSim every tick by World): radius 91.25 (resting at
 * 93.15 on the arena's collision margin), 6000 uu/s and 6 rad/s caps.
 */
export const BALL = {
  R: 91.25,
  MASS: 30,
  MAX_SPEED: 6000,
  MAX_W: 6,
  REST_Z: 93.15,
} as const;

export class Ball {
  pos = new V3(0, 0, BALL.REST_Z);
  vel = new V3();
  w = new V3();

  reset(): void {
    this.pos.set(0, 0, BALL.REST_Z);
    this.vel.set(0, 0, 0);
    this.w.set(0, 0, 0);
  }
}
