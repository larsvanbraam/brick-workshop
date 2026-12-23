import type { VehicleSpawn } from '@brick-workshop/game/game.ts';

/**
 * What Brickami has on the water: two jetties to board from, the boats moored about the bay, and the
 * course they race round. In world studs, where x runs west.
 */

/** Jetties, each from its shore out over the water, along x: the low corner of its planks, six deep. */
export const JETTIES = [
  // At the end of Grand Stud Avenue, straight ahead of where a new game starts.
  { x: 1349, z: 1162, length: 30 },
  // Across the bay, behind the houses along Bayside Brick Road.
  { x: 816, z: 1240, length: 30 },
] as const;

/** Boats with nobody in them. Nose out, all of them: somebody has done this before. */
export const BOATS: readonly VehicleSpawn[] = [
  { id: 'speedboat0', kind: 'speedboat', x: 1362, z: 1171.4, heading: 'west' },
  { id: 'jetski0', kind: 'jetski', x: 1360, z: 1159.8, heading: 'west' },
  // Alongside Bricksby's jetty, in the yacht's shadow.
  { id: 'speedboat1', kind: 'speedboat', x: 938, z: 1567.4, heading: 'west', paint: 0 },
  { id: 'speedboat2', kind: 'speedboat', x: 836, z: 1249.4, heading: 'east', paint: 4 },
  // Off Stud Beach, and on Loch Click, which was peaceful.
  { id: 'jetski1', kind: 'jetski', x: 115, z: 1232, heading: 'west', paint: 5 },
  { id: 'jetski2', kind: 'jetski', x: 115, z: 1245, heading: 'west', paint: 27 },
  { id: 'jetski3', kind: 'jetski', x: 1352, z: 226, heading: 'east', paint: 4 },
];

/**
 * The regatta's course, a closed loop: out of the marina's channel, under the Clutch Power Bridge,
 * round the south of Loop Key, under the Tension Bridge and back through the Long Weight Causeway. Three
 * of its marks lie in the middle of an arch, and every straight has room to spare either side.
 */
export const REGATTA: readonly { x: number; z: number }[] = [
  { x: 1312, z: 1165 },
  { x: 1222, z: 1200 },
  { x: 1223, z: 1374 },
  { x: 1190, z: 1610 },
  { x: 1040, z: 1710 },
  { x: 858, z: 1600 },
  { x: 877, z: 1371.5 },
  { x: 930, z: 1090 },
  { x: 1071.5, z: 1053 },
];

/** Where the open sea starts to push a boat back, and how hard: this is as far as the city goes. */
const WATERS = { x0: -20, z0: -70, x1: 2150, z1: 2510 } as const;
/** The current at a spot in world studs, in studs a second, or null inside the city's waters. */
export function seaCurrent(x: number, z: number): readonly [x: number, z: number] | null {
  const over = (value: number, low: number, high: number) =>
    value < low ? low - value : value > high ? high - value : 0;
  const [dx, dz] = [over(x, WATERS.x0, WATERS.x1), over(z, WATERS.z0, WATERS.z1)];
  if (!dx && !dz) return null;
  // As quick as anything afloat by the time it is forty studs out.
  const push = (by: number) => Math.max(-60, Math.min(60, by));
  return [push(dx), push(dz)];
}
