import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Add } from './icons.ts';

/** Names in bricks: letters five courses tall, on a board. */

const FONT: Readonly<Record<string, readonly string[]>> = {
  B: ['XXX.', 'X..X', 'XXX.', 'X..X', 'XXX.'],
  K: ['X..X', 'X.X.', 'XX..', 'X.X.', 'X..X'],
  A: ['.XX.', 'X..X', 'XXXX', 'X..X', 'X..X'],
  C: ['XXXX', 'X...', 'X...', 'X...', 'XXXX'],
  I: ['X', 'X', 'X', 'X', 'X'],
  M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X'],
  N: ['X..X', 'XX.X', 'X.XX', 'X..X', 'X..X'],
  O: ['XXXX', 'X..X', 'X..X', 'X..X', 'XXXX'],
  P: ['XXX.', 'X..X', 'XXX.', 'X...', 'X...'],
  R: ['XXX.', 'X..X', 'XXX.', 'X.X.', 'X..X'],
  V: ['X...X', 'X...X', 'X...X', '.X.X.', '..X..'],
};

/** The rows of a word from the top, `X` where there is ink, a stud between its letters. */
const rowsOf = (word: string) =>
  Array.from({ length: 5 }, (_, row) => [...word].map((letter) => FONT[letter]![row]!).join('.'));

/** Studs a word's board is wide: a stud of board either side of it. */
export const boardWidth = (word: string) => rowsOf(word)[0]!.length + 2;

/** A word on a board a brick thick and seven courses tall, facing +z. Gives the height of its top. */
export function board(
  add: Add,
  word: string,
  x: number,
  y: number,
  z: number,
  ink: number,
  ground: number,
) {
  const rows = rowsOf(word);
  const blank = '.'.repeat(rows[0]!.length);
  // The scene is the world's mirror image, so what is to read there is laid back to front here.
  const laid = [blank, ...rows, blank].reverse().map((row) => `.${[...row].reverse().join('')}.`);
  laid.forEach((row, course) => {
    for (let from = 0; from < row.length;) {
      let to = from;
      while (to < row.length && row[to] === row[from]) to++;
      const color = row[from] === 'X' ? ink : ground;
      addRun(add, 'brick', color, 'x', x + from, y + course * 3, z, to - from);
      from = to;
    }
  });
  return y + laid.length * 3;
}
