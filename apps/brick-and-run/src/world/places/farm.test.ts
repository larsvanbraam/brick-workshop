import { describe, expect, it } from 'vite-plus/test';
import { farmAnimals } from '@brick-workshop/game/animals.ts';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { brickamiColumn } from '../map/column.ts';
import { FARM, MILL, PASTURES } from './farm.ts';
import { CITY_LAYER, LANDMARKS, districtOf } from '../map/map.ts';
import { nearestRoad } from '../roads/roads.ts';
import { BRICKAMI_SOURCE } from '../source.ts';
import { brickamiStructures } from '../city/structures.ts';

const SEED = 7;
const at = (x: number, z: number) => brickamiColumn(SEED, x, z);
const standing = brickamiStructures(SEED).filter(({ id }) => /^(farm\d|mill)/.test(id));

describe('the Stud Farm', () => {
  it('keeps five cows and six sheep, each in its own pasture', () => {
    const terrain = new Terrain(SEED, BRICKAMI_SOURCE);
    const [cows, sheep] = PASTURES.map((pasture) => farmAnimals(terrain, pasture));
    expect(cows!.map(({ species }) => species.name)).toEqual(Array(5).fill('cow'));
    expect(sheep!.map(({ species }) => species.name)).toEqual(Array(6).fill('lamb'));
    const ids = [...cows!, ...sheep!].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('grows every crop, and leaves the swamp south of it wet', () => {
    const paints = new Set<number | undefined>();
    for (let z = 645; z < 1115; z += 3)
      for (let x = 1662; x < 1900; x += 3) {
        const { biome, paint, height } = at(x, z);
        if (districtOf(x, z) !== 'farm') continue;
        expect(biome).not.toBe('marsh');
        if (biome === 'field' && height > CITY_LAYER) paints.add(paint);
      }
    // Wheat, in its two shades, and the tracks through it.
    expect([...paints].sort()).toEqual([19, 191, 84]);
    let wet = 0;
    for (let z = 1130; z < 1600; z += 5)
      for (let x = 1780; x < 1940; x += 5)
        if (districtOf(x, z) === 'swamp' && at(x, z).biome === 'river') wet++;
    expect(wet).toBeGreaterThan(100);
  });

  it('stands on level ground, clear of the roads', () => {
    expect(standing.length).toBeGreaterThan(30);
    for (const { id, bounds } of standing) {
      const [x1, z1] = [bounds.x1 - 1, bounds.z1 - 1];
      // Rows of crops are laid by the stud, over squares that may reach further than they do.
      if (bounds.top - bounds.bottom === 1) continue;
      for (const [x, z] of [
        [bounds.x0, bounds.z0],
        [x1, bounds.z0],
        [bounds.x0, z1],
        [x1, z1],
      ] as const) {
        // prettier-ignore
        expect(at(x, z).height * 3, id).toBe(bounds.bottom);
        expect(nearestRoad(x, z)?.distance ?? 99, id).toBeGreaterThan(9.5);
      }
    }
  });

  it('has a mill on its hill, a yard a tractor can turn in and a place on the map', () => {
    expect(at(MILL.x, MILL.z).height).toBe(CITY_LAYER + MILL.rise);
    expect(at(FARM.pond.x, FARM.pond.z).water).toBe(CITY_LAYER);
    const names = LANDMARKS.map(({ name }) => name);
    expect(names).toContain('The Stud Farm');
    expect(names).toContain('Run of the Mill');
  });
});
