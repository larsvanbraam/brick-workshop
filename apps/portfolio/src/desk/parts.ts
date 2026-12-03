import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { MINIFIG_BODY } from '@brick-workshop/render/minifig-parts';
import { bookletParts } from './booklet-models.ts';
import { occasionParts } from './occasions.ts';
import { SANDBOX_PIECES } from './sandbox.ts';
import { DESK_BRICKS } from './scene-units.ts';

// TODO: dress the figure like its owner.
export const OUTFIT: MinifigOutfit = {
  head: '3626cp01',
  skin: 14,
  torso: 72,
  arms: 72,
  hips: 1,
  legs: 1,
  headgear: { part: '62810', color: 308 },
};

/**
 * Every LDraw part the desk draws: its own, the figure's and the pieces a visitor can build with.
 * The build bakes exactly these (vite.config.ts), so the page loads them ready-made.
 */
export const PARTS: readonly string[] = [
  ...new Set([
    ...DESK_BRICKS.map((brick) => brick.partId),
    ...MINIFIG_BODY,
    ...SANDBOX_PIECES.map((piece) => piece.partId),
    ...(OUTFIT.headgear ? [OUTFIT.headgear.part] : []),
  ]),
];

/**
 * The parts only the booklets' models and the occasions' builds use, baked as a second bundle
 * that loads when a booklet opens or the desk dresses up: the first visit doesn't wait for them.
 */
export const BOOKLET_PARTS: readonly string[] = [
  ...new Set([...bookletParts(), ...occasionParts()].filter((partId) => !PARTS.includes(partId))),
];
