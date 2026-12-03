import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { MINIFIG_BODY } from '@brick-workshop/render/minifig-parts';
import { occasionParts } from './occasions.ts';
import { SANDBOX_PIECES } from './sandbox.ts';
import { DESK_BRICKS } from './scene-units.ts';

/**
 * The figure dressed like its owner: glasses and a short brown beard, thick messy dark brown hair,
 * a black T-shirt and jeans.
 */
export const OUTFIT: MinifigOutfit = {
  head: '3626bp8d',
  skin: 78,
  torso: 0,
  arms: 0,
  hips: 1,
  legs: 1,
  headgear: { part: '36762', color: 308 },
};

/**
 * Every LDraw part the desk draws: its own, the figure's and the pieces a visitor can build with.
 * The build bakes exactly these (vite.config.ts), so the page loads them ready-made.
 */
export const PARTS: readonly string[] = [
  ...new Set([
    ...DESK_BRICKS.map((brick) => brick.partId),
    ...MINIFIG_BODY,
    OUTFIT.head,
    ...SANDBOX_PIECES.map((piece) => piece.partId),
    ...(OUTFIT.headgear ? [OUTFIT.headgear.part] : []),
  ]),
];

/**
 * The parts only the occasions' builds use (the Christmas tree, the eggs' domes), baked as a
 * second bundle that loads only on their days: other visits don't wait for them.
 */
export const OCCASION_PARTS: readonly string[] = [
  ...new Set(occasionParts().filter((partId) => !PARTS.includes(partId))),
];
