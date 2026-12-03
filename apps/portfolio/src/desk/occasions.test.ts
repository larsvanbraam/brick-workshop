import { describe, expect, it } from 'vite-plus/test';
import { OCCASIONS, easterSunday, occasionBuilds, occasionOn } from './occasions.ts';

describe('the days the desk dresses up for', () => {
  it('finds Easter', () => {
    expect(easterSunday(2026)).toEqual([3, 5]);
    expect(easterSunday(2027)).toEqual([2, 28]);
    expect(easterSunday(2030)).toEqual([3, 21]);
  });

  it('knows which day is which', () => {
    expect(occasionOn(2027, 4, 27)).toBe('birthday');
    expect(occasionOn(2026, 11, 3)).toBe('christmas');
    expect(occasionOn(2026, 11, 26)).toBe('christmas');
    expect(occasionOn(2026, 11, 27)).toBeNull();
    // Good Friday to Easter Monday, 2026.
    expect(occasionOn(2026, 3, 2)).toBeNull();
    expect(occasionOn(2026, 3, 3)).toBe('easter');
    expect(occasionOn(2026, 3, 6)).toBe('easter');
    expect(occasionOn(2026, 3, 7)).toBeNull();
    expect(occasionOn(2026, 6, 1)).toBeNull();
  });

  it('builds every occasion through the engine', () => {
    for (const occasion of OCCASIONS)
      for (const { assembly } of occasionBuilds(occasion))
        expect(assembly.bricks.length).toBeGreaterThan(0);
  });
});
