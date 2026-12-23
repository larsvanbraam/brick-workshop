import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { MINIFIG, WalkWorld } from '@brick-workshop/walk/walk';
import { IDLE, parkVehicle, stepVehicle } from '@brick-workshop/vehicles/vehicle';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { STASH } from '../../play/fights/stash.ts';
import { weaponById } from '../../play/fights/weapons.ts';
import { CASTLE, CASTLE_MIDDLE, KEEP, SWORD, TRACK } from './castle.ts';
import { brickamiColumn } from '../map/column.ts';
import { nearestRoad } from '../roads/roads.ts';
import { BRICKAMI_SOURCE } from '../source.ts';
import { brickamiStructuresIn } from '../city/structures.ts';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
const SEED = 7;
const FRAME = 128;
const LAYER = 1.2;
const { x0, z0, size, layer } = CASTLE;
const AREA = { x0: x0 - 14, z0: TRACK.z0 - 14, x1: x0 + size + 14, z1: z0 + size + 14 };

describe('Castle Clutchalot', () => {
  const walk = new WalkWorld([], FRAME, Infinity);
  /** Every spot, by half studs, a minifigure can get to on foot from the forest road, and how high. */
  const reached = new Map<string, number[]>();
  beforeAll(() => {
    const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
    const ground = [];
    for (let z = AREA.z0; z < AREA.z1; z++)
      for (let x = AREA.x0; x < AREA.x1; x++) {
        const [minX, maxZ] = [x - FRAME / 2, FRAME / 2 - z];
        const maxY = terrain.column(x, z).height * LAYER;
        ground.push({ minX, maxX: minX + 1, minY: 0, maxY, minZ: maxZ - 1, maxZ });
      }
    walk.setBoxes('ground', ground);
    walk.setGroup(
      'castle',
      brickamiStructuresIn(SEED, AREA.x0, AREA.z0, AREA.x1, AREA.z1)
        .filter(({ id }) => id.startsWith('castle'))
        .flatMap((each) => each.pieces()),
    );
    const open: [number, number, number][] = [[CASTLE_MIDDLE.x, TRACK.z0 - 4, 5]];
    while (open.length) {
      const [x, z, y] = open.pop()!;
      const seen = reached.get(`${x},${z}`) ?? [];
      if (seen.some((each) => Math.abs(each - y) < 0.3)) continue;
      reached.set(`${x},${z}`, [...seen, y]);
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ] as const) {
        const [nx, nz] = [x + dx, z + dz];
        if (nx < AREA.x0 || nx > AREA.x1 || nz < AREA.z0 || nz > AREA.z1) continue;
        const [sx, sz] = [nx - FRAME / 2, FRAME / 2 - nz];
        const top = walk.standingHeight(sx, sz, y);
        // Up a brick at most; and down no further than that either, so nobody has to jump.
        if (Math.abs(top - y) > MINIFIG.step || walk.blocking(sx, top, sz).length) continue;
        open.push([nx, nz, top]);
      }
    }
  });
  const standsAt = (x: number, z: number) => (reached.get(`${x},${z}`) ?? []).map((y) => y / 0.4);

  it('is by the forest road, clear of it, with water all the way round', () => {
    expect(nearestRoad(CASTLE_MIDDLE.x, TRACK.z0 - 3)?.distance).toBeLessThan(6.5);
    for (let i = 14; i < size - 14; i++)
      for (const [x, z] of [
        ...(Math.abs(i - size / 2) > 13 ? [[x0 + i, z0 - 5] as const] : []),
        [x0 + i, z0 + size + 4],
        [x0 - 5, z0 + i],
        [x0 + size + 4, z0 + i],
      ] as const)
        expect(brickamiColumn(SEED, x, z).water, `${x},${z}`).toBe(7);
  });

  it('can be walked: over the drawbridge, up on the walls and all the way round them', () => {
    expect(standsAt(CASTLE_MIDDLE.x, CASTLE_MIDDLE.z)).toContainEqual(expect.closeTo(layer * 3, 0));
    for (const [x, z] of [
      [CASTLE_MIDDLE.x, z0 + size - 2],
      [x0 + size - 2, CASTLE_MIDDLE.z],
      [x0 + 2, CASTLE_MIDDLE.z],
      [x0 + 13, z0 + 2],
      [x0 + size - 13, z0 + 2],
      // Inside a tower.
      [x0 + 3, z0 + 3],
    ] as const)
      expect(standsAt(x, z), `${x - x0},${z - z0}`).toContainEqual(
        expect.closeTo(layer * 3 + 22, 0),
      );
  });

  it('has a keep to climb, and on its roof the sword', () => {
    const roof = SWORD.layer * 3;
    for (let storey = 1; storey <= KEEP.storeys; storey++)
      expect(standsAt(SWORD.x, SWORD.z - 4), `storey ${storey}`).toContainEqual(
        expect.closeTo(layer * 3 + storey * KEEP.storey, 0),
      );
    const near = [...reached].filter(([at, heights]) => {
      const [x, z] = at.split(',').map(Number) as [number, number];
      return Math.hypot(x - SWORD.x, z - SWORD.z) < 2.6 && heights.some((y) => y / 0.4 > roof - 1);
    });
    expect(near.length).toBeGreaterThan(8);
    const sword = STASH.filter(({ stuck }) => stuck);
    expect(sword).toEqual([{ weapon: weaponById('excalibrick'), ...SWORD, stuck: true }]);
    const [old, best] = ['greatsword', 'excalibrick'].map((id) => weaponById(id)!) as [
      NonNullable<ReturnType<typeof weaponById>>,
      NonNullable<ReturnType<typeof weaponById>>,
    ];
    expect(best.reach).toBeGreaterThan(old.reach);
    expect(best.every).toBeLessThan(old.every);
    expect(best.hurt).toBeGreaterThan(old.hurt);
  });

  it('lets a car in, over the bridge and under the portcullis', () => {
    const at = { x: CASTLE_MIDDLE.x - FRAME / 2, z: FRAME / 2 - TRACK.z0 };
    const car = parkVehicle(
      'a',
      'car',
      at.x,
      at.z,
      0,
      brickamiColumn(SEED, CASTLE_MIDDLE.x, TRACK.z0).height * LAYER,
    );
    car.driven = car.settled = true;
    for (let i = 0; i < 600 && FRAME / 2 - car.z < z0 + 22; i++)
      stepVehicle(walk, car, { ...IDLE, throttle: car.speed < 9 ? 1 : 0 }, 1 / 60);
    expect(FRAME / 2 - car.z).toBeGreaterThan(z0 + 21);
    expect(car.y).toBeCloseTo(layer * LAYER, 0);
  });
});
