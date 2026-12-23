import { ROADS, ROAD_WIDTH } from '../map/map.ts';
import { JUNCTIONS, nearestRoad, roadLength } from './roads.ts';

/**
 * Traffic lights, wherever four streets meet: which junctions have them, where their zebra crossings
 * and stop lines are painted, and what each shows at any moment. The road, the traffic, the people
 * waiting to cross and the lamps themselves all go by this.
 */

/** From a junction's middle, in studs: the zebra crossing, and the line cars stop at. */
const ZEBRA = { from: 8.5, to: 11.5 } as const;
export const STOP_LINE = 13;
/** Where the post stands: beside the stop line, on the pavement at the driver's right. */
const POST = { along: 12.5, aside: ROAD_WIDTH / 2 + 1.5 } as const;
/** Seconds of green, of amber, and of red all round before the other way gets its turn. */
const TIMES = { green: 9, amber: 2, clear: 2 } as const;
const TURN = TIMES.green + TIMES.amber + TIMES.clear;
const CYCLE = TURN * 2;

/** The signals' clock, in seconds: one for everything on the page. */
export const signalTime = () => performance.now() / 1000;

export type Light = 'green' | 'amber' | 'red';

/** One street coming into a junction with lights. */
export interface Approach {
  /** Unit vector from the junction out along the street, in world studs. */
  dx: number;
  dz: number;
  /** Which of the two turns it goes in: streets across from each other go together. */
  phase: 0 | 1;
}

export interface Signal {
  id: number;
  x: number;
  z: number;
  approaches: readonly Approach[];
}

/** The middle of an approach's post. */
function postSpot(at: { x: number; z: number }, { dx, dz }: { dx: number; dz: number }) {
  // Coming in along -d, the driver's right is (-dz, dx), as `laneSpot` has it.
  return {
    x: Math.floor(at.x + dx * POST.along - dz * POST.aside) + 0.5,
    z: Math.floor(at.z + dz * POST.along + dx * POST.aside) + 0.5,
  };
}

const streetEnds = new Set(
  ROADS.filter((road) => road.street).flatMap((road) =>
    road.points.map(([x, z]) => `${Math.round(x)},${Math.round(z)}`),
  ),
);

export const SIGNALS: readonly Signal[] = JUNCTIONS.flatMap(({ id, x, z, next }) => {
  if (next.length !== 4 || !streetEnds.has(`${Math.round(x)},${Math.round(z)}`)) return [];
  if (next.some((to) => roadLength(id, to) < STOP_LINE + 3)) return [];
  const ways = next.map((to) => {
    const length = roadLength(id, to);
    return { dx: (JUNCTIONS[to]!.x - x) / length, dz: (JUNCTIONS[to]!.z - z) / length };
  });
  // Streets nearly in line with the first go with it.
  const inLine = ways.map((way) => Math.abs(way.dx * ways[0]!.dx + way.dz * ways[0]!.dz) > 0.7);
  if (inLine.filter(Boolean).length !== 2) return [];
  // Where streets meet at a sharp angle, a post would stand on the next one.
  const clear = ways.every((way) => {
    const post = postSpot({ x, z }, way);
    return (nearestRoad(post.x - 0.5, post.z - 0.5)?.distance ?? Infinity) > ROAD_WIDTH / 2 + 0.6;
  });
  if (!clear) return [];
  return [{ id, x, z, approaches: ways.map((way, i) => ({ ...way, phase: inLine[i] ? 0 : 1 })) }];
});

const CELL = 32;
const cells = new Map<string, Signal[]>();
for (const signal of SIGNALS)
  for (let cz = -1; cz <= 1; cz++)
    for (let cx = -1; cx <= 1; cx++) {
      const key = `${Math.floor(signal.x / CELL) + cx},${Math.floor(signal.z / CELL) + cz}`;
      cells.set(key, [...(cells.get(key) ?? []), signal]);
    }
const near = (x: number, z: number) =>
  cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? [];

/** What a street's lights show at a time, in seconds. */
export function lightAt({ id }: Signal, { phase }: Approach, time: number): Light {
  // Junctions take turns too, so the city does not stop and go as one.
  const at = (((time + id * 5) % CYCLE) + CYCLE) % CYCLE;
  const own = at - phase * TURN;
  if (own < 0 || own >= TIMES.green + TIMES.amber) return 'red';
  return own < TIMES.green ? 'green' : 'amber';
}

/** The approach whose road a spot is on, and how far out along it, if it is by a signal. */
function approachAt(x: number, z: number) {
  for (const signal of near(x, z))
    for (const approach of signal.approaches) {
      const [px, pz] = [x - signal.x, z - signal.z];
      const along = px * approach.dx + pz * approach.dz;
      const across = px * approach.dz - pz * approach.dx;
      if (along > ZEBRA.from && along < STOP_LINE + 1 && Math.abs(across) < ROAD_WIDTH / 2)
        return { signal, approach, along, across };
    }
  return null;
}

/** The paint a stud of road by a junction gets: zebra stripes, the stop line, or none of its own. */
export function signalPaint(x: number, z: number): { paint?: number } | null {
  const spot = approachAt(x + 0.5, z + 0.5);
  if (!spot) return null;
  const { along, across } = spot;
  if (along < ZEBRA.to) return Math.floor(across + 100) % 2 ? { paint: 15 } : {};
  // Only the lane coming in has a line (see `laneSpot` for which side that is).
  return along >= STOP_LINE && across < 0 ? { paint: 15 } : {};
}

/** Whether a stud is on a zebra crossing, and if so whether its traffic is stopped. */
export function crossingAt(x: number, z: number, time: number): 'walk' | 'wait' | null {
  const spot = approachAt(x, z);
  if (!spot || spot.along >= ZEBRA.to) return null;
  return lightAt(spot.signal, spot.approach, time) === 'red' ? 'walk' : 'wait';
}

/**
 * The lights facing someone driving along (hx, hz), a unit vector, and the studs from them to the
 * stop line; null when there are none just ahead.
 */
export function lightsAhead(x: number, z: number, hx: number, hz: number, time: number) {
  for (const signal of near(x, z))
    for (const approach of signal.approaches) {
      const [px, pz] = [x - signal.x, z - signal.z];
      const along = px * approach.dx + pz * approach.dz;
      const across = px * approach.dz - pz * approach.dx;
      if (along < STOP_LINE || along > STOP_LINE + 25 || Math.abs(across) > ROAD_WIDTH / 2)
        continue;
      if (hx * approach.dx + hz * approach.dz > -0.7) continue;
      return { light: lightAt(signal, approach, time), distance: along - STOP_LINE };
    }
  return null;
}

export interface Post {
  id: string;
  signal: Signal;
  approach: Approach;
  /** The middle of the post, in world studs. */
  x: number;
  z: number;
}

/** A post for every approach. */
export const POSTS: readonly Post[] = SIGNALS.flatMap((signal) =>
  signal.approaches.map((approach, index) => ({
    id: `signal${signal.id * 4 + index}`,
    signal,
    approach,
    ...postSpot(signal, approach),
  })),
);

/** Plates from a post's foot to the middle of each lamp, red on top. */
export const LAMP_PLATES: Readonly<Record<Light, number>> = { red: 25.5, amber: 22.5, green: 19.5 };
