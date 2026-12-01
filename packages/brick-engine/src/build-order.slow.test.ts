import { describe, expect, it } from 'vite-plus/test';
import { placeBrick } from './core.ts';
import type { Assembly } from './core.ts';
import { EXAMPLES, createExampleAssembly } from './examples/registry.ts';

/**
 * Every example lists each piece after whatever holds it up, as the building instructions and
 * the workshop's replays assume. The registry itself only validates the finished build, which
 * keeps loading large examples fast, so the order is checked here, a piece at a time.
 */
describe('example build order', () => {
  it.each(EXAMPLES)(
    'places every piece of the $name after what holds it',
    ({ id }) => {
      const source = createExampleAssembly(id);
      let built: Assembly = { ...source, bricks: [] };
      for (const [index, brick] of source.bricks.entries()) {
        const result = placeBrick(built, brick);
        if (!result.ok)
          throw new Error(
            `${id}: piece ${index + 1} (${brick.id}, ${brick.partId} at ${brick.x}, ${brick.y}, ${brick.z}) comes before what holds it: ${result.issues.map((issue) => issue.message).join(' ')}`,
          );
        built = result.assembly;
      }
      expect(built.bricks).toHaveLength(source.bricks.length);
    },
    60_000,
  );
});
