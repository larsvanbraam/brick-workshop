import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { floor, pile, walls } from './icons.ts';
import type { Add, Box } from './icons.ts';

/** Where a bad day ends in Brickami: the hospital, and the Brick Separators' station. Both face +z. */

const GLASS = 43;

const LETTERS = {
  H: ['XX..XX', 'XX..XX', 'XXXXXX', 'XXXXXX', 'XX..XX', 'XX..XX'],
  P: ['XXXXX.', 'XX..XX', 'XX..XX', 'XXXXX.', 'XX....', 'XX....'],
} as const;

/** A letter on a board a brick thick, ten studs wide, standing at `z`. */
function sign(
  add: Add,
  letter: keyof typeof LETTERS,
  x: number,
  y: number,
  z: number,
  ink: number,
  board: number,
) {
  // The scene is the world's mirror image, so what is to read there is laid back to front here.
  const rows = [...LETTERS[letter]].reverse().map((row) => `..${[...row].reverse().join('')}..`);
  ['..........', ...rows, '..........'].forEach((row, course) => {
    for (let from = 0; from < row.length;) {
      let to = from;
      while (to < row.length && row[to] === row[from]) to++;
      addRun(
        add,
        'brick',
        row[from] === 'X' ? ink : board,
        'x',
        x + from,
        y + course * 3,
        z,
        to - from,
      );
      from = to;
    }
  });
}

const opening =
  ({ d }: Box, from: number, to: number, courses: number) =>
  (x: number, z: number, course: number) =>
    z === d - 1 && course < courses && x >= from && x < to;

export const HOSPITAL = { width: 28, depth: 12, height: 72 } as const;
/** White, with a taller middle that carries a big blue H, and a red canopy over the way in. */
export function buildHospital(): Piece[] {
  const { pieces, add } = pile();
  const parts: Box[] = [
    { x: 0, z: 0, w: 8, d: 12 },
    { x: 8, z: 0, w: 12, d: 12 },
    { x: 20, z: 0, w: 8, d: 12 },
  ];
  parts.forEach((box, i) => {
    let y = 0;
    for (let storey = 0; storey < (i === 1 ? 3 : 2); storey++) {
      const colors = storey ? [15, GLASS, GLASS, 15] : [322, 15, GLASS, GLASS, GLASS, 15, 15];
      y = walls(add, box, y, colors, storey || i !== 1 ? undefined : opening(box, 4, 8, 6));
      floor(add, box, y++, storey % 2 ? 322 : 15);
    }
    if (i === 1) sign(add, 'H', 9, y, 11, 1, 15);
    else addRing(add, 'brick', 15, box.x, box.z, box.w, box.d, y, 0);
  });
  return pieces;
}

export const STATION = { width: 26, depth: 14, height: 65 } as const;
/**
 * The cell at the back of the station's office, across from its door, in studs from the building's corner:
 * where one wakes up in it, and the gap in the bars that its gate closes.
 */
export const CELL = { x: 20, z: 4.5, gate: { x: 18, z: 7, wide: 4, high: 18 } } as const;
/** Dark and orange: two bays for patrol cars, a cell behind bars, and a P on the roof. */
export function buildStation(): Piece[] {
  const { pieces, add } = pile();
  const garage: Box = { x: 0, z: 0, w: 14, d: 10 };
  const office: Box = { x: 14, z: 0, w: 12, d: 14 };
  let y = walls(
    add,
    garage,
    0,
    [72, 72, 72, 72, 72, 25, 72],
    (x, z, course) => z === 9 && course < 5 && ((x >= 2 && x < 6) || (x >= 8 && x < 12)),
  );
  floor(add, garage, y, 0);
  addRing(add, 'brick', 25, 0, 0, 14, 10, y + 1, 0);
  // Orange lamps over the bays.
  for (const x of [3, 10]) add('3062b', 46, x, y + 4, 9);
  y = 0;
  for (let storey = 0; storey < 2; storey++) {
    const colors = storey ? [15, 15, 15, GLASS, 15, 25] : [72, 15, 15, 15, GLASS, 15, 25];
    y = walls(add, office, y, colors, storey ? undefined : opening(office, 4, 8, 6));
    floor(add, office, y++, 72);
  }
  const { gate } = CELL;
  for (const x of [15, 17, 22, 24])
    for (let up = 0; up < gate.high; up += 3) add('3062b', 71, x, up, gate.z);
  addRun(add, 'brick', 72, 'x', 15, gate.high, gate.z, 10);
  // A bunk, and what every cell has in the other corner.
  for (const z of [1, 4]) add('3004', 72, 15, 0, z);
  add('3020', 1, 15, 3, 1);
  add('3069b', 15, 15, 4, 1);
  add('3941', 15, 23, 0, 1);
  sign(add, 'P', 15, y, 13, 25, 0);
  return pieces;
}
