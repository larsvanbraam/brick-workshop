/** Whether one piece's own fields are valid: its part, colour, grid position and turn. */
import { MAX_HEIGHT, YAW_ANGLES } from './assembly.ts';
import type { Brick } from './assembly.ts';
import { getWorldBounds, strungEnds } from './geometry.ts';
import { EPSILON } from './math.ts';
import { FACINGS, TILT_ANGLES } from './part-types.ts';
import type { Tilt } from './part-types.ts';
import { COLOR_IDS, PARTS_BY_ID, RUNTIME_PARTS, footprint, getPart } from './parts.ts';

const onGrid = (value: number, step: number) =>
  Math.abs(Math.round(value / step) * step - value) < EPSILON;

function isValidTilt(tilt: Tilt): boolean {
  return (
    typeof tilt === 'object' &&
    tilt !== null &&
    FACINGS.includes(tilt.toward) &&
    TILT_ANGLES.includes(tilt.angle) &&
    [tilt.y, tilt.at].every((value) => Number.isFinite(value) && value >= 0) &&
    onGrid(tilt.y, 0.25) &&
    onGrid(tilt.at, 0.5) &&
    Object.keys(tilt).length === 4
  );
}

/**
 * Whether a strung part's far end is a cell on the grid, upright and unturned, its cord no
 * longer than the part's, and the ends at least a stud apart across the board.
 */
function isValidStrung(brick: Brick): boolean {
  const end = brick.strung;
  if (
    typeof end !== 'object' ||
    end === null ||
    Object.keys(end).length !== 3 ||
    !getPart(brick.partId).flexible ||
    brick.rotation !== 0 ||
    brick.facing ||
    brick.tilt ||
    brick.upsideDown ||
    ![end.x, end.y, end.z].every((value) => Number.isFinite(value) && value >= 0) ||
    !onGrid(end.x, 0.5) ||
    !onGrid(end.y, 0.5) ||
    !onGrid(end.z, 0.5)
  )
    return false;
  const [a, b] = strungEnds(brick);
  const across = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const length = (getPart(brick.partId).width - 1) * 20;
  return across >= 20 - EPSILON && Math.hypot(across, b[1] - a[1]) <= length + EPSILON;
}

/** A yaw is a listed angle, on a part that can turn, standing level and whole. */
function isValidYaw(brick: Brick): boolean {
  return (
    YAW_ANGLES.includes(brick.yaw!) &&
    !!getPart(brick.partId).yawable &&
    !brick.facing &&
    !brick.tilt &&
    !brick.strung &&
    !brick.upsideDown
  );
}

export function isValid(brick: Brick, buildArea: number): boolean {
  // Upright pieces sit on the half-stud grid; recessed studs and 0.4 stud plates put a mounted
  // piece's coordinate along the facing on 0.1 stud steps, and a half-stud offset on a jumper
  // puts its height on quarter-plate steps.
  const step = (axis: 'x' | 'z') => (brick.facing?.endsWith(axis) ? 0.1 : 0.5);
  if (
    !brick.id.trim() ||
    (!PARTS_BY_ID.has(brick.partId) && !RUNTIME_PARTS.has(brick.partId)) ||
    !COLOR_IDS.has(brick.color) ||
    ![0, 90, 180, 270].includes(brick.rotation) ||
    (brick.facing !== undefined && !FACINGS.includes(brick.facing)) ||
    (brick.tilt !== undefined && (!!brick.facing || !isValidTilt(brick.tilt))) ||
    (brick.strung !== undefined && !isValidStrung(brick)) ||
    (brick.yaw !== undefined && !isValidYaw(brick)) ||
    (brick.upsideDown !== undefined &&
      (brick.upsideDown !== true ||
        !!brick.facing ||
        !!brick.tilt ||
        !getPart(brick.partId).flippable)) ||
    ![brick.x, brick.y, brick.z].every(
      (value, axis) => Number.isFinite(value) && (value >= 0 || (!!brick.yaw && axis !== 1)),
    ) ||
    !onGrid(brick.x, brick.yaw || getPart(brick.partId).yawable ? 0.01 : step('x')) ||
    !onGrid(brick.y, brick.facing ? 0.25 : 0.5) ||
    !onGrid(brick.z, brick.yaw || getPart(brick.partId).yawable ? 0.01 : step('z'))
  )
    return false;
  if (brick.tilt || brick.strung || brick.yaw || getPart(brick.partId).bodies) {
    const bounds = getWorldBounds(brick);
    return (
      bounds.minX >= -EPSILON &&
      bounds.minZ >= -EPSILON &&
      bounds.minY >= -EPSILON &&
      bounds.maxX <= buildArea + EPSILON &&
      bounds.maxZ <= buildArea + EPSILON &&
      bounds.maxY <= MAX_HEIGHT
    );
  }
  const size = footprint(brick);
  return (
    brick.x + size.width <= buildArea + EPSILON &&
    brick.z + size.depth <= buildArea + EPSILON &&
    brick.y + size.height <= MAX_HEIGHT
  );
}
