import { useEffect, useState } from 'react';
import type { ServerStatus } from './generation-support';

async function readServerStatus(signal?: AbortSignal): Promise<ServerStatus | null> {
  try {
    const response = await fetch('/api/workshop/status', { signal });
    if (!response.ok) return null;
    const value = await response.json();
    return typeof value.configured === 'boolean' &&
      typeof value.busy === 'boolean' &&
      typeof value.model === 'string'
      ? value
      : null;
  } catch {
    return null;
  }
}

/**
 * The workshop server's status: read once on mount, and again whenever `refreshStatus` is called.
 * It is null while unknown or when the server cannot be reached.
 */
export function useServerStatus() {
  const [status, setStatus] = useState<ServerStatus | null>(null);
  async function refreshStatus() {
    setStatus(await readServerStatus());
  }
  useEffect(() => {
    const controller = new AbortController();
    void readServerStatus(controller.signal).then((value) => {
      if (!controller.signal.aborted) setStatus(value);
    });
    return () => controller.abort();
  }, []);
  return { status, refreshStatus };
}
