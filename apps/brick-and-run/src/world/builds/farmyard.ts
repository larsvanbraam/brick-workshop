import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { gable, room } from './homes.ts';
import type { Design } from './homes.ts';
import { WIDE, floor, pile, roundCourse, roundFloor } from './icons.ts';
import type { Add, Box } from './icons.ts';

/** What stands on the Stud Farm (see `places/farm.ts`). Everything faces +z. */

const [RED, WHITE, SLATE, STONE, WOOD, DARK, STRAW, GOLD, CLEAR] = [
  4, 15, 72, 71, 70, 308, 191, 84, 47,
];

const design = (
  width: number,
  depth: number,
  height: number,
  color: number,
  draw: (add: Add) => void,
): Design => ({
  width,
  depth,
  height,
  color,
  build: (): Piece[] => {
    const { pieces, add } = pile();
    draw(add);
    return pieces;
  },
});

/** Bricks tall the barn's walls are. */
const WALL = 10;

/**
 * The barn: open right through, tall enough for a tractor, under a roof that starts steep and ends
 * shallow. Hay along one side, and nothing else inside that is not air.
 */
export const barn = () =>
  design(26, 34, 58, RED, (add) => {
    const [x, z, w, d] = [1, 1, 24, 32];
    const windows = [4, 11, 19, 26];
    for (let course = 0; course < WALL; course++) {
      const color = course === 0 ? SLATE : course === WALL - 1 ? WHITE : RED;
      addRing(add, 'brick', color, x, z, w, d, course * 3, course, (cx, cz) => {
        const [i, k] = [cx - x, cz - z];
        if (k === 0 || k === d - 1)
          return course < 6 ? i >= 7 && i < 17 : course < 9 && i >= 6 && i < 18;
        return course >= 3 && course < 6 && windows.some((from) => k >= from && k < from + 2);
      });
    }
    for (const gz of [z, z + d - 1]) add('6108', WHITE, x + 6, 18, gz, 90);
    for (const k of windows)
      for (const gx of [x, x + w - 1]) {
        add('60593', WHITE, gx, 9, z + k);
        add('60602', CLEAR, gx, 9, z + k);
      }
    // The roof, a slope at a time up both sides, and the wall between them at either end.
    let y = WALL * 3;
    const ends = (inset: number, courses: number) => {
      const inside = w - inset * 2;
      if (inside <= 0) return;
      for (const gz of [z, z + d - 1])
        for (let i = 0; i < courses; i++) {
          const at = y + i * 3;
          // A white hatch to the loft, over the doors.
          if (at < 36 || at >= 45) {
            addRun(add, 'brick', RED, 'x', x + inset, at, gz, inside);
            continue;
          }
          const side = inside / 2 - 2;
          addRun(add, 'brick', RED, 'x', x + inset, at, gz, side);
          addRun(add, 'brick', WHITE, 'x', x + inset + side, at, gz, 4);
          addRun(add, 'brick', RED, 'x', x + inset + side + 4, at, gz, side);
        }
    };
    for (let step = 0; step < 2; step++, y += 6) {
      for (let k = 0; k < d + 2; k += 2) {
        add('3678b', SLATE, x - 1 + step, y, k, 90);
        add('3678b', SLATE, x + w - 1 - step, y, k, 270);
      }
      ends(step + 1, 2);
    }
    for (let from = 1; from < 11; from += 2, y += 3) {
      for (let k = 0; k < d + 2; k += k + 4 <= d + 2 ? 4 : 2) {
        const part = k + 4 <= d + 2 ? '3297' : '3298';
        add(part, SLATE, x + from, y, k, 90);
        add(part, SLATE, x + w - from - 3, y, k, 270);
      }
      ends(from + 3, 1);
    }
    for (const [k, size] of [[0, 12], [12, 12], [24, 10]] as const) add(WIDE[size]!, WHITE, x + 11, y, k); // prettier-ignore
    // Hay, stacked the way everyone stacks it: well at first.
    for (let i = 0; i < 6; i++) add('3001', i % 2 ? STRAW : GOLD, x + 1, 0, z + 2 + i * 4);
    for (let i = 0; i < 4; i++) add('3001', i % 2 ? GOLD : STRAW, x + 1, 3, z + 4 + i * 4);
    add('3001', STRAW, x + 1, 6, z + 8);
  });

/** A round grain silo with a band every few courses, under a stepped dome. */
export const grainSilo = (size: 8 | 10, courses: number) => {
  const steps = Array.from({ length: size / 2 - 2 }, (_, i) => size - 2 - i * 2);
  return design(size, size, courses * 3 + 1 + steps.length * 4 + 3, WHITE, (add) => {
    for (let course = 0; course < courses; course++)
      roundCourse(add, size, 0, course * 3, 0, course % 5 === 4 ? RED : WHITE, course);
    let y = courses * 3;
    roundFloor(add, size, 0, y++, 0, STONE);
    for (const step of steps) {
      const at = (size - step) / 2;
      roundCourse(add, step, at, y, at, STONE, 0);
      roundFloor(add, step, at, y + 3, at, STONE);
      y += 4;
    }
    add('3941', RED, size / 2 - 1, y, size / 2 - 1);
  });
};

/** The farmhouse: two white storeys under a steep roof, and a porch along the front. */
export const farmhouse = () =>
  design(16, 13, 58, WHITE, (add) => {
    const house: Box = { x: 0, z: 1, w: 16, d: 8 };
    const top = room(add, house, 0, WHITE, SLATE, {
      door: 6,
      front: [2, 12],
      back: [2, 12],
      sides: [3],
      band: { 0: STONE },
    });
    for (const x of [0, 5, 10, 15]) for (let i = 0; i < 7; i++) add('3062b', WHITE, x, i * 3, 12);
    floor(add, { ...house, d: 12 }, top, 320);
    const eaves = room(add, house, top + 1, WHITE, SLATE, {
      front: [2, 7, 12],
      back: [2, 7, 12],
      sides: [3],
    });
    gable(add, house, eaves, 320, WHITE);
  });

/** Two bays for tractors, open at the front, under a flat roof. */
export const tractorShed = () =>
  design(20, 10, 24, WOOD, (add) => {
    const height = 7;
    for (let course = 0; course < height; course++)
      addRing(
        add,
        'brick',
        course % 3 === 2 ? DARK : WOOD,
        0,
        0,
        20,
        10,
        course * 3,
        course,
        (x, z) => z === 9 && x !== 0 && x !== 19,
      );
    for (let course = 0; course < height; course++)
      for (const z of [8]) add('3003', DARK, 9, course * 3, z);
    const y = height * 3;
    // A beam over the bays, the walls brought level with it, and the roof across both.
    for (const x of [0, 10]) add(WIDE[10]!, DARK, x, y, 8, 90);
    addRing(add, 'plate', DARK, 0, 0, 20, 10, y, 0, (_, z) => z >= 8);
    floor(add, { x: 0, z: 0, w: 20, d: 10 }, y + 1, SLATE);
    addRing(add, 'plate', STONE, 0, 0, 20, 10, y + 2, 0);
  });

/** A fence of two rails, along x in eights. */
export const rails = (length: number) =>
  design(length, 1, 8, WOOD, (add) => {
    for (const x of [...Array.from({ length: length / 8 }, (_, i) => i * 8), length - 1])
      for (const y of [0, 4]) add('3005', DARK, x, y, 0);
    for (let x = 0; x < length; x += 8) {
      add('3460', WOOD, x, 3, 0, 90);
      add('4162', WOOD, x, 7, 0, 90);
    }
  });

/** A bale, rolled up and stood on its end. */
export const bale = () =>
  design(4, 4, 6, STRAW, (add) => {
    add('87081', STRAW, 0, 0, 0);
    add('87081', GOLD, 0, 3, 0);
  });

/** A cart of hay, waiting for someone to back a tractor up to it. */
export const haycart = () =>
  design(6, 12, 14, 1, (add) => {
    for (const x of [0, 4]) for (const z of [2, 8]) add('3003', 0, x, 0, z);
    for (const z of [2, 8]) add('3795', 72, 0, 3, z, 90);
    for (const x of [0, 4]) add(WIDE[10]!, 1, x, 4, 0);
    // The middle one sticks out at the front, for the hitch.
    add(WIDE[12]!, 1, 2, 4, 0);
    addRing(add, 'brick', 1, 0, 0, 6, 10, 5, 0);
    for (const x of [1, 3])
      for (const z of [1, 5])
        for (const y of [5, 8]) add('3001', (x + z + y) % 4 ? STRAW : GOLD, x, y, z);
    add('3001', STRAW, 2, 11, 3);
  });

/** Nobody is afraid of him, and he knows. */
export const scarecrow = () =>
  design(6, 2, 17, WOOD, (add) => {
    for (const y of [0, 3]) add('3941', WOOD, 2, y, 0);
    add('3003', 1, 2, 6, 0);
    add('3795', 1, 0, 9, 0, 90);
    for (const x of [0, 5]) add('3062b', STRAW, x, 10, 0);
    add('3941', 25, 2, 10, 0);
    add('4032a', DARK, 2, 13, 0);
    add('3941', DARK, 2, 14, 0);
  });

const LETTERS: Readonly<Record<string, readonly string[]>> = {
  S: ['XXX', 'X..', 'XXX', '..X', 'XXX'],
  T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
  U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX'],
  D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'],
  F: ['XXX', 'X..', 'XX.', 'X..', 'X..'],
  A: ['XXX', 'X.X', 'XXX', 'X.X', 'X.X'],
  R: ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'],
  M: ['X.X', 'XXX', 'XXX', 'X.X', 'X.X'],
};
/** The board by the gate. Two plates to a row of its letters, a stud to a column. */
export const farmSign = () =>
  design(17, 1, 35, WHITE, (add) => {
    const word = (letters: string) =>
      Array.from(
        { length: 5 },
        (_, row) => `.${[...letters].map((letter) => LETTERS[letter]![row]).join('.')}.`,
      );
    const blank = '.'.repeat(17);
    const rows = [blank, ...word('STUD'), blank, ...word('FARM'), blank];
    for (const x of [0, 8, 16]) for (let i = 0; i < 3; i++) add('3005', DARK, x, i * 3, 0);
    // The scene is the world's mirror image, so it is laid back to front (see `civic.ts`).
    const laid = rows.reverse().map((row) => [...row].reverse().join(''));
    laid.forEach((row, course) => {
      for (const plate of [0, 1])
        for (let from = 0; from < row.length;) {
          let to = from;
          while (to < row.length && row[to] === row[from]) to++;
          const color = row[from] === 'X' ? RED : WHITE;
          const y = 9 + course * 2 + plate;
          // The joints of one row never over those of the last.
          const first = plate && to - from > 3 ? 3 : 0;
          if (first) addRun(add, 'plate', color, 'x', from, y, 0, first);
          addRun(add, 'plate', color, 'x', from + first, y, 0, to - from - first);
          from = to;
        }
    });
  });

/** Plates from the mill's foot to the middle of its sails (see `Windmill.tsx`). */
export const MILL_HUB = 59;
/** The mill: three round storeys, each narrower than the last, a gallery and a cap. */
export const mill = () =>
  design(14, 14, 72, WHITE, (add) => {
    let y = 0;
    let course = 0;
    const storey = (size: number, color: number) => {
      for (let i = 0; i < 6; i++, y += 3)
        roundCourse(add, size, 7 - size / 2, y, 7 - size / 2, i === 5 ? SLATE : color, course++);
    };
    storey(12, GOLD);
    // The gallery, wide enough to regret looking down from.
    roundFloor(add, 14, 0, y++, 0, WOOD);
    storey(10, WHITE);
    roundFloor(add, 10, 2, y++, 2, SLATE);
    storey(8, WHITE);
    roundFloor(add, 10, 2, y++, 2, DARK);
    for (const size of [10, 8, 6]) {
      const at = 7 - size / 2;
      roundCourse(add, size, at, y, at, DARK, 0);
      roundFloor(add, size, at, y + 3, at, DARK);
      y += 4;
    }
    add('3941', GOLD, 6, y, 6);
  });
