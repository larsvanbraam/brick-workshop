import { describe, expect, it } from 'vite-plus/test';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { MODELS } from './models';
import { IDLE, VEHICLES, parkVehicle, stepVehicle } from './vehicle';

/** A runway: flat ground a hundred studs wide and `length` long, ahead of the plane. */
function runway(length: number) {
  const world = new WalkWorld([], 128, Infinity);
  world.setBoxes('runway', [{ minX: -50, maxX: 50, minY: 0, maxY: 1.2, minZ: -length, maxZ: 40 }]);
  return world;
}

describe('the airliner', () => {
  it('stands on its wheels, about its middle', () => {
    const { body } = MODELS.airliner;
    const xs = body.map(({ at }) => at[0]);
    expect(Math.min(...xs) + Math.max(...xs)).toBeCloseTo(0);
    const half = (VEHICLES.airliner.length / 2 + 1) * 20;
    for (const { at } of body) {
      expect(Math.abs(at[2])).toBeLessThan(half);
      expect(at[1]).toBeLessThan(0);
    }
  });

  it('gets off the ground within its runway, and climbs', () => {
    const world = runway(430);
    const plane = parkVehicle('a', 'airliner', 0, 0, 0);
    plane.driven = true;
    const step = 1 / 30;
    // It has no height until it has found the ground.
    stepVehicle(world, plane, IDLE, step);
    let off = 0;
    for (let t = 0; t < 14 && plane.y < 12; t += step) {
      stepVehicle(world, plane, { ...IDLE, throttle: 1, rise: 1 }, step);
      if (!plane.grounded && !off) off = -plane.z;
    }
    expect(off).toBeGreaterThan(20);
    expect(off).toBeLessThan(300);
    expect(plane.y).toBeGreaterThan(11);
  });

  it('stays down below its take-off speed', () => {
    const world = runway(430);
    const plane = parkVehicle('a', 'airliner', 0, 0, 0);
    plane.driven = true;
    for (let i = 0; i < 40; i++)
      stepVehicle(world, plane, { ...IDLE, throttle: 1, rise: 1 }, 1 / 30);
    expect(plane.speed).toBeLessThan(VEHICLES.airliner.takeoffSpeed!);
    expect(plane.grounded).toBe(true);
  });
});
