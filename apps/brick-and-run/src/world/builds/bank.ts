import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { WIDE, floor, pile, walls } from './icons.ts';
import type { Box } from './icons.ts';
import { board, boardWidth } from './signs.ts';

/** Stud & Savings: columns in front, a counter, and a vault at the back with nothing between it and the door but a guard. */

export const BANK = { width: 28, depth: 26, height: 59 } as const;
const [STONE, PALE, DARK, GREEN, GOLD, GLASS] = [19, 15, 72, 288, 14, 43];

export function buildBank(): Piece[] {
  const { pieces, add } = pile();
  const hall: Box = { x: 0, z: 0, w: 28, d: 22 };
  const front = (x: number, z: number, course: number) =>
    z === 21 && course < 6 && x >= 11 && x < 17;
  // High windows, out of reach.
  const y = walls(
    add,
    hall,
    0,
    [DARK, STONE, STONE, STONE, STONE, GLASS, GLASS, STONE, PALE],
    front,
  );
  // The strongroom's wall, open in the middle so that one can see what one cannot have.
  for (let course = 0; course < 8; course++) {
    const gap = course < 6;
    const color = course === 0 ? DARK : course === 5 ? GOLD : STONE;
    for (const [from, to] of gap
      ? ([
          [1, 10],
          [18, 27],
        ] as const)
      : ([[1, 27]] as const)) {
      // prettier-ignore
      const short = course % 2 ? 3 : 0;
      if (short) addRun(add, 'brick', color, 'x', from, course * 3, 7, short);
      addRun(add, 'brick', color, 'x', from + short, course * 3, 7, to - from - short);
    }
  }
  // Counters either side of the way in.
  for (const x of [3, 19]) {
    for (let course = 0; course < 2; course++)
      addRun(add, 'brick', course ? DARK : GREEN, 'x', x, course * 3, 12, 6);
    addRun(add, 'tile', GOLD, 'x', x, 6, 12, 6);
  }
  floor(add, hall, y, PALE);
  // The porch: four columns on a step, and a roof in steps over them.
  for (const x of [1, 8, 18, 25])
    for (let up = 0; up < y; up += 3)
      add('3941', up === 0 || up >= y - 3 ? STONE : PALE, x, up, 23);
  for (let x = 0; x < 28; x += 2) add(WIDE[6]!, PALE, x, y + 1, 20);
  const eaves = y + 2;
  [0, 2, 3].forEach((inset, i) => {
    // Solid under the name, or there would be nothing for it to stand on.
    for (const z of [20, 23, 24]) {
      const short = (i + z) % 2 ? 4 : 0;
      const color = i % 2 ? STONE : PALE;
      if (short) addRun(add, 'brick', color, 'x', inset, eaves + i * 3, z, short);
      addRun(add, 'brick', color, 'x', inset + short, eaves + i * 3, z, 28 - inset * 2 - short);
    }
  });
  const name = 'BANK';
  board(add, name, Math.floor((28 - boardWidth(name)) / 2), eaves + 9, 24, GOLD, GREEN);
  return pieces;
}
