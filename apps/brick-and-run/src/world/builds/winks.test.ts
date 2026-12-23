import { describe, expect, it, vi } from 'vite-plus/test';
import { getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { ADS } from '../../play/scene/ads.ts';
import { brickamiStructures } from '../city/structures.ts';
import { hoardingsOf } from '../city/winks.ts';
import { WINKS } from '../places/winks.ts';
import { nearestRoad } from '../roads/roads.ts';
import { BILLBOARD, buildBillboard } from './billboard.ts';
import type { Design } from './homes.ts';
import {
  banana,
  door,
  duck,
  face,
  foot,
  henge,
  monster,
  saucer,
  scaffold,
  statue,
} from './winks.ts';

const SEED = 7;
vi.setConfig({ testTimeout: 30_000 });

const base = Array.from({ length: 1024 }, (_, i): Brick => ({
  id: `base${i}`,
  partId: '3022',
  color: 2,
  x: (i % 32) * 2,
  y: 0,
  z: Math.floor(i / 32) * 2,
  rotation: 0,
}));

describe('the odd things about town', () => {
  const designs: Record<string, Design> = {
    duck: duck(),
    monster: monster(),
    henge: henge(),
    saucer: saucer(),
    foot: foot(),
    statue: statue(),
    banana: banana(),
    door: door(),
    ...Object.fromEntries([0, 1, 2, 3].map((i) => [`face ${i}`, face(i)])),
    scaffold: scaffold(),
    billboard: { ...BILLBOARD, color: 72, build: buildBillboard },
  };
  for (const [name, { build, width, depth, height }] of Object.entries(designs))
    it(`${name}: stands up, within its lot`, () => {
      const bricks = build().map((piece, i): Brick => ({
        ...piece,
        id: `p${i}`,
        x: piece.x + 4,
        y: piece.y + 1,
        z: piece.z + 4,
      }));
      expect(
        validateAssembly({ name, bricks: [...base, ...bricks], buildArea: 64 }).slice(0, 3),
      ).toEqual([]);
      const bounds = bricks.map((brick) => getWorldBounds(brick));
      expect(Math.max(...bounds.map(({ maxX }) => maxX)) - 4).toBeLessThanOrEqual(width);
      expect(Math.max(...bounds.map(({ maxZ }) => maxZ)) - 4).toBeLessThanOrEqual(depth);
      const top = Math.max(...bounds.map(({ maxY }) => maxY)) - 1;
      expect(top).toBeLessThanOrEqual(height);
      expect(top).toBeGreaterThan(height * 0.8);
      // Few enough to have about.
      expect(bricks.length).toBeLessThan(1100);
    });

  it('are where the map says they are, and off the road', () => {
    const structures = brickamiStructures(SEED).filter(({ id }) => /^(wink|forehead)\d/.test(id));
    expect(structures).toHaveLength(8 + 5);
    for (const { name, x, z } of Object.values(WINKS)) {
      const near = structures.some(
        ({ bounds: b }) => x > b.x0 - 6 && x < b.x1 + 6 && z > b.z0 - 6 && z < b.z1 + 6,
      );
      expect(near, name).toBe(true);
    }
    for (const { id, bounds: b } of structures)
      for (const x of [b.x0, b.x1])
        for (const z of [b.z0, b.z1])
          expect(nearestRoad(x, z)?.distance ?? 99, id).toBeGreaterThan(6.5);
  });
});

describe('the advertising', () => {
  it('has a place for every billboard, and two posters for each', () => {
    brickamiStructures(SEED);
    const boards = hoardingsOf(SEED);
    expect(boards).toHaveLength(16);
    expect(ADS).toHaveLength(boards.length * 2);
    expect(new Set(ADS.map(({ title }) => title.join())).size).toBe(ADS.length);
    for (const { title } of ADS) expect(title.length).toBeLessThan(4);
  });

  it('never says whose bricks these might remind one of', () => {
    const said = JSON.stringify([ADS, WINKS]).toLowerCase();
    expect(said).not.toContain('lego');
  });
});
