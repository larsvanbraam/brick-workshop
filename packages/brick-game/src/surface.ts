import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { Surface } from '@brick-workshop/walk/walk';
import type { Biome, Column } from './world/terrain.ts';

/** A brick layer in scene units: three plates. */
const LAYER = 3 * PLATE_HEIGHT;
/** How far over the ground's top the feet may be and still stand on it, in scene units. */
const ON_GROUND = 0.3;

/** What each kind of ground sounds like underfoot. */
export const SURFACE_OF_BIOME: Record<Biome, Exclude<Surface, 'water'>> = {
  meadow: 'grass',
  forest: 'grass',
  marsh: 'grass',
  yard: 'grass',
  field: 'grass',
  beach: 'sand',
  desert: 'sand',
  // A seabed or riverbed walked dry.
  sea: 'sand',
  river: 'sand',
  snow: 'snow',
  rock: 'stone',
  volcanic: 'stone',
  lava: 'stone',
  road: 'stone',
  pavement: 'stone',
};

/**
 * What the walker's feet (`feet`, scene y) stand on in a column: shallow water over it, the
 * ground itself (also down a hole dug into it), or null for anything built on top of it, which
 * sounds like the plastic it is.
 */
export function surfaceAt(column: Column, feet: number): Surface | null {
  if (column.water > column.height && feet < column.water * LAYER - 0.05) return 'water';
  if (feet > column.height * LAYER + ON_GROUND) return null;
  return SURFACE_OF_BIOME[column.biome];
}
