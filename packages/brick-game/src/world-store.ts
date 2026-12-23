/**
 * Something the world has for each of its chunks, kept outside React state: one arrives or goes nearly
 * every frame while the walker moves, and only what draws them listens, so the rest of the scene is
 * not redrawn each time.
 */
export class WorldStore<T> {
  private chunks: ReadonlyMap<string, T> = new Map();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get all() {
    return this.chunks;
  }

  set(chunks: ReadonlyMap<string, T>) {
    this.chunks = chunks;
    for (const listener of this.listeners) listener();
  }
}
