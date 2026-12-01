/** Moving and turning groups of pieces together, as copy and paste does. */
import { FACINGS } from './part-types.ts';
import type { Facing, Rotation } from './part-types.ts';
import type { Brick } from './assembly.ts';
import { footprint } from './parts.ts';

/** Keeps coordinates on their grid (0.01 stud at the finest) despite float error. */
const snap = (value: number) => Math.round(value * 1e4) / 1e4 + 0;

/**
 * Rounds halves to the even neighbour. A group whose width and depth differ in parity has its
 * middle land half a stud off the grid each turn; rounding those halves this way, rather than up,
 * brings it back to where it started after four turns.
 */
function roundHalfEven(value: number) {
  const floor = Math.floor(value);
  if (Math.abs(value - floor - 0.5) > 1e-6) return Math.round(value);
  return floor % 2 === 0 ? floor : floor + 1;
}

const nextFacing = (facing: Facing) => FACINGS[(FACINGS.indexOf(facing) + 1) % 4];

/** The min corner and far corner of the cells the pieces take up, in studs. */
export function getBricksBounds(bricks: readonly Brick[]) {
  let minX = Infinity;
  let minZ = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  let maxY = -Infinity;
  for (const brick of bricks) {
    const size = footprint(brick);
    minX = Math.min(minX, brick.x);
    minZ = Math.min(minZ, brick.z);
    minY = Math.min(minY, brick.y);
    maxX = Math.max(maxX, brick.x + size.width);
    maxZ = Math.max(maxZ, brick.z + size.depth);
    maxY = Math.max(maxY, brick.y + size.height);
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

/** The pieces moved by whole or part studs and plates, with their hinge lines and cord ends. */
export function translateBricks(
  bricks: readonly Brick[],
  dx: number,
  dy: number,
  dz: number,
): Brick[] {
  return bricks.map((brick) => {
    const moved: Brick = {
      ...brick,
      x: snap(brick.x + dx),
      y: snap(brick.y + dy),
      z: snap(brick.z + dz),
    };
    if (brick.tilt)
      moved.tilt = {
        ...brick.tilt,
        y: snap(brick.tilt.y + dy),
        at: snap(brick.tilt.at + (brick.tilt.toward.endsWith('x') ? dx : dz)),
      };
    if (brick.strung)
      moved.strung = {
        x: snap(brick.strung.x + dx),
        y: snap(brick.strung.y + dy),
        z: snap(brick.strung.z + dz),
      };
    return moved;
  });
}

/** One quarter turn about the vertical through (px, pz), in the sense rotation counts. */
function quarterTurn(brick: Brick, px: number, pz: number): Brick {
  // Rotation 90 turns a part's -z side to face -x: (x, z) about the pivot goes to (z, -x).
  const turnPoint = (x: number, z: number) => ({ x: px + (z - pz), z: pz - (x - px) });
  const size = footprint(brick);
  const centre = turnPoint(brick.x + size.width / 2, brick.z + size.depth / 2);
  const turned: Brick = { ...brick };
  // A piece on its side spins about its facing, so turning the group turns only the facing; a
  // strung part keeps rotation 0 and follows its cord.
  if (brick.facing) turned.facing = nextFacing(brick.facing);
  else if (!brick.strung) turned.rotation = ((brick.rotation + 90) % 360) as Rotation;
  if (brick.tilt) {
    const line = brick.tilt.toward.endsWith('x')
      ? turnPoint(brick.tilt.at, pz).z
      : turnPoint(px, brick.tilt.at).x;
    turned.tilt = { ...brick.tilt, toward: nextFacing(brick.tilt.toward), at: line };
  }
  if (brick.strung) {
    const end = turnPoint(brick.strung.x + 0.5, brick.strung.z + 0.5);
    turned.strung = { x: end.x - 0.5, y: brick.strung.y, z: end.z - 0.5 };
  }
  const next = footprint(turned);
  turned.x = centre.x - next.width / 2;
  turned.z = centre.z - next.depth / 2;
  return turned;
}

/**
 * The pieces turned together by quarter turns about the vertical, in the sense `rotation` counts,
 * so they keep their connections. About a given pivot (in studs), or else in place: about the
 * group's middle, moved by whole studs so they stay on the stud grid.
 */
export function turnBricks(
  bricks: readonly Brick[],
  turns: number,
  pivot?: { x: number; z: number },
): Brick[] {
  const steps = ((Math.round(turns) % 4) + 4) % 4;
  if (!bricks.length || !steps) return [...bricks];
  const before = getBricksBounds(bricks);
  const px = pivot?.x ?? 0;
  const pz = pivot?.z ?? 0;
  let turned = [...bricks];
  for (let step = 0; step < steps; step += 1)
    turned = turned.map((brick) => quarterTurn(brick, px, pz));
  if (pivot) return translateBricks(turned, 0, 0, 0);
  const after = getBricksBounds(turned);
  const middle = (min: number, max: number) => (min + max) / 2;
  return translateBricks(
    turned,
    roundHalfEven(middle(before.minX, before.maxX) - middle(after.minX, after.maxX)),
    0,
    roundHalfEven(middle(before.minZ, before.maxZ) - middle(after.minZ, after.maxZ)),
  );
}
