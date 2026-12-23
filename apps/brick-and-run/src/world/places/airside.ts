import { spot } from '../map/coast.ts';

/** How the airport's apron and Snap Field are laid out, in world studs: for its ground, what stands on it and what drives there. */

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

/** Snap Field's own bit of level ground, between its runway and the forest road. */
export const AIRFIELD: Round = { x0: 1664, z0: 128, x1: 1766, z1: 163 };
/** Studs outside it: 0 on it. */
export const offAirfield = (x: number, z: number) =>
  Math.hypot(
    Math.max(AIRFIELD.x0 - x, 0, x - AIRFIELD.x1 + 1),
    Math.max(AIRFIELD.z0 - z, 0, z - AIRFIELD.z1 + 1),
  );
