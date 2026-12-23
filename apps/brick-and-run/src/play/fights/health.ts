/** The player's health: how much of them still holds together, from 1 down to 0. */

export interface Health {
  left: number;
  /** Seconds since the last knock. */
  rested: number;
}

/** What a punch takes. */
export const PUNCH = 0.09;
/** Seconds without a knock before the pieces settle, and how much comes back a second. */
export const RESTS = 6;
const MENDS = 0.06;
/** How far from a blast somebody on foot still feels it, in studs. */
export const FELT = 15;

export const whole = (): Health => ({ left: 1, rested: RESTS });

export const blastHurt = (away: number) => Math.max(0, 1.15 * (1 - away / FELT));

/** A knock. At nothing left, it is off to the hospital. */
export const knocked = ({ left }: Health, amount: number): Health => ({
  left: Math.max(0, left - amount),
  rested: 0,
});

/** What a new breastplate takes before it breaks: as much as the player does. */
export const ARMOR = 1;

/**
 * A knock on somebody wearing one: it takes what it can, and only what is left over gets through.
 * Says whether that was the end of it.
 */
export function shielded(armor: number, amount: number) {
  const taken = Math.min(armor, amount);
  // The last sliver goes with it, rather than being worn for one more touch.
  const left = armor - taken < 0.005 ? 0 : armor - taken;
  return { armor: left, through: amount - taken, broke: armor > 0 && left === 0 };
}

export function mend({ left, rested }: Health, delta: number): Health {
  const next = rested + delta;
  return {
    left: next > RESTS && left > 0 ? Math.min(1, left + MENDS * delta) : left,
    rested: next,
  };
}
