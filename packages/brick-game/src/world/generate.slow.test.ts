import { describe, expect, it } from 'vite-plus/test';
import { validateAssembly } from '@brick-workshop/engine';
import { generateWorld } from './generate.ts';
import { NOISE_WORLD } from './noise-world.ts';

describe('world generation, on more seeds', () => {
  // 192187 once grew two crowns into each other across a chunk edge.
  it('joins chunks into a valid world on other seeds too', { timeout: 120_000 }, () => {
    for (const seed of [192187, 42, 9001])
      expect(validateAssembly(generateWorld(seed, NOISE_WORLD).assembly)).toEqual([]);
  });
});
