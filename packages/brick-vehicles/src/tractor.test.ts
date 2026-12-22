import { describe, expect, it } from 'vite-plus/test';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { MODELS } from './models';
import { IDLE, VEHICLES, parkVehicle, stepVehicle } from './vehicle';

describe('the tractor', () => {
  it('stands on all four wheels, the small ones in front', () => {
    const wheels = MODELS.tractor.moving;
    expect(wheels).toHaveLength(4);
    for (const { pivot, steer, gear } of wheels) {
      // The front ones steer, and go round faster for being smaller.
      expect(Boolean(steer)).toBe(pivot[2] < 0);
      expect(-pivot[1] * (gear ?? 1)).toBeCloseTo(54);
    }
  });

  it('is slower than a car, and climbs into standing wheat', () => {
    expect(VEHICLES.tractor.maxSpeed).toBeLessThan(VEHICLES.car.maxSpeed);
    const world = new WalkWorld([], 128, Infinity);
    world.setBoxes('field', [
      { minX: -50, maxX: 50, minY: 0, maxY: 1.2, minZ: -60, maxZ: 40 },
      { minX: -50, maxX: 50, minY: 1.2, maxY: 2.4, minZ: -60, maxZ: -15 },
    ]);
    const tractor = parkVehicle('t', 'tractor', 0, 0, 0);
    tractor.driven = true;
    for (let i = 0; i < 150; i++) stepVehicle(world, tractor, { ...IDLE, throttle: 1 }, 1 / 30);
    expect(tractor.z).toBeLessThan(-20);
    expect(tractor.y).toBeCloseTo(2.4);
  });
});
