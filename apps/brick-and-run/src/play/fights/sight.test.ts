import { describe, expect, it } from 'vite-plus/test';
import { Bloom, mark, sight } from './sight.ts';
import { weaponById } from './weapons.ts';

describe('the sight', () => {
  it('opens up as shots are fired, and settles again', () => {
    const bloom = new Bloom();
    const { stray = 0, every } = weaponById('stutter')!;
    const still = bloom.stray(stray, 0, 0);
    expect(still).toBeCloseTo(stray);
    for (let i = 0; i < 20; i++) {
      bloom.shot(every);
      bloom.step(every);
    }
    const hail = bloom.stray(stray, 0, 0);
    expect(hail).toBeGreaterThan(still + 0.015);
    expect(hail).toBeLessThan(0.12);
    bloom.step(1.5);
    expect(bloom.stray(stray, 0, 0)).toBeCloseTo(still, 3);
  });

  it('is steadier with care, and less so on the run', () => {
    const bloom = new Bloom();
    expect(bloom.stray(0.02, 0, 1)).toBeLessThan(bloom.stray(0.02, 0, 0) / 2);
    expect(bloom.stray(0.02, 8, 0)).toBeGreaterThan(bloom.stray(0.02, 0, 0));
  });

  it('makes one mark of the pellets of a shot: the best', () => {
    const { marks } = sight;
    expect(mark('hit', 1000)).toBe(true);
    expect(mark('hit', 1010)).toBe(false);
    expect(mark('down', 1020)).toBe(true);
    expect(mark('high', 1030)).toBe(false);
    expect([sight.mark, sight.marks]).toEqual(['down', marks + 2]);
    expect(mark('hit', 2000)).toBe(true);
  });
});
