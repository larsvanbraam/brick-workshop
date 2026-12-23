import type { Struck } from './shots.ts';

/**
 * What the player is told about their aim, a step ahead of React: where the shot may go, what it would
 * meet, and what the last one did. The scene writes it and the sight on the screen reads it (`Sight.tsx`).
 */

/** What a shot did: met somebody, knocked something off them, finished them, or met something hard. */
export type Mark = 'hit' | 'high' | 'down' | 'metal';

export const sight = {
  /** How far off the middle a shot may go, and how much of the view is seen from top to bottom, in radians. */
  stray: 0,
  view: 1.2,
  /** What is in the way of a shot fired now. */
  on: null as Struck['kind'] | 'head' | null,
  /** How far in the camera has come for careful aim, 0 to 1. */
  zoom: 0,
  mark: 'hit' as Mark,
  /** Goes up with every mark. */
  marks: 0,
};

const WEIGHT: Record<Mark, number> = { metal: 0, hit: 1, high: 2, down: 3 };
let at = -Infinity;
/** Marks what a shot did. The pellets of one shot make one mark: the best of them. */
export function mark(kind: Mark, now = performance.now()) {
  const same = now - at < 60;
  if (same && WEIGHT[kind] <= WEIGHT[sight.mark]) return false;
  at = now;
  sight.mark = kind;
  sight.marks++;
  return true;
}

/** How a weapon wanders as it is fired: it opens up with every shot, and settles. */
export class Bloom {
  private open = 0;

  /** A shot, from a weapon used every so many seconds. */
  shot(every: number) {
    this.open = Math.min(0.075, this.open + (every < 0.2 ? 0.011 : 0.03));
  }

  step(delta: number) {
    this.open *= Math.exp(-delta * 5);
  }

  /** Radians a shot may stray: `base` is the weapon's own, `pace` how fast the player walks, `zoom` how carefully they aim. */
  stray(base: number, pace: number, zoom: number) {
    const care = 1 - 0.68 * zoom;
    return (base + this.open + Math.min(1, pace / 8) * 0.018) * care;
  }
}
