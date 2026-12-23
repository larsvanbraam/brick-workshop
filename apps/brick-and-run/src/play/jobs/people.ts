import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import type { PeopleContext } from '@brick-workshop/game/extension.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { wanderRules } from '@brick-workshop/game/npcs.ts';
import type { WandererSpec } from '@brick-workshop/npc/wanderers';
import { HENCHMAN, SEPARATOR } from '../../world/map/map.ts';
import type { Place } from '../wrecks/damage.ts';
import { giverId } from './jobs.ts';
import type { Job, Step } from './jobs.ts';

/** Who is about because of the game: those with jobs to give, a job’s guards, and Separators on foot. */

export const GUARD = 'guard:';

export const OFFICER = 'officer:';

export interface Officer extends Place {
  id: string;
}

/** Whoever has a job to give, standing where they wait. */
export function giverSpecs(
  jobs: readonly Job[],
  { terrain, buildArea, keys, isLoaded }: PeopleContext,
): WandererSpec[] {
  const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
  return jobs
    .filter(({ giver }) =>
      keys.has(chunkKey(Math.floor(giver.x / CHUNK), Math.floor(giver.z / CHUNK))),
    )
    .map((job) => ({
      id: giverId(job),
      ...toScene(job.giver, buildArea),
      y:
        terrain.column(Math.floor(job.giver.x), Math.floor(job.giver.z)).height * LAYER - LAYER / 2,
      look: { kind: 'minifig', outfit: job.giver.outfit },
      seed: job.pay,
      temper: 'friendly',
      steady: true,
      pace: 0.25,
      rules: { leash: 1.5, canWalk },
    }));
}

/** The Separators on foot: they go straight for the player. */
export const officerSpecs = (
  officers: readonly Officer[],
  { terrain, buildArea, isLoaded }: PeopleContext,
): WandererSpec[] => {
  const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
  return officers.map(({ id, x, y, z }, index) => ({
    id,
    x,
    y,
    z,
    look: { kind: 'minifig', outfit: SEPARATOR },
    seed: 900 + index,
    hostile: true,
    talks: false,
    temper: 'calm',
    pace: 0.5,
    rules: { leash: 60, canWalk },
  }));
};

/** Everyone guarding what a step is about, but for those already taken apart. */
export function guardSpecs(
  step: Step | undefined,
  beaten: ReadonlySet<string>,
  { terrain, buildArea, keys, isLoaded }: PeopleContext,
): WandererSpec[] {
  const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
  return (step?.guards ?? []).flatMap(({ x, z }, index): WandererSpec[] => {
    const id = `${GUARD}${index}`;
    if (beaten.has(id) || !keys.has(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK))))
      return [];
    return [
      {
        id,
        ...toScene({ x, z }, buildArea),
        y: terrain.column(Math.floor(x), Math.floor(z)).height * LAYER - LAYER / 2,
        look: { kind: 'minifig', outfit: HENCHMAN },
        seed: 400 + index,
        hostile: true,
        talks: false,
        temper: 'calm',
        pace: 0.4,
        rules: { leash: 6, canWalk },
      },
    ];
  });
}
