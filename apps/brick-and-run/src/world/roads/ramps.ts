import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { pile } from '../builds/icons.ts';

/**
 * The city's stunt ramps: twelve of them, each with a clear run up to it and somewhere to come down.
 * A few go over a street, one over a taxiway.
 */

export interface Ramp {
  id: string;
  name: string;
  /** The middle of its foot, in world studs, and the way it goes up. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  /** Studs through the air that count. */
  need: number;
}

export const RAMP_SIZE = { width: 8, depth: 10, height: 15 } as const;
/** Studs before and after a ramp's foot that are kept clear. */
export const RUN = { up: 40, out: 56 } as const;

const ramp = (
  name: string,
  x: number,
  z: number,
  [dx, dz]: readonly [number, number],
  need: number,
): Omit<Ramp, 'id'> => ({ name, x, z, dx, dz, need });
const [WEST, EAST, SOUTH, NORTH] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

export const RAMPS: readonly Ramp[] = [
  ramp('Marina Sendoff', 1300, 812, SOUTH, 20),
  ramp('Sand Launch', 340, 500, NORTH, 20),
  ramp('Last Resort', 172, 1364, NORTH, 24),
  ramp('Coconut Shy', 452, 1124, NORTH, 20),
  ramp('Room Service', 196, 1348, WEST, 24),
  ramp('Quay Decision', 1300, 2036, SOUTH, 24),
  ramp('Trespass Express', 1036, 1212, WEST, 22),
  ramp('Final Boarding Call', 524, 2148, EAST, 30),
  ramp('Cow Tipping Point', 1868, 1084, SOUTH, 20),
  ramp('Pine and Dandy', 1668, 108, WEST, 24),
  ramp('Health and Safety', 1316, 1644, NORTH, 20),
  ramp('Window Shopping', 828, 604, NORTH, 24),
].map((each, i) => ({ ...each, id: `ramp${i}` }));

/** The quarter turns that take a design going up toward +z the way a ramp goes. */
export const quartersOf = ({ dx, dz }: Pick<Ramp, 'dx' | 'dz'>) =>
  dx ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2;

/** The ground it covers. */
export function footprintOf({ x, z, dx, dz }: Ramp) {
  const { width, depth: length } = RAMP_SIZE;
  const [w, d] = dx ? [length, width] : [width, length];
  return {
    x: Math.round(x + (dx * length) / 2 - w / 2),
    z: Math.round(z + (dz * length) / 2 - d / 2),
    width: w,
    depth: d,
  };
}

/** How far either side of its middle a run is mown, trees and all. */
const MOWN = 9;
const RUNS = RAMPS.map(({ x, z, dx, dz }) => {
  const [ax, az] = [x - dx * RUN.up, z - dz * RUN.up];
  const [bx, bz] = [x + dx * RUN.out, z + dz * RUN.out];
  const [ox, oz] = dx ? [0, MOWN] : [MOWN, 0];
  return {
    x0: Math.min(ax, bx) - ox,
    x1: Math.max(ax, bx) + ox,
    z0: Math.min(az, bz) - oz,
    z1: Math.max(az, bz) + oz,
  };
});
/** Whether a stud is on the way up to a ramp, or where it comes down. */
export const onRun = (x: number, z: number) =>
  RUNS.some(({ x0, x1, z0, z1 }) => x >= x0 && x < x1 && z >= z0 && z < z1);

/** Five steps up, the last of them striped. */
export function stuntRamp(): Piece[] {
  const { pieces, add } = pile();
  for (let step = 0; step < 5; step++)
    for (let course = 0; course <= step; course++)
      for (const x of [0, 4]) {
        const top = course === step;
        const color = top ? ((step + x / 4) % 2 ? 0 : 14) : 72;
        add('3001', step === 4 && top ? 4 : color, x, course * 3, step * 2, 90);
      }
  return pieces;
}
