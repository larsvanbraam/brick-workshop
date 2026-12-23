import { TURFS, standsOf } from '../play/gangs.ts';
import { JOBS, LOST_BRICKS } from '../play/jobs.ts';
import { STASH } from '../play/stash.ts';
import { STORY } from '../play/story.ts';

/**
 * Where someone waits with a job, or something lies to be found: nothing is built on top of them. This
 * is the one place where the map asks the game, so that the rest of it need not know there is one.
 */
export const KEPT_CLEAR = [...JOBS, ...STORY]
  .map((job): { x: number; z: number } => job.giver)
  .concat(
    LOST_BRICKS,
    STASH,
    TURFS.flatMap(standsOf),
    STORY.flatMap(({ steps }) => steps.filter(({ kind }) => kind === 'hold')),
  );
