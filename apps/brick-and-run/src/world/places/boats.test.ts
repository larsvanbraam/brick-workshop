import { describe, expect, it } from 'vite-plus/test';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import { getWorldBounds } from '@brick-workshop/engine';
import { CHUNK } from '@brick-workshop/game/chunks.ts';
import { generateChunk } from '@brick-workshop/game/world/generate.ts';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { archMiddles, archUnder } from '../roads/arches.ts';
import { BOATS, JETTIES, REGATTA, seaCurrent } from './boats.ts';
import { brickamiColumn } from '../map/column.ts';
import { CITY_LAYER, ROADS, START, VEHICLE_SPAWNS } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';
import { BRICKAMI_SOURCE } from '../source.ts';
import { brickamiStructuresIn } from '../city/structures.ts';

const SEED = 7;
/** Water a boat can float on, under an arch too, with nothing standing in it. */
function open(x: number, z: number) {
  const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
  if (!column.arch && column.water <= column.height) return false;
  if (column.arch && column.arch.to < 6) return false;
  const surface = (column.arch ? column.arch.from : column.water) * 3;
  return !brickamiStructuresIn(
    SEED,
    Math.floor(x),
    Math.floor(z),
    Math.ceil(x + 0.01),
    Math.ceil(z + 0.01),
  ).some(
    // What stands well over the water is no trouble.
    ({ bounds }) => bounds.bottom < surface + 12 && bounds.top > surface,
  );
}

describe('the bridges', () => {
  it('stand on arches a boat fits through, with the road whole over them', () => {
    for (const road of ROADS.filter(({ bridge }) => bridge)) {
      const middles = archMiddles(road);
      expect(middles.length, road.name).toBeGreaterThan(0);
      for (const along of middles) expect(archUnder({ road, along })).toEqual({ from: 3, to: 7 });
    }
    let arches = 0;
    for (let x = 700; x < 1360; x += 2)
      for (let z = 340; z < 1880; z += 2) {
        const { arch, height, biome } = brickamiColumn(SEED, x, z);
        if (!arch) continue;
        arches++;
        expect(arch.to, `${x},${z}`).toBeLessThan(height);
        expect(['road', 'pavement']).toContain(biome);
        expect(nearestRoad(x, z)?.road.bridge).toBe(true);
      }
    expect(arches).toBeGreaterThan(1000);
  });
});

describe('an arch in the world', () => {
  it('is built with water under it, air over that and the road on top', () => {
    const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
    const [x, z] = [1223, 1374];
    expect(terrain.waterAt(x, z)).toBe(3);
    const { bricks } = generateChunk(
      SEED,
      Math.floor(x / CHUNK),
      Math.floor(z / CHUNK),
      terrain,
      Infinity,
    );
    const over = bricks
      .map((brick) => getWorldBounds(brick))
      .filter((b) => b.minX <= x && b.maxX >= x + 1 && b.minZ <= z && b.maxZ >= z + 1);
    // Plates: the sea's surface at nine, the arch at twenty-one.
    expect(over.some(({ maxY }) => maxY === 9)).toBe(true);
    expect(over.some(({ minY }) => minY === 21)).toBe(true);
    expect(over.some(({ minY, maxY }) => minY < 21 && maxY > 9)).toBe(false);
  }, 20_000);
});

describe('the boats', () => {
  it('are moored on open water, clear of each other', () => {
    expect(BOATS.length).toBeGreaterThanOrEqual(6);
    for (const boat of BOATS) {
      expect(VEHICLE_SPAWNS).toContain(boat);
      const { length, width } = VEHICLES[boat.kind];
      for (let a = -length / 2; a <= length / 2; a++)
        for (let b = -width / 2; b <= width / 2; b += 0.5)
          expect(open(boat.x + a, boat.z + b), `${boat.id} ${a},${b}`).toBe(true);
      for (const other of BOATS)
        if (other !== boat)
          expect(Math.hypot(other.x - boat.x, other.z - boat.z)).toBeGreaterThan(8);
    }
    // Two of them a short walk from where a new game starts.
    expect(BOATS.filter(({ x, z }) => Math.hypot(x - START.x, z - START.z) < 80)).toHaveLength(2);
  });

  it('lie off jetties that reach the shore and stand in water', () => {
    for (const { x, z, length } of JETTIES) {
      const ends = [x - 1, x, x + length - 1, x + length].map((at) => {
        const { height, water } = brickamiColumn(SEED, at, z + 3);
        return water > height ? 0 : height;
      });
      // One end is dry land no higher than the planks can be stepped up to from, the other is not.
      expect(Math.max(...ends)).toBeGreaterThanOrEqual(CITY_LAYER - 1);
      expect(Math.min(...ends)).toBe(0);
      expect(ends[0]! > 0 && ends[3]! > 0).toBe(false);
    }
  });

  it('are pushed back by the open sea, and nowhere nearer', () => {
    expect(seaCurrent(1300, 1165)).toBeNull();
    for (const { x, z } of [...BOATS, ...REGATTA]) expect(seaCurrent(x, z)).toBeNull();
    expect(seaCurrent(-60, 1200)![0]).toBeGreaterThan(30);
    expect(seaCurrent(1000, 2700)![1]).toBe(-60);
  });
});

describe('the regatta', () => {
  it('has eight studs to spare on either side of every straight', () => {
    expect(REGATTA.length).toBeGreaterThanOrEqual(7);
    expect(REGATTA.length).toBeLessThanOrEqual(10);
    REGATTA.forEach((from, i) => {
      const to = REGATTA[(i + 1) % REGATTA.length]!;
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const [dx, dz] = [(to.x - from.x) / length, (to.z - from.z) / length];
      for (let along = 0; along <= length; along += 0.5)
        for (let side = -8; side <= 8; side++) {
          const [x, z] = [from.x + dx * along - dz * side, from.z + dz * along + dx * side];
          if (!open(x, z))
            expect.fail(`straight ${i} is not clear at ${x.toFixed()},${z.toFixed()}`);
        }
    });
    const boat = BOATS.find(({ kind }) => kind === 'speedboat')!;
    expect(Math.hypot(boat.x - REGATTA[0]!.x, boat.z - REGATTA[0]!.z)).toBeLessThan(70);
  });
});
