import { getWorldBounds } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import type { Structure } from '@brick-workshop/game/world/terrain.ts';
import { airport, snapField } from './airport.ts';
import { castle, backwoods } from './castle.ts';
import { civic, dealer } from './civic.ts';
import { estate } from './estate.ts';
import { farm } from './farm.ts';
import { streetFronts } from './fronts.ts';
import { containerYard, harbour, moorings } from './harbour.ts';
import { stadium } from './stadium.ts';
import { trafficLights, icons, lamps, bridgeTowers, palms } from './streets.ts';
import { KEPT, billboards, winks } from './winks.ts';
import { brickamiColumn } from '../map/column.ts';
import { Lots, landmark } from './lots.ts';
import { CITY_LAYER } from '../map/map.ts';
import { metroStructures, railBridge } from '../metro/metro.ts';
import { RAMPS, RAMP_SIZE, footprintOf, quartersOf, stuntRamp } from '../roads/ramps.ts';

/**
 * Everything that stands in Brickami, put down in order: what has a place of its own first, then the rows
 * of ordinary buildings that close up round it, then what fills the gaps. Each part of the city is in `city/`.
 */

const cache = new Map<number, readonly Structure[]>();

/** Every structure in the city, worked out once per seed. */
export function brickamiStructures(seed: number): readonly Structure[] {
  const known = cache.get(seed);
  if (known) return known;
  const lots = new Lots();
  civic(lots);
  dealer(lots);
  backwoods(lots);
  castle(lots);
  estate(seed, lots);
  moorings(lots);
  farm(seed, lots);
  // The metro's bridge: nothing else is built under it, or where it goes in.
  const bridge = railBridge((x, z) => {
    const { height, water } = brickamiColumn(seed, x, z);
    return Math.max(height, water) * 3;
  });
  for (const { id, bounds } of bridge)
    lots.add({
      id,
      x: bounds.x0,
      z: bounds.z0,
      width: bounds.x1 - bounds.x0,
      depth: bounds.z1 - bounds.z0,
      height: 0,
      color: 0,
      build: () => [],
    });
  trafficLights(lots);
  stadium(lots);
  airport(seed, lots);
  snapField(lots);
  icons(seed, lots);
  winks(seed, lots);
  billboards(seed, lots);
  streetFronts(seed, lots);
  harbour(seed, lots);
  containerYard(seed, lots);
  lamps(seed, lots);
  palms(seed, lots);
  bridgeTowers(lots);
  // Where nothing else came to stand.
  for (const ramp of RAMPS)
    lots.add(
      landmark(ramp.id, footprintOf(ramp), RAMP_SIZE, 14, stuntRamp, {
        quarters: quartersOf(ramp),
      }),
    );
  const reserved = new Set(bridge.map(({ id }) => id));
  const built = lots.all.filter(({ id }) => !reserved.has(id) && !id.startsWith(KEPT));
  const structures = built.map((lot): Structure => {
    const foot = lot.foot ?? CITY_LAYER * 3;
    let pieces: Brick[] | null = null;
    return {
      id: lot.id,
      anchor: { x: lot.x, z: lot.z },
      bounds: {
        x0: lot.x,
        z0: lot.z,
        x1: lot.x + lot.width,
        z1: lot.z + lot.depth,
        bottom: foot,
        top: foot + lot.height,
      },
      color: lot.color,
      ...(lot.block === false ? { block: false } : {}),
      pieces: () =>
        (pieces ??= lot.build().map((piece, index) => ({
          ...piece,
          id: `${lot.id}-${index}`,
          x: piece.x + lot.x,
          y: piece.y + foot,
          z: piece.z + lot.z,
        }))),
    };
  });
  structures.push(...metroStructures(), ...bridge);
  cache.set(seed, structures);
  return structures;
}

const grids = new Map<number, Map<string, Structure[]>>();

const GRID = 64;

export function brickamiStructuresIn(
  seed: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): readonly Structure[] {
  let grid = grids.get(seed);
  if (!grid) {
    grid = new Map();
    for (const structure of brickamiStructures(seed)) {
      const { bounds } = structure;
      for (let z = Math.floor(bounds.z0 / GRID); z <= Math.floor((bounds.z1 - 1) / GRID); z++)
        for (let x = Math.floor(bounds.x0 / GRID); x <= Math.floor((bounds.x1 - 1) / GRID); x++) {
          const key = `${x},${z}`;
          const list = grid.get(key);
          if (list) list.push(structure);
          else grid.set(key, [structure]);
        }
    }
    grids.set(seed, grid);
  }
  const found = new Set<Structure>();
  for (let z = Math.floor(z0 / GRID); z <= Math.floor((z1 - 1) / GRID); z++)
    for (let x = Math.floor(x0 / GRID); x <= Math.floor((x1 - 1) / GRID); x++)
      for (const structure of grid.get(`${x},${z}`) ?? []) {
        const { bounds } = structure;
        if (bounds.x0 < x1 && bounds.x1 > x0 && bounds.z0 < z1 && bounds.z1 > z0)
          found.add(structure);
      }
  return [...found];
}

/** How tall the tallest piece of a structure stands, in plates. */
export const structureTop = (structure: Structure) =>
  Math.max(...structure.pieces().map((piece) => getWorldBounds(piece).maxY));
