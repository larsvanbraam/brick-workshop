import { describe, expect, it } from 'vite-plus/test';
import { BOX_IDS, DeskMotion, MOVERS, REST, STYLES, hop } from './motion.ts';

const run = (motion: DeskMotion, from: number, to: number, idle = false) => {
  for (let t = from; t < to; t += 1 / 60) motion.update(t, 1 / 60, idle, () => 0);
};

describe('desk motion', () => {
  it('moves only loose things, each with its own pieces', () => {
    const ids = MOVERS.map((mover) => mover.id);
    expect(ids).not.toContain('monitor');
    expect(ids).not.toContain('pc');
    for (const mover of MOVERS) expect(mover.pieces.length, mover.id).toBeGreaterThan(0);
    const all = MOVERS.flatMap((mover) => mover.pieces);
    expect(new Set(all).size).toBe(all.length);
  });

  it('hops up and lands back where it was', () => {
    expect(hop(0.3, 2, 0.8)).toBeCloseTo(2);
    expect(hop(0.8, 2, 0.8)).toBe(0);
    expect(hop(-0.1, 2, 0.8)).toBe(0);
  });

  it('gives each thing a trick of its own that ends at rest', () => {
    for (const [id, style] of Object.entries(STYLES)) {
      const end = style.click(style.seconds, 1);
      for (const [key, value] of Object.entries(end)) {
        // Turns end on a whole turn, or the quarter a trick keeps.
        const rest = key === 'squash' ? 1 : key === 'yaw' ? (style.turn ?? 0) : 0;
        const off = ['pitch', 'yaw', 'roll'].includes(key)
          ? Math.abs(Math.sin((value - rest) / 2))
          : Math.abs(value - rest);
        expect(off, `${id}.${key}`).toBeLessThan(0.05);
      }
    }
    const peaks = Object.entries(STYLES).map(
      ([id, style]) => JSON.stringify(Object.keys(style.click(style.seconds * 0.3, 1)).sort()) + id,
    );
    expect(new Set(peaks.map((peak) => peak.replace(/[a-z-]+$/, ''))).size).toBeGreaterThan(3);
  });

  it('stirs what is pointed at and settles when let go', () => {
    const motion = new DeskMotion();
    motion.hover('mug', 0);
    run(motion, 0, 1);
    expect(motion.poses.get('mug')!.y).toBeGreaterThan(0.1);
    motion.hover(null, 1);
    run(motion, 1, 2);
    expect(motion.poses.get('mug')).toEqual(REST);
    expect(motion.moving()).toBe(false);
  });

  it('leaves the cube turned a quarter after its trick', () => {
    const motion = new DeskMotion();
    motion.pick('cube', 0);
    run(motion, 0, 2);
    expect(motion.poses.get('cube')!.yaw).toBeCloseTo(Math.PI / 2);
  });

  it('hops a stack of boxes top first', () => {
    const motion = new DeskMotion();
    motion.pick(BOX_IDS[0], 0);
    run(motion, 0, 0.05);
    const top = motion.poses.get(BOX_IDS.at(-1)!)!.y;
    const bottom = motion.poses.get(BOX_IDS[0])!.y;
    expect(top).toBeGreaterThan(bottom);
  });

  it('stirs something now and then while idle, never while pointed at', () => {
    const idle = new DeskMotion();
    let stirred = false;
    for (let t = 0; t < 20; t += 1 / 30) {
      idle.update(t, 1 / 30, true, () => 0);
      stirred ||= idle.moving();
    }
    expect(stirred).toBe(true);
    const busy = new DeskMotion();
    busy.hover('keyboard', 0);
    let other = false;
    for (let t = 0; t < 20; t += 1 / 30) {
      busy.update(t, 1 / 30, true, () => 0);
      other ||= busy.poses.get('duck')!.y !== 0;
    }
    expect(other).toBe(false);
  });
});
