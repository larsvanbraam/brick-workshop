import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Rotation } from '@brick-workshop/engine';
import type { Piece } from '@brick-workshop/game/world/houses.ts';

/**
 * Brickami's bigger buildings, laid brick by brick facing +z: flat-roofed blocks of any height with
 * a shopfront, bands between storeys and something on the roof; warehouses with loading bays; and
 * the Clutchworks' kilns.
 */

export type Rooftop = 'tank' | 'vents' | 'sign' | 'garden' | 'fin' | 'none';

export interface BlockPlan {
  /** Studs along the front: even, at least 8. */
  width: number;
  /** Studs from front to back: 6, 8, 10, 12 or 14. */
  depth: number;
  storeys: number;
  ground: number;
  wall: number;
  shade: number;
  trim: number;
  frame: number;
  glass: number;
  accent: number;
  rooftop: Rooftop;
  /** Open loading bays in place of shop windows. */
  bays?: boolean;
}

/** Plates two studs wide by length, for spanning a roof from front to back. */
const SPAN: Record<number, string> = { 6: '3795', 8: '3034', 10: '3832', 12: '2445', 14: '91988' };
const GROUND_COURSES = 7;
const STOREY_COURSES = 5;

/** Plates from a block's foot to the top of its roof plates. */
export const blockHeight = (storeys: number) =>
  GROUND_COURSES * 3 + 1 + (storeys - 1) * (STOREY_COURSES * 3 + 1) + 1;

interface Opening {
  x: number;
  z: number;
  along: 'x' | 'z';
  length: number;
  from: number;
  to: number;
  part: string | null;
}

/** Where two-stud windows go along a wall, a stud apart and off the corners. */
function windowSpots(length: number) {
  const count = Math.floor((length - 1) / 3);
  const start = Math.floor((length - (count * 3 - 1)) / 2);
  return Array.from({ length: count }, (_, i) => start + i * 3);
}

export function buildBlock(plan: BlockPlan, next: () => number): Piece[] {
  const { width: w, depth: d } = plan;
  const pieces: Piece[] = [];
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => void pieces.push({ partId, color, x, y, z, rotation });
  const door = Math.floor(w / 2) - 2;
  let y = 0;
  let course = 0;
  for (let storey = 0; storey < plan.storeys; storey++) {
    const openings: Opening[] = [];
    const sill = storey ? 1 : 2;
    const window = (x: number, z: number, along: 'x' | 'z') =>
      openings.push({ x, z, along, length: 2, from: sill, to: sill + 3, part: '60593' });
    if (storey === 0 && plan.bays) {
      for (let x = 2; x + 6 <= w - 1; x += 8)
        openings.push({ x, z: d - 1, along: 'x', length: 6, from: 0, to: 5, part: null });
    } else if (storey === 0) {
      openings.push({ x: door, z: d - 1, along: 'x', length: 4, from: 0, to: 6, part: '60596' });
    }
    for (const x of windowSpots(w)) {
      const clear = storey > 0 || (!plan.bays && (x + 2 < door || x > door + 4));
      if (clear) window(x, d - 1, 'x');
      window(x, 0, 'x');
    }
    if (!plan.bays)
      for (const z of windowSpots(d)) {
        window(0, z, 'z');
        window(w - 1, z, 'z');
      }
    const courses = storey ? STOREY_COURSES : GROUND_COURSES;
    const base = storey ? plan.wall : plan.ground;
    for (let level = 0; level < courses; level++, course++) {
      const open = (x: number, z: number) =>
        openings.some(
          (o) =>
            level >= o.from &&
            level < o.to &&
            (o.along === 'x'
              ? z === o.z && x >= o.x && x < o.x + o.length
              : x === o.x && z >= o.z && z < o.z + o.length),
        );
      const color = next() < 0.16 ? plan.shade : base;
      addRing(add, 'brick', color, 0, 0, w, d, y + level * 3, course, open);
    }
    for (const o of openings) {
      if (!o.part) continue;
      const rotation: Rotation = o.along === 'x' ? 90 : 0;
      add(o.part, plan.frame, o.x, y + o.from * 3, o.z, rotation);
      if (o.part === '60593') add('60602', plan.glass, o.x, y + o.from * 3, o.z, rotation);
    }
    y += courses * 3;
    addRing(add, 'plate', plan.trim, 0, 0, w, d, y, storey);
    y += 1;
  }

  // The roof: plates from front to back, a parapet and its cap.
  for (let x = 0; x < w; x += 2) add(SPAN[d]!, 72, x, y, 0);
  y += 1;
  addRing(add, 'brick', plan.wall, 0, 0, w, d, y, 0);
  addRing(add, 'tile', plan.trim, 0, 0, w, d, y + 3, 1);
  const [mx, mz] = [Math.floor(w / 2), Math.floor(d / 2)];
  if (plan.rooftop === 'tank') {
    // A water tank on brick legs, with a pointed lid.
    for (const x of [mx - 2, mx + 1])
      for (const z of [mz - 2, mz + 1])
        for (let i = 0; i < 2; i++) add('3062b', 72, x, y + i * 3, z);
    add('3031', 70, mx - 2, y + 6, mz - 2);
    for (let i = 0; i < 3; i++)
      for (const x of [mx - 2, mx])
        for (const z of [mz - 2, mz]) add('3941', i % 2 ? 308 : 70, x, y + 7 + i * 3, z);
    add('3031', 72, mx - 2, y + 16, mz - 2);
    add('3003', 72, mx - 1, y + 17, mz - 1);
  } else if (plan.rooftop === 'vents') {
    for (const [x, z] of [
      [2, 2],
      [w - 4, d - 4],
    ] as const) {
      add('3003', 71, x, y, z);
      add('3003', 71, x, y + 3, z);
      add('2412b', 0, x, y + 6, z);
      add('2412b', 0, x + 1, y + 6, z);
    }
  } else if (plan.rooftop === 'sign') {
    // A billboard on posts, in two colours of brick.
    const span = w - 4;
    for (const x of [2, w - 3]) for (let i = 0; i < 2; i++) add('3062b', 0, x, y + i * 3, d - 3);
    for (let i = 0; i < 4; i++)
      addRun(
        add,
        'brick',
        i === 0 || i === 3 ? 15 : plan.accent,
        'x',
        2,
        y + 6 + i * 3,
        d - 3,
        span,
      );
  } else if (plan.rooftop === 'fin') {
    // A stepped deco fin up the middle of the front, in the accent colour, with a ball on top.
    for (let i = 0; i < 5; i++) {
      const wide = i < 2 ? 6 : i < 4 ? 4 : 2;
      addRun(add, 'brick', i % 2 ? 15 : plan.accent, 'x', mx - wide / 2, y + i * 3, d - 2, wide);
    }
    add('3062b', 15, mx, y + 15, d - 2);
  } else if (plan.rooftop === 'garden') {
    for (let x = 2; x + 2 <= w - 2; x += 3) {
      add('3003', 70, x, y, 2);
      add('3941', 2, x, y + 3, 2);
      add('4589', x % 2 ? 10 : 2, x, y + 6, 2);
    }
  }
  return pieces;
}

/** A kiln of the Clutchworks: a brick stack that steps in as it rises, with a pale rim. */
export function buildKiln(courses: number): Piece[] {
  const pieces: Piece[] = [];
  const wide = Math.floor(courses / 3);
  const put = (partId: string, color: number, x: number, y: number, z: number) =>
    pieces.push({ partId, color, x, y, z, rotation: 0 });
  for (let i = 0; i < wide; i++)
    for (const x of [0, 2])
      for (const z of [0, 2]) put('3003', i % 4 === 3 ? 19 : 320, x, i * 3, z);
  put('3031', 72, 0, wide * 3, 0);
  for (let i = 0; i < courses - wide; i++)
    put('3941', i >= courses - wide - 2 ? 15 : i % 5 === 4 ? 308 : 320, 1, wide * 3 + 1 + i * 3, 1);
  return pieces;
}

/** Shipping containers, stacked: long ribbed boxes with lids. */
export function buildContainers(colors: readonly number[]): Piece[] {
  const pieces: Piece[] = [];
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => void pieces.push({ partId, color, x, y, z, rotation });
  colors.forEach((color, level) => {
    const y = level * 13;
    for (let course = 0; course < 4; course++)
      addRing(add, 'brick', color, 0, 0, 6, 14, y + course * 3, course);
    for (let x = 0; x < 6; x += 2) add('91988', color, x, y + 12, 0);
  });
  return pieces;
}

/** A palm: a slim ringed trunk with a crown of big leaves, five studs across. */
export function buildPalm(courses: number): Piece[] {
  const pieces: Piece[] = [];
  for (let i = 0; i < courses; i++)
    pieces.push({
      partId: '3062b',
      color: i % 3 === 2 ? 70 : 28,
      x: 2,
      y: i * 3,
      z: 2,
      rotation: 0,
    });
  pieces.push({ partId: '6255', color: 2, x: 0, y: courses * 3, z: 0.5, rotation: 0 });
  return pieces;
}

/** A lamppost, with its lamp on the lantern's stud. */
export const buildLamp = (): Piece[] => [
  { partId: '2039', color: 0, x: 0, y: 0, z: 0, rotation: 0 },
  { partId: '3062b', color: 46, x: 0.5, y: 21, z: 0.5, rotation: 0 },
];

/** A traffic light: a slim grey post with a black housing on top, a brick for each lamp. */
export const buildSignal = (): Piece[] =>
  Array.from({ length: 9 }, (_, i) => ({
    partId: i < 6 ? '3062b' : '3005',
    color: i < 6 ? 72 : 0,
    x: 0,
    y: i * 3,
    z: 0,
    rotation: 0,
  }));
