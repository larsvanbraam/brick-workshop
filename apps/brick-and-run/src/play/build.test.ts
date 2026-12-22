import { describe, expect, it } from 'vite-plus/test';
import { getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { CITY_PARTS } from '../world/parts.ts';
import { BLUEPRINTS, POCKETS, lotFor, raise, salvage } from './build.ts';
import type { Box } from './build.ts';

const ground: Box = { minX: -50, maxX: 50, minY: 0, maxY: 12, minZ: -50, maxZ: 50 };
const standing =
  (...boxes: Box[]) =>
  (within: Box) =>
    [ground, ...boxes].filter(
      (box) =>
        box.minX < within.maxX &&
        box.maxX > within.minX &&
        box.minZ < within.maxZ &&
        box.maxZ > within.minZ &&
        box.minY < within.maxY,
    );
const me = { x: 0, y: 12, z: 0 };
const [ramp] = BLUEPRINTS;

describe('blueprints', () => {
  const base: Brick[] = [];
  for (let x = 0; x < 16; x += 2)
    for (let z = 0; z < 16; z += 2)
      base.push({ id: `base${x}-${z}`, partId: '3022', color: 2, x, y: 0, z, rotation: 0 });
  for (const blueprint of BLUEPRINTS)
    it(`${blueprint.name} stands up whichever way it is turned`, () => {
      for (let quarters = 0; quarters < 4; quarters++) {
        const lot = { x: 2, y: 1, z: 2, width: 0, depth: 0, quarters };
        const bricks = raise(blueprint, lot, 1);
        expect(
          validateAssembly({ name: blueprint.id, bricks: [...base, ...bricks], buildArea: 16 }),
        ).toEqual([]);
      }
      for (const { partId } of blueprint.pieces) expect(CITY_PARTS).toContain(partId);
    });

  it('costs more than nothing, and the first can be had from the start', () => {
    expect(Math.min(...BLUEPRINTS.map(({ pieces }) => pieces.length))).toBeLessThanOrEqual(
      POCKETS.start,
    );
    expect(salvage(100, 0)).toBe(25);
    expect(salvage(0, 12)).toBe(12);
  });
});

describe('a lot', () => {
  it('is ahead of the player, on the ground, going up away from them', () => {
    for (const [dx, dz] of [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ] as const) {
      const lot = lotFor(ramp!, me, { dx, dz }, standing());
      expect(lot.no).toBeUndefined();
      expect(lot.y).toBe(12);
      const [cx, cz] = [lot.x + lot.width / 2, lot.z + lot.depth / 2];
      expect(cx * dx + cz * dz).toBeGreaterThan(5);
      // The highest step is the furthest.
      const bricks = raise(ramp!, lot, 1).map((piece) => getWorldBounds(piece));
      const far = (box: Box) => box.minX * dx + box.minZ * dz;
      const high = bricks.reduce((best, each) => (each.maxY > best.maxY ? each : best));
      expect(far(high)).toBeGreaterThanOrEqual(Math.max(...bricks.map(far)) - 2.1);
    }
  });

  it('says so when something is in the way, or there is nothing under it', () => {
    const wall: Box = { minX: -5, maxX: 5, minY: 12, maxY: 60, minZ: 6, maxZ: 8 };
    expect(lotFor(ramp!, me, { dx: 0, dz: 1 }, standing(wall)).no).toBe('Something is in the way');
    expect(lotFor(ramp!, me, { dx: 0, dz: 1 }, () => []).no).toBe('Nothing to stand it on');
    const lump: Box = { minX: -1, maxX: 1, minY: 12, maxY: 15, minZ: 5, maxZ: 8 };
    expect(lotFor(ramp!, me, { dx: 0, dz: 1 }, standing(lump)).no).toBe('The ground is too uneven');
  });
});
