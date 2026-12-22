import { traceTrack } from '@brick-workshop/engine';
import type { Brick, TrackPath } from '@brick-workshop/engine';
import { layTrack } from '@brick-workshop/engine/examples/layout';
import type { Biome } from '@brick-workshop/game/world/terrain.ts';

/**
 * Where the Brickami Metro runs. The city's ground is only four bricks deep, so its tunnels are not
 * really under it: they lie far south of the map, one loop with the stations on its two long sides,
 * and the stairs in the street lead there. In world studs; a train going forward runs west to east
 * along the north side (+x) and back along the south side.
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
/** The way out in the back wall: half its width, and how far its stairs go. */
export const EXIT = { half: 3, deep: 10 } as const;

let built: { bricks: Brick[]; path: TrackPath } | null = null;
/** The track's pieces and the path along them. Worked out once. */
export function metroLine() {
  if (built) return built;
  const bricks: Brick[] = [];
  const side = 'S'.repeat(SIDE / 16);
  layTrack(
    (partId, color, x, y, z, rotation = 0, options) => {
      const yaw = options?.yaw;
      bricks.push({
        id: `rail-${bricks.length}`,
        partId,
        color,
        x,
        y,
        z,
        rotation,
        ...(yaw ? { yaw } : {}),
      });
    },
    72,
    // A plate over the bed, whose tiles go under it.
    { x: WEST, z: NORTH, y: BED * 3 + 1, angle: 0 },
    `${side}${'R'.repeat(8)}${side}${'R'.repeat(8)}`,
  );
  built = { bricks, path: traceTrack({ bricks }) };
  return built;
}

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
    distance: north ? along : SIDE + Math.PI * RADIUS + along,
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
    if (along < HALF + 15 && u < BACK + EXIT.deep + 3) return { height: TOP, biome: 'road' };
  }
  if (u > -EDGE - 6 && u < EDGE + 6) return { height: TOP, biome: 'road' };
  return { height: 1, biome: 'road' };
}

/** How far along the line a spot underground is, near enough. */
export function alongLine(x: number, z: number) {
  const middle = (NORTH + SOUTH) / 2;
  if (x > EAST) return SIDE + Math.atan2(x - EAST, middle - z) * RADIUS;
  if (x < WEST) return SIDE * 2 + Math.PI * RADIUS + Math.atan2(WEST - x, z - middle) * RADIUS;
  return z < middle ? x - WEST : SIDE + Math.PI * RADIUS + (EAST - x);
}

/** Which two stops a distance along the line lies between, and how far from the one to the other. */
export function betweenStops(distance: number): { from: number; to: number; share: number } {
  const { length } = metroLine().path;
  const at = ((distance % length) + length) % length;
  let from = STOPS.findLastIndex((stop) => stop.distance <= at);
  if (from < 0) from = STOPS.length - 1;
  const to = (from + 1) % STOPS.length;
  const gap = (STOPS[to]!.distance - STOPS[from]!.distance + length) % length;
  return { from, to, share: ((at - STOPS[from]!.distance + length) % length) / gap };
}
