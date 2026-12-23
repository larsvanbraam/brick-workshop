import { random } from '@brick-workshop/game/world/noise.ts';
import { spot } from '../../world/map/coast.ts';
import { CITY_LAYER, HUB, ROADS, STADIUM } from '../../world/map/map.ts';
import { SWORD } from '../../world/places/castle.ts';
import { SUMMIT, SUMMIT_LAYER } from '../../world/places/wild.ts';
import { SIGNALS } from '../../world/roads/signals.ts';
import { LYING, PLATE } from './armor.ts';
import { FISTS, WEAPONS } from './weapons.ts';
import type { Rarity, Weapon } from './weapons.ts';

/**
 * Where weapons lie about the city. The everyday ones are on pavements all over; the better one is,
 * the fewer there are, and the best three are each in one place, a long way from anywhere.
 */

export interface Stashed {
  weapon: Weapon;
  x: number;
  z: number;
  /** Brick layers of the ground it lies on, if that is not the city's. */
  layer?: number;
  /** Stands point down in a stone, instead of turning over its ring. */
  stuck?: boolean;
}

/** How many of each lie about, by rarity. The rare ones and up have places of their own. */
export const COPIES: Readonly<Record<Rarity, number>> = {
  common: 7,
  uncommon: 3,
  rare: 2,
  legendary: 1,
};

/** Out of the way places, for what is worth going out of the way for. */
const HIDDEN: Readonly<Record<string, readonly Omit<Stashed, 'weapon'>[]>> = {
  dynamite: [spot(100, 1745), spot(690, 1830)],
  stutter: [{ x: STADIUM.x, z: STADIUM.z }, spot(238, 82)],
  greatsword: [spot(912, 168), spot(815, 1258)],
  // On the roof of the castle's keep, up six storeys of stairs.
  excalibrick: [{ ...SWORD, stuck: true }],
  rocket: [spot(1120, 1762)],
  separator: [{ x: SUMMIT.x - 8, z: SUMMIT.z + 6, layer: SUMMIT_LAYER }],
};

const kerbs = (() => {
  const spots: { x: number; z: number }[] = [];
  for (const road of ROADS) {
    if (!road.street) continue;
    for (let leg = 0; leg + 1 < road.points.length; leg++) {
      const [ax, az, from] = road.points[leg]!;
      const [bx, bz, to] = road.points[leg + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 40 || from !== CITY_LAYER || to !== CITY_LAYER) continue;
      const [dx, dz] = [(bx - ax) / length, (bz - az) / length];
      for (const side of [1, -1])
        spots.push({
          x: Math.round(ax + dx * length * 0.42 - dz * side * 8) + 0.5,
          z: Math.round(az + dz * length * 0.42 + dx * side * 8) + 0.5,
        });
    }
  }
  return spots.filter(({ x, z }) =>
    SIGNALS.every((signal) => Math.hypot(signal.x - x, signal.z - z) > 17),
  );
})();

export const STASH: readonly Stashed[] = (() => {
  const next = random(20261222);
  const found: Stashed[] = [
    // One to find straight away, up the street from the start.
    { weapon: WEAPONS.find(({ id }) => id === 'pan')!, x: HUB.x + 172.5, z: HUB.z - 8.5 },
  ];
  const free = kerbs
    .map((kerb) => ({ kerb, order: next() }))
    .sort((a, b) => a.order - b.order)
    .map(({ kerb }) => kerb);
  for (const weapon of WEAPONS) {
    if (weapon === FISTS) continue;
    const places = HIDDEN[weapon.id];
    if (places) {
      found.push(
        ...places.map(({ x, z, ...rest }) => ({
          weapon,
          ...(rest.stuck ? { x, z } : { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5 }),
          ...rest,
        })),
      );
      continue;
    }
    // Its own kind well apart, so every part of the city has something, and nothing on a heap.
    for (let i = 0; i < COPIES[weapon.rarity]; i++) {
      const at = free.findIndex((kerb) =>
        found.every((other) => {
          const away = Math.hypot(other.x - kerb.x, other.z - kerb.z);
          return away > (other.weapon === weapon ? 420 : 45);
        }),
      );
      if (at < 0) break;
      found.push({ weapon, ...free.splice(at, 1)[0]! });
    }
  }
  for (const place of LYING) found.push({ weapon: PLATE, ...place });
  return found;
})();
