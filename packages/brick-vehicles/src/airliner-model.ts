import { getLDrawTransform } from '@brick-workshop/engine';
import type { Brick, Rotation } from '@brick-workshop/engine';
import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Placement } from './models';

/** An airliner, laid brick by brick: to stand at an airport as a building, or to be flown. */

/** An airliner at its stand, nose to -z: 28 studs across the wings and 31 long. */
export function buildAirliner(color: number): Omit<Brick, 'id'>[] {
  const pieces: Omit<Brick, 'id'>[] = [];
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => void pieces.push({ partId, color, x, y, z, rotation });
  // Wheels: under the nose, and a pair under the wings.
  for (const [x, z] of [
    [13, 4],
    [12, 20],
    [14, 20],
  ] as const)
    add('3003', 0, x, 0, z);
  for (const x of [12, 14]) {
    add('91988', 71, x, 3, 2);
    add('91988', 71, x, 3, 16);
  }
  const hull = (y: number, course: number, shade: number, from: number, to: number) =>
    addRing(add, 'brick', shade, 12, from, 4, to - from, y, course);
  hull(4, 0, 15, 2, 30);
  // The wings, across the hull.
  for (const z of [16, 18, 20])
    for (const x of [0, 14]) add('91988', z === 20 ? color : 71, x, 7, z, 90);
  for (const x of [12, 14]) {
    add('91988', 15, x, 7, 2);
    add('3034', 15, x, 7, 22);
  }
  // The cabin: a row of windows, and the crown over it.
  hull(8, 1, 43, 3, 30);
  hull(11, 0, 15, 3, 30);
  for (const x of [12, 14]) {
    add('91988', 15, x, 14, 3);
    add('91988', 15, x, 14, 17);
  }
  for (let i = 0; i < 4; i++) addRun(add, 'brick', color, 'z', 13, 15 + i * 3, 25 + i, 6 - i);
  return pieces;
}

/** Studs from the build's corner to the middle of the plane. */
const MIDDLE = { x: 14, z: 16 } as const;

/** The airliner's bricks as a vehicle's model has them, about its middle. */
export const airlinerPlacements = (color: number): Placement[] =>
  buildAirliner(color).map((piece) => {
    const { x, y, z, matrix } = getLDrawTransform({ ...piece, id: 'airliner' });
    return {
      part: piece.partId,
      color: piece.color,
      at: [x - MIDDLE.x * 20, y, z - MIDDLE.z * 20],
      turn: matrix,
    };
  });
