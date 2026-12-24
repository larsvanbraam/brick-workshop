import { describe, expect, it } from 'vite-plus/test';
import { Governor, SCALES } from './governor';

interface Load {
  /** What a frame at full resolution costs the GPU, in ms, by the time in ms. */
  gpu: (at: number) => number;
  /** How much of that comes down with the pixels. */
  pixels?: number;
  script?: (frame: number) => number;
}

/** A display at `hz` that shows a frame once the GPU has it done, at its next refresh. */
function play(governor: Governor, hz: number, seconds: number, load: Load, from = 0) {
  const refresh = 1000 / hz;
  const { gpu, pixels = 0.8, script = () => 2 } = load;
  const scales: number[] = [];
  let tick = Math.ceil(from / refresh);
  let free = from;
  let late = 0;
  let frames = 0;
  const end = from + seconds * 1000;
  while (tick * refresh < end) {
    const at = tick * refresh;
    const busy = script(frames);
    const { scale } = governor;
    const cost = gpu(at) * (1 - pixels + pixels * scale * scale);
    scales.push(governor.frame(at, busy));
    // Drawn after what is still queued; the next frame waits for a place in a queue of one.
    free = Math.max(free, at + busy) + cost;
    const ready = Math.max(at + busy, free - refresh);
    const next = Math.max(tick + 1, Math.ceil(ready / refresh - 1e-6));
    if (next > tick + 1) late++;
    tick = next;
    frames++;
  }
  const changes = scales.filter((scale, i) => i > 0 && scale !== scales[i - 1]).length;
  return { scales, changes, late: late / frames, scale: governor.scale, end };
}

describe('Governor', () => {
  it('leaves the resolution alone where frames keep up', () => {
    for (const hz of [60, 120, 144]) {
      const governor = new Governor();
      expect(play(governor, hz, 30, { gpu: () => 5 }).changes).toBe(0);
      expect(governor.rate).toBe(hz);
    }
  });

  it('lowers it until the display keeps its rate', () => {
    const governor = new Governor();
    const { end, scale } = play(governor, 120, 20, { gpu: () => 10.5 });
    expect(scale).toBeLessThan(1);
    expect(scale).toBeGreaterThan(SCALES.at(-1)!);
    expect(play(governor, 120, 20, { gpu: () => 10.5 }, end).late).toBeLessThan(0.05);
  });

  it('goes by the display, not by one rate for all', () => {
    // Too slow for 120 frames a second, plenty for 60.
    expect(play(new Governor(), 60, 30, { gpu: () => 11 }).changes).toBe(0);
  });

  it('does not chase more than 120 frames a second', () => {
    expect(play(new Governor(), 240, 30, { gpu: () => 7 }).changes).toBe(0);
    expect(play(new Governor(), 144, 30, { gpu: () => 7.3 }).changes).toBe(0);
  });

  it('climbs back when there is room', () => {
    const governor = new Governor();
    const { end, scale } = play(governor, 120, 20, { gpu: () => 12 });
    expect(scale).toBeLessThan(0.95);
    play(governor, 120, 40, { gpu: () => 5 }, end);
    expect(governor.scale).toBe(1);
  });

  it('settles instead of going back and forth', () => {
    const governor = new Governor();
    const { end } = play(governor, 120, 30, { gpu: () => 10.5 });
    // A step up is tried now and then, less and less often.
    const minutes = play(governor, 120, 180, { gpu: () => 10.5 }, end);
    expect(minutes.changes).toBeLessThanOrEqual(12);
    expect(minutes.late).toBeLessThan(0.02);
  });

  it('does not blame the pixels for slow script', () => {
    const slow = play(new Governor(), 120, 30, { gpu: () => 4, script: () => 11 });
    expect(slow.changes).toBe(0);
    const hitches = play(new Governor(), 120, 30, {
      gpu: () => 5,
      script: (frame) => (frame % 20 === 0 ? 40 : 2),
    });
    expect(hitches.changes).toBe(0);
  });

  it('gives the pixels back when giving them up buys nothing', () => {
    const governor = new Governor();
    const { scales } = play(governor, 120, 60, { gpu: () => 14, pixels: 0 });
    const full = scales.filter((scale) => scale === 1).length;
    expect(full / scales.length).toBeGreaterThan(0.6);
  });

  it('lowers it for a load that comes while it leaves the pixels be', () => {
    const governor = new Governor();
    const { end } = play(governor, 120, 20, { gpu: () => 10, pixels: 0 });
    play(governor, 120, 15, { gpu: () => 14 }, end);
    expect(governor.scale).toBeLessThan(0.8);
  });

  it('keeps the lowest resolution where that helps, however slow it still is', () => {
    const governor = new Governor();
    const { end } = play(governor, 120, 20, { gpu: () => 12 });
    const { scales } = play(governor, 60, 60, { gpu: () => 45 }, end);
    const lowest = scales.filter((scale) => scale === SCALES.at(-1)).length;
    expect(lowest / scales.length).toBeGreaterThan(0.7);
    expect(governor.scale).toBe(SCALES.at(-1));
  });

  it('notices a move to a slower display', () => {
    const governor = new Governor();
    const { end } = play(governor, 120, 10, { gpu: () => 6 });
    play(governor, 60, 60, { gpu: () => 6 }, end);
    expect(governor.rate).toBe(60);
    expect(governor.scale).toBe(1);
  });

  it('never goes below the floor, and starts over on a reset', () => {
    const governor = new Governor();
    const { scales } = play(governor, 120, 15, { gpu: () => 30 });
    expect(Math.min(...scales)).toBeGreaterThanOrEqual(0.7);
    governor.reset();
    expect(governor.scale).toBe(1);
  });

  it('does not count a pause as a slow frame', () => {
    const governor = new Governor();
    let from = 0;
    for (let i = 0; i < 20; i++) from = play(governor, 120, 1, { gpu: () => 5 }, from + 2000).end;
    expect(governor.scale).toBe(1);
  });
});
