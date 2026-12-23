import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { METRO_TRAIN } from '@brick-workshop/vehicles/metro-model';
import type { WalkWorld } from '@brick-workshop/walk/walk';
import { IDLE, stepVehicle } from '@brick-workshop/vehicles/vehicle';
import { CITY_LAYER, METRO_STOPS, STAIRS } from '../../world/map/map.ts';
import type { Square } from '../../world/map/map.ts';
import { stairsDown } from '../../world/map/column.ts';
import {
  BACK,
  EXIT,
  HALF,
  STOPS,
  isUnder,
  metroLine,
  stopBeside,
  underGround,
} from '../../world/metro/under.ts';
import type { Destination } from '../core/usePassage.ts';
import type { Spot } from '../jobs/jobs.ts';

/** Running the Brickami Metro: calling the train, stopping it at a platform, and the stairs. */

/** What a ride to another stop costs, for whoever would rather not drive. */
export const TICKET = 10;
/** What the player gets for stopping a train where the passengers are. */
export const STOP_PAY = 25;
/** How fast a train goes over the bridge, in studs a second. */
export const SCENIC = 21;
/** How far off its mark a train may stop, in studs. */
export const CLOSE_ENOUGH = 9;

/** Studs along the line from a train's middle to a stop: negative once it is past it. */
export function studsTo(middle: number, stop: number) {
  const { length } = metroLine().path;
  const gap = (((STOPS[stop]!.distance - middle) % length) + length) % length;
  return gap > length / 2 ? gap - length : gap;
}

/** The stop a train is nearest to, and how far off it is. */
export function nearestStop(middle: number) {
  let best = { index: 0, off: Infinity };
  STOPS.forEach((_, index) => {
    const off = Math.abs(studsTo(middle, index));
    if (off < best.off) best = { index, off };
  });
  return best;
}

/** The next stop ahead of a train going forward, once it is past the last one. */
export function nextStop(middle: number) {
  let best = { index: 0, studs: Infinity };
  STOPS.forEach((_, index) => {
    const { length } = metroLine().path;
    const studs = (((STOPS[index]!.distance - middle) % length) + length) % length;
    if (studs > CLOSE_ENOUGH && studs < best.studs) best = { index, studs };
  });
  return best;
}

/** The middle of a train, by how far along its front is. */
export const middleOfTrain = (train: Vehicle) =>
  train.rail!.train.distance - train.rail!.spec.length / 2;

/** How far off a train that is called appears, and how hard it brakes for the platform. */
const CALLED = 190;
const BRAKES = 5;

/** Brings an empty train to whoever waits: it comes out of the tunnel and stops at their platform. */
export class Conductor {
  private bound: number | null = null;
  private readonly train: Vehicle;
  constructor(train: Vehicle) {
    this.train = train;
  }

  /** Sends for the train, if it is not already here or on its way. */
  call(stop: number) {
    const { train } = this;
    if (train.driven || this.bound === stop) return;
    const off = studsTo(middleOfTrain(train), stop);
    this.bound = stop;
    if (Math.abs(off) < CLOSE_ENOUGH || (off > 0 && off < CALLED)) return;
    const { path, spec } = train.rail!;
    const at = STOPS[stop]!.distance + spec.length / 2 - CALLED;
    train.rail!.train.distance = ((at % path.length) + path.length) % path.length;
    train.rail!.train.speed = 26;
  }

  /** Nobody is waiting any more. */
  forget() {
    this.bound = null;
  }

  /** Drives the empty train, `delta` seconds on. */
  step(world: WalkWorld, delta: number) {
    const { train } = this;
    const ride = train.rail!.train;
    if (this.bound !== null) {
      const left = studsTo(middleOfTrain(train), this.bound);
      if (left < 0.1) ride.speed = 0;
      else ride.speed = Math.max(0.8, Math.min(26, Math.sqrt(2 * BRAKES * left)));
    }
    // It rolls by itself: the drag of a train nobody drives is made up for each time.
    stepVehicle(world, train, IDLE, delta);
  }
}

/** Studs from the middle of a train to the middle of its front car, where the driver gets in. */
const FRONT = METRO_TRAIN.length / 2 - METRO_TRAIN.lengths[0]! / 2;

/** Where the stairs come out: in front of the roof over them, on the street. */
export const street = ({ x0, x1, z0 }: Square): Spot => ({
  x: (x0 + x1) / 2,
  z: z0 + STAIRS.front + 2.5,
});
/** Where they come out below: at the edge of the platform, where the front of the train stops. */
export const platform = (stop: number): Spot => {
  const { x, z, out } = STOPS[stop]!;
  // Trains run east along the northern platforms, and west along the southern ones.
  return { x: x - out * FRONT, z: z + out * 6.6 };
};

/** Studs down the stairs in the street, and up those below, to where they lead on. */
const [DOWN, UP] = [6.5, EXIT.deep - 2];
/** Where one comes out: on the other stairs, a few steps short of there and on the way out of them. */
export function landing(stop: number, to: 'street' | 'platform'): Destination {
  if (to === 'street') {
    const { square } = METRO_STOPS[stop]!;
    const [x, z] = [(square.x0 + square.x1) / 2, square.z0 + STAIRS.front - 4.5];
    const layer = CITY_LAYER - stairsDown(square, Math.floor(x), Math.floor(z));
    return { x, z, layer, yaw: 0 };
  }
  const { x, z: track, out } = STOPS[stop]!;
  const z = track + out * (BACK + 8.5);
  const { height } = underGround(Math.floor(x), Math.floor(z));
  return { x, z, layer: height, yaw: out > 0 ? Math.PI : 0 };
}

/** The stop whose stairs somebody has gone down, or up, far enough to be on the other side. */
export function throughStairs({ x, z }: Spot): { stop: number; to: 'street' | 'platform' } | null {
  if (isUnder(z)) {
    const beside = stopBeside(x, z);
    if (!beside || Math.abs(beside.along) > EXIT.half) return null;
    const out = Math.abs(z - STOPS[beside.index]!.z);
    return out > BACK + UP ? { stop: beside.index, to: 'street' } : null;
  }
  const stop = METRO_STOPS.findIndex(
    ({ square: { x0, x1, z0 } }) =>
      Math.abs(x - (x0 + x1) / 2) < STAIRS.half &&
      z > z0 + STAIRS.front - STAIRS.deep &&
      z < z0 + STAIRS.front - DOWN,
  );
  return stop < 0 ? null : { stop, to: 'platform' };
}

/** The stop somebody stands on the platform of. */
export function waitingAt({ x, z }: Spot): number | null {
  if (!isUnder(z)) return null;
  const beside = stopBeside(x, z);
  if (!beside || Math.abs(beside.along) > HALF) return null;
  const out = (z - STOPS[beside.index]!.z) * STOPS[beside.index]!.out;
  return out > 4 && out < BACK ? beside.index : null;
}
