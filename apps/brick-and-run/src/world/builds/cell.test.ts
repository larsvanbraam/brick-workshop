import { describe, expect, it } from 'vite-plus/test';
import { getWorldBounds } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { CELL, buildStation } from './civic.ts';

describe('the cell', () => {
  const bricks = buildStation().map((piece, i): Brick => ({ ...piece, id: `s${i}` }));
  const solid = (x: number, y: number, z: number) =>
    bricks.some((brick) => {
      const b = getWorldBounds(brick);
      return (
        b.minX < x + 0.6 &&
        b.maxX > x - 0.6 &&
        b.minZ < z + 0.6 &&
        b.maxZ > z - 0.6 &&
        b.minY < y + 12 &&
        b.maxY > y
      );
    });

  it('has room to wake up in, and a way out through its gate and the front door', () => {
    for (let z = CELL.z; z < 16; z += 0.5) expect(solid(CELL.x, 0, z), `${z}`).toBe(false);
  });

  it('has no other way out than its gate', () => {
    const { gate } = CELL;
    // Nowhere along the bars do two studs in a row lie open, but for the gap the gate closes.
    for (let x = 15; x < 24; x++)
      if (x < gate.x - 1 || x > gate.x + gate.wide - 1)
        expect(solid(x + 1, 0, gate.z + 0.5), `${x}`).toBe(true);
  });
});
