import { getLDrawTransform } from '@brick-workshop/engine';
import type { Brick, Rotation } from '@brick-workshop/engine';
import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Placement } from './models';

/**
 * Two boats, laid brick by brick with their noses to -z and their keels on the ground: a speedboat
 * with a pointed bow and an outboard, and a jet ski. Both sit in the water by their draught.
 */

const [BLACK, WHITE, WOOD, DARK, GREY] = [0, 15, 84, 72, 71];

type Pieces = Omit<Brick, 'id'>[];
const adder =
  (pieces: Pieces) =>
  (partId: string, color: number, x: number, y: number, z: number, rotation: Rotation = 0) =>
    void pieces.push({ partId, color, x, y, z, rotation });

/** The hull's courses over its dark bottom, a plate each: a white line under the rail. */
const courses = (paint: number) => [paint, paint, WHITE, paint].entries();

/** Six studs wide and twelve long, with an outboard behind that. */
export function buildSpeedboat(paint: number): Pieces {
  const pieces: Pieces = [];
  const add = adder(pieces);
  // A dark bottom, short of the bow, which rides over the water plate on plate.
  for (const z of [4, 6, 8, 10]) add('3795', DARK, 0, 0, z, 90);
  // The cockpit's floor, clear of the water.
  add('3031', GREY, 1, 1, 7);
  for (const [y, color] of courses(paint)) {
    add('50303', color, 0, y + 1, 0);
    // The cockpit's sides and the transom, each course the other way at the corners.
    const turn = y % 2;
    for (const x of [0, 5]) addRun(add, 'plate', color, 'z', x, y + 1, 7, 5 - turn);
    addRun(add, 'plate', color, 'x', 1 - turn, y + 1, 11, 4 + 2 * turn);
  }
  for (const x of [0, 5]) addRun(add, 'tile', WOOD, 'z', x, 5, 7, 5);
  // The foredeck: a hood that rises to the screen, and wood either side of it.
  add('93606', paint, 2, 5, 1);
  for (const x of [1, 4]) add('2431', WOOD, x, 5, 3);
  // A red light to port and a green one to starboard.
  add('98138', 36, 4, 5, 2);
  add('98138', 34, 1, 5, 2);
  // The outboard, on a bracket over the transom.
  add('3021', BLACK, 2, 5, 11);
  for (const y of [0, 1]) add('3023b', BLACK, 2, y, 13, 90);
  add('3004', BLACK, 2, 2, 13, 90);
  add('3022', BLACK, 2, 6, 12);
  add('3022', WHITE, 2, 7, 12);
  add('15068', BLACK, 2, 8, 12, 180);
  return pieces;
}

/** Four studs wide and eight long, to sit astride: a hood, a saddle and not much else. */
export function buildJetski(paint: number): Pieces {
  const pieces: Pieces = [];
  const add = adder(pieces);
  add('51739', DARK, 0, 0, 0);
  add('3031', DARK, 0, 0, 2);
  add('3020', DARK, 0, 0, 6, 90);
  add('51739', WHITE, 0, 1, 0);
  add('3020', WHITE, 0, 1, 2, 90);
  add('3031', WHITE, 0, 1, 4);
  // The hood, a curved guard along either side, and the saddle between them.
  add('24309', paint, 1, 2, 0);
  for (const x of [0, 3]) add('93273', paint, x, 2, 2);
  add('3068b', BLACK, 1, 2, 3);
  add('3069b', BLACK, 1, 2, 5, 90);
  add('15068', BLACK, 1, 2, 6, 180);
  for (const x of [0, 3]) add('3069b', paint, x, 2, 6);
  return pieces;
}

const placements = (pieces: Pieces, middle: { x: number; z: number }): Placement[] =>
  pieces.map((piece) => {
    const { x, y, z, matrix } = getLDrawTransform({ ...piece, id: 'boat' });
    return {
      part: piece.partId,
      color: piece.color,
      at: [x - middle.x * 20, y, z - middle.z * 20],
      turn: matrix,
    };
  });

/** The boats' bricks as a vehicle's model has them, about the middle of the hull. */
export const speedboatPlacements = (paint: number) =>
  placements(buildSpeedboat(paint), { x: 3, z: 7 });
export const jetskiPlacements = (paint: number) => placements(buildJetski(paint), { x: 2, z: 4 });
