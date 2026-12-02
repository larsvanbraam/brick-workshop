/**
 * Plans building steps off the main thread: the planner checks the whole build first, which
 * takes a moment on the big examples.
 */
import { planInstructionSteps } from '@brick-workshop/engine';
import type { StepsRequest, StepsResponse } from './steps-client';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<StepsRequest>) => void) | null;
  postMessage(message: StepsResponse): void;
};

scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ id: data.id, steps: planInstructionSteps(data.assembly, data.options) });
  } catch (error) {
    scope.postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : 'The steps could not be planned.',
    });
  }
};
