import { describe, expect, it } from 'vite-plus/test';
import { WalkWorld } from '@brick-workshop/walk/walk';
import {
  IDLE,
  VEHICLES,
  exitPlace,
  isAtRest,
  parkVehicle,
  settleVehicle,
  specOf,
  stepVehicle,
  waterAt,
} from './vehicle';
import type { DriveInput, Vehicle } from './vehicle';

const SEA = 3.6;
/** Open water, with a quay a layer over it north of z = -60 and a flat beach east of x = 60. */
function bay() {
  const world = new WalkWorld([], 128, Infinity);
  world.setBoxes('sea', [{ minX: -160, maxX: 160, minY: 0, maxY: SEA, minZ: -160, maxZ: 160 }]);
  world.setBoxes('quay', [{ minX: -160, maxX: 160, minY: 0, maxY: 4.8, minZ: -160, maxZ: -60 }]);
  world.water = (x, z) => (z < -60 || x > 60 ? null : SEA);
  // Someone swimming there would be handed back.
  world.drift = () => [30, 0];
  return world;
}

function launch(world: WalkWorld, kind: 'speedboat' | 'jetski' = 'speedboat', yaw = 0) {
  const boat = parkVehicle('boat', kind, 0, 0, yaw);
  expect(settleVehicle(world, boat)).toBe(true);
  boat.driven = true;
  return boat;
}

function run(world: WalkWorld, boat: Vehicle, input: Partial<DriveInput>, seconds: number) {
  let hits = 0;
  for (let i = 0; i < seconds * 60; i++)
    if (stepVehicle(world, boat, { ...IDLE, ...input }, 1 / 60)) hits++;
  return hits;
}

describe('boats', () => {
  it('float where they are left, whatever the tide does to swimmers', () => {
    const world = bay();
    const boat = launch(world);
    expect(boat.y).toBe(SEA);
    run(world, boat, {}, 3);
    expect([boat.x, boat.y, boat.z]).toEqual([0, SEA, 0]);
    expect(isAtRest(boat)).toBe(true);
  });

  it('gather way, ride up at the bow, lean into turns, slide a little and slow down', () => {
    const world = bay();
    const boat = launch(world, 'speedboat', Math.PI);
    run(world, boat, { throttle: 1 }, 4);
    expect(boat.speed).toBeGreaterThan(12);
    expect(boat.pitch).toBeGreaterThan(0.05);
    run(world, boat, { throttle: 1, steer: 1 }, 0.6);
    expect(boat.roll).toBeLessThan(-0.05);
    const ahead = Math.hypot(boat.velocityX, boat.velocityZ);
    expect(ahead).toBeGreaterThan(boat.speed);
    run(world, boat, {}, 8);
    expect(isAtRest(boat)).toBe(true);
    run(world, boat, { throttle: -1 }, 5);
    expect(boat.speed).toBeCloseTo(-VEHICLES.speedboat.reverseSpeed);
    expect(boat.y).toBe(SEA);
  });

  it('take the pace the game sets', () => {
    expect(specOf({ kind: 'jetski', pace: 1.5 }).maxSpeed).toBe(VEHICLES.jetski.maxSpeed * 1.5);
  });

  it('stop at a quay with a bump, never climb it, and back off', () => {
    for (const yaw of [0, 0.5]) {
      const world = bay();
      const boat = launch(world, 'speedboat', yaw);
      expect(run(world, boat, { throttle: 1 }, 9)).toBeGreaterThan(0);
      expect(boat.z).toBeGreaterThan(-60);
      expect(boat.y).toBe(SEA);
      const { z } = boat;
      run(world, boat, { throttle: -1 }, 3);
      expect(boat.z).toBeGreaterThan(z + 4);
    }
  });

  it('run softly up a beach, and always come off it again', () => {
    for (const kind of ['speedboat', 'jetski'] as const) {
      const world = bay();
      const boat = launch(world, kind, -Math.PI / 2);
      expect(run(world, boat, { throttle: 1 }, 9)).toBe(0);
      expect(boat.x).toBeGreaterThan(60 - VEHICLES[kind].length / 2);
      expect(waterAt(world, boat.x, boat.z)).toBe(SEA);
      run(world, boat, { throttle: -1 }, 3);
      expect(boat.x).toBeLessThan(55);
    }
  });

  it('work their way back when something has left them on dry land', () => {
    const world = bay();
    const boat = launch(world, 'speedboat', -Math.PI / 2);
    boat.x = 66;
    run(world, boat, { throttle: -1 }, 6);
    expect(boat.x).toBeLessThan(58);
  });

  it('are turned back by the current at the edge of the world', () => {
    const world = bay();
    world.current = (_, z) => (z > 100 ? [0, (100 - z) * 2] : null);
    const boat = launch(world, 'speedboat', Math.PI);
    run(world, boat, { throttle: 1 }, 20);
    expect(boat.z).toBeLessThan(120);
  });

  it('put you out on a quay or a beach in reach, and in the water at sea', () => {
    const world = bay();
    const boat = launch(world, 'speedboat', Math.PI / 2);
    expect(exitPlace(world, boat, false)).toMatchObject({ y: SEA, found: true });
    boat.z = -60 + 3.4;
    const quay = exitPlace(world, boat, false);
    expect(quay.y).toBeCloseTo(4.8);
    expect(quay.z).toBeLessThan(-60);
    Object.assign(boat, { x: 54, z: 0 });
    expect(exitPlace(world, boat, false).x).toBeGreaterThan(60);
  });

  it('are no use on land, and nor is a car any use to them', () => {
    const world = bay();
    const car = parkVehicle('car', 'car', 0, -100, 0);
    expect(settleVehicle(world, car)).toBe(true);
    expect(car.y).toBeCloseTo(4.8);
  });
});
