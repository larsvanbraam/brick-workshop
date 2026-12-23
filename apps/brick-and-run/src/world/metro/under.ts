import { traceTrack } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { layTrack } from '@brick-workshop/engine/examples/layout';
import type { RailPath } from '@brick-workshop/vehicles/rail';
import type { Biome } from '@brick-workshop/game/world/terrain.ts';

/**
 * Where the Brickami Metro runs. The city's ground is only four bricks deep, so its tunnels are not
 * really under it: they lie far south of the map, one loop with the stations on its two long sides,
 * and the stairs in the street lead there. In world studs; a train going forward runs west to east
 * along the north side (+x) and back along the south side.
 *
 * Between two stops it comes up: there the path carries on over the city, by the bridge in
 * `viaduct.ts`, and then goes on underground where it left off.
 */

/** Everything south of this is underground. */
export const UNDER_Z = 3000;
export const isUnder = (z: number) => z > UNDER_Z;

/** The two long sides' tracks, and how far apart the stations on them are. */
const [WEST, NORTH] = [600, 3400];
const RADIUS = 40;
const SOUTH = NORTH + RADIUS * 2;
export const SPACING = 224;
export const STOP_COUNT = 8;
const SIDE = (STOP_COUNT / 2) * SPACING;
const EAST = WEST + SIDE;

/** Brick layers: the trackbed, the platforms, and the tops of the walls, where the roof lies. */
const BED = 2;
export const PLATFORM = 7;
const TOP = 14;
/** Studs from the middle of the track: to the bed's edge, to the platform's back, half its length. */
export const EDGE = 5;
export const BACK = 19;
export const HALF = 36;
/** The way out in the back wall: half its width, how far its stairs go, and the layer its roof is on. */
export const EXIT = { half: 4, deep: 14, roof: 20 } as const;

/** Where the line runs in the open: its middle, where it comes up and goes down, and its deck. */
export const DECK = 15;
export const RAILS = { z: 328, from: 1404, to: 780 } as const;
/**
 * The cutting into the mountain it comes out of: from where the deck meets the slope to the end of it,
 * with a lid from `lid` on, `roof` layers up.
 */
export const TUNNEL = { x0: 1364, lid: 1380, x1: 1410, roof: 26 } as const;
const OPEN = RAILS.from - RAILS.to;
/** The stop the train comes up after, and how far along the loop it does. */
const COMES_UP = 2;
const LEAVES = SPACING * (COMES_UP + 1);

/** How high the mountain is where the line is cut into it, or low enough to pass under the deck. */
export function cutting(x: number, z: number, height: number) {
  if (x >= TUNNEL.x1 || Math.abs(z + 0.5 - RAILS.z) > EDGE + 3) return height;
  if (x < TUNNEL.x0) return Math.min(height, DECK - 2);
  return Math.abs(z + 0.5 - RAILS.z) < EDGE + 1 ? DECK : height;
}

let built: { bricks: Brick[]; open: Brick[]; path: RailPath } | null = null;
/** The track's pieces, below and in the open, and the path along them all. Worked out once. */
export function metroLine() {
  if (built) return built;
  const bricks: Brick[] = [];
  const open: Brick[] = [];
  const side = 'S'.repeat(SIDE / 16);
  const into =
    (list: Brick[], name: string): Parameters<typeof layTrack>[0] =>
    (partId, color, x, y, z, rotation = 0, options) => {
      const yaw = options?.yaw;
      list.push({
        id: `${name}${list.length}`,
        partId,
        color,
        x,
        y,
        z,
        rotation,
        ...(yaw ? { yaw } : {}),
      });
    };
  layTrack(
    into(bricks, 'rail-'),
    72,
    // A plate over the bed, whose tiles go under it.
    { x: WEST, z: NORTH, y: BED * 3 + 1, angle: 0 },
    `${side}${'R'.repeat(8)}${side}${'R'.repeat(8)}`,
  );
  layTrack(
    into(open, 'rail-open'),
    72,
    { x: RAILS.from, z: RAILS.z, y: DECK * 3 + 1, angle: 180 },
    'S'.repeat(OPEN / 16),
  );
  const loop = traceTrack({ bricks });
  const path: RailPath = {
    length: loop.length + OPEN,
    closed: true,
    pointAt(distance) {
      const at = ((distance % path.length) + path.length) % path.length;
      if (at < LEAVES) return loop.pointAt(at);
      if (at >= LEAVES + OPEN) return loop.pointAt(at - OPEN);
      return { x: RAILS.from - (at - LEAVES), y: DECK * 3 + 1, z: RAILS.z, angle: 180 };
    },
  };
  built = { bricks, open, path };
  return built;
}

/** A distance along the loop, with the stretch in the open counted in. */
const overall = (loop: number) => (loop < LEAVES ? loop : loop + OPEN);

/** A stop's middle on the track, which way its platform lies, and how far along the line it is. */
export interface Stop {
  x: number;
  z: number;
  /** Toward the platform: north (-1) or south (1). */
  out: 1 | -1;
  distance: number;
}
export const STOPS: readonly Stop[] = Array.from({ length: STOP_COUNT }, (_, i): Stop => {
  const north = i < STOP_COUNT / 2;
  const along = SPACING / 2 + (i % (STOP_COUNT / 2)) * SPACING;
  return {
    x: north ? WEST + along : EAST - along,
    z: north ? NORTH : SOUTH,
    out: north ? -1 : 1,
    distance: overall(north ? along : SIDE + Math.PI * RADIUS + along),
  };
});

/** How far out from the middle of the track a spot is, away from the inside of the loop. */
function outward(x: number, z: number) {
  const middle = (NORTH + SOUTH) / 2;
  if (x < WEST) return Math.hypot(x - WEST, z - middle) - RADIUS;
  if (x > EAST) return Math.hypot(x - EAST, z - middle) - RADIUS;
  return Math.abs(z - middle) - RADIUS;
}

/** The stop whose platform is alongside a spot, if one is, and how far along it that is. */
export function stopBeside(x: number, z: number): { index: number; along: number } | null {
  const north = z < (NORTH + SOUTH) / 2;
  const index = STOPS.findIndex(
    (stop) => stop.out < 0 === north && Math.abs(x - stop.x) < SPACING / 2,
  );
  return index < 0 || x < WEST || x > EAST ? null : { index, along: x - STOPS[index]!.x };
}

export interface UnderGround {
  height: number;
  biome: Biome;
  paint?: number;
}

/** The ground of the metro: rock with the line, the platforms and the ways out cut into it. */
export function underGround(x: number, z: number): UnderGround {
  const u = outward(x + 0.5, z + 0.5);
  if (Math.abs(u) < EDGE) return { height: BED, biome: 'road', paint: 72 };
  const beside = u > 0 ? stopBeside(x + 0.5, z + 0.5) : null;
  if (beside) {
    const along = Math.abs(beside.along);
    if (along < HALF && u < BACK)
      return { height: PLATFORM, biome: 'pavement', paint: u < EDGE + 1 ? 14 : 19 };
    // Steps down to the track at either end, for whoever has to walk.
    if (along < HALF + 12 && u < EDGE + 4)
      return {
        height: Math.max(BED, PLATFORM - 1 - Math.floor((along - HALF) / 2)),
        biome: 'pavement',
        paint: 72,
      };
    if (along < EXIT.half && u >= BACK && u < BACK + EXIT.deep)
      return {
        height: PLATFORM + 1 + Math.floor((u - BACK) / 2),
        biome: 'pavement',
        paint: 71,
      };
    // Rock round the stairs, as high as the roof over them.
    if (along < EXIT.half + 4 && u >= BACK + 2 && u < BACK + EXIT.deep + 3)
      return { height: EXIT.roof, biome: 'road' };
    if (along < HALF + 15 && u < BACK + EXIT.deep + 3) return { height: TOP, biome: 'road' };
  }
  if (u > -EDGE - 6 && u < EDGE + 6) return { height: TOP, biome: 'road' };
  return { height: 1, biome: 'road' };
}

/** How far along the line a spot underground is, near enough. */
export function alongLine(x: number, z: number) {
  const middle = (NORTH + SOUTH) / 2;
  if (x > EAST) return overall(SIDE + Math.atan2(x - EAST, middle - z) * RADIUS);
  if (x < WEST)
    return overall(SIDE * 2 + Math.PI * RADIUS + Math.atan2(WEST - x, z - middle) * RADIUS);
  return overall(z < middle ? x - WEST : SIDE + Math.PI * RADIUS + (EAST - x));
}

/**
 * What a distance along the line, underground, lies between, and how far along those are: two stops, or
 * a stop and the bridge, which is no stop.
 */
export function betweenStops(distance: number) {
  const { length } = metroLine().path;
  const at = ((distance % length) + length) % length;
  const marks: { stop: number | null; at: number }[] = [
    ...STOPS.map((stop, index) => ({ stop: index, at: stop.distance })),
    { stop: null, at: LEAVES },
    { stop: null, at: LEAVES + OPEN },
  ].sort((a, b) => a.at - b.at);
  const next = marks.findIndex((mark) => mark.at > at);
  const last = marks.at(-1)!;
  // Round the end of the loop: the last stop is that far before the first.
  const from = next > 0 ? marks[next - 1]! : next ? last : { ...last, at: last.at - length };
  const to = next < 0 ? { ...marks[0]!, at: marks[0]!.at + length } : marks[next]!;
  return { from: from.stop, to: to.stop, start: from.at, end: to.at };
}
