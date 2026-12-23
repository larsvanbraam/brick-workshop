import { RAMPS, RAMP_SIZE } from '../../world/roads/ramps.ts';
import type { Ramp } from '../../world/roads/ramps.ts';

/** Stunt jumps: off which ramp the player went, how far they got, and whether it counts. */

export const STUNT_PAY = 100;
export const ALL_STUNTS_PAY = 2000;

export interface Landing {
  ramp: Ramp;
  studs: number;
  /** It was far enough. */
  good: boolean;
}

/** Whether a car is on a ramp, in world studs. */
export function rampAt(x: number, z: number): Ramp | null {
  for (const ramp of RAMPS) {
    const [rx, rz] = [x - ramp.x, z - ramp.z];
    const along = rx * ramp.dx + rz * ramp.dz;
    const across = Math.abs(rx * ramp.dz - rz * ramp.dx);
    if (along > -1 && along < RAMP_SIZE.depth + 5 && across < RAMP_SIZE.width / 2 + 1) return ramp;
  }
  return null;
}

export class Stunts {
  /** The jump being made, and where it left the ramp. */
  flight: { ramp: Ramp; x: number; z: number; studs: number } | null = null;

  /** One frame on. Says when a jump comes down. */
  step(at: { x: number; z: number; grounded: boolean } | null): Landing | null {
    if (!at) {
      this.flight = null;
      return null;
    }
    const { flight } = this;
    if (!flight) {
      const ramp = at.grounded ? null : rampAt(at.x, at.z);
      if (ramp) this.flight = { ramp, x: at.x, z: at.z, studs: 0 };
      return null;
    }
    flight.studs = Math.hypot(at.x - flight.x, at.z - flight.z);
    if (!at.grounded) return null;
    this.flight = null;
    // Rolling off its side is not a jump.
    if (flight.studs < 6) return null;
    const studs = Math.round(flight.studs);
    return { ramp: flight.ramp, studs, good: studs >= flight.ramp.need };
  }
}
