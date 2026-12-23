import { describe, expect, it, vi } from 'vite-plus/test';
import { getWorldBounds } from '@brick-workshop/engine';
import { CHUNK } from '@brick-workshop/game/chunks.ts';
import { generateChunk } from '@brick-workshop/game/world/generate.ts';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { BRICKAMI_SOURCE } from '../source.ts';
import { CLEARINGS, SUMMIT, SUMMIT_ROAD } from './wild.ts';

const SEED = 1;
// The first test to ask lays out the whole city.
vi.setConfig({ testTimeout: 30_000 });

describe('the mountain, in bricks', () => {
  const spots = [SUMMIT, CLEARINGS.south, ...[1, 7, 15, 25].map((i) => SUMMIT_ROAD[i]!)].map(
    (at) => ('x' in at ? at : { x: at[0], z: at[1] }),
  );
  spots.forEach(({ x, z }, index) =>
    it(`has ground without gaps, down to its lowest neighbour (${index})`, () => {
      const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
      const [cx, cz] = [Math.floor(x / CHUNK), Math.floor(z / CHUNK)];
      const { bricks } = generateChunk(SEED, cx, cz, terrain, Infinity);
      const filled = new Set<string>();
      for (const brick of bricks) {
        const { minX, maxX, minY, maxY, minZ, maxZ } = getWorldBounds(brick);
        for (let layer = Math.floor(minY / 3); layer * 3 < maxY; layer++)
          for (let bz = Math.floor(minZ); bz < maxZ; bz++)
            for (let bx = Math.floor(minX); bx < maxX; bx++) filled.add(`${bx},${layer},${bz}`);
      }
      const gaps: string[] = [];
      for (let bz = cz * CHUNK; bz < (cz + 1) * CHUNK; bz++)
        for (let bx = cx * CHUNK; bx < (cx + 1) * CHUNK; bx++) {
          const { height } = terrain.column(bx, bz);
          const low = Math.min(
            height - 1,
            terrain.column(bx + 1, bz).height,
            terrain.column(bx - 1, bz).height,
            terrain.column(bx, bz + 1).height,
            terrain.column(bx, bz - 1).height,
          );
          for (let layer = low; layer < height; layer++)
            if (!filled.has(`${bx},${layer},${bz}`)) gaps.push(`${bx},${layer},${bz}`);
        }
      expect(gaps.slice(0, 5)).toEqual([]);
    }),
  );
});
