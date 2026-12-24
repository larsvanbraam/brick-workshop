/**
 * Work that would hold up a frame in one go, as steps of a fraction of a millisecond with a `yield`
 * between them. One that yields `ENOUGH` leaves it at that for this frame, however little time it took.
 */
export type Steps = Generator<typeof ENOUGH | void, unknown>;
export const ENOUGH = 'enough';

/** How much of the time from one frame to the next goes to work, and its bounds in milliseconds. */
const SHARE = 0.24;
const LEAST = 1.8;
const MOST = 4;
/** While the loading screen is up nobody sees a frame come late: the sooner it is gone the better. */
const RUSH = 14;

/**
 * All that a world streaming in asks of the page, done one thing at a time in a single small slice
 * of every frame: filing a chunk's pieces, building what is drawn of it, taking it out again. With a
 * budget each they would now and then all land in the same frame.
 */
export class FrameWork {
  /** What the player is waiting for, in the order it was asked for, and what can wait for that. */
  private readonly soon: Steps[] = [];
  private readonly later: Steps[] = [];
  private period = 1000 / 60;
  private last = 0;
  /** Set while the loading screen is up. */
  rush = true;

  add(steps: Steps, when: 'soon' | 'later' = 'soon') {
    this[when].push(steps);
  }

  /** How many jobs the player is waiting for. */
  get waiting() {
    return this.soon.length;
  }

  /** Milliseconds from one frame to the next, as they have been coming; no more than at 60 a second. */
  get frameTime() {
    return Math.min(this.period, 1000 / 60);
  }

  /** What a frame can spare, from how fast they have been coming. */
  get budget() {
    return this.rush ? RUSH : Math.min(MOST, Math.max(LEAST, this.period * SHARE));
  }

  /** A frame's slice; `now` is the time the frame began. */
  run(now: number) {
    const passed = now - this.last;
    this.last = now;
    // A pause, in a tab out of sight say, is no measure of the frame rate.
    if (passed > 0 && passed < 100) this.period += (passed - this.period) * 0.05;
    const deadline = performance.now() + this.budget;
    for (;;) {
      const queue = this.soon.length ? this.soon : this.later;
      if (!queue.length) return;
      const { done, value } = queue[0].next();
      if (done) queue.shift();
      if ((value === ENOUGH && !this.rush) || performance.now() >= deadline) return;
    }
  }
}
