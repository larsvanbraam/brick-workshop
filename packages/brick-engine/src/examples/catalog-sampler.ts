import { PARTS } from '../core.ts';
import { createShowcase } from './showcase.ts';
import type { ExampleDefinition } from './types.ts';

// The layout takes about a second to work out, so it waits until the example is built rather than
// slowing down every app that imports the engine. It places every part once.
let showcase: ReturnType<typeof createShowcase> | undefined;

export const catalogSampler: ExampleDefinition = {
  id: 'catalog-sampler',
  name: 'Catalog sampler',
  buildArea: 128,
  tags: ['catalog-coverage', 'rotations', 'flat-display', 'all-supported-parts', 'foliage'],
  expectedPieceCount: PARTS.length,
  build(add) {
    showcase ??= createShowcase(PARTS, 128, 0.5);
    for (const placement of showcase) add(...placement);
  },
};
