import { describe, expect, it } from 'vite-plus/test';
import type { Brick } from '@brick-workshop/engine';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { IDLE, parkVehicle, stepVehicle } from '@brick-workshop/vehicles/vehicle';
import { PARKING, buildParking } from './towers.ts';

const SIZE = 128;
/** The garage on open ground, which is a plate thick, in the middle of the scene. */
function garage() {
  const at = { x: (SIZE - PARKING.width) / 2, z: (SIZE - PARKING.depth) / 2 };
  const bricks = buildParking().map((piece, index): Brick => ({
    ...piece,
    id: `garage-${index}`,
    x: piece.x + at.x,
    y: piece.y + 1,
    z: piece.z + at.z,
  }));
  const walk = new WalkWorld(bricks, SIZE, Infinity);
  walk.setBoxes('ground', [{ minX: -90, maxX: 90, minY: 0, maxY: 0.4, minZ: -90, maxZ: 90 }]);
  /** A spot on the garage's own studs, in the scene. */
  const spot = (x: number, z: number) => ({ x: at.x + x - SIZE / 2, z: SIZE / 2 - at.z - z });
  return { walk, spot };
}

describe('the garage', () => {
  for (const kind of ['car', 'supercar'] as const)
    it(`lets a ${kind} drive up to its roof, a ramp at a time`, () => {
      const { walk, spot } = garage();
      for (let level = 0; level < 3; level++) {
        // In from the front on the left, then from the back on the right, and round again.
        const left = level % 2 === 0;
        const { x, z } = left ? spot(4, level ? 40 : 52) : spot(28, 3);
        const floor = (1 + level * 22) * 0.4;
        const car = parkVehicle('a', kind, x, z, left ? Math.PI : 0, floor);
        car.driven = car.settled = true;
        for (let i = 0; i < 400 && car.y < floor + 8.7; i++) {
          stepVehicle(walk, car, { ...IDLE, throttle: car.speed < 12 ? 1 : 0 }, 1 / 60);
        }
        const at = `level ${level}, at ${(car.x - spot(0, 0).x).toFixed(1)}, ${(spot(0, 0).z - car.z).toFixed(1)}`;
        expect(car.y, at).toBeCloseTo(floor + 22 * 0.4);
      }
    });
});
