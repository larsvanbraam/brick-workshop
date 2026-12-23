import type { WorldSource } from '@brick-workshop/game/world/terrain.ts';
import { brickamiColumn } from './map/column.ts';
import { START } from './map/map.ts';
import { crossingAt, signalTime } from './roads/signals.ts';
import { LAYERS } from './places/wild.ts';
import { brickamiStructuresIn } from './city/structures.ts';

/** Brickami as a world: its drawn ground, and its buildings. */
export const BRICKAMI_SOURCE: WorldSource = {
  column: brickamiColumn,
  start: START,
  // The signals run on the page's own clock, which the game's scene goes by as well.
  mayCross: (x, z) => crossingAt(x + 0.5, z + 0.5, signalTime()) === 'walk',
  volcanoIn: () => null,
  caves: false,
  layers: LAYERS,
  volcanoes: false,
  structuresIn: brickamiStructuresIn,
};
