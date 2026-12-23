import type { Road } from '../map/map.ts';
import type { Nearest } from './roads.ts';

/**
 * The ways through under Brickami's bridges: a row of arches where the road is at its highest, wide
 * enough for a boat, and a low one at either end that is mostly for looks.
 */

/** The water's surface, in brick layers. */
const SEA = 3;
/** Studs across an arch, and between the middles of two: what is left is the pier. */
export const ARCH_WIDTH = 28;
const PITCH = 36;
/** The low arches: how far out their middle is from the last big one's, and half their width. */
const LOW = { out: 28, half: 8 } as const;

const lengths = new Map<Road, number>();
function lengthOf(road: Road) {
  let length = lengths.get(road);
  if (length === undefined) {
    length = 0;
    for (let i = 0; i + 1 < road.points.length; i++) {
      const [[ax, az], [bx, bz]] = [road.points[i]!, road.points[i + 1]!];
      length += Math.hypot(bx - ax, bz - az);
    }
    lengths.set(road, length);
  }
  return length;
}

/** How many big arches a bridge has. Its road rises over two pieces at each end, and is level between. */
function countOf(road: Road) {
  const pieces = road.points.length - 1;
  const level = (lengthOf(road) / pieces) * (pieces - 4 + 0.5);
  return Math.floor((level + PITCH - ARCH_WIDTH) / PITCH);
}

/** Studs along a bridge to the middle of each of its big arches. */
export function archMiddles(road: Road): number[] {
  const count = countOf(road);
  return Array.from(
    { length: count },
    (_, i) => lengthOf(road) / 2 + (i - (count - 1) / 2) * PITCH,
  );
}

/** The layers left open under a bridge at a spot on it, or null in a pier or past the arches. */
export function archUnder({ road, along }: Pick<Nearest, 'road' | 'along'>) {
  if (!road.bridge) return null;
  const count = countOf(road);
  const out = Math.abs(along - lengthOf(road) / 2);
  const last = ((count - 1) / 2) * PITCH;
  const low = Math.abs(out - last - LOW.out);
  if (low < LOW.half) return { from: SEA, to: SEA + (low < LOW.half - 2 ? 3 : 2) };
  if (out > last + ARCH_WIDTH / 2) return null;
  // Off the nearest big arch's middle: its crown first, stepping down to the piers.
  const shifted = out + last;
  const off = Math.abs(shifted - Math.round(shifted / PITCH) * PITCH);
  if (off >= ARCH_WIDTH / 2) return null;
  return { from: SEA, to: SEA + (off < 11 ? 4 : off < 13 ? 3 : 2) };
}
