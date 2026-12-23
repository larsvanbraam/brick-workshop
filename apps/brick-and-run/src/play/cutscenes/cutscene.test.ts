import { describe, expect, it, vi } from 'vite-plus/test';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { brickamiColumn } from '../../world/map/column.ts';
import { ACTOR_COUNT } from '../../world/map/map.ts';
import { FADE, LONGEST_WAIT, Screening } from './cutscene.ts';
import type { Scene } from './cutscene.ts';
import { INTRO, bow, ending } from './scenes.ts';
import { STORY } from '../jobs/story.ts';

const THERE = { x: 100, z: 100 };
const view = { eye: [0, 0, 0], look: [1, 0, 0] } as const;
const away = { at: THERE, seconds: 2, from: view };
const here = { seconds: 2, home: true, from: view };
const scene = (...shots: Scene['shots']): Scene => ({ id: 'test', shots });

/** Runs a scene for some seconds, in frames. */
const run = (screening: Screening, seconds: number, drawn = true) => {
  for (let t = 0; t < seconds; t += 0.05) screening.step(0.05, drawn);
};

describe('a screening', () => {
  it('waits in the dark until a shot elsewhere is drawn', () => {
    const screening = new Screening(scene(away, here));
    expect(screening.dark).toBe(true);
    run(screening, 2, false);
    expect(screening.waited).not.toBeNull();
    run(screening, 0.05);
    expect(screening.dark).toBe(false);
  });

  it('gives up waiting after a while', () => {
    const screening = new Screening(scene(away));
    run(screening, LONGEST_WAIT + 0.1, false);
    expect(screening.waited).toBeNull();
  });

  it('cuts straight between shots of one place, and goes dark between two', () => {
    const screening = new Screening(scene(away, away, here));
    run(screening, FADE + 0.05);
    run(screening, 1.9);
    expect([screening.index, screening.dark]).toEqual([0, false]);
    run(screening, 0.2);
    expect([screening.index, screening.dark]).toEqual([1, false]);
    run(screening, 1.8);
    expect([screening.index, screening.dark]).toEqual([1, true]);
    run(screening, 0.2);
    expect(screening.index).toBe(2);
    expect(screening.at).toBeUndefined();
    run(screening, 3);
    expect(screening.over).toBe(true);
  });

  it('is over at once when skipped at home, and once there is ground when skipped away', () => {
    const home = new Screening(scene(here));
    home.skip();
    expect(home.over).toBe(true);
    const far = new Screening(scene(away, here));
    run(far, 1);
    far.skip();
    expect([far.over, far.dark, far.at]).toEqual([false, true, undefined]);
    far.step(0.02, false);
    expect(far.over).toBe(false);
    far.step(0.02, true);
    expect(far.over).toBe(true);
  });

  it('gives each cue once, and again when it repeats', () => {
    const [once, often] = [vi.fn(), vi.fn()];
    const screening = new Screening(
      scene({
        ...here,
        cues: [
          { at: 0, run: once },
          { at: 0.5, every: 0.5, run: often },
        ],
      }),
    );
    for (let i = 0; i < 45; i++) for (const cue of screening.step(0.05, true)) cue.run({} as never);
    expect(once).toHaveBeenCalledTimes(1);
    expect(often.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(often.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it('says its lines in turn, and nothing in the dark', () => {
    const lines = [
      { who: 'A', text: 'one', at: 0.5 },
      { who: 'B', text: 'two', at: 1.5 },
    ];
    const screening = new Screening(scene({ ...away, lines }));
    expect(screening.line).toBeNull();
    run(screening, FADE + 0.05);
    run(screening, 0.7);
    expect(screening.line?.text).toBe('one');
    run(screening, 1);
    expect(screening.line?.text).toBe('two');
  });
});

describe('the scenes', () => {
  const scenes = [INTRO, ending('Something.'), ...STORY.map(bow)];

  it('are as long as they should be', () => {
    const long = ({ shots }: Scene) => shots.reduce((sum, { seconds }) => sum + seconds, 0);
    for (const each of [INTRO, ending('')]) {
      expect(long(each)).toBeGreaterThanOrEqual(25);
      expect(long(each)).toBeLessThanOrEqual(35);
      expect(each.shots.at(-1)!.home).toBe(true);
    }
    for (const job of STORY) {
      expect(long(bow(job))).toBeGreaterThanOrEqual(4);
      expect(long(bow(job))).toBeLessThanOrEqual(6);
    }
  });

  it('have a camera in every shot, never under the ground', () => {
    for (const { id, shots } of scenes)
      for (const [i, { from, to, orbit }] of shots.entries()) {
        expect(from ?? orbit, `${id} ${i}`).toBeDefined();
        for (const { eye } of [from, to].filter((each) => each !== undefined)) {
          const ground = brickamiColumn(7, Math.floor(eye[0]), Math.floor(eye[2])).height * 1.2;
          expect(eye[1], `${id} ${i}`).toBeGreaterThan(ground + 1);
        }
      }
  });

  it('dress their actors in parts there are, and borrow only cars kept for jobs', () => {
    for (const { shots } of scenes)
      for (const { actors = [], extras = [] } of shots) {
        for (const { outfit } of actors)
          for (const part of [outfit.head, outfit.headgear!.part])
            expect(MINIFIG_PARTS).toContain(part);
        for (const { id } of extras)
          expect(Number(/^actor(\d)$/.exec(id)?.[1])).toBeLessThan(ACTOR_COUNT);
      }
  });
});
