import { JOBS, LOST_BRICKS } from '../jobs/jobs.ts';

/** What a save game keeps of Brick & Run, and what is left to do in it. */

export interface Kept {
  studs: number;
  done: string[];
  found: number[];
  /** What is carried (see `packWeapons`), and what is in hand. */
  weapons?: unknown;
  held?: unknown;
  /** How much of the player's armor is left. */
  armor?: unknown;
  /** Hidden safes opened, by their IDs. */
  safes?: unknown;
  /** What there is to wear (see `readCloset`). */
  closet?: unknown;
  /** What has been bought (see `readEstate`). */
  estate?: unknown;
  bricks?: unknown;
  buildings?: unknown;
  /** Races, jumps, corners and shifts (see `readCity`). */
  city?: unknown;
  /** The station the player picked last. */
  radio?: unknown;
}

export const isKept = (value: unknown): value is Kept => {
  const kept = value as Kept | null;
  return (
    typeof kept === 'object' &&
    kept !== null &&
    Number.isFinite(kept.studs) &&
    Array.isArray(kept.done) &&
    kept.done.every((id) => typeof id === 'string') &&
    Array.isArray(kept.found) &&
    kept.found.every(Number.isInteger)
  );
};

/** What a player who has seen the ending can still get up to. */
export function leftToDo({
  done,
  found,
}: {
  done: ReadonlySet<string>;
  found: ReadonlySet<number>;
}) {
  const errands = JOBS.filter(({ id }) => !done.has(id)).length;
  const lost = LOST_BRICKS.length - found.size;
  const parts = [
    ...(errands
      ? [`${errands} ${errands > 1 ? 'people still want' : 'person still wants'} errands run`]
      : []),
    ...(lost
      ? [
          `${lost} lost ${lost > 1 ? 'bricks are' : 'brick is'} still out there, for whoever walks barefoot`,
        ]
      : []),
  ];
  return parts.length
    ? `Do not go sitting down. ${parts.join(', and ')}.`
    : 'You have done everything there is to do. You could always knock it down and start again.';
}
