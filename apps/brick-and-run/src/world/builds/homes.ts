import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { WIDE, floor, pile, roundCourse, roundFloor } from './icons.ts';
import type { Add, Box } from './icons.ts';

/**
 * Homes and shops of different kinds, so no street is one house over and over. All face +z and fill
 * the lot their size names; the colours come from the district.
 */

export interface Coat {
  wall: number;
  /** A second wall colour, for an upper storey or a wing. */
  second: number;
  trim: number;
  roof: number;
  accent: number;
}

export interface Design {
  width: number;
  depth: number;
  /** Plates from its foot to its top. */
  height: number;
  /** What it is drawn in on the map and from afar. */
  color: number;
  build: () => Piece[];
}

const CLEAR = 47;
/** Courses in a storey, with room over a door six bricks tall. */
const STOREY = 7;

interface Room {
  /** Where the door goes along the front, four studs wide. */
  door?: number;
  /** Where windows go, two studs wide, along the front, the back and both sides. */
  front?: readonly number[];
  back?: readonly number[];
  sides?: readonly number[];
  /** An open bay in the front, from and to, five bricks tall. */
  bay?: readonly [from: number, to: number];
  /** A band of another colour, by course. */
  band?: Readonly<Record<number, number>>;
}

/** Four walls with their door and windows. Gives the height of their top. */
export function room(add: Add, box: Box, y: number, wall: number, frame: number, plan: Room = {}) {
  const { x, z, w, d } = box;
  const { door, front = [], back = [], sides = [], bay, band = {} } = plan;
  const window = (at: readonly number[], i: number, course: number) =>
    course >= 2 && course < 5 && at.some((from) => i >= from && i < from + 2);
  for (let course = 0; course < STOREY; course++)
    addRing(add, 'brick', band[course] ?? wall, x, z, w, d, y + course * 3, course, (cx, cz) => {
      const [i, k] = [cx - x, cz - z];
      if (k === d - 1) {
        if (door !== undefined && course < 6 && i >= door && i < door + 4) return true;
        if (bay && course < 5 && i >= bay[0] && i < bay[1]) return true;
        return window(front, i, course);
      }
      if (k === 0) return window(back, i, course);
      return (i === 0 || i === w - 1) && window(sides, k, course);
    });
  const glaze = (gx: number, gz: number, rotation: 0 | 90) => {
    add('60593', frame, gx, y + 6, gz, rotation);
    add('60602', CLEAR, gx, y + 6, gz, rotation);
  };
  if (door !== undefined) add('60596', frame, x + door, y, z + d - 1, 90);
  for (const i of front) glaze(x + i, z + d - 1, 90);
  for (const i of back) glaze(x + i, z, 90);
  for (const k of sides) for (const gx of [x, x + w - 1]) glaze(gx, z + k, 0);
  return y + STOREY * 3;
}

/** A gabled roof with eaves a stud out at the front and the back. */
export function gable(add: Add, { x, z, w, d }: Box, y: number, roof: number, end: number) {
  for (let k = 0; k < d / 2; k++) {
    const at = y + k * 3;
    for (let i = 0; i < w; i += 2) {
      add('3039', roof, x + i, at, z + k - 1, 0);
      add('3039', roof, x + i, at, z + d - 1 - k, 180);
    }
    const inside = d - 2 - k * 2;
    if (inside > 0)
      for (const gx of [x, x + w - 1]) addRun(add, 'brick', end, 'z', gx, at, z + k + 1, inside);
  }
  for (let i = 0; i < w; i += 2) add('3043', roof, x + i, y + (d / 2) * 3, z + d / 2 - 1, 0);
}

const post = (add: Add, color: number, x: number, y: number, z: number, courses: number) => {
  for (let i = 0; i < courses; i++) add('3062b', color, x, y + i * 3, z);
};

/** Low and wide, its flat roof reaching out over a porch on posts. */
export function bungalow({ wall, trim, accent }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const house: Box = { x: 0, z: 0, w: 14, d: 8 };
    const top = room(add, house, 0, wall, trim, {
      door: 8,
      front: [2, 5],
      back: [3, 8],
      sides: [3],
      band: { 0: trim },
    });
    for (const x of [0, 5, 13]) post(add, trim, x, 0, 11, STOREY);
    floor(add, { ...house, d: 12 }, top, trim);
    addRing(add, 'plate', accent, 0, 0, 14, 12, top + 1, 0);
    // A chimney, for the look of it.
    for (let i = 0; i < 3; i++) add('3003', 320, 2, top + 1 + i * 3, 2);
    return pieces;
  };
  return { width: 14, depth: 12, height: 31, color: trim, build };
}

/** Up on legs out of the reach of high water, with steps to its deck. */
export function stilts({ wall, trim, roof }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const legs = 4;
    for (const x of [0, 10])
      for (const z of [1, 9]) for (let i = 0; i < legs; i++) add('3003', 70, x, i * 3, z);
    let y = legs * 3;
    // Beams across the legs, and the deck across the beams.
    for (const z of [1, 9]) add('2445', 308, 0, y, z, 90);
    y += 1;
    floor(add, { x: 0, z: 1, w: 12, d: 10 }, y++, 28);
    const cabin: Box = { x: 0, z: 1, w: 12, d: 6 };
    const top = room(add, cabin, y, wall, trim, { door: 6, front: [2], back: [2, 7], sides: [2] });
    gable(add, cabin, top, roof, wall);
    // A rail round the deck, open where the steps come up.
    for (const x of [0, 2, 4, 11]) add('3005', trim, x, y, 10);
    // The steps, each a brick lower than the last.
    for (let i = 0; i < legs; i++)
      for (let k = 0; k <= i; k++) add('3003', 28, 6, k * 3, 11 + (legs - 1 - i) * 2);
    return pieces;
  };
  return { width: 12, depth: 19, height: 47, color: roof, build };
}

/** Two storeys and a wing, with a garage under a roof garden. */
export function villa({ wall, second, trim, accent }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const main: Box = { x: 0, z: 0, w: 10, d: 10 };
    const wing: Box = { x: 10, z: 0, w: 8, d: 8 };
    let y = room(add, main, 0, wall, trim, {
      door: 3,
      back: [2, 6],
      sides: [4],
      band: { 0: trim },
    });
    room(add, wing, 0, second, trim, { bay: [2, 6], back: [3] });
    floor(add, main, y, trim);
    floor(add, wing, y, trim);
    y += 1;
    // The garden on the garage, behind a hedge.
    for (let x = 10; x < 18; x += 2) add('3003', 2, x, y, 6);
    for (const x of [12, 15]) add('3941', 10, x, y + 3, 6);
    const top = room(add, main, y, second, trim, { front: [1, 4, 7], back: [2, 6], sides: [4] });
    floor(add, main, top, trim);
    addRing(add, 'brick', wall, 0, 0, 10, 10, top + 1, 0);
    addRing(add, 'tile', accent, 0, 0, 10, 10, top + 4, 1);
    return pieces;
  };
  return { width: 18, depth: 10, height: 48, color: trim, build };
}

/** Tall and narrow, its front going up in steps past the roof. */
export function townhouse({ wall, second, trim, roof }: Coat, storeys: number): Design {
  const build = () => {
    const { pieces, add } = pile();
    const house: Box = { x: 0, z: 1, w: 8, d: 8 };
    let y = 0;
    for (let storey = 0; storey < storeys; storey++) {
      y = room(add, house, y, storey ? wall : second, trim, {
        ...(storey ? { front: [1, 5] } : { door: 2 }),
        back: [3],
      });
      floor(add, house, y++, trim);
    }
    // The steps of the front, with a round window's worth of trim on each.
    [8, 6, 4, 2].forEach((width, i) => {
      const x = (8 - width) / 2;
      for (let course = 0; course < 2; course++)
        addRun(add, 'brick', wall, 'x', x, y + (i * 2 + course) * 3, 8, width);
    });
    // The roof behind it: low, in two steps.
    let ry = y;
    for (const step of [
      { x: 0, z: 1, w: 8, d: 6 },
      { x: 2, z: 2, w: 4, d: 4 },
    ]) {
      addRing(add, 'brick', roof, step.x, step.z, step.w, step.d, ry, 0);
      floor(add, step, ry + 3, roof);
      ry += 4;
    }
    addRun(add, 'plate', trim, 'x', 3, y + 24, 8, 2);
    return pieces;
  };
  return { width: 8, depth: 9, height: storeys * 22 + 25, color: roof, build };
}

/** A shop under a striped awning, with somebody living over it. */
export function awning({ wall, trim, accent }: Coat, width: number): Design {
  const build = () => {
    const { pieces, add } = pile();
    const shop: Box = { x: 0, z: 0, w: width, d: 10 };
    const middle = width / 2 - 2;
    const y = room(add, shop, 0, 15, trim, {
      door: middle,
      front: [1, middle + 5],
      back: [middle],
      band: { 0: accent, 1: accent },
    });
    // The floor over it is the awning too: stripes reaching out over the pavement.
    for (let x = 0; x < width; x += 2) add(WIDE[14]!, (x / 2) % 2 ? 15 : accent, x, y, 0);
    const top = room(add, shop, y + 1, wall, trim, {
      front: [1, middle + 1, width - 3],
      back: [middle],
      sides: [4],
    });
    floor(add, shop, top, trim);
    addRing(add, 'brick', trim, 0, 0, width, 10, top + 1, 0);
    // The front goes up a little in the middle, as shop fronts do.
    addRun(add, 'brick', accent, 'x', 2, top + 4, 9, width - 4);
    addRun(add, 'brick', trim, 'x', 4, top + 7, 9, width - 8);
    return pieces;
  };
  return { width, depth: 14, height: 53, color: accent, build };
}

export type Treat = 'cup' | 'cake' | 'stack';

/** A low diner in stripes, with what it sells on the roof, larger than life. */
export function diner({ accent, trim }: Coat, treat: Treat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const hall: Box = { x: 0, z: 0, w: 16, d: 10 };
    const top = room(add, hall, 0, 15, trim, {
      door: 6,
      front: [1, 3, 11, 13],
      back: [3, 7, 11],
      sides: [3, 5],
      band: { 1: accent, 5: accent },
    });
    floor(add, hall, top, accent);
    const y = top + 1;
    const [x, z] = [4, 1];
    if (treat === 'cup') {
      // Coffee, black, in a cup with a handle, on a saucer.
      for (let course = 0; course < 5; course++)
        roundCourse(add, 8, x, y + course * 3, z, course === 2 ? accent : 15, course);
      roundFloor(add, 8, x, y + 15, z, 308);
      // The handle stands on the roof beside it.
      for (let course = 0; course < 4; course++) add('3004', 15, x + 8, y + course * 3, z + 3, 90);
    } else if (treat === 'cake') {
      // Three layers and a cherry.
      for (let course = 0; course < 2; course++)
        roundCourse(add, 8, x, y + course * 3, z, 13, course);
      roundFloor(add, 8, x, y + 6, z, 15);
      for (let course = 0; course < 2; course++)
        roundCourse(add, 6, x + 1, y + 7 + course * 3, z + 1, 70, course);
      roundFloor(add, 6, x + 1, y + 13, z + 1, 15);
      add('3941', 4, x + 3, y + 14, z + 3);
    } else {
      // A stack of pancakes, butter on top.
      for (let layer = 0; layer < 4; layer++) {
        roundCourse(add, 8, x, y + layer * 4, z, 84, layer);
        roundFloor(add, 8, x, y + layer * 4 + 3, z, layer === 3 ? 308 : 28);
      }
      add('3003', 14, x + 3, y + 16, z + 3);
    }
    return pieces;
  };
  const height = { cup: 38, cake: 39, stack: 41 }[treat];
  return { width: 16, depth: 10, height, color: accent, build };
}

/** A shop with a round turret at its corner. */
export function turret({ wall, second, trim, roof, accent }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const shop: Box = { x: 8, z: 0, w: 10, d: 10 };
    let y = 0;
    let round = 0;
    for (let storey = 0; storey < 2; storey++) {
      const top = room(add, shop, y, storey ? wall : second, trim, {
        ...(storey ? { front: [1, 4, 7] } : { door: 3 }),
        back: [2, 6],
      });
      for (let course = 0; course < STOREY; course++, round++)
        roundCourse(
          add,
          8,
          0,
          y + course * 3,
          2,
          course > 1 && course < 5 ? 43 : storey ? wall : second,
          round,
        );
      floor(add, shop, top, trim);
      roundFloor(add, 8, 0, top, 2, trim);
      y = top + 1;
    }
    addRing(add, 'brick', accent, 8, 0, 10, 10, y, 0);
    // The turret goes on up, to a stepped cap and a point.
    for (let course = 0; course < 4; course++, round++)
      roundCourse(add, 8, 0, y + course * 3, 2, course === 1 || course === 2 ? 43 : wall, round);
    roundFloor(add, 8, 0, y + 12, 2, roof);
    for (let course = 0; course < 2; course++)
      roundCourse(add, 6, 1, y + 13 + course * 3, 3, roof, course);
    roundFloor(add, 6, 1, y + 19, 3, roof);
    add('3941', roof, 3, y + 20, 5);
    return pieces;
  };
  return { width: 18, depth: 10, height: 67, color: roof, build };
}

/** Pump and Circumstance: a canopy over two pumps, and a booth to pay in. */
export function pumps({ accent, trim }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const booth: Box = { x: 0, z: 0, w: 8, d: 8 };
    const top = room(add, booth, 0, 15, trim, { door: 3, sides: [3], band: { 5: accent } });
    floor(add, booth, top, accent);
    // Four legs, two beams, and the canopy across them.
    for (const x of [10, 22])
      for (const z of [1, 9]) for (let i = 0; i < 8; i++) add('3003', 15, x, i * 3, z);
    for (const z of [1, 9]) add(WIDE[14]!, 71, 10, 24, z, 90);
    floor(add, { x: 10, z: 0, w: 14, d: 12 }, 25, 15);
    addRing(add, 'brick', accent, 10, 0, 14, 12, 26, 0);
    addRing(add, 'tile', 15, 10, 0, 14, 12, 29, 1);
    for (const x of [14, 18]) {
      add('3003', accent, x, 0, 5);
      add('3003', 15, x, 3, 5);
      add('3003', 72, x, 6, 5);
    }
    return pieces;
  };
  return { width: 24, depth: 12, height: 30, color: accent, build };
}

/** A log cabin: one room under a steep dark roof, with a stack of firewood by the door. */
export function cabin(): Design {
  const build = () => {
    const { pieces, add } = pile();
    const house: Box = { x: 0, z: 1, w: 12, d: 8 };
    const top = room(add, house, 0, 70, 308, {
      door: 6,
      front: [2],
      back: [2, 7],
      sides: [3],
      band: { 1: 308, 3: 308, 5: 308 },
    });
    gable(add, house, top, 288, 70);
    for (let i = 0; i < 2; i++) add('3001', i ? 28 : 70, 1, i * 3, 10, 90);
    return pieces;
  };
  return { width: 12, depth: 12, height: 36, color: 288, build };
}

/** A fire lookout: a hut on a tall frame, glass all round. */
export function lookout(): Design {
  const build = () => {
    const { pieces, add } = pile();
    for (const x of [0, 6])
      for (const z of [0, 6])
        for (let i = 0; i < 12; i++) add('3003', i % 4 === 3 ? 308 : 70, x, i * 3, z);
    // Across, since the deck's planks run front to back.
    for (const z of [0, 6]) add(WIDE[8]!, 308, 0, 36, z, 90);
    const deck: Box = { x: 0, z: 0, w: 8, d: 8 };
    floor(add, deck, 37, 28);
    for (const x of [0, 6]) add(WIDE[8]!, 28, x, 38, 0);
    for (let course = 0; course < 4; course++)
      addRing(add, 'brick', course && course < 3 ? 43 : 320, 0, 0, 8, 8, 39 + course * 3, course);
    floor(add, deck, 51, 288);
    for (let i = 0; i < 4; i++) add('3062b', i % 2 ? 15 : 4, 4, 52 + i * 3, 4);
    return pieces;
  };
  return { width: 8, depth: 8, height: 64, color: 288, build };
}
