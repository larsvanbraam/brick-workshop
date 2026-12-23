import { addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { pile } from './icons.ts';

/** A billboard: two posts, a panel a brick thick and lamps along its top. What is on it is `play/scene/Billboards.tsx`. */

/** Courses of post under the panel, and of panel. */
const [POST, PANEL] = [8, 11];
export const BILLBOARD = { width: 22, depth: 2, height: (POST + PANEL + 1) * 3 } as const;
/** The poster on it, within a stud of frame all round: its size, and the height of its middle, in studs and plates. */
export const POSTER = {
  wide: 20,
  high: (PANEL - 2) * 1.2,
  middle: (POST + PANEL / 2) * 3,
} as const;

export function buildBillboard(): Piece[] {
  const { pieces, add } = pile();
  const [FRAME, BACK] = [72, 15];
  for (const x of [3, 17]) for (let c = 0; c < POST; c++) add('3003', FRAME, x, c * 3, 0);
  for (let c = 0; c < PANEL; c++) {
    const y = (POST + c) * 3;
    if (!c) {
      // The lowest in two long ones, each on a post.
      add('6112', FRAME, 0, y, 0, 90);
      add('6111', FRAME, 12, y, 0, 90);
      continue;
    }
    const edge = c === PANEL - 1;
    // Every other course starts with a short one, so that no joint runs all the way up.
    for (const [from, to, color] of edge
      ? ([[0, 22, FRAME]] as const)
      : ([
          [0, 1, FRAME],
          [1, 21, BACK],
          [21, 22, FRAME],
        ] as const)) {
      const short = to - from < 5 ? 0 : c % 2 ? 4 : 0;
      if (short) addRun(add, 'brick', color, 'x', from, y, 0, short);
      addRun(add, 'brick', color, 'x', from + short, y, 0, to - from - short);
    }
  }
  for (const x of [2, 8, 13, 19]) add('3062b', 46, x, (POST + PANEL) * 3, 0);
  return pieces;
}
