import { describe, expect, it } from 'vite-plus/test';
import { Labels, clampView, fitView, openView, panView, wholeScale, zoomView } from './map-view.ts';
import type { MapViewState } from './map-view.ts';

const CITY = { x0: 50, z0: 0, x1: 2080, z1: 2440 };
const size = { width: 900, height: 600 };
/** The world studs under a point of the map. */
const under = (view: MapViewState, x: number, y: number) => ({
  x: view.x - (x - size.width / 2) / view.scale,
  z: view.z + (y - size.height / 2) / view.scale,
});

describe('the open map', () => {
  it('opens round the walker in a big world, and whole in a small one', () => {
    const big = openView({ x: 1200, z: 1000 }, CITY, size);
    expect([big.x, big.z]).toEqual([1200, 1000]);
    expect(size.width / big.scale).toBeCloseTo(900);
    const isle = { x0: -40, z0: -40, x1: 680, z1: 560 };
    const small = openView({ x: 100, z: 100 }, isle, size);
    expect(small.scale).toBeCloseTo(Math.max(1, wholeScale(isle, size)));
  });

  it('keeps what is under the pointer under it while zooming', () => {
    const view = openView({ x: 1200, z: 1000 }, CITY, size);
    const before = under(view, 620, 180);
    const closer = zoomView(view, 1.4, { x: 620, y: 180 }, CITY, size);
    expect(closer.scale).toBeCloseTo(view.scale * 1.4);
    const after = under(closer, 620, 180);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.z).toBeCloseTo(before.z);
  });

  it('goes no further out than the whole world, nor closer than it is worth', () => {
    const view = openView({ x: 1200, z: 1000 }, CITY, size);
    const middle = { x: 450, y: 300 };
    const out = zoomView(view, 0.001, middle, CITY, size);
    expect(out.scale).toBeCloseTo(wholeScale(CITY, size));
    expect([out.x, out.z]).toEqual([1065, 1220]);
    expect(zoomView(view, 1000, middle, CITY, size).scale).toBe(2);
  });

  it('goes along with a drag, and stops at the edge of the world', () => {
    const view = openView({ x: 1200, z: 1000 }, CITY, size);
    const dragged = panView(view, 50, 30, CITY, size);
    // What was in the middle is now to the right of it and below.
    const at = under(dragged, 500, 330);
    expect(at.x).toBeCloseTo(1200);
    expect(at.z).toBeCloseTo(1000);
    const far = panView(view, 1e6, 1e6, CITY, size);
    expect(clampView(far, CITY, size)).toEqual(far);
    expect([far.x, far.z]).toEqual([CITY.x1, CITY.z0]);
  });

  it('can be dragged every way, however far out it is', () => {
    for (const scale of [wholeScale(CITY, size), 0.3, 0.45, 1]) {
      const view = fitView({ x: 1065, z: 1220, scale }, CITY, size);
      for (const [dx, dy] of [
        [60, 0],
        [-60, 0],
        [0, 40],
        [0, -40],
      ] as const) {
        const now = panView(view, dx, dy, CITY, size);
        expect(now.x - view.x).toBeCloseTo(dx / scale);
        expect(now.z - view.z).toBeCloseTo(-dy / scale);
        expect(now.scale).toBe(scale);
      }
    }
  });

  it('writes no name over another', () => {
    const labels = new Labels();
    expect(labels.claim(100, 100, 80, 14)).toBe(true);
    expect(labels.claim(150, 105, 80, 14)).toBe(false);
    expect(labels.claim(100, 130, 80, 14)).toBe(true);
  });
});
