import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import { WIDE, floor, pile, repeat, roundCourse, roundFloor, walls } from './icons.ts';
import type { Add, Box } from './icons.ts';
import type { Coat, Design } from './homes.ts';

/** Hotels for the beach side and factories for the works, of different kinds. All face +z. */

const GLASS = 43;

/** An opening four studs wide and six bricks tall in the middle of a front. */
const entrance =
  ({ w, d }: Box) =>
  (x: number, z: number, course: number) =>
    z === d - 1 && course < 6 && x >= w / 2 - 2 && x < w / 2 + 2;

/** Loading bays along a front, six studs wide with two between them. */
const bays =
  ({ w, d }: Box) =>
  (x: number, z: number, course: number) =>
    z === d - 1 && course < 5 && x >= 2 && x < w - 2 && (x - 2) % 8 < 6;

const stack = (add: Add, colors: readonly number[], x: number, y: number, z: number) =>
  colors.forEach((color, i) => add('3941', color, x, y + i * 3, z));

/** A slab with a balcony along every floor, and its name in lights up on the roof. */
export function balconyHotel({ wall, trim, accent }: Coat, storeys: number): Design {
  const build = () => {
    const { pieces, add } = pile();
    const slab: Box = { x: 0, z: 0, w: 16, d: 10 };
    let y = 0;
    for (let storey = 0; storey < storeys; storey++) {
      const colors = storey ? [wall, GLASS, GLASS, wall] : [accent, ...repeat([GLASS], 5), wall];
      y = walls(add, slab, y, colors, storey ? undefined : entrance(slab));
      // Each floor reaches two studs out past the front, with a rail along its edge.
      floor(add, { ...slab, d: 12 }, y++, trim, 'z', [12]);
      if (storey < storeys - 1) addRun(add, 'plate', accent, 'x', 0, y, 11, 16);
    }
    addRing(add, 'brick', wall, 0, 0, 16, 10, y, 0);
    for (const x of [3, 12]) for (let i = 0; i < 2; i++) add('3062b', 0, x, y + i * 3, 4);
    addRun(add, 'brick', accent, 'x', 2, y + 6, 4, 12);
    addRun(add, 'brick', 46, 'x', 2, y + 9, 4, 12);
    return pieces;
  };
  return { width: 16, depth: 12, height: 22 + (storeys - 1) * 13 + 12, color: wall, build };
}

/** Rounded at one end like the bow of a ship, striped like one too. */
export function roundedHotel({ wall, accent, trim }: Coat, storeys: number): Design {
  const build = () => {
    const { pieces, add } = pile();
    const wing: Box = { x: 10, z: 0, w: 10, d: 10 };
    let y = 0;
    let round = 0;
    for (let storey = 0; storey < storeys; storey++) {
      const colors = storey ? [wall, GLASS, GLASS, accent] : [wall, ...repeat([GLASS], 5), accent];
      const top = walls(add, wing, y, colors, storey ? undefined : entrance(wing));
      colors.forEach((color, i) => roundCourse(add, 10, 0, y + i * 3, 0, color, round++));
      floor(add, wing, top, trim);
      roundFloor(add, 10, 0, top, 0, trim);
      y = top + 1;
    }
    // The bridge: a smaller round of glass over the bow, and a mast.
    for (let i = 0; i < 2; i++) roundCourse(add, 6, 2, y + i * 3, 2, i ? accent : GLASS, round++);
    roundFloor(add, 6, 2, y + 6, 2, wall);
    stack(add, [accent, wall, accent], 4, y + 7, 4);
    addRing(add, 'brick', wall, 10, 0, 10, 10, y, 0);
    return pieces;
  };
  return { width: 20, depth: 10, height: 22 + (storeys - 1) * 13 + 16, color: accent, build };
}

/** Two wings round a pool, open to the street. */
export function courtHotel({ wall, second, trim, accent }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const parts: Box[] = [
      { x: 0, z: 0, w: 24, d: 8 },
      { x: 0, z: 8, w: 6, d: 10 },
      { x: 18, z: 8, w: 6, d: 10 },
    ];
    parts.forEach((box, i) => {
      let y = 0;
      for (let storey = 0; storey < (i ? 2 : 3); storey++) {
        const coat = storey % 2 ? second : wall;
        const colors = storey
          ? [coat, GLASS, GLASS, coat]
          : [coat, ...repeat([GLASS], 3), ...repeat([coat], 3)];
        y = walls(add, box, y, colors, storey || i ? undefined : entrance(box));
        floor(add, box, y++, trim);
      }
      addRing(add, 'brick', accent, box.x, box.z, box.w, box.d, y, 0);
    });
    // The pool, tiled round its edge, and two parasols.
    for (let z = 12; z < 16; z += 2) add(WIDE[8]!, 43, 8, 0, z, 90);
    for (const x of [7, 16]) {
      for (let i = 0; i < 3; i++) add('3062b', 15, x, i * 3, 17);
      add('4589', accent, x, 9, 17);
    }
    return pieces;
  };
  return { width: 24, depth: 18, height: 51, color: wall, build };
}

/** A long hall under a roof of saw teeth, glass on the steep side of each. */
export function sawtooth({ wall, second, trim }: Coat, teeth: number): Design {
  const width = teeth * 6;
  const build = () => {
    const { pieces, add } = pile();
    const hall: Box = { x: 0, z: 0, w: width, d: 14 };
    const y = walls(add, hall, 0, [second, second, wall, GLASS, GLASS, wall, wall], bays(hall));
    floor(add, hall, y, trim);
    // Each tooth goes down in three steps from its window.
    for (let tooth = 0; tooth < teeth; tooth++)
      for (let step = 0; step < 3; step++) {
        const x = tooth * 6 + step * 2;
        for (let course = 0; course < 3 - step; course++)
          for (const z of [0, 4, 8, 12]) {
            const color = step ? 72 : GLASS;
            if (z < 12) add('3001', color, x, y + 1 + course * 3, z);
            else add('3003', color, x, y + 1 + course * 3, z);
          }
      }
    return pieces;
  };
  return { width, depth: 14, height: 31, color: wall, build };
}

/** Three round tanks on a slab, with a pipe over their tops. */
export function tanks({ accent, trim }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    floor(add, { x: 0, z: 0, w: 26, d: 10 }, 0, 71, 'z', [10]);
    const tall = [9, 9, 9];
    tall.forEach((courses, i) => {
      const x = 1 + i * 8;
      for (let course = 0; course < courses; course++)
        roundCourse(add, 8, x, 1 + course * 3, 1, course === 6 ? accent : 15, course);
      roundFloor(add, 8, x, 1 + courses * 3, 1, trim);
      add('3003', 72, x + 3, 2 + courses * 3, 4);
    });
    // The pipe rests on a valve on each tank.
    for (const [x, length] of [
      [4, 8],
      [12, 10],
    ] as const)
      add(WIDE[length]!, 25, x, 32, 4, 90);
    return pieces;
  };
  return { width: 26, depth: 10, height: 33, color: 15, build };
}

/** A power house: a tall hall, and two chimneys up its side. */
export function powerhouse({ wall, second, trim }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    const hall: Box = { x: 0, z: 0, w: 18, d: 12 };
    const colors = [second, second, second, wall, GLASS, GLASS, GLASS, GLASS, wall, trim, wall];
    const y = walls(add, hall, 0, colors, bays(hall));
    floor(add, hall, y, trim);
    addRing(add, 'brick', wall, 0, 0, 18, 12, y + 1, 0);
    for (const x of [19, 23]) {
      for (let i = 0; i < 4; i++) for (const z of [2, 4]) add('3003', second, x, i * 3, z);
      add('3020', trim, x, 12, 2);
      // Red and white at the top, for the planes.
      stack(add, [...repeat([wall], 14), 4, 15, 4], x, 13, 3);
    }
    return pieces;
  };
  return { width: 25, depth: 12, height: 64, color: wall, build };
}

/** A silo tower with a shed at its foot and a covered way up between them. */
export function silo({ wall, second, trim, accent }: Coat): Design {
  const build = () => {
    const { pieces, add } = pile();
    for (let course = 0; course < 16; course++)
      roundCourse(add, 10, 0, course * 3, 0, course % 6 === 5 ? accent : 71, course);
    roundFloor(add, 10, 0, 48, 0, trim);
    for (let course = 0; course < 2; course++)
      roundCourse(add, 6, 2, 49 + course * 3, 2, 72, course);
    roundFloor(add, 6, 2, 55, 2, 72);
    const shed: Box = { x: 12, z: 0, w: 10, d: 10 };
    const y = walls(add, shed, 0, [second, second, wall, GLASS, wall, wall, wall], bays(shed));
    floor(add, shed, y, trim);
    // The way up: a stair of bricks on the shed's roof, toward the tower.
    for (let step = 0; step < 4; step++)
      for (let course = 0; course <= 3 - step; course++)
        add('3003', accent, 12 + step * 2, y + 1 + course * 3, 4);
    return pieces;
  };
  return { width: 22, depth: 10, height: 56, color: 71, build };
}
