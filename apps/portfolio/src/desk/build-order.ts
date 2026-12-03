import { planInstructionSteps } from '@brick-workshop/engine';
import { BOARD, DESK_BRICKS } from './scene-units.ts';

/**
 * The desk's pieces in building order, for the intro: the engine's instruction steps, each a
 * handful of nearby pieces that rest on what came before, and each object (the desk, a wall, the
 * PC, the lamp) finished before the next. Each step is a list of indexes into `DESK_BRICKS`.
 */
export function planBuildSteps(): readonly (readonly number[])[] {
  const index = new Map(DESK_BRICKS.map((brick, at) => [brick.id, at]));
  // Big steps: an intro of a few seconds shows a few dozen of them, not hundreds.
  return planInstructionSteps(
    { name: 'Retro Desk', bricks: DESK_BRICKS, buildArea: BOARD },
    { maxPiecesPerStep: 40, maxKindsPerStep: 99, maxStepSpread: 99 },
  ).map((step) => step.brickIds.map((id) => index.get(id)!));
}
