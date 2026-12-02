import { describe, expect, it } from 'vite-plus/test';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { surfaceAt } from './surface.ts';
import type { Column } from './world/terrain.ts';

const LAYER = 3 * PLATE_HEIGHT;
const column = (fields: Partial<Column>): Column => ({
  height: 5,
  water: 0,
  biome: 'meadow',
  warmth: 0.5,
  moisture: 0.5,
  ...fields,
});

describe('the ground underfoot', () => {
  it('follows the ground the walker stands on', () => {
    expect(surfaceAt(column({}), 5 * LAYER)).toBe('grass');
    expect(surfaceAt(column({ biome: 'beach' }), 5 * LAYER)).toBe('sand');
    expect(surfaceAt(column({ biome: 'snow' }), 5 * LAYER)).toBe('snow');
    expect(surfaceAt(column({ biome: 'road' }), 5 * LAYER)).toBe('stone');
  });

  it('is still the ground down a hole dug into it', () => {
    expect(surfaceAt(column({ biome: 'desert' }), 3 * LAYER)).toBe('sand');
  });

  it('is plastic on anything built on top of the ground', () => {
    expect(surfaceAt(column({}), 5 * LAYER + PLATE_HEIGHT)).toBeNull();
    expect(surfaceAt(column({}), 7 * LAYER)).toBeNull();
  });

  it('splashes wading in shallow water, and is the bed where it is dry', () => {
    const shallows = column({ biome: 'sea', height: 2, water: 3 });
    expect(surfaceAt(shallows, 2 * LAYER)).toBe('water');
    expect(surfaceAt(column({ biome: 'sea', height: 2 }), 2 * LAYER)).toBe('sand');
  });
});
