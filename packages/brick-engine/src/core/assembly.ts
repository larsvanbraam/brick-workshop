/** Bricks, assemblies and the build area. */
import { getWorldBounds } from './geometry.ts';
import type { Facing, Rotation, Tilt } from './part-types.ts';

export interface Brick {
  id: string;
  partId: string;
  color: number;
  x: number;
  y: number;
  z: number;
  rotation: Rotation;
  /**
   * Mounted on its side: the part's top points this way and its underside sits on side studs
   * pointing the same way. Rotation then spins it about that direction; at 0 its width runs
   * level and its depth stands up. x/z stay the min corner, so the coordinate along the facing
   * is in 0.1 stud (2 LDU) steps.
   */
  facing?: Facing;
  /**
   * Tipped about a hinge line, carried by a hinge top (`3938`) or by pieces stacked on one with
   * the same tilt. x, y, z and rotation place it as if upright; the tilt then turns it.
   */
  tilt?: Tilt;
  /**
   * Fitted upside down, turned half round about its width through the middle of its cells, so
   * it keeps its cells. Only parts that declare `flippable` can be, such as a casement pane,
   * which hangs this way at the far end of its frame. Left out when false.
   */
  upsideDown?: true;
  /**
   * A flexible part strung from its first end stud, whose cell x, y and z give, to its last end
   * stud at this cell. The cord runs straight between them, so the ends may sit at different
   * heights and in any direction, as long as they are no further apart than the cord's length.
   * Rotation stays 0.
   */
  strung?: StrungEnd;
  /**
   * Turned further about the vertical through the middle of its cells, on top of `rotation`, by one
   * of YAW_ANGLES degrees in the same sense. Only parts that declare `yawable` can be. x and z
   * stay the min corner of the cells as if it were not turned, but on a 0.01 stud grid, and it
   * stands on the ground or on the top of something that lies under any part of its turned body.
   * Left out when 0.
   */
  yaw?: number;
}

/**
 * The angles a yawed piece can take, in degrees on top of its quarter turn: every 11.25, the half
 * of a curved section's turn, which is where its ends lie off the line of its chord.
 */
export const YAW_ANGLES: readonly number[] = Object.freeze([
  11.25, 22.5, 33.75, 45, 56.25, 67.5, 78.75,
]);

/** The cell a strung part's far end stud sits in: its min corner, studs and plates. */
export interface StrungEnd {
  x: number;
  y: number;
  z: number;
}

export interface Assembly {
  name: string;
  bricks: readonly Brick[];
  buildArea?: number;
}

export interface Issue {
  brickId: string;
  code: 'invalid' | 'collision' | 'unsupported';
  message: string;
}

export type PlacementResult = { ok: true; assembly: Assembly } | { ok: false; issues: Issue[] };

/** The 9V switches, which share the track's straight route. */
export const SWITCH_TRACKS: readonly string[] = ['75541-f1', '75541-f2', '75542-f1', '75542-f2'];

export const BUILD_AREA = 16;

export const MAX_BUILD_AREA = 128;

export const MAX_HEIGHT = 384;

/** Most pieces in one assembly: imports, Claude builds and model conversions. */
export const MAX_PIECES = 50000;

export const PLATE_HEIGHT = 0.4;

export function getBuildArea(assembly: Assembly): number {
  return assembly.buildArea ?? BUILD_AREA;
}

/**
 * Moves the build onto a board of another size, keeping it centred where the pieces allow.
 * Returns null when the size is out of range or the pieces don't fit on the smaller board.
 */
export function resizeBuildArea(assembly: Assembly, size: number): Assembly | null {
  if (!Number.isInteger(size) || size < BUILD_AREA || size > MAX_BUILD_AREA) return null;
  const centred = Math.floor((size - getBuildArea(assembly)) / 2);
  // Whole-stud shifts keep every piece on the same studs relative to its neighbours.
  const shift = (low: number, high: number) => {
    const min = Math.ceil(-low);
    const max = Math.floor(size - high);
    return min > max ? null : Math.min(max, Math.max(min, centred));
  };
  let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const brick of assembly.bricks) {
    const bounds = getWorldBounds(brick);
    minX = Math.min(minX, bounds.minX);
    maxX = Math.max(maxX, bounds.maxX);
    minZ = Math.min(minZ, bounds.minZ);
    maxZ = Math.max(maxZ, bounds.maxZ);
  }
  const dx = assembly.bricks.length ? shift(minX, maxX) : 0;
  const dz = assembly.bricks.length ? shift(minZ, maxZ) : 0;
  if (dx === null || dz === null) return null;
  const { buildArea: _, ...rest } = assembly;
  return {
    ...rest,
    ...(size === BUILD_AREA ? {} : { buildArea: size }),
    bricks: assembly.bricks.map((brick) => ({
      ...brick,
      x: brick.x + dx,
      z: brick.z + dz,
      ...(brick.tilt
        ? {
            tilt: {
              ...brick.tilt,
              at: brick.tilt.at + (brick.tilt.toward.endsWith('z') ? dz : dx),
            },
          }
        : {}),
      ...(brick.strung
        ? { strung: { ...brick.strung, x: brick.strung.x + dx, z: brick.strung.z + dz } }
        : {}),
    })),
  };
}
