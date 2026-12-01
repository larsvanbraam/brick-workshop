/**
 * Builds example models off the main thread, so a big one (the museum is 15,000 pieces) never
 * freezes the editor or the loader in front of it.
 */
import { createExampleAssembly } from '@brick-workshop/engine';
import type { ExampleRequest, ExampleResponse } from './examples-client';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ExampleRequest>) => void) | null;
  postMessage(message: ExampleResponse): void;
};

scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ id: data.id, assembly: createExampleAssembly(data.exampleId) });
  } catch (error) {
    scope.postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : 'The example could not be built.',
    });
  }
};
