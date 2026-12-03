import { describe, expect, it } from 'vite-plus/test';
import { DESK_BRICKS } from './scene-units.ts';
import { planBuildSteps } from './build-order.ts';

describe('the intro build', () => {
  it('places every piece of the desk once, in a few dozen steps', () => {
    const steps = planBuildSteps();
    const placed = steps.flat();
    expect(new Set(placed).size).toBe(DESK_BRICKS.length);
    expect(placed.length).toBe(DESK_BRICKS.length);
    expect(steps.length).toBeGreaterThan(20);
    expect(steps.length).toBeLessThan(120);
  });
});
