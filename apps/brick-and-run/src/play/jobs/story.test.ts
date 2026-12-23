import { describe, expect, it, vi } from 'vite-plus/test';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { random } from '@brick-workshop/game/world/noise.ts';
import { Terrain } from '@brick-workshop/game/world/terrain.ts';
import { parkVehicle } from '@brick-workshop/vehicles/vehicle';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { brickamiColumn } from '../../world/map/column.ts';
import { JUNCTIONS, nearestJunction, nearestRoad, wayTo } from '../../world/roads/roads.ts';
import { BRICKAMI_SOURCE } from '../../world/source.ts';
import { brickamiStructures } from '../../world/city/structures.ts';
import { JOBS, TAIL, advance, begin, howTo } from './jobs.ts';
import type { Job, Lead, Step } from './jobs.ts';
import { Pilots } from '../traffic/pilots.ts';
import { MANOR, STORY, jobById, jobsOpen } from './story.ts';
import { VENUES } from '../trade/trade.ts';

const SEED = 7;
const FRAME = 128;
vi.setConfig({ testTimeout: 30_000 });

const standable = (x: number, z: number) => {
  const column = brickamiColumn(SEED, Math.floor(x), Math.floor(z));
  const inside = brickamiStructures(SEED).find(
    ({ bounds }) =>
      x > bounds.x0 - 1 && x < bounds.x1 + 1 && z > bounds.z0 - 1 && z < bounds.z1 + 1,
  );
  return column.water ? 'water' : (inside?.id ?? 'open');
};

describe('the story', () => {
  it('is told in order, beside the errands', () => {
    const done = new Set<string>();
    for (const job of STORY) {
      expect(jobsOpen(done).filter(({ id }) => STORY.some((each) => each.id === id))).toEqual([
        job,
      ]);
      expect(jobsOpen(done)).toHaveLength(JOBS.length + 1);
      done.add(job.id);
    }
    expect(jobsOpen(done)).toHaveLength(JOBS.length);
    expect(VENUES.find(({ id }) => id === MANOR)?.name).toBe('Bricksby Manor');
    expect(new Set([...STORY, ...JOBS].map(({ id }) => id)).size).toBe(STORY.length + JOBS.length);
  });

  it('stands everyone on open ground, and everything on a road that is not on foot', () => {
    for (const { id, giver, steps } of STORY) {
      expect(standable(giver.x, giver.z), giver.name).toBe('open');
      expect(MINIFIG_PARTS).toContain(giver.outfit.headgear!.part);
      for (const step of steps) {
        for (const guard of step.guards ?? [])
          expect(standable(guard.x, guard.z), `${id} guard`).toBe('open');
        if (step.kind === 'hold') expect(standable(step.x, step.z), id).toBe('open');
        for (const at of [step.car, ...(step.route ?? [])])
          if (at) expect(nearestRoad(at.x, at.z)!.distance, `${id}: ${step.text}`).toBeLessThan(6);
      }
    }
  });
});

const job = (step: Partial<Step>): Pick<Job, 'id' | 'steps'> => ({
  id: 'test',
  steps: [{ x: 0, z: 0, text: '', ...step }],
});
const lead = (change: Partial<Lead> = {}): Lead => ({
  x: 0,
  z: 0,
  wear: 0,
  arrived: false,
  gone: false,
  ...change,
});

/** How a step ends for somebody who does the same all along, and after how long. */
function ends(step: Partial<Step>, at: Partial<Parameters<typeof advance>[2]>) {
  const doing = job(step);
  let progress = begin(doing);
  for (let t = 0; t < 30; t += 0.1) {
    const next = advance(doing, progress, { x: 0, z: 0, driving: false, heat: 0, ...at }, 0.1);
    if (next.outcome !== 'going') return next.outcome;
    progress = next.progress;
  }
  return 'going';
}

describe('what to do', () => {
  it('names whoever each step is about, and says how it is done', () => {
    for (const { id, steps } of STORY)
      for (const step of steps) {
        if (step.car) expect(step.sign, `${id}: ${step.text}`).toBeTruthy();
        for (const driving of [true, false])
          expect(howTo(step, { driving, heat: 0 }).length).toBeLessThan(60);
      }
    const clean = STORY.flatMap(({ steps }) => steps).find((step) => step.clean)!;
    expect(howTo(clean, { driving: true, heat: 2 })).toContain('sight');
  });
});

describe('kinds of step', () => {
  it('follows a car from behind, neither seen nor lost', () => {
    expect(ends({ kind: 'tail' }, { lead: lead({ x: TAIL.near - 3 }) })).toBe('seen');
    expect(ends({ kind: 'tail' }, { lead: lead({ x: TAIL.far + 5 }) })).toBe('lost');
    expect(ends({ kind: 'tail' }, { lead: lead({ x: 40 }) })).toBe('going');
    expect(ends({ kind: 'tail' }, { lead: lead({ x: 40, arrived: true }) })).toBe('done');
  });

  it('stops one car and keeps another whole', () => {
    expect(ends({ kind: 'stop' }, { lead: lead({ wear: 0.9 }) })).toBe('going');
    expect(ends({ kind: 'stop' }, { lead: lead({ wear: 1 }) })).toBe('done');
    expect(ends({ kind: 'guard' }, { lead: lead({ wear: 1 }) })).toBe('wrecked');
    expect(ends({ kind: 'guard' }, { lead: lead({ arrived: true }) })).toBe('done');
  });

  it('holds a spot on foot, and beats every guard', () => {
    expect(ends({ kind: 'hold', hold: 10 }, {})).toBe('done');
    expect(ends({ kind: 'hold', hold: 10 }, { driving: true })).toBe('going');
    const guards = [lead(), lead()];
    expect(ends({ kind: 'fight', guards }, { beaten: 1 })).toBe('going');
    expect(ends({ kind: 'fight', guards }, { beaten: 2 })).toBe('done');
  });
});

describe('cars with a part to play', () => {
  const play = (id: string, index: number, seconds: number, away = 40) => {
    const step = jobById(id)!.steps[index]!;
    const vehicles = Array.from({ length: 4 }, (_, i) =>
      parkVehicle(`actor${i}`, 'car', -900, -900, 0),
    );
    let clock = 0;
    /** How near each of the others got. */
    const nearest = [Infinity, Infinity, Infinity];
    const pilots = new Pilots({
      vehicles,
      frame: FRAME,
      walk: new WalkWorld([], FRAME, Infinity),
      terrain: new Terrain(SEED, BRICKAMI_SOURCE),
      events: { onBump: () => {} },
      dice: random(5),
      time: () => clock,
    });
    pilots.attach();
    pilots.cast('actor0', step.car!, {
      goals: (step.route ?? [step]).map(({ x, z }) => nearestJunction(x, z)),
      loops: step.route !== undefined,
      pace: 15,
      rush: step.kind !== 'tail',
      waits: 80,
    });
    const way = wayTo(nearestJunction(step.car!.x, step.car!.z), nearestJunction(step.x, step.z));
    step.ambush?.forEach((share, i) =>
      pilots.cast(`actor${i + 1}`, JUNCTIONS[way[Math.floor(way.length * share)]!]!, {
        goals: [0],
        pace: 21,
        rush: true,
        waiting: true,
        prey: 'actor0',
      }),
    );
    const [car] = vehicles;
    let [t, astray, far] = [0, 0, 0];
    const start = { x: car!.x, z: car!.z };
    for (; t < seconds && !pilots.part('actor0')!.arrived; t += 1 / 30, clock = t) {
      // Behind it, whichever way it goes.
      const back = { x: Math.sin(car!.yaw) * away, z: Math.cos(car!.yaw) * away };
      pilots.watch({ x: car!.x + back.x, y: car!.y, z: car!.z + back.z, speed: 12, vehicle: null });
      for (const vehicle of vehicles) vehicle.pilot!(vehicle, 1 / 30);
      const road = nearestRoad(car!.x + FRAME / 2, FRAME / 2 - car!.z);
      if (!road || road.distance > 8) astray++;
      vehicles.slice(1).forEach(({ x, z }, i) => {
        nearest[i] = Math.min(nearest[i]!, Math.hypot(x - car!.x, z - car!.z));
      });
      far = Math.max(far, Math.hypot(car!.x - start.x, car!.z - start.z));
    }
    return { t, astray: astray / (t * 30), nearest, far, pilots, vehicles };
  };

  it('leads the way to the manor', () => {
    const { t, astray, pilots } = play('surveyor', 1, 170);
    expect(pilots.part('actor0')!.arrived).toBe(true);
    expect(t).toBeGreaterThan(30);
    expect(astray).toBeLessThan(0.02);
  });

  it('drives the van to the hospital, past everyone lying in wait', () => {
    const { nearest, astray, pilots } = play('fragile', 1, 200);
    expect(pilots.part('actor0')!.arrived).toBe(true);
    // Near enough to come straight at it, which takes ground to drive on.
    for (const each of nearest) expect(each).toBeLessThan(35);
    expect(astray).toBeLessThan(0.1);
  });

  it('runs round and round until it is stopped', () => {
    for (const [id, step] of [
      ['sorted', 1],
      ['trays', 1],
      ['trays', 2],
      ['unboxing', 2],
    ] as const) {
      const { astray, far, pilots, vehicles } = play(id, step, 60);
      expect(pilots.part('actor0')!.arrived, id).toBe(false);
      expect(far, id).toBeGreaterThan(100);
      expect(astray, id).toBeLessThan(0.03);
      pilots.wreck(vehicles[0]!);
      expect(pilots.part('actor0')!.gone).toBe(true);
      pilots.dismiss();
      expect(vehicles[0]!.settled).toBe(false);
    }
  });

  it('waits for whoever falls behind', () => {
    const { far } = play('fragile', 1, 20, 100);
    expect(far).toBeLessThan(15);
  });
});
