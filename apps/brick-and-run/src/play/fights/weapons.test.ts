import { describe, expect, it, vi } from 'vite-plus/test';
import { TOOL_PARTS } from '@brick-workshop/render/tool-parts';
import { brickamiColumn } from '../../world/map/column.ts';
import { CITY_LAYER, START } from '../../world/map/map.ts';
import { nearestRoad } from '../../world/roads/roads.ts';
import { brickamiStructures } from '../../world/city/structures.ts';
import { Shots } from './shots.ts';
import type { Shot, Struck, Vec } from './shots.ts';
import { COPIES, STASH } from './stash.ts';
import {
  FISTS,
  WEAPONS,
  cycle,
  everything,
  packWeapons,
  pickUp,
  ready,
  unpackWeapons,
  weaponById,
} from './weapons.ts';
import type { Carried } from './weapons.ts';

const SEED = 7;
vi.setConfig({ testTimeout: 30_000 });
const weapon = (id: string) => weaponById(id)!;

describe('weapons', () => {
  it('are drawn from parts the library ships', () => {
    for (const { id, parts } of WEAPONS)
      for (const { part } of parts)
        expect([...TOOL_PARTS, '3062b', '4589', '3005'], `${id}: ${part}`).toContain(part);
    expect(new Set(WEAPONS.map(({ id }) => id)).size).toBe(WEAPONS.length);
  });

  it('starts with fists, and always comes back to them', () => {
    const none: Carried = new Map();
    expect(ready(none)).toEqual([FISTS]);
    expect(cycle(none, 'fists', 1)).toBe('fists');
    const armed = pickUp(pickUp(none, weapon('hammer'))!, weapon('revolver'))!;
    expect(cycle(armed, 'fists', 1)).toBe('hammer');
    expect(cycle(armed, 'fists', -1)).toBe('revolver');
    // Out of shots, it is not among them.
    expect(ready(new Map(armed).set('revolver', 0)).map(({ id }) => id)).toEqual([
      'fists',
      'hammer',
    ]);
  });

  it('stacks shots to a limit, and has no use for a second hammer', () => {
    let carried = pickUp(new Map(), weapon('hammer'))!;
    expect(pickUp(carried, weapon('hammer'))).toBeNull();
    for (let i = 0; i < 9; i++) carried = pickUp(carried, weapon('rocket')) ?? carried;
    expect(carried.get('rocket')).toBe(weapon('rocket').ammo!.most);
    expect(pickUp(carried, weapon('rocket'))).toBeNull();
  });

  it('can hand over the lot, for trying things out', () => {
    expect(ready(everything())).toEqual(WEAPONS);
    expect(pickUp(everything(), weapon('rocket'))).toBeNull();
  });

  it('survives a save game, and shrugs off a broken one', () => {
    const carried = pickUp(pickUp(new Map(), weapon('sword'))!, weapon('stutter'))!;
    expect(unpackWeapons(JSON.parse(JSON.stringify(packWeapons(carried))))).toEqual(carried);
    expect(unpackWeapons(null).size).toBe(0);
    expect(unpackWeapons({ sword: 'x', nonsense: 3, rocket: 9999 })).toEqual(
      new Map([['rocket', weapon('rocket').ammo!.most]]),
    );
  });
});

describe('the stash', () => {
  it('has fewer of a weapon the better it is', () => {
    const count = (id: string) => STASH.filter((each) => each.weapon.id === id).length;
    for (const { id, rarity } of WEAPONS)
      if (id !== 'fists') {
        expect(count(id), id).toBeGreaterThanOrEqual(COPIES[rarity]);
        expect(count(id), id).toBeLessThanOrEqual(COPIES[rarity] + 1);
      }
    expect(COPIES.common).toBeGreaterThan(COPIES.uncommon);
    expect(COPIES.uncommon).toBeGreaterThan(COPIES.rare);
    expect(COPIES.rare).toBeGreaterThan(COPIES.legendary);
  });

  it('lies on open, level ground, off the roads', () => {
    for (const { weapon: lying, x, z, layer = CITY_LAYER, stuck } of STASH) {
      // On a roof, which `castle.test.ts` climbs.
      if (stuck) continue;
      const name = `${lying.id} at ${x},${z}`;
      const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
      expect(column.water, name).toBe(0);
      expect(column.height, name).toBe(layer);
      expect(column.biome, name).not.toBe('road');
      expect(nearestRoad(Math.floor(x), Math.floor(z))?.distance ?? 99, name).toBeGreaterThan(6.5);
      const inside = brickamiStructures(SEED).find(
        ({ bounds }) => x > bounds.x0 && x < bounds.x1 && z > bounds.z0 && z < bounds.z1,
      );
      expect(inside?.id, name).toBeUndefined();
    }
  });

  it('has something close to the start, and the best a long way off', () => {
    const away = ({ x, z }: { x: number; z: number }) => Math.hypot(x - START.x, z - START.z);
    expect(Math.min(...STASH.map(away))).toBeLessThan(80);
    for (const each of STASH)
      if (each.weapon.rarity === 'legendary') expect(away(each)).toBeGreaterThan(700);
  });
});

describe('shots', () => {
  const hand: Vec = { x: 0, y: 5, z: 0 };
  const fly = (id: string, toward: Vec, strikes: (at: Vec) => Struck | null, seconds = 5) => {
    const shots = new Shots(() => 0.5);
    const landed: { struck: Struck; at: Vec }[] = [];
    shots.fire(weapon(id), hand, toward);
    let most = 0;
    for (let t = 0; t < seconds; t += 1 / 30) {
      shots.step(1 / 30, hand, strikes, (shot: Shot, struck) =>
        landed.push({ struck, at: { ...shot.at } }),
      );
      most = Math.max(most, ...shots.flying.map(({ at }) => Math.hypot(at.x, at.z)));
    }
    return { landed, most, left: shots.flying.length };
  };
  const wallAt = (x: number) => (at: Vec) => (at.x > x && at.x < x + 1 ? SOLID : null);
  const SOLID: Struck = { kind: 'solid' };

  it('never skips through a thin wall, however fast', () => {
    const { landed, left } = fly('stutter', { x: 50, y: 5, z: 0 }, wallAt(30));
    expect(landed).toHaveLength(1);
    expect(landed[0]!.at.x).toBeCloseTo(30, 0);
    expect(left).toBe(0);
  });

  it('is spent at the end of its reach, and a rocket goes off there', () => {
    expect(fly('revolver', { x: 50, y: 5, z: 0 }, () => null).landed).toHaveLength(0);
    expect(fly('rocket', { x: 50, y: 5, z: 0 }, () => null).landed).toHaveLength(1);
  });

  it('throws dynamite in an arc that comes down', () => {
    const { landed } = fly('dynamite', { x: 50, y: 5, z: 0 }, (at) => (at.y < 0 ? SOLID : null));
    expect(landed).toHaveLength(1);
    expect(landed[0]!.at.x).toBeGreaterThan(12);
    expect(landed[0]!.at.x).toBeLessThan(50);
  });

  it('gets its boomerang back, wall or no wall', () => {
    const free = fly('boomerang', { x: 50, y: 5, z: 0 }, () => null);
    expect(free.most).toBeGreaterThan(20);
    expect(free.left).toBe(0);
    const walled = fly('boomerang', { x: 50, y: 5, z: 0 }, wallAt(10));
    expect(walled.landed).toHaveLength(1);
    expect(walled.most).toBeLessThan(13);
    expect(walled.left).toBe(0);
  });
});
