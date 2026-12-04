import { createExampleAssembly, planInstructionSteps } from '@brick-workshop/engine';
import { RETRO_DESK_ANCHORS, RETRO_DESK_BOARD } from '@brick-workshop/engine/examples/retro-desk';

/**
 * The desk, as the engine's `retro-desk` example builds it, and the order the intro builds it in.
 * This runs as written in the dev server and the tests; the production build runs it once and
 * ships only what it returns (`deskBakePlugin` in vite.config.ts), so visitors neither download
 * the example registry nor wait while the desk is built and checked.
 */

export const BOARD = RETRO_DESK_BOARD;
export const ANCHORS = RETRO_DESK_ANCHORS;

/** The desk, built and checked by the engine's example registry. */
export const DESK_ASSEMBLY = createExampleAssembly('retro-desk');

/**
 * The desk's pieces in building order, for the intro: the engine's instruction steps, each a
 * handful of nearby pieces that rest on what came before, and each object (the desk, a wall, the
 * PC, the lamp) finished before the next. Each step is a list of indexes into the desk's bricks.
 */
export function planDeskSteps(): readonly (readonly number[])[] {
  const bricks = DESK_ASSEMBLY.bricks;
  const index = new Map(bricks.map((brick, at) => [brick.id, at]));
  // Big steps: an intro of a few seconds shows a few dozen of them, not hundreds.
  return planInstructionSteps(
    { name: 'Retro Desk', bricks, buildArea: BOARD },
    { maxPiecesPerStep: 40, maxKindsPerStep: 99, maxStepSpread: 99 },
  ).map((step) => step.brickIds.map((id) => index.get(id)!));
}
