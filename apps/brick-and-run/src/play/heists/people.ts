import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import type { PeopleContext } from '@brick-workshop/game/extension.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import type { WandererSpec } from '@brick-workshop/npc/wanderers';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { BANK_YARDS, CITY_LAYER } from '../../world/map/map.ts';
import { BANK_SPOTS, bankCorner } from '../../world/places/safes.ts';

/** Who works at the bank: one behind the counter, and one who is paid by the hour to stand there. */

const GUARD: MinifigOutfit = {
  head: '3626bp04', skin: 14, torso: 288, arms: 288, hips: 0, legs: 0, headgear: { part: '3624', color: 0 },
}; // prettier-ignore
const TELLER: MinifigOutfit = {
  head: '3626bp08', skin: 14, torso: 15, arms: 15, hips: 72, legs: 72, headgear: { part: '3625', color: 70 },
}; // prettier-ignore

export const BANKER = 'bank';
/** `angry` are the banks where somebody has touched the vault. */
export function bankSpecs(
  angry: ReadonlySet<number>,
  { buildArea, keys }: PeopleContext,
): WandererSpec[] {
  return BANK_YARDS.flatMap((yard, bank): WandererSpec[] => {
    const corner = bankCorner(yard);
    if (
      !keys.has(chunkKey(Math.floor((corner.x + 14) / CHUNK), Math.floor((corner.z + 14) / CHUNK)))
    )
      return [];
    const stand = (
      id: string,
      at: { x: number; z: number },
      outfit: MinifigOutfit,
      leash: number,
      hostile: boolean,
    ): WandererSpec => ({
      id: `${BANKER}${bank}:${id}`,
      ...toScene({ x: corner.x + at.x, z: corner.z + at.z }, buildArea),
      y: CITY_LAYER * LAYER - LAYER / 2,
      look: { kind: 'minifig', outfit },
      seed: 610 + bank * 7 + leash,
      hostile,
      steady: id === 'guard',
      talks: false,
      temper: 'calm',
      pace: 0.3,
      // They know their way about: it is one room.
      rules: { leash, canWalk: () => true },
    });
    return [
      stand('guard', BANK_SPOTS.guard, GUARD, 3, angry.has(bank)),
      stand('teller', BANK_SPOTS.teller, TELLER, 1, false),
    ];
  });
}
