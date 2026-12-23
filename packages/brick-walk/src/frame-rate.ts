/**
 * What was tuned by eye at sixty frames a second, at any other rate: a display of twice that draws twice as
 * many, and everything has to go on at the same pace.
 */
const TUNED = 60;

/** What is left, `delta` seconds on, of what keeps `share` of itself in a sixtieth of one. */
export const keptOf = (share: number, delta: number) => share ** (delta * TUNED);

/** How far something moves in a sixtieth of a second, from how far it moved in `delta` seconds. */
export const paceOf = (moved: number, delta: number) => (delta > 0 ? moved / (delta * TUNED) : 0);
