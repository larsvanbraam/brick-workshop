/**
 * Holds the frame rate steady at the display's own by giving up a little resolution, and takes it back
 * when there is room again. Only the deciding, without a browser: it is told when each frame came and
 * how long its script took, and answers with the scale to draw at (see `resolution.ts`).
 */

/** Shares of the full width and height it draws at. The last still makes a decent picture. */
export const SCALES = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7] as const;

/** Rates displays run at. A measured one is taken for the nearest of them. */
const RATES = [50, 60, 72, 75, 90, 100, 120, 144, 165, 240];
/** Faster than this is not worth pixels, whatever the display can do. */
const FASTEST = 1000 / 120;
/** A longer gap (in ms) is a pause: a hidden page, a still scene. */
const PAUSE = 250;
/** Frames in one judgement, and how many are let go by after a change, while the GPU's queue drains. */
const WINDOW = 45;
const DRAIN = 8;
/** At the start everything loads at once, which says nothing about how it runs after. */
const WARM_UP = 4000;
/** Frames this much longer than they should be, on average, are too slow, and this much are fine. */
const SLOW = 0.06;
const VERY_SLOW = 0.25;
const FINE = 0.015;
/** How long (ms) it has to run fine before trying a step up; doubled each time that was too much. */
const PATIENCE = 3000;
const LONGEST_PATIENCE = 60_000;
/**
 * Too slow at the lowest for this long (ms) and no better for having gone there, it looks whether half as
 * many pixels again are any slower. If they are not, it was not the pixels, and they all come back. Either
 * way it leaves it at that for a while, twice as long each time.
 */
const LOOK_AFTER = 5000;
const LOOK_STEP = 3;
const LOOK_AGAIN = 20_000;
/** A step up that goes wrong within this long was the step's fault. */
const TRIAL = 3000;
/** Frames in which the display's rate must have shown itself, or it is not that any more. */
const MEMORY = 600;

const median = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

export class Governor {
  private step = 0;
  /** The display's rate as far as it has shown, in ms a frame. */
  private refresh = Infinity;
  /** How often each of `RATES` was seen since the last tally, and in how many frames. */
  private seen = RATES.map(() => 0);
  private frames = 0;

  private last = -1;
  private lastScript = 0;
  private started = -1;
  private intervals: number[] = [];
  private skip = 0;

  private slowRun = 0;
  private fineSince = -1;
  private patience = PATIENCE;
  /** When it last tried a step up, while that has not proved itself yet. */
  private raisedAt = -Infinity;
  /** The pace when it last began to go down, to tell whether that has bought anything. */
  private paceBefore = 0;
  /** Judgements still to come while it looks at more pixels for a moment, and the best pace it had at the lowest. */
  private looks = 0;
  private bestPace = Infinity;
  private lowestSince = -Infinity;
  private nextLook = -Infinity;
  private lookAgain = LOOK_AGAIN;
  /** Until when lowering is known to buy nothing, and the pace it had at the time. */
  private holdUntil = -Infinity;
  private heldPace = 0;

  /** The share of the full width and height to draw at. */
  get scale(): number {
    return SCALES[this.step];
  }

  /** The display's rate in frames a second, or 0 while it has not shown. */
  get rate(): number {
    return Number.isFinite(this.refresh) ? Math.round(1000 / this.refresh) : 0;
  }

  /** Starts over, for another size or display; the display's rate is kept until it proves wrong. */
  reset() {
    this.step = 0;
    this.patience = PATIENCE;
    this.raisedAt = this.holdUntil = this.nextLook = -Infinity;
    this.lookAgain = LOOK_AGAIN;
    this.settle();
  }

  /** A frame: when the display asked for it, and how long its script took before drawing it, in ms. */
  frame(at: number, script: number): number {
    const interval = at - this.last;
    const { lastScript } = this;
    const first = this.last < 0;
    this.last = at;
    this.lastScript = script;
    if (this.started < 0) this.started = at;
    if (first || interval <= 0) return this.scale;
    if (interval > PAUSE) {
      this.settle();
      return this.scale;
    }
    this.tally(interval);
    if (at - this.started < WARM_UP || this.skip-- > 0 || !Number.isFinite(this.refresh))
      return this.scale;
    // Held up by script: fewer pixels would not have helped, so it is no reason to draw fewer.
    if (lastScript > this.budget * 0.75) return this.scale;
    this.intervals.push(interval);
    if (this.intervals.length >= WINDOW) this.judge(at);
    return this.scale;
  }

  private get budget() {
    return Math.max(this.refresh, FASTEST);
  }

  private settle() {
    this.intervals.length = 0;
    this.skip = DRAIN;
    this.slowRun = 0;
    this.fineSince = -1;
    this.looks = 0;
  }

  /**
   * The display's rate is the quickest that keeps turning up: a GPU that cannot keep up still makes a
   * frame in time now and then. When it no longer does for a long while, the page has moved to a slower
   * display, or the quick one is out of reach whatever is given up, and the next best held steady looks
   * better.
   */
  private tally(interval: number) {
    const rate = 1000 / interval;
    let nearest = 0;
    for (let i = 1; i < RATES.length; i++)
      if (Math.abs(RATES[i] - rate) < Math.abs(RATES[nearest] - rate)) nearest = i;
    if (Math.abs(RATES[nearest] - rate) < rate * 0.06) this.seen[nearest]++;
    this.frames++;
    const quickest = this.seen.findLastIndex((times) => times >= 8);
    if (quickest >= 0 && 1000 / RATES[quickest] < this.refresh * 0.98) {
      this.refresh = 1000 / RATES[quickest];
      this.settle();
    }
    if (this.frames < MEMORY) return;
    if (quickest >= 0 && 1000 / RATES[quickest] > this.refresh * 1.02) {
      this.refresh = 1000 / RATES[quickest];
      // Not back to all pixels at once: the slower rate may need fewer too.
      this.patience = PATIENCE;
      this.settle();
    }
    this.seen.fill(0);
    this.frames = 0;
  }

  private judge(at: number) {
    // A few far longer than the rest are hitches of some other kind: too many pixels slow every frame.
    const limit = median(this.intervals) * 2.5;
    const kept = this.intervals.filter((interval) => interval < limit);
    this.intervals.length = 0;
    const over = kept.reduce((sum, value) => sum + value, 0) / kept.length / this.budget - 1;

    if (this.looks > 0) {
      // Staying low for nothing costs some sharpness, going up for nothing ten bad seconds: so it takes a
      // clear answer, twice, against the best it did at the lowest.
      const slower = 1 + over > this.bestPace * 1.05;
      if (!slower && --this.looks > 0) return;
      if (slower) {
        this.step = SCALES.length - 1;
        this.nextLook = at + this.lookAgain;
      } else {
        this.step = 0;
        this.holdUntil = at + this.lookAgain;
        this.heldPace = 1 + over;
      }
      this.lookAgain = Math.min(this.lookAgain * 2, LONGEST_PATIENCE);
      this.settle();
      return;
    }

    if (this.step === SCALES.length - 1) this.bestPace = Math.min(this.bestPace, 1 + over);
    if (over > SLOW) {
      this.fineSince = -1;
      // One slightly slow stretch may be anything; the next one says whether it stays.
      if (++this.slowRun < 2 && over < VERY_SLOW) return;
      // Leaving the pixels be, unless it is a good deal slower than when that was settled.
      if (at < this.holdUntil && 1 + over < this.heldPace * 1.25) return;
      if (at - this.raisedAt < TRIAL) this.patience = Math.min(this.patience * 2, LONGEST_PATIENCE);
      this.raisedAt = -Infinity;
      if (this.step === 0) this.paceBefore = 1 + over;
      if (this.step < SCALES.length - 1) {
        this.step = Math.min(this.step + (over > VERY_SLOW ? 2 : 1), SCALES.length - 1);
        this.settle();
        this.lowestSince = at;
        this.bestPace = Infinity;
      } else if (
        this.paceBefore < (1 + over) * 1.1 &&
        at > Math.max(this.nextLook, this.lowestSince + LOOK_AFTER)
      ) {
        // No better than it began, but what is drawn may have grown since: only looking tells.
        this.step = LOOK_STEP;
        this.settle();
        this.looks = 2;
      }
      return;
    }

    this.slowRun = 0;
    if (over > FINE) {
      this.fineSince = -1;
      return;
    }
    if (this.fineSince < 0) this.fineSince = at;
    // A step up that has held for a good while was right: the next need not wait as long.
    if (Number.isFinite(this.raisedAt) && at - this.raisedAt > TRIAL * 2) {
      this.patience = Math.max(PATIENCE, this.patience / 2);
      this.raisedAt = -Infinity;
    }
    if (this.step > 0 && at - this.fineSince >= this.patience) {
      this.step--;
      this.raisedAt = at;
      if (this.step === 0) this.lookAgain = LOOK_AGAIN;
      this.settle();
    }
  }
}
