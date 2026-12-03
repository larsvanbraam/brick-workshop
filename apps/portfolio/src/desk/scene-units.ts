import { Box3, Vector3 } from 'three';
import { PLATE_HEIGHT, createExampleAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { RETRO_DESK_ANCHORS, RETRO_DESK_BOARD } from '@brick-workshop/engine/examples/retro-desk';
import type { DeskBox } from '@brick-workshop/engine/examples/retro-desk';

export const BOARD = RETRO_DESK_BOARD;
export const ANCHORS = RETRO_DESK_ANCHORS;
export type { DeskBox };

/** The desk: the engine's `retro-desk` example, built and checked by its registry. */
export const DESK_ASSEMBLY = createExampleAssembly('retro-desk');
export const DESK_BRICKS: readonly Brick[] = DESK_ASSEMBLY.bricks;

/**
 * A grid box in scene units. The scene centres the board on the origin and turns LDraw half round,
 * so grid z runs against scene z: the desk's front (low grid z) faces +z.
 */
export function sceneBox(box: DeskBox) {
  return new Box3(
    new Vector3(box.x[0] - BOARD / 2, box.y[0] * PLATE_HEIGHT, BOARD / 2 - box.z[1]),
    new Vector3(box.x[1] - BOARD / 2, box.y[1] * PLATE_HEIGHT, BOARD / 2 - box.z[0]),
  );
}

/** A grid point (studs, plates, studs) in scene units. */
export function scenePoint(x: number, y: number, z: number) {
  return new Vector3(x - BOARD / 2, y * PLATE_HEIGHT, BOARD / 2 - z);
}

/** How many of the desk's pieces lie inside a grid box. */
export function piecesIn(box: DeskBox) {
  return DESK_BRICKS.filter(
    (brick) =>
      brick.x >= box.x[0] &&
      brick.x < box.x[1] &&
      brick.y >= box.y[0] &&
      brick.y < box.y[1] &&
      brick.z >= box.z[0] &&
      brick.z < box.z[1],
  ).length;
}
