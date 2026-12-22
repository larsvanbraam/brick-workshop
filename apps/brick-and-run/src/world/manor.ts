import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { gable, room } from './homes.ts';
import type { Design } from './homes.ts';
import { WIDE, floor, pile, roundCourse, roundFloor } from './icons.ts';
import type { Add, Box } from './icons.ts';

/** Bricksby Manor and what stands in its grounds. Everything faces +z. */

const [WHITE, STONE, TRIM, ROOF, GOLD, GREEN, GLASS] = [15, 19, 71, 378, 14, 2, 43];
const BAND = { 0: STONE, 6: STONE };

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

/** A parapet with gaps in it, like a balustrade. */
const balustrade = (add: Add, { x, z, w, d }: Box, y: number) =>
  addRing(add, 'brick', WHITE, x, z, w, d, y, 0, (cx, cz) => (cx + cz) % 4 === 1);

/** A roof going up in steps, each two studs in from the one below. Gives the height of its top. */
function stepped(add: Add, box: Box, y: number, steps: number) {
  for (let i = 0; i < steps; i++) {
    const step = { x: box.x + i * 2, z: box.z + i * 2, w: box.w - i * 4, d: box.d - i * 4 };
    addRing(add, 'brick', ROOF, step.x, step.z, step.w, step.d, y, i);
    floor(add, step, y + 3, ROOF);
    y += 4;
  }
  return y;
}

/** The middle of the house: a portico two storeys tall, a third storey and a glass dome on top. */
export const manorHall = () =>
  design(28, 24, 97, WHITE, (add) => {
    const hall: Box = { x: 0, z: 0, w: 28, d: 18 };
    const ground = room(add, hall, 0, WHITE, TRIM, {
      door: 12,
      front: [2, 6, 20, 24],
      back: [2, 6, 13, 20, 24],
      band: BAND,
    });
    floor(add, hall, ground, STONE);
    const upper = room(add, hall, ground + 1, WHITE, TRIM, {
      front: [2, 6, 11, 15, 20, 24],
      back: [2, 6, 13, 20, 24],
      band: BAND,
    });
    floor(add, hall, upper, STONE);
    for (const x of [1, 8, 18, 25]) {
      add('3022', STONE, x, 0, 22);
      for (let i = 0; i < 14; i++) add('3941', WHITE, x, 1 + i * 3, 22);
      add('3022', STONE, x, 43, 22);
    }
    floor(add, { x: 0, z: 0, w: 28, d: 24 }, 44, STONE);
    // The front over the columns: a stepped gable with a gold brick in it.
    [28, 22, 16, 10, 4].forEach((width, i) => {
      const x = (28 - width) / 2;
      const y = 45 + i * 3;
      if (i === 1 || i === 2) {
        addRun(add, 'brick', WHITE, 'x', x, y, 23, width / 2 - 2);
        addRun(add, 'brick', GOLD, 'x', 12, y, 23, 4);
        addRun(add, 'brick', WHITE, 'x', 16, y, 23, width / 2 - 2);
      } else addRun(add, 'brick', WHITE, 'x', x, y, 23, width);
    });
    const top: Box = { x: 4, z: 2, w: 20, d: 14 };
    const eaves = room(add, top, 45, STONE, TRIM, {
      front: [2, 6, 12, 16],
      back: [2, 6, 12, 16],
      sides: [3, 9],
      band: { 6: WHITE },
    });
    floor(add, top, eaves, WHITE);
    balustrade(add, top, eaves + 1);
    // The dome.
    [WHITE, GLASS, GLASS, GLASS, WHITE].forEach((color, course) =>
      roundCourse(add, 10, 9, eaves + 1 + course * 3, 4, color, course),
    );
    roundFloor(add, 10, 9, eaves + 16, 4, ROOF);
    roundCourse(add, 8, 10, eaves + 17, 5, ROOF, 0);
    roundFloor(add, 8, 10, eaves + 20, 5, ROOF);
    add('3003', ROOF, 13, eaves + 21, 8);
    add('3941', GOLD, 13, eaves + 24, 8);
    add('3062b', GOLD, 13, eaves + 27, 8);
    addRun(add, 'plate', GOLD, 'x', 13, eaves + 30, 8, 1);
  });

/** Two storeys of tall windows under a stepped roof, either side of the hall. */
export const manorWing = () =>
  design(24, 16, 55, WHITE, (add) => {
    const wing: Box = { x: 0, z: 0, w: 24, d: 16 };
    let y = 0;
    for (let storey = 0; storey < 2; storey++) {
      const windows = [1, 5, 11, 17, 21];
      y = room(add, wing, y, WHITE, TRIM, { front: windows, back: windows, band: BAND });
      floor(add, wing, y++, STONE);
    }
    balustrade(add, wing, y);
    stepped(add, { x: 2, z: 2, w: 20, d: 12 }, y, 2);
    add('3003', STONE, 6, y + 8, 7);
  });

/** The square tower at each end. */
export const manorTower = () =>
  design(14, 20, 81, WHITE, (add) => {
    const tower: Box = { x: 0, z: 0, w: 14, d: 20 };
    let y = 0;
    for (let storey = 0; storey < 3; storey++) {
      y = room(add, tower, y, storey === 2 ? STONE : WHITE, TRIM, {
        front: [2, 6, 10],
        back: [2, 6, 10],
        sides: [4, 14],
        band: storey === 2 ? { 6: WHITE } : BAND,
      });
      floor(add, tower, y++, STONE);
    }
    y = stepped(add, tower, y, 3);
    add('3003', GOLD, 6, y, 9);
  });

/** Three bowls and a gold brick, which is what it all came from. */
export const fountain = () =>
  design(14, 14, 28, WHITE, (add) => {
    roundFloor(add, 14, 0, 0, 0, STONE);
    for (let course = 0; course < 2; course++)
      roundCourse(add, 14, 0, 1 + course * 3, 0, WHITE, course);
    roundFloor(add, 8, 3, 1, 3, GLASS);
    add('3003', STONE, 6, 2, 6);
    for (let i = 0; i < 2; i++) add('3941', WHITE, 6, 5 + i * 3, 6);
    add('3034', WHITE, 3, 11, 6, 90);
    roundFloor(add, 8, 3, 12, 3, WHITE);
    roundCourse(add, 8, 3, 13, 3, WHITE, 0);
    for (let i = 0; i < 2; i++) add('3941', GLASS, 6, 13 + i * 3, 6);
    add('3020', WHITE, 5, 19, 6, 90);
    add('3001', GOLD, 5, 20, 6, 90);
    for (const [x, z] of [
      [6, 3],
      [6, 10],
      [3, 6],
      [10, 6],
    ] as const)
      for (let i = 0; i < 2; i++) add('3062b', GLASS, x, 2 + i * 3, z);
    for (const x of [6, 7]) add('3062b', GLASS, x, 23, 6);
    for (const x of [6, 7]) add('3024', GLASS, x, 26, 6);
    add('3023b', GLASS, 6, 27, 6, 90);
  });

/** A clipped hedge, two studs thick, along x. */
export const hedge = (length: number) =>
  design(length, 2, 12, GREEN, (add) => {
    for (let course = 0; course < 4; course++) {
      const inset = course % 2 ? 2 : 0;
      if (inset) for (const x of [0, length - 2]) add('3003', GREEN, x, course * 3, 0);
      for (let x = inset; x + 4 <= length - inset; x += 4) add('3001', GREEN, x, course * 3, 0, 90);
    }
  });

/** A gatepost, with a lamp on it. */
export const gatepost = () =>
  design(4, 4, 32, WHITE, (add) => {
    for (let course = 0; course < 7; course++)
      addRing(
        add,
        'brick',
        course === 0 || course === 6 ? STONE : WHITE,
        0,
        0,
        4,
        4,
        course * 3,
        course,
      );
    add('3031', STONE, 0, 21, 0);
    add('3003', WHITE, 1, 22, 1);
    for (let i = 0; i < 2; i++) add('3941', 46, 1, 25 + i * 3, 1);
    add('3022', GOLD, 1, 31, 1);
  });

/** A square maze of hedges, a stud thick, with gold at the end of it. */
export const maze = (size: number) =>
  design(size, size, 12, GREEN, (add) => {
    const middle = size / 2;
    for (let ring = 0; ring * 8 + 10 <= size; ring++) {
      const [at, wide] = [ring * 4, size - ring * 8];
      // The way in changes side from one ring to the next.
      const open = (x: number, z: number) =>
        Math.abs(x + 0.5 - middle) < 2 && (ring % 2 ? z < middle : z > middle);
      for (let course = 0; course < 4; course++)
        addRing(add, 'brick', GREEN, at, at, wide, wide, course * 3, course, open);
      // A dead end beside every other way in.
      if (ring * 8 + 18 <= size)
        for (let course = 0; course < 4; course++)
          addRun(add, 'brick', GREEN, 'x', at + 1, course * 3, middle, 3);
    }
    add('3003', STONE, middle - 1, 0, middle - 1);
    add('3003', GOLD, middle - 1, 3, middle - 1);
  });

/** Two loungers under a parasol. */
export const parasol = () =>
  design(8, 6, 17, 4, (add) => {
    for (const x of [0, 6]) {
      add('3795', WHITE, x, 0, 0);
      add('3022', 4, x, 1, 0);
      add('3003', WHITE, x, 1, 4);
    }
    for (let i = 0; i < 5; i++) add('3062b', WHITE, 3, i * 3, 3);
    add('3031', 4, 2, 15, 1);
    add('3022', WHITE, 3, 16, 2);
  });

/** A net across the court. */
export const net = () =>
  design(18, 1, 6, WHITE, (add) => {
    for (const x of [0, 17]) add('3005', 0, x, 0, 0);
    addRun(add, 'brick', GLASS, 'x', 1, 0, 0, 16);
    addRun(add, 'brick', WHITE, 'x', 0, 3, 0, 18);
  });

/** Planks out over the water, on a row of posts: along x, `length` studs. */
export const jetty = (length: number) =>
  design(length, 6, 7, 28, (add) => {
    for (let x = 0; x < length; x += 6) for (const z of [0, 2, 4]) add('3003', 70, x, 0, z);
    floor(add, { x: 0, z: 0, w: length, d: 6 }, 3, 28, 'x');
    for (let x = 0; x < length; x += 12) add('3005', WHITE, x, 4, 0);
  });

/** A motor yacht, bow to -z: a white hull with a gold line, and two decks of dark glass. */
export const yacht = () =>
  design(12, 42, 34, WHITE, (add) => {
    const hull = [
      { x: 0, z: 10, w: 12, d: 32 },
      { x: 2, z: 4, w: 8, d: 6 },
      { x: 4, z: 0, w: 4, d: 4 },
    ];
    for (const { x, z, w, d } of hull)
      for (let course = 0; course < 3; course++)
        addRing(add, 'brick', course === 1 ? GOLD : WHITE, x, z, w, d, course * 3, course);
    // Bulkheads, under where the planks of the deck meet.
    for (const z of [14, 20, 28, 33])
      for (let course = 0; course < 3; course++)
        addRun(add, 'brick', WHITE, 'x', 1, course * 3, z, 10);
    for (const x of [4, 6]) for (const z of [0, 14, 28]) add(WIDE[14]!, 28, x, 9, z);
    for (const x of [2, 8]) {
      for (const z of [4, 18]) add(WIDE[14]!, 28, x, 9, z);
      add(WIDE[10]!, 28, x, 9, 32);
    }
    for (const x of [0, 10]) {
      for (const z of [10, 24]) add(WIDE[14]!, 28, x, 9, z);
      add(WIDE[4]!, 28, x, 9, 38);
    }
    const saloon: Box = { x: 2, z: 14, w: 8, d: 18 };
    [WHITE, GLASS, GLASS, WHITE].forEach((color, course) =>
      addRing(add, 'brick', color, 2, 14, 8, 18, 10 + course * 3, course),
    );
    floor(add, saloon, 22, WHITE);
    [WHITE, GLASS].forEach((color, course) =>
      addRing(add, 'brick', color, 2, 18, 8, 8, 23 + course * 3, course),
    );
    floor(add, { x: 2, z: 18, w: 8, d: 8 }, 29, WHITE);
    add('3003', WHITE, 5, 30, 21);
    add('3022', GOLD, 5, 33, 21);
  });

/** Where the gardener keeps the mower. */
export const gardenHouse = () =>
  design(12, 8, 33, ROOF, (add) => {
    const house: Box = { x: 0, z: 1, w: 12, d: 6 };
    gable(
      add,
      house,
      room(add, house, 0, STONE, WHITE, { door: 4, front: [1, 9], back: [5] }),
      ROOF,
      STONE,
    );
  });
