/**
 * The dial of a safe: it turns, and somewhere on it a pin gives. Stop it there, three times, each
 * the other way round, quicker and finer than the last. One slip lets the last pin go again.
 */

/** Clicks once round. */
export const NOTCHES = 24;
const PINS = [
  { wide: 0.12, speed: 0.3 },
  { wide: 0.095, speed: 0.38 },
  { wide: 0.075, speed: 0.46 },
] as const;
export const PIN_COUNT = PINS.length;

const turn = (value: number) => ((value % 1) + 1) % 1;

export class Dial {
  /** Pins that have given way. */
  set = 0;
  /** What the dial points at, and the middle of where the next pin gives, in turns. */
  at = 0;
  gives = 0.5;
  slips = 0;
  private readonly dice: () => number;

  constructor(dice: () => number = Math.random) {
    this.dice = dice;
    this.next();
  }

  private next() {
    // Never right where it is now: there has to be something to listen for.
    this.gives = turn(this.at + 0.3 + this.dice() * 0.4);
  }

  get way(): 1 | -1 {
    return this.set % 2 ? -1 : 1;
  }

  /** How wide the place is where the pin gives, in turns. */
  get wide() {
    return PINS[Math.min(this.set, PINS.length - 1)]!.wide;
  }

  /** How far off that place is, in turns either way. */
  get off() {
    const gap = turn(this.at - this.gives);
    return Math.min(gap, 1 - gap);
  }

  get open() {
    return this.set >= PINS.length;
  }

  /** Turns on. Says whether it clicked past a notch. */
  step(delta: number) {
    if (this.open) return false;
    const before = Math.floor(this.at * NOTCHES);
    this.at = turn(this.at + this.way * PINS[this.set]!.speed * delta);
    return Math.floor(this.at * NOTCHES) !== before;
  }

  /** Stops it here: a pin gives, or slips. */
  press(): 'open' | 'gave' | 'slipped' {
    if (this.off <= this.wide / 2) {
      this.set++;
      if (this.open) return 'open';
      this.next();
      return 'gave';
    }
    this.slips++;
    this.set = Math.max(0, this.set - 1);
    this.next();
    return 'slipped';
  }
}
