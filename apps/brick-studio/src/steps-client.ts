import type { Assembly, InstructionOptions, InstructionStep } from '@brick-workshop/engine';

export interface StepsRequest {
  id: number;
  assembly: Assembly;
  options: InstructionOptions;
}

export type StepsResponse =
  | { id: number; steps: InstructionStep[]; error?: undefined }
  | { id: number; error: string; steps?: undefined };

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<
  number,
  { resolve: (steps: InstructionStep[]) => void; reject: (error: Error) => void }
>();

/** Plans a build's steps in a worker; the worker is made on first use and kept for the next. */
export function planSteps(
  assembly: Assembly,
  options: InstructionOptions,
): Promise<InstructionStep[]> {
  if (!worker) {
    worker = new Worker(new URL('./steps-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<StepsResponse>) => {
      const request = waiting.get(data.id);
      if (!request) return;
      waiting.delete(data.id);
      if (data.steps) request.resolve(data.steps);
      else request.reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      for (const request of waiting.values()) request.reject(new Error(event.message));
      waiting.clear();
      worker = null;
    };
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, assembly, options } satisfies StepsRequest);
  });
}
