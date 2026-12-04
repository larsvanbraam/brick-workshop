import { planDeskSteps } from './desk-data.ts';

/**
 * The desk's pieces in building order, for the intro: a few dozen steps, each a list of indexes
 * into `DESK_BRICKS`. Planned by the engine; see `planDeskSteps`.
 */
export function planBuildSteps(): readonly (readonly number[])[] {
  return planDeskSteps();
}
