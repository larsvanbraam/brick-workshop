import { describe, expect, it, vi } from 'vite-plus/test';
import { ENOUGH, FrameWork } from './frame-work.ts';
import type { Steps } from './frame-work.ts';

describe('work spread over frames', () => {
  it('stops at the budget, goes on where it was and leaves what can wait for last', () => {
    let time = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => time);
    const done: string[] = [];
    function* job(name: string, steps: number) {
      for (let step = 0; step < steps; step++) {
        time += 1;
        done.push(`${name}${step}`);
        yield;
      }
    }
    const work = new FrameWork();
    work.rush = false;
    work.add(job('late', 1), 'later');
    work.add(job('a', 5));
    work.add(job('b', 1));
    expect(work.waiting).toBe(2);
    work.run(time);
    // About four milliseconds at 60 frames a second.
    expect(done).toEqual(['a0', 'a1', 'a2', 'a3']);
    for (let frame = 0; frame < 4; frame++) work.run(time);
    expect(done).toEqual(['a0', 'a1', 'a2', 'a3', 'a4', 'b0', 'late0']);
    expect(work.waiting).toBe(0);
    clock.mockRestore();
  });

  it('leaves it at that for a frame when a job says so', () => {
    const work = new FrameWork();
    work.rush = false;
    const done: number[] = [];
    work.add(
      (function* (): Steps {
        done.push(1);
        yield ENOUGH;
        done.push(2);
        return undefined;
      })(),
    );
    work.run(0);
    expect(done).toEqual([1]);
    work.run(16);
    expect(done).toEqual([1, 2]);
  });

  it('takes less of each frame the faster they come', () => {
    const work = new FrameWork();
    expect(work.budget).toBeGreaterThan(8);
    work.rush = false;
    for (let frame = 1; frame < 300; frame++) work.run((frame * 1000) / 120);
    expect(work.budget).toBeCloseTo(2, 1);
  });
});
