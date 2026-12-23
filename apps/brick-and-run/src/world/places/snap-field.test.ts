import { describe, expect, it, vi } from 'vite-plus/test';
import { IDLE, parkVehicle, stepVehicle } from '@brick-workshop/vehicles/vehicle';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { JOBS } from '../../play/jobs/jobs.ts';
import { AIRFIELD } from './airside.ts';
import { brickamiColumn } from '../map/column.ts';
import { ROADS, VEHICLE_SPAWNS } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';
import { brickamiStructures } from '../city/structures.ts';

vi.setConfig({ testTimeout: 30_000 });
const plane = VEHICLE_SPAWNS.find(({ id }) => id === 'airplane2')!;
const runway = ROADS.find((road) => road.runway)!.points;
const [start, end] = [runway[0]!, runway.at(-1)!];

describe('Snap Field', () => {
  it('has a plane at the start of its runway, with all of it ahead', () => {
    expect(plane.heading).toBe('west');
    expect(start[0] - plane.x).toBeLessThan(15);
    // Tarmac under its wheels for far longer than it needs, level ground all the way, and nothing
    // built over it. (The runway leans a little; the plane does not.)
    const field = brickamiStructures(7).filter(({ id }) => id.startsWith('airfield'));
    expect(field.length).toBeGreaterThan(6);
    for (let x = plane.x + 7; x > end[0] + 2; x--)
      for (const z of [-3, 0, 3].map((off) => plane.z + off)) {
        const { biome, height } = brickamiColumn(7, Math.floor(x), Math.floor(z));
        expect(height, `${x},${z}`).toBe(4);
        if (x > plane.x - 100) expect(biome, `${x},${z}`).toBe('road');
      }
    for (const { bounds } of field) expect(bounds.z0 - plane.z).toBeGreaterThan(8);
  });

  it('is long enough to be well over the trees by the end of it', () => {
    const length = plane.x - end[0];
    const world = new WalkWorld([], 128, Infinity);
    world.setBoxes('runway', [
      { minX: -7, maxX: 7, minY: 0, maxY: 1.2, minZ: -length, maxZ: 10 },
      // A wood across the end, taller than any there.
      { minX: -50, maxX: 50, minY: 0, maxY: 34, minZ: -length - 40, maxZ: -length },
    ]);
    world.ceiling = 200;
    const flown = parkVehicle('plane', 'airplane', 0, 0, 0);
    flown.driven = true;
    for (let i = 0; i < 1200 && flown.z > -length - 45; i++)
      stepVehicle(world, flown, { ...IDLE, throttle: 1, rise: 1 }, 1 / 60);
    expect(flown.z).toBeLessThan(-length - 44);
  });

  it('stands on level ground, off both roads, and leaves the snack where it was', () => {
    for (const { id, bounds } of brickamiStructures(7)) {
      if (!id.startsWith('airfield')) continue;
      const { x0, x1, z0, z1 } = bounds;
      for (const [x, z] of [
        [x0, z0],
        [x1 - 1, z0],
        [x0, z1 - 1],
        [x1 - 1, z1 - 1],
      ] as const) {
        // prettier-ignore
        expect(brickamiColumn(7, x, z), id).toMatchObject({ height: 4, biome: 'pavement' });
        expect(nearestRoad(x, z)!.distance, id).toBeGreaterThan(6.5);
      }
    }
    const snack = JOBS.find(({ id }) => id === 'gators')!.steps[0]!;
    expect(snack.x).toBeLessThan(AIRFIELD.x0 - 40);
    expect(nearestRoad(snack.x, snack.z)!.road.runway).toBe(true);
  });
});
