import type { WorldSource } from '@brick-workshop/game/world/terrain.ts';
import { brickamiColumn } from './column.ts';
import { START } from './map.ts';
import { brickamiStructuresIn } from './structures.ts';

/** Brickami as a world: its drawn ground, and its buildings. */
export const BRICKAMI_SOURCE: WorldSource = {
  column: brickamiColumn,
  start: START,
  volcanoIn: () => null,
  caves: false,
  structuresIn: brickamiStructuresIn,
};
