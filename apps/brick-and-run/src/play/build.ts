import { getWorldBounds } from '@brick-workshop/engine';
import { turnPieces } from '@brick-workshop/game/world/houses.ts';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { WIDE, floor, pile, walls } from '../world/icons.ts';

/**
 * Building with what has been smashed: every wall knocked down leaves bricks in the player's pockets,
 * and those click together into something useful wherever there is room for it.
 */

export interface Blueprint {
  id: string;
  name: string;
  detail: string;
  /** Studs across and away from the player, and plates up. */
  width: number;
  depth: number;
  height: number;
  /** Its pieces, away from the player being +z. */
  pieces: readonly Piece[];
}

const RAMP_STEPS = 5;

function ramp(): Piece[] {
  const { pieces, add } = pile();
  for (let step = 0; step < RAMP_STEPS; step++)
    for (let x = 0; x < 6; x += 2)
      for (let course = 0; course <= step; course++)
        add('3003', course === step ? 14 : 72, x, course * 3, step * 2);
  return pieces;
}

function barricade(): Piece[] {
  const { pieces, add } = pile();
  for (let course = 0; course < 4; course++) {
    // Its joints move along every course, so that it holds together.
    const cuts = course % 2 ? [2, 4, 4] : [4, 4, 2];
    let x = 0;
    for (const size of cuts) {
      add(size === 4 ? '3001' : '3003', course % 2 ? 15 : 4, x, course * 3, 0, size === 4 ? 90 : 0);
      x += size;
    }
  }
  return pieces;
}

function platform(): Piece[] {
  const { pieces, add } = pile();
  for (const x of [0, 6])
    for (const z of [0, 6]) for (let i = 0; i < 5; i++) add('3003', 72, x, i * 3, z);
  for (const x of [0, 6]) add(WIDE[8]!, 71, x, 15, 0);
  floor(add, { x: 0, z: 0, w: 8, d: 8 }, 16, 28, 'x', [8]);
  return pieces;
}

function bunker(): Piece[] {
  const { pieces, add } = pile();
  const box = { x: 0, z: 0, w: 8, d: 8 };
  // The way in is on the player's side; a slit looks out on the other three.
  const top = walls(
    add,
    box,
    0,
    [72, 72, 71, 72, 72, 72, 72],
    (x, z, course) =>
      (z === 0 && course < 5 && x >= 2 && x < 6) ||
      (course === 3 && ((z === 7 && x > 1 && x < 6) || ((x === 0 || x === 7) && z > 1 && z < 6))),
  );
  floor(add, box, top, 71);
  return pieces;
}

const draw = (id: string, name: string, detail: string, pieces: readonly Piece[]): Blueprint => {
  const bounds = pieces.map((piece) => getWorldBounds({ ...piece, id: '' }));
  return {
    id,
    name,
    detail,
    width: Math.max(...bounds.map(({ maxX }) => maxX)),
    depth: Math.max(...bounds.map(({ maxZ }) => maxZ)),
    height: Math.max(...bounds.map(({ maxY }) => maxY)),
    pieces,
  };
};

export const BLUEPRINTS: readonly Blueprint[] = [
  draw('ramp', 'Questionable Ramp', 'Take it at speed', ramp()),
  draw('barricade', 'Firm No', 'Cars stop for it, mostly', barricade()),
  draw('platform', 'High Horse', 'Get on it', platform()),
  draw('bunker', 'Safe Space', 'One door, three slits', bunker()),
];

/** The bricks somebody starts out with, and the most their pockets hold. */
export const POCKETS = { start: 30, most: 999 } as const;
/** What smashing something leaves: a brick for every few, and all of one's own back. */
export const salvage = (fallen: number, own: number) => own + Math.ceil(fallen / 4);

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface Lot {
  /** The corner nearest the origin, in studs, and the plates it stands at. */
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  quarters: number;
  /** Why it cannot go there, if it cannot. */
  no?: string;
}

/** How far over the player's feet something may stand, in plates: up a kerb, not onto a roof. */
const LIFT = 4;
/** How much of its foot has to rest on something. */
const FOOTING = 0.6;

/**
 * Where a blueprint goes for somebody at a spot looking along (dx, dz), all in world studs and
 * plates: squared up to the nearest quarter, a step ahead of them, on whatever is there.
 */
export function lotFor(
  { width: w, depth: d, height }: Blueprint,
  at: { x: number; y: number; z: number },
  way: { dx: number; dz: number },
  piecesIn: (box: Box) => readonly Box[],
): Lot {
  const across = Math.abs(way.dx) > Math.abs(way.dz);
  const quarters = across ? (way.dx > 0 ? 1 : 3) : way.dz > 0 ? 0 : 2;
  const [width, depth] = across ? [d, w] : [w, d];
  const [sx, sz] = across ? [Math.sign(way.dx), 0] : [0, Math.sign(way.dz) || 1];
  const ahead = d / 2 + 2.5;
  const x = Math.round(at.x + sx * ahead - width / 2);
  const z = Math.round(at.z + sz * ahead - depth / 2);
  const reach = at.y + LIFT;
  const found = piecesIn({
    minX: x,
    maxX: x + width,
    minY: 0,
    maxY: reach + height,
    minZ: z,
    maxZ: z + depth,
  });
  const tops: number[] = [];
  for (let cz = 0; cz < depth; cz++)
    for (let cx = 0; cx < width; cx++) {
      const [px, pz] = [x + cx + 0.5, z + cz + 0.5];
      let top = 0;
      for (const box of found)
        if (box.maxY <= reach && px > box.minX && px < box.maxX && pz > box.minZ && pz < box.maxZ)
          top = Math.max(top, box.maxY);
      tops.push(top);
    }
  const y = Math.max(...tops);
  const lot = { x, y, z, width, depth, quarters };
  if (!y) return { ...lot, no: 'Nothing to stand it on' };
  if (tops.filter((top) => top >= y - 0.5).length < tops.length * FOOTING)
    return { ...lot, no: 'The ground is too uneven' };
  // What already stands there, but for the very ground it stands on.
  if (found.some((box) => box.maxY > y + 0.01 && box.minY < y + height))
    return { ...lot, no: 'Something is in the way' };
  return lot;
}

/** A blueprint's pieces standing on a lot, ready to go in the world. */
export const raise = (blueprint: Blueprint, lot: Lot, number: number) =>
  turnPieces(blueprint.pieces, lot.quarters, blueprint.width, blueprint.depth).map(
    (piece, index) => ({
      ...piece,
      id: `built${number}-${index}`,
      x: piece.x + lot.x,
      y: piece.y + lot.y,
      z: piece.z + lot.z,
    }),
  );
