import { describe, expect, it } from 'vite-plus/test';
import { keptOf, paceOf } from './frame-rate';

describe('frame rates', () => {
  it('come to the same after as long', () => {
    expect(keptOf(0.8, 1 / 60)).toBeCloseTo(0.8);
    expect(keptOf(0.8, 1 / 120) ** 2).toBeCloseTo(0.8);
    expect(paceOf(0.1, 1 / 60)).toBeCloseTo(0.1);
    expect(paceOf(0.05, 1 / 120)).toBeCloseTo(0.1);
    expect(paceOf(0, 0)).toBe(0);
  });
});
