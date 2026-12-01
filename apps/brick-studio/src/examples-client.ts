import type { Assembly } from '@brick-workshop/engine';

export interface ExampleRequest {
  id: number;
  exampleId: string;
}

export type ExampleResponse =
  | { id: number; assembly: Assembly; error?: undefined }
  | { id: number; error: string; assembly?: undefined };

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<
  number,
  { resolve: (assembly: Assembly) => void; reject: (error: Error) => void }
>();

/** Builds an example in a worker; the worker is made on first use and kept for the next. */
export function buildExample(exampleId: string): Promise<Assembly> {
  if (!worker) {
    worker = new Worker(new URL('./example-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ExampleResponse>) => {
      const request = waiting.get(data.id);
      if (!request) return;
      waiting.delete(data.id);
      if (data.assembly) request.resolve(data.assembly);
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
    worker!.postMessage({ id, exampleId } satisfies ExampleRequest);
  });
}
