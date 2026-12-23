import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { WIDE, floor, pile, roundCourse, roundFloor, walls } from './icons.ts';
import type { Add, Box } from './icons.ts';
import { board, boardWidth } from './signs.ts';

/** The biggest of Brickami's one-of-a-kind buildings, for the skyline. All of them face +z. */

const [WHITE, BLACK, DARK, GREY, GLASS, CLEAR, GOLD, RED] = [15, 0, 72, 71, 43, 47, 14, 4];
/** Bricks five courses tall, one and two studs long, and a pane six studs wide. */
const [POST, RIB, PANE] = ['2453b', '2454b', '59349'];
const RIB_TOP = 15;

/**
 * Walls of tall ribs, wall and glass by turns, five courses in one. Half the width and half the depth
 * less one are odd, so every corner is wall. Gives the height of their top.
 */
function ribs(
  add: Add,
  { x, z, w, d }: Box,
  y: number,
  wall: number,
  glass: number,
  open: (i: number, front: boolean) => boolean = () => false,
) {
  for (let i = 0; i < w / 2; i++)
    for (const front of [true, false])
      if (!open(i, front)) add(RIB, i % 2 ? glass : wall, x + i * 2, y, front ? z + d - 1 : z, 90);
  for (let i = 0; i < d / 2 - 1; i++)
    for (const side of [x, x + w - 1]) add(RIB, i % 2 ? wall : glass, side, y, z + 1 + i * 2);
  return y + RIB_TOP;
}

/** One course of a wall round a box, in a colour for every stud of it: -1 leaves one out. */
export function painted(
  add: Add,
  { x, z, w, d }: Box,
  y: number,
  course: number,
  colorAt: (along: number, side: 'front' | 'back' | 'left' | 'right') => number,
) {
  const run = (
    axis: 'x' | 'z',
    length: number,
    inset: number,
    side: Parameters<typeof colorAt>[1],
  ) => {
    const fixed = { front: z + d - 1, back: z, left: x, right: x + w - 1 }[side];
    for (let from = inset; from < length - inset;) {
      const color = colorAt(from, side);
      let to = from;
      while (to < length - inset && colorAt(to, side) === color) to++;
      if (color < 0) {
        // A doorway, or whatever else goes there.
      } else if (axis === 'x') addRun(add, 'brick', color, 'x', x + from, y, fixed, to - from);
      else addRun(add, 'brick', color, 'z', fixed, y, z + from, to - from);
      from = to;
    }
  };
  // The corners belong to one pair of walls and then the other.
  const [across, along] = course % 2 ? [1, 0] : [0, 1];
  for (const side of ['front', 'back'] as const) run('x', w, across, side);
  for (const side of ['left', 'right'] as const) run('z', d, along, side);
}

/** An office tower of ribs, stepping in five times on its way up to a spire. */
export const SPIRE = { width: 26, depth: 24, height: 284 } as const;
export function buildSpire(): Piece[] {
  const { pieces, add } = pile();
  const [STONE, CROWN] = [19, 322];
  let y = 0;
  let box: Box = { x: 0, z: 0, w: SPIRE.width, d: SPIRE.depth };
  [3, 3, 4, 3, 2].forEach((storeys, step) => {
    if (step) box = { x: box.x + 2, z: box.z + 2, w: box.w - 4, d: box.d - 4 };
    for (let i = 0; i < storeys; i++) {
      const lobby = step === 0 && i === 0;
      // The way in: three ribs wide.
      y = ribs(
        add,
        box,
        y,
        lobby ? DARK : STONE,
        GLASS,
        (at, front) => lobby && front && at > 4 && at < 8,
      );
      // Over the lobby its planks run along the front, across the opening.
      floor(add, box, y++, i === storeys - 1 ? CROWN : 28, lobby ? 'x' : 'z');
    }
    // A low wall round each terrace, on the edge the next step leaves free.
    if (step < 4)
      addRing(add, 'brick', CROWN, box.x, box.z, box.w, box.d, y, 0, (x, z) => (x + z) % 4 > 1);
  });
  // The crown: round, stepping in, and a needle.
  for (const [size, courses] of [
    [8, 3],
    [6, 3],
  ] as const) {
    const [x, z] = [13 - size / 2, 12 - size / 2];
    for (let course = 0; course < courses; course++)
      roundCourse(add, size, x, y + course * 3, z, course === 1 ? GLASS : CROWN, course);
    roundFloor(add, size, x, y + courses * 3, z, GOLD);
    y += courses * 3 + 1;
  }
  add('3943b', CROWN, 11, y, 10);
  for (let i = 0; i < 4; i++) add('3941', i % 2 ? CROWN : GOLD, 12, y + 6 + i * 3, 11);
  add('3942c', RED, 12, y + 18, 11);
  return pieces;
}

/** Two towers exactly alike, in case one gets lost, and a bridge between them. */
export const PAIR = { width: 40, depth: 14, height: 208 } as const;
export function buildPair(): Piece[] {
  const { pieces, add } = pile();
  const towers: Box[] = [0, 26].map((x) => ({ x, z: 0, w: 14, d: 14 }));
  const SEA = 41;
  let y = 0;
  const [storeys, low, high] = [19, 10, 12];
  for (let storey = 0; storey < storeys; storey++) {
    const lobby = storey === 0;
    let top = 0;
    for (const box of towers)
      top = walls(
        add,
        box,
        y,
        lobby ? [DARK, SEA, SEA, SEA, SEA, SEA, WHITE] : [SEA, SEA, WHITE],
        (x, z, course) => lobby && z === 13 && course < 6 && x >= 5 && x < 9,
      );
    // The bridge: two storeys of it, in red, its planks reaching into both towers.
    const bridge = storey >= low && storey < high;
    if (bridge)
      [RED, SEA, RED].forEach((color, course) => {
        for (const z of [2, 11]) addRun(add, 'brick', color, 'x', 14, y + course * 3, z, 12);
      });
    y = top;
    if (storey >= low - 1 && storey < high) {
      floor(add, { x: 0, z: 2, w: 40, d: 10 }, y, WHITE, 'x', [12, 16, 12]);
      for (const { x } of towers) for (const z of [0, 12]) add(WIDE[14]!, WHITE, x, y, z, 90);
    } else for (const box of towers) floor(add, box, y, storey % 5 === 4 ? RED : WHITE);
    y += 1;
  }
  for (const box of towers) {
    addRing(add, 'brick', WHITE, box.x, box.z, box.w, box.d, y, 0);
    // The one on each roof that keeps the aircraft off.
    add('3003', DARK, box.x + 6, y, 6);
    add('3003', RED, box.x + 6, y + 3, 6);
  }
  return pieces;
}

/** Three decks to park on, the last under the sky, and a ramp to each: a car can drive all the way. */
export const PARKING = { width: 32, depth: 44, height: 96 } as const;
const DECK = 22;
export function buildParking(): Piece[] {
  const { pieces, add } = pile();
  const { width: w, depth: d } = PARKING;
  const [RAMP_FROM, RAMP_TO] = [6, 38];
  /** Up from the front on the left, or from the back on the right: a plate, then a brick at a time. */
  const ramp = (y: number, left: boolean) => {
    const x = left ? 0 : w - 8;
    for (let step = 0; step < 8; step++) {
      const z = left ? RAMP_TO - 4 - step * 4 : RAMP_FROM + step * 4;
      if (!step) {
        for (const at of [z, z + 2]) add(WIDE[8]!, GOLD, x, y, at, 90);
        continue;
      }
      for (const side of [x, x + 7]) {
        add('3710', GREY, side, y, z);
        for (let i = 1; i < step; i++) add('3010', GREY, side, y - 2 + i * 3, z);
      }
      for (const at of [z, z + 2]) add('3007', GREY, x, y - 2 + step * 3, at, 90);
    }
  };
  const bands = [1, GOLD, RED] as const;
  for (let level = 0; level < 3; level++) {
    const [y, left] = [level * DECK, level % 2 === 0];
    ramp(y, left);
    const top = y + DECK;
    // No deck over the ramp, nor over its foot: a car's tail is there while its nose climbs.
    const hole = (x: number, z: number) =>
      left ? x < 8 && z >= RAMP_FROM : x >= w - 8 && z < RAMP_TO;
    // Beams on columns: two rows down the middle, and one down each side.
    for (const x of [9, 21]) {
      for (const z of [1, 11, 21, 31, 41])
        for (const up of [0, 9]) add('30145', WHITE, x, y + up, z);
      for (const z of [0, 42]) add('3003', GREY, x, y + 18, z);
      for (const z of [2, 12, 22, 32]) add('3006', GREY, x, y + 18, z);
    }
    for (const x of [0, w - 1]) {
      const column = (z: number) => {
        add(RIB, WHITE, x, y, z);
        add('3004', WHITE, x, y + 15, z);
      };
      if (!level && x) {
        for (const z of [1, 11, 21, 31, 41]) column(z);
        for (const [z, size] of [
          [0, 2],
          [2, 10],
          [12, 10],
          [22, 10],
          [32, 10],
          [42, 2],
        ] as const)
          addRun(add, 'brick', GREY, 'z', x, y + 18, z, size);
        continue;
      }
      // A ramp runs up through this side, or through the deck under it: columns at the ends only,
      // and a lone one at the end that is open.
      const front = !x;
      for (const z of front ? [0, 4] : [38, 42]) column(z);
      addRun(add, 'brick', GREY, 'z', x, y + 18, front ? 0 : 38, 6);
      const lone = front ? 42 : 0;
      column(lone);
      add('3004', GREY, x, y + 18, lone);
      if (left === front) add('3023b', GREY, x, y + 21, lone);
    }
    for (let z = 0; z < d; z += 2) {
      const cuts = !hole(left ? 0 : w - 1, z) ? [10, 12, 10] : left ? [14, 10] : [10, 14];
      let x = cuts.length === 2 && left ? 8 : 0;
      for (const size of cuts) {
        add(WIDE[size]!, DARK, x, top - 1, z, 90);
        x += size;
      }
    }
    // A wall a car does not climb. On the roof there is a gap in it, and nobody will say who made it.
    for (let course = 0; course < 3; course++)
      addRing(
        add,
        'brick',
        course === 1 ? bands[level]! : WHITE,
        0,
        0,
        w,
        d,
        top + course * 3,
        course,
        (x, z) =>
          hole(x, z) ||
          // The next ramp has walls of its own.
          (level < 2 && z >= RAMP_FROM && z < RAMP_TO && (left ? x === w - 1 : !x)) ||
          (level < 2
            ? (x === 0 || x === w - 1) && [0, 1, 4, 5, 38, 39, 42, 43].includes(z)
            : z === d - 1 && x >= 10 && x < 20),
      );
  }
  board(add, 'P', w - 8, 3 * DECK + 9, d - 1, WHITE, 1);
  return pieces;
}

/** Macaroni's: a department store, with shop windows under awnings and a glass drum on its roof. */
export const STORE = { width: 42, depth: 26, height: 106 } as const;
export function buildStore(): Piece[] {
  const { pieces, add } = pile();
  const [CREAM, PEACH] = [19, 226];
  const box: Box = { x: 0, z: 0, w: 42, d: 24 };
  const front = box.d - 1;
  for (const side of [0, 1]) {
    const at = (x: number, size: number) => (side ? box.w - x - size : x);
    for (const x of [0, 7, 14, 15, 16, 17]) add(POST, CREAM, at(x, 1), 0, front);
    for (const x of [1, 8]) add(PANE, CLEAR, at(x, 6), 0, front, 90);
  }
  // Round the other three sides there is less to see.
  for (let course = 0; course < 5; course++) {
    addRun(add, 'brick', CREAM, 'x', 0, course * 3, 0, box.w);
    for (const x of [0, box.w - 1]) addRun(add, 'brick', CREAM, 'z', x, course * 3, 1, box.d - 2);
  }
  // Awnings: planks out over the pavement, held down by the wall on top of them.
  for (let x = 0; x < box.w; x += 2)
    if (x < 16 || x > 25) add('3020', (x / 2) % 2 ? WHITE : RED, x, 15, front - 1);
  add(WIDE[10]!, RED, 16, 15, front - 1, 90);
  addRun(add, 'plate', CREAM, 'x', 0, 15, 0, box.w);
  for (const x of [0, box.w - 1]) addRun(add, 'plate', CREAM, 'z', x, 15, 1, front - 2);
  addRing(add, 'brick', PEACH, 0, 0, box.w, box.d, 16, 0);
  let y = 19;
  floor(add, box, y++, CREAM);
  for (let storey = 0; storey < 2; storey++) {
    y = ribs(add, box, y, PEACH, GLASS);
    floor(add, box, y++, storey ? RED : CREAM);
  }
  addRing(add, 'brick', CREAM, 0, 0, box.w, box.d, y, 0, (x, z) => z < front && (x + z) % 4 > 1);
  board(
    add,
    'MACARONI',
    Math.floor((box.w - boardWidth('MACARONI')) / 2),
    y + 3,
    front,
    RED,
    CREAM,
  );
  for (const [size, courses] of [
    [14, 4],
    [12, 2],
    [8, 1],
  ] as const) {
    const [x, z] = [21 - size / 2, 10 - size / 2];
    for (let course = 0; course < courses; course++)
      roundCourse(add, size, x, y + course * 3, z, course ? GLASS : 322, course);
    y += courses * 3;
    roundFloor(add, size, x, y++, z, size === 8 ? 322 : GLASS);
  }
  add('3003', GOLD, 20, y, 9);
  for (let i = 0; i < 8; i++) add('3062b', WHITE, 20, y + 3 + i * 3, 9);
  add('4589', GOLD, 20, y + 27, 9);
  return pieces;
}

/** A clock face twelve studs across: rows from the top, `o` its rim, `#` its hands. */
const FACE = [
  '...oooooo...',
  '..o......o..',
  '.o...#....o.',
  'o....#.....o',
  'o....#.....o',
  'o....####..o',
  'o..........o',
  '.o........o.',
  '..o......o..',
  '...oooooo...',
] as const;

/** A clock tower. It says three, and twice a day it is right. */
export const CLOCK = { width: 14, depth: 14, height: 195 } as const;
export function buildClock(): Piece[] {
  const { pieces, add } = pile();
  const [BRICK, TRIM, SLATE] = [320, 19, 72];
  const shaft: Box = { x: 1, z: 1, w: 12, d: 12 };
  const cap: Box = { x: 0, z: 0, w: 14, d: 14 };
  let y = walls(
    add,
    cap,
    0,
    [GREY, GREY, GREY, GREY, GREY, GREY, TRIM],
    (x, z, course) => z === 13 && course < 6 && x >= 5 && x < 9,
  );
  floor(add, cap, y++, TRIM);
  // Pale corners, and a slit of glass up the middle of each side.
  for (let course = 0; course < 24; course++, y += 3)
    painted(add, shaft, y, course, (at) => {
      if (at < 2 - (course % 4 > 1 ? 1 : 0) || at > 9 + (course % 4 > 1 ? 1 : 0)) return TRIM;
      return (at === 5 || at === 6) && course % 8 > 1 && course % 8 < 6 ? GLASS : BRICK;
    });
  floor(add, cap, y++, TRIM);
  FACE.toReversed().forEach((row, course) => {
    painted(add, shaft, y, course, (at, side) => {
      // To be read from outside: the other way round on two of the sides.
      const mark = side === 'front' || side === 'left' ? row[11 - at] : row[at];
      if (mark === '#') return BLACK;
      if (mark === 'o') return GOLD;
      return at < row.indexOf('o') || at > row.lastIndexOf('o') ? BRICK : WHITE;
    });
    y += 3;
  });
  floor(add, cap, y++, TRIM);
  // The belfry, open on every side, and the bell.
  for (let course = 0; course < 7; course++, y += 3)
    addRing(add, 'brick', course === 6 ? TRIM : BRICK, 1, 1, 12, 12, y, course, (x, z) => {
      const along = x === 1 || x === 12 ? z : x;
      return course < 5 && along > 2 && along < 11 && along !== 6 && along !== 7;
    });
  add('3003', BLACK, 6, y - 21, 6);
  add('3943b', GOLD, 5, y - 18, 5);
  floor(add, cap, y++, TRIM);
  for (let size = 12; size > 2; size -= 2) {
    const step: Box = { x: 7 - size / 2, z: 7 - size / 2, w: size, d: size };
    y = walls(add, step, y, [SLATE, SLATE]);
    floor(add, step, y++, SLATE);
  }
  for (let i = 0; i < 2; i++) add('3941', GOLD, 6, y + i * 3, 6);
  add('3942c', GOLD, 6, y + 6, 6);
  return pieces;
}

/** A cheese slope, twenty-eight studs to the stud, with somebody's offices in it. */
export const CHEESE = { width: 28, depth: 28, height: 81 } as const;
export function buildCheese(): Piece[] {
  const { pieces, add } = pile();
  const [CHEDDAR, RIND, LIT] = [14, 25, 46];
  const { width: w, depth: d } = CHEESE;
  const holes = [
    [8, 4, 3],
    [18, 3, 2.2],
    [5, 13, 2.4],
    [13, 10, 2.8],
    [4, 20, 1.8],
  ] as const;
  for (let k = 0; k <= d - 2; k++) {
    const y = k * 3;
    // The rind, with a row of skylights now and then.
    for (let x = 0; x < w; x += 4) add('3037', k % 6 > 3 ? LIT : CHEDDAR, x, y, d - 2 - k, 180);
    if (k === d - 2) break;
    addRun(add, 'brick', k % 6 > 3 ? LIT : CHEDDAR, 'x', 0, y, 0, w);
    for (const x of [0, w - 1]) {
      const colorAt = (z: number) =>
        holes.some(([hz, hy, r]) => Math.hypot(z + 0.5 - hz, (k + 0.5 - hy) * 1.2) < r)
          ? RIND
          : CHEDDAR;
      const isDoor = (z: number) => x > 0 && k < 6 && z >= 13 && z < 17;
      for (let from = 1; from < d - 2 - k;) {
        let to = from;
        while (to < d - 2 - k && colorAt(to) === colorAt(from) && isDoor(to) === isDoor(from)) to++;
        if (!isDoor(from)) addRun(add, 'brick', colorAt(from), 'z', x, y, from, to - from);
        from = to;
      }
    }
  }
  return pieces;
}

/** The six of them, as `ICONS` has the rest. */
export const TOWERS = [
  { id: 'icon6', name: 'Clutch & Spire', size: SPIRE, color: 19, build: buildSpire },
  { id: 'icon7', name: 'The Spare Pair', size: PAIR, color: 41, build: buildPair },
  { id: 'icon8', name: 'Lost on Level Three', size: PARKING, color: 72, build: buildParking },
  { id: 'icon9', name: 'Macaroni’s', size: STORE, color: 226, build: buildStore },
  { id: 'icon10', name: 'Tile Flies', size: CLOCK, color: 320, build: buildClock },
  { id: 'icon11', name: 'The Big Cheese', size: CHEESE, color: 14, build: buildCheese },
] as const;
