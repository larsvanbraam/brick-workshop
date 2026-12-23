import { describe, expect, it } from 'vite-plus/test';
import { DAY_SECONDS } from '@brick-workshop/game/sky.ts';
import { Climate, flashAt, gloom } from './weather.ts';
import type { WeatherKind } from './weather.ts';

/** The same throws every time. */
function throws(seed = 7) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** Runs the weather for so many game days, a quarter of a second at a time. */
function run(days: number, seen: (climate: Climate, seconds: number) => void, seed?: number) {
  const climate = new Climate();
  const dice = throws(seed);
  for (let seconds = 0; seconds < days * DAY_SECONDS; seconds += 0.25) {
    climate.step(0.25, (0.3 + seconds / DAY_SECONDS) % 1, false, dice);
    seen(climate, seconds);
  }
}

describe('the weather', () => {
  it('starts a new game clear for some minutes', () => {
    for (let seed = 1; seed < 20; seed++)
      run(
        0.4,
        (climate) => {
          expect(climate.kind).toBe('clear');
          expect(climate.current).toEqual({ cloud: 0, rain: 0, fog: 0, flash: 0 });
        },
        seed,
      );
  });

  it('is mostly clear, has every kind, and only turns one way into another', () => {
    const spent: Record<WeatherKind, number> = { clear: 0, cloudy: 0, rain: 0, storm: 0, mist: 0 };
    const turns = new Set<string>();
    let was: WeatherKind = 'clear';
    run(600, (climate) => {
      spent[climate.kind]++;
      if (climate.kind !== was) turns.add(`${was}>${climate.kind}`);
      was = climate.kind;
    });
    const all = Object.values(spent).reduce((sum, each) => sum + each);
    expect(spent.clear / all).toBeGreaterThan(0.6);
    for (const share of Object.values(spent)) expect(share).toBeGreaterThan(0);
    expect([...turns].sort()).toEqual([
      'clear>cloudy',
      'clear>mist',
      'cloudy>clear',
      'cloudy>rain',
      'mist>clear',
      'rain>cloudy',
      'rain>storm',
      'storm>rain',
    ]);
  });

  it('keeps mist to the morning', () => {
    run(300, (climate, seconds) => {
      const time = (0.3 + seconds / DAY_SECONDS) % 1;
      if (climate.kind !== 'mist') return;
      expect(time).toBeGreaterThan(0.2);
      expect(time).toBeLessThan(0.39);
    });
  });

  it('eases from one into the next, clouding over before it rains', () => {
    const climate = new Climate();
    const dice = throws();
    climate.force('rain', false, dice);
    let last = 0;
    for (let i = 0; i < 400; i++) {
      climate.step(0.1, 0.5, false, dice);
      const { cloud, rain } = climate.current;
      expect(cloud - last).toBeLessThan(0.01);
      if (cloud < 0.5) expect(rain).toBe(0);
      last = cloud;
    }
    expect(climate.current.rain).toBeCloseTo(0.7);
  });

  it('shows nothing while hidden, and picks up where it was', () => {
    const climate = new Climate();
    climate.force('storm', true);
    climate.step(1, 0.5, true);
    expect(climate.current).toEqual({ cloud: 0, rain: 0, fog: 0, flash: 0 });
    climate.step(0.01, 0.5);
    expect(climate.current.rain).toBeCloseTo(1);
  });

  it('flashes only in a storm, and each flash is soon over', () => {
    const climate = new Climate();
    const dice = throws();
    climate.force('rain', true, dice);
    for (let i = 0; i < 600; i++) climate.step(0.1, 0.5, false, dice);
    expect(climate.strikes).toBe(0);
    climate.force('storm', true, dice);
    let brightest = 0;
    for (let i = 0; i < 1200; i++) {
      climate.step(0.05, 0.5, false, dice);
      brightest = Math.max(brightest, climate.current.flash);
    }
    expect(climate.strikes).toBeGreaterThan(1);
    expect(brightest).toBeGreaterThan(0.5);
    expect(flashAt(0)).toBe(1);
    expect(flashAt(1)).toBe(0);
  });

  it('wants lamps on in rain and mist, and not for a few clouds', () => {
    expect(gloom({ cloud: 0.6, rain: 0, fog: 0.1, flash: 0 })).toBe(0);
    expect(gloom({ cloud: 0.88, rain: 0.7, fog: 0.45, flash: 0 })).toBe(1);
    expect(gloom({ cloud: 0.2, rain: 0, fog: 1, flash: 0 })).toBe(1);
  });
});
