import { addRun } from '@brick-workshop/engine/examples/layout';
import type { VehicleSpawn } from '@brick-workshop/game/game.ts';
import { WIDE, pile, roundFloor } from './icons.ts';
import { board, boardWidth } from './signs.ts';

/**
 * Vroom & Board: fine motors behind glass that is only as strong as a car is slow. The lot is on the
 * corner of Grand Stud Avenue, in world studs; the showroom stands at its back, facing north.
 */

export const DEALER = { x0: 1606, z0: 1176, x1: 1656, z1: 1226 } as const;
export const SHOWROOM = { width: 40, depth: 24, height: 58 } as const;
/** The showroom's corner on the map. */
export const SHOWROOM_AT = { x: DEALER.x0 + 5, z: DEALER.z1 - SHOWROOM.depth - 1 } as const;

const [WHITE, BLACK, RED, STEEL] = [15, 0, 4, 71];
const CLEAR = 47;
/** A pane six studs wide and five bricks tall, and a column as tall. */
const [PANE, COLUMN] = ['59349', '2453b'];
/** Plates up to the top of the glass: two panes of five bricks, with a band between them. */
const GLASS_TOP = 36;
/** Where the columns between the glass stand along the front, twelve studs apart. */
const COLUMNS = [0, 13, 26, 39] as const;

/** Glass on three sides, a wall at the back, a turntable, and the name along the roof. */
export function buildShowroom(): ReturnType<typeof pile>['pieces'] {
  const { pieces, add } = pile();
  const { width: w, depth: d } = SHOWROOM;
  // The back wall, with a red line along it.
  for (let course = 0; course < GLASS_TOP / 3; course++)
    addRun(add, 'brick', course === 5 ? RED : WHITE, 'x', 0, course * 3, 0, w);
  // Two rows of panes, columns between them, and a band over each.
  for (const [y, band] of [
    [0, WHITE],
    [18, RED],
  ] as const) {
    for (const x of COLUMNS) add(COLUMN, WHITE, x, y, d - 1);
    for (const x of COLUMNS.slice(0, -1))
      // A way in under the upper row, for whoever has not brought a car.
      for (const at of [x + 1, x + 7]) if (y || at !== 20) add(PANE, CLEAR, at, y, d - 1, 90);
    for (const x of [0, w - 1]) {
      for (const z of [1, 2, 9, 16]) add(COLUMN, WHITE, x, y, z);
      for (const z of [3, 10, 17]) add(PANE, CLEAR, x, y, z);
      addRun(add, 'brick', band, 'z', x, y + 15, 1, d - 2);
    }
    addRun(add, 'brick', band, 'x', 0, y + 15, d - 1, w);
  }
  // The roof: two rows of planks, and a third over where they meet.
  for (let x = 0; x < w; x += 2) {
    for (const z of [0, 12]) add(WIDE[12]!, WHITE, x, GLASS_TOP, z);
    add(WIDE[8]!, STEEL, x, GLASS_TOP + 1, 8);
  }
  for (const z of [0, d - 1]) addRun(add, 'plate', RED, 'x', 0, GLASS_TOP + 1, z, w);
  const name = 'VROOM';
  board(add, name, Math.floor((w - boardWidth(name)) / 2), GLASS_TOP + 1, d - 2, WHITE, RED);
  // The turntable, and a desk nobody has ever been seen behind.
  roundFloor(add, 14, 13, 0, 7, WHITE);
  addRun(add, 'brick', BLACK, 'x', 16, 0, 3, 8);
  addRun(add, 'tile', WHITE, 'x', 16, 3, 3, 8);
  return pieces;
}

/** A flag on a tall pole, along the forecourt. */
export const FLAG = { width: 4, depth: 2, height: 45 } as const;
export function buildFlag(color: number): ReturnType<typeof pile>['pieces'] {
  const { pieces, add } = pile();
  add('3003', BLACK, 0, 0, 0);
  for (let course = 1; course < 15; course++)
    if (course > 9 && course < 14) add('3010', course === 12 ? WHITE : color, 0, course * 3, 0, 90);
    else add('3062b', WHITE, 0, course * 3, 0);
  return pieces;
}

/** The ground the lot stands on, and the showpiece on it, a plate up on its turntable. */
const LAYER = 4;
const [middle, inside, outside] = [
  SHOWROOM_AT.x + SHOWROOM.width / 2,
  SHOWROOM_AT.z + 10,
  DEALER.z0 + 13,
];
/** The one that goes round. */
export const SHOWPIECE = 'fancy0';
/** What is for sale, or at any rate there. Five at most: each is a car more to draw. */
export const FANCY_CARS: readonly VehicleSpawn[] = [
  {
    id: SHOWPIECE,
    kind: 'supercar',
    x: middle,
    z: inside,
    heading: 'north',
    layer: LAYER,
    paint: 4,
  },
  {
    id: 'fancy1',
    kind: 'supercar',
    x: middle + 14,
    z: inside,
    heading: 'north',
    layer: LAYER,
    paint: 27,
  },
  {
    id: 'fancy2',
    kind: 'racecar',
    x: middle - 14,
    z: inside,
    heading: 'north',
    layer: LAYER,
    paint: 15,
  },
  { id: 'fancy3', kind: 'supercar', x: middle + 21, z: outside, heading: 'north', paint: 272 },
  { id: 'fancy4', kind: 'racecar', x: middle - 21, z: outside, heading: 'north', paint: 5 },
];
/** Whether a vehicle, by its ID, belongs to the dealer. */
export const isFancy = (id: string | null | undefined) => /^fancy\d$/.test(id ?? '');
/** Whether a spot, in world studs, is still on the dealer's lot. */
export const onLot = ({ x, z }: { x: number; z: number }) =>
  x > DEALER.x0 - 2 && x < DEALER.x1 + 2 && z > DEALER.z0 - 2 && z < DEALER.z1 + 2;
