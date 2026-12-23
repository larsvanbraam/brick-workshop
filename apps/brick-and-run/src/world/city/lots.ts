import { turnPieces } from '@brick-workshop/game/world/houses.ts';
import type { Piece } from '@brick-workshop/game/world/houses.ts';
import { brickamiColumn } from '../map/column.ts';
import { KEPT_CLEAR } from './kept.ts';
import { CITY_LAYER, PAVEMENT, ROAD_WIDTH, SQUARES } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';

/**
 * Lots: footprints on the map, each clear of the others, and what is built on them. Everything that
 * stands in Brickami is put down as one of these (see `structures.ts`).
 */

export const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)]!;

export interface Placed {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: number;
  block?: boolean;
  /** Plates up to its foot, off the city's level: a bridge's towers. */
  foot?: number;
  build: () => readonly Piece[];
}

export const overlaps = (a: Placed, b: Placed, gap: number) =>
  a.x < b.x + b.width + gap &&
  b.x < a.x + a.width + gap &&
  a.z < b.z + b.depth + gap &&
  b.z < a.z + a.depth + gap;

/** Placed footprints by cell, so a new one only checks those near it. */
export class Lots {
  readonly all: Placed[] = [];
  private readonly cells = new Map<string, Placed[]>();

  private *cellsOf(lot: Placed, gap = 0) {
    for (let z = Math.floor((lot.z - gap) / 32); z <= (lot.z + lot.depth + gap) / 32; z++)
      for (let x = Math.floor((lot.x - gap) / 32); x <= (lot.x + lot.width + gap) / 32; x++)
        yield `${x},${z}`;
  }

  clear(lot: Placed, gap: number) {
    for (const { x, z } of KEPT_CLEAR)
      if (x > lot.x - 2 && x < lot.x + lot.width + 2 && z > lot.z - 2 && z < lot.z + lot.depth + 2)
        return false;
    for (const key of this.cellsOf(lot, gap))
      for (const other of this.cells.get(key) ?? []) if (overlaps(lot, other, gap)) return false;
    return true;
  }

  add(lot: Placed) {
    this.all.push(lot);
    for (const key of this.cellsOf(lot)) {
      const list = this.cells.get(key);
      if (list) list.push(lot);
      else this.cells.set(key, [lot]);
    }
  }
}

/** Whether a footprint stands on level city ground, off the roads, pavements and squares. */
export function fits(seed: number, lot: Placed) {
  for (const square of SQUARES)
    if (
      lot.x < square.x1 + 2 &&
      square.x0 - 2 < lot.x + lot.width &&
      lot.z < square.z1 + 2 &&
      square.z0 - 2 < lot.z + lot.depth
    )
      return false;
  const [x0, z0, x1, z1] = [lot.x - 1, lot.z - 1, lot.x + lot.width, lot.z + lot.depth];
  // The roads first, round its edge: cheap, and what rules most spots out.
  const paved = (x: number, z: number) =>
    (nearestRoad(x, z)?.distance ?? Infinity) < ROAD_WIDTH / 2 + PAVEMENT;
  for (let x = x0; x <= x1; x++) if (paved(x, z0) || paved(x, z1)) return false;
  for (let z = z0; z <= z1; z++) if (paved(x0, z) || paved(x1, z)) return false;
  // The ground changes slowly: every other stud, and the far edges, tell.
  for (let z = z0; z <= z1; z = z === z1 ? z + 1 : Math.min(z + 2, z1))
    for (let x = x0; x <= x1; x = x === x1 ? x + 1 : Math.min(x + 2, x1)) {
      const column = brickamiColumn(seed, x, z);
      if (column.water || column.height !== CITY_LAYER || column.biome === 'beach') return false;
    }
  return true;
}

/** One of the one-off builds, turned by quarters, its corner at (x, z). */
export function landmark(
  id: string,
  { x, z }: { x: number; z: number },
  size: { width: number; depth: number; height: number },
  color: number,
  build: () => readonly Piece[],
  { quarters = 0, foot }: { quarters?: number; foot?: number } = {},
): Placed {
  const turned = quarters % 2 === 1;
  return {
    id,
    x: Math.round(x),
    z: Math.round(z),
    width: turned ? size.depth : size.width,
    depth: turned ? size.width : size.depth,
    height: size.height,
    color,
    ...(foot === undefined ? {} : { foot }),
    build: () => turnPieces(build(), quarters, size.width, size.depth),
  };
}

/** The near corner of something `width` wide whose left edge, on the map, is at a spot. */
export const fromRight = ({ x, z }: { x: number; z: number }, width: number) => ({
  x: x - width,
  z,
});

/** The sea's surface, in brick layers. */
export const SEA_LAYER = 3;
