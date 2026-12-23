import { describe, expect, it, vi } from 'vite-plus/test';
import { BANK_YARDS } from '../../world/map/map.ts';
import { brickamiColumn } from '../../world/map/column.ts';
import { brickamiStructuresIn } from '../../world/city/structures.ts';
import { HIDDEN_SAFES, SAFES, VAULTS, beforeDoor } from '../../world/places/safes.ts';
import { nearestRoad } from '../../world/roads/roads.ts';
import { Dial, PIN_COUNT } from './dial.ts';

vi.setConfig({ testTimeout: 30_000 });
const SEED = 7;

/** Somebody who presses as soon as the dial is within some share of the place. */
function crack(dial: Dial, share: number, late = 0) {
  let seconds = 0;
  let wait = Infinity;
  while (!dial.open && seconds < 60) {
    dial.step(1 / 60);
    seconds += 1 / 60;
    if (wait === Infinity && dial.off < (dial.wide / 2) * share) wait = late;
    if ((wait -= 1 / 60) <= 0) {
      dial.press();
      wait = Infinity;
    }
  }
  return seconds;
}

describe('the dial', () => {
  it('opens for whoever listens, in a reasonable time', () => {
    for (const dice of [0, 0.3, 0.7, 0.99]) {
      const dial = new Dial(() => dice);
      const seconds = crack(dial, 0.9);
      expect(dial.open).toBe(true);
      expect(dial.slips).toBe(0);
      expect(seconds).toBeGreaterThan(2);
      expect(seconds).toBeLessThan(9);
    }
  });

  it('leaves time to react to what one hears', () => {
    const dial = new Dial(() => 0.5);
    crack(dial, 1, 0.12);
    expect(dial.open).toBe(true);
    expect(dial.slips).toBe(0);
  });

  it('lets a pin go again for a slip, and never one that is not there', () => {
    const dial = new Dial(() => 0.5);
    expect(dial.press()).toBe('slipped');
    expect(dial.set).toBe(0);
    dial.at = dial.gives;
    expect(dial.press()).toBe('gave');
    expect(dial.set).toBe(1);
    expect(dial.press()).toBe('slipped');
    expect([dial.set, dial.slips]).toEqual([0, 2]);
    for (let i = 0; i < PIN_COUNT; i++) {
      dial.at = dial.gives;
      dial.press();
    }
    expect(dial.open).toBe(true);
  });
});

describe('the safes', () => {
  it('stand on level ground, off the road, with room to get at the door', () => {
    expect(new Set(SAFES.map(({ id }) => id)).size).toBe(SAFES.length);
    for (const safe of HIDDEN_SAFES) {
      const door = beforeDoor(safe);
      for (const { x, z } of [safe, door]) {
        const { height, water } = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
        expect([height, water], safe.line).toEqual([safe.layer, 0]);
      }
      expect(nearestRoad(safe.x, safe.z)?.distance ?? 99, safe.line).toBeGreaterThan(9);
      for (const { x, z } of [safe, door])
        for (const { id, bounds: b } of brickamiStructuresIn(SEED, x - 2, z - 2, x + 2, z + 2))
          expect(
            x > b.x0 - 1.2 && x < b.x1 + 1.2 && z > b.z0 - 1.2 && z < b.z1 + 1.2,
            `${safe.line} ${id}`,
          ).toBe(false);
    }
  });

  it('has a vault in each bank, worth more than all that is hidden near it', () => {
    expect(VAULTS).toHaveLength(BANK_YARDS.length);
    for (const { holds } of VAULTS)
      expect(holds).toBeGreaterThan(Math.max(...HIDDEN_SAFES.map((safe) => safe.holds)) * 3);
  });
});
