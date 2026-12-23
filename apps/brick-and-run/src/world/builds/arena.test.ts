import { describe, expect, it, vi } from 'vite-plus/test';
import { IDLE, parkVehicle, settleVehicle, stepVehicle } from '@brick-workshop/vehicles/vehicle';
import { WalkWorld, stepWalker } from '@brick-workshop/walk/walk';
import type { Walker } from '@brick-workshop/walk/walk';
import { brickamiColumn } from '../map/column.ts';
import { streetLights } from '../city/lights.ts';
import { STADIUM } from '../map/map.ts';
import { brickamiStructures } from '../city/structures.ts';

const [SEED, FRAME, GROUND] = [7, 128, 4.8];
vi.setConfig({ testTimeout: 30_000 });

/** The whole Studium on level ground, to walk and drive about in. */
const arena = (() => {
  let world: WalkWorld | null = null;
  return () => {
    if (world) return world;
    const near = brickamiStructures(SEED).filter(({ id }) => /^(stand|light|goal)\d/.test(id));
    world = new WalkWorld(
      near.flatMap((structure) => structure.pieces()),
      FRAME,
      Infinity,
    );
    const floor = { minX: 300, maxX: 600, minY: 0, maxY: GROUND, minZ: -1200, maxZ: -700 };
    world.setBoxes('ground', [floor]);
    world.ceiling = 100;
    return world;
  };
})();
const { x: cx, z: cz } = STADIUM;

/** Walks from spot to spot, in studs from the middle of the pitch, and gives the plates it ends up over the ground. */
function walk(spots: readonly (readonly [x: number, z: number])[]) {
  const at = ([x, z]: readonly [number, number]) => ({ x: cx + x - 64, z: 64 - (cz + z) });
  const walker: Walker = { ...at(spots[0]!), y: GROUND, velocityY: 0, grounded: true };
  for (const spot of spots.slice(1)) {
    const to = at(spot);
    for (let i = 0; i < 1500 && Math.hypot(to.x - walker.x, to.z - walker.z) > 0.3; i++) {
      const yaw = Math.atan2(walker.x - to.x, walker.z - to.z);
      const input = { forward: 1, strafe: 0, yaw, run: false, jump: false };
      stepWalker(arena(), walker, input, 1 / 60);
    }
    expect(Math.hypot(to.x - walker.x, to.z - walker.z), `reaches ${spot.join()}`).toBeLessThan(1);
  }
  return Math.round((walker.y - GROUND) / 0.4);
}

describe('The Studium', () => {
  it('can be walked into from every side', () => {
    for (const [x, z] of [[0, -112], [0, 112], [-66, 0], [66, 0]] as const) // prettier-ignore
      expect(walk([[x, z], [0, 0]])).toBe(0); // prettier-ignore
  });

  it('has a way up from the grass to the back row, a step at a time', () => {
    // Over the front rows to the walkway, up its stairs, and on to the top of the upper tier.
    expect(walk([[30, -30], [45.8, -30]])).toBe(15); // prettier-ignore
    expect(walk([[30, -30], [45, -30], [45, -49], [57.5, -49]])).toBeGreaterThan(54); // prettier-ignore
  });

  it('has stairs from the street to the walkway', () => {
    expect(walk([[61, -21], [51, -21], [51, -32], [50, -33], [45.8, -33]])).toBe(15); // prettier-ignore
  });

  it('lets a car in from Bracket Street, over the pitch and out at the other side', () => {
    const car = parkVehicle('car', 'car', cx + 78 - 64, 64 - cz, Math.PI / 2, GROUND);
    settleVehicle(arena(), car);
    car.driven = true;
    const route = [[48, 0], [20, 0], [-20, 0], [-48, 0], [-66, 0]] as const; // prettier-ignore
    for (const [x, z] of route) {
      const to = { x: cx + x - 64, z: 64 - (cz + z) };
      for (let i = 0; i < 1800 && Math.hypot(to.x - car.x, to.z - car.z) > 3; i++) {
        const want = Math.atan2(car.x - to.x, car.z - to.z);
        const off = Math.atan2(Math.sin(want - car.yaw), Math.cos(want - car.yaw));
        const steer = Math.max(-1, Math.min(1, -off * 3));
        stepVehicle(arena(), car, { ...IDLE, throttle: car.speed < 6 ? 1 : 0, steer }, 1 / 60);
      }
      expect(Math.hypot(to.x - car.x, to.z - car.z), `reaches ${x},${z}`).toBeLessThan(4);
      expect(car.y).toBeCloseTo(GROUND);
    }
  });

  it('floodlights its pitch, and only its pitch', () => {
    const pools = streetLights(SEED).filter(({ pool }) => pool);
    expect(pools.length).toBeGreaterThan(5);
    for (const { pool } of pools)
      expect(brickamiColumn(SEED, Math.floor(pool!.x), Math.floor(pool!.z)).biome).toBe('field');
  });
});
