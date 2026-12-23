import { expect, it, vi } from 'vite-plus/test';
import { WalkWorld } from '@brick-workshop/walk/walk';
import {
  VEHICLES,
  parkVehicle,
  parkedBoxes,
  settleVehicle,
} from '@brick-workshop/vehicles/vehicle';
import { DEALER, FANCY_CARS, SHOWPIECE, isFancy, onLot } from './dealer.ts';
import { START, VEHICLE_SPAWNS } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';
import { brickamiStructures } from '../city/structures.ts';

vi.setConfig({ testTimeout: 30_000 });
const FRAME = 128;

it('stands on its corner, near where the game starts', () => {
  expect(Math.hypot(DEALER.x0 - START.x, DEALER.z0 - START.z)).toBeLessThan(200);
  for (const x of [DEALER.x0, DEALER.x1 - 1])
    for (const z of [DEALER.z0, DEALER.z1 - 1])
      expect(nearestRoad(x, z)?.distance ?? 99).toBeGreaterThan(9.5);
  expect(FANCY_CARS.length).toBeLessThanOrEqual(5);
  for (const car of FANCY_CARS) {
    expect(VEHICLE_SPAWNS).toContain(car);
    expect(isFancy(car.id) && onLot(car)).toBe(true);
  }
  expect(VEHICLES.supercar.maxSpeed).toBeGreaterThan(VEHICLES.racecar.maxSpeed);
});

it('has its cars on the showroom floor, under the roof, with room for the showpiece to turn', () => {
  const showroom = brickamiStructures(7).find(({ id }) => id === 'showroom0')!;
  const walk = new WalkWorld(showroom.pieces(), FRAME, Infinity);
  walk.setBoxes('ground', [{ minX: 0, maxX: 2000, minY: 0, maxY: 4.8, minZ: -2000, maxZ: 0 }]);
  for (const { id, kind, x, z, layer } of FANCY_CARS) {
    const y = layer === undefined ? undefined : layer * 1.2;
    const [sx, sz] = [x - FRAME / 2, FRAME / 2 - z];
    for (let turn = 0; turn < (id === SHOWPIECE ? 12 : 1); turn++) {
      const car = parkVehicle(id, kind, sx, sz, (turn / 12) * Math.PI * 2, y);
      settleVehicle(walk, car);
      expect(car.y, id).toBeLessThan(5.3);
      for (const box of parkedBoxes(car))
        expect(walk.query({ ...box, minY: car.y + 0.01 }), `${id}, turn ${turn}`).toEqual([]);
    }
  }
});
