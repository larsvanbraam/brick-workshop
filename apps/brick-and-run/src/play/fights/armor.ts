import { CASTLE } from '../../world/places/castle.ts';
import { TURFS } from '../city/gangs.ts';
import { ARMOR } from './health.ts';
import type { Weapon } from './weapons.ts';

/**
 * Plate armor: worn over the torso, it takes the blows until it breaks. It is found and bought like a weapon,
 * so it is described as one, but it is never in anybody's hand.
 */

export const PLATE: Weapon = {
  id: 'armor',
  name: 'Plate Armor',
  rarity: 'uncommon',
  kind: 'swing',
  parts: [{ part: '2587', color: 71, at: [0, -20, 0], turn: [1, 0, 0, 0, 1, 0, 0, 0, 1] }],
  every: 1,
  reach: 0,
  hurt: 0,
  push: 0,
  harm: 0,
  wall: 0,
  breaks: 0,
};

/** What the figure wears. */
export const BREASTPLATE = { part: '2587', color: 71 } as const;

const PRICE = 200;
/** Worn less than this much, there is nothing to replace. */
const AS_NEW = ARMOR * 0.95;
/** What it costs to have a whole one again, for somebody with this much of one left. */
export const armorPrice = (left: number) =>
  Math.max(50, Math.round((PRICE * (1 - left / ARMOR)) / 5) * 5);
export const needsArmor = (left: number) => left < AS_NEW;

/** Where one lies about: not where it is safe to go and get it. */
export const LYING: readonly { x: number; z: number; layer?: number }[] = [
  // In the castle's courtyard, by the well.
  { x: CASTLE.x0 + 30.5, z: CASTLE.z0 + 12.5, layer: CASTLE.layer },
  // In the middle of a corner, with a gang standing round it.
  ...[1, 4].map((i) => ({ x: TURFS[i]!.x + 0.5, z: TURFS[i]!.z + 0.5 })),
];
