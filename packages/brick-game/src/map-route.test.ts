import { describe, expect, it, vi } from 'vite-plus/test';
import { Way, lengthOf, nearestOn, remaining } from './map-route.ts';

const line = [
  { x: 0, z: 0 },
  { x: 100, z: 0 },
  { x: 100, z: 100 },
];

describe('a line on the map', () => {
  it('starts where the player is, and keeps the corners still ahead', () => {
    expect(nearestOn(line, { x: 40, z: 6 })).toEqual({ x: 40, z: 0, off: 6, next: 1 });
    expect(remaining(line, { x: 40, z: 6 })).toEqual([{ x: 40, z: 0 }, line[1], line[2]]);
    expect(remaining(line, { x: 97, z: 50 })).toEqual([{ x: 100, z: 50 }, line[2]]);
    expect(lengthOf(line)).toBe(200);
  });

  it('is looked for again only by somebody who strays, or is going somewhere else', () => {
    const find = vi.fn(() => line);
    const way = new Way(find);
    const end = { x: 100, z: 100 };
    for (let x = 0; x < 90; x += 5) expect(way.update({ x, z: 3 }, end)).not.toBeNull();
    expect(find).toHaveBeenCalledTimes(1);
    way.update({ x: 50, z: -60 }, end);
    expect(find).toHaveBeenCalledTimes(2);
    way.update({ x: 50, z: -60 }, { x: 0, z: 0 });
    expect(find).toHaveBeenCalledTimes(3);
    expect(way.update({ x: 95, z: 95 }, end)).toBeNull();
    expect(way.update({ x: 50, z: 0 }, null)).toBeNull();
  });

  it('is not asked for over and over where there is none', () => {
    const find = vi.fn(() => null);
    const way = new Way(find);
    for (let i = 0; i < 50; i++) way.update({ x: i / 10, z: 0 }, { x: 500, z: 500 });
    expect(find).toHaveBeenCalledTimes(1);
  });
});
