import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Add } from '../builds/icons.ts';
import { WIDE, floor, walls } from '../builds/icons.ts';
import { nearestRoad } from '../roads/roads.ts';
import { DECK, RAILS, TUNNEL } from './under.ts';

/**
 * The Rail Deal: where the metro comes up for air. It leaves Mount Brickmore by a tunnel, crosses the
 * bay by way of North Key on a red bridge, and goes into a hall on the beach side.
 */

const [RED, DARK, STONE, WHITE, ROCK] = [4, 72, 71, 15, 72];
const FLOOR = DECK * 3;
/** Half the width of a tunnel, over its lining. */
export const BORE = 6;
/** Studs to a section, and half the deck's width. */
export const SECTION = 16;
const HALF = 7;
/** Where the hall stands, in world studs. */
export const HALL = { x0: 764, x1: 792, z0: RAILS.z - 11, z1: RAILS.z + 11, height: 72 } as const;
/** The arches, one over each side of the bay: from where to where, and how high, in bricks. */
const ARCHES = [
  { from: 1044, to: 1188, rise: 13 },
  { from: 804, to: 916, rise: 11 },
] as const;

export interface Part {
  id: string;
  box: { x0: number; z0: number; x1: number; z1: number; bottom: number; top: number };
  color: number;
  block: boolean;
  draw: (add: Add) => void;
}

/** Bricks an arch stands over the deck at a spot along the line, where there is one. */
function archAt(x: number) {
  const arch = ARCHES.find(({ from, to }) => x > from && x < to);
  if (!arch) return 0;
  const t = (x - arch.from) / (arch.to - arch.from);
  return Math.round(4 * arch.rise * t * (1 - t));
}

/** The bridge, section by section, over ground (or water) as high as `ground` says, in plates. */
export function viaduct(ground: (x: number, z: number) => number): Part[] {
  const parts: Part[] = [];
  const { z } = RAILS;
  for (let x1 = TUNNEL.x0; x1 > HALL.x1; x1 -= SECTION) {
    const x0 = Math.max(HALL.x1, x1 - SECTION);
    const id = Math.round(x0);
    parts.push({
      id: `rail-deck${id}`,
      box: { x0, z0: z - HALF, x1, z1: z + HALF, bottom: FLOOR - 4, top: FLOOR + 4 },
      color: RED,
      block: true,
      draw: (add) => {
        // Two girders, the deck across them and a parapet either side.
        for (const side of [z - 6, z + 5])
          addRun(add, 'brick', RED, 'x', x0, FLOOR - 4, side, x1 - x0);
        for (let x = x0; x + 2 <= x1; x += 2) add(WIDE[14]!, DARK, x, FLOOR - 1, z - HALF);
        for (const side of [z - HALF, z + HALF - 1])
          addRun(add, 'brick', RED, 'x', x0, FLOOR, side, x1 - x0);
      },
    });
    // The arches over the water: a stepped rib, and a hanger every eight studs.
    const heights = Array.from({ length: x1 - x0 }, (_, i) => archAt(x0 + i + 0.5));
    const highest = Math.max(...heights);
    if (highest)
      parts.push({
        id: `rail-arch${id}`,
        box: {
          x0,
          z0: z - HALF,
          x1,
          z1: z + HALF,
          bottom: FLOOR + 3,
          top: FLOOR + 3 + (highest + 1) * 3,
        },
        color: RED,
        block: false,
        draw: (add) => {
          for (const side of [z - HALF, z + HALF - 1]) {
            for (let from = 0; from < heights.length;) {
              let to = from;
              while (to < heights.length && heights[to] === heights[from]) to++;
              const y = FLOOR + 3 + heights[from]! * 3;
              addRun(add, 'brick', RED, 'x', x0 + from, y, side, to - from);
              // Down to the step before, so that the rib is in one piece.
              for (const [at, next] of [
                [from, heights[from - 1]],
                [to - 1, heights[to]],
              ] as const)
                for (let h = next ?? heights[from]!; h < heights[from]!; h++)
                  add('3005', RED, x0 + at, FLOOR + 3 + h * 3, side);
              from = to;
            }
            for (const at of [4, 12])
              for (let h = 0; h < (heights[at] ?? 0); h++)
                add('3062b', WHITE, x0 + at, FLOOR + 3 + h * 3, side);
          }
        },
      });
    // A pier under every other joint, unless a road runs there.
    if (Math.round((TUNNEL.x0 - x1) / SECTION) % 2 || x1 - 4 < HALL.x1 + 6) continue;
    const middle = x1 - 2;
    const clear = [z - 5, z, z + 5].every((at) => (nearestRoad(middle, at)?.distance ?? 99) > 12);
    if (!clear) continue;
    const feet = Math.min(...[z - 4, z + 3].map((at) => ground(middle, at)));
    const courses = Math.floor((FLOOR - 4 - feet) / 3);
    if (courses < 2) continue;
    const foot = FLOOR - 4 - courses * 3;
    parts.push({
      id: `rail-pier${id}`,
      box: { x0: x1 - 4, z0: z - 6, x1, z1: z + 6, bottom: foot, top: FLOOR - 4 },
      color: STONE,
      block: true,
      draw: (add) => {
        for (let course = 0; course < courses; course++) {
          const [color, y] = [course === courses - 1 ? RED : STONE, foot + course * 3];
          for (const side of [z - 6, z + 2])
            addRing(add, 'brick', color, x1 - 4, side, 4, 4, y, course);
          // Tied together at the top.
          if (course === courses - 1)
            for (const x of [x1 - 4, x1 - 1]) addRun(add, 'brick', RED, 'z', x, y, z - 2, 4);
        }
      },
    });
  }
  return parts;
}

/** The mouth of the tunnel in the mountain, and the lid over the cutting behind it. */
export function tunnelMouth(): Part[] {
  const { z } = RAILS;
  const { lid, x1, roof } = TUNNEL;
  const top = roof * 3;
  const out: Part[] = [
    {
      id: 'rail-mouth',
      box: { x0: lid - 2, z0: z - 12, x1: lid, z1: z + 12, bottom: FLOOR, top: top + 9 },
      color: STONE,
      block: false,
      draw: (add) => {
        const rows = (top - FLOOR) / 3 + 3;
        for (let course = 0; course < rows; course++) {
          const y = FLOOR + course * 3;
          const [a, b] = [z - 12, z + 12];
          for (const x of [lid - 2, lid - 1]) {
            if (y >= top)
              addRun(add, 'brick', course === rows - 1 ? DARK : STONE, 'z', x, y, a, b - a);
            else
              for (const from of [a, z + BORE])
                addRun(add, 'brick', course % 4 === 3 ? DARK : STONE, 'z', x, y, from, 12 - BORE);
          }
        }
      },
    },
  ];
  for (let x = lid; x < x1; x += SECTION) {
    const end = Math.min(x1, x + SECTION);
    out.push({
      id: `rail-lid${x}`,
      box: { x0: x, z0: z - HALF, x1: end, z1: z + HALF, bottom: top, top: top + 1 },
      color: ROCK,
      block: true,
      draw: (add) => {
        for (let at = x; at + 2 <= end; at += 2) add(WIDE[14]!, ROCK, at, top, z - HALF);
      },
    });
    // Lined up to the lid: beside the line the slope is not as high as that yet.
    out.push({
      id: `rail-lining${x}`,
      box: { x0: x, z0: z - BORE, x1: end, z1: z + BORE, bottom: FLOOR, top },
      color: STONE,
      block: false,
      draw: (add) => {
        for (let course = 0; course < (top - FLOOR) / 3; course++)
          for (const side of [z - BORE, z + BORE - 1]) {
            const color = course % 4 === 3 ? DARK : STONE;
            addRun(add, 'brick', color, 'x', x, FLOOR + course * 3, side, end - x);
          }
      },
    });
  }
  return out;
}

/** The Junction Box: a tall brick hall with a train-sized hole in its bay side. */
export function hall(): Part {
  const { x0, x1, z0, z1, height } = HALL;
  const foot = 12;
  return {
    id: 'rail-hall',
    box: { x0, z0, x1, z1, bottom: foot, top: foot + height + 5 },
    color: 320,
    block: true,
    draw: (add) => {
      const [w, d] = [x1 - x0, z1 - z0];
      const box = { x: x0, z: z0, w, d };
      const courses = height / 3;
      const colors = Array.from({ length: courses }, (_, i) =>
        i === 0 || i === courses - 1 ? DARK : i % 8 === 7 ? 19 : 320,
      );
      const top = walls(add, box, foot, colors, (x, z, course) => {
        const y = foot + course * 3;
        const mouth =
          x === w - 1 && Math.abs(z + 0.5 - d / 2) < 6 && y >= FLOOR && y < TUNNEL.roof * 3 - 3;
        // Tall windows along both sides, over the street.
        const window =
          (z === 0 || z === d - 1) &&
          x % 6 > 1 &&
          x % 6 < 4 &&
          x < w - 2 &&
          course % 8 > 1 &&
          course % 8 < 6;
        return mouth || window;
      });
      floor(add, box, top, DARK);
      addRing(add, 'brick', 19, x0, z0, w, d, top + 1, 0, (x, z) => (x + z) % 4 === 1);
      // Another tunnel's mouth at the back, where the line goes down again.
      for (let y = foot; y < TUNNEL.roof * 3; y += 3)
        for (const side of y < FLOOR || y >= TUNNEL.roof * 3 - 3
          ? [null]
          : [z0 + 1, RAILS.z + BORE - 1])
          addRun(
            add,
            'brick',
            y % 12 ? STONE : DARK,
            'z',
            RAILS.to - 1,
            y,
            side ?? z0 + 1,
            side === null ? d - 2 : z1 - RAILS.z - BORE,
          );
      // What the train runs onto, on its own posts.
      for (let x = x0 + 14; x < x1; x += 2) add(WIDE[14]!, DARK, x, FLOOR - 1, RAILS.z - HALF);
      for (const x of [x0 + 14, x1 - 4])
        for (const side of [RAILS.z - 6, RAILS.z + 4])
          for (let y = foot; y + 3 <= FLOOR - 1; y += 3) add('3003', STONE, x, y, side);
    },
  };
}
