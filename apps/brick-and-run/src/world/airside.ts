import { spot } from './coast.ts';

/** How the airport's apron is laid out, in world studs: for its ground, what stands on it and what drives there. */

/** The near corner of each airliner's stand along the terminal; the middle three can be flown. */
export const STANDS = [0, 1, 2, 3, 4].map((i) => Math.round(spot(1160 + i * 42, 1550).x - 28));
/** Where their noses are. */
export const STAND_Z = Math.round(spot(0, 1550).z);

export interface Round {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
/** The laps the baggage tugs drive: round the airliners in the middle, and round the freighter. */
export const ROUNDS: readonly Round[] = [
  { x0: 422, z0: 1960, x1: 580, z1: 2022 },
  { x0: 630, z0: 1982, x1: 682, z1: 2036 },
];
