import { describe, expect, it } from 'vite-plus/test';
import { LAYER, toScene, toWorld, topOf } from './frame.ts';

describe('the scene and the world', () => {
  it('are each other’s mirror image, about the middle of the frame', () => {
    expect(toScene({ x: 64, z: 64 }, 128)).toEqual({ x: 0, z: 0 });
    expect(toScene({ x: 70, z: 70 }, 128)).toEqual({ x: 6, z: -6 });
    const spot = { x: 1482.5, z: -31 };
    expect(toWorld(toScene(spot, 128), 128)).toEqual(spot);
  });

  it('measures height in brick layers', () => {
    expect(LAYER).toBeCloseTo(1.2);
    expect(topOf({ height: 1, water: 3 })).toBeCloseTo(3.6);
    expect(topOf({ height: 4, water: 0 })).toBeCloseTo(4.8);
  });
});
