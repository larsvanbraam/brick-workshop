import type { CallName } from '@brick-workshop/audio/calls';

/** What an animal sounds like, and how often it calls on its own. */
export interface AnimalCall {
  name: CallName;
  /** Scales its pitch, around 1: one of a kind higher, another lower. */
  pitch?: number;
  /** Seconds between calls on its own, at least and at most. */
  every?: readonly [number, number];
}

/** Between calls on its own, by default: now and then, never a din. */
export const CALL_EVERY: readonly [number, number] = [14, 40];
/** Seconds at least between any two calls made on their own, so a herd takes turns. */
export const CHORUS_GAP = 1.6;

/**
 * When the animals about call on their own: each at its own uneven pace, and the whole lot
 * taking turns, so a pasture lows now and then instead of all at once.
 */
export class Chorus {
  private next = new Map<string, number>();
  private last = -Infinity;

  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** Whether `id` calls now, at `now` seconds; the first call comes some way into the wait. */
  due(id: string, now: number, every: readonly [number, number] = CALL_EVERY) {
    const at = this.next.get(id);
    if (at === undefined) {
      this.next.set(id, now + this.wait(every) * (0.2 + this.random() * 0.8));
      return false;
    }
    if (now < at) return false;
    if (now - this.last < CHORUS_GAP) {
      // Another just called: try again a moment after, at a random point, so whoever waits
      // longest isn't always beaten by whoever is checked first.
      this.next.set(id, this.last + CHORUS_GAP * (1 + this.random() * 2));
      return false;
    }
    this.last = now;
    this.next.set(id, now + this.wait(every));
    return true;
  }

  /** `id` just called (petted, say): its next call on its own waits a full turn. */
  called(id: string, now: number, every: readonly [number, number] = CALL_EVERY) {
    this.next.set(id, now + this.wait(every));
  }

  forget(id: string) {
    this.next.delete(id);
  }

  private wait([least, most]: readonly [number, number]) {
    return least + this.random() * (most - least);
  }
}
