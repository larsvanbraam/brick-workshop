import { getLDrawTransform } from '@brick-workshop/engine';
import type { Brick, Rotation } from '@brick-workshop/engine';
import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Placement } from './models';

/**
 * An ambulance, laid brick by brick: a cab with a tall window and open sides, a white box behind it
 * with a red band round it, and lights on the roof. Nose to -z, six studs wide and fifteen long.
 */

const [BLACK, WHITE, RED, DARK, GREY] = [0, 15, 4, 72, 71];
const [CLEAR, SMOKE, BLUE_LIGHT, RED_LIGHT] = [47, 40, 33, 36];

export function buildAmbulance(): Omit<Brick, 'id'>[] {
  const pieces: Omit<Brick, 'id'>[] = [];
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => void pieces.push({ partId, color, x, y, z, rotation });
  // The floor, narrow past the wheels.
  add('3795', BLACK, 0, 0, 0, 90);
  add('3020', DARK, 2, 0, 2);
  add('3032', DARK, 0, 0, 6, 90);
  add('3020', DARK, 2, 0, 10);
  add('3666', BLACK, 0, 0, 14, 90);
  for (const z of [2, 10]) add('3001', BLACK, 2, 1, z);
  // The nose: lamps, a grille, and a short bonnet over the front wheels.
  for (const x of [0, 5]) add('3005', CLEAR, x, 1, 0);
  for (const x of [1, 3]) add('2877', GREY, x, 1, 0, 90);
  add('3009', WHITE, 0, 1, 1, 90);
  add('3795', RED, 0, 4, 0, 90);
  for (const x of [0, 2, 4]) add('15068', WHITE, x, 5, 0);
  for (const z of [2, 10]) {
    add('3031', BLACK, 1, 4, z);
    add('3032', WHITE, 0, 5, z, 90);
    for (const x of [0, 5]) add('93273', WHITE, x, 6, z);
  }
  // The window: up from the bonnet, and wider over the arches.
  add('3010', CLEAR, 1, 6, 4, 90);
  for (const y of [9, 12, 15]) add('3009', CLEAR, 0, y, 4, 90);
  add('2431', RED, 1, 6, 2, 90);
  add('2431', WHITE, 1, 6, 3, 90);
  for (const x of [0, 5]) {
    add('3010', WHITE, x, 1, 6);
    add('3010', RED, x, 4, 6);
  }
  // The tail: lamps, a bumper, and the box over it with its two doors.
  for (const x of [0, 4]) add('3004', RED_LIGHT, x, 1, 14, 90);
  add('2877', DARK, 2, 1, 14, 90);
  addRun(add, 'plate', BLACK, 'x', 0, 4, 14, 6);
  addRun(add, 'plate', WHITE, 'x', 0, 5, 14, 6);
  add('3010', WHITE, 1, 6, 10, 90);
  add('3009', WHITE, 0, 6, 14, 90);
  [9, 12, 15].forEach((y, course) => {
    const color = course === 1 ? RED : WHITE;
    add('3009', color, 0, y, 10, 90);
    for (const x of [0, 5]) {
      add('3622', color, x, y, 11);
      add('3005', color, x, y, 14);
    }
    add('3010', course === 2 ? SMOKE : color, 1, y, 14, 90);
  });
  // One roof over it all, with the lights across the front of it.
  for (const z of [4, 6, 8, 10, 12]) add('3795', WHITE, 0, 18, z, 90);
  add('3666', RED, 0, 18, 14, 90);
  add('3004', BLUE_LIGHT, 0, 19, 5, 90);
  add('3004', WHITE, 2, 19, 5, 90);
  add('3004', RED_LIGHT, 4, 19, 5, 90);
  return pieces;
}

/** Studs from the build's corner to halfway between the axles, and how far it is off the ground. */
const MIDDLE = { x: 3, z: 8 } as const;
const CLEARANCE = 20;

/** The ambulance's bricks as a vehicle's model has them, about its middle and over its wheels. */
export const ambulancePlacements = (): Placement[] =>
  buildAmbulance().map((piece) => {
    const { x, y, z, matrix } = getLDrawTransform({ ...piece, id: 'ambulance' });
    return {
      part: piece.partId,
      color: piece.color,
      at: [x - MIDDLE.x * 20, y - CLEARANCE, z - MIDDLE.z * 20],
      turn: matrix,
    };
  });
