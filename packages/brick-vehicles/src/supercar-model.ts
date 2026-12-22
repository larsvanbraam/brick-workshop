import { getLDrawTransform } from '@brick-workshop/engine';
import type { Brick, Rotation } from '@brick-workshop/engine';
import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Placement } from './models';

/**
 * A supercar, laid brick by brick: six studs wide and fifteen long, nose to -z. Its back is lower than
 * a town car's doors; arches bulge over the wheels, and the driver looks out over a raked screen.
 */

const [BLACK, DARK, GRILLE, SMOKE, LIGHT, TAIL] = [0, 72, 71, 40, 47, 36];

export function buildSupercar(paint: number): Omit<Brick, 'id'>[] {
  const pieces: Omit<Brick, 'id'>[] = [];
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => void pieces.push({ partId, color, x, y, z, rotation });
  // The floor: a splitter, a pan between the axles and a spine past the wheels to the diffuser.
  add('3795', BLACK, 0, 0, 0, 90);
  add('3020', DARK, 2, 0, 2);
  add('3032', DARK, 0, 0, 6, 90);
  add('3020', DARK, 2, 0, 10);
  add('3666', BLACK, 0, 0, 14, 90);
  for (const z of [2, 10]) add('3001', BLACK, 2, 1, z);
  // The nose: lamps in the corners, a grille between them, and a lip that curves up to the bonnet.
  for (const x of [0, 5]) add('3005', LIGHT, x, 1, 0);
  for (const x of [1, 3]) add('2877', GRILLE, x, 1, 0, 90);
  add('3009', paint, 0, 1, 1, 90);
  add('3795', BLACK, 0, 4, 0, 90);
  for (const x of [0, 2, 4]) add('15068', x === 2 ? BLACK : paint, x, 5, 0);
  // The deck over the front wheels, with a stripe down it, and an arch over each.
  add('3031', BLACK, 1, 4, 2);
  add('3032', paint, 0, 5, 2, 90);
  for (const x of [1, 4]) add('3069b', paint, x, 6, 2);
  add('3068b', BLACK, 2, 6, 2);
  for (const z of [2, 10]) for (const x of [0, 5]) add('93273', paint, x, 6, z);
  for (const x of [1, 2, 3, 4]) add('50950', SMOKE, x, 6, 4);
  // The doors, with an intake behind each.
  for (const x of [0, 5]) {
    add('3010', paint, x, 1, 6);
    add('3004', paint, x, 4, 6);
    add('2877', BLACK, x, 4, 8);
  }
  // Behind the seat: an engine under louvres between two buttresses.
  add('3031', BLACK, 1, 4, 10);
  add('3032', paint, 0, 5, 10, 90);
  for (const x of [1, 4]) add('61678', paint, x, 6, 10, 180);
  add('3004', BLACK, 2, 6, 10, 90);
  add('3004', DARK, 2, 6, 11, 90);
  for (const z of [12, 13]) add('2412b', DARK, 2, 6, z, 90);
  // The tail: lights across it, and a wing.
  for (const x of [0, 4]) add('3004', TAIL, x, 1, 14, 90);
  add('2877', DARK, 2, 1, 14, 90);
  addRun(add, 'plate', BLACK, 'x', 0, 4, 14, 6);
  addRun(add, 'plate', paint, 'x', 0, 5, 14, 6);
  for (const x of [1, 4]) add('3005', BLACK, x, 6, 14);
  addRun(add, 'plate', paint, 'x', 0, 9, 14, 6);
  addRun(add, 'tile', BLACK, 'x', 0, 10, 14, 6);
  return pieces;
}

/** Studs from the build's corner to halfway between the axles, and how far it is off the ground. */
const MIDDLE = { x: 3, z: 8 } as const;
const CLEARANCE = 20;

/** The supercar's bricks as a vehicle's model has them, about its middle and over its wheels. */
export const supercarPlacements = (paint: number): Placement[] =>
  buildSupercar(paint).map((piece) => {
    const { x, y, z, matrix } = getLDrawTransform({ ...piece, id: 'supercar' });
    return {
      part: piece.partId,
      color: piece.color,
      at: [x - MIDDLE.x * 20, y - CLEARANCE, z - MIDDLE.z * 20],
      turn: matrix,
    };
  });
