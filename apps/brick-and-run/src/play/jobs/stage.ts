import { toWorld } from '@brick-workshop/game/frame.ts';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { JUNCTIONS, nearestJunction, wayTo } from '../../world/roads/roads.ts';
import { Damage } from '../wrecks/damage.ts';
import { TAIL } from './jobs.ts';
import type { Lead, Outcome, Step } from './jobs.ts';
import { Pilots } from '../traffic/pilots.ts';
import type { Card } from '../core/useRun.ts';

/** The cars a job puts on the road, and what becomes of them. */

/** The step whose cars are out, by whose they are. */
export const staged = new WeakMap<Pilots, Step>();

/** Puts the cars a step is about on the road; `early`, they wait there for it to begin. */
export function stage(
  pilots: Pilots,
  vehicles: readonly Vehicle[],
  step: Step | undefined,
  early: boolean,
) {
  const car = step?.car;
  if (!step || !car) return pilots.dismiss();
  // Already there, from the step before: off it goes.
  if (
    !early &&
    pilots.part('actor0') &&
    !pilots.part('actor0')!.gone &&
    staged.get(pilots) === step
  )
    return pilots.direct('actor0', { waiting: false });
  staged.set(pilots, step);
  pilots.dismiss();
  const lead = vehicles.find(({ id }) => id === 'actor0');
  if (!lead) return;
  lead.kind = car.kind ?? 'car';
  lead.paint = car.paint;
  pilots.cast('actor0', car, {
    goals: (step.route ?? [step]).map(({ x, z }) => nearestJunction(x, z)),
    loops: step.route !== undefined,
    pace:
      { tail: 14, stop: car.kind === 'racecar' ? 21 : 18, guard: 15 }[step.kind as string] ?? 12,
    rush: step.kind !== 'tail',
    waiting: early,
    ...(step.kind === 'tail' ? {} : { waits: step.kind === 'stop' ? 110 : 62 }),
  });
  const way = wayTo(nearestJunction(car.x, car.z), nearestJunction(step.x, step.z));
  step.ambush?.forEach((share, i) => {
    const after = vehicles.find(({ id }) => id === `actor${i + 1}`);
    if (!after) return;
    pilots.cast(after.id, JUNCTIONS[way[Math.floor(way.length * share)]!]!, {
      goals: [nearestJunction(car.x, car.z)],
      pace: 21,
      rush: true,
      waiting: true,
      prey: 'actor0',
    });
  });
}

/** The car the step is about, as it is now. */
export function leadOf(pilots: Pilots, damage: Damage, frame: number): Lead | null {
  const part = pilots.part('actor0');
  if (!part) return null;
  const { vehicle, arrived, gone } = part;
  return { ...toWorld(vehicle, frame), wear: damage.level(vehicle.id), arrived, gone };
}

export const FAILED: Record<Exclude<Outcome, 'going' | 'step' | 'done'>, Omit<Card, 'tone'>> = {
  late: { title: 'Too slow!', text: 'Somebody rebuilt it without you.' },
  seen: { title: 'Spotted!', text: 'He waved. That is never a good sign.' },
  lost: { title: 'Lost them', text: 'One car looks a lot like another when it snaps together.' },
  wrecked: { title: 'In pieces', text: 'That was the one thing it was not supposed to be in.' },
};

/** What to do about how far behind somebody is. */
export const tailing = (studs: number) =>
  studs < TAIL.near + 4
    ? 'Too close! Drop back'
    : studs > TAIL.far - 14
      ? 'Losing them! Catch up'
      : '';
