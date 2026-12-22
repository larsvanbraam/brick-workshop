/**
 * Heat: how badly the Brick Separators want to take you apart. Trouble adds up in points, and the
 * points decide the level: how many patrol cars come. Staying out of their sight cools it down.
 */

export type Trouble = 'borrow' | 'bump' | 'bumpSeparator' | 'job';

const POINTS: Record<Trouble, number> = { borrow: 1, bump: 1, bumpSeparator: 2, job: 3 };
/** The points at which each level starts. */
export const LEVELS = [2, 5, 9, 14] as const;
export const MAX_HEAT = LEVELS.length;
/** Seconds out of sight before the heat drops a level. */
export const COOL_SECONDS = 9;
/** Seconds beside a standing player before they are separated. */
export const SEPARATE_SECONDS = 2.2;

export interface Heat {
  points: number;
  /** Seconds spent out of the Separators' sight. */
  hidden: number;
  /** Seconds the Separators have had hold of the player. */
  held: number;
}

export const calm = (): Heat => ({ points: 0, hidden: 0, held: 0 });

export function heatLevel({ points }: Heat) {
  return LEVELS.filter((level) => points >= level).length;
}

export function cause(heat: Heat, trouble: Trouble): Heat {
  return {
    ...heat,
    points: Math.min(LEVELS[MAX_HEAT - 1]! + 2, heat.points + POINTS[trouble]),
    hidden: 0,
  };
}

/**
 * The heat `delta` seconds on. `seen` is whether a Separator can see the player, `caught` whether
 * one is right beside them while they stand still. Says when the player is separated.
 */
export function stepHeat(
  heat: Heat,
  delta: number,
  { seen, caught }: { seen: boolean; caught: boolean },
): { heat: Heat; separated: boolean } {
  const level = heatLevel(heat);
  if (!level) return { heat: heat.held ? { ...heat, held: 0 } : heat, separated: false };
  const held = caught ? heat.held + delta : Math.max(0, heat.held - delta * 2);
  if (held >= SEPARATE_SECONDS) return { heat: calm(), separated: true };
  const hidden = seen ? 0 : heat.hidden + delta;
  if (hidden >= COOL_SECONDS) {
    const points = level > 1 ? LEVELS[level - 2]! : 0;
    return { heat: { points, hidden: 0, held: 0 }, separated: false };
  }
  return { heat: { ...heat, hidden, held }, separated: false };
}
