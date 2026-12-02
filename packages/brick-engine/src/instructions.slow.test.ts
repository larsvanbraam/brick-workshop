import { describe, expect, it } from 'vite-plus/test';
import {
  EXAMPLES,
  MAX_PHYSICS_PIECES,
  assessInstructionSteps,
  createExampleAssembly,
  planInstructionSteps,
} from './index.ts';

// Checking a build after every step costs a physics check per step, about a minute for the
// larger examples, so the sweep stops at a thousand pieces.
describe('every instruction step stands', () => {
  it.each(EXAMPLES.filter(({ expectedPieceCount }) => expectedPieceCount <= MAX_PHYSICS_PIECES))(
    'leaves the $name standing after each step',
    ({ id }) => {
      const assembly = createExampleAssembly(id);
      const unstable = assessInstructionSteps(assembly, planInstructionSteps(assembly), {
        estimateMissingMasses: true,
      }).filter(({ status }) => status !== 'stands');
      expect(unstable).toEqual([]);
    },
    120_000,
  );
});
