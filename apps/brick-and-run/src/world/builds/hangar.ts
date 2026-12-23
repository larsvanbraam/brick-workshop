import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import type { Design } from './homes.ts';
import { floor, pile, repeat, walls } from './icons.ts';
import type { Add } from './icons.ts';

/**
 * What stands about an airfield: planes that stay where they are, helicopters, and all that drives
 * round them. Aircraft have their noses to -z, as the airliner does; vehicles drive toward +z.
 */

const [WHITE, STONE, DARK, BLACK, YELLOW, ORANGE, GLASS, LAMP] = [15, 71, 72, 0, 14, 25, 43, 46];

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

/** A little plane with one propeller, which it is waiting for a reason to turn. */
export const propPlane = (color: number, trim: number): Design =>
  design(16, 14, 17, color, (add) => {
    for (const [x, z] of [[7, 2], [4, 4], [10, 4]] as const) add('3003', BLACK, x, 0, z); // prettier-ignore
    add('91988', STONE, 7, 3, 0);
    for (const x of [0, 8]) add('3035', color, x, 4, 4, 90);
    add('3666', BLACK, 5, 4, 0, 90);
    add('3004', STONE, 7, 5, 0, 90);
    add('3022', trim, 7, 4, 2);
    // The engine, the cockpit and the way back to the tail.
    add('3024', trim, 7, 4, 1);
    add('3024', trim, 8, 4, 1);
    add('2456', trim, 7, 5, 1);
    add('3020', color, 7, 4, 8);
    add('3022', color, 7, 4, 12);
    add('2456', color, 7, 5, 7);
    add('3004', color, 7, 5, 13, 90);
    add('3003', GLASS, 7, 8, 4);
    add('3003', color, 7, 8, 6);
    add('3795', trim, 7, 8, 8);
    add('3020', color, 7, 11, 4);
    add('3034', trim, 4, 9, 12, 90);
    add('3003', color, 7, 10, 12);
    add('3004', trim, 7, 13, 13, 90);
    add('3023b', WHITE, 7, 16, 13, 90);
  });

/** A private jet: the wheels of somebody who cannot be seen on a bus. */
export const jet = (stripe: number): Design =>
  design(18, 24, 23, WHITE, (add) => {
    for (const z of [3, 14]) add('3003', BLACK, 8, 0, z);
    add('4282', STONE, 8, 3, 1);
    // The wings, through the hull, which a stripe runs along.
    for (const z of [10, 12])
      for (const x of [1, 9]) add('3034', z === 10 ? WHITE : stripe, x, 4, z, 90);
    add('3034', WHITE, 8, 4, 2);
    add('3020', WHITE, 8, 4, 14);
    add('3034', WHITE, 8, 5, 2);
    add('2445', WHITE, 8, 5, 10);
    add('3007', stripe, 8, 6, 1);
    add('3007', stripe, 8, 6, 9);
    add('2456', stripe, 8, 6, 17);
    add('3003', GLASS, 8, 9, 3);
    for (const z of [5, 9, 13]) add('3001', z === 13 ? WHITE : GLASS, 8, 9, z);
    add('2456', WHITE, 8, 9, 17);
    add('4282', WHITE, 8, 12, 3);
    add('3020', WHITE, 8, 12, 19);
    // An engine either side of the tail, and the tail over them.
    add('3795', WHITE, 6, 13, 16, 90);
    for (const x of [6, 10]) add('3001', STONE, x, 14, 14);
    add('3003', WHITE, 8, 13, 19);
    add('3003', stripe, 8, 16, 19);
    add('3003', stripe, 8, 19, 20);
    add('3034', WHITE, 5, 22, 20, 90);
  });

/** A freighter, wide enough to swallow a lorry, with its wings and its engines up on top. */
export const freighter = (color: number): Design =>
  design(36, 38, 35, color, (add) => {
    for (const [x, z] of [
      [17, 4],
      [15, 20],
      [19, 20],
      [15, 23],
      [19, 23],
    ] as const)
      // prettier-ignore
      add('3003', BLACK, x, 0, z);
    for (const z of [4, 20, 23]) add('3795', DARK, 15, 3, z, 90);
    const hull = { x: 15, z: 0, w: 6, d: 36 };
    floor(add, hull, 4, DARK, 'z', [10, 14, 12]);
    for (let course = 0; course < 4; course++)
      // The cockpit's windows go all round the nose.
      addRing(
        add,
        'brick',
        course === 1 ? WHITE : color,
        15,
        0,
        6,
        36,
        5 + course * 3,
        course,
        (_, z) => course === 2 && z < 3,
      );
    addRing(add, 'brick', GLASS, 15, 0, 6, 3, 11, 0, (x, z) => z === 2 && x > 15 && x < 20);
    // A bulkhead, for the middle of the roof to stand on.
    for (let i = 0; i < 4; i++) addRun(add, 'brick', DARK, 'x', 16, 5 + i * 3, 20, 4);
    floor(add, hull, 17, color, 'z', [14, 12, 10]);
    for (const z of [13, 19]) {
      for (const x of [2, 18]) add('3027', z === 19 ? WHITE : color, x, 18, z, 90);
      add('3027', color, 10, 19, z, 90);
    }
    for (const x of [4, 10, 24, 30]) {
      const y = x === 10 || x === 24 ? 20 : 19;
      add('3001', STONE, x, y, 13);
      add('3022', BLACK, x, y + 3, 13);
    }
    for (let i = 0; i < 4; i++) add('2456', i === 2 ? WHITE : color, 17, 18 + i * 3, 30);
    add('3022', color, 17, 30, 32);
    add('3027', color, 10, 31, 31, 90);
    add('3001', WHITE, 17, 32, 32);
  });

/** A helicopter, its rotor still. */
export const chopper = (color: number, trim: number): Design =>
  design(16, 20, 17, color, (add) => {
    for (const x of [6, 9]) {
      add('3460', BLACK, x, 0, 4);
      for (const z of [5, 10]) add('3062b', BLACK, x, 1, z);
    }
    add('3035', trim, 6, 4, 4);
    add('3010', color, 6, 5, 4, 90);
    for (const z of [5, 7, 9]) add('3001', z === 7 ? WHITE : color, 6, 5, z, 90);
    add('3010', trim, 6, 5, 11, 90);
    add('3010', GLASS, 6, 8, 4, 90);
    add('3001', GLASS, 6, 8, 5, 90);
    add('3001', color, 6, 8, 7, 90);
    add('3006', color, 7, 8, 9);
    add('3035', color, 6, 11, 4);
    add('3003', trim, 7, 11, 17);
    add('3022', trim, 7, 14, 17);
    add('3941', DARK, 7, 12, 7);
    add('4282', BLACK, 0, 15, 7, 90);
    add('4282', BLACK, 7, 16, 0);
  });

/** Wheels, a deck and what every small thing on an apron is built up from. */
function chassis(add: Add, length: number, color: number) {
  for (const x of [0, 3]) for (const z of [0, length - 2]) add('3004', BLACK, x, 0, z);
  for (let z = 0; z < length; z += 6) add('3032', color, 0, 3, z);
}

/** A baggage tug, with nobody in it: it knows the way. */
export const tug = (color = YELLOW): Design =>
  design(4, 6, 15, color, (add) => {
    chassis(add, 6, color);
    add('3001', color, 0, 4, 4, 90);
    add('3010', DARK, 0, 4, 1, 90);
    add('3010', GLASS, 0, 7, 4, 90);
    for (const x of [0, 3]) for (const y of [4, 7]) add('3062b', WHITE, x, y, 0);
    add('3031', color, 0, 10, 0);
    add('3062b', LAMP, 1, 11, 1);
    add('3024', LAMP, 1, 14, 1);
  });

const CASES = [4, 1, 2, 5, 70, 320, 272, 27] as const;
/** A trailer of suitcases, no two alike and none of them yours. */
export const trailer = (pick = 0): Design =>
  design(4, 6, 10, STONE, (add) => {
    chassis(add, 6, STONE);
    const color = (i: number) => CASES[(i + pick) % CASES.length]!;
    for (let i = 0; i < 3; i++) {
      add('3003', color(i), 0, 4, i * 2);
      add('3003', color(i + 3), 2, 4, i * 2);
    }
    add('3001', color(6), 0, 7, 1, 90);
    add('3004', color(2), 1, 7, 4, 90);
  });

/** A fuel truck. */
export const tanker = (): Design =>
  design(4, 18, 17, ORANGE, (add) => {
    chassis(add, 18, DARK);
    for (const x of [0, 3]) add('3004', BLACK, x, 0, 8);
    for (let y = 4; y < 13; y += 3) {
      for (const x of [0, 2]) {
        add('3006', y === 7 ? WHITE : ORANGE, x, y, 0);
        add('3003', y === 7 ? WHITE : ORANGE, x, y, 10);
      }
    }
    add('3029', STONE, 0, 13, 0);
    add('3941', STONE, 1, 14, 5);
    addRing(add, 'brick', WHITE, 0, 13, 4, 5, 4, 0);
    addRing(add, 'brick', GLASS, 0, 13, 4, 5, 7, 1);
    add('3031', WHITE, 0, 10, 14);
    add('3710', WHITE, 0, 10, 13, 90);
    add('3710', LAMP, 0, 11, 15, 90);
  });

/** Steps on wheels, up to an airliner's door at its +z end. */
export const stairTruck = (): Design =>
  design(4, 12, 11, WHITE, (add) => {
    chassis(add, 12, WHITE);
    add('3001', WHITE, 0, 4, 0, 90);
    add('3010', GLASS, 0, 7, 1, 90);
    add('3020', WHITE, 0, 10, 0, 90);
    add('3001', YELLOW, 0, 4, 4, 90);
    for (const z of [6, 8, 10])
      for (const y of [4, 7]) add('3001', y === 7 ? YELLOW : WHITE, 0, y, z, 90);
  });

/** Containers shaped for a hold, in a row. */
export const crates = (colors: readonly number[]): Design =>
  design(colors.length * 5 - 1, 4, 10, colors[0]!, (add) => {
    colors.forEach((color, i) => {
      for (let course = 0; course < 3; course++)
        addRing(add, 'brick', course === 1 ? color : STONE, i * 5, 0, 4, 4, course * 3, course);
      add('3031', color, i * 5, 9, 0);
    });
  });

/** Cones in a row, a warning to wingtips. */
export const cones = (count: number): Design =>
  design(count * 4 - 2, 2, 4, ORANGE, (add) => {
    for (let i = 0; i < count; i++) {
      add('3022', ORANGE, i * 4, 0, 0);
      add('4589', ORANGE, i * 4, 1, 0);
    }
  });

/** A windsock. There is always wind in Brickami, and always from the same side. */
export const windsock = (): Design =>
  design(8, 2, 38, ORANGE, (add) => {
    add('3022', STONE, 0, 0, 0);
    for (let i = 0; i < 11; i++) add('3062b', WHITE, 0, 1 + i * 3, 0);
    add('3460', WHITE, 0, 34, 0, 90);
    for (const x of [0, 2, 4, 6]) add('3004', x % 4 ? WHITE : ORANGE, x, 35, 0, 90);
  });

/** Studs from the terminal to the end of a jet bridge. */
export const JET_BRIDGE = 42;
/** A jet bridge, from the terminal at its -z end to the side of a plane. */
export const jetBridge = (): Design =>
  design(4, JET_BRIDGE, 19, WHITE, (add) => {
    const joints = [12, 24, 36];
    for (const z of [0, ...joints.map((at) => at - 1), JET_BRIDGE - 2])
      for (const x of [0, 2]) {
        for (const y of [0, 3]) add('3003', STONE, x, y, z);
        add('3022', STONE, x, 6, z);
      }
    for (const [y, color] of [
      [7, STONE],
      [17, WHITE],
    ] as const) {
      // prettier-ignore
      for (const z of [0, 12, 24]) add('3029', color, 0, y, z);
      add('3032', color, 0, y, 36);
    }
    for (let course = 0; course < 3; course++)
      for (const x of [0, 3])
        addRun(add, 'brick', course ? GLASS : WHITE, 'z', x, 8 + course * 3, 0, JET_BRIDGE);
    for (let z = 5; z < JET_BRIDGE - 2; z += 12) add('3020', ORANGE, 0, 18, z, 90);
  });

/** A shed for a small plane, open at the front (+z), with a roof that goes up in steps. */
export const shed = (color: number): Design =>
  design(24, 18, 43, color, (add) => {
    const box = { x: 0, z: 0, w: 24, d: 18 };
    const open = (x: number, z: number, course: number) =>
      z === 17 && ((x >= 5 && x < 19 && course < 7) || (x >= 4 && x < 20 && course === 7));
    const y = walls(add, box, 0, [DARK, ...repeat([color], 6), WHITE, color], open);
    add('2465', color, 4, 21, 17, 90);
    let top = y;
    for (let i = 0; i < 4; i++) {
      const step = { x: i * 2, z: 0, w: 24 - i * 4, d: 18 };
      floor(add, step, top, STONE, 'x');
      if (i < 3)
        addRing(add, 'brick', i % 2 ? WHITE : color, i * 2 + 2, 0, 20 - i * 4, 18, top + 1, i);
      top += i < 3 ? 4 : 1;
    }
    for (const x of [8, 14]) add('3941', STONE, x, top, 8);
  });

/** The hut where the coffee is, and now and then somebody who knows about the weather. */
export const hut = (): Design =>
  design(12, 10, 33, WHITE, (add) => {
    const box = { x: 0, z: 0, w: 12, d: 10 };
    const door = (x: number, z: number, course: number) => z === 9 && x >= 2 && x < 5 && course < 5;
    let y = walls(
      add,
      box,
      0,
      [272, WHITE, WHITE, WHITE, WHITE, WHITE],
      (x, z, course) =>
        door(x, z, course) || (course > 1 && course < 5 && z === 9 && x > 5 && x < 11),
    );
    for (let i = 2; i < 5; i++) addRun(add, 'brick', GLASS, 'x', 6, i * 3, 9, 5);
    floor(add, box, y++, 272);
    // A lookout on the roof, as tall as a control tower dares to be out here.
    const cab = { x: 2, z: 2, w: 8, d: 6 };
    y = walls(add, cab, y, [WHITE, GLASS, GLASS]);
    floor(add, cab, y++, 272);
    add('3062b', LAMP, 5, y, 4);
    add('3024', LAMP, 5, y + 3, 4);
  });

/** A fuel pump on its island, and the tank that feeds it. */
export const fuelPump = (): Design =>
  design(12, 6, 13, 4, (add) => {
    for (const x of [0, 6]) add('3958', STONE, x, 0, 0);
    for (const x of [1, 4]) {
      add('3003', 4, x, 1, 2);
      add('3003', WHITE, x, 4, 2);
      add('3003', 4, x, 7, 2);
      add('3022', LAMP, x, 10, 2);
    }
    for (let i = 0; i < 3; i++)
      for (const z of [1, 3]) add('3001', i === 1 ? YELLOW : WHITE, 7, 1 + i * 3, z, 90);
    add('3031', WHITE, 7, 10, 1);
    add('3022', 4, 8, 11, 2);
    add('3022', 4, 8, 12, 2);
  });
