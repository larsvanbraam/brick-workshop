import { describe, expect, it } from 'vite-plus/test';
import { Cadence, PUFF_EVERY, gearAt, gearRevs, tyreSlip } from './drive-sound-model';

describe('gears', () => {
  it('climb through every gear from idle to flat out', () => {
    expect(gearRevs(0, 4)).toBe(0);
    expect(gearRevs(1, 4)).toBeCloseTo(1);
    expect(gearAt(0, 4)).toBe(0);
    expect(gearAt(1, 4)).toBe(3);
    const seen = new Set<number>();
    for (let speed = 0; speed <= 1; speed += 0.01) seen.add(gearAt(speed, 4));
    expect([...seen]).toEqual([0, 1, 2, 3]);
  });

  it('rise within a gear and drop back at each change', () => {
    let drops = 0;
    let last = gearRevs(0, 5);
    for (let speed = 0.002; speed <= 1; speed += 0.002) {
      const revs = gearRevs(speed, 5);
      expect(revs).toBeGreaterThanOrEqual(0);
      expect(revs).toBeLessThanOrEqual(1);
      if (revs < last - 0.2) drops++;
      else expect(revs).toBeGreaterThanOrEqual(last - 1e-9);
      last = revs;
    }
    expect(drops).toBe(4);
  });

  it('keep low gears short and high ones long', () => {
    const width = (gear: number) => {
      let count = 0;
      for (let speed = 0; speed <= 1; speed += 0.001) if (gearAt(speed, 4) === gear) count++;
      return count;
    };
    expect(width(0)).toBeGreaterThan(width(3) * 0.5);
    expect(width(3)).toBeLessThan(width(0));
  });

  it('rev straight with speed with one gear', () => {
    expect(gearRevs(0.4, 1)).toBeCloseTo(0.4);
  });
});

describe('tyre squeal', () => {
  const base = { speed: 0, maxSpeed: 20, steer: 0, brake: false, grounded: true };

  it('is quiet driving straight, slowly or in the air', () => {
    expect(tyreSlip({ ...base, speed: 20 })).toBe(0);
    expect(tyreSlip({ ...base, speed: 5, steer: 1 })).toBe(0);
    expect(tyreSlip({ ...base, speed: 20, steer: 1, grounded: false })).toBe(0);
  });

  it('squeals cornering fast at full lock, or on the handbrake at speed', () => {
    expect(tyreSlip({ ...base, speed: 20, steer: 1 })).toBe(1);
    expect(tyreSlip({ ...base, speed: -20, steer: -1 })).toBe(1);
    expect(tyreSlip({ ...base, speed: 14, steer: 0.8 })).toBeGreaterThan(0);
    expect(tyreSlip({ ...base, speed: 12, brake: true })).toBe(1);
    expect(tyreSlip({ ...base, speed: 2, brake: true })).toBe(0);
  });
});

describe('cadence', () => {
  it('beats once every so many studs, however the distance comes', () => {
    const puffs = new Cadence(PUFF_EVERY);
    let beats = 0;
    for (let frame = 0; frame < 600; frame++) beats += puffs.advance(10 / 60);
    expect(beats).toBe(Math.floor(100 / PUFF_EVERY));
    expect(new Cadence(1).advance(3.5)).toBe(3);
    expect(new Cadence(1).advance(-2)).toBe(2);
  });
});
