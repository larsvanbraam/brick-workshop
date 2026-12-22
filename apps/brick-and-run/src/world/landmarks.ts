import { addRing, addRun } from '@brick-workshop/engine/examples/layout';
import type { Rotation } from '@brick-workshop/engine';
import type { Piece } from '@brick-workshop/game/world/houses.ts';

/** Brickami's one-off builds: the stadium's stands, the airport's tower and planes, the harbour. */

function pile() {
  const pieces: Piece[] = [];
  const add = (
    partId: string,
    color: number,
    x: number,
    y: number,
    z: number,
    rotation: Rotation = 0,
  ) => void pieces.push({ partId, color, x, y, z, rotation });
  return { pieces, add };
}

/** Tiers in a stand, each two studs deep. */
export const TIERS = 7;

/**
 * A length of stand facing +z, in eights: a wall under the front of each tier, a brick taller than
 * the last, with seats across its top.
 */
export function buildStand(length: number, seats: readonly number[]): Piece[] {
  const { pieces, add } = pile();
  for (let tier = 0; tier < TIERS; tier++) {
    const z = TIERS * 2 - 1 - tier * 2;
    for (let course = 0; course <= tier; course++)
      addRun(add, 'brick', course === tier ? 15 : 71, 'x', 0, course * 3, z, length);
    for (let x = 0; x < length; x += 8)
      add('3034', seats[(x / 8 + tier) % seats.length]!, x, (tier + 1) * 3, z - 1, 90);
  }
  return pieces;
}

/** A floodlight on a tall mast. */
export function buildFloodlight(): Piece[] {
  const { pieces, add } = pile();
  for (let i = 0; i < 16; i++) add('3003', i % 5 === 4 ? 15 : 72, 1, i * 3, 1);
  add('3031', 0, 0, 48, 0);
  for (const x of [0, 2]) for (const z of [0, 2]) add('3941', 46, x, 49, z);
  return pieces;
}

/** A goal: two posts and a bar. */
export function buildGoal(): Piece[] {
  const { pieces, add } = pile();
  for (const x of [0, 7]) for (let i = 0; i < 4; i++) add('3062b', 15, x, i * 3, 0);
  addRun(add, 'brick', 15, 'x', 0, 12, 0, 8);
  return pieces;
}

/** The control tower: a shaft, and a glass cab wider than it. */
export function buildTower(): Piece[] {
  const { pieces, add } = pile();
  for (let i = 0; i < 18; i++)
    for (const x of [2, 4]) for (const z of [2, 4]) add('3003', i % 6 === 5 ? 25 : 15, x, i * 3, z);
  for (const x of [0, 4]) add('3035', 72, x, 54, 0);
  for (let i = 0; i < 3; i++) addRing(add, 'brick', i < 1 ? 15 : 43, 0, 0, 8, 8, 55 + i * 3, i);
  for (let x = 0; x < 8; x += 2) add('3034', 25, x, 64, 0);
  for (let i = 0; i < 4; i++) add('3062b', i % 2 ? 15 : 4, 4, 65 + i * 3, 4);
  return pieces;
}

/** An airliner at its stand, nose to -z: 28 studs across the wings and 31 long. */
export function buildAirliner(color: number): Piece[] {
  const { pieces, add } = pile();
  // Wheels: under the nose, and a pair under the wings.
  for (const [x, z] of [
    [13, 4],
    [12, 20],
    [14, 20],
  ] as const)
    add('3003', 0, x, 0, z);
  for (const x of [12, 14]) {
    add('91988', 71, x, 3, 2);
    add('91988', 71, x, 3, 16);
  }
  const hull = (y: number, course: number, shade: number, from: number, to: number) =>
    addRing(add, 'brick', shade, 12, from, 4, to - from, y, course);
  hull(4, 0, 15, 2, 30);
  // The wings, across the hull.
  for (const z of [16, 18, 20])
    for (const x of [0, 14]) add('91988', z === 20 ? color : 71, x, 7, z, 90);
  for (const x of [12, 14]) {
    add('91988', 15, x, 7, 2);
    add('3034', 15, x, 7, 22);
  }
  // The cabin: a row of windows, and the crown over it.
  hull(8, 1, 43, 3, 30);
  hull(11, 0, 15, 3, 30);
  for (const x of [12, 14]) {
    add('91988', 15, x, 14, 3);
    add('91988', 15, x, 14, 17);
  }
  for (let i = 0; i < 4; i++) addRun(add, 'brick', color, 'z', 13, 15 + i * 3, 25 + i, 6 - i);
  return pieces;
}

/** A gantry crane, its boom out over +x. */
export function buildCrane(): Piece[] {
  const { pieces, add } = pile();
  for (const x of [0, 8])
    for (const z of [0, 12])
      for (let i = 0; i < 16; i++) add('3003', i % 4 === 3 ? 15 : 14, x, i * 3, z);
  for (const x of [0, 8]) add('91988', 14, x, 48, 0);
  for (const z of [4, 8]) {
    add('91988', 14, 0, 49, z, 90);
    add('91988', 14, 9, 50, z, 90);
    add('3003', 4, 2, 50, z);
  }
  return pieces;
}

export const SHIP = { width: 14, length: 72 } as const;

/** A container ship, bow to -z: a loaded hold forward and the bridge aft. */
export function buildShip(cargo: readonly number[]): Piece[] {
  const { pieces, add } = pile();
  const { width, length } = SHIP;
  for (let course = 0; course < 4; course++)
    addRing(add, 'brick', course === 3 ? 15 : 320, 0, 0, width, length, course * 3, course);
  for (let z = 0; z < length; z += 2) add('91988', 72, 0, 12, z, 90);
  addRing(add, 'brick', 320, 0, 0, width, 6, 13, 0);
  let next = 0;
  for (let z = 8; z + 14 <= length - 16; z += 15)
    for (const x of [0, 7])
      for (let level = 0; level < 2; level++) {
        const color = cargo[next++ % cargo.length]!;
        const y = 13 + level * 10;
        for (let course = 0; course < 3; course++)
          addRing(add, 'brick', color, x, z, 6, 14, y + course * 3, course);
        for (let i = 0; i < 6; i += 2) add('91988', color, x + i, y + 9, z);
      }
  for (let storey = 0; storey < 3; storey++) {
    const y = 13 + storey * 10;
    for (let course = 0; course < 3; course++)
      addRing(add, 'brick', course === 1 ? 43 : 15, 1, 58, 12, 12, y + course * 3, course);
    for (let x = 1; x < 13; x += 2) add('2445', storey === 2 ? 320 : 15, x, y + 9, 58);
  }
  for (let i = 0; i < 3; i++)
    for (const x of [5, 7]) add('3003', i === 1 ? 15 : 25, x, 43 + i * 3, 64);
  return pieces;
}
