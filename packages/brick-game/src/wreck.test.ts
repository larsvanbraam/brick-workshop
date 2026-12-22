import { describe, expect, it } from 'vite-plus/test';
import type { Brick } from '@brick-workshop/engine';
import { WorldIndex, structureOf } from './world-index.ts';

/** Four legs of 2 x 2 bricks, four high, with a plate across them, standing on the ground. */
const table = (): Brick[] => {
  const pieces: Omit<Brick, 'id'>[] = [];
  for (const x of [0, 6])
    for (const z of [0, 6])
      for (let i = 0; i < 4; i++)
        pieces.push({ partId: '3003', color: 4, x, y: i * 3, z, rotation: 0 });
  for (const z of [0, 6]) pieces.push({ partId: '3034', color: 1, x: 0, y: 12, z, rotation: 90 });
  return pieces.map((piece, index) => ({ ...piece, id: `b1-${index}@0,-1` }));
};
const box = (minX: number, maxX: number, maxZ: number) => ({
  minX,
  maxX,
  minY: 0,
  maxY: 4,
  minZ: 0,
  maxZ,
});

describe('wreck', () => {
  it('names the structure a piece belongs to', () => {
    expect(structureOf('b12-345@-3,-1')).toBe('b12');
    expect(structureOf('c100-250-7@3,1')).toBe('c100-250');
  });

  it('brings down what stood on the pieces it knocks out, and leaves the rest', () => {
    const index = new WorldIndex(table());
    const fallen = index.wreck(box(0, 2, 2), () => true);
    // One leg; the plate over it still rests on the leg at its other end.
    expect(fallen).toHaveLength(4);
    expect(fallen.every(({ x, z }) => x === 0 && z === 0)).toBe(true);
  });

  it('brings the whole thing down once it has lost most of its footing', () => {
    const index = new WorldIndex(table());
    for (const { id } of index.wreck(box(0, 2, 2), () => true)) index.remove(id);
    const left = index.bricks.size;
    expect(left).toBe(14);
    expect(index.wreck(box(6, 8, 2), () => true)).toHaveLength(left);
  });

  it('touches nothing that may not break', () => {
    expect(new WorldIndex(table()).wreck(box(0, 8, 8), () => false)).toEqual([]);
  });
});
