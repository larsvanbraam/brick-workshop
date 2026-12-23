import type { VehicleKind } from './vehicle';

/**
 * The numbers behind the driving sounds, apart from Web Audio so they can be tested: which gear an
 * engine is in and how hard it revs there, how far the tyres slip, and the beats that come with
 * distance (a steam engine's puffs, the clack of rail joints, a freewheel's ticks).
 */

/** Gears for the engines that change them; the rest rev straight with speed. */
export const GEARS: Partial<Record<VehicleKind, number>> = {
  car: 4,
  motorcycle: 5,
  racecar: 5,
  supercar: 6,
  ambulance: 4,
};

/**
 * How hard the engine revs, 0 (idle) to 1 (flat out), at `speed` (0 to 1 of top speed) in
 * `gears` gears: it climbs through each gear and drops back at the change, from high in one
 * gear to low in the next, the way a car pulls away.
 */
export function gearRevs(speed: number, gears: number) {
  const s = Math.max(0, Math.min(1, speed));
  if (gears <= 1) return s;
  // Low gears are short and high ones long, as in a real gearbox.
  const ends = Array.from({ length: gears }, (_, index) => ((index + 1) / gears) ** 0.8);
  const gear = ends.findIndex((end) => s <= end + 1e-9);
  const from = gear === 0 ? 0 : ends[gear - 1];
  const within = (s - from) / (ends[gear] - from);
  // The first gear starts at idle; the later ones start part way up after the change.
  const floor = gear === 0 ? 0 : 0.45;
  return floor + (1 - floor) * within * (gear === gears - 1 ? 1 : 0.95);
}

/** Which gear the engine is in at `speed` (0 to 1 of top speed), counting from 0. */
export function gearAt(speed: number, gears: number) {
  const s = Math.max(0, Math.min(1, speed));
  for (let gear = 0; gear < gears; gear++) if (s <= ((gear + 1) / gears) ** 0.8 + 1e-9) return gear;
  return gears - 1;
}

/**
 * How hard the tyres squeal, 0 to 1: cornering fast at full lock, or the handbrake pulled at
 * speed. Nothing in the air or at a crawl.
 */
export function tyreSlip({
  speed,
  maxSpeed,
  steer,
  brake,
  grounded,
  slide = 0,
}: {
  speed: number;
  maxSpeed: number;
  steer: number;
  brake: boolean;
  grounded: boolean;
  /** How far out of line it goes, in radians (see `Vehicle.slide`). */
  slide?: number;
}) {
  if (!grounded || maxSpeed <= 0) return 0;
  const fast = Math.abs(speed) / maxSpeed;
  const cornering = clamp((fast - 0.55) / 0.4) * clamp((Math.abs(steer) - 0.5) / 0.5);
  const sliding = brake ? clamp((Math.abs(speed) - 3) / 8) : 0;
  const sideways = clamp((Math.abs(slide) - 0.06) / 0.3) * clamp((Math.abs(speed) - 3) / 5);
  return Math.max(cornering, sliding, sideways);
}

/** Studs a steam engine runs between puffs: four to a turn of its driving wheels. */
export const PUFF_EVERY = 1.6;
/** Studs between rail joints, each clacked over by the bogies' wheels. */
export const RAIL_JOINT = 8;
/** Studs a freewheeling bike rolls between ticks of its hub. */
export const TICK_EVERY = 0.35;

/** Counts distance and says how many beats of `every` studs went by. */
export class Cadence {
  private travelled = 0;
  private readonly every: number;

  constructor(every: number) {
    this.every = every;
  }

  /** Adds `distance` studs; returns how many beats it passed. */
  advance(distance: number) {
    const before = Math.floor(this.travelled / this.every);
    this.travelled += Math.abs(distance);
    return Math.floor(this.travelled / this.every) - before;
  }
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
